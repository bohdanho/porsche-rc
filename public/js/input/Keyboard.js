const FORWARD = ['KeyW', 'ArrowUp'];
const BACK = ['KeyS', 'ArrowDown'];
const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];
const BRAKE = ['Space'];
const LIGHTS = 'KeyL';
const HOLD_KEYS = [...FORWARD, ...BACK, ...LEFT, ...RIGHT, ...BRAKE];

export class Keyboard {
  enabled = true;
  #held = new Set();
  #onChange;
  #onLights;

  constructor({ onChange, onLights }) {
    this.#onChange = onChange;
    this.#onLights = onLights;
    addEventListener('keydown', (event) => this.#onKeyDown(event));
    addEventListener('keyup', (event) => this.#held.delete(event.code) && this.#onChange());
  }

  get speed() {
    return this.#pressed(FORWARD) - this.#pressed(BACK);
  }

  get steer() {
    return this.#pressed(RIGHT) - this.#pressed(LEFT);
  }

  get brake() {
    return this.#pressed(BRAKE) === 1;
  }

  release() {
    this.#held.clear();
  }

  #pressed(codes) {
    return codes.some((code) => this.#held.has(code)) ? 1 : 0;
  }

  #onKeyDown(event) {
    if (!this.enabled || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.code === LIGHTS && !event.repeat) this.#onLights();
    if (!HOLD_KEYS.includes(event.code)) return;
    event.preventDefault();
    if (this.#held.has(event.code)) return;
    this.#held.add(event.code);
    this.#onChange();
  }
}
