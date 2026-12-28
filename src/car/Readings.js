'use strict';

const { PROPERTY } = require('../lego/messages');
const sensors = require('./sensors');
const Motion = require('./Motion');
const logger = require('../utils/logger');

// What the car reports about itself; null means it has not told us.
class Readings {
  battery = null; // %
  voltage = null; // V
  temperature = null; // deg C
  motion = new Motion();
  #warnings = new Set();

  // Takes a parsed message from the hub.
  update(message) {
    if (message.type === 'property') this.#updateProperty(message);
    else if (message.type === 'alert') this.#updateWarning(message);
    else if (message.type === 'sensor') this.#updateSensor(message);
  }

  clear() {
    this.battery = null;
    this.voltage = null;
    this.temperature = null;
    this.motion.clear();
    this.#warnings.clear();
  }

  toJSON() {
    const { battery, voltage, temperature, motion } = this;
    const { tilt, g, peakG, crashes, crashWarning } = motion;
    const warnings = [...(crashWarning ? [crashWarning] : []), ...this.#warnings];
    return { battery, voltage, temperature, tilt, g, peakG, crashes, warnings };
  }

  #updateProperty({ id, payload }) {
    if (id === PROPERTY.battery && payload.length === 1) this.battery = payload[0];
    if (id === PROPERTY.temperature && payload.length === 4) this.temperature = payload.readInt32LE(0) / 1000;
  }

  #updateWarning({ name, active }) {
    if (active === this.#warnings.has(name)) return;
    logger.info(`hub warning ${active ? 'on' : 'cleared'}: ${name}`);
    if (active) this.#warnings.add(name);
    else this.#warnings.delete(name);
  }

  #updateSensor({ port, payload }) {
    const sensor = Object.values(sensors).find((candidate) => candidate.port === port);
    const values = sensor?.decode(payload);
    if (!values) return;
    if (sensor === sensors.voltage) [this.voltage] = values;
    if (sensor === sensors.tilt) this.motion.updateTilt(values);
    if (sensor === sensors.acceleration) this.motion.updateAcceleration(values);
  }
}

module.exports = Readings;
