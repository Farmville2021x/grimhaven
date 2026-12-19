//go:build windows

package main

import (
	"os"
	"os/exec"
	"strings"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

func gameIsRunning() bool {
	snap, err := windows.CreateToolhelp32Snapshot(windows.TH32CS_SNAPPROCESS, 0)
	if err != nil {
		return fileLooksLocked(enginePathFromDefault())
	}
	defer windows.CloseHandle(snap)
	var entry windows.ProcessEntry32
	entry.Size = uint32(unsafe.Sizeof(entry))
	if err := windows.Process32First(snap, &entry); err != nil {
		return false
	}
	for {
		name := windows.UTF16ToString(entry.ExeFile[:])
		if strings.EqualFold(name, EngineFileName) {
			return true
		}
		if err := windows.Process32Next(snap, &entry); err != nil {
			break
		}
	}
	return false
}

func enginePathFromDefault() string {
	home, err := grimhavenHome()
	if err != nil {
		return ""
	}
	return enginePath(gameDir(home))
}

func fileLooksLocked(path string) bool {
	if path == "" {
		return false
	}
	if _, err := os.Stat(path); err != nil {
		return false
	}
	f, err := windows.Open(path, windows.O_RDWR, 0)
	if err != nil {
		return true
	}
	_ = windows.Close(f)
	return false
}

func launchGame(exePath, dir string) error {
	cmd := exec.Command(exePath, "--no-update")
	cmd.Dir = dir
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: false}
	return cmd.Start()
}
