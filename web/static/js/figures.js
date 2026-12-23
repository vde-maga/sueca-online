// As gravuras do baralho, recortadas em cinco tintas e sem contornos: a gente do
// café nas figuras e o Porto nos ases. Tudo cabe numa carta de 200 por 280, com
// o canto superior esquerdo livre para o índice.

export const INK = { black: '#17171d', red: '#d0231c', blue: '#1836a3', yellow: '#ffc21a', white: '#ffffff' };
const { black: K, red: R, blue: B, yellow: Y, white: W } = INK;
const line = (d, width = 4, colour = K) =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const flower = (x, y, s, a, b) => {
  const petals = [0, 72, 144, 216, 288].map((r) => `<ellipse cy="-5" rx="3.600" ry="4.600" transform="rotate(${r})"/>`).join('');
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="${a}">${petals}<circle r="2.800" fill="${b}"/></g>`;
};

export const FIGURES = {
  // O patrão
  Rei: `<g transform="translate(5 3)">
    <path d="M2 280Q4 226 66 214L112 232L158 214Q212 224 216 280Z" fill="${W}"/>
    <path d="M88 212L112 280L136 212Z" fill="${W}"/>
    ${line('M90 222L110 280M134 222L114 280')}
    ${line('M93 216Q112 262 131 216', 4, Y)}<path d="M109.500 240H114.500V247H121V252H114.500V266H109.500V252H103V247H109.500Z" fill="${Y}"/>
    <path d="M66 204Q80 200 90 208Q84 244 92 280H46Q48 232 66 204Z" fill="${B}"/><path d="M158 204Q144 200 134 208Q140 244 132 280H178Q176 232 158 204Z" fill="${B}"/>
    <path d="M59 218Q72 216 87 222L86 237Q68 230 53 233ZM48 252Q68 248 86 254L88 269Q66 264 46 269ZM165 218Q152 216 137 222L138 237Q156 230 171 233ZM176 252Q156 248 138 254L136 269Q158 264 178 269Z" fill="${W}"/>
    <circle cx="58" cy="157" r="13" fill="${W}"/><circle cx="166" cy="157" r="13" fill="${W}"/>${line('M56 151Q50 158 58 164M168 151Q174 158 166 164', 3.5)}
    <path d="M64 120H160Q172 176 156 202Q134 226 112 226T68 202Q52 176 64 120Z" fill="${W}"/>
    <path d="M62 122H76L73 150L63 152ZM162 122H148L151 150L161 152Z" fill="${K}"/>
    ${line('M80 208Q112 226 144 208', 4)}
    <path d="M78 141L102 146V152L78 149ZM122 140Q134 128 148 134V141Q134 137 123 147Z" fill="${K}"/>
    ${line('M80 158Q91 163 102 158M123 157Q134 162 145 156', 4.5)}
    <path d="M106 148Q92 172 104 177H122Q132 172 119 148" fill="${W}"/>${line('M106 150Q92 172 104 176M119 150Q132 172 121 176', 4)}
    <path d="M112 175Q98 170 86 180Q76 190 66 185Q70 202 90 200Q104 198 112 189Q120 198 134 200Q154 202 158 185Q148 190 138 180Q126 170 112 175Z" fill="${K}"/>
    ${line('M102 207Q112 203 122 207', 4)}
    <path d="M54 124Q40 84 86 72Q138 60 166 90Q178 106 172 126Q112 104 54 124Z" fill="${Y}"/>
    ${line('M112 68Q98 84 96 110M118 68Q142 82 148 112', 3.5)}<circle cx="115" cy="66" r="5" fill="${K}"/>
    <path d="M58 122Q112 100 170 122Q180 134 166 137Q112 116 62 137Q48 134 58 122Z" fill="${K}"/></g>`,

  // A patroa
  Rainha: `
    <path d="M2 280Q8 220 78 208L112 226L146 208Q212 220 218 280Z" fill="${B}"/>
    <path d="M94 192H130V212L112 234L94 212Z" fill="${W}"/>
    ${[[30, 250, 1.5, Y, R], [54, 232, 1.2, W, Y], [58, 266, 1.4, W, R], [168, 230, 1.3, W, R], [194, 252, 1.5, Y, R], [166, 264, 1.3, W, Y], [14, 272, 1.1, W, Y]].map((f) => flower(...f)).join('')}
    <path d="M70 209L84 205L92 250H132L140 205L154 209L148 280H76Z" fill="${W}"/>${line('M92 252H132', 3.5, B)}
    <path d="M60 176Q42 168 50 150Q34 138 48 122Q40 102 60 96Q62 76 84 78Q96 62 114 70Q134 60 144 76Q166 76 166 96Q184 104 176 124Q190 138 175 152Q182 170 164 176Q160 192 146 188H78Q64 192 60 176Z" fill="${K}" stroke="${W}" stroke-width="4.500" stroke-linejoin="round"/>
    <path d="M74 140Q74 104 112 104T150 140Q152 176 140 190Q126 206 112 206T84 190Q72 176 74 140Z" fill="${W}"/>
    <path d="M72 146Q70 108 90 104Q98 96 112 102Q128 94 138 106Q154 112 152 146Q144 128 130 122Q120 118 112 122Q102 116 92 124Q78 130 72 146Z" fill="${K}"/>
    ${[[70, 100, -38], [112, 84, 0], [154, 100, 38]].map(([x, y, r]) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-16" y="-9" width="32" height="18" rx="6" fill="${Y}"/>${line('M-7 -6V6M0 -6V6M7 -6V6', 3)}</g>`).join('')}
    <path d="M82 137L104 147V153L82 145ZM142 137L120 147V153L142 145Z" fill="${K}"/>
    <path d="M83 153H104Q102 163 93 163T83 153ZM120 153H141Q139 163 130 163T120 153Z" fill="${W}"/>${line('M82 153H104M120 153H142', 4)}<circle cx="99" cy="157" r="4" fill="${K}"/><circle cx="136" cy="157" r="4" fill="${K}"/>
    ${line('M111 158L105 174H115', 3.5)}${line('M96 190Q112 176 128 190', 5)}${line('M92 201Q112 214 132 201', 3.5)}${line('M86 178Q90 184 88 190M138 178Q134 184 136 190M109 141V148M115 141V148', 3)}
    <circle cx="66" cy="186" r="10" fill="none" stroke="${Y}" stroke-width="5"/><circle cx="158" cy="186" r="10" fill="none" stroke="${Y}" stroke-width="5"/>`,

  // O azeiteiro
  Valete: `
    <path d="M4 280Q8 226 74 212L112 236L150 212Q212 224 218 280Z" fill="${B}"/>
    <path d="M22 280Q28 246 56 226M36 280Q42 252 66 232M200 280Q194 246 168 226M186 280Q180 252 158 232" fill="none" stroke="${W}" stroke-width="5"/>
    <path d="M90 186H134V216L112 262L90 216Z" fill="${W}"/>
    <path d="M74 212L90 200L112 262L104 272ZM150 212L134 200L112 262L120 272Z" fill="${B}" stroke="${W}" stroke-width="3.500" stroke-linejoin="round"/>
    ${line('M112 264V280', 3.5, W)}${line('M94 214Q112 250 130 214', 4, Y)}
    <path d="M146 118Q186 122 194 150Q196 162 184 160Q168 150 148 150Z" fill="${B}" stroke="${W}" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="66" cy="154" r="11" fill="${W}"/><circle cx="158" cy="154" r="11" fill="${W}"/>${line('M65 149Q60 155 66 160M159 149Q164 155 158 160', 3.5)}
    <path d="M70 118H154Q160 168 146 188Q130 210 112 210T78 188Q64 168 70 118Z" fill="${W}"/>
    <path d="M70 130L78 130L80 166Q90 196 112 200Q134 196 144 166L146 130L154 130Q160 168 146 188Q130 210 112 210T78 188Q64 168 70 130Z" fill="${K}"/>
    <path d="M66 132Q60 74 112 72T158 132Q136 116 112 116T66 132Z" fill="${B}" stroke="${W}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M94 117Q112 98 130 117Q112 113 94 117Z" fill="${W}"/>
    <path d="M70 92Q88 82 108 90Q110 108 94 110Q74 110 70 92ZM154 92Q136 82 116 90Q114 108 130 110Q150 110 154 92Z" fill="${K}" stroke="${W}" stroke-width="4" stroke-linejoin="round"/>${line('M80 95L90 92M126 94L136 92', 4, W)}
    <path d="M82 138L104 141V147L82 144ZM120 139Q132 128 144 134L143 140Q132 136 121 146Z" fill="${K}"/>
    ${line('M84 152Q93 158 103 152M121 152Q131 158 140 151', 4.5)}${line('M112 146L105 168H116', 4)}
    ${line('M98 182Q112 188 128 178', 5)}${line('M124 181L152 194', 4, Y)}
    <circle cx="65" cy="170" r="5" fill="${Y}"/>`,
};

// Janelas em fila: x, y, quantas, passo, largura e altura
const windows = (x, y, n, step, w, h, colour = W) => Array.from({ length: n }, (_, i) => `<rect x="${x + i * step}" y="${y}" width="${w}" height="${h}" fill="${colour}"/>`).join('');
const arches = (x, y, n, step, w, h, colour = W) => Array.from({ length: n }, (_, i) => `<path d="M${x + i * step} ${y + h}V${y + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0V${y + h}Z" fill="${colour}"/>`).join('');
const house = (x, y, w, colour = B) => `<path d="M${x} 280V${y}L${x + w / 2} ${y - 9}L${x + w} ${y}V280Z" fill="${colour}"/>${windows(x + 5, y + 6, Math.floor((w - 4) / 9), 9, 4.5, 7)}${windows(x + 5, y + 19, Math.floor((w - 4) / 9), 9, 4.5, 7)}`;
const cross = (x, y) => `<path d="M${x - 1.5} ${y}V${y - 12}H${x + 1.5}V${y}ZM${x - 4.5} ${y - 9.5}H${x + 4.5}V${y - 6.5}H${x - 4.5}Z" fill="${B}"/>`;

// Cada ás tem a sua vista e o sítio e tamanho do naipe por cima dela
export const VIEWS = {
  // A ponte D. Luís
  Espadas: { suit: [122, 118, 138], art: `
    <path d="M0 200H200V208H0Z" fill="${B}"/>
    <path d="M4 192H24V272H4ZM176 192H196V272H176Z" fill="${B}"/>
    <path d="M24 262Q100 150 176 262" fill="none" stroke="${B}" stroke-width="7"/><path d="M24 266Q100 186 176 266" fill="none" stroke="${B}" stroke-width="5"/>
    <path d="M34 248L42 250L50 228L60 238L68 214L78 227L88 207L100 224L112 207L122 227L132 214L140 238L150 228L158 250L166 248" fill="none" stroke="${B}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M40 206V240M56 206V222M144 206V222M160 206V240M76 232V254M100 226V254M124 232V254" stroke="${B}" stroke-width="3"/>
    <path d="M0 252H200V259H0Z" fill="${B}"/><path d="M0 266H200V280H0Z" fill="${B}"/>
    ${windows(10, 212, 1, 1, 8, 12)}${windows(182, 212, 1, 1, 8, 12)}${windows(10, 232, 1, 1, 8, 12)}${windows(182, 232, 1, 1, 8, 12)}
    <path d="M28 273H66M84 273H98M118 273H168" stroke="${W}" stroke-width="2.500" stroke-linecap="round"/>` },
  // A igreja, com a parede de azulejo
  Copas: { suit: [126, 100, 116], art: `
    ${house(0, 236, 24)}
    <path d="M24 280V206H30Q32 190 50 184V166L62 154L74 166V184Q92 190 94 206H100V280Z" fill="${B}"/>${cross(62, 156)}
    ${arches(57, 166, 1, 1, 10, 15)}<circle cx="62" cy="202" r="7" fill="${W}"/><circle cx="62" cy="202" r="2.500" fill="${B}"/>
    <path d="M28 216H96" stroke="${W}" stroke-width="3"/>${arches(34, 226, 1, 1, 9, 16)}${arches(81, 226, 1, 1, 9, 16)}${arches(52, 244, 1, 1, 20, 36)}
    <path d="M100 280V222L108 210H186L194 222V280Z" fill="${B}"/><path d="M103 224H200" stroke="${W}" stroke-width="3"/>
    ${arches(110, 232, 5, 17, 8, 13)}${arches(110, 256, 5, 17, 10, 24)}<path d="M190 228H200V280H190Z" fill="${B}"/>` },
  // A torre dos Clérigos
  Paus: { suit: [79, 146, 104], art: `
    ${house(0, 250, 30)}${house(28, 238, 24)}${house(50, 254, 32)}${house(80, 242, 28)}${house(106, 252, 34)}
    <path d="M38 230V216M32 219H44M34 223H42M92 234V220M86 223H98" stroke="${B}" stroke-width="2.500"/>
    <path d="M136 280V214H184V280ZM140 212V162H180V212ZM145 160V118H175V160ZM150 116V96Q150 84 160 80Q170 84 170 96V116Z" fill="${B}"/>${cross(160, 82)}
    <path d="M132 208H188V215H132ZM137 156H183V163H137ZM142 112H178V118H142Z" fill="${B}"/>
    <path d="M136 217H184M141 165H179M146 120H174" stroke="${W}" stroke-width="2.500"/>
    ${arches(155, 96, 1, 1, 10, 13)}${arches(153, 126, 1, 1, 14, 24)}${arches(152, 172, 1, 1, 16, 14)}<circle cx="160" cy="198" r="7" fill="${W}"/>${line('M160 194V198H163', 2, B)}
    ${arches(152, 224, 1, 1, 16, 20)}${arches(150, 254, 1, 1, 20, 26)}` },
  // O barco rabelo
  Ouros: { suit: [124, 104, 118], art: `
    ${house(104, 218, 26)}${house(128, 206, 24)}${house(150, 214, 26)}${house(174, 200, 28)}
    <path d="M0 250H200V280H0Z" fill="${B}"/><path d="M0 251H200" stroke="${W}" stroke-width="4"/>
    <path d="M62 250V164" stroke="${B}" stroke-width="5"/><path d="M28 176Q62 164 98 176Q90 206 96 232Q62 222 30 232Q36 206 28 176Z" fill="${W}" stroke="${B}" stroke-width="4" stroke-linejoin="round"/><path d="M33 194Q62 184 92 194L92 208Q62 198 34 208Z" fill="${B}"/>
    ${[104, 124, 144].map((x) => `<ellipse cx="${x}" cy="242" rx="11" ry="12" fill="${Y}" stroke="${W}" stroke-width="3"/>${line(`M${x - 5} 233V251M${x + 5} 233V251`, 2.5)}`).join('')}
    <path d="M4 230Q14 250 40 250H150Q178 250 192 228Q190 268 152 270H48Q8 268 4 230Z" fill="${K}" stroke="${W}" stroke-width="4" stroke-linejoin="round"/><path d="M22 256Q30 259 44 259H152Q168 259 178 254" fill="none" stroke="${Y}" stroke-width="3.500" stroke-linecap="round"/>
    <path d="M12 275H50M72 275H110M136 275H186" stroke="${W}" stroke-width="2.500" stroke-linecap="round"/>` },
};
