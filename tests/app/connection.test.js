'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const TestApp = require('../support/TestApp');
const { waitFor } = require('../support/wait');

const count = (text, part) => text.split(part).length - 1;

test('connects, calibrates the steering and shows what the car reports', async (t) => {
  const app = await TestApp.start(t);
  const page = await app.openPage();
  await waitFor(() => page.state.car.voltage !== null, 'the voltage', () => app.log);
  // The first accelerometer value comes while the steering shakes the car; level is set after.
  await waitFor(() => page.state.car.g.forward === 0 && page.state.car.peakG === 0, 'a level car');

  assert.deepEqual([page.state.status, page.state.hub], ['ready', 'Technic Move']);
  const { battery, voltage, temperature, crashes, warnings } = page.state.car;
  assert.deepEqual({ battery, voltage, temperature, crashes, warnings }, { battery: 42, voltage: 3.538, temperature: 24.509, crashes: 0, warnings: [] });
  assert.ok(page.state.car.delay >= 5 && page.state.car.delay < 500, `delay ${page.state.car.delay}`);
  assert.deepEqual(app.writes.slice(0, 2), ['0d008136115100030000001000', '0d008136115100030000000800']);
});

test('never asks for the voltage property that makes the real hub disconnect', async (t) => {
  const app = await TestApp.start(t);
  const page = await app.openPage();
  await waitFor(() => page.state.car.voltage !== null, 'all questions to be asked');
  assert.deepEqual(app.writes.filter((write) => /^050001(18|19)/.test(write)), []);
});

test('reconnects by itself after the hub disconnects', async (t) => {
  const app = await TestApp.start(t);
  const page = await app.openPage();
  await app.waitForLog('hub: ready');
  await app.hub({ drop: true });
  await waitFor(() => count(app.log, 'hub: ready') === 2, 'a second connection', () => app.log);
  page.drive(50);
  await app.waitForDrive(50, 0, 0);
});

test('a question that breaks the connection is asked only once', async (t) => {
  const app = await TestApp.start(t, { diesOnType: 0x03 });
  const page = await app.openPage();
  await app.waitForLog('asking the hub for "warnings" failed');
  await waitFor(() => page.state.car.voltage !== null, 'the other readings', () => app.log);
  assert.equal(count(app.log, 'hub disconnected'), 1);
  assert.equal(app.writes.filter((write) => write.startsWith('050003')).length, 1);
});

test('revives a half-awake hub by leaving it alone for a while', async (t) => {
  const app = await TestApp.start(t, { asleepSessions: 1 });
  const page = await app.openPage();
  await waitFor(() => page.state.status === 'recovering', 'the page to say so', () => app.log);
  await app.waitForLog('hub: ready');
  assert.equal(count(app.log, 'half awake'), 1);
  assert.match(app.log, /reconnecting in 5 s/);
});

test('gives up on a hub that stays half awake, but notices when it wakes up', async (t) => {
  const app = await TestApp.start(t, { asleepSessions: 99 });
  const page = await app.openPage();
  await waitFor(() => page.state.status === 'unresponsive', 'the page to say so', () => app.log);
  assert.match(app.log, /reconnecting in 5 s[^]*reconnecting in 10 s/);
  assert.equal(count(app.log, 'half awake'), 2);

  await app.hub({ sensor: [0x38, -30, -1, -1015] });
  await waitFor(() => page.state.status === 'ready', 'the page to be ready');
});
