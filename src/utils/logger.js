'use strict';

const config = require('../config');

class Logger {
  constructor(verbose) {
    this.verbose = verbose;
  }

  info(...args) {
    console.log(new Date().toISOString().slice(11, 23), ...args);
  }

  debug(...args) {
    if (this.verbose) this.info(...args);
  }
}

module.exports = new Logger(config.debug);
