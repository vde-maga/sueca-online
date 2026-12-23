package network

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"math/big"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"

	"sueca-online/internal/engine"
)

// Config reúne os tempos e limites do servidor.
type Config struct {
	Countdown    time.Duration // Entre a mesa encher e as cartas serem dadas
	Turn         time.Duration // Para jogar uma carta
	TrickPause   time.Duration // Vaza completa à vista antes de ser recolhida
	HandPause    time.Duration // Resultado da mão antes de dar a seguinte
	LobbyGrace   time.Duration // Lugar guardado na sala de espera
	GameGrace    time.Duration // Lugar guardado a meio do jogo se a rede cair
	RefreshGrace time.Duration // Idem, se foi o browser a fechar a página
	MaxIdleTurns int
	MaxRooms     int
	MaxClients   int
	MaxPerSecond int // Mensagens por cliente; acima disto é desligado
}

func DefaultConfig() Config {
	return Config{
		Countdown:    4 * time.Second,
		Turn:         45 * time.Second,
		TrickPause:   1900 * time.Millisecond,
		HandPause:    15 * time.Second,
		LobbyGrace:   3 * time.Minute,
		GameGrace:    60 * time.Second,
		RefreshGrace: 15 * time.Second,
		MaxIdleTurns: 3,
		MaxRooms:     2000,
		MaxClients:   10000,
		MaxPerSecond: 20,
	}
}

const (
	maxNameLength = 14
	emoteCooldown = 800 * time.Millisecond
	codeLength    = 8
	// Sem vogais (não forma palavras) nem caracteres que se confundem
	codeAlphabet = "23456789bcdfghjkmnpqrstvwxyz"
)

var emotes = map[string]bool{
	"clap": true, "laugh": true, "cry": true, "pinch": true, "fire": true, "snail": true,
}

// Hub gere todas as mesas. Nada é escrito em disco nem nos logs: quando a última
// pessoa sai de uma mesa, desaparece tudo.
type Hub struct {
	cfg Config

	mu      sync.Mutex // Protege tudo o que está abaixo, incluindo o interior das mesas
	rooms   map[string]*room
	clients int
}

func NewHub(cfg Config) *Hub {
	return &Hub{cfg: cfg, rooms: make(map[string]*room)}
}

func (h *Hub) connect() bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.clients >= h.cfg.MaxClients {
		return false
	}
	h.clients++
	return true
}

// disconnect trata de uma ligação que fechou. cleanly indica que foi o browser a
// despedir-se (separador fechado ou refresh) e não a rede a cair.
func (h *Hub) disconnect(c *client, cleanly bool) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.clients--
	if c.room == nil {
		return
	}
	grace := h.cfg.GameGrace
	switch {
	case c.room.match == nil:
		grace = h.cfg.LobbyGrace
	case cleanly:
		grace = h.cfg.RefreshGrace
	}
	r, p := c.room, c.player
	c.room, c.player = nil, nil
	r.disconnect(p, grace)
}

func (h *Hub) join(c *client, req JoinRoomPayload) {
	h.mu.Lock()
	defer h.mu.Unlock()

	if c.room != nil {
		c.sendError(ErrBadMessage)
		return
	}
	code := strings.ToLower(strings.TrimSpace(req.RoomCode))
	if code != "" && !validCode(code) {
		c.sendError(ErrBadRoom)
		return
	}

	// Voltar ao lugar que já era seu
	if r := h.rooms[code]; r != nil && req.Token != "" {
		for _, p := range r.seats {
			if p != nil && p.token == req.Token {
				c.sendMessage(TypeWelcome, WelcomePayload{RoomCode: r.code, Token: p.token})
				r.attach(p, c)
				return
			}
		}
	}

	name := cleanName(req.Nickname)
	if name == "" {
		c.sendError(ErrBadName)
		return
	}

	r := h.rooms[code]
	if code == "" && !req.Private {
		r = h.findOpenRoom()
	}
	if r == nil {
		if len(h.rooms) >= h.cfg.MaxRooms {
			c.sendError(ErrServerFull)
			return
		}
		// Quem traz um link abre a mesa só para quem tem o mesmo link
		open := code == "" && !req.Private
		if code == "" {
			code = h.newCode()
		}
		r = &room{hub: h, code: code, open: open}
		h.rooms[code] = r
	}

	seat := r.freeSeat()
	if seat == -1 {
		c.sendError(ErrRoomFull)
		return
	}
	p := &player{token: newToken(), name: r.uniqueName(name)}
	r.seats[seat] = p
	c.sendMessage(TypeWelcome, WelcomePayload{RoomCode: r.code, Token: p.token})
	r.attach(p, c)
}

// findOpenRoom escolhe a mesa aberta mais perto de encher.
func (h *Hub) findOpenRoom() *room {
	var best *room
	bestSeated := 0
	for _, r := range h.rooms {
		if !r.open || r.phase() != phaseLobby {
			continue
		}
		seated, connected := r.count()
		if connected > 0 && seated < engine.Seats && seated > bestSeated {
			best, bestSeated = r, seated
		}
	}
	return best
}

// inRoom corre fn com o lock e só se o cliente estiver numa mesa.
func (h *Hub) inRoom(c *client, fn func(r *room, p *player)) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if c.room != nil {
		fn(c.room, c.player)
	}
}

func (h *Hub) leave(c *client) {
	h.inRoom(c, func(r *room, p *player) { r.remove(p, ReasonLeft) })
}

func (h *Hub) changeSeat(c *client, seat int) {
	h.inRoom(c, func(r *room, p *player) {
		if r.phase() != phaseLobby || seat < 0 || seat >= engine.Seats || r.seats[seat] != nil {
			return
		}
		r.seats[r.seatOf(p)] = nil
		r.seats[seat] = p
		r.broadcastState()
	})
}

func (h *Hub) setOpen(c *client, open bool) {
	h.inRoom(c, func(r *room, p *player) {
		r.open = open
		r.broadcastState()
	})
}

func (h *Hub) playCard(c *client, req PlayCardPayload) {
	h.inRoom(c, func(r *room, p *player) {
		err := engine.ErrWrongPhase
		if r.match != nil {
			err = r.match.Play(r.seatOf(p), req.Suit, req.Rank)
		}
		if err != nil {
			code := ErrIllegal
			if errors.Is(err, engine.ErrMustFollowSuit) {
				code = ErrFollowSuit
			}
			c.sendError(code)
			c.sendMessage(TypeState, r.view(r.seatOf(p))) // Desfaz a jogada otimista
			return
		}
		p.idleTurns = 0
		r.advance()
	})
}

func (h *Hub) ready(c *client, swap bool) {
	h.inRoom(c, func(r *room, p *player) { r.markReady(p, swap) })
}

func (h *Hub) emote(c *client, emote string) {
	h.inRoom(c, func(r *room, p *player) {
		if !emotes[emote] || time.Since(p.lastEmote) < emoteCooldown {
			return
		}
		p.lastEmote = time.Now()
		event := EmoteEvent{Seat: r.seatOf(p), Emote: emote}
		for _, s := range r.seats {
			if s != nil && s.client != nil {
				s.client.sendMessage(TypeEmote, event)
			}
		}
	})
}

func (r *room) uniqueName(name string) string {
	taken := map[string]bool{}
	for _, p := range r.seats {
		if p != nil {
			taken[strings.ToLower(p.name)] = true
		}
	}
	candidate := name
	for i := 2; taken[strings.ToLower(candidate)]; i++ {
		candidate = name + " " + strconv.Itoa(i)
	}
	return candidate
}

// cleanName remove caracteres invisíveis ou de controlo (que serviriam para
// baralhar o ecrã dos outros) e limita o tamanho.
func cleanName(raw string) string {
	var b strings.Builder
	marks := 0
	for _, c := range strings.Join(strings.Fields(raw), " ") {
		if c == utf8.RuneError || unicode.Is(unicode.C, c) {
			continue
		}
		if unicode.Is(unicode.M, c) {
			if marks++; marks > 1 {
				continue
			}
		} else {
			marks = 0
		}
		b.WriteRune(c)
	}
	name := []rune(strings.TrimSpace(b.String()))
	if len(name) > maxNameLength {
		name = name[:maxNameLength]
	}
	return strings.TrimSpace(string(name))
}

func validCode(code string) bool {
	return len(code) == codeLength && strings.Trim(code, codeAlphabet) == ""
}

func (h *Hub) newCode() string {
	for {
		code := make([]byte, codeLength)
		for i := range code {
			n, err := rand.Int(rand.Reader, big.NewInt(int64(len(codeAlphabet))))
			if err != nil {
				panic("failed to generate secure random number: " + err.Error())
			}
			code[i] = codeAlphabet[n.Int64()]
		}
		if h.rooms[string(code)] == nil {
			return string(code)
		}
	}
}

func newToken() string {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		panic("failed to generate secure random number: " + err.Error())
	}
	return hex.EncodeToString(b)
}
