'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const Controls = require('../../src/car/Controls');

test('keeps speed and steering within what the car can take', () => {
  const controls = new Controls();
  controls.update({ speed: 5000, steer: 100 });
  assert.deepEqual([controls.speed, controls.steer], [100, 97]);
  controls.update({ speed: -5000, steer: -100 });
  assert.deepEqual([controls.speed, controls.steer], [-100, -97]);
});

test('treats nonsense as standing still', () => {
  const controls = new Controls();
  for (const value of ['fast', null, undefined, NaN, Infinity, {}, [1, 2]]) {
    controls.update({ speed: value, steer: value });
    assert.deepEqual([controls.speed, controls.steer], [0, 0], String(value));
  }
});

test('lights stay on and the brake off unless asked otherwise', () => {
  const controls = new Controls();
  controls.update({ speed: 10, steer: 0 });
  assert.deepEqual([controls.lights, controls.brake], [true, false]);
  controls.update({ speed: 10, steer: 0, lights: false, brake: true });
  assert.deepEqual([controls.lights, controls.brake], [false, true]);
});

test('notices when the driver goes quiet while the car is moving', (t) => {
  let now = 1000000;
  t.mock.method(Date, 'now', () => now);
  const controls = new Controls();

  controls.update({ speed: 50, steer: 0 });
  now += 600;
  assert.equal(controls.abandoned, false);
  now += 200;
  assert.equal(controls.abandoned, true);

  controls.release();
  assert.equal(controls.abandoned, false, 'a standing car needs no driver');
});
