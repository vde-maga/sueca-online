package engine

import (
	"errors"

	"sueca-online/internal/models"
)

var (
	ErrWrongPhase     = errors.New("action not allowed in the current phase")
	ErrNotYourTurn    = errors.New("it is not your turn")
	ErrCardNotInHand  = errors.New("card is not in your hand")
	ErrMustFollowSuit = errors.New("must follow the lead suit if able")
)

// rankHierarchy define a força absoluta de cada carta na Sueca.
// Não se pode comparar por pontos: 2, 3, 4, 5 e 6 valem todos zero.
var rankHierarchy = map[models.Rank]int{
	models.Ace:   10,
	models.Seven: 9,
	models.King:  8,
	models.Queen: 7,
	models.Jack:  6,
	models.Six:   5,
	models.Five:  4,
	models.Four:  3,
	models.Three: 2,
	models.Two:   1,
}

// PlayedCard é uma carta na mesa e o lugar de quem a jogou.
type PlayedCard struct {
	Seat int         `json:"seat"`
	Card models.Card `json:"card"`
}

// canPlay verifica se a carta respeita a obrigação de assistir ao naipe.
func canPlay(hand []models.Card, card models.Card, trick []PlayedCard) bool {
	if len(trick) == 0 {
		return true
	}
	lead := trick[0].Card.Suit
	if card.Suit == lead {
		return true
	}
	for _, c := range hand {
		if c.Suit == lead {
			return false
		}
	}
	return true
}

// beats verifica se a carta a ganha à carta b, que está a ganhar a vaza.
// Uma carta de outro naipe que não seja trunfo é um descarte e nunca ganha.
func beats(a, b models.Card, trump models.Suit) bool {
	if a.Suit == b.Suit {
		return rankHierarchy[a.Rank] > rankHierarchy[b.Rank]
	}
	return a.Suit == trump
}

// trickWinner devolve o lugar que está a ganhar a vaza (não pode estar vazia).
func trickWinner(trick []PlayedCard, trump models.Suit) int {
	best := trick[0]
	for _, p := range trick[1:] {
		if beats(p.Card, best.Card, trump) {
			best = p
		}
	}
	return best.Seat
}

func trickPoints(trick []PlayedCard) int {
	total := 0
	for _, p := range trick {
		total += p.Card.Points
	}
	return total
}

// Valor da mão, em jogos, consoante os pontos da equipa vencedora.
const (
	totalPoints   = 120
	doublePoints  = 91
	gamesNormal   = 1
	gamesDouble   = 2
	gamesBandeira = 4
)

// handValue devolve quantos jogos valem os pontos de uma equipa (0 se não ganhou).
func handValue(points int) int {
	switch {
	case points == totalPoints:
		return gamesBandeira
	case points >= doublePoints:
		return gamesDouble
	case points > totalPoints/2:
		return gamesNormal
	default:
		return 0
	}
}
