package network

import (
	"encoding/json"

	"sueca-online/internal/engine"
	"sueca-online/internal/models"
)

// ActionType define os tipos de ações que o cliente pode enviar
type ActionType string

const (
	ActionJoinRoom   ActionType = "JOIN_ROOM"
	ActionLeaveRoom  ActionType = "LEAVE_ROOM"
	ActionChangeSeat ActionType = "CHANGE_SEAT"
	ActionSetOpen    ActionType = "SET_OPEN"
	ActionPlayCard   ActionType = "PLAY_CARD"
	ActionReady      ActionType = "READY"
	ActionEmote      ActionType = "EMOTE"
)

// IncomingMessage é o wrapper para todas as mensagens vindas do Cliente
type IncomingMessage struct {
	Action  ActionType      `json:"action"`
	Payload json.RawMessage `json:"payload"`
}

// JoinRoomPayload pede um lugar numa mesa.
//   - Com RoomCode: entra nessa mesa (se já não existir, volta a abri-la).
//   - Sem RoomCode: entra numa mesa aberta ou cria uma se não houver nenhuma.
//   - Sem RoomCode e com Private: cria sempre uma mesa nova, só com link.
//
// Token é a chave recebida em WELCOME e serve para recuperar o lugar.
type JoinRoomPayload struct {
	Nickname string `json:"nickname"`
	RoomCode string `json:"roomCode"`
	Private  bool   `json:"private"`
	Token    string `json:"token"`
}

type ChangeSeatPayload struct {
	Seat int `json:"seat"`
}

type SetOpenPayload struct {
	Open bool `json:"open"`
}

type PlayCardPayload struct {
	Suit models.Suit `json:"suit"`
	Rank models.Rank `json:"rank"`
}

// ReadyPayload avança para a mão seguinte ou, no fim da partida, pede desforra.
// SwapPartners vota em trocar as equipas.
type ReadyPayload struct {
	SwapPartners bool `json:"swapPartners"`
}

type EmotePayload struct {
	Emote string `json:"emote"`
}

// --- Respostas do Servidor ---

// OutgoingMessageType define os tipos de eventos que o servidor envia
type OutgoingMessageType string

const (
	TypeWelcome OutgoingMessageType = "WELCOME"
	TypeState   OutgoingMessageType = "STATE"
	TypeEmote   OutgoingMessageType = "EMOTE"
	TypeError   OutgoingMessageType = "ERROR"
	// TypePing deixa o browser detetar ligações mortas (não vê os pings do protocolo)
	TypePing OutgoingMessageType = "PING"
)

// OutgoingMessage é o wrapper para todas as mensagens enviadas para o Cliente
type OutgoingMessage struct {
	Type    OutgoingMessageType `json:"type"`
	Payload any                 `json:"payload,omitempty"`
}

// ErrorCode identifica o erro; o texto que o jogador lê é escolhido pelo cliente.
type ErrorCode string

const (
	ErrBadMessage ErrorCode = "BAD_MESSAGE"
	ErrBadName    ErrorCode = "BAD_NAME"
	ErrBadRoom    ErrorCode = "BAD_ROOM"
	ErrRoomFull   ErrorCode = "ROOM_FULL"
	ErrServerFull ErrorCode = "SERVER_FULL"
	ErrIllegal    ErrorCode = "ILLEGAL_MOVE"
	ErrFollowSuit ErrorCode = "MUST_FOLLOW_SUIT"
)

type ErrorPayload struct {
	Code ErrorCode `json:"code"`
}

type WelcomePayload struct {
	RoomCode string `json:"roomCode"`
	Token    string `json:"token"`
}

type EmoteEvent struct {
	Seat  int    `json:"seat"`
	Emote string `json:"emote"`
}

// StatePayload é a fotografia completa da mesa vista por UM jogador. É enviada a
// cada alteração, por isso quem se religa fica logo a par de tudo. Nunca contém
// as cartas dos outros.
type StatePayload struct {
	RoomCode string         `json:"roomCode"`
	Open     bool           `json:"open"`
	Phase    string         `json:"phase"` // LOBBY, STARTING ou uma engine.Phase
	You      int            `json:"you"`
	Players  [4]*PlayerView `json:"players"`
	Timer    *TimerView     `json:"timer"`
	Notice   *Notice        `json:"notice"`
	Game     *GameView      `json:"game"`
}

// TimerView usa durações e não horas, porque os relógios dos clientes mentem.
type TimerView struct {
	LeftMs  int64 `json:"leftMs"`
	TotalMs int64 `json:"totalMs"`
}

type PlayerView struct {
	Name      string `json:"name"`
	Connected bool   `json:"connected"`
	GraceMs   int64  `json:"graceMs,omitempty"` // Tempo que tem para voltar
	Cards     int    `json:"cards"`             // Na mão, sem contar o trunfo virado na mesa
	Ready     bool   `json:"ready"`
}

// Notice explica porque é que o jogo voltou à sala de espera.
type Notice struct {
	Kind LeaveReason `json:"kind"`
	Name string      `json:"name"`
}

type LeaveReason string

const (
	ReasonLeft LeaveReason = "LEFT" // Saiu
	ReasonLost LeaveReason = "LOST" // Perdeu a ligação e não voltou a tempo
	ReasonIdle LeaveReason = "IDLE" // Deixou acabar o tempo vezes a mais
)

type HandCard struct {
	models.Card
	Playable bool `json:"playable"`
}

type GameView struct {
	Hand        []HandCard          `json:"hand"`
	Trump       models.Card         `json:"trump"`
	TrumpUp     bool                `json:"trumpUp"` // Virado na mesa, à frente de quem deu
	Dealer      int                 `json:"dealer"`
	Turn        int                 `json:"turn"`
	Trick       []engine.PlayedCard `json:"trick"`
	TrickWinner int                 `json:"trickWinner"`
	LastTrick   []engine.PlayedCard `json:"lastTrick"`
	Points      [2]int              `json:"points"`
	Games       [2]int              `json:"games"`
	Carry       int                 `json:"carry"`
	HandNo      int                 `json:"handNo"`
	Result      *engine.HandResult  `json:"result"`
}
