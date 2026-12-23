---
version: alpha
name: Suecada, no Café do Silvareira
description: Sueca jogada numa toalha de papel, com caneta, cartas e caricas, tudo recortado em cinco tintas. Nada é interface, tudo é uma coisa que existe numa tasca.
colors:
  primary: "#1836A3"
  secondary: "#C01F1A"
  tertiary: "#FFC21A"
  neutral: "#ECECE6"
  on-primary: "#FFFFFF"
  tinta-preta: "#17171D"
  naipe-vermelho: "#D0231C"
  papel: "#FFFFFF"
  barro: "#8A3F1C"
  caramelo: "#DB8F2B"
  inox: "#AEB6BA"
typography:
  tabuleta:
    fontFamily: Rammetto One
    fontSize: 72px
    fontWeight: 400
    lineHeight: 0.95
  caneta-grande:
    fontFamily: Covered By Your Grace
    fontSize: 34px
    fontWeight: 400
    lineHeight: 1
  caneta:
    fontFamily: Covered By Your Grace
    fontSize: 23px
    fontWeight: 400
    lineHeight: 1.1
  talao:
    fontFamily: Sometype Mono
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.45
spacing:
  migalha: 4px
  tremoco: 8px
  carica: 16px
  pires: 32px
rounded:
  carta: 7px
  papel: 0px
motion:
  carta-na-mesa:
    duration: 320ms
    timingFunction: cubic-bezier(.2,.8,.3,1)
  risco:
    duration: 260ms
    timingFunction: ease-out
  talao:
    duration: 1400ms
    timingFunction: steps(14)
components:
  botao-principal:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.caneta-grande}"
  botao-secundario:
    textColor: "{colors.primary}"
    typography: "{typography.caneta}"
  toalha:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.tinta-preta}"
  nome-nosso:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.primary}"
  nome-deles:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.secondary}"
  guardanapo:
    backgroundColor: "{colors.papel}"
    textColor: "{colors.primary}"
  talao:
    backgroundColor: "{colors.papel}"
    textColor: "{colors.tinta-preta}"
    typography: "{typography.talao}"
---

# Suecada

## Overview

Quatro pessoas à volta de uma mesa no Café do Silvareira, uma tasca rasca do Norte algures entre 1995 e 2008, com uma toalha de papel, um baralho e uma esferográfica. É esse o ecrã. Quem abre o site deve reconhecer a tasca antes de ler uma palavra, e quem joga deve sentir que está a riscar a toalha.

Isto é um jogo feito por gente do Norte para gente do Norte e não um jogo sobre Portugal para mostrar a turistas. A tasca ainda tem o calendário da oficina na parede, a Nossa Senhora ao balcão e uma folha a dizer «Diárias 5€».

**A regra que decide tudo:** se não existe em cima de uma mesa de tasca, não existe no jogo. Um ícone de altifalante não existe numa mesa. A palavra «som» escrita e riscada existe.

O nome próprio da coisa é o efémero. No fim, a toalha de papel vai para o lixo com o que lá se escreveu, tal como o jogo não guarda nada.

As duas personagens da mesa são as duplas:

- **Nós somos as caricas azuis**, escritas a caneta azul.
- **Eles são as caricas vermelhas**, escritas a caneta vermelha. A palavra «parceiro» ou «adversário» acompanha sempre a cor.

A diferença vê-se pela cor, pelo lugar e pela palavra, e por isso não depende de distinguir cores.

## Colors

- **Caneta azul** (`primary`): a esferográfica. É a nossa dupla e tudo o que se pode carregar.
- **Caneta vermelha** (`secondary`): a outra dupla e os avisos.
- **Mostarda** (`tertiary`): só dentro das cartas e nos objetos. Nunca em botões nem em texto.
- **Toalha** (`neutral`): branco frio de papel barato. As cartas são de um branco puro, para se destacarem dela.
- **Vermelho de naipe** (`naipe-vermelho`): copas, ouros, o fundo das figuras vermelhas e a chapa das caricas deles.
- **Barro, caramelo e inox**: a parede de azulejo dos anos 70 e o balcão. Só na entrada.

## Typography

- **Rammetto One** é a letra da tabuleta e do baralho. Título, botão «Jogar», iniciais das peças e números das cartas, mais nada.
- **Covered By Your Grace** é a caneta. Tudo o que se escreve à mesa. Nunca abaixo de 20 px, porque é uma letra pequena; só um nome muito comprido encolhe, para caber inteiro. O link da mesa não vai à caneta, porque há letras que se confundem.
- **Sometype Mono** é a máquina da conta. Só no talão e nas regras, que são texto para ler.

## Layout

A toalha ocupa o ecrã inteiro, sem moldura nem caixas. Os lugares são os da mesa: nós em baixo, o parceiro em frente, os adversários dos lados, já na sala de espera. As dobras da toalha cruzam-se ao centro e a vaza cai em cima delas. O naipe de trunfo está apagado no meio da mesa, por baixo das cartas.

Deitado, no telemóvel, os apontamentos passam para os lados e a vaza fica com a altura toda.

## Elevation & Depth

Só os objetos têm sombra: cartas, caricas, guardanapo e talão. A caneta não tem sombra, porque está no papel. A luz vem sempre de cima, à esquerda.

## Shapes

Tudo o que é ilustração é um recorte: formas cheias, sem contorno, sem gradiente e sem grão. Usam-se cinco tintas, preto, branco, azul, vermelho e mostarda. O laranja é a sombra da mostarda, e o barro e o inox só aparecem na parede e no balcão. Onde duas formas escuras se tocam, separa-as um filete branco. Os traços do rosto são pretos, com 3,5 a 5 unidades numa carta de 200 por 280.

É tudo SVG escrito à mão: as cartas em `web/static/js/figures.js`, as peças em `web/static/js/art.js` e os objetos em `web/static/img/*.svg`. Não entram imagens geradas nem fotografias, porque um só desenho de outra mão estraga o conjunto.

Não há retângulos arredondados. O que é papel tem cantos vivos ou rasgados e o que é caneta treme. As voltas, os riscos e as caixas saem de `web/static/js/art.js`, com semente fixa para não tremerem entre estados.

## Motion & Micro-interaction

O movimento responde a alguma coisa ou não existe.

- **A vez:** uma volta de caneta à roda de quem joga, que se apaga à medida que o tempo passa.
- **O trunfo:** quem dá vira a carta no meio da mesa e puxa-a para si.
- **A vaza:** a caneta contorna a carta que ganhou, escreve os pontos e as cartas vão para o dono.
- **O resultado:** a conta sai da máquina, linha a linha.
- **O fim:** a toalha é arrancada da mesa.

Com movimento reduzido, tudo isto aparece já no lugar.

## Voice & Content Strategy

Português do Norte, tratamento por tu, frases que se dizem à mesa. Pedem-se finos e minis, nunca imperiais. Os botões dizem o que fazem: «Copiar link», «Sair». A piada fica no cenário e nunca na instrução.

As reações são as peças a fazer caretas, com o que se diria em voz alta: «Boa, carago!», «Joga lá isso!», «Toma lá, morcão!».

## Components

- **Carta:** cheia se vale pontos, só contorno se não vale nada. Cada ás tem uma vista do Porto a azul: a ponte, a igreja, os Clérigos e o rabelo. As figuras são gente do café: o patrão, com boina e cachecol azul e branco; a patroa, de rolos no cabelo e avental; e o azeiteiro, de boné para trás, palito e fato de treino.
- **Peça:** carica com a inicial. Quando reage, a inicial dá lugar a uma cara.
- **Papel dos riscos:** duas colunas à mão, Nós e Eles, com os pontos da mão e um risco por jogo.
- **Guardanapo:** o convite. É o que se passa a um amigo.
- **Talão:** o resultado da mão. Quem perde é que paga.
- **Concertina:** quem se sentar com o nome certo não recebe carica. É um segredo e não se anuncia em lado nenhum da interface.
- **Cartaz:** a entrada. «Há suecada», colado com fita-cola na parede, como quem anuncia caracóis.

## Do's and Don'ts

- Usar palavras à caneta em vez de ícones.
- Desenhar tudo o que se vê, para ficar igual em todos os telemóveis.
- Usar cores e objetos do Norte sem emblemas, logótipos ou marcas de ninguém.
- Manter 44 px de área de toque, mesmo quando o que se vê é só uma palavra.
- Nunca usar emojis, do sistema ou de biblioteca.
- Nunca usar galos de Barcelos, sardinhas, elétricos ou fadistas de postal.
- Nunca usar pano verde, dourado de casino, madeira a imitar mesa de póquer ou creme com serifas.
- Nunca pôr texto dentro de cápsulas ou cartões iguais uns aos outros.
- Nunca separar informação com pontos ao meio nem escrever etiquetas em maiúsculas.
