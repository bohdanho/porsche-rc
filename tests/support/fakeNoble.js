'use strict';

// Loaded into the app with `node -r`, in place of the Bluetooth library: a pretend Technic
// Move Hub that answers the way the real one did in the logs. The test controls it over IPC
// (see TestApp.js) and is told about everything the app writes.

const { EventEmitter } = require('node:events');

const {
  asleepSessions = 0, // this many connections are half awake: commands accepted, nothing happens
  diesOnType = null, // the connection breaks when a message of this type arrives
} = JSON.parse(process.env.FAKE_HUB || '{}');

const ACKNOWLEDGE_MS = 10;
const ACCELEROMETER = 0x38;
const VOLTAGE = 0x3c;

// The app waits up to 10 s before reconnecting; tests should not.
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => realSetTimeout(fn, ms >= 5000 ? ms / 10 : ms, ...args);

const sleep = (ms) => new Promise((resolve) => realSetTimeout(resolve, ms));
let sessions = 0;

// ---- the characteristic all messages go through

const characteristic = new EventEmitter();
characteristic.properties = ['writeWithoutResponse', 'write', 'notify'];
characteristic.subscribeAsync = async () => {};

const notify = (...bytes) => characteristic.emit('data', Buffer.from([bytes.length + 2, 0, ...bytes]), true);
const sensor = (port, ...raw) => notify(0x45, port, ...raw.flatMap((n) => [n & 0xff, (n >> 8) & 0xff]));

characteristic.writeAsync = async (packet) => {
  const [, , type, id, operation] = packet;
  process.send({ write: packet.toString('hex') });
  if (type === diesOnType) {
    drop();
    throw new Error('Disconnected unknown');
  }
  await sleep(ACKNOWLEDGE_MS);

  const asleep = sessions <= asleepSessions;
  if (type === 0x01 && id === 0x06) notify(0x01, 0x06, 0x06, 42); // battery
  if (type === 0x01 && id === 0x15) notify(0x01, 0x15, 0x06, 0xbd, 0x5f, 0x00, 0x00); // temperature
  if (type === 0x03 && operation === 0x03) notify(0x03, id, 0x04, 0x00); // no warnings
  if (type === 0x41) notify(0x47, ...packet.subarray(3));
  if (type === 0x41 && id === VOLTAGE) sensor(VOLTAGE, 3538);
  if (type === 0x41 && id === ACCELEROMETER && !asleep) {
    realSetTimeout(() => sensor(ACCELEROMETER, 90, -160, -950), 20); // the steering shakes the car
    realSetTimeout(() => sensor(ACCELEROMETER, -30, -1, -1015), 80); // standing still
  }
};

// ---- the device and the library

const peripheral = new EventEmitter();
function drop() {
  peripheral.state = 'disconnected';
  peripheral.emit('disconnect');
}
Object.assign(peripheral, {
  id: 'fake-id',
  state: 'disconnected',
  advertisement: { localName: 'Technic Move\0 ' },
  connectAsync: async () => {
    peripheral.state = 'connected';
    sessions += 1;
  },
  disconnectAsync: async () => drop(),
  updateRssi: () => peripheral.emit('rssiUpdate', -64),
  discoverSomeServicesAndCharacteristicsAsync: async () => ({ characteristics: [characteristic] }),
});

const noble = new EventEmitter();
Object.assign(noble, {
  state: 'poweredOn',
  waitForPoweredOnAsync: async () => {},
  startScanningAsync: async () => { realSetTimeout(() => noble.emit('discover', peripheral), 5); },
  stopScanningAsync: async () => {},
});

const filename = require.resolve('@stoprocent/noble');
require.cache[filename] = { id: filename, filename, loaded: true, children: [], exports: noble };

process.on('message', (command) => {
  if (command.notify) notify(...command.notify);
  if (command.sensor) sensor(...command.sensor);
  if (command.drop) drop();
});
