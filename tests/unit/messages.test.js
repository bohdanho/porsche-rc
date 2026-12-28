'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { CALIBRATION, drive, parse, subscribeToPort } = require('../../src/lego/messages');

const bytes = (text) => Buffer.from(text.replaceAll(' ', ''), 'hex');
const stopped = { speed: 0, steer: 0, lights: true, brake: false };

test('drive commands match the ones the real car obeyed', () => {
  assert.deepEqual(drive({ ...stopped, speed: 100 }), bytes('0d 00 81 36 11 51 00 03 00 64 00 00 00'));
  assert.deepEqual(drive(stopped), bytes('0d 00 81 36 11 51 00 03 00 00 00 00 00'));
  assert.deepEqual(CALIBRATION, [
    bytes('0d 00 81 36 11 51 00 03 00 00 00 10 00'),
    bytes('0d 00 81 36 11 51 00 03 00 00 00 08 00'),
  ]);
});

test('reverse and left are negative numbers', () => {
  const packet = drive({ ...stopped, speed: -50, steer: -97 });
  assert.equal(packet.readInt8(9), -50);
  assert.equal(packet.readInt8(10), -97);
});

test('braking cuts the motor, keeps the steering and turns the brake lights on', () => {
  const packet = drive({ speed: 80, steer: 30, lights: true, brake: true });
  assert.deepEqual([packet.readInt8(9), packet.readInt8(10), packet[11]], [0, 30, 0x01]);
});

test('lights off', () => {
  assert.equal(drive({ ...stopped, lights: false })[11], 0x04);
});

test('sensor subscription matches the one the real hub accepted', () => {
  assert.deepEqual(subscribeToPort(0x3c, 20), bytes('0a 00 41 3c 00 14 00 00 00 01'));
});

test('reads the messages from the real log', () => {
  assert.deepEqual(parse(bytes('06 00 01 06 06 2c')), { type: 'property', id: 0x06, payload: bytes('2c') });
  assert.deepEqual(parse(bytes('06 00 45 3c d2 0d')), { type: 'sensor', port: 0x3c, payload: bytes('d2 0d') });
  assert.deepEqual(parse(bytes('06 00 03 02 04 00')), { type: 'alert', name: 'motors drawing too much current', active: false });
  assert.deepEqual(parse(bytes('06 00 03 01 04 ff')), { type: 'alert', name: 'battery low', active: true });
});

test('explains a rejected command', () => {
  const { type, text } = parse(bytes('05 00 05 01 06'));
  assert.equal(type, 'error');
  assert.match(text, /rejected command 0x1: invalid use/);
});

test('ignores messages it has no use for, and cut-off ones', () => {
  for (const message of ['05 00 82 36 0a', '0f 00 04 32 01 56 00 01 00 00 00 02 00 00 00', '04 00 03 02', '05 00 03 01 04', '03 00 05', '']) {
    assert.equal(parse(bytes(message)), null, message);
  }
});
