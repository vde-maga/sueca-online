// A mesa de jogo: transforma o estado enviado pelo servidor em DOM. Os elementos
// das cartas são reaproveitados entre estados para as animações serem contínuas.

import { SAYINGS, isChico, longestWord, loops, mark, svg, token } from './art.js';
import { cardFace, cardId, cardName, sortHand, suitIcon, suitMark } from './cards.js';
import { play } from './sound.js';

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const touch = matchMedia('(pointer: coarse)');

const position = (seat, you) => (seat - you + 4) % 4; // 0 eu, 1 direita, 2 parceiro, 3 esquerda
const OFFSET = [[0, 1], [1, 0], [0, -1], [-1, 0]];

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const loop = (seed, turns) => svg('0 0 100 100', `<path pathLength="1" d="${loops(seed, turns)}"/>`, 'loop');

// Riscos no papel, quatro para ganhar a partida
function tally(games, before = games) {
  const box = el('span', 'tally');
  for (let n = 0; n < 4; n++) {
    box.append(svg('0 0 20 60', `<path pathLength="1" d="${mark(n + 2)}"/>`, n >= games ? 'off' : n < before ? '' : 'new'));
  }
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', games === 1 ? '1 jogo' : `${games} jogos`);
  return box;
}

const centre = (node) => {
  const r = node.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
};

export class Table {
  constructor({ send, leave, toast }) {
    this.send = send;
    this.leave = leave;
    this.toast = toast;
    this.state = null;
    this.pending = null; // Carta que já jogámos mas que o servidor ainda não confirmou
    this.selected = null;
    this.handCards = new Map();
    this.trickCards = new Map();
    this.seats = [...document.querySelectorAll('#game .seat')].map((node) => this.buildSeat(node));
    this.seats.sort((a, b) => a.pos - b.pos);
    this.buildEmotes();
    this.buildScore();
    $('last').addEventListener('click', () => this.showLastTrick());
    setInterval(() => this.tick(), 500);
  }

  buildSeat(node) {
    const name = el('span', 'seat-name');
    const badge = el('span', 'seat-badge');
    const plate = el('div', 'plate');
    const bubble = el('div', 'bubble');
    bubble.hidden = true;
    plate.append(name, badge);
    const pos = Number(node.dataset.pos);
    node.classList.add(pos % 2 ? 'team-them' : 'team-us');
    const piece = el('div', 'piece'); // A carica, com o leque de cartas por trás
    const fan = el('div', 'fan');
    const ring = loop(pos + 1);
    if (pos) piece.append(fan);
    piece.append(ring);
    const shown = el('div', 'card shown'); // O trunfo virado, se foi este a dar
    shown.hidden = true;
    node.append(piece, plate);
    if (pos) node.append(shown);
    node.append(bubble);
    return { pos, node, name, badge, bubble, fan, shown, piece, clock: ring.firstChild, text: '', mood: '' };
  }

  // A peça mostra a inicial, os segundos que faltam ou a cara de quem reagiu.
  paint(view) {
    const name = view.name.textContent;
    const key = [name, view.text, view.mood].join('|');
    if (view.key === key) return;
    view.key = key;
    view.piece.querySelector('.token')?.remove();
    const options = { mine: view.pos % 2 === 0, name, face: view.mood };
    if (view.text) options.letter = view.text;
    view.piece.lastChild.before(token(options));
  }

  buildScore() {
    this.score = ['us', 'them'].map((side) => {
      const box = el('div', `team ${side}`);
      const points = el('b', '', 0);
      const line = el('span', 'line');
      line.append(points, tally(0));
      box.append(el('span', 'team-name', side === 'us' ? 'Nós' : 'Eles'), line);
      return { box, line, points, value: 0, games: 0 };
    });
    this.carry = el('span', 'carry');
    const lines = svg('0 0 164 84', '<path d="M4 27Q50 23 90 26T160 24M82 4Q79 40 83 80"/>');
    lines.setAttribute('preserveAspectRatio', 'none');
    $('score').append(lines, ...this.score.map((t) => t.box), this.carry);
  }

  buildEmotes() {
    const box = $('emotes');
    const button = $('emote-btn');
    const toggle = (show) => {
      box.hidden = !show;
      button.setAttribute('aria-expanded', String(show));
    };
    for (const [id, saying] of Object.entries(SAYINGS)) {
      const b = el('button', 'emote', saying);
      b.type = 'button';
      b.prepend(token({ mine: true, face: id }));
      b.addEventListener('click', () => { this.send('EMOTE', { emote: id }); toggle(false); });
      box.append(b);
    }
    button.addEventListener('click', () => toggle(box.hidden));
    document.addEventListener('pointerdown', (e) => {
      if (!box.hidden && !e.target.closest('.emote-wrap')) toggle(false);
    });
  }

  reset() {
    this.state = null;
    this.pending = null;
    this.selected = null;
    this.handCards.clear();
    this.trickCards.clear();
    $('hand').replaceChildren();
    $('my-trump').replaceChildren();
    $('trick').replaceChildren();
    $('panel').hidden = $('scrim').hidden = true;
    for (const v of this.seats) this.calmDown(v);
    for (const n of document.querySelectorAll('.shower')) n.remove();
    if ($('last-trick').open) $('last-trick').close();
  }

  calmDown(view) {
    clearTimeout(view.moodTimer);
    view.mood = '';
    view.bubble.hidden = true;
  }

  rejected() {
    this.pending = null;
  }

  // Antecipa a nossa jogada para que a carta saia da mão no instante do toque,
  // mesmo com a latência do Tor.
  withPending(state) {
    const g = state.game;
    const id = this.pending;
    if (!id) return state;
    const card = g.hand.find((c) => cardId(c) === id);
    if (!card || state.phase !== 'PLAYING' || g.turn !== state.you) {
      this.pending = null;
      return state;
    }
    return {
      ...state,
      timer: null,
      game: {
        ...g,
        hand: g.hand.filter((c) => c !== card).map((c) => ({ ...c, playable: false })),
        trick: [...(g.trick || []), { seat: state.you, card }],
        turn: g.trick?.length === 3 ? -1 : (state.you + 1) % 4,
      },
    };
  }

  render(raw) {
    const before = this.state;
    this.raw = raw;
    const s = this.withPending(raw);
    this.state = s;
    this.receivedAt = performance.now();
    const g = s.game;
    const newHand = before?.game?.handNo !== g.handNo || !before;
    const myTurn = s.phase === 'PLAYING' && g.turn === s.you;
    const wasMyTurn = before && !newHand && before.phase === 'PLAYING' && before.game.turn === s.you;

    if (newHand) {
      this.selected = null;
      if ($('last-trick').open) $('last-trick').close();
      play('deal');
      if (g.handNo === 1 && !g.trick?.length && !g.lastTrick?.length) {
        this.toast(`O teu parceiro é ${s.players[(s.you + 2) % 4].name}`);
      }
    }
    this.renderScore(s, before);
    this.renderTrump(g);
    this.renderTrick(s, before); // Antes dos lugares: o trunfo voa de onde está virado
    this.renderSeats(s);
    this.renderHand(s, newHand);
    if (newHand && g.trumpUp && !g.trick?.length && !g.lastTrick?.length) this.revealTrump(s);
    this.renderStatus(s);
    this.renderPanel(s, before);
    $('last').disabled = !g.lastTrick?.length;
    if (myTurn && !wasMyTurn) {
      play('turn');
      navigator.vibrate?.(60);
    }
  }

  renderScore(s, before) {
    const g = s.game;
    const us = s.you % 2;
    this.score.forEach((view, i) => {
      const team = i ? 1 - us : us;
      const value = g.points[team];
      if (view.value !== value) this.countTo(view, value, before && value > view.value);
      view.points.setAttribute('aria-label', `${value} pontos`);
      const games = Math.min(4, g.games[team]);
      if (view.games !== games) {
        view.line.lastChild.replaceWith(tally(games, before ? view.games : games));
        view.games = games;
      }
    });
    this.carry.hidden = !g.carry;
    this.carry.textContent = g.carry ? `Vale mais ${g.carry}` : '';
  }

  countTo(view, value, animated) {
    const from = view.value;
    view.value = value;
    if (!animated || calm.matches) {
      view.points.textContent = value;
      return;
    }
    const start = performance.now();
    const step = (now) => {
      if (view.value !== value) return; // Já há um valor mais novo
      const t = Math.max(0, Math.min(1, (now - start) / 600));
      view.points.textContent = Math.round(from + (value - from) * t);
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    view.points.animate([{ scale: 1 }, { scale: 1.25 }, { scale: 1 }], { duration: 600, easing: 'ease-out' });
  }

  renderTrump(g) {
    const box = $('trump');
    if (box.dataset.suit === g.trump.suit) return;
    box.dataset.suit = g.trump.suit;
    box.innerHTML = `<span>trunfo</span>${suitIcon(g.trump.suit)}`;
    $('doodle').innerHTML = suitMark(g.trump.suit);
  }

  renderSeats(s) {
    const g = s.game;
    s.players.forEach((p, seat) => {
      const view = this.seats[position(seat, s.you)];
      const active = s.phase === 'PLAYING' && g.turn === seat;
      view.name.textContent = p.name;
      view.name.style.setProperty('--word', longestWord(p.name));
      const wasActive = view.node.classList.contains('active');
      view.node.classList.toggle('active', active);
      view.node.classList.toggle('away', !p.connected);
      view.node.classList.toggle('winner', g.trickWinner === seat);
      const role = ['tu', '', 'o teu parceiro', ''][view.pos];
      const dealt = g.dealer === seat ? 'deu' : '';
      view.badge.textContent = view.pos === 0 ? (dealt ? 'tu deste' : role) : role && dealt ? 'parceiro, deu' : role || dealt;
      const shows = g.trumpUp && g.dealer === seat && view.pos !== 0;
      if (shows && view.shown.dataset.card !== cardId(g.trump)) {
        view.shown.dataset.card = cardId(g.trump);
        view.shown.innerHTML = cardFace(g.trump);
        view.shown.setAttribute('role', 'img');
        view.shown.setAttribute('aria-label', `Trunfo de ${p.name}: ${cardName(g.trump)}`);
      }
      view.shown.hidden = !shows;
      if (view.pos === 2) $('table').classList.toggle('partner-dealt', shows);
      const inHand = p.cards - (shows ? 1 : 0);
      if (view.pos && view.fan.childElementCount !== inHand) {
        view.fan.replaceChildren(...Array.from({ length: inHand }, (_, i) => {
          const back = el('i');
          back.style.setProperty('--i', i);
          return back;
        }));
        view.fan.style.setProperty('--n', inHand);
      }
      if (active && !wasActive && isChico(p.name)) this.serenade(view);
      view.clock.getAnimations().forEach((a) => a.cancel());
      if (active && s.timer) {
        const left = 1 - s.timer.leftMs / s.timer.totalMs;
        const draw = calm.matches || wasActive ? 0 : 450;
        view.clock.animate(
          [{ strokeDashoffset: draw ? 1 : left }, { strokeDashoffset: left, offset: draw / s.timer.leftMs }, { strokeDashoffset: 1 }],
          { duration: s.timer.leftMs, fill: 'forwards' },
        );
      }
    });
    this.tick();
  }

  // Contagens decrescentes que mudam sem o servidor dizer nada.
  tick() {
    const s = this.state;
    if (!s) return;
    const elapsed = performance.now() - this.receivedAt;
    s.players.forEach((p, seat) => {
      if (!p || p.connected) return;
      const left = Math.max(0, Math.ceil((p.graceMs - elapsed) / 1000));
      this.seats[position(seat, s.you)].badge.textContent = `sem rede, ${left}s`;
    });
    if (s.phase === 'PLAYING' && s.timer) {
      const left = Math.max(0, Math.ceil((s.timer.leftMs - elapsed) / 1000));
      this.setUrgent(left < 10 ? position(s.game.turn, s.you) : -1, left);
    } else {
      this.setUrgent(-1);
    }
  }

  // O Chico da Tina abre a concertina na primeira vez que lhe calha jogar em cada mão.
  serenade(view) {
    if (this.sungAt === this.state.game.handNo) return;
    this.sungAt = this.state.game.handNo;
    setTimeout(() => {
      play('concertina');
      view.piece.querySelector('.concertina')?.classList.add('play');
    }, 250);
  }

  // Nos últimos segundos a peça mostra a contagem
  setUrgent(pos, left) {
    for (const v of this.seats) {
      const urgent = v.pos === pos;
      v.node.classList.toggle('urgent', urgent);
      v.text = urgent ? String(left) : '';
      this.paint(v);
    }
  }

  renderTrick(s, before) {
    const box = $('trick');
    const g = s.game;
    const live = new Set();
    if (g.trick?.length) this.reveal?.finish(); // Já se joga: não tapar a vaza
    for (const { seat, card } of g.trick || []) {
      const id = cardId(card);
      live.add(id);
      let node = this.trickCards.get(id);
      if (!node) {
        const pos = position(seat, s.you);
        node = el('div', `card played slot-${pos} ${pos % 2 ? 'team-them' : 'team-us'}`);
        node.innerHTML = cardFace(card);
        node.setAttribute('role', 'img');
        node.setAttribute('aria-label', `${s.players[seat].name}: ${cardName(card)}`);
        box.append(node);
        this.trickCards.set(id, node);
        if (before) {
          this.flyIn(node, id, pos);
          play('card');
        }
      }
      const wins = s.phase === 'TRICK_END' && g.trickWinner === seat;
      if (wins && !node.classList.contains('winning')) node.append(loop(9, 1.6));
      node.classList.toggle('winning', wins);
    }
    box.classList.toggle('done', s.phase === 'TRICK_END');
    for (const [id, node] of this.trickCards) {
      if (!live.has(id)) {
        node.remove();
        this.trickCards.delete(id);
      }
    }
    if (s.phase === 'TRICK_END' && before?.phase !== 'TRICK_END' && s.timer) {
      const points = g.trick.reduce((sum, p) => sum + p.card.points, 0);
      if (points) box.querySelector('.winning')?.append(el('span', 'gain', `+${points}`));
      // A vaza vai para quem a ganhou
      const to = centre(this.seats[position(g.trickWinner, s.you)].piece);
      const duration = calm.matches ? 1 : 420;
      const delay = Math.max(0, s.timer.leftMs - duration - 60);
      for (const node of this.trickCards.values()) {
        const from = centre(node);
        node.animate(
          [{}, { translate: `${to.x - from.x}px ${to.y - from.y}px`, scale: 0.25, opacity: 0.2 }],
          { duration, delay, easing: 'cubic-bezier(.5,0,.8,.6)', fill: 'forwards' },
        );
      }
      clearTimeout(this.gather);
      this.gather = setTimeout(() => { if (this.state?.phase === 'TRICK_END') play('gather'); }, delay);
    }
  }

  flyIn(node, id, pos) {
    if (calm.matches) return;
    const to = node.getBoundingClientRect();
    let [x, y] = OFFSET[pos].map((v) => v * Math.min(innerWidth, innerHeight) * 0.4);
    let scale = 0.7;
    const { shown } = this.seats[pos];
    const source = this.handCards.get(id) || (!shown.hidden && shown.dataset.card === id ? shown : null);
    const from = source?.getBoundingClientRect();
    if (from?.width) {
      x = from.left + from.width / 2 - (to.left + to.width / 2);
      y = from.top + from.height / 2 - (to.top + to.height / 2);
      scale = from.width / to.width;
    }
    node.animate(
      [
        { translate: `${x}px ${y}px`, scale },
        { translate: '0 0', scale: 1.12, offset: 0.7, easing: 'ease-in' },
        { translate: '0 0', scale: 1 },
      ],
      { duration: 320, easing: 'cubic-bezier(.2,.8,.3,1)' },
    );
  }

  // Quem dá vira o trunfo: aparece grande ao meio e vai para a frente do dono.
  revealTrump(s) {
    if (calm.matches) return;
    const pos = position(s.game.dealer, s.you);
    const node = pos ? this.seats[pos].shown : $('my-trump').querySelector('.card');
    if (!node) return;
    const to = centre(node);
    const from = centre($('table'));
    const start = `${from.x - to.x}px ${from.y - to.y}px`;
    const scale = (Math.min(innerWidth, innerHeight) * 0.3) / to.w;
    this.reveal = node.animate(
      [
        { translate: start, scale: scale * 0.4, opacity: 0, easing: 'cubic-bezier(.2,1.25,.4,1)' },
        { translate: start, scale, opacity: 1, offset: 0.22 },
        { translate: start, scale, offset: 0.68, easing: 'cubic-bezier(.4,0,.2,1)' },
        { translate: '0 0', scale: 1 },
      ],
      { duration: 1700, delay: 350, fill: 'backwards' },
    );
  }

  renderHand(s, newHand) {
    const g = s.game;
    const myTurn = s.phase === 'PLAYING' && g.turn === s.you;
    const trumpId = g.trumpUp && g.dealer === s.you ? cardId(g.trump) : null;
    // O nosso trunfo virado fica na mesa, fora da mão, mas joga-se da mesma forma
    const sorted = sortHand(g.hand, g.trump.suit)
      .sort((a, b) => (cardId(a) === trumpId) - (cardId(b) === trumpId));
    const live = new Set(sorted.map(cardId));
    for (const [id, node] of this.handCards) {
      if (!live.has(id)) {
        node.parentElement.remove();
        this.handCards.delete(id);
      }
    }
    if (!live.has(this.selected)) this.selected = null;
    const inHand = sorted.length - (trumpId ? 1 : 0);
    const dealt = [];
    sorted.forEach((card, i) => {
      const id = cardId(card);
      let node = this.handCards.get(id);
      if (!node) {
        node = el('button', 'card');
        node.type = 'button';
        node.innerHTML = cardFace(card);
        node.setAttribute('aria-label', cardName(card));
        node.addEventListener('click', () => { if (!node.dragged) this.tap(id); });
        this.allowDrag(node, id);
        const slot = el('div', 'slot');
        slot.append(node);
        this.handCards.set(id, node);
        if (newHand && id !== trumpId) dealt.push(node);
      }
      const box = $(id === trumpId ? 'my-trump' : 'hand');
      const index = id === trumpId ? 0 : i;
      if (box.children[index] !== node.parentElement) box.insertBefore(node.parentElement, box.children[index] || null);
      node.parentElement.style.setProperty('--i', index);
      node.parentElement.style.setProperty('--n', inHand);
      node.classList.toggle('blocked', myTurn && !card.playable);
      node.classList.toggle('playable', myTurn && card.playable);
      node.classList.toggle('selected', this.selected === id);
      node.setAttribute('aria-disabled', String(!(myTurn && card.playable)));
    });
    for (const id of ['hand', 'my-trump']) $(id).classList.toggle('my-turn', myTurn);
    if (dealt.length && !calm.matches) this.deal(s, dealt);
  }

  // As cartas saem da mão de quem dá.
  deal(s, nodes) {
    const pos = position(s.game.dealer, s.you);
    const from = centre(pos ? this.seats[pos].piece : $('table'));
    const paths = nodes.map((node) => {
      const to = centre(node);
      return `${from.x - to.x}px ${from.y - to.y}px`;
    });
    nodes.forEach((node, i) => node.animate(
      [{ translate: paths[i], rotate: '-40deg', scale: 0.4, opacity: 0 }, { opacity: 1, offset: 0.3 }, { translate: '0 0', rotate: '0deg', scale: 1 }],
      { duration: 380, delay: i * 50, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' },
    ));
  }

  // Atirar a carta: arrasta-se para a mesa e larga-se.
  allowDrag(node, id) {
    let start = null;
    const end = (e) => {
      if (!start || e.pointerId !== start.id) return;
      const thrown = e.type === 'pointerup' && start.y - e.clientY > 70;
      start = null;
      $('hand').classList.remove('dragging');
      if (!node.dragged) return;
      setTimeout(() => { node.dragged = false; }); // Depois do click que o browser ainda possa mandar
      const s = this.state;
      const mine = s?.phase === 'PLAYING' && s.game.turn === s.you;
      if (thrown && mine) this.tap(id, true);
      if (this.pending === id) return;
      if (!calm.matches) node.animate([{ translate: node.style.translate }, { translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(.2,1.25,.4,1)' });
      node.style.translate = '';
    };
    node.addEventListener('pointerdown', (e) => {
      if (e.button || !e.isPrimary) return;
      start = { id: e.pointerId, x: e.clientX, y: e.clientY };
      node.dragged = false;
    });
    node.addEventListener('pointermove', (e) => {
      if (!start || e.pointerId !== start.id) return;
      const x = e.clientX - start.x;
      const y = e.clientY - start.y;
      if (!node.dragged) {
        if (Math.hypot(x, y) < 10) return;
        node.dragged = true;
        node.setPointerCapture(e.pointerId);
        $('hand').classList.add('dragging');
      }
      node.style.translate = `${x}px ${y}px`;
    });
    node.addEventListener('pointerup', end);
    node.addEventListener('pointercancel', end);
  }

  // Com rato joga-se à primeira. Com o dedo, as cartas sobrepostas são fáceis de
  // falhar: o primeiro toque levanta a carta e o segundo joga-a. Fora da vez, o
  // toque deixa a carta preparada.
  tap(id, thrown = false) {
    const s = this.state;
    const g = s?.game;
    const card = g?.hand.find((c) => cardId(c) === id);
    if (!card) return;
    const myTurn = s.phase === 'PLAYING' && g.turn === s.you;
    if (!myTurn) {
      this.selected = this.selected === id ? null : id;
      this.renderHand(s, false);
      return;
    }
    if (!card.playable) {
      const lead = g.trick[0].card.suit;
      this.toast(`Tens de assistir a ${lead}`);
      play('no');
      this.handCards.get(id).animate(
        [{ translate: '0 0' }, { translate: '-5px 0' }, { translate: '5px 0' }, { translate: '0 0' }],
        { duration: 90, iterations: 2 },
      );
      return;
    }
    if (!thrown && touch.matches && this.selected !== id && g.hand.length > 1) {
      this.selected = id;
      this.renderHand(s, false);
      this.renderStatus(s);
      return;
    }
    if (!this.send('PLAY_CARD', { suit: card.suit, rank: card.rank })) return;
    this.pending = id;
    this.selected = null;
    this.render(this.raw);
  }

  renderStatus(s) {
    const g = s.game;
    let text = '';
    if (s.phase === 'PLAYING' && g.turn === s.you) {
      const lead = g.trick?.[0]?.card.suit;
      const ready = g.hand.find((c) => cardId(c) === this.selected && c.playable);
      if (ready && touch.matches) text = 'Toca outra vez ou atira-a';
      else if (!lead) text = 'És tu a sair';
      else if (this.onlyTableTrump(g)) text = 'Tens de jogar o trunfo da mesa';
      else if (g.hand.some((c) => c.suit === lead)) text = `Tua vez, assiste a ${lead}`;
      else text = `Tua vez, não tens ${lead}`;
    } else if (s.phase === 'PLAYING' && g.turn >= 0) {
      text = `Vez de ${s.players[g.turn].name}`;
    } else if (s.phase === 'TRICK_END') {
      const points = g.trick.reduce((sum, p) => sum + p.card.points, 0);
      const who = g.trickWinner === s.you ? 'A vaza é tua' : `Vaza de ${s.players[g.trickWinner].name}`;
      text = `${who}${points ? `, ${points} pontos` : ''}`;
    }
    if ($('status').textContent !== text) $('status').textContent = text;
    $('status').classList.toggle('mine', s.phase === 'PLAYING' && g.turn === s.you);
  }

  onlyTableTrump(g) {
    const playable = g.hand.filter((c) => c.playable);
    return g.trumpUp && g.hand.length > 1 && playable.length === 1 && cardId(playable[0]) === cardId(g.trump);
  }

  renderPanel(s, before) {
    const panel = $('panel');
    const over = s.phase === 'HAND_END' || s.phase === 'MATCH_END';
    if (!over) {
      panel.hidden = $('scrim').hidden = true;
      return;
    }
    const fresh = panel.hidden;
    const { result: r, games } = s.game;
    const us = s.you % 2;
    const draw = r.winner === -1;
    const won = r.winner === us;
    const match = s.phase === 'MATCH_END';

    let title;
    if (draw) title = 'Empate a 60';
    else if (match) title = won ? 'Ganhámos a partida!' : 'Perdemos a partida';
    else if (r.points[r.winner] === 120) title = won ? 'Demos bandeira!' : 'Levámos bandeira';
    else title = won ? 'Ganhámos a mão' : 'Perdemos a mão';

    let detail;
    if (draw) detail = 'Ninguém paga. A próxima mão vale mais um jogo.';
    else {
      const why = r.points[r.winner] === 120 ? 'bandeira' : r.points[r.winner] > 90 ? 'mais de 90' : '';
      const extra = r.extra ? `${r.extra} do empate` : '';
      detail = [why, extra].filter(Boolean).join(' e ');
      detail = `${won ? 'Eles perderam, eles pagam.' : 'Quem perde é que paga.'}${detail ? ` Vale mais por ${detail}.` : ''}`;
    }

    const sides = [['us', 'Nós', us], ['them', 'Eles', 1 - us]];
    const header = el('header');
    header.append(el('strong', '', 'Café do Silvareira'), el('span', '', `Mesa ${s.roomCode}, mão ${s.game.handNo}`));
    const bill = el('dl');
    const line = (label, value, className) => bill.append(el('dt', className, label), el('dd', className, value));
    for (const [, label, team] of sides) line(label, r.points[team], 'sum');
    line('Total de pontos', 120);
    line(draw ? 'Jogos' : `Jogos para ${won ? 'nós' : 'eles'}`, draw ? 0 : r.games);
    const gained = draw ? 0 : r.games;
    const tallies = el('div', 'panel-games');
    for (const [side, label, team] of sides) {
      const box = el('span', side, label);
      box.append(tally(games[team], fresh && team === r.winner ? games[team] - gained : games[team]));
      tallies.append(box);
    }
    const mine = s.players[s.you];
    const actions = el('div', 'panel-actions');
    const add = (label, className, fn) => {
      const b = el('button', `btn ${className}`, label);
      b.type = 'button';
      b.disabled = mine.ready;
      b.addEventListener('click', fn);
      actions.append(b);
      return b;
    };
    if (match) {
      add('Desforra', 'primary', () => this.send('READY', { swapPartners: false }));
      add('Trocar parceiros', '', () => this.send('READY', { swapPartners: true }));
    } else {
      const b = add('Próxima mão', 'primary timed', () => this.send('READY'));
      if (s.timer) {
        const fill = el('i', 'fill');
        b.append(fill);
        fill.animate(
          [{ transform: `scaleX(${1 - s.timer.leftMs / s.timer.totalMs})` }, { transform: 'scaleX(1)' }],
          { duration: s.timer.leftMs, fill: 'forwards' },
        );
      }
    }
    const waiting = s.players.filter((p) => !p.ready).map((p) => p.name);
    const wait = el('p', 'panel-wait', mine.ready ? `À espera de ${new Intl.ListFormat('pt-PT').format(waiting)}` : '');
    panel.className = `panel ${draw ? 'draw' : won ? 'won us' : 'lost them'}`;
    panel.replaceChildren(header, el('hr'), bill, el('hr'), el('p', 'detail', detail), el('h2', '', title), tallies, actions, wait);
    panel.hidden = $('scrim').hidden = false;
    if (fresh) {
      if (before) play(won ? 'won' : 'lost');
      if (!calm.matches) {
        // Sai da máquina aos soluços
        panel.animate(
          [{ clipPath: 'inset(0 0 100% 0)', translate: '-50% 0' }, { clipPath: 'inset(0 0 0 0)', translate: '-50% 0' }],
          { duration: 1100, easing: 'steps(13)' },
        );
        if (match && won) this.celebrate();
      }
    }
  }

  // Só para quem ganha a partida.
  celebrate() {
    for (let i = 0; i < 26; i++) {
      const bit = el('i', 'shower');
      bit.append(token({ mine: true, letter: '' }));
      bit.style.left = `${Math.random() * 94}%`;
      $('game').append(bit);
      const turn = Math.random() * 1080 - 540;
      bit.animate(
        [{ transform: 'none' }, { transform: `translate(${Math.random() * 120 - 60}px, ${innerHeight + 90}px) rotate(${turn}deg)` }],
        { duration: 1500 + Math.random() * 1300, delay: Math.random() * 1200, easing: 'cubic-bezier(.4,.1,.9,.8)' },
      ).onfinish = () => bit.remove();
    }
  }

  showLastTrick() {
    const s = this.state;
    const cards = s?.game.lastTrick;
    if (!cards?.length) return;
    $('last-cards').replaceChildren(...cards.map(({ seat, card }) => {
      const item = el('figure', seat % 2 === s.you % 2 ? 'us' : 'them');
      const face = el('div', 'card');
      face.innerHTML = cardFace(card);
      face.setAttribute('role', 'img');
      face.setAttribute('aria-label', cardName(card));
      item.append(face, el('figcaption', '', seat === s.you ? 'Tu' : s.players[seat].name));
      return item;
    }));
    $('last-trick').showModal();
  }

  emote({ seat, emote }) {
    if (!this.state) return;
    if (!SAYINGS[emote]) return;
    const view = this.seats[position(seat, this.state.you)];
    const { bubble, piece } = view;
    clearTimeout(view.moodTimer);
    view.mood = emote;
    this.paint(view);
    bubble.textContent = SAYINGS[emote];
    bubble.hidden = false;
    if (!calm.matches) {
      piece.animate([{ transform: 'none' }, { transform: 'scale(1.35) rotate(-10deg)' }, { transform: 'scale(1.2) rotate(8deg)' }, { transform: 'none' }], { duration: 600, easing: 'ease-out' });
      bubble.animate([{ scale: 0.3, opacity: 0 }, { scale: 1, opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,1.25,.4,1)' });
    }
    view.moodTimer = setTimeout(() => { this.calmDown(view); this.paint(view); }, 2400);
  }
}
