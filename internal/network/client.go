package network

import (
	"encoding/json"
	"time"

	"github.com/gorilla/websocket"
)

const (
	writeWait      = 10 * time.Second
	pingPeriod     = 15 * time.Second
	pongWait       = 40 * time.Second
	joinWait       = 15 * time.Second // Quem se liga e não se senta é posto na rua
	maxMessageSize = 1024
	sendBuffer     = 64
)

// Códigos de fecho que dizem ao browser para NÃO se voltar a ligar sozinho.
const (
	closeReplaced = 4001
	closeIdle     = 4002
	closeLeft     = 4003
)

// client é uma ligação WebSocket. room e player são protegidos por hub.mu.
// Só o writePump escreve mensagens, como o gorilla/websocket exige.
type client struct {
	hub    *Hub
	conn   *websocket.Conn
	send   chan []byte
	done   chan struct{}
	room   *room
	player *player
}

// sendMessage nunca bloqueia: um cliente que não lê é desligado.
func (c *client) sendMessage(kind OutgoingMessageType, payload any) {
	data, err := json.Marshal(OutgoingMessage{Type: kind, Payload: payload})
	if err != nil {
		return
	}
	select {
	case c.send <- data:
	default:
		c.conn.Close()
	}
}

func (c *client) sendError(code ErrorCode) {
	c.sendMessage(TypeError, ErrorPayload{Code: code})
}

// close despede-se com um código. Corre à parte para não prender o hub à rede.
func (c *client) close(code int) {
	go func() {
		c.conn.WriteControl(websocket.CloseMessage,
			websocket.FormatCloseMessage(code, ""), time.Now().Add(writeWait))
		c.conn.Close()
	}()
}

func (c *client) writePump() {
	ticker := time.NewTicker(pingPeriod)
	defer func() {
		ticker.Stop()
		c.conn.Close()
	}()
	ping, _ := json.Marshal(OutgoingMessage{Type: TypePing})
	for {
		var err error
		select {
		case <-c.done:
			return
		case data := <-c.send:
			c.conn.SetWriteDeadline(time.Now().Add(writeWait))
			err = c.conn.WriteMessage(websocket.TextMessage, data)
		case <-ticker.C:
			c.conn.SetWriteDeadline(time.Now().Add(writeWait))
			if err = c.conn.WriteMessage(websocket.TextMessage, ping); err == nil {
				err = c.conn.WriteMessage(websocket.PingMessage, nil)
			}
		}
		if err != nil {
			return
		}
	}
}

func (c *client) readPump() {
	cleanly := false
	defer func() {
		close(c.done)
		c.hub.disconnect(c, cleanly)
		c.conn.Close()
	}()

	c.conn.SetReadLimit(maxMessageSize)
	c.conn.SetReadDeadline(time.Now().Add(joinWait))
	c.conn.SetPongHandler(func(string) error {
		joined := false
		c.hub.inRoom(c, func(*room, *player) { joined = true })
		if joined {
			c.conn.SetReadDeadline(time.Now().Add(pongWait))
		}
		return nil
	})

	window, count := time.Now(), 0
	for {
		_, data, err := c.conn.ReadMessage()
		if err != nil {
			cleanly = websocket.IsCloseError(err, websocket.CloseGoingAway, websocket.CloseNormalClosure)
			return
		}
		if time.Since(window) > time.Second {
			window, count = time.Now(), 0
		}
		if count++; count > c.hub.cfg.MaxPerSecond {
			return
		}
		var msg IncomingMessage
		if json.Unmarshal(data, &msg) != nil || !c.handle(msg) {
			c.sendError(ErrBadMessage)
		}
	}
}

// handle executa uma ação. Devolve false se a mensagem não fizer sentido.
func (c *client) handle(msg IncomingMessage) bool {
	switch msg.Action {
	case ActionJoinRoom:
		p, ok := parse[JoinRoomPayload](msg.Payload)
		if ok {
			c.conn.SetReadDeadline(time.Now().Add(pongWait))
			c.hub.join(c, p)
		}
		return ok
	case ActionLeaveRoom:
		c.hub.leave(c)
		c.close(closeLeft)
		return true
	case ActionChangeSeat:
		p, ok := parse[ChangeSeatPayload](msg.Payload)
		if ok {
			c.hub.changeSeat(c, p.Seat)
		}
		return ok
	case ActionSetOpen:
		p, ok := parse[SetOpenPayload](msg.Payload)
		if ok {
			c.hub.setOpen(c, p.Open)
		}
		return ok
	case ActionPlayCard:
		p, ok := parse[PlayCardPayload](msg.Payload)
		if ok {
			c.hub.playCard(c, p)
		}
		return ok
	case ActionReady:
		p, ok := parse[ReadyPayload](msg.Payload)
		if ok {
			c.hub.ready(c, p.SwapPartners)
		}
		return ok
	case ActionEmote:
		p, ok := parse[EmotePayload](msg.Payload)
		if ok {
			c.hub.emote(c, p.Emote)
		}
		return ok
	default:
		return false
	}
}

func parse[T any](raw json.RawMessage) (T, bool) {
	var v T
	err := json.Unmarshal(raw, &v)
	return v, err == nil
}
