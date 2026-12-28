'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const Readings = require('../../src/car/Readings');
const { parse } = require('../../src/lego/messages');
const logger = require('../../src/utils/logger');

function setUp(t) {
  t.mock.method(logger, 'info', () => {});
  const readings = new Readings();
  const receive = (text) => {
    const message = parse(Buffer.from(text.replaceAll(' ', ''), 'hex'));
    if (message) readings.update(message);
  };
  return { readings, receive };
}

test('reads the values from the real log', (t) => {
  const { readings, receive } = setUp(t);
  receive('06 00 01 06 06 2c');
  receive('09 00 01 15 06 bd 5f 00 00');
  receive('06 00 45 3c d2 0d');
  receive('0a 00 45 38 e2 ff ff ff 09 fc');
  const { battery, temperature, voltage, g, tilt } = readings.toJSON();
  assert.deepEqual({ battery, temperature, voltage }, { battery: 44, temperature: 24.509, voltage: 3.538 });
  assert.deepEqual({ g, tilt }, { g: { forward: 0, right: 0 }, tilt: null });
});

test('temperatures below zero', (t) => {
  const { readings, receive } = setUp(t);
  receive('09 00 01 15 06 0c fe ff ff');
  assert.equal(readings.temperature, -0.5);
});

test('ignores cut-off messages and unknown sensors', (t) => {
  const { readings, receive } = setUp(t);
  const before = readings.toJSON();
  for (const message of ['05 00 01 06 06', '06 00 01 15 06 01', '05 00 45 3c 01', '04 00 45 38', '06 00 45 77 01 02']) receive(message);
  assert.deepEqual(readings.toJSON(), before);
});

test('warnings come and go, with a crash shown first', (t) => {
  const { readings, receive } = setUp(t);
  receive('06 00 03 01 04 ff');
  receive('06 00 03 02 04 ff');
  assert.deepEqual(readings.toJSON().warnings, ['battery low', 'motors drawing too much current']);
  receive('06 00 03 01 04 00');
  receive('0a 00 45 38 00 00 00 00 18 fc');
  receive('0a 00 45 38 30 f8 00 00 18 fc'); // 2 G backwards
  assert.deepEqual(readings.toJSON().warnings, ['crash! 2.0 G', 'motors drawing too much current']);
});

test('forgets everything when the connection ends', (t) => {
  const { readings, receive } = setUp(t);
  const empty = readings.toJSON();
  for (const message of ['06 00 01 06 06 2c', '06 00 03 01 04 ff', '06 00 45 3c d2 0d', '0a 00 45 38 e2 ff ff ff 09 fc']) receive(message);
  readings.clear();
  assert.deepEqual(readings.toJSON(), empty);
});
