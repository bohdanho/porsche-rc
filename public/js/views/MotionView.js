import { $, showValue } from '../dom.js';

const MAX_PITCH = 45; // degrees at the edge of the tilt dial
const DOT_MARGIN_PX = 8;

// The tilt dial, the G-force dial and the crash counter.
export class MotionView {
  constructor({ onSetLevel }) {
    $('level').addEventListener('click', (event) => {
      onSetLevel();
      event.currentTarget.blur(); // keep Space from re-triggering the button
    });
  }

  show({ tilt, g, peakG, crashes }) {
    this.#showTilt(tilt);
    this.#showG(g, peakG);
    showValue('crashes', crashes);
  }

  #showTilt(tilt) {
    const { noseUp, leanRight } = tilt ?? { noseUp: 0, leanRight: 0 };
    const angle = (value, plus, minus, none) => (value ? `${value > 0 ? plus : minus} ${Math.abs(value)}°` : none);
    $('pitch').textContent = tilt ? angle(noseUp, 'nose up', 'nose down', 'nose level') : '–';
    $('roll').textContent = tilt ? angle(leanRight, 'right', 'left', 'sides level') : '–';

    const pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, noseUp)) / MAX_PITCH;
    const shift = pitch * ($('tiltDial').clientHeight / 2);
    $('horizon').style.transform = `rotate(${-leanRight}deg) translateY(${shift}px)`;
  }

  #showG(g, peak) {
    const { forward, right } = g ?? { forward: 0, right: 0 };
    const size = Math.hypot(forward, right);
    $('g').textContent = g ? `${size.toFixed(2)} G` : '–';
    $('peakG').textContent = g ? `peak ${peak.toFixed(2)} G` : '–';

    const radius = $('gDial').clientWidth / 2 - DOT_MARGIN_PX;
    const reach = radius / Math.max(1, size); // past 1 G the dot stays on the edge
    $('gDot').style.transform = `translate(${right * reach}px, ${-forward * reach}px)`;
  }
}
