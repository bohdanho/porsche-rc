import { $ } from './dom.js';
import { ServerConnection } from './ServerConnection.js';
import { DriveControls } from './input/DriveControls.js';
import { StatusView } from './views/StatusView.js';
import { ReadingsView } from './views/ReadingsView.js';
import { MotionView } from './views/MotionView.js';

// Ties the page together: controls go to the server, what the server reports goes to the views.
export class App {
  #watching = false; // another tab or device is driving; this one only looks on
  #status = new StatusView();
  #readings = new ReadingsView();
  #motion = new MotionView({ onSetLevel: () => this.#connection.send({ setLevel: true }) });
  #controls = new DriveControls({ onCommand: (command) => this.#sendCommand(command) });
  #connection = new ServerConnection({
    onMessage: (message) => this.#onMessage(message),
    onClose: () => this.#onClose(),
  });

  start() {
    $('take').addEventListener('click', () => this.#connection.send({ takeControl: true }));
    this.#connection.open();
    this.#controls.start();
  }

  #sendCommand(command) {
    if (!this.#watching) this.#connection.send(command);
  }

  #onMessage({ status, hub, driving, car }) {
    this.#status.show(status, hub);
    this.#setWatching(!driving);
    this.#readings.show(car);
    this.#motion.show(car);
  }

  #onClose() {
    this.#status.showOffline();
    this.#setWatching(false);
    this.#readings.show({});
    this.#motion.show({});
  }

  #setWatching(watching) {
    if (watching === this.#watching) return;
    this.#watching = watching;
    $('watching').hidden = !watching;
    this.#controls.enabled = !watching;
    this.#controls.release(); // never carry held keys across a handover
  }
}
