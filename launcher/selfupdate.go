package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

func launcherNeedsUpdate(launcherPath, wantSHA string) bool {
	wantSHA = strings.TrimSpace(wantSHA)
	if launcherPath == "" || wantSHA == "" || !fileExists(launcherPath) {
		return false
	}
	got, _, err := sha256File(launcherPath)
	if err != nil {
		return false
	}
	return !strings.EqualFold(got, wantSHA)
}

func stageLauncherUpdate(opts SyncOptions, remote Manifest) (string, error) {
	if opts.LauncherPath == "" || remote.LauncherURL == "" || remote.LauncherSHA256 == "" {
		return "", fmt.Errorf("launcher update is missing path, url, or hash")
	}
	dir := filepath.Dir(opts.LauncherPath)
	staged := filepath.Join(dir, LauncherName+".new")
	need := FileNeed{
		Name:   LauncherName,
		URL:    remote.LauncherURL,
		Size:   remote.LauncherSize,
		SHA256: remote.LauncherSHA256,
		Dest:   staged,
	}
	if err := downloadAndReplace(opts.Client, need, opts.Progress, opts.Log); err != nil {
		_ = os.Remove(staged)
		_ = os.Remove(staged + ".part")
		return "", err
	}
	return staged, nil
}
