//go:build windows

package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
)

func applyLauncherUpdate(currentPath, stagedPath string, log *Logger) error {
	cmdPath := filepath.Join(filepath.Dir(currentPath), "_grimhaven_launcher_update.cmd")
	script := launcherUpdateScript(currentPath, stagedPath, os.Getpid())
	if err := os.WriteFile(cmdPath, []byte(script), 0o644); err != nil {
		return err
	}
	cmd := exec.Command("cmd.exe", "/c", cmdPath)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	if err := cmd.Start(); err != nil {
		return err
	}
	if log != nil {
		log.Printf("launcher self-update staged; restarting via %s", cmdPath)
	}
	return nil
}

func launcherUpdateScript(currentPath, stagedPath string, pid int) string {
	return fmt.Sprintf(""+
		"@echo off\r\n"+
		"set \"OLD=%s\"\r\n"+
		"set \"NEW=%s\"\r\n"+
		"set \"PID=%d\"\r\n"+
		":waitpid\r\n"+
		"tasklist /FI \"PID eq %%PID%%\" | find \"%%PID%%\" >nul\r\n"+
		"if not errorlevel 1 (\r\n"+
		"  ping -n 2 127.0.0.1 >nul\r\n"+
		"  goto waitpid\r\n"+
		")\r\n"+
		"move /Y \"%%NEW%%\" \"%%OLD%%\"\r\n"+
		"start \"\" \"%%OLD%%\"\r\n"+
		"del \"%%~f0\"\r\n",
		currentPath, stagedPath, pid)
}
