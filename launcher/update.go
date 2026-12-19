package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

type Progress struct {
	Phase       string
	File        string
	Downloaded  int64
	Total       int64
	BytesPerSec float64
}

type FileNeed struct {
	Name   string
	URL    string
	Size   int64
	SHA256 string
	Dest   string
}

type SyncOptions struct {
	HomeDir      string
	ManifestURL  string
	APIURL       string
	Client       *http.Client
	Log          *Logger
	Repair       bool
	Progress     func(Progress)
	GameRunning  func() bool
	LauncherPath string
}

type SyncResult struct {
	Local            Manifest
	Remote           Manifest
	Playable         bool
	Offline          bool
	Updated          bool
	NeedsCloseGame   bool
	LauncherOutdated bool
	LauncherURL      string
	Message          string
	Err              error
}

func localInstallPlayable(dir string, split bool) bool {
	engine := enginePath(dir)
	info, err := os.Stat(engine)
	if err != nil || info.IsDir() || info.Size() <= 0 {
		return false
	}
	if !split {
		return info.Size() > 10*1024*1024 || fileExists(packPath(dir))
	}
	pack, err := os.Stat(packPath(dir))
	return err == nil && !pack.IsDir() && pack.Size() > 0
}

func fileExists(path string) bool {
	info, err := os.Stat(path)
	return err == nil && !info.IsDir()
}

func loadLocalManifest(dir string) Manifest {
	data, err := os.ReadFile(localVersionPath(dir))
	if err != nil {
		return Manifest{}
	}
	m, err := ParseManifest(data)
	if err != nil {
		var raw Manifest
		if json.Unmarshal(data, &raw) == nil {
			raw.normalize()
			return raw
		}
		return Manifest{}
	}
	return m
}

func saveLocalManifest(dir string, m Manifest) error {
	payload, err := json.MarshalIndent(m, "", "  ")
	if err != nil {
		return err
	}
	payload = append(payload, '\n')
	tmp := localVersionPath(dir) + ".part"
	if err := os.WriteFile(tmp, payload, 0o644); err != nil {
		return err
	}
	return replaceFile(tmp, localVersionPath(dir))
}

func PlanDownloads(dir string, remote Manifest, repair bool) ([]FileNeed, error) {
	var needs []FileNeed
	engineNeed, err := needsFile(enginePath(dir), remote.EngineSHA256, remote.EngineSize, repair)
	if err != nil {
		return nil, err
	}
	if engineNeed {
		needs = append(needs, FileNeed{
			Name:   EngineFileName,
			URL:    remote.EngineURL,
			Size:   remote.EngineSize,
			SHA256: remote.EngineSHA256,
			Dest:   enginePath(dir),
		})
	}
	if remote.SplitPack() {
		packNeed, err := needsFile(packPath(dir), remote.PckSHA256, remote.PckSize, repair)
		if err != nil {
			return nil, err
		}
		if packNeed {
			needs = append(needs, FileNeed{
				Name:   PackFileName,
				URL:    remote.PckURL,
				Size:   remote.PckSize,
				SHA256: remote.PckSHA256,
				Dest:   packPath(dir),
			})
		}
	}
	return needs, nil
}

func needsFile(path, wantSHA string, wantSize int64, repair bool) (bool, error) {
	if !fileExists(path) {
		return true, nil
	}
	if strings.TrimSpace(wantSHA) == "" && wantSize <= 0 && !repair {
		return false, nil
	}
	ok, err := fileMatches(path, wantSHA, wantSize)
	if err != nil {
		return false, err
	}
	return !ok, nil
}

func Sync(opts SyncOptions) SyncResult {
	if opts.ManifestURL == "" {
		opts.ManifestURL = VersionURL
	}
	if opts.APIURL == "" {
		opts.APIURL = ReleaseAPIURL
	}
	if opts.Client == nil {
		opts.Client = newHTTPClient(0)
	}
	if opts.GameRunning == nil {
		opts.GameRunning = gameIsRunning
	}
	home := opts.HomeDir
	if home == "" {
		var err error
		home, err = grimhavenHome()
		if err != nil {
			return SyncResult{Err: err, Message: err.Error()}
		}
	}
	dir := gameDir(home)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return SyncResult{Err: err, Message: err.Error()}
	}
	local := loadLocalManifest(dir)
	result := SyncResult{Local: local}

	checkClient := opts.Client
	if checkClient.Timeout == 0 {
		clone := *opts.Client
		clone.Timeout = 20 * time.Second
		checkClient = &clone
	}
	remote, err := FetchManifest(checkClient, opts.ManifestURL, opts.APIURL, opts.Log)
	if err != nil {
		result.Offline = true
		result.Err = err
		result.Playable = localInstallPlayable(dir, fileExists(packPath(dir)))
		if result.Playable {
			result.Message = err.Error()
		} else {
			result.Message = fmt.Sprintf("%s (%v)", errOfflineNoInstall.Error(), err)
		}
		if opts.Log != nil {
			opts.Log.Printf("offline: %s", result.Message)
		}
		return result
	}
	result.Remote = remote
	result.LauncherURL = remote.LauncherURL
	if remote.LauncherSHA256 != "" && opts.LauncherPath != "" && fileExists(opts.LauncherPath) {
		got, _, hashErr := sha256File(opts.LauncherPath)
		if hashErr == nil && !strings.EqualFold(got, remote.LauncherSHA256) {
			result.LauncherOutdated = true
		}
	}

	needs, err := PlanDownloads(dir, remote, opts.Repair)
	if err != nil {
		result.Err = err
		result.Message = err.Error()
		result.Playable = localInstallPlayable(dir, remote.SplitPack())
		return result
	}
	if len(needs) == 0 {
		if err := saveLocalManifest(dir, remote); err != nil && opts.Log != nil {
			opts.Log.Printf("could not save version.json: %v", err)
		}
		result.Local = remote
		result.Playable = localInstallPlayable(dir, remote.SplitPack())
		result.Message = "Up to date"
		return result
	}

	if opts.GameRunning() {
		result.NeedsCloseGame = true
		result.Err = errGameRunning
		result.Message = errGameRunning.Error()
		result.Playable = localInstallPlayable(dir, remote.SplitPack())
		if opts.Log != nil {
			opts.Log.Printf("update blocked: Grimhaven.exe is running")
		}
		return result
	}

	for _, need := range needs {
		if opts.Log != nil {
			opts.Log.Printf("downloading %s from %s", need.Name, need.URL)
		}
		if err := downloadAndReplace(opts.Client, need, opts.Progress, opts.Log); err != nil {
			result.Err = err
			result.Message = err.Error()
			result.Playable = localInstallPlayable(dir, remote.SplitPack())
			if opts.Log != nil {
				opts.Log.Printf("download failed: %v", err)
			}
			return result
		}
		result.Updated = true
	}

	if err := saveLocalManifest(dir, remote); err != nil {
		result.Err = err
		result.Message = err.Error()
		result.Playable = localInstallPlayable(dir, remote.SplitPack())
		return result
	}
	result.Local = remote
	result.Playable = localInstallPlayable(dir, remote.SplitPack())
	if result.Playable {
		result.Message = "Up to date"
	} else {
		result.Err = fmt.Errorf("install finished but Grimhaven files are missing")
		result.Message = result.Err.Error()
	}
	return result
}

func downloadAndReplace(client *http.Client, need FileNeed, progress func(Progress), log *Logger) error {
	if client == nil {
		client = newHTTPClient(0)
	}
	part := need.Dest + ".part"
	_ = os.Remove(part)
	if err := os.MkdirAll(filepath.Dir(need.Dest), 0o755); err != nil {
		return err
	}
	req, err := http.NewRequest(http.MethodGet, need.URL, nil)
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
		return fmt.Errorf("HTTP %d while downloading %s", resp.StatusCode, need.Name)
	}
	out, err := os.Create(part)
	if err != nil {
		return err
	}
	total := need.Size
	if total <= 0 && resp.ContentLength > 0 {
		total = resp.ContentLength
	}
	phase := "Downloading " + friendlyName(need.Name)
	started := time.Now()
	var downloaded int64
	buf := make([]byte, 64*1024)
	lastReport := time.Time{}
	for {
		n, readErr := resp.Body.Read(buf)
		if n > 0 {
			if _, err := out.Write(buf[:n]); err != nil {
				out.Close()
				_ = os.Remove(part)
				return err
			}
			downloaded += int64(n)
			if progress != nil && time.Since(lastReport) > 80*time.Millisecond {
				elapsed := time.Since(started).Seconds()
				speed := 0.0
				if elapsed > 0 {
					speed = float64(downloaded) / elapsed
				}
				progress(Progress{Phase: phase, File: need.Name, Downloaded: downloaded, Total: total, BytesPerSec: speed})
				lastReport = time.Now()
			}
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			out.Close()
			_ = os.Remove(part)
			return readErr
		}
	}
	if err := out.Close(); err != nil {
		_ = os.Remove(part)
		return err
	}
	if progress != nil {
		elapsed := time.Since(started).Seconds()
		speed := 0.0
		if elapsed > 0 {
			speed = float64(downloaded) / elapsed
		}
		progress(Progress{Phase: phase, File: need.Name, Downloaded: downloaded, Total: total, BytesPerSec: speed})
	}
	if err := verifyDownload(part, need.Size, need.SHA256); err != nil {
		_ = os.Remove(part)
		if log != nil {
			log.Printf("rejected %s: %v", need.Name, err)
		}
		return err
	}
	if err := replaceFile(part, need.Dest); err != nil {
		_ = os.Remove(part)
		return err
	}
	if log != nil {
		log.Printf("installed %s (%d bytes)", need.Name, downloaded)
	}
	return nil
}

func friendlyName(name string) string {
	switch name {
	case PackFileName:
		return "game pack"
	case EngineFileName:
		return "engine"
	default:
		return name
	}
}

func FormatProgress(p Progress) string {
	gotMB := float64(p.Downloaded) / (1024 * 1024)
	totalMB := float64(p.Total) / (1024 * 1024)
	pct := 0
	if p.Total > 0 {
		pct = int((100 * p.Downloaded) / p.Total)
		if pct > 100 {
			pct = 100
		}
	}
	speedMB := p.BytesPerSec / (1024 * 1024)
	phase := p.Phase
	if phase == "" {
		phase = "Downloading"
	}
	if p.Total > 0 {
		return fmt.Sprintf("%s… %.1f / %.1f MB (%d%%) — %.1f MB/s", phase, gotMB, totalMB, pct, speedMB)
	}
	return fmt.Sprintf("%s… %.1f MB — %.1f MB/s", phase, gotMB, speedMB)
}

func replaceFile(src, dest string) error {
	if err := os.Rename(src, dest); err == nil {
		return nil
	}
	_ = os.Remove(dest)
	return os.Rename(src, dest)
}
