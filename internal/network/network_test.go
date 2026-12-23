package network

import (
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/gorilla/websocket"
)

func testConfig() Config {
	cfg := DefaultConfig()
	cfg.Countdown = 5 * time.Millisecond
	cfg.TrickPause = time.Millisecond
	cfg.HandPause = 10 * time.Second // Os testes avançam com READY
	cfg.MaxPerSecond = 1000000       // Os bots jogam mais depressa do que pessoas
	return cfg
}

type table struct {
	t   *testing.T
	hub *Hub
	url string
}

func newTable(t *testing.T, cfg Config) *table {
	hub := NewHub(cfg)
	site := fstest.MapFS{"index.html": {Data: []byte("ola")}, "js/main.js": {Data: []byte("1")}}
	srv := httptest.NewServer(NewHandler(hub, site))
	t.Cleanup(srv.Close)
	return &table{t: t, hub: hub, url: srv.URL}
}

type bot struct {
	t     *testing.T
	conn  *websocket.Conn
	code  string
	token string
	raw   []byte
}

func (tb *table) dial() *bot {
	tb.t.Helper()
	conn, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(tb.url, "http")+"/ws", nil)
	if err != nil {
		tb.t.Fatal(err)
	}
	tb.t.Cleanup(func() { conn.Close() })
	return &bot{t: tb.t, conn: conn}
}

func (tb *table) join(req JoinRoomPayload) *bot {
	tb.t.Helper()
	b := tb.dial()
	b.do(ActionJoinRoom, req)
	var w WelcomePayload
	b.expect(TypeWelcome, &w)
	b.code, b.token = w.RoomCode, w.Token
	return b
}

// fill senta quatro jogadores na mesma mesa privada.
func (tb *table) fill() [4]*bot {
	tb.t.Helper()
	var bots [4]*bot
	bots[0] = tb.join(JoinRoomPayload{Nickname: "J0", Private: true})
	for i := 1; i < 4; i++ {
		bots[i] = tb.join(JoinRoomPayload{Nickname: fmt.Sprint("J", i), RoomCode: bots[0].code})
	}
	return bots
}

func (b *bot) do(action ActionType, payload any) {
	b.t.Helper()
	if err := b.conn.WriteJSON(map[string]any{"action": action, "payload": payload}); err != nil {
		b.t.Fatal(err)
	}
}

// expect lê até aparecer uma mensagem do tipo pedido.
func (b *bot) expect(kind OutgoingMessageType, into any) {
	b.t.Helper()
	b.conn.SetReadDeadline(time.Now().Add(5 * time.Second))
	for {
		_, data, err := b.conn.ReadMessage()
		if err != nil {
			b.t.Fatalf("à espera de %s: %v", kind, err)
		}
		var msg struct {
			Type    OutgoingMessageType
			Payload json.RawMessage
		}
		json.Unmarshal(data, &msg)
		if msg.Type == kind {
			b.raw = data
			if err := json.Unmarshal(msg.Payload, into); err != nil {
				b.t.Fatal(err)
			}
			return
		}
	}
}

func (b *bot) until(what string, ok func(StatePayload) bool) StatePayload {
	b.t.Helper()
	for {
		var s StatePayload
		b.expect(TypeState, &s)
		if ok(s) {
			return s
		}
	}
}

func inPhase(phase string) func(StatePayload) bool {
	return func(s StatePayload) bool { return s.Phase == phase }
}

// playMatch joga como um cliente normal até ao fim da partida.
func (b *bot) playMatch() StatePayload {
	lastHand := 0
	return b.until("MATCH_END", func(s StatePayload) bool {
		switch s.Phase {
		case "PLAYING":
			if s.Game.Turn != s.You {
				return false
			}
			for _, c := range s.Game.Hand {
				if c.Playable {
					b.do(ActionPlayCard, PlayCardPayload{Suit: c.Suit, Rank: c.Rank})
					break
				}
			}
		case "HAND_END":
			if s.Game.HandNo != lastHand {
				lastHand = s.Game.HandNo
				b.do(ActionReady, ReadyPayload{})
			}
		}
		return s.Phase == "MATCH_END"
	})
}

func TestFullMatchAndRematch(t *testing.T) {
	bots := newTable(t, testConfig()).fill()

	results := make(chan StatePayload, 4)
	for _, b := range bots {
		go func() { results <- b.playMatch() }()
	}
	for range bots {
		var s StatePayload
		select {
		case s = <-results:
		case <-time.After(30 * time.Second):
			t.Fatal("a partida não acabou")
		}
		if s.Game.Games[0] < 4 && s.Game.Games[1] < 4 {
			t.Fatalf("a partida acabou sem ninguém chegar aos 4: %v", s.Game.Games)
		}
	}

	for _, b := range bots {
		b.do(ActionReady, ReadyPayload{SwapPartners: true})
	}
	s := bots[0].until("nova partida", inPhase("PLAYING"))
	if s.Game.Games != [2]int{} || s.Players[2].Name != "J3" {
		t.Fatalf("esperava uma partida nova com parceiros trocados: %+v", s.Players[2])
	}
}

func TestStateHidesOtherHands(t *testing.T) {
	bots := newTable(t, testConfig()).fill()
	hands := map[string]int{}
	for i, b := range bots {
		s := b.until("PLAYING", inPhase("PLAYING"))
		if s.You != i || len(s.Game.Hand) != 10 {
			t.Fatalf("mão errada: lugar %d, %d cartas", s.You, len(s.Game.Hand))
		}
		// Só a própria mão (10 cartas) e o trunfo podem ir na mensagem
		if n := strings.Count(string(b.raw), `"suit"`); n != 11 {
			t.Fatalf("a mensagem tem %d cartas, devia ter 11", n)
		}
		for seat, p := range s.Players {
			want := 10
			if seat == s.Game.Dealer {
				want = 9 // e o trunfo virado na mesa
			}
			if p.Cards != want || !s.Game.TrumpUp {
				t.Fatalf("lugar %d: %d cartas na mão, esperava %d", seat, p.Cards, want)
			}
		}
		for _, c := range s.Game.Hand {
			hands[string(c.Suit)+string(c.Rank)]++
		}
	}
	if len(hands) != 40 {
		t.Fatalf("esperava 40 cartas diferentes, obteve %d", len(hands))
	}
}

func TestQuickPlayFindsOpenRoom(t *testing.T) {
	tb := newTable(t, testConfig())
	private := tb.join(JoinRoomPayload{Nickname: "Privado", Private: true})
	first := tb.join(JoinRoomPayload{Nickname: "Tony"})
	if first.code == private.code {
		t.Fatal("Jogar sem link nunca pode cair numa mesa privada")
	}
	second := tb.join(JoinRoomPayload{Nickname: "Paulie"})
	if second.code != first.code {
		t.Fatal("devia entrar na mesa aberta que já existia")
	}
	second.do(ActionSetOpen, SetOpenPayload{Open: false})
	second.until("fechada", func(s StatePayload) bool { return !s.Open })
	if third := tb.join(JoinRoomPayload{Nickname: "Silvio"}); third.code == first.code {
		t.Fatal("a mesa foi fechada a desconhecidos")
	}
}

func TestLinkReopensRoomAndRejectsFifth(t *testing.T) {
	tb := newTable(t, testConfig())
	if b := tb.join(JoinRoomPayload{Nickname: "A", RoomCode: "BCDFGHJK"}); b.code != "bcdfghjk" {
		t.Fatalf("o link devia reabrir a mesma mesa, abriu %s", b.code)
	}
	bots := tb.fill()
	fifth := tb.dial()
	fifth.do(ActionJoinRoom, JoinRoomPayload{Nickname: "E", RoomCode: bots[0].code})
	var e ErrorPayload
	if fifth.expect(TypeError, &e); e.Code != ErrRoomFull {
		t.Fatalf("esperava ROOM_FULL, obteve %s", e.Code)
	}
	fifth.do(ActionJoinRoom, JoinRoomPayload{Nickname: "E", RoomCode: "../../etc"})
	if fifth.expect(TypeError, &e); e.Code != ErrBadRoom {
		t.Fatalf("esperava BAD_ROOM, obteve %s", e.Code)
	}
	fifth.do(ActionJoinRoom, JoinRoomPayload{Nickname: " \u202e\u200b "})
	if fifth.expect(TypeError, &e); e.Code != ErrBadName {
		t.Fatalf("esperava BAD_NAME, obteve %s", e.Code)
	}
}

func TestReconnectKeepsSeat(t *testing.T) {
	tb := newTable(t, testConfig())
	bots := tb.fill()
	before := bots[2].until("PLAYING", inPhase("PLAYING"))
	bots[2].conn.Close()
	bots[0].until("aviso de queda", func(s StatePayload) bool {
		return s.Phase == "PLAYING" && !s.Players[2].Connected && s.Players[2].GraceMs > 0
	})

	back := tb.join(JoinRoomPayload{RoomCode: bots[2].code, Token: bots[2].token})
	after := back.until("PLAYING", inPhase("PLAYING"))
	if after.You != 2 || fmt.Sprint(after.Game.Hand) != fmt.Sprint(before.Game.Hand) || after.Game.Trump != before.Game.Trump {
		t.Fatalf("devia voltar ao mesmo lugar e ao mesmo jogo: %+v", after)
	}

	// O mesmo lugar noutro separador: o antigo é desligado sem direito a voltar
	tb.join(JoinRoomPayload{RoomCode: bots[2].code, Token: bots[2].token})
	for {
		if _, _, err := back.conn.ReadMessage(); err != nil {
			if !websocket.IsCloseError(err, closeReplaced) {
				t.Fatalf("esperava o código %d, obteve %v", closeReplaced, err)
			}
			break
		}
	}
}

func TestLeavingEndsGame(t *testing.T) {
	tb := newTable(t, testConfig())
	bots := tb.fill()
	bots[0].until("PLAYING", inPhase("PLAYING"))
	bots[3].do(ActionLeaveRoom, nil)

	s := bots[0].until("LOBBY", func(s StatePayload) bool { return s.Phase == phaseLobby && s.Notice != nil })
	if s.Notice.Kind != ReasonLeft || s.Notice.Name != "J3" || s.Game != nil || s.Players[3] != nil {
		t.Fatalf("a saída devia acabar o jogo: %+v", s)
	}
	// Com um substituto começa logo outro jogo
	tb.join(JoinRoomPayload{Nickname: "Novo", RoomCode: bots[0].code})
	bots[0].until("PLAYING", inPhase("PLAYING"))
}

func TestLostPlayerEndsGameAndEmptyRoomsVanish(t *testing.T) {
	cfg := testConfig()
	cfg.GameGrace, cfg.RefreshGrace, cfg.LobbyGrace = 30*time.Millisecond, 30*time.Millisecond, 30*time.Millisecond
	tb := newTable(t, cfg)
	bots := tb.fill()
	bots[0].until("PLAYING", inPhase("PLAYING"))
	bots[1].conn.Close()
	s := bots[0].until("LOBBY", func(s StatePayload) bool { return s.Phase == phaseLobby && s.Notice != nil })
	if s.Notice.Kind != ReasonLost {
		t.Fatalf("esperava LOST, obteve %+v", s.Notice)
	}

	for _, b := range bots {
		b.conn.Close()
	}
	deadline := time.Now().Add(3 * time.Second)
	for {
		tb.hub.mu.Lock()
		rooms, clients := len(tb.hub.rooms), tb.hub.clients
		tb.hub.mu.Unlock()
		if rooms == 0 && clients == 0 {
			return
		}
		if time.Now().After(deadline) {
			t.Fatalf("ficaram %d mesas e %d clientes em memória", rooms, clients)
		}
		time.Sleep(5 * time.Millisecond)
	}
}

func TestGhostGivesSeatToNewcomer(t *testing.T) {
	tb := newTable(t, testConfig())
	host := tb.join(JoinRoomPayload{Nickname: "A", Private: true})
	ghost := tb.join(JoinRoomPayload{Nickname: "B", RoomCode: host.code})
	tb.join(JoinRoomPayload{Nickname: "C", RoomCode: host.code})
	ghost.conn.Close()
	host.until("B caiu", func(s StatePayload) bool { return s.Players[1] != nil && !s.Players[1].Connected })
	tb.join(JoinRoomPayload{Nickname: "D", RoomCode: host.code})
	s := host.until("4 sentados", func(s StatePayload) bool { return s.Players[3] != nil })
	if s.Phase != phaseLobby {
		t.Fatal("não pode começar com um jogador ausente")
	}
	tb.join(JoinRoomPayload{Nickname: "E", RoomCode: host.code})
	s = host.until("PLAYING", inPhase("PLAYING"))
	if s.Players[1].Name != "E" {
		t.Fatalf("o lugar do ausente devia ir para E, foi para %s", s.Players[1].Name)
	}
}

func TestIdlePlayer(t *testing.T) {
	cfg := testConfig()
	cfg.Turn = 5 * time.Millisecond
	cfg.HandPause = time.Millisecond
	bots := newTable(t, cfg).fill()
	bots[0].until("vaza jogada pelo relógio", func(s StatePayload) bool {
		return s.Game != nil && len(s.Game.Trick) == 4
	})
	// Ninguém joga: o primeiro a gastar as faltas é posto fora e o jogo acaba
	closed := make(chan error, 4)
	for _, b := range bots {
		go func() {
			for {
				if _, _, err := b.conn.ReadMessage(); err != nil {
					closed <- err
					return
				}
			}
		}()
	}
	select {
	case err := <-closed:
		if !websocket.IsCloseError(err, closeIdle) {
			t.Fatalf("esperava o código %d, obteve %v", closeIdle, err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("quem não joga devia ser posto fora")
	}
}

func TestFloodingIsDisconnected(t *testing.T) {
	cfg := testConfig()
	cfg.MaxPerSecond = 5
	b := newTable(t, cfg).join(JoinRoomPayload{Nickname: "A"})
	for i := 0; i < 10; i++ {
		b.conn.WriteJSON(map[string]any{"action": "EMOTE", "payload": EmotePayload{}})
	}
	b.conn.SetReadDeadline(time.Now().Add(3 * time.Second))
	for {
		if _, _, err := b.conn.ReadMessage(); err != nil {
			if strings.Contains(err.Error(), "timeout") {
				t.Fatal("quem inunda o servidor devia ser desligado")
			}
			return
		}
	}
}

func TestIllegalPlayIsRejected(t *testing.T) {
	bots := newTable(t, testConfig()).fill()
	s := bots[0].until("PLAYING", inPhase("PLAYING"))
	other := bots[(s.Game.Turn+1)%4]
	hand := s.Game.Hand
	if other != bots[0] {
		hand = other.until("PLAYING", inPhase("PLAYING")).Game.Hand
	}
	other.do(ActionPlayCard, PlayCardPayload{Suit: hand[0].Suit, Rank: hand[0].Rank})
	var e ErrorPayload
	if other.expect(TypeError, &e); e.Code != ErrIllegal {
		t.Fatalf("esperava ILLEGAL_MOVE, obteve %s", e.Code)
	}
}

func TestSeatsAndEmotes(t *testing.T) {
	tb := newTable(t, testConfig())
	a := tb.join(JoinRoomPayload{Nickname: "Zé", Private: true})
	b := tb.join(JoinRoomPayload{Nickname: "zé", RoomCode: a.code})
	b.do(ActionChangeSeat, ChangeSeatPayload{Seat: 2})
	s := a.until("troca", func(s StatePayload) bool { return s.Players[2] != nil })
	if s.Players[1] != nil || s.Players[2].Name != "zé 2" {
		t.Fatalf("troca de lugar errada: %+v", s.Players[2])
	}
	b.do(ActionChangeSeat, ChangeSeatPayload{Seat: 0}) // ocupado
	b.do(ActionChangeSeat, ChangeSeatPayload{Seat: 9}) // não existe
	b.do(ActionEmote, EmotePayload{Emote: "<script>"})
	b.do(ActionEmote, EmotePayload{Emote: "clap"})
	var e EmoteEvent
	if a.expect(TypeEmote, &e); e != (EmoteEvent{Seat: 2, Emote: "clap"}) {
		t.Fatalf("emote errado: %+v", e)
	}
}

func TestCleanName(t *testing.T) {
	for in, want := range map[string]string{
		"  Tony   Soprano ":         "Tony Soprano",
		"a\u202eb\u0000c":           "abc",
		"José":                      "José",
		"Z\u0301\u0301\u0301\u0301": "Z\u0301",
		"umnomemesmomuitocomprido":  "umnomemesmomui",
		"\u200b":                    "",
	} {
		if got := cleanName(in); got != want {
			t.Errorf("cleanName(%q) = %q, esperava %q", in, got, want)
		}
	}
}

func TestSiteHeaders(t *testing.T) {
	tb := newTable(t, testConfig())
	srv := httptest.NewServer(NewHandler(tb.hub, fstest.MapFS{"index.html": {}, "js/a.js": {}}))
	defer srv.Close()
	for path, want := range map[string]int{"/": 200, "/js/a.js": 200, "/js/": 404, "/nada": 404, "/healthz": 200} {
		res, err := srv.Client().Get(srv.URL + path)
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		if res.StatusCode != want {
			t.Errorf("%s: esperava %d, obteve %d", path, want, res.StatusCode)
		}
		if res.Header.Get("Set-Cookie") != "" || !strings.Contains(res.Header.Get("Content-Security-Policy"), "default-src 'none'") {
			t.Errorf("%s: cabeçalhos errados: %v", path, res.Header)
		}
	}
}
