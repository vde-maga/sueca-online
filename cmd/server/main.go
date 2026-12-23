package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"sueca-online/internal/network"
	"sueca-online/web"
)

func main() {
	// ADDR define a morada completa (ex.: 127.0.0.1:8080 atrás de um proxy ou do
	// Tor). PORT é o que a maioria dos alojamentos define.
	addr := os.Getenv("ADDR")
	if addr == "" {
		port := os.Getenv("PORT")
		if port == "" {
			port = "8080"
		}
		addr = ":" + port
	}

	hub := network.NewHub(network.DefaultConfig())
	server := network.NewServer(addr, network.NewHandler(hub, web.Site()))

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() {
		<-ctx.Done()
		timeout, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		server.Shutdown(timeout)
	}()

	log.Printf("Sueca Online à escuta em %s", addr)
	if err := server.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
		log.Fatalf("Erro ao iniciar servidor: %v", err)
	}
}
