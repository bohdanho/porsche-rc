'use strict';

// Browser  <-- WebSocket -->  this process  <-- BLE -->  Technic Move Hub (LEGO 42176)

const http = require('node:http');
const config = require('./config');
const Car = require('./car/Car');
const RemoteControl = require('./web/RemoteControl');
const StaticFiles = require('./web/StaticFiles');
const logger = require('./utils/logger');

const car = new Car();
const files = new StaticFiles(config.publicDir);
const server = http.createServer((req, res) => files.serve(req, res));
const remote = new RemoteControl(server, car);

let stopping = false;
process.on('SIGINT', async () => {
  if (stopping) return; // under npm, one Ctrl+C arrives twice
  stopping = true;
  logger.info('shutting down');
  await car.shutdown();
  process.exit(0);
});

server.listen(config.port, config.host, () => {
  logger.info(`open http://localhost:${config.port} and switch the hub on`);
  remote.start();
  car.start();
});
