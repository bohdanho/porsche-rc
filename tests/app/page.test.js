'use strict';

const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const Chrome = require('../support/Chrome');
const TestApp = require('../support/TestApp');
const { waitFor } = require('../support/wait');

const LAPTOP = { width: 1200, height: 900 };
const PHONE = { width: 390, height: 760, touch: true };
const skip = Chrome.find() ? false : 'Chrome is not installed (set CHROME_PATH if it is somewhere unusual)';

let chrome;
before(async () => { if (!skip) chrome = await Chrome.launch(); });
after(() => chrome?.close());

async function open(t, size = LAPTOP) {
  const app = await TestApp.start(t);
  const page = await chrome.open(app.url, size);
  await page.waitForText('voltage', /3\.54 V/); // all start-up questions answered
  t.after(() => assert.deepEqual(page.errors, []));
  return { app, page };
}

test('keyboard driving', { skip }, async (t) => {
  const { app, page } = await open(t);
  await page.keyDown('KeyW');
  await app.waitForDrive(50, 0, 0);
  await page.keyDown('KeyD');
  await app.waitForDrive(50, 97, 0);
  await page.keyDown('Space');
  await app.waitForDrive(0, 97, 1);
  assert.equal(await page.text('speed'), 'BRAKE');
  await page.keyUp('Space');
  await page.keyUp('KeyD');
  await app.waitForDrive(50, 0, 0);
  await page.keyUp('KeyW');
  await app.waitForDrive(0, 0, 0);

  await page.keyDown('ArrowDown');
  await page.keyDown('ArrowLeft');
  await app.waitForDrive(-50, -97, 0);
  await page.keyUp('ArrowDown');
  await page.keyUp('ArrowLeft');
  await app.waitForDrive(0, 0, 0);
});

test('the car stops when the window loses focus', { skip }, async (t) => {
  const { app, page } = await open(t);
  await page.keyDown('KeyW');
  await app.waitForDrive(50, 0, 0);
  await page.evaluate("dispatchEvent(new Event('blur'))");
  await app.waitForDrive(0, 0, 0);
});

test('lights, brake button and speed limit', { skip }, async (t) => {
  const { app, page } = await open(t);
  await page.keyDown('KeyL');
  await page.keyUp('KeyL');
  await app.waitForDrive(0, 0, 4);
  await page.mouseDown('lights');
  await page.mouseUp('lights');
  await app.waitForDrive(0, 0, 0);

  await page.mouseDown('brake');
  await app.waitForDrive(0, 0, 1);
  await page.mouseUp('brake');
  await app.waitForDrive(0, 0, 0);

  await page.evaluate("document.getElementById('max').value = 80; document.getElementById('max').dispatchEvent(new Event('input'))");
  assert.equal(await page.text('maxValue'), '80');
  await page.keyDown('KeyW');
  await app.waitForDrive(80, 0, 0);
});

test('a phone can take over from the laptop and drive by touch', { skip }, async (t) => {
  const { app, page: laptop } = await open(t);
  const phone = await chrome.open(app.url, PHONE);
  assert.deepEqual([await laptop.isHidden('watching'), await phone.isHidden('watching')], [true, false]);
  assert.equal(await phone.evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'fits the screen');

  await phone.touchStart('take');
  await phone.touchEnd();
  await waitFor(() => phone.isHidden('watching'), 'the banner to go away'); // it moves the pad
  await phone.touchStart('pad', 0.75, 0.25);
  await app.waitForDrive(25, 50, 0);
  await phone.touchEnd();
  await app.waitForDrive(0, 0, 0);

  await laptop.keyDown('KeyW');
  assert.equal(await laptop.isHidden('watching'), false);
  assert.deepEqual(app.drives.at(-1), [0, 0, 0], 'the laptop only looks on');
  assert.deepEqual(phone.errors, []);
});

test('shows readings, warnings, tilt, G-force and crashes', { skip }, async (t) => {
  const { app, page } = await open(t);
  assert.equal(await page.text('battery'), '42%');
  assert.equal(await page.text('temperature'), '24.5 °C');
  assert.equal(await page.text('pitch'), '–');
  assert.equal(await page.isHidden('warnings'), true);

  await app.hub({ sensor: [0x3a, 178, 2, -1] });
  await app.hub({ sensor: [0x3a, 178, 17, -11] });
  await app.hub({ notify: [0x03, 0x01, 0x04, 0xff] });
  await app.hub({ sensor: [0x38, -2230, -1, -1015] });
  await app.hub({ sensor: [0x38, 270, 399, -1015] });
  await page.waitForText('pitch', /^nose up 15°$/);
  await page.waitForText('roll', /^left 10°$/);
  await page.waitForText('g', /^0\.50 G$/);
  await page.waitForText('peakG', /^peak 2\.20 G$/);
  await page.waitForText('crashes', /^1$/);
  await page.waitForText('warnings', /^crash! 2\.2 G · battery low$/);

  await page.mouseDown('level');
  await page.mouseUp('level');
  await page.waitForText('pitch', /^nose level$/);
  await page.waitForText('crashes', /^0$/);
});

test('says so when the server is gone', { skip }, async (t) => {
  const { app, page } = await open(t);
  await app.stop();
  await page.waitForText('status', /^server not running$/);
  assert.equal(await page.text('battery'), '–');
});
