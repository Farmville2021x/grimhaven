package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestVerifyDownloadRejectsEmptySHA256(t *testing.T) {
	path := filepath.Join(t.TempDir(), "file.bin")
	payload := []byte("grimhaven-download-bytes")
	if err := os.WriteFile(path, payload, 0o644); err != nil {
		t.Fatal(err)
	}

	for _, empty := range []string{"", " ", "\t", "\n", "  \t  "} {
		err := verifyDownload(path, int64(len(payload)), empty)
		if err == nil {
			t.Fatalf("expected empty SHA-256 %q to be rejected", empty)
		}
		if !strings.Contains(strings.ToLower(err.Error()), "sha-256") {
			t.Fatalf("empty SHA-256 error should mention SHA-256, got %q", err)
		}
	}

	if err := verifyDownload(path, int64(len(payload)), shaHex(payload)); err != nil {
		t.Fatalf("matching SHA-256 should still pass: %v", err)
	}
}
