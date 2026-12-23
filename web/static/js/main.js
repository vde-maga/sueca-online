import { isChico, longestWord, loops, svg, token } from './art.js';
import { CLOSE, Connection } from './net.js';
import * as sound from './sound.js';
import { Table } from './table.js';

const $ = (id) => document.getElementById(id);

// Só sessionStorage: sobrevive a um refresh e morre com o separador.
const session = {
  get name() { return sessionStorage.getItem('name') || ''; },
  set name(v) { sessionStorage.setItem('name', v); },
  get seat() { return JSON.parse(sessionStorage.getItem('seat') || 'null'); },
  set seat(v) { v ? sessionStorage.setItem('seat', JSON.stringify(v)) : sessionStorage.removeItem('seat'); },
};

// O código vai no fragmento (#), que o browser nunca envia nos pedidos HTTP:
// não fica em registos de proxies nem no Referer.
const linkCode = () => location.hash.slice(1).toLowerCase();
const setLinkCode = (code) => history.replaceState(null, '', code ? `#${code}` : location.pathname);

const ERRORS = {
  BAD_NAME: 'Escreve um nome para te conhecerem à mesa.',
  BAD_ROOM: 'Esse link não está completo. Pede-o outra vez ou joga noutra mesa.',
  ROOM_FULL: 'Essa mesa já tem quatro. Podes jogar noutra.',
  SERVER_FULL: 'As mesas estão todas ocupadas. Tenta daqui a pouco.',
};
const NOTICES = {
  LEFT: (name) => `${name} saiu e o jogo acabou.`,
  LOST: (name) => `${name} ficou sem ligação e o jogo acabou.`,
  IDLE: (name) => `${name} deixou de jogar e o jogo acabou.`,
};

let state = null;
let toastTimer = 0;
let countdown = 0;

function toast(text) {
  clearTimeout(toastTimer);
  $('toast').textContent = text;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2600);
}

function show(screen) {
  for (const id of ['home', 'lobby', 'game']) $(id).hidden = id !== screen;
}

const table = new Table({ send: (...args) => connection.send(...args), toast });

const connection = new Connection({
  onMessage(type, payload) {
    switch (type) {
      case 'WELCOME':
        session.seat = payload;
        setLinkCode(payload.roomCode);
        table.rejected();
        busy(false);
        break;
      case 'STATE':
        render(payload);
        break;
      case 'EMOTE':
        table.emote(payload);
        break;
      case 'ERROR':
        if (ERRORS[payload.code]) goHome(ERRORS[payload.code], { keepLink: !['ROOM_FULL', 'BAD_ROOM'].includes(payload.code) });
        else table.rejected();
        break;
    }
  },
  onStatus(online) {
    if (online) {
      $('offline').hidden = true;
    } else if (state) {
      $('offline').hidden = false;
    } else {
      $('home-lead').textContent = 'A ligar… está a demorar mais do que o normal.';
    }
  },
  onClosed(code) {
    if (code === CLOSE.REPLACED) goHome('Continuaste esta mesa noutro separador.');
    else if (code === CLOSE.IDLE) goHome('Perdeste o lugar por deixares passar o tempo três vezes.');
    else goHome('', { keepLink: false });
  },
});

// --- Entrada ---

function goHome(error = '', { keepLink = true } = {}) {
  connection.close();
  session.seat = null;
  state = null;
  table.reset();
  clearInterval(countdown);
  $('offline').hidden = true;
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  if (!keepLink) setLinkCode('');
  releaseWakeLock();

  const invited = Boolean(linkCode());
  $('home-lead').textContent = invited ? 'Guardaram-te um lugar à mesa.' : 'Falta gente para a mesa. Puxa uma cadeira.';
  $('join').textContent = invited ? 'Sentar-me' : 'Jogar';
  $('create').hidden = invited;
  $('home-error').textContent = error;
  $('home-error').hidden = !error;
  $('name').value = session.name;
  document.title = 'Suecada';
  greet();
  busy(false);
  show('home');
  if (!matchMedia('(pointer: coarse)').matches) $('name').focus();
}

function busy(on) {
  $('join').disabled = $('create').disabled = on;
  $('join').classList.toggle('busy', on);
}

function enter({ isPrivate = false } = {}) {
  const name = $('name').value.trim();
  if (!name) {
    $('home-error').textContent = ERRORS.BAD_NAME;
    $('home-error').hidden = false;
    $('name').focus();
    return;
  }
  session.name = name;
  sound.unlock();
  busy(true);
  $('home-error').hidden = true;
  connect(isPrivate);
}

// Cada ligação, nova ou retomada, pede o lugar que já for nosso.
function connect(isPrivate = false) {
  connection.open(() => {
    const seat = session.seat;
    return {
      action: 'JOIN_ROOM',
      payload: {
        nickname: session.name,
        roomCode: seat?.roomCode || linkCode(),
        token: seat?.token || '',
        private: isPrivate,
      },
    };
  });
}

function leave() {
  connection.send('LEAVE_ROOM');
  goHome('', { keepLink: false });
}

async function askToLeave() {
  const playing = state?.game && state.phase !== 'MATCH_END';
  if (!playing) return leave();
  const dialog = $('confirm-leave');
  dialog.returnValue = '';
  dialog.showModal();
  dialog.onclose = () => { if (dialog.returnValue === 'leave') leave(); };
}

// --- Estado ---

function render(next) {
  const before = state;
  state = next;
  if (next.game) {
    if (!before?.game) {
      table.reset();
      show('game');
      keepAwake();
    }
    table.render(next);
  } else {
    if (before?.game) {
      table.reset();
      for (const d of document.querySelectorAll('dialog[open]')) d.close();
      ripCloth();
    }
    renderLobby(next, before);
    show('lobby');
  }
  renderTitle(next);
}

function renderTitle(s) {
  if (s.game && s.phase === 'PLAYING' && s.game.turn === s.you) document.title = '● É a tua vez';
  else if (s.game) document.title = 'Suecada';
  else document.title = `${s.players.filter(Boolean).length}/4 à mesa`;
}

function renderLobby(s, before) {
  const seated = s.players.filter(Boolean);
  const was = before && !before.game ? before.players : s.players;
  const missing = 4 - seated.length;
  const away = seated.find((p) => !p.connected);
  if (before && !before.game && seated.length > before.players.filter(Boolean).length) sound.play('join');

  clearInterval(countdown);
  if (s.phase === 'STARTING') {
    const end = performance.now() + s.timer.leftMs;
    const tick = () => {
      $('lobby-title').textContent = `Começa em ${Math.max(1, Math.ceil((end - performance.now()) / 1000))}`;
    };
    tick();
    countdown = setInterval(tick, 200);
  } else if (missing) {
    $('lobby-title').textContent = missing === 1 ? 'Só falta um' : `Faltam ${missing} à mesa`;
  } else {
    $('lobby-title').textContent = `À espera que ${away.name} volte`;
  }

  $('lobby-notice').hidden = !s.notice;
  if (s.notice) $('lobby-notice').textContent = NOTICES[s.notice.kind](s.notice.name);

  $('lobby').classList.toggle('starting', s.phase === 'STARTING');
  $('link').value = `${location.origin}${location.pathname}#${s.roomCode}`;
  $('open').checked = s.open;
  $('open-hint').textContent = s.open
    ? 'Quem carregar em «Jogar» pode ocupar um lugar vago.'
    : 'Só entra quem tiver o link.';
  $('chairs').replaceChildren(...[2, 3, 1, 0].map((pos) => {
    const seat = (s.you + pos) % 4;
    return renderChair(s, seat, pos, s.players[seat]?.name !== was[seat]?.name);
  }));
}

// O jogo acabou: arranca-se a toalha, com os riscos e tudo, e põe-se outra.
function ripCloth() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  sound.play('rip');
  const edge = Array.from({ length: 15 }, (_, i) => [50 + (i % 2 ? 2.5 : -2.5) + Math.random() * 3, (i / 14) * 100]);
  const points = (list) => `polygon(${list.map(([x, y]) => `${x}% ${y}%`).join(',')})`;
  for (const side of [-1, 1]) {
    const half = document.createElement('div');
    half.className = 'rip';
    half.style.clipPath = points([[side < 0 ? 0 : 100, 0], ...edge, [side < 0 ? 0 : 100, 100]]);
    document.body.append(half);
    half.animate(
      [{ transform: 'none' }, { transform: `translate(${side * 3}%, 1%) rotate(${side}deg)`, offset: 0.3 }, { transform: `translate(${side * 75}%, 60%) rotate(${side * 38}deg)` }],
      { duration: 850, easing: 'cubic-bezier(.5,0,.8,.6)', fill: 'forwards' },
    ).onfinish = () => half.remove();
  }
}

// Os lugares aparecem como vão ficar no jogo: nós em baixo, o parceiro em frente.
function renderChair(s, seat, pos, fresh) {
  const p = s.players[seat];
  const mine = pos % 2 === 0;
  const canMove = !p && !mine && s.phase === 'LOBBY';
  const chair = document.createElement(canMove ? 'button' : 'div');
  const kind = p ? (p.connected ? 'taken' : 'away') : `empty${canMove ? '' : ' wait'}`;
  chair.className = `chair p${pos} team-${mine ? 'us' : 'them'} ${kind}${fresh && p ? ' fresh' : ''}`;
  const name = document.createElement('span');
  const role = document.createElement('small');
  if (p) {
    name.textContent = p.name;
    name.style.setProperty('--word', longestWord(p.name));
    role.textContent = p.connected ? ['tu', 'adversário', 'o teu parceiro', 'adversário'][pos] : 'sem rede';
  } else {
    name.textContent = mine ? 'O teu parceiro' : 'Sentar';
    role.textContent = mine ? 'lugar vago' : 'mudar de dupla';
  }
  if (canMove) {
    chair.type = 'button';
    chair.addEventListener('click', () => connection.send('CHANGE_SEAT', { seat }));
  }
  const label = document.createElement('div');
  label.append(name, role);
  chair.append(p ? token({ mine, name: p.name }) : svg('0 0 100 100', `<path d="${loops(pos + 3, 1.05)}"/>`, 'vacant'), label);
  return chair;
}

// --- Convite ---

async function copyLink() {
  const input = $('link');
  try {
    await navigator.clipboard.writeText(input.value);
  } catch { // Sem HTTPS (rede local) não há clipboard API
    input.select();
    if (!document.execCommand('copy')) {
      toast('Copia o link que está selecionado');
      return;
    }
  }
  toast('Link copiado. Manda-o aos teus amigos');
}

async function shareLink() {
  try {
    await navigator.share({ text: 'Anda jogar uma suecada no Café do Silvareira', url: $('link').value });
  } catch (error) {
    if (error.name !== 'AbortError') copyLink();
  }
}

// --- Ecrã ligado durante o jogo ---

let wakeLock = null;
async function keepAwake() {
  try {
    wakeLock = await navigator.wakeLock?.request('screen');
  } catch { /* Bateria fraca ou sem suporte: joga-se na mesma */ }
}
function releaseWakeLock() {
  wakeLock?.release();
  wakeLock = null;
}

// --- Arranque ---

function renderMute() {
  $('mute').setAttribute('aria-pressed', String(sound.isMuted()));
  $('mute').setAttribute('aria-label', 'Sem som');
}

// Quem se apresenta com o nome certo tem música ao balcão.
function greet(aloud = false) {
  const here = isChico($('name').value);
  if (here === $('busker').hasChildNodes()) return;
  $('busker').replaceChildren(...(here ? [token({ mine: true, name: $('name').value })] : []));
  if (!here || !aloud) return;
  sound.unlock();
  setTimeout(() => sound.play('concertina'), 80);
  $('busker').firstChild.classList.add('play');
}

$('name').addEventListener('input', () => greet(true));
$('join-form').addEventListener('submit', (e) => { e.preventDefault(); enter(); });
$('create').addEventListener('click', () => enter({ isPrivate: true }));
$('copy').addEventListener('click', copyLink);
$('share').addEventListener('click', shareLink);
$('share').hidden = !navigator.share;
if (navigator.share) $('copy').classList.remove('primary');
$('link').addEventListener('focus', (e) => e.target.select());
$('open').addEventListener('change', (e) => connection.send('SET_OPEN', { open: e.target.checked }));
$('mute').addEventListener('click', () => { sound.toggleMute(); renderMute(); });
renderMute();
for (const b of document.querySelectorAll('[data-open]')) {
  b.addEventListener('click', () => $(b.dataset.open).showModal());
}
for (const b of document.querySelectorAll('[data-leave]')) b.addEventListener('click', askToLeave);
for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
}
addEventListener('pointerdown', sound.unlock);
addEventListener('hashchange', () => { if (linkCode() !== session.seat?.roomCode) location.reload(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && state?.game) keepAwake(); });

const seat = session.seat;
if (seat && (!linkCode() || linkCode() === seat.roomCode)) {
  connect(); // Foi um refresh: volta diretamente ao lugar
} else {
  session.seat = null;
  goHome();
}
