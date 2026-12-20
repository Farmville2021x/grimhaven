package main

import (
	"encoding/json"
	"fmt"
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
	Name      string
	URL       string
	Size      int64
	SHA256    string
	Dest      string
	ZstURL    string
	ZstSize   int64
	ZstSHA256 string
	PatchPack bool
}

type SyncOptions struct {
	HomeDir            string
	ManifestURL        string
	APIURL             string
	Client             *http.Client
	Log                *Logger
	Repair             bool
	Progress           func(Progress)
	GameRunning        func() bool
	LauncherPath       string
	AutoUpdateLauncher bool
}

type SyncResult struct {
	Local            Manifest
	Remote           Manifest
	Playable         bool
	Offline          bool
	Updated          bool
	NeedsCloseGame   bool
	LauncherOutdated bool
	LauncherRestart  bool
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
			Name:      EngineFileName,
			URL:       remote.EngineURL,
			Size:      remote.EngineSize,
			SHA256:    remote.EngineSHA256,
			Dest:      enginePath(dir),
			ZstURL:    remote.EngineZstURL,
			ZstSize:   remote.EngineZstSize,
			ZstSHA256: remote.EngineZstSHA256,
		})
	}
	if remote.SplitPack() {
		packNeed, err := needsFile(packPath(dir), remote.PckSHA256, remote.PckSize, repair)
		if err != nil {
			return nil, err
		}
		if packNeed {
			needs = append(needs, FileNeed{
				Name:      PackFileName,
				URL:       remote.PckURL,
				Size:      remote.PckSize,
				SHA256:    remote.PckSHA256,
				Dest:      packPath(dir),
				ZstURL:    remote.PckZstURL,
				ZstSize:   remote.PckZstSize,
				ZstSHA256: remote.PckZstSHA256,
				PatchPack: true,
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
	if launcherNeedsUpdate(opts.LauncherPath, remote.LauncherSHA256) {
		result.LauncherOutdated = true
		if opts.AutoUpdateLauncher {
			if opts.Log != nil {
				opts.Log.Printf("launcher is outdated; downloading %s", remote.LauncherURL)
			}
			if opts.Progress != nil {
				opts.Progress(Progress{Phase: "Updating launcher", File: LauncherName})
			}
			staged, stageErr := stageLauncherUpdate(opts, remote)
			if stageErr != nil {
				if opts.Log != nil {
					opts.Log.Printf("launcher self-update download failed: %v", stageErr)
				}
			} else if applyErr := applyLauncherUpdate(opts.LauncherPath, staged, opts.Log); applyErr != nil {
				if opts.Log != nil {
					opts.Log.Printf("launcher self-update could not restart: %v", applyErr)
				}
			} else {
				result.LauncherRestart = true
				result.Message = "Restarting to finish the launcher update"
				result.Playable = localInstallPlayable(dir, remote.SplitPack())
				return result
			}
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

	if need.PatchPack && fileExists(need.Dest) {
		if log != nil {
			log.Printf("trying incremental pack sync for %s", need.Name)
		}
		if _, err := syncPackIncremental(client, need.Dest, need.URL, part, need.Size, need.SHA256, progress, log); err == nil {
			if err := replaceFile(part, need.Dest); err != nil {
				_ = os.Remove(part)
				return err
			}
			if log != nil {
				log.Printf("installed patched %s", need.Name)
			}
			return nil
		} else if log != nil {
			log.Printf("incremental pack sync failed (%v); downloading full pack", err)
			_ = os.Remove(part)
		}
	}

	if strings.TrimSpace(need.ZstURL) != "" {
		if err := downloadCompressedAndReplace(client, need, part, progress, log); err == nil {
			return nil
		} else if log != nil {
			log.Printf("compressed download failed for %s (%v); falling back to uncompressed", need.Name, err)
			_ = os.Remove(part)
			_ = os.Remove(part + ".zst")
		}
	}

	if err := downloadFile(client, downloadTarget{
		URL:    need.URL,
		Dest:   part,
		Name:   need.Name,
		Size:   need.Size,
		SHA256: need.SHA256,
	}, progress, log); err != nil {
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
		info, _ := os.Stat(need.Dest)
		size := need.Size
		if info != nil {
			size = info.Size()
		}
		log.Printf("installed %s (%d bytes)", need.Name, size)
	}
	return nil
}

func downloadCompressedAndReplace(client *http.Client, need FileNeed, part string, progress func(Progress), log *Logger) error {
	zstPart := part + ".zst"
	_ = os.Remove(zstPart)
	if log != nil {
		log.Printf("downloading compressed %s from %s", need.Name, need.ZstURL)
	}
	if err := downloadFile(client, downloadTarget{
		URL:    need.ZstURL,
		Dest:   zstPart,
		Name:   need.Name,
		Size:   need.ZstSize,
		SHA256: need.ZstSHA256,
	}, progress, log); err != nil {
		_ = os.Remove(zstPart)
		return err
	}
	if progress != nil {
		progress(Progress{Phase: "Unpacking " + friendlyName(need.Name), File: need.Name, Downloaded: need.ZstSize, Total: need.ZstSize})
	}
	if err := decompressZstdFile(zstPart, part); err != nil {
		_ = os.Remove(zstPart)
		_ = os.Remove(part)
		return err
	}
	_ = os.Remove(zstPart)
	if err := verifyDownload(part, need.Size, need.SHA256); err != nil {
		_ = os.Remove(part)
		return err
	}
	if err := replaceFile(part, need.Dest); err != nil {
		_ = os.Remove(part)
		return err
	}
	if log != nil {
		log.Printf("installed %s from zstd payload", need.Name)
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
	eta := formatETA(p)
	if p.Total > 0 {
		return fmt.Sprintf("%s… %.1f / %.1f MB (%d%%) — %.1f MB/s%s", phase, gotMB, totalMB, pct, speedMB, eta)
	}
	return fmt.Sprintf("%s… %.1f MB — %.1f MB/s%s", phase, gotMB, speedMB, eta)
}

func formatETA(p Progress) string {
	if p.BytesPerSec <= 1 || p.Total <= p.Downloaded {
		return ""
	}
	secs := int((float64(p.Total-p.Downloaded) / p.BytesPerSec) + 0.5)
	if secs < 1 {
		secs = 1
	}
	if secs < 60 {
		return fmt.Sprintf(" — ETA %ds", secs)
	}
	if secs < 3600 {
		return fmt.Sprintf(" — ETA %dm %02ds", secs/60, secs%60)
	}
	return fmt.Sprintf(" — ETA %dh %02dm", secs/3600, (secs%3600)/60)
}

func replaceFile(src, dest string) error {
	if err := os.Rename(src, dest); err == nil {
		return nil
	}
	_ = os.Remove(dest)
	return os.Rename(src, dest)
}
