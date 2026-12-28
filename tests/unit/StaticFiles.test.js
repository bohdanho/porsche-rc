'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const { after, before, test } = require('node:test');
const { publicDir } = require('../../src/config');
const StaticFiles = require('../../src/web/StaticFiles');

const files = new StaticFiles(publicDir);
const server = http.createServer((req, res) => files.serve(req, res));
before(() => new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); }));
after(() => server.close());

// http.request sends the path exactly as written; fetch would tidy up the "..".
function get(path) {
  return new Promise((resolve, reject) => {
    http.request({ port: server.address().port, host: '127.0.0.1', path, agent: false }, (res) => {
      res.resume().on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'] }));
    }).on('error', reject).end();
  });
}

test('serves the page and its files', async () => {
  assert.deepEqual(await get('/'), { status: 200, type: 'text/html; charset=utf-8' });
  assert.deepEqual(await get('/?from=phone'), { status: 200, type: 'text/html; charset=utf-8' });
  assert.deepEqual(await get('/css/base.css'), { status: 200, type: 'text/css; charset=utf-8' });
  assert.deepEqual(await get('/js/input/DragPad.js'), { status: 200, type: 'text/javascript; charset=utf-8' });
});

test('serves nothing outside the public folder', async () => {
  for (const path of ['/../src/index.js', '/%2e%2e/src/index.js', '/..%2fsrc%2findex.js', '/js/..%2f..%2fsrc/index.js']) {
    assert.equal((await get(path)).status, 404, path);
  }
});

test('answers 404 to anything odd', async () => {
  for (const path of ['/missing.js', '/js', '//', '/%', '/a%00.js']) {
    assert.equal((await get(path)).status, 404, path);
  }
});
