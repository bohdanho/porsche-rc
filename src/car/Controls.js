'use strict';

const { drive } = require('../lego/messages');
const { clamp } = require('../utils/helpers');

const MAX_SPEED = 100;
const MAX_STEER = 97; // past this the steering motor pushes against its mechanical stop
const DEADMAN_MS = 700; // how long the driver may stay quiet while the car is moving

// What the driver wants the car to do right now.
class Controls {
  speed = 0;
  steer = 0;
  lights = true;
  brake = false;
  #lastHeard = 0;

  // Takes a command as the browser sent it, so nothing in it can be trusted.
  update({ speed, steer, lights, brake }) {
    this.#lastHeard = Date.now();
    this.speed = clamp(speed, MAX_SPEED);
    this.steer = clamp(steer, MAX_STEER);
    this.lights = lights !== false;
    this.brake = brake === true;
  }

  release() {
    this.speed = 0;
    this.steer = 0;
    this.brake = false;
  }

  // The car is moving but the browser has stopped sending: a frozen tab or a dropped socket.
  get abandoned() {
    return (this.speed !== 0 || this.steer !== 0) && Date.now() - this.#lastHeard > DEADMAN_MS;
  }

  toPacket() {
    return drive(this);
  }
}

module.exports = Controls;
