package engine

import (
	"testing"

	"sueca-online/internal/models"
)

func TestDeal(t *testing.T) {
	deck := Shuffle(NewDeck())
	m := &Match{}
	m.deal(2, deck)

	if m.Trump != deck[0] {
		t.Fatal("o trunfo devia ser a carta virada por quem deu")
	}
	if m.Hands[2][0] != m.Trump {
		t.Fatal("a carta de trunfo tem de ficar na mão de quem deu")
	}
	if m.Turn != 3 {
		t.Fatalf("devia sair o jogador à direita de quem deu, saiu %d", m.Turn)
	}
	seen := map[models.Card]bool{}
	for seat, hand := range m.Hands {
		if len(hand) != HandSize {
			t.Fatalf("o lugar %d recebeu %d cartas", seat, len(hand))
		}
		for _, c := range hand {
			if seen[c] {
				t.Fatalf("carta repetida: %+v", c)
			}
			seen[c] = true
		}
	}
}

// fixedMatch dá 2 cartas a cada um. Trunfo paus, sai o lugar 0.
func fixedMatch() *Match {
	return &Match{
		Phase: PhasePlaying, Dealer: 3, Turn: 0, HandNo: 1,
		Trump: card(models.Paus, models.Four),
		Hands: [Seats][]models.Card{
			{card(models.Ouros, models.Ace), card(models.Copas, models.Two)},
			{card(models.Ouros, models.King), card(models.Copas, models.Ace)},
			{card(models.Espadas, models.Ace), card(models.Espadas, models.Two)},
			{card(models.Paus, models.Four), card(models.Ouros, models.Two)},
		},
		tricksPlayed: totalTricks - 2,
	}
}

func mustPlay(t *testing.T, m *Match, seat int, suit models.Suit, rank models.Rank) {
	t.Helper()
	if err := m.Play(seat, suit, rank); err != nil {
		t.Fatalf("lugar %d, %s de %s: %v", seat, rank, suit, err)
	}
}

func TestPlayRejectsIllegalMoves(t *testing.T) {
	m := fixedMatch()
	if err := m.Play(1, models.Ouros, models.King); err != ErrNotYourTurn {
		t.Fatalf("esperava ErrNotYourTurn, obteve %v", err)
	}
	if err := m.Play(0, models.Espadas, models.Ace); err != ErrCardNotInHand {
		t.Fatalf("esperava ErrCardNotInHand, obteve %v", err)
	}
	mustPlay(t, m, 0, models.Ouros, models.Ace)
	if err := m.Play(1, models.Copas, models.Ace); err != ErrMustFollowSuit {
		t.Fatalf("esperava ErrMustFollowSuit, obteve %v", err)
	}
	if len(m.Hands[1]) != 2 || len(m.Trick) != 1 || m.Turn != 1 {
		t.Fatal("uma jogada recusada não pode alterar o estado")
	}
	if err := m.CollectTrick(); err != ErrWrongPhase {
		t.Fatal("não se recolhe uma vaza incompleta")
	}
}

func TestTrickFlow(t *testing.T) {
	m := fixedMatch()
	mustPlay(t, m, 0, models.Ouros, models.Ace)
	mustPlay(t, m, 1, models.Ouros, models.King)
	mustPlay(t, m, 2, models.Espadas, models.Two)
	mustPlay(t, m, 3, models.Ouros, models.Two)

	if m.Phase != PhaseTrickEnd || m.Winner != 0 {
		t.Fatalf("esperava TRICK_END ganho pelo lugar 0, obteve %s/%d", m.Phase, m.Winner)
	}
	if err := m.Play(0, models.Copas, models.Two); err != ErrWrongPhase {
		t.Fatal("não se joga com a vaza anterior ainda na mesa")
	}
	if err := m.CollectTrick(); err != nil {
		t.Fatal(err)
	}
	if m.Points != [2]int{15, 0} || m.Phase != PhasePlaying || m.Turn != 0 {
		t.Fatalf("estado errado depois da vaza: %+v", m)
	}

	mustPlay(t, m, 0, models.Copas, models.Two)
	mustPlay(t, m, 1, models.Copas, models.Ace)
	mustPlay(t, m, 2, models.Espadas, models.Ace)
	mustPlay(t, m, 3, models.Paus, models.Four) // corta
	if m.Winner != 3 {
		t.Fatalf("o corte do lugar 3 devia ganhar, ganhou %d", m.Winner)
	}
	m.CollectTrick()
	if m.Points != [2]int{15, 22} || m.Phase != PhaseHandEnd {
		t.Fatalf("estado errado no fim da mão: %+v", m)
	}
}

func TestTrumpStaysUpUntilPlayed(t *testing.T) {
	m := fixedMatch()
	m.TrumpUp = true
	mustPlay(t, m, 0, models.Ouros, models.Ace)
	mustPlay(t, m, 1, models.Ouros, models.King)
	mustPlay(t, m, 2, models.Espadas, models.Two)
	if err := m.Play(3, models.Paus, models.Four); err != ErrMustFollowSuit {
		t.Fatal("ter o trunfo virado na mesa não dispensa de assistir")
	}
	mustPlay(t, m, 3, models.Ouros, models.Two)
	m.CollectTrick()
	if !m.TrumpUp {
		t.Fatal("o trunfo fica virado enquanto não for jogado")
	}
	mustPlay(t, m, 0, models.Copas, models.Two)
	mustPlay(t, m, 1, models.Copas, models.Ace)
	mustPlay(t, m, 2, models.Espadas, models.Ace)
	mustPlay(t, m, 3, models.Paus, models.Four)
	if m.TrumpUp {
		t.Fatal("depois de jogado, o trunfo sai da mesa")
	}
}

func TestScoreHand(t *testing.T) {
	m := &Match{Points: [2]int{60, 60}}
	m.scoreHand()
	if m.Phase != PhaseHandEnd || m.Result.Winner != NoWinner || m.Carry != 1 {
		t.Fatalf("o empate devia acumular um jogo: %+v", m)
	}

	m.Points = [2]int{29, 91}
	m.scoreHand()
	if m.Games != [2]int{0, 3} || m.Carry != 0 || m.Result.Extra != 1 {
		t.Fatalf("esperava 2+1 jogos para a equipa 1: %+v", m)
	}
	if m.Phase != PhaseHandEnd {
		t.Fatal("com 3 jogos a partida ainda não acabou")
	}

	m.Points = [2]int{40, 80}
	m.scoreHand()
	if m.Phase != PhaseMatchEnd {
		t.Fatal("com 4 jogos a partida acaba")
	}
	if err := m.NextHand(); err != ErrWrongPhase {
		t.Fatal("não há mais mãos depois do fim da partida")
	}
}

// TestFullMatches joga partidas inteiras e verifica os invariantes do jogo.
func TestFullMatches(t *testing.T) {
	for i := 0; i < 200; i++ {
		m := NewMatch()
		for m.Phase != PhaseMatchEnd {
			dealer := m.Dealer
			for m.Phase == PhasePlaying || m.Phase == PhaseTrickEnd {
				if m.Phase == PhaseTrickEnd {
					m.CollectTrick()
					continue
				}
				c, ok := m.AutoPlay(m.Turn)
				if !ok {
					t.Fatal("há sempre pelo menos uma jogada legal")
				}
				mustPlay(t, m, m.Turn, c.Suit, c.Rank)
			}
			if m.Points[0]+m.Points[1] != totalPoints {
				t.Fatalf("a mão somou %v, devia somar 120", m.Points)
			}
			if m.Phase == PhaseHandEnd {
				m.NextHand()
				if m.Dealer != next(dealer) {
					t.Fatal("o baralho devia passar para a direita")
				}
			}
		}
	}
}
