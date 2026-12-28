'use strict';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const hex = (buffer) => buffer.toString('hex').replace(/../g, '$& ').trim();

// Rounds to a whole number between -max and max; anything that is not a number becomes 0.
function clamp(value, max) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.max(-max, Math.min(max, n)) : 0;
}

module.exports = { sleep, hex, clamp };
