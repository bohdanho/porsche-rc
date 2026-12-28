'use strict';

const { setTimeout: sleep } = require('node:timers/promises');

// Waits until check() is truthy and returns that. Fails with a readable message after 10 s.
async function waitFor(check, what, details = () => '') {
  const deadline = Date.now() + 10000;
  for (;;) {
    const result = await check();
    if (result) return result;
    if (Date.now() > deadline) throw new Error(`waited 10 s for ${what}\n${details()}`);
    await sleep(10);
  }
}

module.exports = { sleep, waitFor };
