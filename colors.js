// Chip colors: a varied pastel palette with matching text tones.
// Within one day no color repeats; neighbouring days start from a different color,
// so a month never shows the same color order twice in a row. Deterministic on reload.
export const PALETTE = [
  {name: 'sky', bg: '#d8eefc', ink: '#1d5d8a'},
  {name: 'rose', bg: '#fbdce4', ink: '#992c47'},
  {name: 'green', bg: '#d8f1da', ink: '#2a6a35'},
  {name: 'amber', bg: '#fbe7c2', ink: '#7c520f'},
  {name: 'lavender', bg: '#e8e3fc', ink: '#4a3d9e'},
  {name: 'teal', bg: '#d2efeb', ink: '#1b645f'},
  {name: 'coral', bg: '#fddfd4', ink: '#963921'},
  {name: 'blue', bg: '#dde5fb', ink: '#2c4c98'},
  {name: 'lime', bg: '#e6f3c6', ink: '#4a6512'},
  {name: 'orchid', bg: '#f4def3', ink: '#7a2c70'},
  {name: 'lemon', bg: '#f8f1c0', ink: '#6a560e'},
];
const N = PALETTE.length, STEP = 4; // 11 colors and a step of 4 visit every color

function hash(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}
function dayIndex(date) {
  const [y, m, d] = String(date || '1970-01-01').split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 864e5);
}

// events: the day's events in display order. Returns Map id -> {bg, ink, name}.
export function eventColors(events, date) {
  const shift = (dayIndex(date) * STEP) % N, used = new Set(), result = new Map();
  for (const event of events) {
    let slot = (hash(event.id) + shift) % N;
    for (let tries = 0; used.has(slot) && tries < N; tries++) slot = (slot + STEP) % N;
    if (used.size >= N) used.clear();
    used.add(slot);
    result.set(event.id, PALETTE[slot]);
  }
  return result;
}
