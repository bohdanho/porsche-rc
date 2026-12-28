'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const ENV_FILE = path.join(ROOT, '.env');

// Settings live in .env, see .env.example. Variables set on the command line win over the file.
if (fs.existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

module.exports = {
  host: process.env.HOST || '127.0.0.1',
  port: Number(process.env.PORT) || 3000,
  debug: ['1', 'true'].includes(process.env.DEBUG),
  publicDir: path.join(ROOT, 'public'),
};
