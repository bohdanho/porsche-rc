'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const WebSocket = require('ws');
const { waitFor } = require('./wait');

const PLACES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

// An invisible Chrome with its own empty profile, so it never touches the real one.
class Chrome {
  #process;
  #profile = fs.mkdtempSync(path.join(os.tmpdir(), 'porsche-rc-chrome-'));
  #port;

  static find() {
    return PLACES.find((place) => place && fs.existsSync(place));
  }

  static async launch() {
    const chrome = new Chrome();
    await chrome.#start();
    return chrome;
  }

  async #start() {
    this.#process = spawn(Chrome.find(), [
      '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${this.#profile}`,
      '--no-first-run', '--no-default-browser-check', 'about:blank',
    ], { stdio: 'ignore' });
    const portFile = path.join(this.#profile, 'DevToolsActivePort');
    const text = await waitFor(() => fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8'), 'Chrome to start');
    [this.#port] = text.split('\n');
  }

  async open(url, { width, height, touch = false }) {
    const target = await fetch(`http://127.0.0.1:${this.#port}/json/new?about:blank`, { method: 'PUT' });
    const page = new ChromePage((await target.json()).webSocketDebuggerUrl);
    await page.load(url, { width, height, touch });
    return page;
  }

  async close() {
    const gone = new Promise((resolve) => this.#process.once('exit', resolve));
    this.#process.kill();
    await gone;
    fs.rmSync(this.#profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

class ChromePage {
  errors = [];
  #socket;
  #lastId = 0;
  #waiting = new Map();

  constructor(debuggerUrl) {
    this.#socket = new WebSocket(debuggerUrl);
    this.#socket.on('message', (data) => {
      const { id, result, method, params } = JSON.parse(data);
      if (id) this.#waiting.get(id)(result);
      if (method === 'Runtime.exceptionThrown') this.errors.push(params.exceptionDetails.exception?.description);
    });
  }

  async load(url, { width, height, touch }) {
    await new Promise((resolve) => this.#socket.once('open', resolve));
    await this.#send('Runtime.enable');
    await this.#send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: touch });
    if (touch) await this.#send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await this.#send('Page.navigate', { url });
    await this.waitForText('status', /ready/);
  }

  async evaluate(expression) {
    return (await this.#send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
  }

  text(id) {
    return this.evaluate(`document.getElementById('${id}')?.textContent`);
  }

  async waitForText(id, pattern) {
    let text;
    await waitFor(async () => {
      text = await this.text(id);
      return pattern.test(text);
    }, `#${id} to show ${pattern}`, () => `it shows "${text}"`);
  }

  isHidden(id) {
    return this.evaluate(`document.getElementById('${id}').hidden`);
  }

  keyDown(code) {
    return this.#send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: code });
  }

  keyUp(code) {
    return this.#send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: code });
  }

  async mouseDown(id) {
    await this.#send('Input.dispatchMouseEvent', { type: 'mousePressed', ...(await this.#point(id)), button: 'left', clickCount: 1 });
  }

  async mouseUp(id) {
    await this.#send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...(await this.#point(id)), button: 'left', clickCount: 1 });
  }

  // x and y are fractions of the element's size.
  async touchStart(id, x = 0.5, y = 0.5) {
    await this.#send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await this.#point(id, x, y)] });
  }

  async touchEnd() {
    await this.#send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  async #point(id, x = 0.5, y = 0.5) {
    return JSON.parse(await this.evaluate(`(() => {
      const box = document.getElementById('${id}').getBoundingClientRect();
      return JSON.stringify({ x: box.x + box.width * ${x}, y: box.y + box.height * ${y} });
    })()`));
  }

  #send(method, params = {}) {
    this.#lastId += 1;
    const id = this.#lastId;
    return new Promise((resolve) => {
      this.#waiting.set(id, resolve);
      this.#socket.send(JSON.stringify({ id, method, params }));
    });
  }
}

module.exports = Chrome;
