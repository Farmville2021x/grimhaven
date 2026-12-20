package main

import (
	"bytes"
	"crypto/md5"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/klauspost/compress/zstd"
)

func TestParseManifestReadsCompressedFieldsAndKeepsLegacy(t *testing.T) {
	m, err := ParseManifest([]byte(`{
		"commit": "abcdef123456",
		"engineUrl": "https://example.invalid/Grimhaven.exe",
		"engineSize": 80,
		"engineSha256": "AA",
		"engineZstUrl": "https://example.invalid/Grimhaven.exe.zst",
		"engineZstSize": 20,
		"engineZstSha256": "DD",
		"pckUrl": "https://example.invalid/Grimhaven.pck",
		"pckSize": 90,
		"pckSha256": "BB",
		"pckZstUrl": "https://example.invalid/Grimhaven.pck.zst",
		"pckZstSize": 70,
		"pckZstSha256": "EE",
		"launcherUrl": "https://example.invalid/GrimhavenLauncher.exe",
		"launcherSha256": "CC",
		"windowsUrl": "https://example.invalid/Grimhaven.exe",
		"windowsSize": 80,
		"windowsSha256": "AA"
	}`))
	if err != nil {
		t.Fatal(err)
	}
	if m.EngineZstSHA256 != "dd" || m.PckZstSHA256 != "ee" {
		t.Fatalf("compressed hashes were not normalized: %+v", m)
	}
	if m.PckURL == "" || m.EngineURL == "" || m.LauncherURL == "" {
		t.Fatal("legacy urls must remain readable")
	}

	legacy, err := ParseManifest([]byte(`{
		"windowsUrl": "https://example.invalid/Grimhaven.exe",
		"windowsSize": 12,
		"windowsSha256": "abcd"
	}`))
	if err != nil {
		t.Fatal(err)
	}
	if legacy.EngineURL != legacy.WindowsURL {
		t.Fatal("legacy windowsUrl fallback broke")
	}
}

func TestFormatProgressIncludesSpeedAndETA(t *testing.T) {
	text := FormatProgress(Progress{
		Phase:       "Downloading game pack",
		Downloaded:  50 * 1024 * 1024,
		Total:       100 * 1024 * 1024,
		BytesPerSec: 10 * 1024 * 1024,
	})
	for _, want := range []string{"50.0 / 100.0 MB", "10.0 MB/s", "ETA 5s"} {
		if !strings.Contains(text, want) {
			t.Fatalf("progress %q missing %q", text, want)
		}
	}
}

func TestParallelRangeDownloadWritesAllBytes(t *testing.T) {
	payload := patternedBytes(5<<20 + 12345)
	var rangeHits atomic.Int32
	var maxConcurrent atomic.Int32
	var current atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		serveRangePayload(w, r, payload, true, &rangeHits, &current, &maxConcurrent, nil)
	}))
	defer srv.Close()

	dest := filepath.Join(t.TempDir(), "file.bin")
	err := downloadFile(srv.Client(), downloadTarget{
		URL:    srv.URL + "/Grimhaven.pck",
		Dest:   dest,
		Name:   PackFileName,
		Size:   int64(len(payload)),
		SHA256: shaHex(payload),
	}, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile(dest)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, payload) {
		t.Fatal("parallel download payload mismatch")
	}
	if rangeHits.Load() < 2 {
		t.Fatalf("expected multiple range requests, got %d", rangeHits.Load())
	}
	if maxConcurrent.Load() < 2 {
		t.Fatalf("expected concurrent range requests, max=%d", maxConcurrent.Load())
	}
}

func TestRangeDownloadFallsBackToSingleStream(t *testing.T) {
	payload := patternedBytes(2 << 20)
	var fullGets atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Range") != "" && r.Header.Get("Range") != "bytes=0-0" {
			// First probe may send Range; ignore it and return the whole body.
		}
		if r.Header.Get("Range") == "" {
			fullGets.Add(1)
		}
		w.Header().Set("Content-Length", strconv.Itoa(len(payload)))
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(payload)
	}))
	defer srv.Close()

	dest := filepath.Join(t.TempDir(), "file.bin")
	err := downloadFile(srv.Client(), downloadTarget{
		URL:    srv.URL + "/file.bin",
		Dest:   dest,
		Name:   "file.bin",
		Size:   int64(len(payload)),
		SHA256: shaHex(payload),
	}, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	got, _ := os.ReadFile(dest)
	if !bytes.Equal(got, payload) {
		t.Fatal("fallback download payload mismatch")
	}
	if fullGets.Load() < 1 {
		t.Fatal("expected a full GET after the host ignored ranges")
	}
}

func TestChunkRetryRecoversFromTransientRangeFailure(t *testing.T) {
	payload := patternedBytes(3 << 20)
	var fails atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		rng := r.Header.Get("Range")
		if rng != "" && rng != "bytes=0-0" && fails.Add(1) == 1 {
			http.Error(w, "temporary", http.StatusBadGateway)
			return
		}
		serveRangePayload(w, r, payload, true, nil, nil, nil, nil)
	}))
	defer srv.Close()

	dest := filepath.Join(t.TempDir(), "file.bin")
	err := downloadFile(srv.Client(), downloadTarget{
		URL:    srv.URL + "/file.bin",
		Dest:   dest,
		Name:   "file.bin",
		Size:   int64(len(payload)),
		SHA256: shaHex(payload),
	}, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	got, _ := os.ReadFile(dest)
	if !bytes.Equal(got, payload) {
		t.Fatal("retry download payload mismatch")
	}
}

func TestDownloadRejectsSHA256Mismatch(t *testing.T) {
	payload := []byte("correct-bytes-for-hash-check")
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte("wrong-bytes-for-hash-check!!"))
	}))
	defer srv.Close()
	dest := filepath.Join(t.TempDir(), "file.bin")
	err := downloadFile(srv.Client(), downloadTarget{
		URL:    srv.URL,
		Dest:   dest,
		Name:   "file.bin",
		Size:   int64(len(payload)),
		SHA256: shaHex(payload),
	}, nil, nil)
	if err == nil {
		t.Fatal("expected sha256 mismatch")
	}
}

func TestCompressedDownloadDecompressesAndVerifies(t *testing.T) {
	plain := patternedBytes(300000)
	compressed := zstdCompress(t, plain)
	mux := http.NewServeMux()
	mux.HandleFunc("/file.bin.zst", func(w http.ResponseWriter, r *http.Request) {
		serveRangePayload(w, r, compressed, true, nil, nil, nil, nil)
	})
	mux.HandleFunc("/file.bin", func(w http.ResponseWriter, r *http.Request) {
		t.Error("uncompressed fallback should not run")
		serveRangePayload(w, r, plain, true, nil, nil, nil, nil)
	})
	srv := httptest.NewServer(mux)
	defer srv.Close()

	dest := filepath.Join(t.TempDir(), "file.bin")
	err := downloadAndReplace(srv.Client(), FileNeed{
		Name:      "file.bin",
		URL:       srv.URL + "/file.bin",
		Size:      int64(len(plain)),
		SHA256:    shaHex(plain),
		Dest:      dest,
		ZstURL:    srv.URL + "/file.bin.zst",
		ZstSize:   int64(len(compressed)),
		ZstSHA256: shaHex(compressed),
	}, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	got, _ := os.ReadFile(dest)
	if !bytes.Equal(got, plain) {
		t.Fatal("decompressed payload mismatch")
	}
}

func TestIncrementalPackSyncDownloadsOnlyChangedFiles(t *testing.T) {
	unchanged := patternedBytes(2 << 20)
	oldPack := buildTestPack(t, map[string][]byte{
		"assets/keep.bin": unchanged,
		"scripts/a.gdc":   []byte("old-script-bytes"),
	})
	newPack := buildTestPack(t, map[string][]byte{
		"assets/keep.bin": unchanged,
		"scripts/a.gdc":   []byte("new-script-bytes-changed"),
	})

	var served atomic.Int64
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		serveRangePayload(w, r, newPack, true, nil, nil, nil, &served)
	}))
	defer srv.Close()

	dir := t.TempDir()
	local := filepath.Join(dir, "Grimhaven.pck")
	if err := os.WriteFile(local, oldPack, 0o644); err != nil {
		t.Fatal(err)
	}
	part := local + ".part"
	result, err := syncPackIncremental(srv.Client(), local, srv.URL+"/Grimhaven.pck", part, int64(len(newPack)), shaHex(newPack), nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile(part)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, newPack) {
		t.Fatal("patched pack does not match remote pack")
	}
	if result.ReusedFiles < 1 {
		t.Fatalf("expected to reuse unchanged files, got %+v", result)
	}
	if served.Load() >= int64(len(newPack))/2 {
		t.Fatalf("incremental sync downloaded too much: %d of %d", served.Load(), len(newPack))
	}
}

func TestIncrementalPackSyncKeepsScatteredPaddingSmall(t *testing.T) {
	filesOld := map[string][]byte{}
	filesNew := map[string][]byte{}
	for i := 0; i < 40; i++ {
		name := fmt.Sprintf("assets/chunk-%02d.bin", i)
		payload := patternedBytes(80*1024 + i)
		filesOld[name] = payload
		filesNew[name] = payload
	}
	filesOld["scripts/skill.gdc"] = []byte("old-skill")
	filesNew["scripts/skill.gdc"] = []byte("new-skill-bytes")
	oldPack := buildTestPack(t, filesOld)
	newPack := buildTestPack(t, filesNew)

	var served atomic.Int64
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		serveRangePayload(w, r, newPack, true, nil, nil, nil, &served)
	}))
	defer srv.Close()

	dir := t.TempDir()
	local := filepath.Join(dir, PackFileName)
	if err := os.WriteFile(local, oldPack, 0o644); err != nil {
		t.Fatal(err)
	}
	part := local + ".part"
	result, err := syncPackIncremental(srv.Client(), local, srv.URL+"/Grimhaven.pck", part, int64(len(newPack)), shaHex(newPack), nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile(part)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, newPack) {
		t.Fatal("patched pack mismatch")
	}
	if result.DownloadedBytes > 256<<10 {
		t.Fatalf("scattered padding caused too much download: %+v served=%d pack=%d", result, served.Load(), len(newPack))
	}
}

func TestLauncherNeedsUpdate(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, LauncherName)
	if err := os.WriteFile(path, []byte("old-launcher"), 0o644); err != nil {
		t.Fatal(err)
	}
	if !launcherNeedsUpdate(path, shaHex([]byte("new-launcher"))) {
		t.Fatal("expected outdated launcher")
	}
	if launcherNeedsUpdate(path, shaHex([]byte("old-launcher"))) {
		t.Fatal("matching launcher hash should not need update")
	}
}

func serveRangePayload(w http.ResponseWriter, r *http.Request, payload []byte, supportRange bool, rangeHits, current, maxConcurrent *atomic.Int32, served *atomic.Int64) {
	if current != nil {
		n := current.Add(1)
		for {
			prev := maxConcurrent.Load()
			if n <= prev || maxConcurrent.CompareAndSwap(prev, n) {
				break
			}
		}
		defer current.Add(-1)
		time.Sleep(15 * time.Millisecond)
	}
	w.Header().Set("Accept-Ranges", "bytes")
	rangeHdr := r.Header.Get("Range")
	if !supportRange || rangeHdr == "" {
		w.Header().Set("Content-Length", strconv.Itoa(len(payload)))
		w.WriteHeader(http.StatusOK)
		n, _ := w.Write(payload)
		if served != nil {
			served.Add(int64(n))
		}
		return
	}
	start, end, ok := parseRangeHeader(rangeHdr, int64(len(payload)))
	if !ok {
		http.Error(w, "bad range", http.StatusRequestedRangeNotSatisfiable)
		return
	}
	if rangeHits != nil {
		rangeHits.Add(1)
	}
	chunk := payload[start : end+1]
	w.Header().Set("Content-Range", fmt.Sprintf("bytes %d-%d/%d", start, end, len(payload)))
	w.Header().Set("Content-Length", strconv.Itoa(len(chunk)))
	w.WriteHeader(http.StatusPartialContent)
	n, _ := w.Write(chunk)
	if served != nil {
		served.Add(int64(n))
	}
}

func parseRangeHeader(v string, size int64) (int64, int64, bool) {
	v = strings.TrimPrefix(strings.TrimSpace(v), "bytes=")
	parts := strings.Split(v, "-")
	if len(parts) != 2 {
		return 0, 0, false
	}
	start, err1 := strconv.ParseInt(parts[0], 10, 64)
	end, err2 := strconv.ParseInt(parts[1], 10, 64)
	if err1 != nil || err2 != nil || start < 0 || end < start || end >= size {
		return 0, 0, false
	}
	return start, end, true
}

func patternedBytes(n int) []byte {
	out := make([]byte, n)
	for i := 0; i < n; i++ {
		out[i] = byte(i * 31)
	}
	return out
}

func zstdCompress(t *testing.T, data []byte) []byte {
	t.Helper()
	var buf bytes.Buffer
	enc, err := zstd.NewWriter(&buf)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := enc.Write(data); err != nil {
		t.Fatal(err)
	}
	if err := enc.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func buildTestPack(t *testing.T, files map[string][]byte) []byte {
	t.Helper()
	type entry struct {
		path string
		data []byte
	}
	var list []entry
	for path, data := range files {
		list = append(list, entry{path: path, data: data})
	}
	// stable order
	for i := 0; i < len(list); i++ {
		for j := i + 1; j < len(list); j++ {
			if list[j].path < list[i].path {
				list[i], list[j] = list[j], list[i]
			}
		}
	}

	dir := bytes.NewBuffer(nil)
	writeU32(dir, uint32(len(list)))
	type placed struct {
		entry
		rel uint64
	}
	var placedFiles []placed
	var data bytes.Buffer
	for _, e := range list {
		name := []byte(e.path)
		pad := (4 - (len(name) % 4)) % 4
		padded := append(append([]byte{}, name...), bytes.Repeat([]byte{0}, pad)...)
		writeU32(dir, uint32(len(padded)))
		dir.Write(padded)
		rel := uint64(data.Len())
		writeU64(dir, rel)
		writeU64(dir, uint64(len(e.data)))
		sum := md5Sum(e.data)
		dir.Write(sum[:])
		writeU32(dir, 0)
		placedFiles = append(placedFiles, placed{entry: e, rel: rel})
		data.Write(e.data)
		for data.Len()%16 != 0 {
			data.WriteByte(0)
		}
	}

	header := bytes.NewBuffer(nil)
	writeU32(header, pckMagic)
	writeU32(header, 2)
	writeU32(header, 4)
	writeU32(header, 4)
	writeU32(header, 1)
	writeU32(header, 0)
	fileBase := uint64(96 + dir.Len())
	for fileBase%16 != 0 {
		fileBase++
	}
	writeU64(header, fileBase)
	for i := 0; i < 16; i++ {
		writeU32(header, 0)
	}

	out := bytes.NewBuffer(nil)
	out.Write(header.Bytes())
	out.Write(dir.Bytes())
	for uint64(out.Len()) < fileBase {
		out.WriteByte(0)
	}
	out.Write(data.Bytes())
	_ = placedFiles
	return out.Bytes()
}

func writeU32(w io.Writer, v uint32) {
	var b [4]byte
	b[0] = byte(v)
	b[1] = byte(v >> 8)
	b[2] = byte(v >> 16)
	b[3] = byte(v >> 24)
	_, _ = w.Write(b[:])
}

func writeU64(w io.Writer, v uint64) {
	var b [8]byte
	for i := 0; i < 8; i++ {
		b[i] = byte(v >> (8 * i))
	}
	_, _ = w.Write(b[:])
}

func md5Sum(data []byte) [16]byte {
	return md5.Sum(data)
}

func TestParsePackReadsGodotDirectory(t *testing.T) {
	pack := buildTestPack(t, map[string][]byte{
		"scripts/a.gdc": []byte("hello"),
		"assets/b.bin":  []byte("world-bytes"),
	})
	idx, err := ParsePack(bytesReaderAt(pack), int64(len(pack)))
	if err != nil {
		t.Fatal(err)
	}
	if len(idx.Files) != 2 {
		t.Fatalf("expected 2 files, got %+v", idx.Files)
	}
	got := packFileMap(idx)
	if got["scripts/a.gdc"].Size != 5 || got["assets/b.bin"].Size != 11 {
		t.Fatalf("unexpected pack files: %+v", got)
	}
}

func TestParseLivePackIfPresent(t *testing.T) {
	path := "/tmp/grimhaven-measure/Grimhaven.pck"
	if !fileExists(path) {
		t.Skip("live pack is not on this machine")
	}
	idx, err := ParsePackFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if len(idx.Files) < 1000 {
		t.Fatalf("live pack looked too small: %d files", len(idx.Files))
	}
}

func TestLivePackIncrementalIfPresent(t *testing.T) {
	path := "/tmp/grimhaven-measure/Grimhaven.pck"
	if !fileExists(path) {
		t.Skip("live pack is not on this machine")
	}
	pack, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	var served atomic.Int64
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		serveRangePayload(w, r, pack, true, nil, nil, nil, &served)
	}))
	defer srv.Close()

	dir := t.TempDir()
	local := filepath.Join(dir, PackFileName)
	if err := os.WriteFile(local, pack, 0o644); err != nil {
		t.Fatal(err)
	}
	part := local + ".part"
	result, err := syncPackIncremental(srv.Client(), local, srv.URL+"/Grimhaven.pck", part, int64(len(pack)), shaHex(pack), nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile(part)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, pack) {
		t.Fatal("live pack reconstruction mismatch")
	}
	if result.DownloadedBytes > 1<<20 {
		t.Fatalf("identical live pack downloaded too much: %+v served=%d", result, served.Load())
	}
}
