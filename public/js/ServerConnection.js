const RETRY_MS = 1000;

// The WebSocket to our server. Reconnects by itself when the server goes away.
export class ServerConnection {
  #socket = null;
  #onMessage;
  #onClose;

  constructor({ onMessage, onClose }) {
    this.#onMessage = onMessage;
    this.#onClose = onClose;
  }

  open() {
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    this.#socket = new WebSocket(`${scheme}://${location.host}`);
    this.#socket.onmessage = (event) => this.#onMessage(JSON.parse(event.data));
    this.#socket.onclose = () => {
      this.#onClose();
      setTimeout(() => this.open(), RETRY_MS);
    };
  }

  send(message) {
    if (this.#socket?.readyState === WebSocket.OPEN) this.#socket.send(JSON.stringify(message));
  }
}
