# Grimhaven Windows launcher

`GrimhavenLauncher.exe` is the Windows entry point. Download it once from the rolling `latest` GitHub Release. It installs the game to `%LocalAppData%\Grimhaven\game\` and later updates only the files whose SHA-256 changed.

Downloads use up to 8 parallel HTTP Range connections, with a single-stream fallback when a host ignores ranges. Full engine and pack downloads prefer the zstd payloads (`Grimhaven.exe.zst`, `Grimhaven.pck.zst`) and still verify the uncompressed SHA-256. When a local `Grimhaven.pck` is already installed, the launcher rebuilds the new pack from unchanged Godot files and only fetches the changed ranges. The status line shows MB/s, downloaded / total MB, and ETA. Older launchers still read `pckUrl`, `engineUrl`, and `launcherUrl`; this launcher replaces itself automatically when `launcherSha256` changes.

```bash
cd launcher
go test ./...
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -ldflags="-H windowsgui -s -w" -o GrimhavenLauncher.exe .
```

The launcher log is `%LocalAppData%\Grimhaven\launcher.log`.
