package main

import "net"

// Keep the primary origin stable for existing WebView preferences; additional
// instances get a port reserved atomically by the OS, without a probe/bind race.
func listenLocal(preferred string) (net.Listener, error) {
	listener, err := net.Listen("tcp4", preferred)
	if err == nil {
		return listener, nil
	}
	return net.Listen("tcp4", "127.0.0.1:0")
}
