'use strict';

const { EventEmitter } = require('node:events');
const Hub = require('../lego/Hub');
const { CALIBRATION } = require('../lego/messages');
const Controls = require('./Controls');
const Readings = require('./Readings');
const { WAKE_QUERY, QUERIES } = require('./queries');
const { sleep } = require('../utils/helpers');
const logger = require('../utils/logger');

const RECONNECT_WAIT_MS = 1500;

// Reconnecting right after a disconnect can leave the hub half awake: it accepts every command,
// but the motors and motion sensors do nothing. The accelerometer gives it away: a healthy hub
// sends a first value within 0.1 s, even standing still. (The tilt sensor does not.)
// So disconnect and leave the hub alone for a while, a bit longer on the second try.
const AWAKE_TIMEOUT_MS = 1500;
const RECOVERY_WAITS_MS = [5000, 10000];

// The car: keeps a connection to its hub, sends it what the driver wants and collects what it
// reports. Emits 'status' when the connection status changes.
class Car extends EventEmitter {
  status = 'starting';
  hubName = null;
  #hub = null;
  #controls = new Controls();
  #readings = new Readings();
  #avoided = new Set(); // names of queries that broke the connection
  #recoveries = 0; // reconnects in a row because the hub was half awake
  #wake = () => {}; // makes the send loop look again

  // ---- used by the rest of the app

  start() {
    // The hub keeps executing the last command it received, so a silent browser must not
    // leave the car driving.
    setInterval(() => {
      if (!this.#controls.abandoned) return;
      logger.info('browser went quiet, stopping the car');
      this.release();
    }, 100);
    this.#stayConnected();
  }

  drive(command) {
    this.#controls.update(command);
    this.#wake();
  }

  release() {
    this.#controls.release();
    this.#wake();
  }

  setLevel() {
    this.#readings.motion.setLevel();
  }

  get readings() {
    return {
      ...this.#readings.toJSON(),
      signal: this.#hub?.signal ?? null,
      delay: this.#hub?.delay ?? null,
    };
  }

  async shutdown() {
    this.release();
    await sleep(300); // let the send loop flush the stop command
    if (this.#hub) await Promise.race([this.#hub.disconnect(), sleep(1000)]);
  }

  // ---- connection

  async #stayConnected() {
    for (;;) {
      let wait = RECONNECT_WAIT_MS;
      try {
        wait = (await this.#runSession()) ?? wait;
        logger.info('hub disconnected');
      } catch (error) {
        logger.info(`bluetooth: ${error.message}`);
        if (Hub.bluetoothState !== 'poweredOn') {
          logger.info(`adapter state is "${Hub.bluetoothState}". Turn Bluetooth on and allow your terminal app under`);
          logger.info('System Settings > Privacy & Security > Bluetooth, then restart the terminal.');
        }
      }
      await sleep(wait);
    }
  }

  // One connection from start to end. Resolves when the hub is gone, to how long to leave it
  // alone if that matters.
  async #runSession() {
    this.hubName = null;
    this.#setStatus('scanning');
    const hub = await Hub.find();
    this.hubName = hub.name;
    this.#setStatus('connecting');

    hub.on('message', (message) => this.#onMessage(message));
    hub.on('disconnect', () => this.#wake());
    this.#hub = hub;
    try {
      await hub.connect();
      for (const packet of CALIBRATION) await hub.write(packet);

      const awake = await this.#isAwake(hub);
      if (!hub.connected) return undefined;
      if (!awake && this.#recoveries < RECOVERY_WAITS_MS.length) return this.#recover();
      this.#setStatus(awake ? 'ready' : 'unresponsive');

      await this.#sendCommands(hub);
      return undefined;
    } finally {
      hub.removeAllListeners();
      this.#hub = null;
      this.#readings.clear();
      await hub.close();
    }
  }

  async #isAwake(hub) {
    await this.#ask(hub, WAKE_QUERY);
    const awake = () => this.#readings.motion.reporting || this.#avoided.has(WAKE_QUERY.name); // or no way to tell
    const deadline = Date.now() + AWAKE_TIMEOUT_MS;
    while (!awake() && hub.connected && Date.now() < deadline) await sleep(20);
    return awake();
  }

  #recover() {
    const wait = RECOVERY_WAITS_MS[this.#recoveries];
    this.#recoveries += 1;
    logger.info(`the hub is connected but only half awake, reconnecting in ${wait / 1000} s`);
    this.#setStatus('recovering');
    return wait;
  }

  // Turns the controls into Bluetooth writes. There is one write at a time and always with the
  // latest state, so a slow link skips old commands instead of queueing them. Driving goes
  // first; the queries only use the gaps between commands.
  async #sendCommands(hub) {
    const queries = [...QUERIES];
    let sent = null;
    while (hub.connected) {
      const packet = this.#controls.toPacket();
      if (!sent || !packet.equals(sent)) {
        await hub.write(packet);
        sent = packet;
      } else if (queries.length) {
        await this.#ask(hub, queries.shift());
        // The first readings came while the steering was still calibrating and shaking the car.
        if (!queries.length && this.#controls.speed === 0) this.setLevel();
      } else {
        await new Promise((resolve) => { this.#wake = resolve; });
      }
    }
  }

  // A query that breaks the connection is not repeated, or the car would reconnect forever.
  async #ask(hub, { name, packet }) {
    if (this.#avoided.has(name)) return;
    try {
      await hub.write(packet);
    } catch (error) {
      this.#avoided.add(name);
      logger.info(`asking the hub for "${name}" failed (${error.message}), leaving it out from now on`);
    }
  }

  #onMessage(message) {
    this.#readings.update(message);
    if (!this.#readings.motion.reporting) return;
    this.#recoveries = 0;
    if (this.status === 'unresponsive') this.#setStatus('ready');
  }

  #setStatus(status) {
    this.status = status;
    const name = this.hubName && status !== 'scanning' ? ` (${this.hubName})` : '';
    logger.info(`hub: ${status}${name}`);
    this.emit('status');
  }
}

module.exports = Car;
