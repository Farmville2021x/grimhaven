package main

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"os"
	"strings"
)

func sha256File(path string) (string, int64, error) {
	f, err := os.Open(path)
	if err != nil {
		return "", 0, err
	}
	defer f.Close()
	h := sha256.New()
	n, err := io.Copy(h, f)
	if err != nil {
		return "", n, err
	}
	return hex.EncodeToString(h.Sum(nil)), n, nil
}

func fileMatches(path, wantSHA string, wantSize int64) (bool, error) {
	info, err := os.Stat(path)
	if err != nil {
		if os.IsNotExist(err) {
			return false, nil
		}
		return false, err
	}
	if info.IsDir() || info.Size() <= 0 {
		return false, nil
	}
	if wantSize > 0 && info.Size() != wantSize {
		return false, nil
	}
	if strings.TrimSpace(wantSHA) == "" {
		return true, nil
	}
	got, _, err := sha256File(path)
	if err != nil {
		return false, err
	}
	return strings.EqualFold(got, wantSHA), nil
}

func verifyDownload(path string, wantSize int64, wantSHA string) error {
	info, err := os.Stat(path)
	if err != nil {
		return fmt.Errorf("downloaded file is missing: %w", err)
	}
	if wantSize > 0 && info.Size() != wantSize {
		return fmt.Errorf("downloaded size %d does not match expected %d", info.Size(), wantSize)
	}
	wantSHA = strings.TrimSpace(wantSHA)
	if wantSHA == "" {
		return fmt.Errorf("expected SHA-256 is empty")
	}
	got, _, err := sha256File(path)
	if err != nil {
		return fmt.Errorf("could not hash download: %w", err)
	}
	if !strings.EqualFold(got, wantSHA) {
		return fmt.Errorf("downloaded SHA-256 %s does not match expected %s", got, wantSHA)
	}
	return nil
}
