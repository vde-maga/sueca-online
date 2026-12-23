// As cartas são desenhadas em SVG, para ficarem nítidas em qualquer ecrã.
import { FIGURES, INK, VIEWS } from './figures.js';

const { red: RED, black: BLACK, white: PAPER } = INK;

const SUITS = {
  Copas: { id: 'copas', red: true, path: 'M16 29C6 21 2 16 2 10.5A7 7 0 0 1 16 8A7 7 0 0 1 30 10.5C30 16 26 21 16 29Z' },
  Ouros: { id: 'ouros', red: true, path: 'M16 1Q21 10 28 16Q21 22 16 31Q11 22 4 16Q11 10 16 1Z' },
  Espadas: { id: 'espadas', red: false, path: 'M16 2C20 9 30 13 30 20A6.5 6.5 0 0 1 18 23Q18 28 21 30H11Q14 28 14 23A6.5 6.5 0 0 1 2 20C2 13 12 9 16 2Z' },
  Paus: { id: 'paus', red: false, path: 'M16 2A6.7 6.7 0 0 1 21.5 12.6A6.7 6.7 0 1 1 18 23Q18 28 21 30H11Q14 28 14 23A6.7 6.7 0 1 1 10.5 12.6A6.7 6.7 0 0 1 16 2Z' },
};

// O trunfo, em grande e apagado, no meio da toalha
export const suitMark = (suit) =>
  `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="${SUITS[suit].path}" fill="${isRed(suit) ? RED : BLACK}"/></svg>`;

const INDEX = { 'Ás': 'A', Rei: 'K', Rainha: 'Q', Valete: 'J' };
const STRENGTH = ['2', '3', '4', '5', '6', 'Valete', 'Rainha', 'Rei', '7', 'Ás'];

export const cardId = (c) => `${c.suit}-${c.rank}`;
export const cardName = (c) => `${c.rank} de ${c.suit}`;
export const isRed = (suit) => SUITS[suit].red;

export function suitIcon(suit) {
  return `<svg class="suit ${isRed(suit) ? 'red' : 'black'}" viewBox="0 0 32 32" role="img" aria-label="${suit}"><path d="${SUITS[suit].path}"/></svg>`;
}

const shape = (suit, x, y, size, extra = '') =>
  `<path d="${SUITS[suit].path}" transform="translate(${x - size / 2} ${y - size / 2}) scale(${size / 32})" ${extra}/>`;

// Lê-se de relance: cheias as que valem pontos, só contorno as que não valem nada.
export function cardFace({ suit, rank }) {
  const ink = isRed(suit) ? RED : BLACK;
  const figure = FIGURES[rank];
  const front = figure ? PAPER : ink;
  const low = { Copas: 186, Ouros: 198 }[suit] || 204; // O algarismo assenta na parte larga do naipe
  let art;
  if (figure) {
    art = `<path d="M0 0H200V280H0Z" fill="${ink}"/>${figure}`;
  } else if (rank === 'Ás') {
    const { suit: [x, y, size], art: view } = VIEWS[suit];
    art = shape(suit, x, y, size, `fill="${ink}"`) + view;
  } else if (rank === '7') {
    art = `${shape(suit, 114, 178, 172, `fill="${ink}"`)}<text x="114" y="${low + 1}" text-anchor="middle" class="big" fill="${PAPER}">7</text>`;
  } else {
    art = `${shape(suit, 114, 174, 150, `fill="none" stroke="${ink}" stroke-width="1.300"`)}<text x="114" y="${low}" text-anchor="middle" class="big low" fill="${ink}">${rank}</text>`;
  }
  return `<svg class="card-face" viewBox="0 0 200 280" aria-hidden="true">
    <path d="M0 0H200V280H0Z" fill="${PAPER}"/>${art}
    <text x="34" y="58" text-anchor="middle" class="index" fill="${front}">${INDEX[rank] || rank}</text>${shape(suit, 34, 84, 34, `fill="${front}"`)}
  </svg>`;
}

// Naipes de cores alternadas, trunfo à direita, cartas por ordem de força.
export function sortHand(hand, trump) {
  const present = new Set(hand.map((c) => c.suit));
  present.delete(trump);
  const reds = ['Copas', 'Ouros'].filter((s) => present.has(s));
  const blacks = ['Espadas', 'Paus'].filter((s) => present.has(s));
  // Começa pela cor em maioria; em empate, de forma a acabar na cor oposta ao trunfo
  let red = reds.length === blacks.length ? isRed(trump) : reds.length > blacks.length;
  const order = [];
  while (reds.length || blacks.length) {
    const from = red ? reds : blacks;
    if (from.length) order.push(from.shift());
    red = !red;
  }
  order.push(trump);
  return [...hand].sort((a, b) =>
    order.indexOf(a.suit) - order.indexOf(b.suit) || STRENGTH.indexOf(a.rank) - STRENGTH.indexOf(b.rank));
}
