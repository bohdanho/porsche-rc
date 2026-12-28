import { $ } from '../dom.js';

const KNOB_MARGIN_PX = 30;
const limit = (value) => Math.max(-1, Math.min(1, value));

// The square pad: drag up and down for speed, sideways for steering.
export class DragPad {
  active = false;
  speed = 0; // -1..1, positive is forward
  steer = 0; // -1..1, positive is right
  #pad = $('pad');
  #onChange;

  constructor({ onChange }) {
    this.#onChange = onChange;
    this.#pad.addEventListener('pointerdown', (event) => {
      this.#pad.setPointerCapture(event.pointerId);
      this.active = true;
      this.#dragTo(event);
    });
    this.#pad.addEventListener('pointermove', (event) => this.active && this.#dragTo(event));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      this.#pad.addEventListener(type, () => {
        this.release();
        this.#onChange();
      });
    }
  }

  release() {
    this.active = false;
  }

  // Also called while driving with the keyboard, so the knob always shows the current command.
  moveKnob(speed, steer) {
    const reach = this.#pad.clientWidth / 2 - KNOB_MARGIN_PX;
    $('knob').style.transform = `translate(${steer * reach}px, ${-speed * reach}px)`;
  }

  #dragTo(event) {
    const box = this.#pad.getBoundingClientRect();
    this.steer = limit(((event.clientX - box.left) / box.width) * 2 - 1);
    this.speed = -limit(((event.clientY - box.top) / box.height) * 2 - 1);
    this.#onChange();
  }
}
