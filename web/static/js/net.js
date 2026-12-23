// Ligação ao servidor. Religa-se sozinha: no telemóvel, ir ao WhatsApp partilhar
// o link costuma matar o WebSocket.

// Fechos em que o servidor não quer que voltemos sozinhos.
export const CLOSE = { REPLACED: 4001, IDLE: 4002, LEFT: 4003 };
const FINAL = new Set(Object.values(CLOSE));

const SILENCE_LIMIT = 35_000; // O servidor diz alguma coisa a cada 15 s
const MAX_BACKOFF = 5_000;

export class Connection {
  constructor({ onMessage, onStatus, onClosed }) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.onClosed = onClosed;
    this.ws = null;
    this.hello = null; // Devolve a mensagem de entrada a enviar em cada ligação
    this.attempts = 0;
    const wake = () => this.wake();
    addEventListener('online', wake);
    addEventListener('pageshow', wake);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  }

  open(hello) {
    this.close();
    this.hello = hello;
    this.attempts = 0;
    this.connect();
  }

  close() {
    this.hello = null;
    clearTimeout(this.retry);
    clearTimeout(this.watchdog);
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }

  send(action, payload = {}) {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({ action, payload }));
    return true;
  }

  connect() {
    clearTimeout(this.retry);
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    this.ws = ws;
    this.heard();
    ws.onopen = () => {
      if (ws !== this.ws) return;
      const { action, payload } = this.hello();
      this.send(action, payload);
    };
    ws.onmessage = (event) => {
      if (ws !== this.ws) return;
      this.heard();
      const message = JSON.parse(event.data);
      if (message.type === 'WELCOME') {
        this.attempts = 0;
        this.onStatus(true);
      }
      if (message.type !== 'PING') this.onMessage(message.type, message.payload);
    };
    ws.onclose = (event) => { if (ws === this.ws) this.lost(event.code); };
  }

  heard() {
    clearTimeout(this.watchdog);
    this.watchdog = setTimeout(() => this.drop(), SILENCE_LIMIT);
  }

  // Abandona uma ligação que parece morta sem esperar que o browser dê por isso.
  drop() {
    const ws = this.ws;
    if (!ws) return;
    ws.onclose = null;
    ws.close();
    this.lost(0);
  }

  lost(code) {
    this.ws = null;
    clearTimeout(this.watchdog);
    if (FINAL.has(code)) {
      this.hello = null;
      this.onClosed(code);
      return;
    }
    if (!this.hello) return;
    this.onStatus(false);
    const delay = Math.min(MAX_BACKOFF, 400 * 2 ** this.attempts++) * (0.7 + Math.random() * 0.6);
    this.retry = setTimeout(() => this.connect(), delay);
  }

  wake() {
    if (!this.hello || this.ws) return;
    this.attempts = 0;
    this.connect();
  }
}
