package main

import (
	"os"
	"path/filepath"
	"runtime"
)

func grimhavenHome() (string, error) {
	if override := os.Getenv("GRIMHAVEN_HOME"); override != "" {
		return override, nil
	}
	if runtime.GOOS == "windows" {
		base := os.Getenv("LOCALAPPDATA")
		if base == "" {
			home, err := os.UserHomeDir()
			if err != nil {
				return "", err
			}
			base = filepath.Join(home, "AppData", "Local")
		}
		return filepath.Join(base, "Grimhaven"), nil
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(home, ".grimhaven"), nil
}

func gameDir(home string) string {
	return filepath.Join(home, "game")
}

func logPath(home string) string {
	return filepath.Join(home, "launcher.log")
}

func enginePath(dir string) string {
	return filepath.Join(dir, EngineFileName)
}

func packPath(dir string) string {
	return filepath.Join(dir, PackFileName)
}

func localVersionPath(dir string) string {
	return filepath.Join(dir, VersionName)
}
