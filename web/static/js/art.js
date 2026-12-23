// O que se risca na toalha, desenhado em SVG, e as peças dos jogadores.

const NS = 'http://www.w3.org/2000/svg';

export function svg(viewBox, inner, className = '') {
  const node = document.createElementNS(NS, 'svg');
  node.setAttribute('viewBox', viewBox);
  node.setAttribute('aria-hidden', 'true');
  if (className) node.setAttribute('class', className);
  node.innerHTML = inner;
  return node;
}

// Acaso com semente: o mesmo traço sai sempre igual, para não tremer a cada estado.
function dice(seed) {
  let n = seed * 7919 + 17;
  return (size) => {
    n = (n * 16807) % 2147483647;
    return ((n % 1000) / 500 - 1) * size;
  };
}

function curve(points) {
  const f = (v) => v.toFixed(1);
  let d = `M${f(points[0][0])} ${f(points[0][1])}`;
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [points[i - 1] || points[i], points[i], points[i + 1], points[i + 2] || points[i + 1]];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}

// Voltas de caneta à roda de qualquer coisa, numa caixa de 100 por 100
export function loops(seed = 1, turns = 2.3) {
  const r = dice(seed);
  const points = [];
  const steps = Math.round(turns * 10);
  for (let i = 0; i <= steps; i++) {
    const a = -2.1 + (i / 10) * Math.PI * 2;
    const radius = 46 + r(2.6);
    points.push([50 + Math.cos(a) * radius, 50 + Math.sin(a) * (radius - 1)]);
  }
  return curve(points);
}

// Um traço de ponta a ponta, numa caixa de 100 por 20
export function stroke(seed = 1) {
  const r = dice(seed);
  return curve([0, 1, 2, 3, 4].map((i) => [2 + i * 24, 10 + r(2.5)]));
}

// Um risco no papel, numa caixa de 20 por 60
export const mark = (seed) => {
  const r = dice(seed);
  return curve([[12 + r(3), 4 + r(3)], [10 + r(2), 30], [8 + r(3), 56 + r(3)]]);
};


const WHITE = '#ffffff';
const YELLOW = '#ffc21a';

function capEdge() {
  const teeth = 21;
  let d = '';
  for (let i = 0; i < teeth; i++) {
    const at = (k, radius) => {
      const a = ((i + k) / teeth) * Math.PI * 2;
      return `${(50 + Math.cos(a) * radius).toFixed(1)} ${(50 + Math.sin(a) * radius).toFixed(1)}`;
    };
    d += `${i ? 'L' : 'M'}${at(0, 45)}Q${at(0.12, 50)} ${at(0.3, 49.5)}Q${at(0.5, 50.5)} ${at(0.7, 49.5)}Q${at(0.88, 50)} ${at(1, 45)}`;
  }
  return `${d}Z`;
}
const CAP = capEdge();

// Nós somos as caricas azuis e eles as vermelhas: a cor da chapa e a da dobra
const TEAM = { true: ['#1836a3', '#0f2478'], false: ['#d0231c', '#9c1510'] };
const cap = (mine) => {
  const [face, edge] = TEAM[Boolean(mine)];
  return `<path d="${CAP}" fill="${edge}"/><circle cx="50" cy="50" r="41" fill="${WHITE}"/><circle cx="50" cy="50" r="37.500" fill="${face}"/>`;
};

// O Francisco da Concertina, quando se senta à mesa, traz o instrumento.
const concertina = (mine) => {
  const [face] = TEAM[Boolean(mine)];
  const folds = [0, 1, 2, 3].map((i) => `<path d="M${32 + i * 9} 22L${36.5 + i * 9} 15L${41 + i * 9} 22V78L${36.5 + i * 9} 85L${32 + i * 9} 78Z" fill="${i % 2 ? '#e8871e' : YELLOW}"/>`).join('');
  const buttons = (x) => [38, 50, 62].map((y) => `<circle cx="${x}" cy="${y}" r="3.500" fill="${WHITE}"/>`).join('');
  return `<g class="bellows">${folds}</g>
    <g class="left"><path d="M3 24L31 13V87L3 76Z" fill="${face}"/>${buttons(17)}</g>
    <g class="right"><path d="M97 24L69 13V87L97 76Z" fill="${face}"/>${buttons(83)}</g>`;
};
export const isChico = (name = '') => /^(o )?chico d[ao] (tina|concertina)$/i.test(name.trim());

// Caras para as reações: a peça do jogador ganha vida
const FACES = {
  clap: `<path d="M27 43Q33 34 39 43M61 43Q67 34 73 43"/><path d="M28 55H72Q66 76 50 76T28 55Z" fill="${WHITE}"/>`,
  laugh: `<path d="M27 34L39 40L27 46M73 34L61 40L73 46"/><path d="M29 54H71Q66 78 50 78T29 54Z" fill="${WHITE}"/><path d="M21 50Q14 61 21 64T23 50M79 50Q86 61 79 64T77 50" fill="#9fd4f5" stroke="none"/>`,
  cry: `<path d="M25 37L40 32M75 37L60 32"/><path d="M36 76Q50 63 64 76"/><path d="M27 46H40M60 46H73"/><path d="M33 49V67M67 49V67" stroke="#9fd4f5" stroke-width="8"/>`,
  pinch: `<path d="M24 38L42 41M59 32Q68 26 77 33"/><path d="M26 47H42Q41 56 34 56T26 47ZM59 44H76Q75 54 67.500 54T59 44Z" fill="${WHITE}" stroke="none"/><path d="M39 71H62"/>`,
  fire: `<path d="M27 34L39 40L27 46M61 43Q67 34 73 43"/><path d="M30 57H70"/><path d="M48 58H66V68Q66 77 57 77T48 68Z" fill="${WHITE}" stroke="none"/>`,
  snail: `<path d="M25 46Q32 53 39 46M57 46Q64 53 71 46"/><ellipse cx="48" cy="68" rx="6" ry="7" fill="${WHITE}"/><path d="M66 20H77L66 32H77" stroke-width="4.500"/>`,
};
// O que se diz com cada cara
export const SAYINGS = {
  clap: 'Boa, carago!', laugh: 'Ahahah!', cry: 'Tamos lixados', pinch: "Qu'é isso, pá?!", fire: 'Toma lá, morcão!', snail: 'Joga lá isso!',
};

const escape = (text) => text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
export const longestWord = (name) => Math.max(1, ...name.split(/\s+/).map((w) => w.length));
export const initial = (name) => ([...name][0] || '').toLocaleUpperCase('pt-PT');

export function token({ mine, name = '', letter = initial(name), face = '' }) {
  if (FACES[face]) return svg('0 0 100 100', `${cap(mine)}<g fill="none" stroke="${WHITE}" stroke-width="5.500" stroke-linecap="round" stroke-linejoin="round">${FACES[face]}</g>`, 'token');
  if (isChico(name) && letter === initial(name)) return svg('0 0 100 100', concertina(mine), 'token concertina');
  return svg('0 0 100 100', `${cap(mine)}<text x="50" y="65" text-anchor="middle" class="letter" fill="${WHITE}">${escape(letter)}</text>`, 'token');
}
