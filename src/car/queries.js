'use strict';

const { PROPERTY, ALERTS, subscribeToProperty, subscribeToAlert, requestAlert } = require('../lego/messages');
const sensors = require('./sensors');

const forSensor = (sensor) => ({ name: sensor.name, packet: sensor.subscription });

// Asked first, because the answer also tells whether the hub is awake (see Car.js).
const WAKE_QUERY = forSensor(sensors.acceleration);

// The rest, in order. Do not add the spec's battery voltage property (0x18): this hub drops
// the connection when asked for it. 0x19 (current) is untested for that reason.
const QUERIES = [
  { name: 'battery', packet: subscribeToProperty(PROPERTY.battery) },
  { name: 'temperature', packet: subscribeToProperty(PROPERTY.temperature) },
  ...Object.keys(ALERTS).map(Number).flatMap((id) => [
    { name: 'warnings', packet: subscribeToAlert(id) },
    { name: 'warnings', packet: requestAlert(id) },
  ]),
  forSensor(sensors.voltage),
  forSensor(sensors.tilt),
];

module.exports = { WAKE_QUERY, QUERIES };
