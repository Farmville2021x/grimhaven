//go:build !windows

package main

import (
	"fmt"
	"os"
)

func main() {
	fmt.Fprintln(os.Stderr, "GrimhavenLauncher.exe is a Windows GUI application. Cross-compile with GOOS=windows GOARCH=amd64.")
	os.Exit(1)
}
