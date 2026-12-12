package main

import (
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"time"
	"unsafe"

	webview "github.com/jchv/go-webview2"
	"github.com/jchv/go-webview2/webviewloader"
	"golang.org/x/sys/windows"
)

const preferredAddress = "127.0.0.1:32150"

func main() {
	runtime.LockOSThread()
	if err := run(); err != nil {
		message, _ := windows.UTF16PtrFromString(err.Error())
		title, _ := windows.UTF16PtrFromString("Fast IFC")
		messageBox := windows.NewLazySystemDLL("user32.dll").NewProc("MessageBoxW")
		messageBox.Call(0, uintptr(unsafe.Pointer(message)), uintptr(unsafe.Pointer(title)), 0x10)
		os.Exit(1)
	}
}

func run() error {
	version, err := webviewloader.GetInstalledVersion()
	if err != nil || version == "" {
		return errors.New("Instale o Microsoft Edge WebView2 Runtime e abra o Fast IFC novamente. O instalador está em https://aka.ms/webview2.")
	}

	cache, err := os.UserCacheDir()
	if err != nil {
		return errors.New("Não foi possível acessar a pasta de dados do Fast IFC.")
	}
	listener, err := listenLocal(preferredAddress)
	if err != nil {
		return errors.New("Não foi possível iniciar o servidor local do Fast IFC.")
	}
	defer listener.Close()
	address := listener.Addr().String()
	profile := filepath.Join(cache, "Fast IFC", "WebView2")
	if address != preferredAddress {
		// Separate WebView2 data avoids profile locks between application processes.
		root := filepath.Join(cache, "Fast IFC", "Instances")
		if err := os.MkdirAll(root, 0700); err != nil {
			return err
		}
		profile, err = os.MkdirTemp(root, "session-*")
		if err != nil {
			return err
		}
		defer os.RemoveAll(profile)
	}
	saver := &projectSaver{host: address}
	mux := http.NewServeMux()
	mux.Handle("/__fastifc_save", saver)
	mux.Handle("/", appHandler(address))
	server := &http.Server{
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
	}
	defer server.Close()
	go server.Serve(listener)

	window := webview.NewWithOptions(webview.WebViewOptions{
		DataPath:  profile,
		AutoFocus: true,
		WindowOptions: webview.WindowOptions{
			Title: "Fast IFC", Width: 1200, Height: 780, IconId: 2,
		},
	})
	if window == nil {
		return errors.New("Não foi possível iniciar a janela do Fast IFC. Confira a instalação do WebView2.")
	}
	defer window.Destroy()
	window.SetSize(820, 620, webview.HintMin)
	if err := window.Bind("chooseFastIFCSaveFile", func(name string, size int64) (string, error) {
		path, err := chooseProjectFile(uintptr(window.Window()), name)
		if path == "" || err != nil {
			return "", err
		}
		return saver.authorize(path, size)
	}); err != nil {
		return err
	}
	if err := installCloseGuard(window); err != nil {
		return err
	}
	window.Navigate("http://" + address + "/")
	window.Run()
	return nil
}
