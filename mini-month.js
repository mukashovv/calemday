// Small month grids shared by the year view, the six-year view and the date picker.
import {monthNames, weekdaysShort} from './i18n.js';

const pad = n => String(n).padStart(2, '0');
export const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first

// tag: 'button' for clickable days, 'span' for the tiny non-interactive grids.
export function miniMonth(y, m, {today = '', selected = '', marked = null, tag = 'button', nameTag = 'button', showName = true, cls = ''} = {}) {
  const first = new Date(y, m, 1, 12), lead = (first.getDay() + 6) % 7;
  let cells = ORDER.map(w => `<span class="mini-wd${w === 0 || w === 6 ? ' weekend' : ''}">${weekdaysShort[w]}</span>`).join('');
  for (let i = 0; i < 42; i++) {
    const d = new Date(y, m, 1 - lead + i, 12), k = dayKey(d), wd = d.getDay();
    const classes = ['mini-day', d.getMonth() !== m && 'out', (wd === 0 || wd === 6) && 'weekend', k === today && 'today', k === selected && 'selected', marked?.has(k) && 'marked'].filter(Boolean).join(' ');
    cells += tag === 'button'
      ? `<button type="button" class="${classes}" data-day="${k}" tabindex="-1">${d.getDate()}</button>`
      : `<span class="${classes}">${d.getDate()}</span>`;
  }
  const name = showName ? (nameTag === 'button'
    ? `<button type="button" class="mini-name" data-go-month="${y}-${m}">${monthNames[m]}</button>`
    : `<span class="mini-name">${monthNames[m]}</span>`) : '';
  return `<div class="mini-month ${cls}" data-mini="${y}-${m}">${name}<div class="mini-grid">${cells}</div></div>`;
}
