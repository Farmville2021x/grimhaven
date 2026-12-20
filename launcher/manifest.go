package main

import (
	"encoding/json"
	"fmt"
	"strings"
)

const (
	VersionURL     = "https://github.com/Farmville2021x/grimhaven/releases/download/latest/version.json"
	ReleaseAPIURL  = "https://api.github.com/repos/Farmville2021x/grimhaven/releases/tags/latest"
	UserAgent      = "GrimhavenLauncher"
	EngineFileName = "Grimhaven.exe"
	PackFileName   = "Grimhaven.pck"
	LauncherName   = "GrimhavenLauncher.exe"
	VersionName    = "version.json"
)

// Manifest is the rolling GitHub Release version.json payload.
// Older releases only published windowsUrl/windowsSize/windowsSha256 for a
// combined Grimhaven.exe. Newer releases split the engine and the game pack.
type Manifest struct {
	Commit          string `json:"commit"`
	Short           string `json:"short"`
	BuiltAt         string `json:"builtAt"`
	Tag             string `json:"tag"`
	WindowsURL      string `json:"windowsUrl"`
	WindowsSize     int64  `json:"windowsSize"`
	WindowsSHA256   string `json:"windowsSha256"`
	EngineURL       string `json:"engineUrl"`
	EngineSize      int64  `json:"engineSize"`
	EngineSHA256    string `json:"engineSha256"`
	PckURL          string `json:"pckUrl"`
	PckSize         int64  `json:"pckSize"`
	PckSHA256       string `json:"pckSha256"`
	LauncherURL     string `json:"launcherUrl"`
	LauncherSize    int64  `json:"launcherSize"`
	LauncherSHA256  string `json:"launcherSha256"`
	EngineZstURL    string `json:"engineZstUrl"`
	EngineZstSize   int64  `json:"engineZstSize"`
	EngineZstSHA256 string `json:"engineZstSha256"`
	PckZstURL       string `json:"pckZstUrl"`
	PckZstSize      int64  `json:"pckZstSize"`
	PckZstSHA256    string `json:"pckZstSha256"`
}

func ParseManifest(data []byte) (Manifest, error) {
	var m Manifest
	if err := json.Unmarshal(data, &m); err != nil {
		return Manifest{}, fmt.Errorf("version.json is not valid JSON: %w", err)
	}
	m.normalize()
	if err := m.validate(); err != nil {
		return Manifest{}, err
	}
	return m, nil
}

func (m *Manifest) normalize() {
	m.Commit = strings.TrimSpace(m.Commit)
	m.Short = strings.TrimSpace(m.Short)
	m.WindowsURL = strings.TrimSpace(m.WindowsURL)
	m.WindowsSHA256 = strings.ToLower(strings.TrimSpace(m.WindowsSHA256))
	m.EngineURL = strings.TrimSpace(m.EngineURL)
	m.EngineSHA256 = strings.ToLower(strings.TrimSpace(m.EngineSHA256))
	m.PckURL = strings.TrimSpace(m.PckURL)
	m.PckSHA256 = strings.ToLower(strings.TrimSpace(m.PckSHA256))
	m.LauncherURL = strings.TrimSpace(m.LauncherURL)
	m.LauncherSHA256 = strings.ToLower(strings.TrimSpace(m.LauncherSHA256))
	m.EngineZstURL = strings.TrimSpace(m.EngineZstURL)
	m.EngineZstSHA256 = strings.ToLower(strings.TrimSpace(m.EngineZstSHA256))
	m.PckZstURL = strings.TrimSpace(m.PckZstURL)
	m.PckZstSHA256 = strings.ToLower(strings.TrimSpace(m.PckZstSHA256))
	if m.Short == "" && len(m.Commit) >= 7 {
		m.Short = m.Commit[:7]
	}
	if m.EngineURL == "" {
		m.EngineURL = m.WindowsURL
	}
	if m.EngineSHA256 == "" {
		m.EngineSHA256 = m.WindowsSHA256
	}
	if m.EngineSize == 0 {
		m.EngineSize = m.WindowsSize
	}
	if m.WindowsURL == "" {
		m.WindowsURL = m.EngineURL
	}
	if m.WindowsSHA256 == "" {
		m.WindowsSHA256 = m.EngineSHA256
	}
	if m.WindowsSize == 0 {
		m.WindowsSize = m.EngineSize
	}
}

func (m Manifest) validate() error {
	if m.EngineURL == "" {
		return fmt.Errorf("version.json is missing engineUrl/windowsUrl")
	}
	if m.SplitPack() && m.PckURL == "" {
		return fmt.Errorf("version.json is missing pckUrl")
	}
	return nil
}

func (m Manifest) SplitPack() bool {
	return m.PckURL != "" || m.PckSHA256 != "" || m.PckSize > 0
}

func (m Manifest) DisplayShort() string {
	if m.Short != "" && m.Short != "dev" {
		return m.Short
	}
	if len(m.Commit) >= 7 && m.Commit != "dev" {
		return m.Commit[:7]
	}
	return "unknown"
}

func versionURLFromRelease(data []byte) (string, error) {
	var release struct {
		Assets []struct {
			Name               string `json:"name"`
			BrowserDownloadURL string `json:"browser_download_url"`
		} `json:"assets"`
	}
	if err := json.Unmarshal(data, &release); err != nil {
		return "", fmt.Errorf("GitHub API response is not valid JSON: %w", err)
	}
	for _, asset := range release.Assets {
		if asset.Name == VersionName && strings.TrimSpace(asset.BrowserDownloadURL) != "" {
			return strings.TrimSpace(asset.BrowserDownloadURL), nil
		}
	}
	return "", fmt.Errorf("GitHub API release is missing version.json")
}
