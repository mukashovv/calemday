// iPhone-style time picker: two snapping wheels (hours, minutes) plus quick presets.
// The values live in hidden inputs start_time / end_time, so the form logic is unchanged.
import {t} from './i18n.js';

const ITEM = 40, STEP = 5;
const pad = n => String(n).padStart(2, '0');
export const toMin = v => v ? Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5)) : null;
export const fromMin = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const clamp = m => Math.max(0, Math.min(23 * 60 + 55, m));

export function mountTimePicker(form) {
  const row = form.querySelector('#time-row'), pop = form.querySelector('#time-pop');
  const wheels = {h: pop.querySelector('[data-wheel=h]'), m: pop.querySelector('[data-wheel=m]')};
  const presets = pop.querySelector('#time-presets'), label = pop.querySelector('#time-pop-label');
  const input = name => form.elements[name];
  let target = null, expected = null; // expected: wheel indexes we set ourselves

  const fill = (el, count, step) => {
    el.innerHTML = '<div class="wheel-pad"></div>' + Array.from({length: count}, (_, i) =>
      `<div class="wheel-item" data-index="${i}">${pad(i * step)}</div>`).join('') + '<div class="wheel-pad"></div>';
  };
  fill(wheels.h, 24, 1); fill(wheels.m, 60 / STEP, STEP);

  function paint() {
    for (const name of ['start_time', 'end_time']) {
      const chip = row.querySelector(`[data-time-for=${name}] span`), v = input(name).value;
      chip.textContent = v || (name === 'end_time' ? t('+ окончание') : '--:--');
      chip.parentElement.classList.toggle('empty', !v);
      chip.parentElement.classList.toggle('editing', target === name && !pop.hidden);
    }
  }
  const index = el => Math.round(el.scrollTop / ITEM);
  const mark = el => { const i = index(el); el.querySelectorAll('.wheel-item').forEach((n, k) => n.classList.toggle('active', k === i)); };
  function place(el, i, smooth) { el.scrollTo({top: i * ITEM, behavior: smooth ? 'smooth' : 'instant'}); mark(el); }

  function setValue(name, minutes) {
    const start = input('start_time'), end = input('end_time');
    if (name === 'start_time') {
      const oldStart = toMin(start.value), oldEnd = toMin(end.value);
      const length = oldStart != null && oldEnd != null && oldEnd > oldStart ? oldEnd - oldStart : 60;
      start.value = fromMin(minutes);
      if (!(oldEnd == null && oldStart != null)) end.value = fromMin(clamp(minutes + length));
      if (end.value === start.value) end.value = '';
    } else end.value = minutes == null ? '' : fromMin(minutes);
    paint();
  }
  function fromWheels() {
    if (!target) return;
    const h = index(wheels.h), m = index(wheels.m);
    // Our own positioning must not round a stored time such as 10:32 to 10:30.
    if (expected && expected.h === h && expected.m === m) return;
    expected = null;
    setValue(target, h * 60 + m * STEP);
  }
  function toWheels(smooth) {
    let m = toMin(input(target).value);
    if (m == null) m = target === 'end_time' ? clamp((toMin(input('start_time').value) ?? 9 * 60) + 60) : 9 * 60;
    expected = {h: Math.floor(m / 60), m: Math.round((m % 60) / STEP) % (60 / STEP)};
    place(wheels.h, expected.h, smooth); place(wheels.m, expected.m, smooth);
  }

  function presetButtons() {
    const start = toMin(input('start_time').value) ?? 9 * 60;
    const list = target === 'start_time'
      ? [8, 9, 12, 15, 18, 20].map(h => [fromMin(h * 60), h * 60])
      : [[t('+30 мин'), start + 30], [t('+1 ч'), start + 60], [t('+2 ч'), start + 120], [t('Без окончания'), null]];
    presets.innerHTML = list.map(([text, m]) => `<button type="button" data-preset="${m ?? ''}">${text}</button>`).join('');
  }

  function open(name) {
    if (input(name).disabled) return;
    if (target === name && !pop.hidden) return close();
    target = name; label.textContent = t(name === 'start_time' ? 'Начало' : 'Окончание');
    if (!input(name).value) setValue(name, toMin(input('start_time').value) != null && name === 'end_time'
      ? clamp(toMin(input('start_time').value) + 60) : nextHalfHour());
    pop.hidden = false; presetButtons(); toWheels(false); paint();
    wheels.h.focus({preventScroll: true});
  }
  function close() { pop.hidden = true; target = null; paint(); }

  for (const el of Object.values(wheels)) {
    let timer;
    el.addEventListener('scroll', () => { mark(el); clearTimeout(timer); timer = setTimeout(fromWheels, 90); });
    el.addEventListener('click', e => { const item = e.target.closest('.wheel-item'); if (item) { place(el, Number(item.dataset.index), true); } });
    el.addEventListener('keydown', e => {
      const d = {ArrowUp: -1, ArrowDown: 1}[e.key]; if (!d) return;
      e.preventDefault(); place(el, index(el) + d, true);
    });
    // Mouse drag (touch and the mouse wheel scroll natively).
    el.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      const y = e.clientY, top = el.scrollTop; let moved = false;
      el.classList.add('dragging');
      const move = ev => { moved ||= Math.abs(ev.clientY - y) > 3; el.scrollTop = top - (ev.clientY - y); };
      const up = () => {
        el.classList.remove('dragging'); removeEventListener('pointermove', move); removeEventListener('pointerup', up);
        place(el, index(el), true);
        if (moved) el.addEventListener('click', ev => ev.stopPropagation(), {capture: true, once: true});
      };
      addEventListener('pointermove', move); addEventListener('pointerup', up);
    });
  }
  row.addEventListener('click', e => { const chip = e.target.closest('[data-time-for]'); if (chip) open(chip.dataset.timeFor); });
  presets.addEventListener('click', e => {
    const b = e.target.closest('[data-preset]'); if (!b || !target) return;
    const v = b.dataset.preset === '' ? null : clamp(Number(b.dataset.preset));
    setValue(target, v);
    if (v == null) return close();
    if (target === 'start_time') presetButtons();
    toWheels(true);
  });
  pop.querySelector('#time-done').addEventListener('click', close);

  return {
    paint, close,
    // Called when "All day" is switched off: give a sensible start and show the wheels.
    suggest() { if (!input('start_time').value) setValue('start_time', nextHalfHour()); open('start_time'); },
  };
}

function nextHalfHour() {
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes();
  return clamp(Math.ceil((m + 1) / 30) * 30);
}
