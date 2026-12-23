package network

import (
	"time"

	"sueca-online/internal/engine"
)

const (
	phaseLobby    = "LOBBY"
	phaseStarting = "STARTING"
)

// player é alguém sentado à mesa. Existe só enquanto o lugar for seu.
type player struct {
	token     string
	name      string
	client    *client // nil enquanto está desligado
	lostAt    time.Time
	graceEnds time.Time
	grace     *time.Timer
	ready     bool
	swap      bool // Votou em trocar de parceiros
	idleTurns int
	lastEmote time.Time
}

// room é uma mesa. Vive só em memória e todo o acesso é protegido por hub.mu.
type room struct {
	hub      *Hub
	code     string
	open     bool // Aberta a quem carrega em "Jogar" sem link
	seats    [engine.Seats]*player
	starting bool
	match    *engine.Match
	notice   *Notice

	timer      *time.Timer
	timerID    int
	timerEnds  time.Time
	timerTotal time.Duration
}

func (r *room) phase() string {
	switch {
	case r.match != nil:
		return string(r.match.Phase)
	case r.starting:
		return phaseStarting
	default:
		return phaseLobby
	}
}

func (r *room) count() (seated, connected int) {
	for _, p := range r.seats {
		if p != nil {
			seated++
			if p.client != nil {
				connected++
			}
		}
	}
	return
}

func (r *room) seatOf(p *player) int {
	for i, s := range r.seats {
		if s == p {
			return i
		}
	}
	return -1
}

// schedule define o único temporizador da mesa, substituindo o anterior.
func (r *room) schedule(d time.Duration, fn func()) {
	r.cancelTimer()
	id := r.timerID
	r.timerEnds = time.Now().Add(d)
	r.timerTotal = d
	r.timer = time.AfterFunc(d, func() {
		r.hub.mu.Lock()
		defer r.hub.mu.Unlock()
		if r.timerID != id {
			return // Foi cancelado enquanto esperava pelo lock
		}
		r.cancelTimer()
		fn()
	})
}

func (r *room) cancelTimer() {
	r.timerID++
	if r.timer != nil {
		r.timer.Stop()
		r.timer = nil
	}
}

// advance arma o temporizador da fase atual e manda o novo estado a todos.
// É chamada depois de qualquer alteração ao jogo.
func (r *room) advance() {
	cfg := r.hub.cfg
	switch r.phase() {
	case phaseLobby:
		r.cancelTimer()
		if _, connected := r.count(); connected == engine.Seats {
			r.starting = true
			r.notice = nil
			r.schedule(cfg.Countdown, r.startMatch)
		}
	case string(engine.PhasePlaying):
		// O relógio não anda contra quem está desligado: para isso há o grace.
		if r.seats[r.match.Turn].client == nil {
			r.cancelTimer()
		} else {
			r.schedule(cfg.Turn, r.turnExpired)
		}
	case string(engine.PhaseTrickEnd):
		r.schedule(cfg.TrickPause, func() {
			r.match.CollectTrick()
			r.advance()
		})
	case string(engine.PhaseHandEnd):
		r.schedule(cfg.HandPause, r.nextHand)
	case string(engine.PhaseMatchEnd):
		r.cancelTimer()
	}
	r.broadcastState()
}

func (r *room) startMatch() {
	r.starting = false
	r.clearReady()
	for _, p := range r.seats {
		p.idleTurns = 0
	}
	r.match = engine.NewMatch()
	r.advance()
}

func (r *room) nextHand() {
	r.clearReady()
	r.match.NextHand()
	r.advance()
}

func (r *room) clearReady() {
	for _, p := range r.seats {
		if p != nil {
			p.ready, p.swap = false, false
		}
	}
}

// backToLobby termina o jogo: sem quatro não há sueca.
func (r *room) backToLobby() {
	r.match = nil
	r.starting = false
	r.clearReady()
}

func (r *room) turnExpired() {
	seat := r.match.Turn
	p := r.seats[seat]
	p.idleTurns++
	if p.idleTurns >= r.hub.cfg.MaxIdleTurns {
		c := p.client
		r.remove(p, ReasonIdle)
		c.close(closeIdle)
		return
	}
	if card, ok := r.match.AutoPlay(seat); ok {
		r.match.Play(seat, card.Suit, card.Rank)
	}
	r.advance()
}

// remove liberta o lugar de um jogador. A meio de um jogo, isso acaba-o.
func (r *room) remove(p *player, reason LeaveReason) {
	seat := r.seatOf(p)
	if seat == -1 {
		return
	}
	if p.grace != nil {
		p.grace.Stop()
	}
	if p.client != nil {
		p.client.player, p.client.room = nil, nil
		p.client = nil
	}
	r.seats[seat] = nil

	if seated, _ := r.count(); seated == 0 {
		r.cancelTimer()
		delete(r.hub.rooms, r.code)
		return
	}
	if r.match != nil {
		r.notice = &Notice{Kind: reason, Name: p.name}
	}
	r.backToLobby()
	r.advance()
}

// disconnect guarda o lugar durante algum tempo: um refresh ou uma ida ao
// WhatsApp para partilhar o link não podem custar o jogo a ninguém.
func (r *room) disconnect(p *player, grace time.Duration) {
	p.client = nil
	p.lostAt = time.Now()
	p.graceEnds = p.lostAt.Add(grace)
	p.grace = time.AfterFunc(grace, func() {
		r.hub.mu.Lock()
		defer r.hub.mu.Unlock()
		if p.client == nil && !time.Now().Before(p.graceEnds) {
			r.remove(p, ReasonLost)
		}
	})
	if r.starting {
		r.backToLobby()
	}
	if r.match == nil || r.match.Phase == engine.PhasePlaying && r.seatOf(p) == r.match.Turn {
		r.advance()
	} else {
		r.broadcastState()
	}
}

func (r *room) attach(p *player, c *client) {
	old := p.client
	if p.grace != nil {
		p.grace.Stop()
		p.grace = nil
	}
	p.client = c
	c.player, c.room = p, r
	if old != nil { // O mesmo lugar aberto noutro separador: fica o mais recente
		old.player, old.room = nil, nil
		old.close(closeReplaced)
	}
	if r.match == nil && !r.starting ||
		r.match != nil && r.match.Phase == engine.PhasePlaying && r.seatOf(p) == r.match.Turn && r.timer == nil {
		r.advance()
	} else {
		r.broadcastState()
	}
}

// freeSeat devolve um lugar livre, ou -1. Na sala de espera, quem caiu perde o
// lugar se ele fizer falta a alguém que está mesmo cá.
func (r *room) freeSeat() int {
	if r.match != nil || r.starting {
		return -1
	}
	ghost := -1
	for i, p := range r.seats {
		if p == nil {
			return i
		}
		if p.client == nil && (ghost == -1 || p.lostAt.Before(r.seats[ghost].lostAt)) {
			ghost = i
		}
	}
	if ghost != -1 {
		r.seats[ghost].grace.Stop()
		r.seats[ghost] = nil
	}
	return ghost
}

// markReady regista que o jogador quer continuar e avança quando todos quiserem.
func (r *room) markReady(p *player, swap bool) {
	if r.match == nil || (r.match.Phase != engine.PhaseHandEnd && r.match.Phase != engine.PhaseMatchEnd) {
		return
	}
	p.ready, p.swap = true, swap
	swaps := 0
	for _, s := range r.seats {
		if !s.ready {
			r.broadcastState()
			return
		}
		if s.swap {
			swaps++
		}
	}
	if r.match.Phase == engine.PhaseHandEnd {
		r.nextHand()
		return
	}
	if swaps > engine.Seats/2 {
		// O lugar 0 fica e os outros rodam: em três partidas jogam todos com todos.
		r.seats[1], r.seats[2], r.seats[3] = r.seats[2], r.seats[3], r.seats[1]
	}
	r.startMatch()
}

func (r *room) broadcastState() {
	for seat, p := range r.seats {
		if p != nil && p.client != nil {
			p.client.sendMessage(TypeState, r.view(seat))
		}
	}
}

func (r *room) view(you int) StatePayload {
	s := StatePayload{
		RoomCode: r.code, Open: r.open, Phase: r.phase(), You: you, Notice: r.notice,
	}
	if r.timer != nil {
		s.Timer = &TimerView{LeftMs: msUntil(r.timerEnds), TotalMs: r.timerTotal.Milliseconds()}
	}
	for i, p := range r.seats {
		if p == nil {
			continue
		}
		v := &PlayerView{Name: p.name, Connected: p.client != nil, Ready: p.ready}
		if p.client == nil {
			v.GraceMs = msUntil(p.graceEnds)
		}
		if r.match != nil {
			v.Cards = len(r.match.Hands[i])
			if r.match.TrumpUp && r.match.Dealer == i {
				v.Cards--
			}
		}
		s.Players[i] = v
	}
	m := r.match
	if m == nil {
		return s
	}
	hand := make([]HandCard, len(m.Hands[you]))
	myTurn := m.Phase == engine.PhasePlaying && m.Turn == you
	for i, c := range m.Hands[you] {
		hand[i] = HandCard{Card: c, Playable: myTurn && m.CanPlay(you, c)}
	}
	s.Game = &GameView{
		Hand: hand, Trump: m.Trump, TrumpUp: m.TrumpUp, Dealer: m.Dealer, Turn: m.Turn,
		Trick: m.Trick, TrickWinner: engine.NoWinner, LastTrick: m.LastTrick,
		Points: m.Points, Games: m.Games, Carry: m.Carry, HandNo: m.HandNo, Result: m.Result,
	}
	if m.Phase == engine.PhaseTrickEnd {
		s.Game.TrickWinner = m.Winner
	}
	return s
}

func msUntil(t time.Time) int64 { return max(0, time.Until(t).Milliseconds()) }
