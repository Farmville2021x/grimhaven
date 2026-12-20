package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestParseManifestSplitAndLegacy(t *testing.T) {
	split, err := ParseManifest([]byte(`{
		"commit": "abcdef123456",
		"short": "abcdef1",
		"builtAt": "2026-12-19T00:00:00Z",
		"tag": "latest",
		"engineUrl": "https://example.invalid/Grimhaven.exe",
		"engineSize": 80,
		"engineSha256": "AA",
		"pckUrl": "https://example.invalid/Grimhaven.pck",
		"pckSize": 90,
		"pckSha256": "BB",
		"launcherUrl": "https://example.invalid/GrimhavenLauncher.exe",
		"launcherSize": 10,
		"launcherSha256": "CC",
		"windowsUrl": "https://example.invalid/Grimhaven.exe",
		"windowsSize": 80,
		"windowsSha256": "AA"
	}`))
	if err != nil {
		t.Fatal(err)
	}
	if !split.SplitPack() {
		t.Fatal("expected split pack manifest")
	}
	if split.EngineSHA256 != "aa" || split.PckSHA256 != "bb" {
		t.Fatalf("hashes were not normalized: %+v", split)
	}

	legacy, err := ParseManifest([]byte(`{
		"commit": "f24c6a1fd80b4cd1a27faa516e9f8a3e96ad8aa0",
		"short": "f24c6a1",
		"windowsUrl": "https://example.invalid/Grimhaven.exe",
		"windowsSize": 175277408,
		"windowsSha256": "0bd8ed062d1b6bf94af80592a7004a2e537d052c02e01ddac5ad6e405e88da87"
	}`))
	if err != nil {
		t.Fatal(err)
	}
	if legacy.SplitPack() {
		t.Fatal("legacy combined exe should not look like a split pack")
	}
	if legacy.EngineURL != legacy.WindowsURL || legacy.EngineSHA256 != legacy.WindowsSHA256 {
		t.Fatalf("legacy manifest did not fall back to windows fields: %+v", legacy)
	}
}

func TestPlanDownloadsSkipsMatchingEngineAndFetchesChangedPack(t *testing.T) {
	dir := t.TempDir()
	engine := []byte("engine-bytes-aaaaaaaa")
	packOld := []byte("pack-old")
	writeFile(t, enginePath(dir), engine)
	writeFile(t, packPath(dir), packOld)

	remote := Manifest{
		EngineURL:    "https://example.invalid/Grimhaven.exe",
		EngineSize:   int64(len(engine)),
		EngineSHA256: shaHex(engine),
		PckURL:       "https://example.invalid/Grimhaven.pck",
		PckSize:      8,
		PckSHA256:    shaHex([]byte("pack-new")),
	}
	needs, err := PlanDownloads(dir, remote, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(needs) != 1 || needs[0].Name != PackFileName {
		t.Fatalf("expected only the pack to download, got %+v", needs)
	}
}

func TestPlanDownloadsFetchesMissingEngine(t *testing.T) {
	dir := t.TempDir()
	remote := Manifest{
		EngineURL:    "https://example.invalid/Grimhaven.exe",
		EngineSize:   4,
		EngineSHA256: shaHex([]byte("engn")),
		PckURL:       "https://example.invalid/Grimhaven.pck",
		PckSize:      4,
		PckSHA256:    shaHex([]byte("pack")),
	}
	needs, err := PlanDownloads(dir, remote, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(needs) != 2 {
		t.Fatalf("expected engine and pack, got %+v", needs)
	}
}

func TestSyncDownloadsOnlyChangedPack(t *testing.T) {
	engine := []byte("ENGINE-PAYLOAD-0123456789")
	packOld := []byte("OLD-PACK")
	packNew := []byte("NEW-PACK-BYTES")
	var engineHits, packHits int
	var base string
	mux := http.NewServeMux()
	mux.HandleFunc("/version.json", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("User-Agent") != UserAgent {
			t.Errorf("missing User-Agent, got %q", r.Header.Get("User-Agent"))
		}
		writeManifest(w, base, engine, packNew)
	})
	mux.HandleFunc("/Grimhaven.exe", func(w http.ResponseWriter, r *http.Request) {
		engineHits++
		_, _ = w.Write(engine)
	})
	mux.HandleFunc("/Grimhaven.pck", func(w http.ResponseWriter, r *http.Request) {
		packHits++
		_, _ = w.Write(packNew)
	})
	srv := httptest.NewServer(mux)
	defer srv.Close()
	base = srv.URL

	home := t.TempDir()
	dir := gameDir(home)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	writeFile(t, enginePath(dir), engine)
	writeFile(t, packPath(dir), packOld)

	result := Sync(SyncOptions{
		HomeDir:     home,
		ManifestURL: srv.URL + "/version.json",
		APIURL:      srv.URL + "/missing-api",
		Client:      srv.Client(),
		GameRunning: func() bool { return false },
	})
	if result.Err != nil {
		t.Fatal(result.Err)
	}
	if engineHits != 0 {
		t.Fatalf("engine was redownloaded even though SHA-256 matched")
	}
	if packHits < 1 {
		t.Fatalf("expected the changed pack to download, got %d hits", packHits)
	}
	got, err := os.ReadFile(packPath(dir))
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != string(packNew) {
		t.Fatalf("pack was not replaced: %q", got)
	}
	if !result.Playable {
		t.Fatal("expected playable install")
	}
}

func TestSyncRejectsCorruptDownload(t *testing.T) {
	engine := []byte("ENGINE-PAYLOAD-0123456789")
	packGood := []byte("GOOD-PACK")
	var base string
	mux := http.NewServeMux()
	mux.HandleFunc("/version.json", func(w http.ResponseWriter, r *http.Request) {
		writeManifest(w, base, engine, packGood)
	})
	mux.HandleFunc("/Grimhaven.exe", func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write(engine)
	})
	mux.HandleFunc("/Grimhaven.pck", func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte("BAD!"))
	})
	srv := httptest.NewServer(mux)
	defer srv.Close()
	base = srv.URL

	home := t.TempDir()
	result := Sync(SyncOptions{
		HomeDir:     home,
		ManifestURL: srv.URL + "/version.json",
		APIURL:      srv.URL + "/api",
		Client:      srv.Client(),
		GameRunning: func() bool { return false },
	})
	if result.Err == nil {
		t.Fatal("expected corrupt download to fail")
	}
	if fileExists(packPath(gameDir(home))) {
		t.Fatal("corrupt pack should not be installed")
	}
	if fileExists(packPath(gameDir(home)) + ".part") {
		t.Fatal("partial download should be removed")
	}
}

func TestSyncOfflineFallbackEnablesPlay(t *testing.T) {
	home := t.TempDir()
	dir := gameDir(home)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	writeFile(t, enginePath(dir), []byte("local-engine"))
	writeFile(t, packPath(dir), []byte("local-pack"))

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "down", http.StatusBadGateway)
	}))
	defer srv.Close()

	result := Sync(SyncOptions{
		HomeDir:     home,
		ManifestURL: srv.URL + "/version.json",
		APIURL:      srv.URL + "/api",
		Client:      srv.Client(),
		GameRunning: func() bool { return false },
	})
	if !result.Offline {
		t.Fatal("expected offline result")
	}
	if !result.Playable {
		t.Fatal("offline fallback should keep PLAY available when local files exist")
	}
	if result.Err == nil || result.Message == "" {
		t.Fatal("offline status should include the exact error")
	}
}

func TestSyncBlocksWhenGameIsRunning(t *testing.T) {
	engine := []byte("ENGINE-PAYLOAD-0123456789")
	pack := []byte("PACK-BYTES")
	var base string
	mux := http.NewServeMux()
	mux.HandleFunc("/version.json", func(w http.ResponseWriter, r *http.Request) {
		writeManifest(w, base, engine, pack)
	})
	srv := httptest.NewServer(mux)
	defer srv.Close()
	base = srv.URL

	home := t.TempDir()
	result := Sync(SyncOptions{
		HomeDir:     home,
		ManifestURL: srv.URL + "/version.json",
		APIURL:      srv.URL + "/api",
		Client:      srv.Client(),
		GameRunning: func() bool { return true },
	})
	if !result.NeedsCloseGame {
		t.Fatal("expected close-game block")
	}
	if result.Message != "Please close Grimhaven so the update can finish" {
		t.Fatalf("unexpected message: %s", result.Message)
	}
}

func TestFetchManifestFollowsRedirectAndAPIFallback(t *testing.T) {
	engine := []byte("ENGINE")
	pack := []byte("PACK")
	var base string
	mux := http.NewServeMux()
	mux.HandleFunc("/version.json", func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "/real-version.json", http.StatusFound)
	})
	mux.HandleFunc("/real-version.json", func(w http.ResponseWriter, r *http.Request) {
		writeManifest(w, base, engine, pack)
	})
	mux.HandleFunc("/broken.json", func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "nope", http.StatusBadGateway)
	})
	mux.HandleFunc("/api", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(w, `{"assets":[{"name":"version.json","browser_download_url":"%s/real-version.json"}]}`, base)
	})
	srv := httptest.NewServer(mux)
	defer srv.Close()
	base = srv.URL

	m, err := FetchManifest(srv.Client(), srv.URL+"/version.json", srv.URL+"/api", nil)
	if err != nil {
		t.Fatal(err)
	}
	if m.PckSHA256 != shaHex(pack) {
		t.Fatalf("redirected manifest hash mismatch: %+v", m)
	}

	m, err = FetchManifest(srv.Client(), srv.URL+"/broken.json", srv.URL+"/api", nil)
	if err != nil {
		t.Fatal(err)
	}
	if !m.SplitPack() {
		t.Fatal("API fallback should load the split manifest")
	}
}

func TestLiveGitHubVersionJSON(t *testing.T) {
	if os.Getenv("GRIMHAVEN_SKIP_LIVE") == "1" {
		t.Skip("live fetch disabled")
	}
	client := newHTTPClient(20 * time.Second)
	m, err := FetchManifest(client, VersionURL, ReleaseAPIURL, nil)
	if err != nil {
		t.Fatalf("live GitHub version.json fetch failed: %v", err)
	}
	if m.Commit == "" || m.EngineURL == "" {
		t.Fatalf("live manifest missing required fields: %+v", m)
	}
	if !strings.Contains(m.EngineURL, "Grimhaven.exe") && !strings.Contains(m.WindowsURL, "Grimhaven.exe") {
		t.Fatalf("live manifest does not point at Grimhaven.exe: %+v", m)
	}
}

func writeManifest(w http.ResponseWriter, base string, engine, pack []byte) {
	_ = json.NewEncoder(w).Encode(map[string]any{
		"commit":         "abcdef1234567890",
		"short":          "abcdef1",
		"builtAt":        "2026-12-19T00:00:00Z",
		"tag":            "latest",
		"engineUrl":      base + "/Grimhaven.exe",
		"engineSize":     len(engine),
		"engineSha256":   shaHex(engine),
		"pckUrl":         base + "/Grimhaven.pck",
		"pckSize":        len(pack),
		"pckSha256":      shaHex(pack),
		"windowsUrl":     base + "/Grimhaven.exe",
		"windowsSize":    len(engine),
		"windowsSha256":  shaHex(engine),
		"launcherUrl":    base + "/GrimhavenLauncher.exe",
		"launcherSha256": "00",
	})
}

func shaHex(b []byte) string {
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

func writeFile(t *testing.T, path string, data []byte) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, data, 0o644); err != nil {
		t.Fatal(err)
	}
}
