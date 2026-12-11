package main

import (
	"embed"
	"io/fs"
	"net/http"
)

//go:embed app
var assets embed.FS

func appHandler(host string) http.Handler {
	files, err := fs.Sub(assets, "app")
	if err != nil {
		panic(err)
	}
	handler := http.FileServerFS(files)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != host {
			http.Error(w, "Endereço local inválido", http.StatusForbidden)
			return
		}
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "Método não permitido", http.StatusMethodNotAllowed)
			return
		}
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		if r.URL.Path == "/web-ifc.wasm" {
			w.Header().Set("Content-Type", "application/wasm")
		}
		handler.ServeHTTP(w, r)
	})
}
