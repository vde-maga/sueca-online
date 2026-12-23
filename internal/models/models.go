// Package models define os tipos partilhados entre o motor e a rede.
package models

// Suit representa o naipe da carta
type Suit string

const (
	Ouros   Suit = "Ouros"
	Copas   Suit = "Copas"
	Espadas Suit = "Espadas"
	Paus    Suit = "Paus"
)

// Rank representa o valor/face da carta
type Rank string

const (
	Two   Rank = "2"
	Three Rank = "3"
	Four  Rank = "4"
	Five  Rank = "5"
	Six   Rank = "6"
	Seven Rank = "7" // A manilha
	Jack  Rank = "Valete"
	Queen Rank = "Rainha"
	King  Rank = "Rei"
	Ace   Rank = "Ás"
)

// Card representa uma carta de jogar
type Card struct {
	Suit   Suit `json:"suit"`
	Rank   Rank `json:"rank"`
	Points int  `json:"points"`
}

// Is diz se é a mesma carta, ignorando os pontos.
func (c Card) Is(suit Suit, rank Rank) bool { return c.Suit == suit && c.Rank == rank }
