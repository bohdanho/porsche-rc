'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const CrashDetector = require('../../src/car/CrashDetector');
const logger = require('../../src/utils/logger');

function setUp(t) {
  const clock = { now: 1000000 };
  t.mock.method(Date, 'now', () => clock.now);
  t.mock.method(logger, 'info', () => {});
  return { clock, detector: new CrashDetector() };
}

test('a hit just under 1.5 G is not a crash', (t) => {
  const { detector } = setUp(t);
  detector.update(1.49);
  assert.deepEqual([detector.count, detector.warning], [0, null]);
});

test('bounces right after a hit belong to the same crash, and the hardest one counts', (t) => {
  const { clock, detector } = setUp(t);
  for (const g of [1.8, 2.6, 1.6]) {
    detector.update(g);
    clock.now += 40;
  }
  assert.equal(detector.count, 1);
  assert.equal(detector.warning, 'crash! 2.6 G');
});

test('a later hit is a new crash', (t) => {
  const { clock, detector } = setUp(t);
  detector.update(2.6);
  clock.now += 1300;
  detector.update(2);
  assert.equal(detector.count, 2);
  assert.equal(detector.warning, 'crash! 2.0 G');
});

test('the warning goes away after 3 seconds, the count stays', (t) => {
  const { clock, detector } = setUp(t);
  detector.update(2);
  clock.now += 2900;
  assert.equal(detector.warning, 'crash! 2.0 G');
  clock.now += 200;
  assert.deepEqual([detector.count, detector.warning], [1, null]);
});
