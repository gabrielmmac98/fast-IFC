package main

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestSaveUsesChosenPathAndOneTimeGrant(t *testing.T) {
	const host = "127.0.0.1:32150"
	saver := &projectSaver{host: host}
	target := filepath.Join(t.TempDir(), "Obra coordenada.fastifc")
	valid := "IFCF0000fixture"
	token, err := saver.authorize(target, int64(len(valid)))
	if err != nil {
		t.Fatal(err)
	}

	send := func(origin, body string) int {
		request := httptest.NewRequest("POST", "http://"+host+"/__fastifc_save", strings.NewReader(body))
		request.Header.Set("Origin", origin)
		request.Header.Set("X-FastIFC-Save", token)
		response := httptest.NewRecorder()
		saver.ServeHTTP(response, request)
		return response.Code
	}
	if code := send("https://other.invalid", valid); code != 403 {
		t.Fatalf("origem externa: %d", code)
	}
	if code := send("http://"+host, valid); code != 204 {
		t.Fatalf("salvamento autorizado: %d", code)
	}
	data, err := os.ReadFile(target)
	if err != nil || string(data) != valid {
		t.Fatalf("arquivo resultante: %q, %v", data, err)
	}
	if code := send("http://"+host, valid); code != 403 {
		t.Fatalf("reuso de permissão: %d", code)
	}
	if err := writeProjectFile(target, int64(len(valid)+1), strings.NewReader(valid)); err == nil {
		t.Fatal("transferência truncada aceita")
	}
	if data, err := os.ReadFile(target); err != nil || string(data) != valid {
		t.Fatalf("o trabalho anterior deve ser preservado: %q, %v", data, err)
	}
}
