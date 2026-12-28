'use strict';

const { subscribeToPort } = require('./messages');

// One of the hub's built-in sensors, read in mode 0 as 16-bit values.
class Sensor {
  // step: how far the raw value must move before the hub sends an update.
  // unit: raw / unit is in volts, degrees or G.
  constructor({ name, port, count, step, unit }) {
    this.name = name;
    this.port = port;
    this.count = count;
    this.step = step;
    this.unit = unit;
  }

  get subscription() {
    return subscribeToPort(this.port, this.step);
  }

  // Returns null if the message does not hold the number of values this sensor has.
  decode(payload) {
    if (payload.length !== this.count * 2) return null;
    return Array.from({ length: this.count }, (_, i) => payload.readInt16LE(i * 2) / this.unit);
  }
}

module.exports = Sensor;
