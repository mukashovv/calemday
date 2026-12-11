// Three zoom levels: months (the board), one year (12 mini months), six years.
// Pinch with two fingers (trackpad or touch) or use the switch buttons to move between them.
import {t, monthNames} from './i18n.js';
import {miniMonth, dayKey} from './mini-month.js';

const EASE = 'cubic-bezier(.22,.8,.24,1)', DURATION = 460;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function mountZoom({root, board, getCenter, goTo, marked, canGesture}) {
  const view = root.querySelector('#zoom-view'), yearLayer = view.querySelector('#year-layer'), yearsLayer = view.querySelector('#years-layer');
  const title = view.querySelector('#zoom-title');
  let level = 'month', zoomYear = new Date().getFullYear(), busy = false;

  // ---- rendering ----
  function drawYear(y) {
    const today = dayKey(new Date()), marks = marked(y);
    yearLayer.innerHTML = `<div class="year-grid">${Array.from({length: 12}, (_, m) => miniMonth(y, m, {today, marked: marks})).join('')}</div>`;
  }
  const yearsStart = y => y - 1;
  function drawYears(y) {
    const today = dayKey(new Date()), start = yearsStart(y), now = new Date().getFullYear();
    yearsLayer.innerHTML = `<div class="years-grid">${Array.from({length: 6}, (_, i) => {
      const yy = start + i;
      return `<button type="button" class="year-card${yy === now ? ' current' : ''}${yy === y ? ' focus' : ''}" data-go-year="${yy}" aria-label="${yy}"><span class="year-card-title">${yy}</span><span class="year-card-months">${
        Array.from({length: 12}, (_, m) => miniMonth(yy, m, {today, tag: 'span', nameTag: 'span'})).join('')}</span></button>`;
    }).join('')}</div>`;
  }
  function head() {
    title.textContent = level === 'years' ? `${yearsStart(zoomYear)} – ${yearsStart(zoomYear) + 5}` : String(zoomYear);
    document.querySelectorAll('[data-view-switch] [data-level]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.level === level)));
    document.body.dataset.zoom = level;
  }

  // ---- animation helpers ----
  const anim = (el, frames, opts = {}) => reduced() ? Promise.resolve() : el.animate(frames, {duration: DURATION, easing: EASE, fill: 'both', ...opts}).finished.then(a => a?.cancel?.());
  function originOf(el, container) {
    if (!el) return '50% 40%';
    const r = el.getBoundingClientRect(), c = container.getBoundingClientRect();
    return `${r.left - c.left + r.width / 2}px ${r.top - c.top + r.height / 2}px`;
  }
  function scaleFor(el, container) {
    if (!el) return 2.2;
    const r = el.getBoundingClientRect(), c = container.getBoundingClientRect();
    return Math.min(4, Math.max(1.6, Math.min(c.width / r.width, c.height / r.height) * .7));
  }

  // ---- transitions ----
  async function toYear(y, from) {
    if (busy) return; busy = true;
    zoomYear = y; const prev = level; level = 'year';
    drawYear(y); view.hidden = false; yearLayer.hidden = false; head();
    const target = yearLayer.querySelector(`[data-mini="${y}-${from?.m ?? new Date().getMonth()}"]`);
    if (prev === 'month') {
      // The board shrinks into its mini month; the year grows from it.
      target?.scrollIntoView({block: 'center'});
      const origin = originOf(target, view), s = scaleFor(target, view);
      yearsLayer.hidden = true;
      await Promise.all([
        anim(yearLayer, [{transform: `scale(${s})`, opacity: 0, transformOrigin: origin}, {transform: 'none', opacity: 1, transformOrigin: origin}]),
        anim(view.querySelector('.zoom-head'), [{opacity: 0}, {opacity: 1}]),
        anim(board, [{transform: 'none', opacity: 1}, {transform: 'scale(.55)', opacity: 0}], {duration: DURATION * .8}),
      ]);
    } else if (prev === 'years') {
      const card = yearsLayer.querySelector(`[data-go-year="${y}"]`), origin = originOf(card, view);
      const c = card?.getBoundingClientRect(), v = view.getBoundingClientRect(), s = c ? c.width / v.width : .35;
      await Promise.all([
        anim(yearLayer, [{transform: `scale(${s})`, opacity: 0, transformOrigin: origin}, {transform: 'none', opacity: 1, transformOrigin: origin}]),
        anim(yearsLayer, [{transform: 'none', opacity: 1, transformOrigin: origin}, {transform: `scale(${1 / s})`, opacity: 0, transformOrigin: origin}]),
      ]);
      yearsLayer.hidden = true;
    } else yearsLayer.hidden = true;
    board.style.visibility = 'hidden';
    busy = false;
  }
  async function toYears(y) {
    if (busy) return; busy = true;
    zoomYear = y; level = 'years';
    drawYears(y); view.hidden = false; yearsLayer.hidden = false; head();
    const card = yearsLayer.querySelector(`[data-go-year="${y}"]`), origin = originOf(card, view);
    const c = card?.getBoundingClientRect(), v = view.getBoundingClientRect(), s = c ? c.width / v.width : .35;
    await Promise.all([
      anim(yearsLayer, [{transform: `scale(${1 / s})`, opacity: 0, transformOrigin: origin}, {transform: 'none', opacity: 1, transformOrigin: origin}]),
      yearLayer.hidden ? null : anim(yearLayer, [{transform: 'none', opacity: 1, transformOrigin: origin}, {transform: `scale(${s})`, opacity: 0, transformOrigin: origin}]),
    ]);
    yearLayer.hidden = true; board.style.visibility = 'hidden';
    busy = false;
  }
  async function toMonth(y, m, day) {
    if (busy) return; busy = true;
    const source = level === 'year' ? yearLayer.querySelector(`[data-mini="${y}-${m}"]`) : null;
    const origin = originOf(source, view), s = scaleFor(source, view);
    goTo(y, m, day); board.style.visibility = '';
    level = 'month'; head();
    await Promise.all([
      !yearLayer.hidden ? anim(yearLayer, [{transform: 'none', opacity: 1, transformOrigin: origin}, {transform: `scale(${s})`, opacity: 0, transformOrigin: origin}]) : null,
      !yearsLayer.hidden ? anim(yearsLayer, [{opacity: 1}, {opacity: 0}]) : null,
      anim(view.querySelector('.zoom-head'), [{opacity: 1}, {opacity: 0}], {duration: DURATION * .6}),
      anim(board, [{transform: 'scale(.55)', opacity: 0}, {transform: 'none', opacity: 1}], {delay: DURATION * .12}),
    ]);
    view.hidden = true; yearLayer.hidden = true; yearsLayer.hidden = true;
    busy = false;
  }
  async function slide(direction) {
    if (busy) return;
    const layer = level === 'year' ? yearLayer : yearsLayer, step = level === 'year' ? 1 : 6;
    await anim(layer, [{transform: 'none', opacity: 1}, {transform: `translateX(${-direction * 40}px)`, opacity: 0}], {duration: 160, easing: 'ease-in'});
    zoomYear += direction * step;
    level === 'year' ? drawYear(zoomYear) : drawYears(zoomYear); head();
    await anim(layer, [{transform: `translateX(${direction * 40}px)`, opacity: 0}, {transform: 'none', opacity: 1}], {duration: 220});
  }

  const zoomOut = () => level === 'month' ? toYear(getCenter().y, getCenter()) : level === 'year' ? toYears(zoomYear) : null;
  function zoomIn() {
    if (level === 'years') return toYear(zoomYear);
    if (level === 'year') {
      const c = getCenter(), now = new Date();
      const m = c.y === zoomYear ? c.m : now.getFullYear() === zoomYear ? now.getMonth() : 0;
      return toMonth(zoomYear, m);
    }
  }
  function setLevel(next) {
    if (next === level) return;
    if (next === 'month') { const c = getCenter(), now = new Date(); return toMonth(zoomYear, c.y === zoomYear ? c.m : now.getFullYear() === zoomYear ? now.getMonth() : 0); }
    if (next === 'year') return level === 'month' ? toYear(getCenter().y, getCenter()) : toYear(zoomYear);
    if (next === 'years') return level === 'month' ? (zoomYear = getCenter().y, toYears(zoomYear)) : toYears(zoomYear);
  }

  // ---- clicks ----
  view.addEventListener('click', e => {
    const day = e.target.closest('[data-day]');
    if (day) { const [y, m] = day.dataset.day.split('-').map(Number); return toMonth(y, m - 1, day.dataset.day); }
    const month = e.target.closest('[data-go-month]');
    if (month) { const [y, m] = month.dataset.goMonth.split('-').map(Number); return toMonth(y, m); }
    const year = e.target.closest('[data-go-year]');
    if (year) return toYear(Number(year.dataset.goYear));
    if (e.target.closest('[data-zoom-prev]')) slide(-1);
    if (e.target.closest('[data-zoom-next]')) slide(1);
    if (e.target.closest('[data-zoom-today]')) { const y = new Date().getFullYear(); if (y !== zoomYear) { zoomYear = y; level === 'year' ? drawYear(y) : drawYears(y); head(); } }
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-view-switch] [data-level]');
    if (b) setLevel(b.dataset.level);
  });
  document.addEventListener('keydown', e => {
    if (level !== 'month' && e.key === 'Escape' && !document.querySelector('dialog[open]')) zoomIn();
  });

  // ---- pinch gestures ----
  let gestureDone = false, idle, acc = 0;
  const fire = direction => { if (gestureDone || busy) return; gestureDone = true; direction < 0 ? zoomOut() : zoomIn(); };
  const visible = () => canGesture() && !root.hidden;
  // Trackpad pinch in Chrome, Edge and Firefox arrives as ctrl+wheel.
  addEventListener('wheel', e => {
    if (!e.ctrlKey || !visible()) return;
    e.preventDefault();
    clearTimeout(idle); idle = setTimeout(() => { gestureDone = false; acc = 0; }, 260);
    acc += e.deltaY;
    if (Math.abs(acc) > 40) fire(acc > 0 ? -1 : 1);
  }, {passive: false});
  // Safari (macOS trackpad and iOS) sends gesture events with a scale.
  addEventListener('gesturestart', e => { if (visible()) { e.preventDefault(); gestureDone = false; } });
  addEventListener('gesturechange', e => {
    if (!visible()) return; e.preventDefault();
    if (e.scale < .8) fire(-1); else if (e.scale > 1.25) fire(1);
  });
  addEventListener('gestureend', e => { if (visible()) e.preventDefault(); });
  // Touch screens in other browsers.
  let startDistance = 0;
  const distance = ts => Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);
  root.addEventListener('touchstart', e => { if (e.touches.length === 2) { startDistance = distance(e.touches); gestureDone = false; } }, {passive: true});
  root.addEventListener('touchmove', e => {
    if (e.touches.length !== 2 || !startDistance || !visible()) return;
    e.preventDefault();
    const ratio = distance(e.touches) / startDistance;
    if (ratio < .72) fire(-1); else if (ratio > 1.35) fire(1);
  }, {passive: false});
  root.addEventListener('touchend', e => { if (e.touches.length < 2) startDistance = 0; });

  function reset() {
    if (busy || level === 'month') return;
    level = 'month'; view.hidden = true; yearLayer.hidden = true; yearsLayer.hidden = true; board.style.visibility = ''; head();
  }
  head();
  return {get level() { return level; }, setLevel, zoomOut, zoomIn, reset, refresh() { if (level === 'year') drawYear(zoomYear); }};
}
