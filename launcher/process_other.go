//go:build !windows

package main

func gameIsRunning() bool {
	return false
}

func launchGame(exePath, dir string) error {
	return errNotWindows
}
