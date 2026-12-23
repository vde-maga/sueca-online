package engine

import (
	"testing"

	"sueca-online/internal/models"
)

func card(suit models.Suit, rank models.Rank) models.Card {
	for _, c := range NewDeck() {
		if c.Is(suit, rank) {
			return c
		}
	}
	panic("carta inexistente")
}

func trick(cards ...models.Card) []PlayedCard {
	out := make([]PlayedCard, len(cards))
	for i, c := range cards {
		out[i] = PlayedCard{Seat: i, Card: c}
	}
	return out
}

func TestTrickWinner(t *testing.T) {
	tests := []struct {
		name  string
		cards []PlayedCard
		want  int
	}{
		{"o Ás ganha à manilha", trick(
			card(models.Ouros, models.Seven), card(models.Ouros, models.Ace),
			card(models.Ouros, models.King), card(models.Ouros, models.Two)), 1},
		{"a manilha ganha ao Rei", trick(
			card(models.Ouros, models.King), card(models.Ouros, models.Two),
			card(models.Ouros, models.Seven), card(models.Ouros, models.Queen)), 2},
		{"a Rainha ganha ao Valete", trick(
			card(models.Ouros, models.Jack), card(models.Ouros, models.Two),
			card(models.Ouros, models.Three), card(models.Ouros, models.Queen)), 3},
		{"cartas sem pontos também têm hierarquia", trick(
			card(models.Ouros, models.Five), card(models.Copas, models.Ace),
			card(models.Ouros, models.Six), card(models.Espadas, models.King)), 2},
		{"o trunfo mais baixo ganha ao Ás de saída", trick(
			card(models.Ouros, models.Ace), card(models.Ouros, models.King),
			card(models.Ouros, models.Seven), card(models.Paus, models.Two)), 3},
		{"entre vários trunfos ganha o mais alto", trick(
			card(models.Ouros, models.Ace), card(models.Paus, models.Two),
			card(models.Paus, models.Seven), card(models.Ouros, models.King)), 2},
		{"descartes nunca ganham", trick(
			card(models.Ouros, models.Two), card(models.Copas, models.Ace),
			card(models.Espadas, models.Ace), card(models.Copas, models.Seven)), 0},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := trickWinner(tt.cards, models.Paus); got != tt.want {
				t.Fatalf("esperava o lugar %d, obteve %d", tt.want, got)
			}
		})
	}
}

func TestCanPlayFollowSuit(t *testing.T) {
	onTable := trick(card(models.Ouros, models.Ace))
	hand := []models.Card{card(models.Ouros, models.Two), card(models.Paus, models.Ace)}

	if canPlay(hand, hand[1], onTable) {
		t.Fatal("quem tem o naipe de saída é obrigado a assistir")
	}
	if !canPlay(hand, hand[0], onTable) {
		t.Fatal("assistir ao naipe tem de ser legal")
	}
	if !canPlay(hand[1:], hand[1], onTable) {
		t.Fatal("quem não tem o naipe pode jogar o que quiser")
	}
	if !canPlay(hand, hand[1], nil) {
		t.Fatal("quem sai pode jogar qualquer carta")
	}
}

func TestHandValue(t *testing.T) {
	for points, want := range map[int]int{
		0: 0, 59: 0, 60: 0, 61: 1, 90: 1, 91: 2, 118: 2, 120: 4,
	} {
		if got := handValue(points); got != want {
			t.Errorf("%d pontos: esperava %d jogos, obteve %d", points, want, got)
		}
	}
}
