export const $ = (id) => document.getElementById(id);

// Shows a value the car reported, or "–" when it has not said.
export function showValue(id, value, unit = '', bad = false) {
  const known = value != null;
  $(id).textContent = known ? value + unit : '–';
  $(id).classList.toggle('bad', known && bad);
}
