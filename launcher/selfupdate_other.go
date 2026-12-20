//go:build !windows

package main

func applyLauncherUpdate(currentPath, stagedPath string, log *Logger) error {
	return errNotWindows
}

func launcherUpdateScript(currentPath, stagedPath string, pid int) string {
	return ""
}
