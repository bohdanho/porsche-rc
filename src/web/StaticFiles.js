'use strict';

const fs = require('node:fs');
const path = require('node:path');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};

// Serves the files of the web page, and nothing outside their folder.
class StaticFiles {
  #root;

  constructor(root) {
    this.#root = path.resolve(root);
  }

  serve(req, res) {
    const file = this.#resolve(req.url);
    if (!file) {
      this.#notFound(res);
      return;
    }
    const stream = fs.createReadStream(file);
    stream.once('error', () => this.#notFound(res));
    stream.once('open', () => {
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)], 'cache-control': 'no-store' });
      stream.pipe(res);
    });
  }

  #resolve(url) {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname);
    } catch {
      return null;
    }
    const file = path.join(this.#root, pathname === '/' ? 'index.html' : pathname);
    const inside = file.startsWith(this.#root + path.sep) && !file.includes('\0');
    return inside && TYPES[path.extname(file)] ? file : null;
  }

  #notFound(res) {
    res.writeHead(404).end('not found');
  }
}

module.exports = StaticFiles;
