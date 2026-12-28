'use strict';

const CrashDetector = require('./CrashDetector');

// How the hub sits in the car: which of a sensor's three values, and its sign, means what.
const AXES = {
  noseUp: [1, 1], leanRight: [2, 1], // tilt sensor
  forward: [0, 1], right: [1, -1], // accelerometer
};

const along = ([index, sign], values) => sign * values[index];
const round = (value) => Number(value.toFixed(2));

// Tilt, G-force and crashes, shown relative to the car standing level: the first reading after
// connecting, or the moment someone pressed "Set level". That also removes gravity.
class Motion {
  tilt = null; // { noseUp, leanRight } in degrees
  g = null; // { forward, right } in G
  peakG = null;
  #crashes = new CrashDetector();
  #latest = { tilt: null, acceleration: null };
  #level = { tilt: null, acceleration: null };

  // Whether the accelerometer has sent anything since connecting.
  get reporting() {
    return this.#latest.acceleration !== null;
  }

  get crashes() {
    return this.reporting ? this.#crashes.count : null;
  }

  get crashWarning() {
    return this.#crashes.warning;
  }

  updateTilt(degrees) {
    this.#latest.tilt = degrees;
    this.#level.tilt ??= degrees;
    const change = degrees.map((value, i) => ((value - this.#level.tilt[i] + 540) % 360) - 180);
    this.tilt = {
      noseUp: Math.round(along(AXES.noseUp, change)),
      leanRight: Math.round(along(AXES.leanRight, change)),
    };
  }

  updateAcceleration(g) {
    this.#latest.acceleration = g;
    this.#level.acceleration ??= g;
    const change = g.map((value, i) => value - this.#level.acceleration[i]);
    const forward = along(AXES.forward, change);
    const right = along(AXES.right, change);
    const size = round(Math.hypot(forward, right));
    this.g = { forward: round(forward), right: round(right) };
    this.peakG = Math.max(this.peakG, size);
    this.#crashes.update(size);
  }

  // Makes the car's position right now count as level, and restarts the peak and crash count.
  setLevel() {
    const { tilt, acceleration } = this.#latest;
    this.clear();
    if (tilt) this.updateTilt(tilt);
    if (acceleration) this.updateAcceleration(acceleration);
  }

  clear() {
    this.tilt = null;
    this.g = null;
    this.peakG = null;
    this.#crashes.reset();
    this.#latest = { tilt: null, acceleration: null };
    this.#level = { tilt: null, acceleration: null };
  }
}

module.exports = Motion;
