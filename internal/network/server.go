package network

import (
	"crypto/sha256"
	"encoding/hex"
	"io"
	"io/fs"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/gorilla/websocket"
)

// O CheckOrigin por omissão só aceita ligações vindas do próprio site.
var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 2048,
}

// NewHandler junta o site (ficheiros estáticos) e o WebSocket do jogo.
func NewHandler(hub *Hub, site fs.FS) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /ws", hub.serveWebSocket)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, "ok\n")
	})
	mux.Handle("GET /", staticSite(site))
	return securityHeaders(mux)
}

// NewServer não guarda registos de acesso: nem IPs, nem nomes, nem mesas. O
// ErrorLog é descartado porque as mensagens do net/http incluem o IP do cliente.
func NewServer(addr string, handler http.Handler) *http.Server {
	return &http.Server{
		Addr:              addr,
		Handler:           handler,
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    16 << 10,
		ErrorLog:          log.New(io.Discard, "", 0),
	}
}

func (h *Hub) serveWebSocket(w http.ResponseWriter, r *http.Request) {
	if !h.connect() {
		http.Error(w, "servidor cheio", http.StatusServiceUnavailable)
		return
	}
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		h.mu.Lock()
		h.clients--
		h.mu.Unlock()
		return
	}
	c := &client{
		hub: h, conn: conn,
		send: make(chan []byte, sendBuffer),
		done: make(chan struct{}),
	}
	go c.writePump()
	c.readPump()
}

// securityHeaders garante que o browser só fala com este servidor: nada de CDNs,
// fontes externas, analytics ou referrers.
func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self'; "+
			"font-src 'self'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; "+
			"base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Robots-Tag", "noindex")
		next.ServeHTTP(w, r)
	})
}

func staticSite(site fs.FS) http.Handler {
	etag := `"` + hashFS(site) + `"`
	files := http.FileServerFS(site)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" && strings.HasSuffix(r.URL.Path, "/") {
			http.NotFound(w, r) // Sem listagens de diretórios
			return
		}
		w.Header().Set("ETag", etag)
		w.Header().Set("Cache-Control", "no-cache")
		files.ServeHTTP(w, r)
	})
}

// hashFS identifica a versão do site, para os browsers só o descarregarem de
// novo quando muda.
func hashFS(site fs.FS) string {
	sum := sha256.New()
	fs.WalkDir(site, ".", func(path string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		data, err := fs.ReadFile(site, path)
		io.WriteString(sum, path)
		sum.Write(data)
		return err
	})
	return hex.EncodeToString(sum.Sum(nil)[:8])
}
