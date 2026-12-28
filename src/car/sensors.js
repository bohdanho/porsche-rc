'use strict';

const Sensor = require('../lego/Sensor');

// Do not use the scales the hub reports about itself: the accelerometer's is wrong, it would
// make gravity 0.25 G. At rest the sensor reads about 1000, so its values are plain mG.
module.exports = {
  voltage: new Sensor({ name: 'voltage', port: 0x3c, count: 1, step: 20, unit: 1000 }),
  tilt: new Sensor({ name: 'tilt', port: 0x3a, count: 3, step: 1, unit: 1 }),
  acceleration: new Sensor({ name: 'G-force', port: 0x38, count: 3, step: 50, unit: 1000 }),
};
