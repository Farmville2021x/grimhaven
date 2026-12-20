package main

import (
	"fmt"
	"io"
	"net/http"
	"os"
	"sort"
	"time"
)

const (
	packCopyBuf       = 1 << 20
	rangeCoalesceGap  = 32 // Godot aligns packed files to 16 bytes; keep padding without swallowing reused files
	fullDownloadRatio = 0.55
)

type packSyncResult struct {
	ReusedBytes     int64
	DownloadedBytes int64
	ChangedFiles    int
	ReusedFiles     int
}

func syncPackIncremental(client *http.Client, localPath, remoteURL, destPart string, remoteSize int64, remoteSHA string, progress func(Progress), log *Logger) (packSyncResult, error) {
	var result packSyncResult
	if !fileExists(localPath) {
		return result, fmt.Errorf("no local pack to patch")
	}
	localIdx, err := ParsePackFile(localPath)
	if err != nil {
		return result, fmt.Errorf("local pack index: %w", err)
	}
	probe, err := probeDownload(client, remoteURL)
	if err != nil {
		return result, err
	}
	if !probe.SupportsRange {
		return result, fmt.Errorf("remote pack does not support range requests")
	}
	if remoteSize <= 0 {
		remoteSize = probe.Size
	}
	if remoteSize <= 0 {
		return result, fmt.Errorf("remote pack size is unknown")
	}

	remoteIdx, err := fetchRemotePackIndex(client, probe.FinalURL, remoteSize)
	if err != nil {
		return result, err
	}

	localMap := packFileMap(localIdx)
	localFile, err := os.Open(localPath)
	if err != nil {
		return result, err
	}
	defer localFile.Close()

	_ = os.Remove(destPart)
	out, err := os.OpenFile(destPart, os.O_CREATE|os.O_RDWR|os.O_TRUNC, 0o644)
	if err != nil {
		return result, err
	}
	if err := out.Truncate(remoteSize); err != nil {
		out.Close()
		_ = os.Remove(destPart)
		return result, err
	}

	var filled []ByteRange
	headerEnd := remoteIdx.HeaderEnd
	if headerEnd <= 0 || headerEnd > remoteSize {
		headerEnd = remoteIdx.FileBase
	}
	if headerEnd > remoteSize {
		headerEnd = remoteSize
	}

	buf := make([]byte, packCopyBuf)
	for _, remoteFile := range remoteIdx.Files {
		localFileMeta, ok := localMap[remoteFile.Path]
		if !ok || localFileMeta.MD5 != remoteFile.MD5 || localFileMeta.Size != remoteFile.Size {
			result.ChangedFiles++
			continue
		}
		if err := copyRange(localFile, out, localFileMeta.Offset, remoteFile.Offset, remoteFile.Size, buf); err != nil {
			out.Close()
			_ = os.Remove(destPart)
			return result, fmt.Errorf("copy %s: %w", remoteFile.Path, err)
		}
		if remoteFile.Size > 0 {
			filled = append(filled, ByteRange{Start: remoteFile.Offset, End: remoteFile.Offset + remoteFile.Size - 1})
			result.ReusedBytes += remoteFile.Size
		}
		result.ReusedFiles++
	}
	if err := out.Close(); err != nil {
		_ = os.Remove(destPart)
		return result, err
	}

	sort.Slice(filled, func(i, j int) bool { return filled[i].Start < filled[j].Start })
	filled = coalesceRanges(filled, 0)
	missing := missingRanges(remoteSize, filled)
	missing = coalesceRanges(missing, rangeCoalesceGap)

	var need int64
	for _, r := range missing {
		need += r.Size()
	}
	result.DownloadedBytes = need
	if remoteSize > 0 && float64(need)/float64(remoteSize) >= fullDownloadRatio {
		_ = os.Remove(destPart)
		return result, fmt.Errorf("incremental patch would download %d of %d bytes", need, remoteSize)
	}

	if log != nil {
		log.Printf("incremental pack: reuse %d files (%d bytes), download %d files, fetch %d bytes",
			result.ReusedFiles, result.ReusedBytes, result.ChangedFiles, need)
	}

	sink := &progressSink{
		phase:    "Updating game pack",
		file:     PackFileName,
		total:    need,
		progress: progress,
	}
	sink.started = time.Now()
	if need > 0 {
		if err := downloadRangesInto(client, probe.FinalURL, destPart, missing, sink); err != nil {
			_ = os.Remove(destPart)
			return result, err
		}
	}
	sink.report(sink.downloaded.Load(), true)

	if err := verifyDownload(destPart, remoteSize, remoteSHA); err != nil {
		_ = os.Remove(destPart)
		return result, err
	}
	return result, nil
}

func fetchRemotePackIndex(client *http.Client, url string, size int64) (PackIndex, error) {
	want := int64(512 << 10)
	if want > size {
		want = size
	}
	var data []byte
	for {
		chunk, err := downloadBytesRange(client, url, 0, want-1)
		if err != nil {
			return PackIndex{}, err
		}
		data = chunk
		idx, parseErr := ParsePack(bytesReaderAt(data), int64(len(data)))
		if parseErr == nil && idx.HeaderEnd > 0 && idx.HeaderEnd <= int64(len(data)) {
			idx.Size = size
			return idx, nil
		}
		if want >= size || want >= maxPackHeaderBytes {
			if parseErr != nil {
				return PackIndex{}, parseErr
			}
			return PackIndex{}, fmt.Errorf("could not read remote pck directory")
		}
		next := want * 2
		if idx.HeaderEnd > next {
			next = idx.HeaderEnd
		}
		if next > size {
			next = size
		}
		if next > maxPackHeaderBytes {
			next = maxPackHeaderBytes
		}
		if next <= want {
			if parseErr != nil {
				return PackIndex{}, parseErr
			}
			return PackIndex{}, fmt.Errorf("could not expand remote pck header")
		}
		want = next
	}
}

func downloadBytesRange(client *http.Client, url string, start, end int64) ([]byte, error) {
	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", UserAgent)
	req.Header.Set("Accept", "application/octet-stream")
	req.Header.Set("Range", fmt.Sprintf("bytes=%d-%d", start, end))
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 206 && !(resp.StatusCode == 200 && start == 0) {
		return nil, fmt.Errorf("HTTP %d while reading pack header", resp.StatusCode)
	}
	limit := end - start + 1
	if resp.StatusCode == 200 {
		limit = end + 1
	}
	return io.ReadAll(io.LimitReader(resp.Body, limit))
}

func copyRange(src *os.File, dest *os.File, srcOff, destOff, size int64, buf []byte) error {
	var copied int64
	for copied < size {
		n := int64(len(buf))
		if size-copied < n {
			n = size - copied
		}
		nr, err := src.ReadAt(buf[:n], srcOff+copied)
		if nr > 0 {
			if _, werr := dest.WriteAt(buf[:nr], destOff+copied); werr != nil {
				return werr
			}
			copied += int64(nr)
		}
		if err == io.EOF && copied == size {
			return nil
		}
		if err != nil {
			return err
		}
		if nr == 0 {
			return io.ErrUnexpectedEOF
		}
	}
	return nil
}

type bytesReaderAt []byte

func (b bytesReaderAt) ReadAt(p []byte, off int64) (int, error) {
	if off < 0 || off >= int64(len(b)) {
		return 0, io.EOF
	}
	n := copy(p, b[off:])
	if n < len(p) {
		return n, io.EOF
	}
	return n, nil
}
