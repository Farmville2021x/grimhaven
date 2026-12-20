package main

import (
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"io"
	"os"
	"strings"
)

const (
	pckMagic           = 0x43504447 // "GDPC"
	pckVersion2        = 2
	pckVersion3        = 3
	pckVersion4        = 4
	packDirEncrypted   = 1 << 0
	packFileEncrypted  = 1 << 0
	packFileRemoval    = 1 << 1
	maxPackHeaderBytes = 16 << 20
)

type PackFile struct {
	Path   string
	Offset int64 // absolute offset in the pck
	Size   int64
	MD5    string
	Flags  uint32
}

type PackIndex struct {
	Version   uint32
	Flags     uint32
	FileBase  int64
	HeaderEnd int64
	Size      int64
	Files     []PackFile
}

func ParsePackFile(path string) (PackIndex, error) {
	f, err := os.Open(path)
	if err != nil {
		return PackIndex{}, err
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		return PackIndex{}, err
	}
	return ParsePack(f, info.Size())
}

func ParsePack(r io.ReaderAt, size int64) (PackIndex, error) {
	if size < 40 {
		return PackIndex{}, fmt.Errorf("pck is too small")
	}
	header := make([]byte, 96)
	if _, err := r.ReadAt(header[:40], 0); err != nil {
		return PackIndex{}, err
	}
	magic := binary.LittleEndian.Uint32(header[0:4])
	if magic != pckMagic {
		return PackIndex{}, fmt.Errorf("not a Godot pck")
	}
	version := binary.LittleEndian.Uint32(header[4:8])
	flags := uint32(0)
	fileBase := int64(0)
	dirOffset := int64(0)
	headerEnd := int64(20)
	switch version {
	case 0, 1:
		headerEnd = 4 + 4 + 12 + 64
		dirOffset = headerEnd
	case pckVersion2:
		if _, err := r.ReadAt(header[:96], 0); err != nil && err != io.EOF {
			return PackIndex{}, err
		}
		flags = binary.LittleEndian.Uint32(header[20:24])
		fileBase = int64(binary.LittleEndian.Uint64(header[24:32]))
		headerEnd = 96
		dirOffset = 96
	case pckVersion3, pckVersion4:
		need := 120
		buf := make([]byte, need)
		if _, err := r.ReadAt(buf, 0); err != nil && err != io.EOF {
			return PackIndex{}, err
		}
		flags = binary.LittleEndian.Uint32(buf[20:24])
		fileBase = int64(binary.LittleEndian.Uint64(buf[24:32]))
		dirOffset = int64(binary.LittleEndian.Uint64(buf[32:40]))
		headerEnd = 120
	default:
		return PackIndex{}, fmt.Errorf("unsupported pck version %d", version)
	}
	if flags&packDirEncrypted != 0 {
		return PackIndex{}, fmt.Errorf("encrypted pck directory")
	}
	if dirOffset < 0 || dirOffset >= size {
		return PackIndex{}, fmt.Errorf("pck directory offset is out of range")
	}

	countBuf := make([]byte, 4)
	if _, err := r.ReadAt(countBuf, dirOffset); err != nil {
		return PackIndex{}, err
	}
	fileCount := binary.LittleEndian.Uint32(countBuf)
	if fileCount > 1_000_000 {
		return PackIndex{}, fmt.Errorf("pck file count %d is unreasonable", fileCount)
	}

	cursor := dirOffset + 4
	files := make([]PackFile, 0, fileCount)
	entryHead := make([]byte, 4)
	for i := uint32(0); i < fileCount; i++ {
		if _, err := r.ReadAt(entryHead, cursor); err != nil {
			return PackIndex{}, fmt.Errorf("pck directory truncated: %w", err)
		}
		nameLen := binary.LittleEndian.Uint32(entryHead)
		if nameLen == 0 || nameLen > 4096 {
			return PackIndex{}, fmt.Errorf("invalid pck path length %d", nameLen)
		}
		nameBuf := make([]byte, nameLen)
		if _, err := r.ReadAt(nameBuf, cursor+4); err != nil {
			return PackIndex{}, err
		}
		metaLen := int64(16 + 16)
		if version >= 2 {
			metaLen += 4
		}
		meta := make([]byte, metaLen)
		if _, err := r.ReadAt(meta, cursor+4+int64(nameLen)); err != nil {
			return PackIndex{}, err
		}
		rel := int64(binary.LittleEndian.Uint64(meta[0:8]))
		sz := int64(binary.LittleEndian.Uint64(meta[8:16]))
		md5hex := hex.EncodeToString(meta[16:32])
		var fflags uint32
		if version >= 2 {
			fflags = binary.LittleEndian.Uint32(meta[32:36])
		}
		abs := rel
		if version >= 2 {
			abs = fileBase + rel
		}
		path := strings.TrimRight(string(nameBuf), "\x00")
		if fflags&packFileRemoval == 0 && fflags&packFileEncrypted == 0 && path != "" && sz >= 0 {
			files = append(files, PackFile{
				Path:   path,
				Offset: abs,
				Size:   sz,
				MD5:    md5hex,
				Flags:  fflags,
			})
		}
		cursor += 4 + int64(nameLen) + metaLen
		if cursor > size || cursor > maxPackHeaderBytes && version < 3 {
			if version < 3 && cursor > maxPackHeaderBytes {
				return PackIndex{}, fmt.Errorf("pck directory exceeds %d bytes", maxPackHeaderBytes)
			}
		}
	}
	idx := PackIndex{
		Version:   version,
		Flags:     flags,
		FileBase:  fileBase,
		HeaderEnd: cursor,
		Size:      size,
		Files:     files,
	}
	if version < 3 && fileBase > idx.HeaderEnd {
		idx.HeaderEnd = fileBase
	}
	return idx, nil
}

func packFileMap(idx PackIndex) map[string]PackFile {
	out := make(map[string]PackFile, len(idx.Files))
	for _, f := range idx.Files {
		out[f.Path] = f
	}
	return out
}
