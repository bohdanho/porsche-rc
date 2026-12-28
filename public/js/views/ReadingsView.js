import { $, showValue } from '../dom.js';

const LOW_BATTERY = 20; // %
const SLOW_DELAY = 250; // ms
const SIGNAL_LIMITS = [-80, -70, -60]; // dBm, each one passed adds a bar
const SIGNAL_LABELS = [null, 'poor', 'weak', 'good', 'strong']; // by number of bars

// Battery, signal, delay and the warning banner.
export class ReadingsView {
  show({ battery, signal, delay, voltage, temperature, warnings = [] }) {
    showValue('battery', battery, '%', battery <= LOW_BATTERY);
    $('batteryLevel').style.width = `${battery ?? 0}%`;

    const bars = signal == null ? 0 : 1 + SIGNAL_LIMITS.filter((limit) => signal >= limit).length;
    showValue('signal', SIGNAL_LABELS[bars], '', bars === 1);
    $('signalLevel').style.width = `${bars * 25}%`;

    showValue('delay', delay, ' ms', delay > SLOW_DELAY);
    showValue('voltage', voltage?.toFixed(2), ' V');
    showValue('temperature', temperature?.toFixed(1), ' °C');

    $('warnings').hidden = !warnings.length;
    $('warnings').textContent = warnings.join(' · ');
  }
}
