'use strict';

const logger = require('../utils/logger');

// A sideways or lengthwise jolt this hard counts as a crash. Keep it above 1 G: tipping the
// car over by hand already reads up to 1 G, because the sensor feels gravity.
const CRASH_G = 1.5;
const SAME_CRASH_MS = 1000; // jolts closer together than this are one crash
const SHOWN_MS = 3000;

class CrashDetector {
  count = 0;
  #lastAt = 0;
  #lastG = 0;

  reset() {
    this.count = 0;
    this.#lastAt = 0;
    this.#lastG = 0;
  }

  update(g) {
    if (g < CRASH_G) return;
    const now = Date.now();
    if (now - this.#lastAt > SAME_CRASH_MS) {
      this.count += 1;
      this.#lastG = g;
      logger.info(`crash: ${g} G`);
    } else {
      this.#lastG = Math.max(g, this.#lastG);
    }
    this.#lastAt = now;
  }

  // The text to show for a few seconds after a crash, otherwise null.
  get warning() {
    return Date.now() - this.#lastAt < SHOWN_MS ? `crash! ${this.#lastG.toFixed(1)} G` : null;
  }
}

module.exports = CrashDetector;
