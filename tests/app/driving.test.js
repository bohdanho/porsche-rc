'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const TestApp = require('../support/TestApp');
const { sleep, waitFor } = require('../support/wait');

async function startReady(t) {
  const app = await TestApp.start(t);
  await app.waitForLog('hub: ready');
  return app;
}

test('an idle second page does not disturb the one that drives', async (t) => {
  const app = await startReady(t);
  const first = await app.openPage();
  const second = await app.openPage();
  assert.deepEqual([first.state.driving, second.state.driving], [true, false]);

  for (let i = 0; i < 8; i += 1) {
    first.drive(50);
    second.drive(0);
    await sleep(50);
  }
  assert.deepEqual(app.drives, [[0, 0, 0], [50, 0, 0]]);
});

test('taking control stops the car and locks the other page out', async (t) => {
  const app = await startReady(t);
  const first = await app.openPage();
  const second = await app.openPage();
  first.drive(50);
  await app.waitForDrive(50, 0, 0);

  second.send({ takeControl: true });
  await app.waitForDrive(0, 0, 0);
  await waitFor(() => second.state.driving && !first.state.driving, 'the handover');

  first.drive(80);
  await sleep(100);
  await app.waitForDrive(0, 0, 0);
  second.drive(30, 10);
  await app.waitForDrive(30, 10, 0);
});

test('when the driving page closes, the car stops and the next page takes over', async (t) => {
  const app = await startReady(t);
  const first = await app.openPage();
  const second = await app.openPage();
  first.drive(50);
  await app.waitForDrive(50, 0, 0);

  first.close();
  await app.waitForDrive(0, 0, 0);
  await waitFor(() => second.state.driving, 'the second page to take over');
});

test('the car stops when the browser goes quiet', async (t) => {
  const app = await startReady(t);
  const page = await app.openPage();
  page.drive(50, 20);
  await app.waitForDrive(50, 20, 0);
  await app.waitForLog('browser went quiet, stopping the car');
  await app.waitForDrive(0, 0, 0);
});

test('nonsense from a page is ignored', async (t) => {
  const app = await startReady(t);
  const page = await app.openPage();
  for (const message of ['null', 'nope', '5', '"text"', '[]', '{"speed":"fast"}']) page.send(message);
  page.drive(40);
  await app.waitForDrive(40, 0, 0);
  assert.deepEqual(app.drives, [[0, 0, 0], [40, 0, 0]]);
});

test('other websites cannot drive the car', async (t) => {
  const app = await startReady(t);
  const foreign = await app.openPage({ origin: 'http://example.com' });
  assert.deepEqual([foreign.closeCode, foreign.state], [1008, null]);
  const own = await app.openPage({ origin: `http://127.0.0.1:${app.port}` });
  assert.equal(own.state.driving, true);
});

test('Ctrl+C stops the car before quitting, also when it arrives twice', async (t) => {
  const app = await startReady(t);
  const page = await app.openPage();
  page.drive(50);
  await app.waitForDrive(50, 0, 0);
  app.interrupt();
  app.interrupt();
  await waitFor(() => app.exitCode !== undefined, 'the app to quit');
  assert.equal(app.exitCode, 0);
  assert.deepEqual(app.drives.at(-1), [0, 0, 0]);
});
