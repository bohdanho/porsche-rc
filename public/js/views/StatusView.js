import { $ } from '../dom.js';

const LABELS = {
  starting: 'starting',
  scanning: 'looking for the hub: press its button',
  connecting: 'connecting',
  recovering: 'car not responding, reconnecting',
  unresponsive: 'car not responding: switch it off and on',
  ready: 'ready',
};

// The connection status in the page header.
export class StatusView {
  #element = $('status');

  show(state, hub) {
    const name = hub && state !== 'scanning' ? ` · ${hub}` : '';
    this.#set(state, (LABELS[state] || state) + name);
  }

  showOffline() {
    this.#set('offline', 'server not running');
  }

  #set(state, text) {
    this.#element.dataset.state = state;
    this.#element.textContent = text;
  }
}
