package main

import (
	"errors"
	"path/filepath"
	"strings"
	"unicode/utf16"
	"unsafe"

	"golang.org/x/sys/windows"
)

// OPENFILENAMEW uses Win32 DWORD and WORD widths and native pointer alignment.
type openFileName struct {
	size                         uint32
	owner, instance              uintptr
	filter, customFilter         *uint16
	maxCustomFilter, filterIndex uint32
	file                         *uint16
	maxFile                      uint32
	fileTitle                    *uint16
	maxFileTitle                 uint32
	initialDir, title            *uint16
	flags                        uint32
	fileOffset, fileExtension    uint16
	defaultExt                   *uint16
	customData, hook             uintptr
	templateName                 *uint16
	reserved                     uintptr
	reservedSize, flagsEx        uint32
}

func chooseProjectFile(owner uintptr, suggested string) (string, error) {
	dialog := windows.NewLazySystemDLL("comdlg32.dll")
	getSaveFileName := dialog.NewProc("GetSaveFileNameW")
	extendedError := dialog.NewProc("CommDlgExtendedError")
	name := filepath.Base(suggested)
	name = strings.Map(func(r rune) rune {
		if r < 32 || strings.ContainsRune(`"<>:|?*/\`, r) {
			return '_'
		}
		return r
	}, name)
	if name == "." || name == "" {
		name = "Trabalho.fastifc"
	}
	buffer := make([]uint16, 32768)
	copy(buffer[:len(buffer)-1], utf16.Encode([]rune(name)))
	filter := utf16.Encode([]rune("Trabalho Fast IFC (*.fastifc)\x00*.fastifc\x00\x00"))
	title, _ := windows.UTF16PtrFromString("Salvar trabalho como")
	ext, _ := windows.UTF16PtrFromString("fastifc")
	opts := openFileName{
		owner: owner, filter: &filter[0], filterIndex: 1, file: &buffer[0],
		maxFile: uint32(len(buffer)), title: title, defaultExt: ext,
		flags: 0x80000 | 0x800 | 0x8 | 0x2, // Explorer, existing directory, preserve cwd, confirm overwrite.
	}
	opts.size = uint32(unsafe.Sizeof(opts))
	ok, _, _ := getSaveFileName.Call(uintptr(unsafe.Pointer(&opts)))
	if ok == 0 {
		code, _, _ := extendedError.Call()
		if code == 0 {
			return "", nil
		}
		return "", errors.New("Não foi possível abrir a janela Salvar como.")
	}
	path := windows.UTF16ToString(buffer)
	if !strings.EqualFold(filepath.Ext(path), ".fastifc") {
		return "", errors.New("Escolha um nome com a extensão .fastifc.")
	}
	return path, nil
}
