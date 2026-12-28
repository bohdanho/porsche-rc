'use strict';

// LEGO Wireless Protocol 3: builds the messages we send and reads the ones the hub sends back.

const { hex } = require('../utils/helpers');

// The GATT service and its single read/write/notify characteristic.
const SERVICE_UUID = '000016231212efde1623785feabcd123';
const CHARACTERISTIC_UUID = '000016241212efde1623785feabcd123';

const PROPERTY = { battery: 0x06, temperature: 0x15 };

const ALERTS = {
  0x01: 'battery low', 0x02: 'motors drawing too much current', 0x03: 'weak signal',
  0x04: 'over power limit', 0x06: 'battery fault', 0x07: 'too hot',
};

const ERRORS = {
  0x01: 'ACK', 0x02: 'MACK', 0x03: 'buffer overflow', 0x04: 'timeout',
  0x05: 'command not recognized', 0x06: 'invalid use', 0x07: 'overcurrent', 0x08: 'internal error',
};

const LIGHTS_OFF = 0x04;
const BRAKE_LIGHTS = 0x01;

// ---- messages we send

// Port 0x36 is the hub's combined drive port: speed, steering and lights in one write.
function drivePacket(speed, steer, flags) {
  const packet = Buffer.from([0x0d, 0x00, 0x81, 0x36, 0x11, 0x51, 0x00, 0x03, 0x00, 0, 0, flags, 0x00]);
  packet.writeInt8(speed, 9);
  packet.writeInt8(steer, 10);
  return packet;
}

function drive({ speed, steer, lights, brake }) {
  const flags = (lights ? 0 : LIGHTS_OFF) | (brake ? BRAKE_LIGHTS : 0);
  return drivePacket(brake ? 0 : speed, steer, flags);
}

// Steering calibration is the same message with two special flag values, sent in order.
const CALIBRATION = [drivePacket(0, 0, 0x10), drivePacket(0, 0, 0x08)];

const subscribeToProperty = (id) => Buffer.from([0x05, 0x00, 0x01, id, 0x02]);
const subscribeToAlert = (id) => Buffer.from([0x05, 0x00, 0x03, id, 0x01]);
const requestAlert = (id) => Buffer.from([0x05, 0x00, 0x03, id, 0x03]);
const subscribeToPort = (port, step) => Buffer.from([0x0a, 0x00, 0x41, port, 0x00, step, 0x00, 0x00, 0x00, 0x01]);

// ---- messages the hub sends

// Returns null for messages we have no use for.
function parse(data) {
  if (data.length < 4) return null;
  const [, , type, id, operation] = data;
  const payload = data.subarray(5);
  if (type === 0x05) {
    const reason = ERRORS[operation] || 'unknown';
    return { type: 'error', text: `hub rejected command 0x${id.toString(16)}: ${reason}  [${hex(data)}]` };
  }
  if (type === 0x01 && operation === 0x06) return { type: 'property', id, payload };
  if (type === 0x03 && operation === 0x04 && ALERTS[id] && payload.length) {
    return { type: 'alert', name: ALERTS[id], active: payload[0] !== 0 };
  }
  if (type === 0x45) return { type: 'sensor', port: id, payload: data.subarray(4) };
  return null;
}

module.exports = {
  SERVICE_UUID,
  CHARACTERISTIC_UUID,
  PROPERTY,
  ALERTS,
  CALIBRATION,
  drive,
  subscribeToProperty,
  subscribeToAlert,
  requestAlert,
  subscribeToPort,
  parse,
};
