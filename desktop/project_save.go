package main

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"sync"
	"time"
)

type projectSaver struct {
	host    string
	mu      sync.Mutex
	pending saveGrant
}

type saveGrant struct {
	token   string
	path    string
	size    int64
	expires time.Time
}

func (s *projectSaver) authorize(path string, size int64) (string, error) {
	if size < 8 {
		return "", errors.New("O arquivo de trabalho está incompleto.")
	}
	var secret [32]byte
	if _, err := rand.Read(secret[:]); err != nil {
		return "", err
	}
	token := hex.EncodeToString(secret[:])
	s.mu.Lock()
	s.pending = saveGrant{token: token, path: path, size: size, expires: time.Now().Add(5 * time.Minute)}
	s.mu.Unlock()
	return token, nil
}

func (s *projectSaver) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Host != s.host || r.Header.Get("Origin") != "http://"+s.host || r.Method != http.MethodPost {
		http.Error(w, "Solicitação de salvamento inválida.", http.StatusForbidden)
		return
	}
	token := r.Header.Get("X-IFCFlow-Save")
	s.mu.Lock()
	grant := s.pending
	valid := token != "" && token == grant.token && time.Now().Before(grant.expires)
	if valid {
		s.pending = saveGrant{}
	}
	s.mu.Unlock()
	if !valid {
		http.Error(w, "Selecione novamente o local para salvar.", http.StatusForbidden)
		return
	}
	if r.ContentLength >= 0 && r.ContentLength != grant.size {
		http.Error(w, "Tamanho do trabalho inválido.", http.StatusBadRequest)
		return
	}
	if err := writeProjectFile(grant.path, grant.size, r.Body); err != nil {
		http.Error(w, "Não foi possível gravar o trabalho na pasta escolhida.", http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func writeProjectFile(path string, size int64, body io.Reader) error {
	var signature [4]byte
	if _, err := io.ReadFull(body, signature[:]); err != nil || string(signature[:]) != "IFCF" {
		return errors.New("assinatura de arquivo inválida")
	}
	file, err := os.CreateTemp(filepath.Dir(path), ".ifcflow-*")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	defer file.Close()
	if _, err := file.Write(signature[:]); err != nil {
		return err
	}
	count, err := io.Copy(file, io.LimitReader(body, size-4+1))
	if err != nil {
		return err
	}
	if count != size-4 {
		return errors.New("tamanho de arquivo inválido")
	}
	if err := file.Close(); err != nil {
		return err
	}
	return os.Rename(file.Name(), path)
}
