package engine

import (
	"crypto/rand"
	"math/big"

	"sueca-online/internal/models"
)

const (
	Seats        = 4
	HandSize     = 10
	GamesToWin   = 4 // Uma partida é à primeira equipa a fazer 4 jogos
	NoWinner     = -1
	totalTricks  = HandSize
	cardsInTrick = Seats
)

// Phase define os estados possíveis de uma partida:
//
//	PLAYING -> TRICK_END -> PLAYING   (próxima vaza)
//	                     -> HAND_END  -> PLAYING (próxima mão)
//	                     -> MATCH_END
type Phase string

const (
	PhasePlaying  Phase = "PLAYING"
	PhaseTrickEnd Phase = "TRICK_END" // 4 cartas na mesa, à espera de serem recolhidas
	PhaseHandEnd  Phase = "HAND_END"
	PhaseMatchEnd Phase = "MATCH_END"
)

// HandResult resume o fim de uma mão.
type HandResult struct {
	Winner int    `json:"winner"` // Equipa vencedora ou NoWinner em caso de empate
	Points [2]int `json:"points"`
	Games  int    `json:"games"` // Jogos ganhos, já com os acumulados de empates
	Extra  int    `json:"extra"` // Parte de Games que veio de empates anteriores
}

// Match é uma partida completa. É lógica pura: não sabe nada de rede, nomes ou
// relógios. Os lugares vão de 0 a 3 no sentido do jogo (contrário ao dos
// ponteiros do relógio), por isso os parceiros são 0+2 e 1+3.
type Match struct {
	Phase     Phase
	Dealer    int
	Turn      int
	Trump     models.Card // Carta virada, pertence a quem deu
	TrumpUp   bool        // A carta de trunfo ainda está virada na mesa, à frente de quem deu
	Hands     [Seats][]models.Card
	Trick     []PlayedCard
	LastTrick []PlayedCard
	Winner    int // Lugar que ganhou a última vaza completa
	Points    [2]int
	Games     [2]int
	Carry     int // Jogos extra em disputa devido a empates 60-60
	HandNo    int
	Result    *HandResult

	tricksPlayed int
}

// TeamOf devolve a equipa (0 ou 1) de um lugar.
func TeamOf(seat int) int { return seat % 2 }

func next(seat int) int { return (seat + 1) % Seats }

// NewMatch começa uma partida com um dador sorteado.
func NewMatch() *Match {
	n, err := rand.Int(rand.Reader, big.NewInt(Seats))
	if err != nil {
		panic("failed to generate secure random number: " + err.Error())
	}
	return newMatchWithDealer(int(n.Int64()))
}

func newMatchWithDealer(dealer int) *Match {
	m := &Match{}
	m.deal(dealer, Shuffle(NewDeck()))
	return m
}

// deal distribui um baralho já baralhado e prepara a primeira vaza.
// Quem deu fica com 9 cartas na mão e o trunfo virado à sua frente. A carta é
// sua e conta para assistir, por isso continua em Hands até ser jogada.
// Sai o jogador à sua direita.
func (m *Match) deal(dealer int, deck []models.Card) {
	seat := dealer
	for i := 0; i < Seats; i++ {
		hand := make([]models.Card, HandSize)
		copy(hand, deck[i*HandSize:(i+1)*HandSize])
		m.Hands[seat] = hand
		seat = next(seat)
	}
	m.Dealer = dealer
	m.Trump = deck[0]
	m.TrumpUp = true
	m.Turn = next(dealer)
	m.Trick = nil
	m.LastTrick = nil
	m.Winner = NoWinner
	m.Points = [2]int{}
	m.Result = nil
	m.tricksPlayed = 0
	m.HandNo++
	m.Phase = PhasePlaying
}

// CanPlay diz se a carta é uma jogada legal para esse lugar nesta vaza.
func (m *Match) CanPlay(seat int, card models.Card) bool {
	return canPlay(m.Hands[seat], card, m.Trick)
}

// Play joga uma carta. Só o naipe e o valor vêm de fora: a carta que vai para a
// mesa é a que está na mão, por isso o cliente nunca pode mentir nos pontos.
func (m *Match) Play(seat int, suit models.Suit, rank models.Rank) error {
	if m.Phase != PhasePlaying {
		return ErrWrongPhase
	}
	if seat != m.Turn {
		return ErrNotYourTurn
	}
	hand := m.Hands[seat]
	index := -1
	for i, c := range hand {
		if c.Is(suit, rank) {
			index = i
			break
		}
	}
	if index == -1 {
		return ErrCardNotInHand
	}
	card := hand[index]
	if !canPlay(hand, card, m.Trick) {
		return ErrMustFollowSuit
	}

	m.Hands[seat] = append(hand[:index], hand[index+1:]...)
	m.Trick = append(m.Trick, PlayedCard{Seat: seat, Card: card})
	if card == m.Trump {
		m.TrumpUp = false
	}

	if len(m.Trick) < cardsInTrick {
		m.Turn = next(seat)
		return nil
	}
	m.Winner = trickWinner(m.Trick, m.Trump.Suit)
	m.Turn = m.Winner
	m.Phase = PhaseTrickEnd
	return nil
}

// CollectTrick recolhe a vaza completa, soma os pontos e avança para a próxima
// vaza, para o fim da mão ou para o fim da partida.
func (m *Match) CollectTrick() error {
	if m.Phase != PhaseTrickEnd {
		return ErrWrongPhase
	}
	m.Points[TeamOf(m.Winner)] += trickPoints(m.Trick)
	m.LastTrick = m.Trick
	m.Trick = nil
	m.tricksPlayed++

	if m.tricksPlayed < totalTricks {
		m.Phase = PhasePlaying
		return nil
	}
	m.scoreHand()
	return nil
}

func (m *Match) scoreHand() {
	m.Phase = PhaseHandEnd
	m.Result = &HandResult{Winner: NoWinner, Points: m.Points}
	for team, points := range m.Points {
		value := handValue(points)
		if value == 0 {
			continue
		}
		m.Result.Winner = team
		m.Result.Extra = m.Carry
		m.Result.Games = value + m.Carry
		m.Carry = 0
		m.Games[team] += m.Result.Games
		if m.Games[team] >= GamesToWin {
			m.Phase = PhaseMatchEnd
		}
		return
	}
	m.Carry++ // 60-60: ninguém ganha e a próxima mão vale mais um jogo
}

// NextHand passa o baralho à direita e distribui uma nova mão.
func (m *Match) NextHand() error {
	if m.Phase != PhaseHandEnd {
		return ErrWrongPhase
	}
	m.deal(next(m.Dealer), Shuffle(NewDeck()))
	return nil
}

// AutoPlay escolhe a carta a jogar por quem deixou acabar o tempo: a legal
// que menos estraga (menos pontos, sem gastar trunfo se possível).
func (m *Match) AutoPlay(seat int) (models.Card, bool) {
	var best models.Card
	bestCost, found := 0, false
	for _, c := range m.Hands[seat] {
		if !m.CanPlay(seat, c) {
			continue
		}
		cost := c.Points*100 + rankHierarchy[c.Rank]
		if c.Suit == m.Trump.Suit {
			cost += 500
		}
		if !found || cost < bestCost {
			best, bestCost, found = c, cost, true
		}
	}
	return best, found
}
