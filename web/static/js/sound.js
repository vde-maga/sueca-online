// Sons sintetizados na hora: nenhum ficheiro para descarregar.

let ctx = null;
let muted = sessionStorage.getItem('muted') === '1';

export const isMuted = () => muted;

export function toggleMute() {
  muted = !muted;
  sessionStorage.setItem('muted', muted ? '1' : '0');
  return muted;
}

// Os browsers só deixam tocar som depois de um gesto do utilizador.
export function unlock() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  ctx ??= new Audio();
  if (ctx.state === 'suspended') ctx.resume();
}

function tone(freq, start, length, volume = 0.12, type = 'triangle') {
  const t = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + length);
}

function slap(start = 0, volume = 0.35) {
  const length = 0.07;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.value = 1800;
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(ctx.currentTime + start);
}

// Uma palheta de concertina: duas notas quase iguais, a bater uma na outra
function reed(note, start, length, volume = 0.05) {
  const t = ctx.currentTime + start;
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  filter.type = 'lowpass';
  filter.frequency.value = 2600;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + 0.03);
  gain.gain.setValueAtTime(volume, t + length * 0.7);
  gain.gain.linearRampToValueAtTime(0, t + length);
  filter.connect(gain).connect(ctx.destination);
  for (const cents of [-9, 9]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 440 * 2 ** ((note - 69) / 12);
    osc.detune.value = cents;
    osc.connect(filter);
    osc.start(t);
    osc.stop(t + length);
  }
}

// Um vira inventado para aqui, com o baixo a entrar de trap por baixo
function concertina() {
  const beat = 0.15;
  [74, 78, 81, 79, 78, 76, 74, 76, 78, 76, 73, 69, 74].forEach((n, i) => reed(n, i * beat, i === 12 ? 0.6 : beat * 1.05));
  [[62, 66], [69, 73], [62, 66], [69, 73], [62, 66]].forEach((chord, i) => chord.forEach((n) => reed(n, i * beat * 3, beat * 1.5, 0.028)));
  [0, 4.5, 6, 10.5, 12].forEach((at) => tone(49, at * beat, 0.45, 0.3, 'sine'));
}

const SOUNDS = {
  concertina,
  card: () => slap(),
  deal: () => { for (let i = 0; i < 8; i++) slap(i * 0.06, 0.16); },
  gather: () => { for (let i = 0; i < 4; i++) slap(i * 0.035, 0.14); },
  rip: () => { for (let i = 0; i < 9; i++) slap(i * 0.03, 0.12 + i * 0.03); },
  no: () => tone(150, 0, 0.16, 0.16, 'square'),
  turn: () => { tone(660, 0, 0.18); tone(880, 0.1, 0.25); },
  join: () => tone(520, 0, 0.2),
  won: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.09, 0.35)),
  lost: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.12, 0.35)),
};

export function play(name) {
  if (!muted && ctx?.state === 'running') SOUNDS[name]();
}
