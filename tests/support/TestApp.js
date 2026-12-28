'use strict';

const { fork } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const WebSocket = require('ws');
const { sleep, waitFor } = require('./wait');

const ENTRY = path.join(__dirname, '..', '..', 'src', 'index.js');
const FAKE_NOBLE = path.join(__dirname, 'fakeNoble.js');

function freePort() {
  return new Promise((resolve) => {
    const server = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

// The real app in its own process, connected to a pretend hub.
class TestApp {
  log = '';
  writes = []; // everything sent to the hub, as hex
  exitCode = undefined;
  #child;
  #pages = [];

  // Starts the app and stops it again when the test ends. `hub` sets how the pretend hub
  // behaves, see fakeNoble.js.
  static async start(t, hub = {}) {
    const app = new TestApp(await freePort(), hub);
    t.after(() => app.stop());
    await app.waitForLog('open http://');
    return app;
  }

  constructor(port, hub) {
    this.port = port;
    this.#child = fork(ENTRY, {
      execArgv: ['-r', FAKE_NOBLE],
      env: { ...process.env, HOST: '127.0.0.1', PORT: port, DEBUG: '', FAKE_HUB: JSON.stringify(hub) },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    this.#child.stdout.on('data', (data) => { this.log += data; });
    this.#child.stderr.on('data', (data) => { this.log += data; });
    this.#child.on('message', ({ write }) => this.writes.push(write));
    this.#child.on('exit', (code) => { this.exitCode = code; });
  }

  get url() {
    return `http://127.0.0.1:${this.port}/`;
  }

  // Drive commands sent to the car as [speed, steering, light flags], calibration left out.
  get drives() {
    return this.writes
      .map((write) => Buffer.from(write, 'hex'))
      .filter((packet) => packet[2] === 0x81 && ![0x10, 0x08].includes(packet[11]))
      .map((packet) => [packet.readInt8(9), packet.readInt8(10), packet[11]]);
  }

  waitForLog(text) {
    return waitFor(() => this.log.includes(text), `"${text}" in the log`, () => this.log);
  }

  waitForDrive(...drive) {
    return waitFor(() => String(this.drives.at(-1)) === String(drive), `drive command ${drive}`, () => `got ${JSON.stringify(this.drives)}`);
  }

  // Makes the pretend hub do something: { notify: bytes }, { sensor: [port, ...raw] } or { drop: true }.
  async hub(command) {
    this.#child.send(command);
    await sleep(20);
  }

  // Opens a WebSocket the way the web page does. `state` is the last message from the server.
  async openPage(options = {}) {
    const socket = new WebSocket(`ws://127.0.0.1:${this.port}`, options);
    const page = {
      state: null,
      closeCode: null,
      send: (message) => socket.send(typeof message === 'string' ? message : JSON.stringify(message)),
      drive: (speed, steer = 0) => page.send({ speed, steer, lights: true, brake: false }),
      close: () => socket.close(),
    };
    socket.on('message', (data) => { page.state = JSON.parse(data); });
    socket.on('close', (code) => { page.closeCode = code; });
    this.#pages.push(socket);
    await waitFor(() => page.state || page.closeCode, 'an answer from the server', () => this.log);
    return page;
  }

  interrupt() {
    this.#child.kill('SIGINT');
  }

  async stop() {
    for (const socket of this.#pages) socket.terminate();
    if (this.exitCode !== undefined) return;
    this.#child.kill('SIGKILL');
    await waitFor(() => this.exitCode !== undefined, 'the app to stop');
  }
}

module.exports = TestApp;
