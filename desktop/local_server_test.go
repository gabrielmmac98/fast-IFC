package main

import (
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestConcurrentInstancesChooseDistinctPorts(t *testing.T) {
	first, err := listenLocal("127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer first.Close()
	second, err := listenLocal(first.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	defer second.Close()
	third, err := listenLocal(first.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	defer third.Close()
	seen := map[string]bool{}
	for _, listener := range []net.Listener{first, second, third} {
		host := listener.Addr().String()
		if seen[host] {
			t.Fatal("instances reused an occupied port")
		}
		seen[host] = true
		ip, _, err := net.SplitHostPort(host)
		if err != nil || ip != "127.0.0.1" {
			t.Fatal("listener must remain on loopback")
		}
		request := httptest.NewRequest(http.MethodGet, "http://"+host+"/", nil)
		response := httptest.NewRecorder()
		appHandler(host).ServeHTTP(response, request)
		if response.Code != http.StatusOK {
			t.Fatalf("dynamic host rejected: %d", response.Code)
		}
		request.Host = first.Addr().String()
		if request.Host != host {
			response = httptest.NewRecorder()
			appHandler(host).ServeHTTP(response, request)
			if response.Code != http.StatusForbidden {
				t.Fatal("another instance host was accepted")
			}
		}
	}
}
