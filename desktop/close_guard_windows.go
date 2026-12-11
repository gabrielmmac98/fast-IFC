package main

import (
	"errors"

	webview "github.com/jchv/go-webview2"
	"golang.org/x/sys/windows"
)

func installCloseGuard(window webview.WebView) error {
	const wmClose = 0x0010
	const wmNCDestroy = 0x0082
	const subclassID = 1

	hwnd := uintptr(window.Window())
	common := windows.NewLazySystemDLL("comctl32.dll")
	setSubclass := common.NewProc("SetWindowSubclass")
	removeSubclass := common.NewProc("RemoveWindowSubclass")
	defaultSubclass := common.NewProc("DefSubclassProc")
	postMessage := windows.NewLazySystemDLL("user32.dll").NewProc("PostMessageW")
	ready, approved := false, false // Callbacks run on the window's OS thread.

	var callback uintptr
	callback = windows.NewCallback(func(handle uintptr, msg uint32, wParam, lParam, id, ref uintptr) uintptr {
		if msg == wmClose && ready && !approved {
			window.Dispatch(func() {
				window.Eval(`window.dispatchEvent(new Event("fastifc-close-request"))`)
			})
			return 0
		}
		if msg == wmNCDestroy {
			removeSubclass.Call(handle, callback, id)
		}
		result, _, _ := defaultSubclass.Call(handle, uintptr(msg), wParam, lParam)
		return result
	})

	if err := window.Bind("fastIFCWindowReady", func() { ready = true }); err != nil {
		return err
	}
	if err := window.Bind("fastIFCApproveClose", func() {
		approved = true
		postMessage.Call(hwnd, wmClose, 0, 0)
	}); err != nil {
		return err
	}
	if ok, _, _ := setSubclass.Call(hwnd, callback, subclassID, 0); ok == 0 {
		return errors.New("Não foi possível instalar a confirmação de saída.")
	}
	return nil
}
