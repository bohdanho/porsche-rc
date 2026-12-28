'use strict';

const { EventEmitter } = require('node:events');
const noble = require('@stoprocent/noble');
const { SERVICE_UUID, CHARACTERISTIC_UUID, parse } = require('./messages');
const { hex } = require('../utils/helpers');
const logger = require('../utils/logger');

const POWER_ON_TIMEOUT_MS = 15000;
const SIGNAL_EVERY_MS = 2000;

// The Bluetooth connection to one LEGO hub.
// Emits 'message' with each parsed message, and 'disconnect'.
class Hub extends EventEmitter {
  signal = null; // dBm
  #peripheral;
  #characteristic = null;
  #withoutResponse = false;
  #signalTimer = null;
  #averageDelay = null;
  #writeStarted = 0; // when the write now waiting for the hub's acknowledgement began

  // Waits until a hub is switched on nearby.
  static async find() {
    await noble.waitForPoweredOnAsync(POWER_ON_TIMEOUT_MS);
    const discovered = new Promise((resolve) => noble.once('discover', resolve));
    await noble.startScanningAsync([SERVICE_UUID], false);
    const peripheral = await discovered;
    await noble.stopScanningAsync();
    return new Hub(peripheral);
  }

  static get bluetoothState() {
    return noble.state;
  }

  constructor(peripheral) {
    super();
    this.#peripheral = peripheral;
    const { localName, manufacturerData } = peripheral.advertisement;
    // The hub pads its advertised name to a fixed width, possibly with NUL bytes that trim() keeps.
    this.name = (localName || '').replace(/\0/g, ' ').trim() || peripheral.id;
    logger.debug('advertised manufacturer data:', hex(manufacturerData || Buffer.alloc(0)));
  }

  get connected() {
    return this.#peripheral.state === 'connected';
  }

  // How long the hub takes to acknowledge a write, in ms. Counts a write that is still
  // waiting, so a stalled link shows up right away.
  get delay() {
    if (this.#averageDelay === null) return null;
    const waiting = this.#writeStarted ? Date.now() - this.#writeStarted : 0;
    return Math.round(Math.max(this.#averageDelay, waiting));
  }

  async connect() {
    await this.#peripheral.connectAsync();
    this.#peripheral.once('disconnect', this.#onDisconnect);
    this.#peripheral.on('rssiUpdate', this.#onSignal);
    this.#signalTimer = setInterval(() => this.#peripheral.updateRssi(), SIGNAL_EVERY_MS);

    const { characteristics } = await this.#peripheral.discoverSomeServicesAndCharacteristicsAsync(
      [SERVICE_UUID],
      [CHARACTERISTIC_UUID],
    );
    if (!characteristics[0]) throw new Error('LWP3 characteristic not found on this device');
    [this.#characteristic] = characteristics;
    const { properties } = this.#characteristic;
    this.#withoutResponse = !properties.includes('write'); // prefer acknowledged writes
    logger.debug('characteristic properties:', properties.join(', '));

    // The hub only talks over an encrypted link. macOS pairs by itself on the first
    // protected request, so this step may pause while it does (or shows a dialog).
    this.#characteristic.on('data', this.#onData);
    await this.#characteristic.subscribeAsync();
  }

  // noble tracks one pending write per characteristic, so wait for each write before the next.
  async write(packet) {
    logger.debug('->', hex(packet));
    this.#writeStarted = Date.now();
    try {
      await this.#characteristic.writeAsync(packet, this.#withoutResponse);
      if (!this.#withoutResponse) this.#onAcknowledged(Date.now() - this.#writeStarted);
    } finally {
      this.#writeStarted = 0;
    }
  }

  async disconnect() {
    if (this.connected) await this.#peripheral.disconnectAsync().catch(() => {});
  }

  // Disconnects and stops listening. noble reuses its peripheral object for the next
  // connection, so listeners left behind would pile up.
  async close() {
    clearInterval(this.#signalTimer);
    this.#peripheral.removeListener('rssiUpdate', this.#onSignal);
    this.#characteristic?.removeListener('data', this.#onData);
    await this.disconnect();
    this.#peripheral.removeListener('disconnect', this.#onDisconnect);
  }

  #onDisconnect = () => this.emit('disconnect');

  #onSignal = (rssi) => {
    if (rssi < 0) this.signal = rssi; // macOS reports 127 when it has no reading
  };

  #onData = (data) => {
    logger.debug('<-', hex(data));
    const message = parse(data);
    if (message?.type === 'error') logger.info(message.text);
    else if (message) this.emit('message', message);
  };

  #onAcknowledged(ms) {
    this.#averageDelay = this.#averageDelay === null ? ms : this.#averageDelay * 0.8 + ms * 0.2;
  }
}

module.exports = Hub;
