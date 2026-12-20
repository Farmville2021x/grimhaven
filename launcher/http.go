package main

import (
	"fmt"
	"io"
	"net"
	"net/http"
	"time"
)

func newHTTPClient(timeout time.Duration) *http.Client {
	return &http.Client{
		Timeout:   timeout,
		Transport: newDownloadTransport(),
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 10 {
				return fmt.Errorf("stopped after 10 redirects")
			}
			req.Header.Set("User-Agent", UserAgent)
			return nil
		},
	}
}

func newDownloadTransport() *http.Transport {
	return &http.Transport{
		Proxy: http.ProxyFromEnvironment,
		DialContext: (&net.Dialer{
			Timeout:   20 * time.Second,
			KeepAlive: 30 * time.Second,
		}).DialContext,
		ForceAttemptHTTP2:     false, // separate TCP connections, not HTTP/2 multiplex
		MaxIdleConns:          32,
		MaxIdleConnsPerHost:   DownloadConnections,
		MaxConnsPerHost:       DownloadConnections + 2,
		IdleConnTimeout:       90 * time.Second,
		TLSHandshakeTimeout:   15 * time.Second,
		ExpectContinueTimeout: 1 * time.Second,
		DisableCompression:    true,
	}
}

func getBytes(client *http.Client, url, accept string) ([]byte, error) {
	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", UserAgent)
	if accept != "" {
		req.Header.Set("Accept", accept)
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if err != nil {
		return nil, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("HTTP %d from %s", resp.StatusCode, url)
	}
	return body, nil
}

func FetchManifest(client *http.Client, versionURL, apiURL string, log *Logger) (Manifest, error) {
	if client == nil {
		client = newHTTPClient(20 * time.Second)
	}
	body, err := getBytes(client, versionURL, "application/json")
	if err == nil {
		m, parseErr := ParseManifest(body)
		if parseErr == nil {
			return m, nil
		}
		err = parseErr
	}
	if log != nil {
		log.Printf("version.json fetch failed (%v); trying GitHub API", err)
	}
	apiBody, apiErr := getBytes(client, apiURL, "application/vnd.github+json")
	if apiErr != nil {
		if err != nil {
			return Manifest{}, fmt.Errorf("%v; API fallback: %v", err, apiErr)
		}
		return Manifest{}, apiErr
	}
	assetURL, findErr := versionURLFromRelease(apiBody)
	if findErr != nil {
		return Manifest{}, findErr
	}
	body, err = getBytes(client, assetURL, "application/json")
	if err != nil {
		return Manifest{}, err
	}
	return ParseManifest(body)
}
