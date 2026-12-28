'use strict';

const { WebSocketServer } = require('ws');

const BROADCAST_EVERY_MS = 100;

// Connects browser pages to the car over WebSocket. Every open page sends heartbeats, so only
// one of them may drive at a time; otherwise an idle tab's "speed 0" keeps interrupting the
// one in use. The others look on and can take over.
class RemoteControl {
  #car;
  #sockets;
  #driver = null;
  #lastReadings = '';

  constructor(httpServer, car) {
    this.#car = car;
    this.#sockets = new WebSocketServer({ server: httpServer });
  }

  start() {
    this.#sockets.on('connection', (socket, req) => this.#onConnection(socket, req));
    this.#car.on('status', () => this.#broadcast());
    setInterval(() => this.#broadcastNewReadings(), BROADCAST_EVERY_MS);
  }

  // ---- pages coming and going

  #onConnection(socket, req) {
    if (!this.#isOwnPage(req)) {
      socket.close(1008, 'cross-origin');
      return;
    }
    if (this.#driver) this.#send(socket);
    else this.#setDriver(socket);

    socket.on('message', (raw) => this.#onMessage(socket, raw));
    socket.on('close', () => this.#onClose(socket));
  }

  // Only accept sockets opened by our own page, not by some other site in the browser.
  #isOwnPage({ headers: { origin, host } }) {
    if (!origin) return true; // not a browser
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }

  #onClose(socket) {
    if (socket !== this.#driver) return;
    const waiting = [...this.#sockets.clients].find((other) => other !== socket && other.readyState === other.OPEN);
    this.#setDriver(waiting || null);
  }

  // The car always stops on a handover, so the new driver starts from standstill.
  #setDriver(socket) {
    this.#driver = socket;
    this.#car.release();
    this.#broadcast();
  }

  // ---- messages

  #onMessage(socket, raw) {
    let message;
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    if (!message) return;

    if (message.takeControl === true) {
      if (socket !== this.#driver) this.#setDriver(socket);
    } else if (message.setLevel === true) {
      this.#car.setLevel();
    } else if (socket === this.#driver) {
      this.#car.drive(message);
    }
  }

  #send(socket) {
    if (socket.readyState !== socket.OPEN) return;
    socket.send(JSON.stringify({
      status: this.#car.status,
      hub: this.#car.hubName,
      driving: socket === this.#driver,
      car: this.#car.readings,
    }));
  }

  #broadcast() {
    for (const socket of this.#sockets.clients) this.#send(socket);
  }

  #broadcastNewReadings() {
    const readings = JSON.stringify(this.#car.readings);
    if (readings === this.#lastReadings) return;
    this.#lastReadings = readings;
    this.#broadcast();
  }
}

module.exports = RemoteControl;
