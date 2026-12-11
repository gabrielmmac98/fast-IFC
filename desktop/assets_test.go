package main

import (
	"net/http/httptest"
	"strings"
	"testing"
)

func TestEmbeddedViewer(t *testing.T) {
	handler := appHandler("127.0.0.1:32150")
	for _, path := range []string{"/", "/web-ifc.wasm"} {
		req := httptest.NewRequest("GET", "http://127.0.0.1:32150"+path, nil)
		res := httptest.NewRecorder()
		handler.ServeHTTP(res, req)
		if res.Code != 200 {
			t.Fatalf("%s: status %d", path, res.Code)
		}
		if path == "/web-ifc.wasm" && (res.Header().Get("Content-Type") != "application/wasm" || !strings.HasPrefix(res.Body.String(), "\x00asm")) {
			t.Fatal("leitor WebAssembly com conteúdo ou MIME inválido")
		}
		if path == "/" && (!strings.Contains(res.Body.String(), "IFC Flow") || strings.Contains(res.Body.String(), "https://")) {
			t.Fatal("HTML da distribuição incompleto ou dependente de recursos externos")
		}
	}
}
