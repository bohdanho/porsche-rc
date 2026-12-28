'use strict';

const path = require('node:path');

module.exports = {
  host: process.env.HOST || '127.0.0.1', // HOST=0.0.0.0 to reach it from a phone
  port: Number(process.env.PORT) || 3000,
  debug: process.env.DEBUG === '1',
  publicDir: path.join(__dirname, '..', 'public'),
};
