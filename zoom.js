// Zoom levels below the toolbar: week (week.js), months (the board), one year, six years.
// Pinch with two fingers (trackpad or touch) is the main way; the toolbar switch is the fallback.
// Animations touch only transform and opacity, and start a frame after any DOM work.
import {monthNames} from './i18n.js';
import {miniMonth, dayKey} from './mini-month.js';

const EASE = 'cubic-bezier(.25,.8,.25,1)', DURATION = 420;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

// access(level) → 'open' | 'locked' (shown blurred under an offer card) | 'hidden' (not reachable).
export function mountZoom({root, board, getCenter, goTo, marked, canGesture, access = () => 'open', onLocked = () => {}, week = null, onLevel = () => {}}) {
  const view = root.querySelector('#zoom-view'), yearLayer = view.querySelector('#year-layer'), yearsLayer = view.querySelector('#years-layer');
  const title = view.querySelector('#zoom-title');
  let level = 'month', zoomYear = new Date().getFullYear(), busy = false;

  const place = () => { for (const el of [view, week?.view]) if (el) el.style.top = board.offsetTop + 'px'; };
  addEventListener('resize', () => { place(); if (level === 'years') paintCanvases(); });

  // ---- rendering ----
  function drawYear(y) {
    const today = dayKey(new Date()), marks = marked(y);
    yearLayer.innerHTML = `<div class="year-grid">${Array.from({length: 12}, (_, m) => miniMonth(y, m, {today, marked: marks, cls: 'year-month'})).join('')}</div>`;
  }
  const yearsStart = y => y - 1;
  function drawYears(y) {
    const start = yearsStart(y), now = new Date().getFullYear();
    yearsLayer.innerHTML = `<div class="years-grid">${Array.from({length: 6}, (_, i) => {
      const yy = start + i;
      return `<button type="button" class="year-card${yy === now ? ' current' : ''}${yy === y ? ' focus' : ''}" data-go-year="${yy}" aria-label="${yy}"><span class="year-card-title">${yy}</span><canvas class="year-canvas" data-year="${yy}" aria-hidden="true"></canvas></button>`;
    }).join('')}</div>`;
    paintCanvases();
  }
  // Six years are drawn on canvas: 72 months as HTML would be thousands of nodes.
  function paintCanvases() {
    const css = getComputedStyle(document.documentElement), v = name => css.getPropertyValue(name).trim();
    const ink = v('--ink') || '#222', soft = v('--soft') || '#777', accent = v('--accent') || '#6b5bd6';
    const font = getComputedStyle(document.body).fontFamily, dpr = Math.min(2, devicePixelRatio || 1);
    const now = new Date(), ty = now.getFullYear(), tm = now.getMonth(), td = now.getDate();
    yearsLayer.querySelectorAll('canvas[data-year]').forEach(canvas => {
      const {width: W, height: H} = canvas.getBoundingClientRect(); if (!W || !H) return;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
      const y = Number(canvas.dataset.year), cols = W < 260 ? 3 : 4, rows = 12 / cols;
      const cw = W / cols, ch = H / rows, label = Math.max(9, Math.min(12, cw * .11));
      for (let m = 0; m < 12; m++) {
        const x0 = (m % cols) * cw, y0 = Math.floor(m / cols) * ch, current = y === ty && m === tm;
        ctx.font = `600 ${label}px ${font}`; ctx.fillStyle = current ? accent : ink; ctx.globalAlpha = current ? 1 : .78;
        ctx.textBaseline = 'top'; ctx.fillText(monthNames[m], x0 + 2, y0 + 2);
        const gx = x0 + 2, gy = y0 + label + 8, gw = cw - 14, gh = ch - label - 14, step = Math.min(gw / 7, gh / 6);
        const r = Math.max(.9, step * .17), lead = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
        for (let d = 1; d <= days; d++) {
          const i = lead + d - 1, cx = gx + (i % 7) * step + step / 2, cy = gy + Math.floor(i / 7) * step + step / 2;
          const today = current && d === td, weekend = i % 7 > 4;
          ctx.globalAlpha = today ? 1 : weekend ? .28 : .5; ctx.fillStyle = today ? accent : soft;
          ctx.beginPath(); ctx.arc(cx, cy, today ? r * 2.1 : r, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    });
  }
  function head() {
    title.textContent = level === 'years' ? `${yearsStart(zoomYear)} – ${yearsStart(zoomYear) + 5}` : String(zoomYear);
    document.querySelectorAll('[data-view-switch] [data-level]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.level === level)));
    document.body.dataset.zoom = level;
    const locked = level !== 'month' && access(level) === 'locked';
    view.toggleAttribute('data-locked', locked); if (locked) onLocked(level);
    const select = document.querySelector('#year');
    onLevel(level);
    if (select && level !== 'month' && level !== 'week') { if (![...select.options].some(o => Number(o.value) === zoomYear)) select.add(new Option(zoomYear, zoomYear)); select.value = zoomYear; }
  }

  // ---- animation helpers ----
  const anim = (el, frames, opts = {}) => {
    if (!el || reduced()) return Promise.resolve();
    el.style.willChange = 'transform, opacity';
    const a = el.animate(frames, {duration: DURATION, easing: EASE, fill: 'both', ...opts});
    return a.finished.then(() => a);
  };
  // Every animation holds its last frame until the whole group is done and the final state is set;
  // then all are dropped together, so no element snaps back to its old look for a frame (the blink).
  const settle = list => { for (const a of [].concat(list)) if (a) { a.effect.target.style.willChange = ''; a.cancel(); } };
  // Elements that are about to animate in stay invisible while we wait for layout (no flash before the first frame).
  const hide = (...els) => els.forEach(el => { if (el) el.style.opacity = '0'; });
  const unhide = (...els) => els.forEach(el => { if (el) el.style.opacity = ''; });
  const rect = el => el.getBoundingClientRect();
  function origin(el) {
    if (!el) return '50% 40%';
    const r = rect(el), c = rect(view);
    return `${r.left - c.left + r.width / 2}px ${r.top - c.top + r.height / 2}px`;
  }
  function scaleTo(el) {
    if (!el) return 2.2;
    const r = rect(el), c = rect(view);
    return Math.min(3.2, Math.max(1.6, Math.min(c.width / r.width, c.height / r.height) * .75));
  }
  // The same point on the board, so the board and the mini month scale around one spot.
  function boardOrigin(el) {
    if (!el) return '50% 40%';
    const r = rect(el), b = rect(board);
    return `${r.left - b.left + r.width / 2}px ${r.top - b.top + r.height / 2}px`;
  }
  const show = (...els) => els.forEach(el => { el.hidden = false; });

  // ---- transitions ----
  async function toYear(y, from) {
    if (busy) return; busy = true;
    const prev = level; zoomYear = y; level = 'year'; head();
    drawYear(y); place(); show(view, yearLayer);
    const target = yearLayer.querySelector(`[data-mini="${y}-${from?.m ?? new Date().getMonth()}"]`);
    if (prev === 'month') {
      if (target) yearLayer.scrollTop = Math.max(0, target.offsetTop - (yearLayer.clientHeight - target.offsetHeight) / 2);
      const o = origin(target), s = scaleTo(target), bo = boardOrigin(target);
      const zh = view.querySelector('.zoom-head');
      view.classList.add('see-through'); hide(yearLayer, zh);
      await frame();
      const running = [
        anim(yearLayer, [{transform: `scale(${s})`, opacity: 0, transformOrigin: o}, {opacity: 1, offset: .5}, {transform: 'none', opacity: 1, transformOrigin: o}]),
        anim(board, [{transform: 'none', opacity: 1, transformOrigin: bo}, {opacity: 1, offset: .2}, {transform: `scale(${1 / s})`, opacity: 0, transformOrigin: bo}], {duration: DURATION * .8}),
        anim(zh, [{transform: 'translateY(-120%)', opacity: 0}, {transform: 'none', opacity: 1}], {duration: DURATION * .8}),
      ];
      unhide(yearLayer, zh);
      const done = await Promise.all(running);
      board.style.visibility = 'hidden'; view.classList.remove('see-through'); settle(done);
    } else if (prev === 'years') {
      const card = yearsLayer.querySelector(`[data-go-year="${y}"]`), o = origin(card), s = card ? rect(card).width / rect(view).width : .35;
      hide(yearLayer);
      await frame();
      const running = [
        anim(yearLayer, [{transform: `scale(${s})`, opacity: 0, transformOrigin: o}, {transform: 'none', opacity: 1, transformOrigin: o}]),
        anim(yearsLayer, [{transform: 'none', opacity: 1, transformOrigin: o}, {transform: `scale(${1 / s})`, opacity: 0, transformOrigin: o}]),
      ];
      unhide(yearLayer);
      const done = await Promise.all(running);
      yearsLayer.hidden = true; settle(done);
    }
    yearsLayer.hidden = true; board.style.visibility = 'hidden';
    busy = false;
  }
  async function toYears(y) {
    if (busy) return; busy = true;
    const fromMonth = level === 'month'; zoomYear = y; level = 'years'; head();
    place(); show(view, yearsLayer); drawYears(y);
    const card = yearsLayer.querySelector(`[data-go-year="${y}"]`), o = origin(card), s = card ? rect(card).width / rect(view).width : .35;
    if (fromMonth) view.classList.add('see-through');
    hide(yearsLayer);
    await frame();
    const running = [
      anim(yearsLayer, [{transform: `scale(${1 / s})`, opacity: 0, transformOrigin: o}, {transform: 'none', opacity: 1, transformOrigin: o}]),
      fromMonth ? anim(board, [{opacity: 1}, {opacity: 0}], {duration: DURATION * .55}) : anim(yearLayer, [{transform: 'none', opacity: 1, transformOrigin: o}, {transform: `scale(${s})`, opacity: 0, transformOrigin: o}]),
    ];
    unhide(yearsLayer);
    const done = await Promise.all(running);
    yearLayer.hidden = true; board.style.visibility = 'hidden'; view.classList.remove('see-through'); settle(done);
    busy = false;
  }
  async function toMonth(y, m, day) {
    if (busy) return; busy = true;
    const source = !yearLayer.hidden ? yearLayer.querySelector(`[data-mini="${y}-${m}"]`) : null;
    const o = origin(source), s = scaleTo(source), bo = boardOrigin(source);
    // Build the board first while it is still covered (heavy work happens here, before any animation),
    // then let it show through the overview and grow out of the mini month it came from.
    goTo(y, m, day); level = 'month'; head();
    board.style.opacity = '0'; board.style.visibility = '';
    await frame();
    view.classList.add('see-through'); board.style.opacity = '';
    const layer = !yearLayer.hidden ? yearLayer : yearsLayer;
    const done = await Promise.all([
      anim(layer, [{transform: 'none', opacity: 1, transformOrigin: o}, {opacity: 1, offset: .2}, {transform: `scale(${s})`, opacity: 0, transformOrigin: o}]),
      // The year title and its arrows slide up and tuck under the toolbar.
      anim(view.querySelector('.zoom-head'), [{transform: 'none', opacity: 1}, {transform: 'translateY(-120%)', opacity: 0}], {duration: DURATION * .8}),
      anim(board, [{transform: `scale(${1 / s})`, opacity: 0, transformOrigin: bo}, {opacity: 1, offset: .5}, {transform: 'none', opacity: 1, transformOrigin: bo}]),
    ]);
    view.hidden = true; view.classList.remove('see-through'); yearLayer.hidden = true; yearsLayer.hidden = true; settle(done);
    busy = false;
  }
  // The week view covers the board; leaving it puts the board on the month of that week.
  async function toWeek(day) {
    if (busy || !week) return; busy = true;
    if (level !== 'month') { const m = monthFor(zoomYear); goTo(zoomYear, m); hideOverview(); }
    const c = getCenter(), now = new Date();
    level = 'week'; head(); place();
    week.show(day || (c.y === now.getFullYear() && c.m === now.getMonth() ? dayKey(now) : dayKey(new Date(c.y, c.m, 1, 12))));
    settle(await Promise.all([
      anim(week.view, [{transform: 'scale(.97)', opacity: 0}, {transform: 'none', opacity: 1}], {duration: 260}),
      anim(board, [{transform: 'none', opacity: 1}, {transform: 'scale(1.06)', opacity: 0}], {duration: 260}),
    ]));
    if (level === 'week') board.style.visibility = 'hidden';
    busy = false;
  }
  function leaveWeek() {
    const [y, m] = week.day.split('-').map(Number);
    week.hide(); board.style.visibility = ''; level = 'month'; goTo(y, m - 1); head();
  }
  async function weekToMonth() {
    if (busy) return; busy = true;
    leaveWeek();
    settle([await anim(board, [{transform: 'scale(1.04)', opacity: 0}, {transform: 'none', opacity: 1}], {duration: 260})]);
    busy = false;
  }
  function hideOverview() { view.hidden = true; yearLayer.hidden = true; yearsLayer.hidden = true; board.style.visibility = ''; }
  async function slide(direction) {
    if (busy) return; busy = true;
    const layer = level === 'year' ? yearLayer : yearsLayer, step = level === 'year' ? 1 : 6;
    const out = await anim(layer, [{transform: 'none', opacity: 1}, {transform: `translateX(${-direction * 40}px)`, opacity: 0}], {duration: 150, easing: 'ease-in'});
    zoomYear += direction * step;
    level === 'year' ? drawYear(zoomYear) : drawYears(zoomYear); head();
    const back = anim(layer, [{transform: `translateX(${direction * 40}px)`, opacity: 0}, {transform: 'none', opacity: 1}], {duration: 220});
    settle(out); settle(await back);
    busy = false;
  }

  const zoomOut = () => level === 'week' ? weekToMonth() : level === 'month' ? (access('year') === 'hidden' ? null : toYear(getCenter().y, getCenter())) : level === 'year' && access('years') !== 'hidden' ? toYears(zoomYear) : null;
  const monthFor = y => { const c = getCenter(), now = new Date(); return c.y === y ? c.m : now.getFullYear() === y ? now.getMonth() : 0; };
  function zoomIn() {
    if (level === 'years') return toYear(zoomYear);
    if (level === 'year') return toMonth(zoomYear, monthFor(zoomYear));
    if (level === 'month') return toWeek();
  }
  function setLevel(next) {
    if (busy || next === level || (next !== 'month' && access(next) === 'hidden')) return;
    if (next === 'week') return toWeek();
    if (level === 'week') { if (next === 'month') return weekToMonth(); leaveWeek(); }
    if (next === 'month') return toMonth(zoomYear, monthFor(zoomYear));
    if (next === 'year') return level === 'month' ? toYear(getCenter().y, getCenter()) : toYear(zoomYear);
    if (next === 'years') return toYears(level === 'month' ? getCenter().y : zoomYear);
  }
  function setYear(y) {
    if (level === 'month' || level === 'week' || y === zoomYear || busy) return;
    const direction = Math.sign(y - zoomYear); zoomYear = level === 'years' ? y - direction * 6 : y - direction; slide(direction);
  }

  // ---- clicks ----
  view.addEventListener('click', e => {
    if (view.hasAttribute('data-locked') && !e.target.closest('.zoom-lock')) return;
    const day = e.target.closest('[data-day]');
    if (day) { const [y, m] = day.dataset.day.split('-').map(Number); return toMonth(y, m - 1, day.dataset.day); }
    const month = e.target.closest('[data-go-month]');
    if (month) { const [y, m] = month.dataset.goMonth.split('-').map(Number); return toMonth(y, m); }
    const year = e.target.closest('[data-go-year]');
    if (year) return toYear(Number(year.dataset.goYear));
    if (e.target.closest('[data-zoom-prev]')) slide(-1);
    if (e.target.closest('[data-zoom-next]')) slide(1);
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-view-switch] [data-level]');
    if (b) setLevel(b.dataset.level);
  });
  document.addEventListener('keydown', e => {
    if ((level === 'year' || level === 'years') && e.key === 'Escape' && !document.querySelector('dialog[open]')) zoomIn();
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
    if (level === 'week') week.hide();
    level = 'month'; hideOverview(); head();
  }
  head();
  return {
    get level() { return level; }, head, setLevel, toWeek, zoomOut, zoomIn, reset, setYear,
    toMonth: (y, m) => level === 'month' ? false : (toMonth(y, m), true),
    refresh() { if (level === 'week') week.refresh(); if (level === 'year') drawYear(zoomYear); if (level === 'years') paintCanvases(); },
  };
}
