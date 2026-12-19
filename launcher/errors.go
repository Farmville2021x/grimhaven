package main

import "errors"

var (
	errNotWindows       = errors.New("GrimhavenLauncher is a Windows application")
	errGameRunning      = errors.New("Please close Grimhaven so the update can finish")
	errOfflineNoInstall = errors.New("GitHub is unreachable and Grimhaven is not installed")
)
