//go:build windows

package main

import (
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"sync"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	windowClass = "GrimhavenLauncherWnd"
	baseWidth   = 560
	baseHeight  = 360
	wmAppSync   = 0x8001
	wmAppDone   = 0x8002
)

const (
	wsOverlapped     = 0x00000000
	wsCaption        = 0x00C00000
	wsSysMenu        = 0x00080000
	wsMinimizeBox    = 0x00020000
	wsVisible        = 0x10000000
	wsClipChildren   = 0x02000000
	cwUseDefault     = 0x80000000
	swShow           = 5
	idiApplication   = 32512
	idcArrow         = 32512
	colorWindow      = 5
	wmDestroy        = 0x0002
	wmPaint          = 0x000F
	wmClose          = 0x0010
	wmEraseBkgnd     = 0x0014
	wmSetCursor      = 0x0020
	wmGetMinMaxInfo  = 0x0024
	wmLButtonDown    = 0x0201
	wmLButtonUp      = 0x0202
	wmMouseMove      = 0x0200
	wmMouseLeave     = 0x02A3
	wmDpiChanged     = 0x02E0
	dtLeft           = 0x0000
	dtCenter         = 0x0001
	dtVCenter        = 0x0004
	dtWordBreak      = 0x0010
	dtSingleLine     = 0x0020
	dtEndEllipsis    = 0x8000
	transparent      = 1
	psSolid          = 0
	fwNormal         = 400
	fwSemibold       = 600
	defaultCharset   = 1
	cleartypeQuality = 5
	srcCopy          = 0x00CC0020
	dibRGBColors     = 0
	biRGB            = 0
	tmeLeave         = 0x00000002
	smCxScreen       = 0
	smCyScreen       = 1
	swpNoZOrder      = 0x0004
	swpNoActivate    = 0x0010
)

type wndClassEx struct {
	Size       uint32
	Style      uint32
	WndProc    uintptr
	ClsExtra   int32
	WndExtra   int32
	Instance   windows.Handle
	Icon       windows.Handle
	Cursor     windows.Handle
	Background windows.Handle
	MenuName   *uint16
	ClassName  *uint16
	IconSm     windows.Handle
}

type point struct{ X, Y int32 }
type rect struct{ Left, Top, Right, Bottom int32 }
type msg struct {
	Hwnd    windows.Handle
	Message uint32
	WParam  uintptr
	LParam  uintptr
	Time    uint32
	Pt      point
}
type paintStruct struct {
	Hdc         windows.Handle
	Erase       int32
	RcPaint     rect
	Restore     int32
	IncUpdate   int32
	RgbReserved [32]byte
}
type minMaxInfo struct {
	Reserved     point
	MaxSize      point
	MaxPosition  point
	MinTrackSize point
	MaxTrackSize point
}
type trackMouseEvent struct {
	Size      uint32
	Flags     uint32
	Hwnd      windows.Handle
	HoverTime uint32
}
type bitmapInfoHeader struct {
	Size          uint32
	Width         int32
	Height        int32
	Planes        uint16
	BitCount      uint16
	Compression   uint32
	SizeImage     uint32
	XPelsPerMeter int32
	YPelsPerMeter int32
	ClrUsed       uint32
	ClrImportant  uint32
}
type bitmapInfo struct {
	Header bitmapInfoHeader
	Colors [1]uint32
}

type uiState struct {
	mu              sync.Mutex
	hwnd            windows.Handle
	dpi             int32
	installed       string
	latest          string
	status          string
	progress        float64
	progressVisible bool
	playEnabled     bool
	busy            bool
	actionLabel     string
	banner          bool
	launcherURL     string
	needsRetry      bool
	hoverPlay       bool
	hoverAction     bool
	hoverBanner     bool
	playable        bool
}

type buttonHit struct {
	id   string
	rect rect
}

var (
	user32   = windows.NewLazySystemDLL("user32.dll")
	gdi32    = windows.NewLazySystemDLL("gdi32.dll")
	kernel32 = windows.NewLazySystemDLL("kernel32.dll")
	shcore   = windows.NewLazySystemDLL("shcore.dll")

	procRegisterClassExW       = user32.NewProc("RegisterClassExW")
	procCreateWindowExW        = user32.NewProc("CreateWindowExW")
	procDefWindowProcW         = user32.NewProc("DefWindowProcW")
	procShowWindow             = user32.NewProc("ShowWindow")
	procUpdateWindow           = user32.NewProc("UpdateWindow")
	procGetMessageW            = user32.NewProc("GetMessageW")
	procTranslateMessage       = user32.NewProc("TranslateMessage")
	procDispatchMessageW       = user32.NewProc("DispatchMessageW")
	procPostQuitMessage        = user32.NewProc("PostQuitMessage")
	procPostMessageW           = user32.NewProc("PostMessageW")
	procBeginPaint             = user32.NewProc("BeginPaint")
	procEndPaint               = user32.NewProc("EndPaint")
	procGetClientRect          = user32.NewProc("GetClientRect")
	procInvalidateRect         = user32.NewProc("InvalidateRect")
	procLoadCursorW            = user32.NewProc("LoadCursorW")
	procLoadIconW              = user32.NewProc("LoadIconW")
	procGetSystemMetrics       = user32.NewProc("GetSystemMetrics")
	procSetWindowPos           = user32.NewProc("SetWindowPos")
	procAdjustWindowRectEx     = user32.NewProc("AdjustWindowRectEx")
	procTrackMouseEvent        = user32.NewProc("TrackMouseEvent")
	procSetProcessDPIAware     = user32.NewProc("SetProcessDPIAware")
	procGetDpiForWindow        = user32.NewProc("GetDpiForWindow")
	procGetDpiForSystem        = user32.NewProc("GetDpiForSystem")
	procDrawTextW              = user32.NewProc("DrawTextW")
	procFillRect               = user32.NewProc("FillRect")
	procSetProcessDpiAwareness = shcore.NewProc("SetProcessDpiAwareness")
	procGetModuleHandleW       = kernel32.NewProc("GetModuleHandleW")
	procCreateSolidBrush       = gdi32.NewProc("CreateSolidBrush")
	procDeleteObject           = gdi32.NewProc("DeleteObject")
	procCreateFontW            = gdi32.NewProc("CreateFontW")
	procSelectObject           = gdi32.NewProc("SelectObject")
	procSetBkMode              = gdi32.NewProc("SetBkMode")
	procSetTextColor           = gdi32.NewProc("SetTextColor")
	procCreateCompatibleDC     = gdi32.NewProc("CreateCompatibleDC")
	procCreateDIBSection       = gdi32.NewProc("CreateDIBSection")
	procBitBlt                 = gdi32.NewProc("BitBlt")
	procDeleteDC               = gdi32.NewProc("DeleteDC")
	procCreatePen              = gdi32.NewProc("CreatePen")
	procRectangle              = gdi32.NewProc("Rectangle")
	procRoundRect              = gdi32.NewProc("RoundRect")
	procMoveToEx               = gdi32.NewProc("MoveToEx")
	procLineTo                 = gdi32.NewProc("LineTo")

	ui         uiState
	logger     *Logger
	homeDir    string
	gameFolder string
	hits       []buttonHit
	tracking   bool
	titleFont  windows.Handle
	subFont    windows.Handle
	bodyFont   windows.Handle
	smallFont  windows.Handle
	buttonFont windows.Handle
	bgBrush    windows.Handle
)

func runGUI() {
	runtime.LockOSThread()
	enableDPIAwareness()

	var err error
	homeDir, err = grimhavenHome()
	if err != nil {
		homeDir = filepath.Join(os.TempDir(), "Grimhaven")
	}
	_ = os.MkdirAll(homeDir, 0o755)
	gameFolder = gameDir(homeDir)
	_ = os.MkdirAll(gameFolder, 0o755)
	logger = NewLogger(logPath(homeDir))
	logger.Printf("launcher starting")

	ui.dpi = 96
	ui.installed = "Not installed"
	ui.latest = "…"
	ui.status = "Checking for updates…"
	ui.actionLabel = "Check for Updates"
	ui.playEnabled = false
	ui.busy = true

	instance, _, _ := procGetModuleHandleW.Call(0)
	className := windows.StringToUTF16Ptr(windowClass)
	cursor, _, _ := procLoadCursorW.Call(0, uintptr(idcArrow))
	icon, _, _ := procLoadIconW.Call(0, uintptr(idiApplication))
	bgBrush = createBrush(0x0b0e12)
	wndProc := syscall.NewCallback(windowProc)
	cls := wndClassEx{
		Size:       uint32(unsafe.Sizeof(wndClassEx{})),
		WndProc:    wndProc,
		Instance:   windows.Handle(instance),
		Icon:       windows.Handle(icon),
		Cursor:     windows.Handle(cursor),
		Background: bgBrush,
		ClassName:  className,
		IconSm:     windows.Handle(icon),
	}
	if atom, _, err := procRegisterClassExW.Call(uintptr(unsafe.Pointer(&cls))); atom == 0 {
		logger.Printf("RegisterClassEx failed: %v", err)
		return
	}

	dpi := systemDPI()
	ui.dpi = dpi
	clientW := scale(baseWidth, dpi)
	clientH := scale(baseHeight, dpi)
	style := uintptr(wsOverlapped | wsCaption | wsSysMenu | wsMinimizeBox | wsClipChildren)
	wr := rect{0, 0, clientW, clientH}
	procAdjustWindowRectEx.Call(uintptr(unsafe.Pointer(&wr)), style, 0, 0)
	winW := wr.Right - wr.Left
	winH := wr.Bottom - wr.Top
	screenW, _, _ := procGetSystemMetrics.Call(smCxScreen)
	screenH, _, _ := procGetSystemMetrics.Call(smCyScreen)
	x := (int32(screenW) - winW) / 2
	y := (int32(screenH) - winH) / 2

	hwnd, _, err := procCreateWindowExW.Call(
		0,
		uintptr(unsafe.Pointer(className)),
		uintptr(unsafe.Pointer(windows.StringToUTF16Ptr("Grimhaven"))),
		style|wsVisible,
		uintptr(x), uintptr(y), uintptr(winW), uintptr(winH),
		0, 0, instance, 0,
	)
	if hwnd == 0 {
		logger.Printf("CreateWindowEx failed: %v", err)
		return
	}
	ui.hwnd = windows.Handle(hwnd)
	if windowDPI := dpiForWindow(ui.hwnd); windowDPI > 0 {
		ui.dpi = windowDPI
	}
	recreateFonts(ui.dpi)
	procShowWindow.Call(hwnd, swShow)
	procUpdateWindow.Call(hwnd)
	go startSync(false)

	var m msg
	for {
		ret, _, _ := procGetMessageW.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0)
		if int32(ret) <= 0 {
			break
		}
		procTranslateMessage.Call(uintptr(unsafe.Pointer(&m)))
		procDispatchMessageW.Call(uintptr(unsafe.Pointer(&m)))
	}
}

func windowProc(hwnd windows.Handle, msg uint32, wParam, lParam uintptr) uintptr {
	switch msg {
	case wmEraseBkgnd:
		return 1
	case wmPaint:
		paint(hwnd)
		return 0
	case wmMouseMove:
		x, y := int32(int16(lParam&0xffff)), int32(int16((lParam>>16)&0xffff))
		updateHover(x, y)
		if !tracking {
			tme := trackMouseEvent{Size: uint32(unsafe.Sizeof(trackMouseEvent{})), Flags: tmeLeave, Hwnd: hwnd}
			procTrackMouseEvent.Call(uintptr(unsafe.Pointer(&tme)))
			tracking = true
		}
		return 0
	case wmMouseLeave:
		tracking = false
		ui.mu.Lock()
		ui.hoverPlay, ui.hoverAction, ui.hoverBanner = false, false, false
		ui.mu.Unlock()
		invalidate(hwnd)
		return 0
	case wmLButtonUp:
		x, y := int32(int16(lParam&0xffff)), int32(int16((lParam>>16)&0xffff))
		handleClick(x, y)
		return 0
	case wmAppSync:
		invalidate(hwnd)
		return 0
	case wmAppDone:
		invalidate(hwnd)
		return 0
	case wmDpiChanged:
		ui.dpi = int32(wParam & 0xffff)
		recreateFonts(ui.dpi)
		suggested := (*rect)(unsafe.Pointer(lParam))
		procSetWindowPos.Call(uintptr(hwnd), 0, uintptr(suggested.Left), uintptr(suggested.Top), uintptr(suggested.Right-suggested.Left), uintptr(suggested.Bottom-suggested.Top), swpNoZOrder|swpNoActivate)
		invalidate(hwnd)
		return 0
	case wmGetMinMaxInfo:
		dpi := ui.dpi
		if dpi <= 0 {
			dpi = 96
		}
		mmi := (*minMaxInfo)(unsafe.Pointer(lParam))
		style := uintptr(wsOverlapped | wsCaption | wsSysMenu | wsMinimizeBox | wsClipChildren)
		wr := rect{0, 0, scale(baseWidth, dpi), scale(baseHeight, dpi)}
		procAdjustWindowRectEx.Call(uintptr(unsafe.Pointer(&wr)), style, 0, 0)
		mmi.MinTrackSize = point{wr.Right - wr.Left, wr.Bottom - wr.Top}
		mmi.MaxTrackSize = mmi.MinTrackSize
		return 0
	case wmDestroy:
		procPostQuitMessage.Call(0)
		return 0
	}
	ret, _, _ := procDefWindowProcW.Call(uintptr(hwnd), uintptr(msg), wParam, lParam)
	return ret
}

func paint(hwnd windows.Handle) {
	var ps paintStruct
	hdc, _, _ := procBeginPaint.Call(uintptr(hwnd), uintptr(unsafe.Pointer(&ps)))
	defer procEndPaint.Call(uintptr(hwnd), uintptr(unsafe.Pointer(&ps)))

	var rc rect
	procGetClientRect.Call(uintptr(hwnd), uintptr(unsafe.Pointer(&rc)))
	width, height := rc.Right-rc.Left, rc.Bottom-rc.Top
	memDC, _, _ := procCreateCompatibleDC.Call(hdc)
	var bits unsafe.Pointer
	bmi := bitmapInfo{Header: bitmapInfoHeader{
		Size:        uint32(unsafe.Sizeof(bitmapInfoHeader{})),
		Width:       width,
		Height:      -height,
		Planes:      1,
		BitCount:    32,
		Compression: biRGB,
	}}
	bmp, _, _ := procCreateDIBSection.Call(memDC, uintptr(unsafe.Pointer(&bmi)), dibRGBColors, uintptr(unsafe.Pointer(&bits)), 0, 0)
	oldBmp, _, _ := procSelectObject.Call(memDC, bmp)
	drawUI(windows.Handle(memDC), width, height)
	procBitBlt.Call(hdc, 0, 0, uintptr(width), uintptr(height), memDC, 0, 0, srcCopy)
	procSelectObject.Call(memDC, oldBmp)
	procDeleteObject.Call(bmp)
	procDeleteDC.Call(memDC)
}

func drawUI(hdc windows.Handle, width, height int32) {
	ui.mu.Lock()
	state := ui
	ui.mu.Unlock()
	dpi := state.dpi
	if dpi <= 0 {
		dpi = 96
	}

	fill(hdc, rect{0, 0, width, height}, 0x0b0e12)
	fill(hdc, rect{0, 0, width, scale(4, dpi)}, 0x5aa0c4)
	drawText(hdc, "GRIMHAVEN", rect{scale(28, dpi), scale(22, dpi), width - scale(28, dpi), scale(62, dpi)}, titleFont, 0xa4dbf2, dtLeft|dtSingleLine)
	drawText(hdc, "Windows Launcher", rect{scale(30, dpi), scale(62, dpi), width - scale(28, dpi), scale(84, dpi)}, subFont, 0x5aa0c4, dtLeft|dtSingleLine)

	version := fmt.Sprintf("Installed: %s    •    Latest: %s", state.installed, state.latest)
	drawText(hdc, version, rect{scale(30, dpi), scale(96, dpi), width - scale(28, dpi), scale(118, dpi)}, bodyFont, 0xc8dcea, dtLeft|dtSingleLine|dtEndEllipsis)

	hits = hits[:0]
	top := scale(128, dpi)
	if state.banner {
		banner := rect{scale(28, dpi), top, width - scale(28, dpi), top + scale(36, dpi)}
		fillRound(hdc, banner, 0x1a1410, 0x5aa0c4, dpi)
		drawText(hdc, "New launcher version available", rect{banner.Left + scale(12, dpi), banner.Top, banner.Right - scale(110, dpi), banner.Bottom}, smallFont, 0xa4dbf2, dtLeft|dtVCenter|dtSingleLine)
		dl := rect{banner.Right - scale(100, dpi), banner.Top + scale(6, dpi), banner.Right - scale(8, dpi), banner.Bottom - scale(6, dpi)}
		drawButton(hdc, dl, "Download", state.hoverBanner, true, dpi, false)
		hits = append(hits, buttonHit{id: "banner", rect: dl})
		top += scale(46, dpi)
	}

	statusBottom := top + scale(48, dpi)
	drawText(hdc, state.status, rect{scale(30, dpi), top, width - scale(30, dpi), statusBottom}, bodyFont, 0xc8dcea, dtLeft|dtWordBreak)

	bar := rect{scale(30, dpi), statusBottom + scale(8, dpi), width - scale(30, dpi), statusBottom + scale(24, dpi)}
	fill(hdc, bar, 0x1a1410)
	stroke(hdc, bar, 0x5aa0c4)
	if state.progressVisible {
		inner := bar
		inner.Left += 1
		inner.Top += 1
		inner.Right -= 1
		inner.Bottom -= 1
		fillW := int32(float64(inner.Right-inner.Left) * clamp01(state.progress))
		if fillW > 0 {
			fill(hdc, rect{inner.Left, inner.Top, inner.Left + fillW, inner.Bottom}, 0x5aa0c4)
		}
	}

	play := rect{scale(30, dpi), height - scale(78, dpi), scale(250, dpi), height - scale(28, dpi)}
	action := rect{width - scale(250, dpi), height - scale(78, dpi), width - scale(30, dpi), height - scale(28, dpi)}
	drawButton(hdc, play, "PLAY", state.hoverPlay, state.playEnabled && !state.busy, dpi, true)
	drawButton(hdc, action, state.actionLabel, state.hoverAction, !state.busy || state.needsRetry, dpi, false)
	hits = append(hits, buttonHit{id: "play", rect: play}, buttonHit{id: "action", rect: action})
}

func drawButton(hdc windows.Handle, r rect, label string, hover, enabled bool, dpi int32, primary bool) {
	bg := uint32(0x1a1410)
	fg := uint32(0xa4dbf2)
	border := uint32(0x5aa0c4)
	if !enabled {
		bg = 0x161210
		fg = 0x6a5a48
		border = 0x3a3028
	} else if primary {
		bg = 0x2a2118
		if hover {
			bg = 0x3d2c1c
		}
	} else if hover {
		bg = 0x241e1a
	}
	fillRound(hdc, r, bg, border, dpi)
	drawText(hdc, label, r, buttonFont, fg, dtCenter|dtVCenter|dtSingleLine)
}

func handleClick(x, y int32) {
	ui.mu.Lock()
	busy := ui.busy
	playEnabled := ui.playEnabled
	needsRetry := ui.needsRetry
	banner := ui.banner
	url := ui.launcherURL
	ui.mu.Unlock()
	for _, hit := range hits {
		if !contains(hit.rect, x, y) {
			continue
		}
		switch hit.id {
		case "play":
			if playEnabled && !busy {
				go playGame()
			}
		case "action":
			if needsRetry || !busy {
				go startSync(true)
			}
		case "banner":
			if banner && url != "" {
				openURL(url)
			}
		}
		return
	}
}

func updateHover(x, y int32) {
	hoverPlay, hoverAction, hoverBanner := false, false, false
	for _, hit := range hits {
		if !contains(hit.rect, x, y) {
			continue
		}
		switch hit.id {
		case "play":
			hoverPlay = true
		case "action":
			hoverAction = true
		case "banner":
			hoverBanner = true
		}
	}
	ui.mu.Lock()
	changed := ui.hoverPlay != hoverPlay || ui.hoverAction != hoverAction || ui.hoverBanner != hoverBanner
	ui.hoverPlay, ui.hoverAction, ui.hoverBanner = hoverPlay, hoverAction, hoverBanner
	ui.mu.Unlock()
	if changed {
		invalidate(ui.hwnd)
	}
}

func startSync(repair bool) {
	ui.mu.Lock()
	ui.busy = true
	ui.playEnabled = false
	ui.needsRetry = false
	ui.progressVisible = true
	ui.progress = 0
	if repair {
		ui.status = "Checking files…"
		ui.actionLabel = "Repair"
	} else {
		ui.status = "Checking for updates…"
	}
	hwnd := ui.hwnd
	ui.mu.Unlock()
	post(hwnd, wmAppSync)

	exe, _ := os.Executable()
	result := Sync(SyncOptions{
		HomeDir:            homeDir,
		Log:                logger,
		Repair:             repair,
		LauncherPath:       exe,
		AutoUpdateLauncher: true,
		Progress: func(p Progress) {
			ui.mu.Lock()
			ui.status = FormatProgress(p)
			if p.Total > 0 {
				ui.progress = float64(p.Downloaded) / float64(p.Total)
			}
			ui.progressVisible = true
			ui.mu.Unlock()
			post(hwnd, wmAppSync)
		},
	})

	ui.mu.Lock()
	ui.busy = false
	ui.progressVisible = result.Updated || result.Err != nil
	if result.Remote.DisplayShort() != "unknown" {
		ui.latest = result.Remote.DisplayShort()
	} else if ui.latest == "…" {
		ui.latest = "unknown"
	}
	local := loadLocalManifest(gameFolder)
	if localInstallPlayable(gameFolder, fileExists(packPath(gameFolder)) || result.Remote.SplitPack()) {
		if local.DisplayShort() != "unknown" {
			ui.installed = local.DisplayShort()
		} else {
			ui.installed = "Installed"
		}
		ui.playable = true
	} else {
		ui.installed = "Not installed"
		ui.playable = false
	}
	if result.LauncherRestart {
		ui.status = "Restarting to finish the launcher update…"
		ui.busy = true
		ui.playEnabled = false
		ui.mu.Unlock()
		post(hwnd, wmAppDone)
		logger.Printf("exiting so the launcher update can finish")
		post(hwnd, wmClose)
		return
	}
	ui.banner = result.LauncherOutdated && !result.LauncherRestart
	ui.launcherURL = result.LauncherURL
	if result.LauncherURL == "" {
		ui.launcherURL = "https://github.com/Farmville2021x/grimhaven/releases/download/latest/GrimhavenLauncher.exe"
	}
	ui.needsRetry = result.NeedsCloseGame
	ui.playEnabled = ui.playable && !result.NeedsCloseGame
	if result.NeedsCloseGame {
		ui.status = "Please close Grimhaven so the update can finish"
		ui.actionLabel = "Retry"
		ui.playEnabled = false
	} else if result.Err != nil {
		ui.status = result.Message
		if ui.playable {
			ui.actionLabel = "Repair"
			ui.playEnabled = true
		} else {
			ui.actionLabel = "Check for Updates"
		}
	} else {
		ui.status = "Ready to play"
		ui.progress = 1
		ui.progressVisible = false
		ui.actionLabel = "Repair"
		ui.playEnabled = ui.playable
	}
	ui.mu.Unlock()
	post(hwnd, wmAppDone)
}

func playGame() {
	exe := enginePath(gameFolder)
	logger.Printf("launching %s --no-update", exe)
	if err := launchGame(exe, gameFolder); err != nil {
		logger.Printf("launch failed: %v", err)
		ui.mu.Lock()
		ui.status = "Could not start Grimhaven: " + err.Error()
		ui.mu.Unlock()
		post(ui.hwnd, wmAppDone)
		return
	}
	logger.Printf("game started; launcher exiting")
	post(ui.hwnd, wmClose)
}

func openURL(url string) {
	shell32 := windows.NewLazySystemDLL("shell32.dll")
	proc := shell32.NewProc("ShellExecuteW")
	proc.Call(0, uintptr(unsafe.Pointer(windows.StringToUTF16Ptr("open"))), uintptr(unsafe.Pointer(windows.StringToUTF16Ptr(url))), 0, 0, swShow)
}

func enableDPIAwareness() {
	if procSetProcessDpiAwareness.Find() == nil {
		procSetProcessDpiAwareness.Call(2)
		return
	}
	procSetProcessDPIAware.Call()
}

func systemDPI() int32 {
	if procGetDpiForSystem.Find() == nil {
		dpi, _, _ := procGetDpiForSystem.Call()
		if dpi > 0 {
			return int32(dpi)
		}
	}
	return 96
}

func dpiForWindow(hwnd windows.Handle) int32 {
	if procGetDpiForWindow.Find() == nil {
		dpi, _, _ := procGetDpiForWindow.Call(uintptr(hwnd))
		if dpi > 0 {
			return int32(dpi)
		}
	}
	return 0
}

func recreateFonts(dpi int32) {
	deleteFont(titleFont)
	deleteFont(subFont)
	deleteFont(bodyFont)
	deleteFont(smallFont)
	deleteFont(buttonFont)
	titleFont = createFont("Georgia", scale(28, dpi), fwSemibold)
	subFont = createFont("Segoe UI", scale(13, dpi), fwNormal)
	bodyFont = createFont("Segoe UI", scale(14, dpi), fwNormal)
	smallFont = createFont("Segoe UI", scale(12, dpi), fwNormal)
	buttonFont = createFont("Segoe UI", scale(16, dpi), fwSemibold)
}

func createFont(name string, size, weight int32) windows.Handle {
	h, _, _ := procCreateFontW.Call(
		uintptr(-size), 0, 0, 0, uintptr(weight), 0, 0, 0,
		defaultCharset, 0, 0, cleartypeQuality, 0,
		uintptr(unsafe.Pointer(windows.StringToUTF16Ptr(name))),
	)
	return windows.Handle(h)
}

func deleteFont(h windows.Handle) {
	if h != 0 {
		procDeleteObject.Call(uintptr(h))
	}
}

func createBrush(color uint32) windows.Handle {
	h, _, _ := procCreateSolidBrush.Call(uintptr(color))
	return windows.Handle(h)
}

func fill(hdc windows.Handle, r rect, color uint32) {
	brush := createBrush(color)
	procFillRect.Call(uintptr(hdc), uintptr(unsafe.Pointer(&r)), uintptr(brush))
	procDeleteObject.Call(uintptr(brush))
}

func stroke(hdc windows.Handle, r rect, color uint32) {
	pen, _, _ := procCreatePen.Call(psSolid, 1, uintptr(color))
	old, _, _ := procSelectObject.Call(uintptr(hdc), pen)
	nullBrush, _, _ := gdi32.NewProc("GetStockObject").Call(5) // NULL_BRUSH
	oldBrush, _, _ := procSelectObject.Call(uintptr(hdc), nullBrush)
	procRectangle.Call(uintptr(hdc), uintptr(r.Left), uintptr(r.Top), uintptr(r.Right), uintptr(r.Bottom))
	procSelectObject.Call(uintptr(hdc), oldBrush)
	procSelectObject.Call(uintptr(hdc), old)
	procDeleteObject.Call(pen)
}

func fillRound(hdc windows.Handle, r rect, bg, border uint32, dpi int32) {
	brush := createBrush(bg)
	pen, _, _ := procCreatePen.Call(psSolid, 1, uintptr(border))
	oldBrush, _, _ := procSelectObject.Call(uintptr(hdc), uintptr(brush))
	oldPen, _, _ := procSelectObject.Call(uintptr(hdc), pen)
	rad := scale(8, dpi)
	procRoundRect.Call(uintptr(hdc), uintptr(r.Left), uintptr(r.Top), uintptr(r.Right), uintptr(r.Bottom), uintptr(rad), uintptr(rad))
	procSelectObject.Call(uintptr(hdc), oldBrush)
	procSelectObject.Call(uintptr(hdc), oldPen)
	procDeleteObject.Call(uintptr(brush))
	procDeleteObject.Call(pen)
}

func drawText(hdc windows.Handle, text string, r rect, font windows.Handle, color uint32, format uintptr) {
	procSetBkMode.Call(uintptr(hdc), transparent)
	procSetTextColor.Call(uintptr(hdc), uintptr(color))
	old, _, _ := procSelectObject.Call(uintptr(hdc), uintptr(font))
	ptr := windows.StringToUTF16Ptr(text)
	procDrawTextW.Call(uintptr(hdc), uintptr(unsafe.Pointer(ptr)), uintptr(^uint32(0)), uintptr(unsafe.Pointer(&r)), format)
	procSelectObject.Call(uintptr(hdc), old)
}

func invalidate(hwnd windows.Handle) {
	if hwnd != 0 {
		procInvalidateRect.Call(uintptr(hwnd), 0, 0)
	}
}

func post(hwnd windows.Handle, msg uint32) {
	if hwnd != 0 {
		procPostMessageW.Call(uintptr(hwnd), uintptr(msg), 0, 0)
	}
}

func scale(v, dpi int32) int32 {
	if dpi <= 0 {
		dpi = 96
	}
	return v * dpi / 96
}

func contains(r rect, x, y int32) bool {
	return x >= r.Left && x < r.Right && y >= r.Top && y < r.Bottom
}

func clamp01(v float64) float64 {
	if v < 0 {
		return 0
	}
	if v > 1 {
		return 1
	}
	return v
}
