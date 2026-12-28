import { $ } from '../dom.js';
import { DragPad } from './DragPad.js';
import { Keyboard } from './Keyboard.js';

const HEARTBEAT_MS = 200;

// Combines keyboard, pad, buttons and the speed limit into one command for the car.
export class DriveControls {
  #onCommand;
  #lights = true;
  #brakeButton = false;
  #pad = new DragPad({ onChange: () => this.#push() });
  #keyboard = new Keyboard({ onChange: () => this.#push(), onLights: () => this.#toggleLights() });

  constructor({ onCommand }) {
    this.#onCommand = onCommand;
    this.#listenToLights();
    this.#listenToBrake();
    $('max').addEventListener('input', (event) => {
      $('maxValue').textContent = event.target.value;
      this.#push();
    });
    addEventListener('blur', () => this.release());
    document.addEventListener('visibilitychange', () => document.hidden && this.release());
  }

  // The heartbeat: the server stops the car when commands stop arriving.
  start() {
    setInterval(() => this.#push(), HEARTBEAT_MS);
    this.#push();
  }

  set enabled(enabled) {
    this.#keyboard.enabled = enabled;
  }

  release() {
    this.#keyboard.release();
    this.#pad.release();
    this.#brakeButton = false;
    this.#push();
  }

  get #maxSpeed() {
    return Number($('max').value);
  }

  #command() {
    const source = this.#pad.active ? this.#pad : this.#keyboard;
    return {
      speed: Math.round(source.speed * this.#maxSpeed),
      steer: Math.round(source.steer * 100),
      lights: this.#lights,
      brake: this.#brakeButton || this.#keyboard.brake,
    };
  }

  #push() {
    const command = this.#command();
    $('speed').textContent = command.brake ? 'BRAKE' : command.speed;
    $('steer').textContent = command.steer;
    $('brake').classList.toggle('held', command.brake);
    this.#pad.moveKnob(command.speed / this.#maxSpeed, command.steer / 100);
    this.#onCommand(command);
  }

  #toggleLights() {
    this.#lights = !this.#lights;
    $('lights').setAttribute('aria-pressed', this.#lights);
    this.#push();
  }

  #listenToLights() {
    $('lights').addEventListener('click', (event) => {
      this.#toggleLights();
      event.currentTarget.blur(); // keep Space from re-triggering the button
    });
  }

  #listenToBrake() {
    const hold = (held) => () => {
      this.#brakeButton = held;
      this.#push();
    };
    const button = $('brake');
    button.addEventListener('pointerdown', hold(true));
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(type, hold(false));
    button.addEventListener('click', () => button.blur());
  }
}
