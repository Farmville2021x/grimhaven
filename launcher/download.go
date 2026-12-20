package main

import (
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

const (
	DownloadConnections = 8
	DownloadChunkSize   = 4 << 20 // 4 MiB
	DownloadRetries     = 4
	minParallelBytes    = 1 << 20 // skip multi-connection under 1 MiB
)

type ByteRange struct {
	Start int64
	End   int64 // inclusive
}

func (r ByteRange) Size() int64 {
	if r.End < r.Start {
		return 0
	}
	return r.End - r.Start + 1
}

type downloadTarget struct {
	URL    string
	Dest   string
	Name   string
	Size   int64
	SHA256 string
}

type rangeProbe struct {
	FinalURL      string
	Size          int64
	SupportsRange bool
}

type progressSink struct {
	phase      string
	file       string
	total      int64
	progress   func(Progress)
	started    time.Time
	downloaded atomic.Int64
	lastReport atomic.Int64
}

func (p *progressSink) add(n int64) {
	if p == nil || n <= 0 {
		return
	}
	got := p.downloaded.Add(n)
	p.report(got, false)
}

func (p *progressSink) report(got int64, force bool) {
	if p == nil || p.progress == nil {
		return
	}
	now := time.Now()
	if !force {
		prev := p.lastReport.Load()
		if now.UnixNano()-prev < int64(80*time.Millisecond) {
			return
		}
		if !p.lastReport.CompareAndSwap(prev, now.UnixNano()) {
			return
		}
	}
	elapsed := now.Sub(p.started).Seconds()
	speed := 0.0
	if elapsed > 0 {
		speed = float64(got) / elapsed
	}
	p.progress(Progress{
		Phase:       p.phase,
		File:        p.file,
		Downloaded:  got,
		Total:       p.total,
		BytesPerSec: speed,
	})
}

func downloadFile(client *http.Client, target downloadTarget, progress func(Progress), log *Logger) error {
	if client == nil {
		client = newHTTPClient(0)
	}
	if err := os.MkdirAll(dirOf(target.Dest), 0o755); err != nil {
		return err
	}
	probe, err := probeDownload(client, target.URL)
	if err != nil {
		if log != nil {
			log.Printf("range probe failed for %s (%v); using single stream", target.Name, err)
		}
		probe = rangeProbe{FinalURL: target.URL, Size: target.Size, SupportsRange: false}
	}
	size := target.Size
	if size <= 0 {
		size = probe.Size
	}
	part := target.Dest
	_ = os.Remove(part)

	sink := &progressSink{
		phase:    "Downloading " + friendlyName(target.Name),
		file:     target.Name,
		total:    size,
		progress: progress,
		started:  time.Now(),
	}

	var downloadErr error
	if probe.SupportsRange && size >= minParallelBytes {
		if log != nil {
			log.Printf("parallel download %s (%d bytes, %d connections)", target.Name, size, DownloadConnections)
		}
		downloadErr = downloadParallel(client, probe.FinalURL, part, size, sink)
		if downloadErr != nil {
			if log != nil {
				log.Printf("parallel download failed for %s (%v); falling back to single stream", target.Name, downloadErr)
			}
			_ = os.Remove(part)
			sink.downloaded.Store(0)
			sink.started = time.Now()
			downloadErr = downloadSingle(client, probe.FinalURL, part, size, sink)
		}
	} else {
		if log != nil {
			if !probe.SupportsRange {
				log.Printf("range requests unsupported for %s; using single stream", target.Name)
			} else {
				log.Printf("single-stream download %s (%d bytes)", target.Name, size)
			}
		}
		downloadErr = downloadSingle(client, firstNonEmpty(probe.FinalURL, target.URL), part, size, sink)
	}
	if downloadErr != nil {
		_ = os.Remove(part)
		return downloadErr
	}
	sink.report(sink.downloaded.Load(), true)
	if err := verifyDownload(part, target.Size, target.SHA256); err != nil {
		_ = os.Remove(part)
		return err
	}
	return nil
}

func probeDownload(client *http.Client, rawURL string) (rangeProbe, error) {
	req, err := http.NewRequest(http.MethodGet, rawURL, nil)
	if err != nil {
		return rangeProbe{}, err
	}
	req.Header.Set("User-Agent", UserAgent)
	req.Header.Set("Accept", "application/octet-stream")
	req.Header.Set("Range", "bytes=0-0")
	resp, err := client.Do(req)
	if err != nil {
		return rangeProbe{}, err
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 64))

	final := rawURL
	if resp.Request != nil && resp.Request.URL != nil {
		final = resp.Request.URL.String()
	}
	probe := rangeProbe{FinalURL: final}
	switch resp.StatusCode {
	case http.StatusPartialContent:
		probe.SupportsRange = true
		if total := parseContentRangeTotal(resp.Header.Get("Content-Range")); total > 0 {
			probe.Size = total
		} else if resp.ContentLength > 0 {
			probe.Size = resp.ContentLength
		}
	case http.StatusOK:
		probe.SupportsRange = false
		if resp.ContentLength > 0 {
			probe.Size = resp.ContentLength
		}
	default:
		return rangeProbe{}, fmt.Errorf("HTTP %d while probing %s", resp.StatusCode, rawURL)
	}
	if !probe.SupportsRange && strings.EqualFold(resp.Header.Get("Accept-Ranges"), "bytes") && probe.Size > 1 {
		// Some hosts advertise ranges but ignore a 0-0 probe. Recheck with a
		// second GET only when the first reply was a full 200.
		probe.SupportsRange = false
	}
	return probe, nil
}

func parseContentRangeTotal(v string) int64 {
	v = strings.TrimSpace(v)
	if v == "" {
		return 0
	}
	slash := strings.LastIndex(v, "/")
	if slash < 0 || slash+1 >= len(v) {
		return 0
	}
	total := strings.TrimSpace(v[slash+1:])
	if total == "*" {
		return 0
	}
	n, err := strconv.ParseInt(total, 10, 64)
	if err != nil {
		return 0
	}
	return n
}

func downloadParallel(client *http.Client, url, dest string, size int64, sink *progressSink) error {
	out, err := os.OpenFile(dest, os.O_CREATE|os.O_RDWR|os.O_TRUNC, 0o644)
	if err != nil {
		return err
	}
	defer out.Close()
	if err := out.Truncate(size); err != nil {
		return err
	}

	ranges := splitRanges(size, DownloadChunkSize)
	jobs := make(chan ByteRange)
	errCh := make(chan error, DownloadConnections)
	var wg sync.WaitGroup
	var failed atomic.Bool

	workers := DownloadConnections
	if workers > len(ranges) {
		workers = len(ranges)
	}
	if workers < 1 {
		workers = 1
	}
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			buf := make([]byte, 64*1024)
			for r := range jobs {
				if failed.Load() {
					return
				}
				if err := downloadRangeWithRetry(client, url, out, r, buf, sink); err != nil {
					failed.Store(true)
					errCh <- err
					return
				}
			}
		}()
	}
	go func() {
		for _, r := range ranges {
			if failed.Load() {
				break
			}
			jobs <- r
		}
		close(jobs)
	}()
	wg.Wait()
	close(errCh)
	if err := <-errCh; err != nil {
		return err
	}
	if err := out.Sync(); err != nil {
		return err
	}
	info, err := out.Stat()
	if err != nil {
		return err
	}
	if info.Size() != size {
		return fmt.Errorf("parallel download wrote %d bytes, expected %d", info.Size(), size)
	}
	return nil
}

func downloadRangeWithRetry(client *http.Client, url string, out *os.File, r ByteRange, buf []byte, sink *progressSink) error {
	var last error
	for attempt := 1; attempt <= DownloadRetries; attempt++ {
		n, err := downloadRangeOnce(client, url, out, r, buf)
		if err == nil {
			if sink != nil {
				sink.add(n)
			}
			return nil
		}
		last = err
		time.Sleep(time.Duration(attempt) * 200 * time.Millisecond)
	}
	return fmt.Errorf("range %d-%d failed after %d attempts: %w", r.Start, r.End, DownloadRetries, last)
}

func downloadRangeOnce(client *http.Client, url string, out *os.File, r ByteRange, buf []byte) (int64, error) {
	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		return 0, err
	}
	req.Header.Set("User-Agent", UserAgent)
	req.Header.Set("Accept", "application/octet-stream")
	req.Header.Set("Range", fmt.Sprintf("bytes=%d-%d", r.Start, r.End))
	resp, err := client.Do(req)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusPartialContent && resp.StatusCode != http.StatusOK {
		return 0, fmt.Errorf("HTTP %d for range %d-%d", resp.StatusCode, r.Start, r.End)
	}
	if resp.StatusCode == http.StatusOK && r.Start > 0 {
		return 0, fmt.Errorf("server ignored Range request for bytes %d-%d", r.Start, r.End)
	}
	want := r.Size()
	var written int64
	for written < want {
		n, readErr := resp.Body.Read(buf)
		if n > 0 {
			remain := want - written
			if int64(n) > remain {
				n = int(remain)
			}
			if _, err := out.WriteAt(buf[:n], r.Start+written); err != nil {
				return written, err
			}
			written += int64(n)
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			return written, readErr
		}
	}
	if written != want {
		return written, fmt.Errorf("short range %d-%d: got %d of %d bytes", r.Start, r.End, written, want)
	}
	return written, nil
}

func downloadSingle(client *http.Client, url, dest string, size int64, sink *progressSink) error {
	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", UserAgent)
	req.Header.Set("Accept", "application/octet-stream")
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("HTTP %d while downloading %s", resp.StatusCode, dest)
	}
	out, err := os.Create(dest)
	if err != nil {
		return err
	}
	buf := make([]byte, 64*1024)
	var downloaded int64
	for {
		n, readErr := resp.Body.Read(buf)
		if n > 0 {
			if _, err := out.Write(buf[:n]); err != nil {
				out.Close()
				return err
			}
			downloaded += int64(n)
			if sink != nil {
				sink.add(int64(n))
			}
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			out.Close()
			return readErr
		}
	}
	if err := out.Close(); err != nil {
		return err
	}
	if size > 0 && downloaded != size {
		return fmt.Errorf("downloaded size %d does not match expected %d", downloaded, size)
	}
	return nil
}

func downloadRangesInto(client *http.Client, url, dest string, ranges []ByteRange, sink *progressSink) error {
	if len(ranges) == 0 {
		return nil
	}
	out, err := os.OpenFile(dest, os.O_RDWR, 0o644)
	if err != nil {
		return err
	}
	defer out.Close()

	jobs := make(chan ByteRange)
	errCh := make(chan error, DownloadConnections)
	var wg sync.WaitGroup
	var failed atomic.Bool
	workers := DownloadConnections
	if workers > len(ranges) {
		workers = len(ranges)
	}
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			buf := make([]byte, 64*1024)
			for r := range jobs {
				if failed.Load() {
					return
				}
				if err := downloadRangeWithRetry(client, url, out, r, buf, sink); err != nil {
					failed.Store(true)
					errCh <- err
					return
				}
			}
		}()
	}
	go func() {
		for _, r := range ranges {
			if failed.Load() {
				break
			}
			jobs <- r
		}
		close(jobs)
	}()
	wg.Wait()
	close(errCh)
	if err := <-errCh; err != nil {
		return err
	}
	return out.Sync()
}

func splitRanges(size, chunk int64) []ByteRange {
	if size <= 0 {
		return nil
	}
	if chunk <= 0 {
		chunk = DownloadChunkSize
	}
	var ranges []ByteRange
	for start := int64(0); start < size; start += chunk {
		end := start + chunk - 1
		if end >= size {
			end = size - 1
		}
		ranges = append(ranges, ByteRange{Start: start, End: end})
	}
	return ranges
}

func coalesceRanges(ranges []ByteRange, maxGap int64) []ByteRange {
	if len(ranges) == 0 {
		return nil
	}
	out := []ByteRange{ranges[0]}
	for _, r := range ranges[1:] {
		last := &out[len(out)-1]
		if r.Start <= last.End+1+maxGap {
			if r.End > last.End {
				last.End = r.End
			}
			continue
		}
		out = append(out, r)
	}
	return out
}

func missingRanges(size int64, filled []ByteRange) []ByteRange {
	if size <= 0 {
		return nil
	}
	if len(filled) == 0 {
		return []ByteRange{{Start: 0, End: size - 1}}
	}
	// filled is expected to be coalesced and sorted.
	var missing []ByteRange
	cursor := int64(0)
	for _, r := range filled {
		if r.Start > cursor {
			missing = append(missing, ByteRange{Start: cursor, End: r.Start - 1})
		}
		if r.End+1 > cursor {
			cursor = r.End + 1
		}
	}
	if cursor < size {
		missing = append(missing, ByteRange{Start: cursor, End: size - 1})
	}
	return missing
}

func dirOf(path string) string {
	dir := filepath.Dir(path)
	if dir == "" {
		return "."
	}
	return dir
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			return v
		}
	}
	return ""
}
