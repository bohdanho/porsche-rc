'use strict';

const assert = require('node:assert/strict');
const { beforeEach, test } = require('node:test');
const Motion = require('../../src/car/Motion');
const sensors = require('../../src/car/sensors');
const logger = require('../../src/utils/logger');

const AT_REST = [-0.03, -0.001, -1.015]; // from the real car
let motion;

beforeEach((t) => {
  t.mock?.method(logger, 'info', () => {});
  motion = new Motion();
  motion.updateTilt([178, 2, -1]);
  motion.updateAcceleration(AT_REST);
});

const push = (forward, left = 0, down = 0) => motion.updateAcceleration([AT_REST[0] + forward, AT_REST[1] + left, AT_REST[2] - down]);

test('shows nothing until the car has reported', () => {
  const { tilt, g, peakG, crashes, reporting } = new Motion();
  assert.deepEqual({ tilt, g, peakG, crashes, reporting }, { tilt: null, g: null, peakG: null, crashes: null, reporting: false });
});

test('takes the first reading as level', () => {
  assert.deepEqual(motion.tilt, { noseUp: 0, leanRight: 0 });
  assert.deepEqual(motion.g, { forward: 0, right: 0 });
  assert.equal(motion.crashes, 0);
});

test('tilt directions, as checked on the real car', () => {
  motion.updateTilt([178, 22, -1]);
  assert.deepEqual(motion.tilt, { noseUp: 20, leanRight: 0 });
  motion.updateTilt([178, 2, 14]);
  assert.deepEqual(motion.tilt, { noseUp: 0, leanRight: 15 });
});

test('tilt works across the jump from 180 to -180 degrees', () => {
  const upsideDown = new Motion();
  upsideDown.updateTilt([0, 0, 175]);
  upsideDown.updateTilt([0, 0, -175]);
  assert.equal(upsideDown.tilt.leanRight, 10);
});

test('G-force directions', () => {
  push(0.4);
  assert.deepEqual(motion.g, { forward: 0.4, right: 0 });
  push(0, 0.3);
  assert.deepEqual(motion.g, { forward: 0, right: -0.3 });
});

test('remembers the peak', () => {
  push(0.8);
  push(0.1);
  assert.equal(motion.peakG, 0.8);
});

test('counts hits, but not driving, tipping the car over or bumps straight up', () => {
  push(0.6);
  push(0, 1, 1);
  push(0, 0, 3);
  assert.equal(motion.crashes, 0);
  push(-2);
  assert.equal(motion.crashes, 1);
});

test('"Set level" makes the current position level and starts counting again', () => {
  motion.updateTilt([178, 12, -1]);
  push(-2);
  push(0.2);
  motion.setLevel();
  assert.deepEqual(motion.tilt, { noseUp: 0, leanRight: 0 });
  assert.deepEqual(motion.g, { forward: 0, right: 0 });
  assert.deepEqual([motion.peakG, motion.crashes, motion.crashWarning], [0, 0, null]);
});

test('the real driving log gives sensible values and no crash', () => {
  const log = `e2ffffff09fc 5f00feff03fc ca00f9ff1dfc a600200090fb ae00aaff95fb d6005000e3fb e500ceffeffa
    0600a2ff28fb bcff30ff1ffd 21ffb9fec5fa e9ffadffa7f9 3eff110052fb c5fe39008bfb f2fe2900d2fb fcff030001fc`;
  const drive = new Motion();
  const forward = log.trim().split(/\s+/).map((value) => {
    drive.updateAcceleration(sensors.acceleration.decode(Buffer.from(value, 'hex')));
    return drive.g.forward;
  });
  assert.ok(Math.max(...forward) > 0.2, 'pulling away');
  assert.ok(Math.min(...forward) < -0.2, 'slowing down');
  assert.ok(Math.abs(forward.at(-1)) < 0.1, 'standing still again');
  assert.equal(drive.peakG, 0.38);
  assert.equal(drive.crashes, 0);
});
