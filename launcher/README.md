# Grimhaven Windows launcher

`GrimhavenLauncher.exe` is the Windows entry point. Download it once from the rolling `latest` GitHub Release. It installs the game to `%LocalAppData%\Grimhaven\game\` and later updates only the files whose SHA-256 changed.

```bash
cd launcher
go test ./...
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -ldflags="-H windowsgui -s -w" -o GrimhavenLauncher.exe .
```

The launcher log is `%LocalAppData%\Grimhaven\launcher.log`.
