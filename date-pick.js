// Inline date picker for the event sheet. Values live in hidden inputs (date, until).
import {t, locale, monthNames} from './i18n.js';
import {miniMonth, dayKey} from './mini-month.js';

const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };

export function mountDatePicker(form) {
  const pop = form.querySelector('#date-pop'), grid = pop.querySelector('#date-pop-grid'), title = pop.querySelector('#date-pop-title');
  const clear = pop.querySelector('[data-cal-clear]');
  let target = null, view = null; // view: {y, m}

  function label(name) {
    const v = form.elements[name].value;
    if (!v) return name === 'until' ? t('Без даты') : '—';
    const d = parseKey(v), now = new Date();
    return d.toLocaleDateString(locale, {weekday: 'short', day: 'numeric', month: 'long', ...(d.getFullYear() !== now.getFullYear() ? {year: 'numeric'} : {})});
  }
  function paint() {
    form.querySelectorAll('[data-date-for]').forEach(chip => {
      const name = chip.dataset.dateFor;
      chip.querySelector('span').textContent = label(name);
      chip.classList.toggle('empty', !form.elements[name].value);
      chip.classList.toggle('editing', target === name && !pop.hidden);
    });
  }
  function draw(direction = 0) {
    title.textContent = `${monthNames[view.m]} ${view.y}`;
    grid.innerHTML = miniMonth(view.y, view.m, {today: dayKey(new Date()), selected: form.elements[target].value, showName: false});
    if (direction && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      grid.animate([{opacity: 0, transform: `translateX(${direction * 18}px)`}, {opacity: 1, transform: 'none'}], {duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)'});
  }
  function open(name) {
    if (target === name && !pop.hidden) return close();
    target = name;
    const base = form.elements[name].value || form.elements.date.value || dayKey(new Date());
    const d = parseKey(base); view = {y: d.getFullYear(), m: d.getMonth()};
    form.querySelector(`[data-date-for=${name}]`).closest('.sheet-row, .until-field').after(pop);
    clear.hidden = name !== 'until';
    pop.hidden = false; draw(); paint();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      pop.animate([{opacity: 0, transform: 'translateY(-6px) scale(.98)'}, {opacity: 1, transform: 'none'}], {duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)'});
  }
  function close() { pop.hidden = true; target = null; paint(); }
  function set(value) {
    const input = form.elements[target]; input.value = value;
    input.dispatchEvent(new Event('change', {bubbles: true}));
    close();
  }
  const shift = n => { const d = new Date(view.y, view.m + n, 1); view = {y: d.getFullYear(), m: d.getMonth()}; draw(n); };

  form.addEventListener('click', e => {
    const chip = e.target.closest('[data-date-for]');
    if (chip) open(chip.dataset.dateFor);
  });
  pop.addEventListener('click', e => {
    const day = e.target.closest('[data-day]');
    if (day) return set(day.dataset.day);
    if (e.target.closest('[data-cal-prev]')) shift(-1);
    if (e.target.closest('[data-cal-next]')) shift(1);
    if (e.target.closest('[data-cal-today]')) set(dayKey(new Date()));
    if (e.target.closest('[data-cal-clear]')) set('');
  });
  // Two-finger horizontal swipe or the mouse wheel flips months.
  let acc = 0, lock = 0;
  grid.addEventListener('wheel', e => {
    if (e.ctrlKey) return;
    e.preventDefault();
    const now = Date.now(); if (now < lock) return;
    acc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(acc) > 60) { shift(Math.sign(acc)); acc = 0; lock = now + 280; }
  }, {passive: false});
  let sx = null;
  grid.addEventListener('touchstart', e => { sx = e.touches.length === 1 ? e.touches[0].clientX : null; }, {passive: true});
  grid.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) shift(dx < 0 ? 1 : -1); sx = null; });

  return {paint, close};
}
