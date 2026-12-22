// Week view in the spirit of TeuxDeux: a column per day, type and press Enter to add, tick to finish,
// drag between days, unfinished tasks move on to today, and a "Someday" list without dates below.
// Three weeks are rendered (previous, current, next); scrolling past the edge of a week shifts the window.
import {key, parse} from './dates.js';
import {eventColors} from './colors.js';
import {t, locale, weekdaysShort} from './i18n.js';
import {loadWeek, commitWeek} from './week-store.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const addDays = (day, n) => { const d = parse(day); d.setDate(d.getDate() + n); return key(d); };
export const mondayOf = day => addDays(day, -((parse(day).getDay() + 6) % 7));
// Unplaced items first (timed by time, then the rest), then items in the order they were typed or dragged.
export function sortDay(items, position) {
  const rank = e => position(e) != null ? 2 : e.start_time ? 0 : 1;
  return [...items].sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? position(a) - position(b) : (a.start_time || '').localeCompare(b.start_time || '')));
}
// A one-off event keeps one mark wherever its date moves; a repeating one has a mark per day.
export function findMark(marks, event, day) {
  const own = marks.filter(m => m.event_id === event.id);
  return own.find(m => m.day === day) || (event.repeat === 'none' ? own[0] : undefined);
}
// Only tasks typed in the week view move on; ordinary calendar events stay on their date.
export const isOverdue = (event, mark, today) => event.repeat === 'none' && !event.start_time && event.date < today && !!mark?.task && !mark.done;

const FOLD_KEY = 'calemday.someday';
// host: user(), events(), dayItems(date), ownCount(date), perDay(), save(event), remove(id), openDay(date, id), upsell(), notice(text)
export function mountWeek({view, host}) {
  const strip = view.querySelector('#week-strip'), title = view.querySelector('#week-title'), note = view.querySelector('#week-note');
  const someday = view.querySelector('#someday'), somedayList = view.querySelector('#someday-list'), somedayForm = view.querySelector('#someday-form');
  let anchor = mondayOf(key(new Date())), data = {marks: [], someday: [], cloud: false}, open = false;
  let drag = null, editing = false, stale = false, rolled = '', queue = Promise.resolve(), programmatic = 0;
  const today = () => key(new Date());
  const narrow = () => matchMedia('(max-width:740px)').matches;
  let folded; try { folded = localStorage.getItem(FOLD_KEY); } catch {}
  folded = folded == null ? narrow() : folded === '1';

  // ---- data ----
  const mark = (e, day) => findMark(data.marks, e, day);
  function setMark(e, day, change) {
    const old = mark(e, day), next = {event_id: e.id, day: old?.day ?? day, done: false, task: false, position: null, ...old, ...change};
    data.marks = data.marks.filter(m => m !== old);
    if (!next.done && !next.task && next.position == null) return {dropMarks: old ? [old] : []};
    data.marks.push(next);
    return {marks: [next]};
  }
  // Screen changes at once; writes go one after another. If one fails, the saved state is read back.
  function write(job) {
    queue = queue.then(job).catch(async error => {
      if (error?.message === 'DAY_LIMIT') host.upsell(); else host.notice(error?.message || t('Не удалось сохранить.'));
      await host.reload().catch(() => {});
    });
    return queue;
  }
  const commit = change => write(() => commitWeek(host.user(), data, change));
  // An event is saved before its marks: if it fails, the marks are not sent either.
  function saveEvent(event, change) {
    const saved = host.save(event);
    write(async () => { await saved(); if (change) await commitWeek(host.user(), data, change); });
  }
  const full = (day, exceptId) => host.ownCount(day, exceptId) >= host.perDay();

  async function sync() {
    if (!open) return;
    const user = host.user(), pending = queue;
    await pending;
    try {
      const next = await loadWeek(user, new Set(host.events().map(e => e.id)));
      if (host.user()?.id !== user?.id) return;
      if (queue !== pending) return sync(); // something was changed meanwhile
      data = next;
    } catch (error) { host.notice(error.message); }
    rollover(); render();
  }
  function rollover() {
    const day = today(), stamp = (host.user()?.id || '') + day;
    if (rolled === stamp) return;
    rolled = stamp;
    let moved = 0;
    for (const e of host.events().filter(e => isOverdue(e, mark(e, e.date), day)).sort((a, b) => a.date.localeCompare(b.date))) {
      if (full(day, e.id)) break;
      saveEvent({...e, date: day}); moved++;
    }
    if (moved) host.notice(t('Невыполненное перенесено на сегодня:') + ' ' + moved);
  }

  // ---- rendering ----
  function itemHtml(e, day, tint) {
    if (e.source === 'supertable') return `<li class="todo todo-st${e.done ? ' done' : ''}"><i aria-hidden="true">${e.kind === 'order' ? '◆' : '₸'}</i><a class="todo-text" href="https://supertable.day/" target="_blank" rel="noopener" title="${t(e.kind === 'order' ? 'Заказ из SuperTable' : 'Платёж из SuperTable')}">${esc(e.title)}${e.amount ? ` <time>${e.amount.toLocaleString(locale)}</time>` : ''}</a></li>`;
    const done = !!mark(e, day)?.done;
    return `<li class="todo${done ? ' done' : ''}" data-id="${esc(e.id)}" style="--tint:${tint.bg};--tint-ink:${tint.ink}"><button type="button" class="todo-check" role="checkbox" aria-checked="${done}" aria-label="${t('Готово')}: ${esc(e.title)}"></button><button type="button" class="todo-text" data-open>${e.start_time ? `<time>${esc(e.start_time.slice(0, 5))}</time> ` : ''}${esc(e.title)}${e.repeat !== 'none' ? ` <span class="todo-repeat" title="${t('Повторяется')}">↻</span>` : ''}</button></li>`;
  }
  function dayHtml(day) {
    const d = parse(day), wd = d.getDay(), items = host.dayItems(day), colors = eventColors(items, day), now = today();
    const st = items.filter(e => e.source === 'supertable'), own = sortDay(items.filter(e => e.source !== 'supertable'), e => mark(e, day)?.position);
    const cls = ['week-day', day === now && 'today', day < now && 'past', (wd === 0 || wd === 6) && 'weekend', mondayOf(day) !== anchor && 'side'].filter(Boolean).join(' ');
    const name = d.toLocaleDateString(locale, {weekday: 'long'}), date = d.toLocaleDateString(locale, {day: 'numeric', month: 'long'});
    return `<section class="${cls}" data-week-date="${day}" aria-label="${name}, ${date}"><button type="button" class="week-day-head" data-open-day title="${t('Открыть день')}"><b>${name}</b><small>${date}</small></button><div class="week-scroll"><ul class="week-list">${st.concat(own).map(e => itemHtml(e, day, colors.get(e.id))).join('')}</ul><form class="week-add"><input maxlength="200" autocomplete="off" enterkeyhint="done" placeholder="+" aria-label="${t('Новое дело')}: ${name}, ${date}"></form><div class="week-rest" data-focus-add></div></div></section>`;
  }
  function render() {
    if (!open) return;
    if (drag || editing) { stale = true; return; }
    stale = false;
    // Half-typed text, the cursor and scroll positions survive a repaint.
    const active = view.contains(document.activeElement) && document.activeElement.closest('.week-add input') ? document.activeElement : null;
    const focus = active && {day: active.closest('[data-week-date]').dataset.weekDate, at: active.selectionStart};
    const drafts = new Map(), scrolls = new Map();
    strip.querySelectorAll('[data-week-date]').forEach(c => { const v = c.querySelector('.week-add input').value; if (v) drafts.set(c.dataset.weekDate, v); const y = c.querySelector('.week-scroll').scrollTop; if (y) scrolls.set(c.dataset.weekDate, y); });
    const left = strip.scrollLeft;
    strip.innerHTML = Array.from({length: 21}, (_, i) => dayHtml(addDays(anchor, i - 7))).join('');
    strip.scrollLeft = left;
    for (const [day, v] of drafts) { const input = column(day)?.querySelector('.week-add input'); if (input) input.value = v; }
    for (const [day, y] of scrolls) { const box = column(day)?.querySelector('.week-scroll'); if (box) box.scrollTop = y; }
    if (focus) { const input = column(focus.day)?.querySelector('.week-add input'); if (input) { input.focus({preventScroll: true}); input.setSelectionRange(focus.at, focus.at); } }
    const from = parse(anchor), to = parse(addDays(anchor, 6));
    title.textContent = new Intl.DateTimeFormat(locale, {day: 'numeric', month: 'long', year: 'numeric'}).formatRange(from, to).replace(/\s*г\.$/, '');
    note.hidden = !host.user() || data.cloud;
    renderSomeday(); host.weekChanged(from.getFullYear());
  }
  function renderSomeday() {
    const items = [...data.someday].sort((a, b) => a.position - b.position);
    someday.classList.toggle('folded', folded);
    someday.querySelector('#someday-toggle').setAttribute('aria-expanded', String(!folded));
    someday.querySelector('#someday-count').textContent = items.filter(i => !i.done).length || '';
    somedayList.innerHTML = items.map(i => `<li class="todo${i.done ? ' done' : ''}" data-someday="${esc(i.id)}"><button type="button" class="todo-check" role="checkbox" aria-checked="${!!i.done}" aria-label="${t('Готово')}: ${esc(i.title)}"></button><button type="button" class="todo-text" data-edit>${esc(i.title)}</button><button type="button" class="todo-remove" aria-label="${t('Удалить')}: ${esc(i.title)}">×</button></li>`).join('');
  }
  const column = day => strip.querySelector(`[data-week-date="${day}"]`);

  // ---- horizontal position ----
  // Desktop: the week stands in the middle with a strip of the neighbour weeks at both sides. Phone: one day.
  function offsetFor(day) {
    const first = narrow() ? column(day) : column(mondayOf(day)), last = narrow() ? first : column(addDays(mondayOf(day), 6));
    if (!first || !last) return 0;
    return (first.offsetLeft + last.offsetLeft + last.offsetWidth - strip.clientWidth) / 2;
  }
  let shown = today(); // the day (phone) or a day of the week (desktop) in the middle
  function place(day = shown, smooth = false) {
    shown = day; programmatic = smooth ? 0 : performance.now();
    strip.scrollTo({left: offsetFor(day), behavior: smooth && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 'smooth' : 'instant'});
  }
  function goTo(day) { anchor = mondayOf(day); render(); place(day); }
  function step(direction) {
    if (drag) return;
    const day = addDays(narrow() ? shown : anchor, direction * 7);
    if (narrow()) goTo(day); else place(day, true);
  }
  // After scrolling stops, the window of three weeks is moved so there is always a week on both sides.
  let idle;
  function settle() {
    if (!open || drag || editing || !strip.clientWidth) return;
    const middle = strip.scrollLeft + strip.clientWidth / 2;
    const nearest = [...strip.children].reduce((a, b) => Math.abs(b.offsetLeft + b.offsetWidth / 2 - middle) < Math.abs(a.offsetLeft + a.offsetWidth / 2 - middle) ? b : a);
    shown = nearest.dataset.weekDate;
    const week = mondayOf(shown);
    if (week === anchor) return;
    const before = nearest.offsetLeft - strip.scrollLeft;
    anchor = week; render();
    strip.scrollLeft = column(shown).offsetLeft - before;
  }
  strip.addEventListener('scroll', () => { clearTimeout(idle); if (performance.now() - programmatic > 80) idle = setTimeout(settle, 140); }, {passive: true});
  new ResizeObserver(() => { if (open && !drag) place(); }).observe(strip);

  // ---- adding, ticking, editing ----
  function newEvent(title, day, notes = '') {
    return {id: crypto.randomUUID(), title, date: day, start_time: null, end_time: null, repeat: 'none', until: null, color: ['amber', 'rose', 'blue', 'lilac'][crypto.getRandomValues(new Uint32Array(1))[0] % 4], notes};
  }
  function add(title, day, notes, position = Date.now()) {
    const event = newEvent(title, day, notes);
    saveEvent(event, setMark(event, day, {task: true, position}));
    return event;
  }
  strip.addEventListener('submit', e => {
    e.preventDefault();
    const input = e.target.querySelector('input'), day = e.target.closest('[data-week-date]').dataset.weekDate, title = input.value.trim();
    if (!title) return;
    if (full(day)) { host.upsell(); return; }
    input.value = ''; add(title, day); render();
    column(day)?.querySelector('.week-add input').scrollIntoView({block: 'nearest', inline: 'nearest'});
  });
  strip.addEventListener('click', e => {
    const col = e.target.closest('[data-week-date]'); if (!col) return;
    const day = col.dataset.weekDate, id = e.target.closest('[data-id]')?.dataset.id;
    if (e.target.closest('.todo-check')) {
      const event = host.events().find(x => x.id === id); if (!event) return;
      commit(setMark(event, day, {done: !mark(event, day)?.done})); render();
      column(day)?.querySelector(`[data-id="${CSS.escape(id)}"] .todo-check`)?.focus({preventScroll: true});
    } else if (e.target.closest('[data-open]')) host.openDay(day, id);
    else if (e.target.closest('[data-open-day]')) host.openDay(day);
    else if (e.target.closest('[data-focus-add]')) col.querySelector('.week-add input').focus();
  });
  somedayForm.addEventListener('submit', e => {
    e.preventDefault();
    const input = somedayForm.querySelector('input'), title = input.value.trim(); if (!title) return;
    input.value = '';
    const item = {id: crypto.randomUUID(), title, notes: '', done: false, position: Date.now()};
    data.someday.push(item); commit({someday: [item]}); renderSomeday();
    somedayList.scrollTop = somedayList.scrollHeight;
  });
  somedayList.addEventListener('click', e => {
    const li = e.target.closest('[data-someday]'), item = li && data.someday.find(i => i.id === li.dataset.someday); if (!item) return;
    if (e.target.closest('.todo-check')) {
      item.done = !item.done; commit({someday: [item]}); renderSomeday();
      somedayList.querySelector(`[data-someday="${CSS.escape(item.id)}"] .todo-check`)?.focus({preventScroll: true});
    } else if (e.target.closest('.todo-remove')) removeSomeday(item);
    else if (e.target.closest('[data-edit]')) rename(li, item);
  });
  function removeSomeday(item) { data.someday = data.someday.filter(i => i !== item); commit({dropSomeday: [item.id]}); renderSomeday(); }
  function rename(li, item) {
    editing = true;
    const input = Object.assign(document.createElement('input'), {className: 'todo-edit', value: item.title, maxLength: 200});
    input.setAttribute('aria-label', t('Название'));
    li.querySelector('.todo-text').replaceWith(input); input.focus();
    let closed = false;
    const finish = keep => {
      if (closed) return; closed = true; editing = false;
      const title = input.value.trim();
      if (keep && title && title !== item.title) { item.title = title; commit({someday: [item]}); }
      renderSomeday(); if (stale) render();
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') { e.stopPropagation(); finish(false); } });
    input.addEventListener('blur', () => finish(true));
  }
  someday.querySelector('#someday-toggle').onclick = () => { folded = !folded; try { localStorage.setItem(FOLD_KEY, folded ? '1' : '0'); } catch {} renderSomeday(); };
  view.addEventListener('click', e => { const b = e.target.closest('[data-week-step]'); if (b) step(Number(b.dataset.weekStep)); });

  // ---- dragging: mouse at once, finger after a long press ----
  let press = null, suppressClick = false;
  view.addEventListener('pointerdown', e => {
    suppressClick = false;
    const li = e.target.closest('.todo[data-id],.todo[data-someday]');
    if (!li || e.button || press || editing) return;
    press = {li, x: e.clientX, y: e.clientY, pointer: e.pointerId, touch: e.pointerType !== 'mouse'};
    if (press.touch) press.timer = setTimeout(() => { if (press) begin(press.x, press.y); }, 350);
  });
  function begin(x, y) {
    const li = press.li; if (!li.isConnected) { press = null; return; }
    const r = li.getBoundingClientRect(), ghost = li.cloneNode(true), line = document.createElement('li');
    ghost.classList.add('todo-ghost'); ghost.style.width = r.width + 'px'; ghost.style.setProperty('--dx', press.x - r.left + 'px');
    line.className = 'todo-line';
    document.body.append(ghost); li.classList.add('dragging'); view.classList.add('is-dragging');
    drag = {li, ghost, line, dx: press.x - r.left, dy: press.y - r.top, x, y, id: li.dataset.id, somedayId: li.dataset.someday, from: li.closest('[data-week-date]')?.dataset.weekDate};
    if (press.touch) navigator.vibrate?.(12);
    follow(x, y); edge();
  }
  function follow(x, y) {
    drag.x = x; drag.y = y;
    drag.ghost.style.transform = `translate(${x - drag.dx}px,${y - drag.dy}px) rotate(1.2deg)`;
    const under = document.elementFromPoint(x, y), zone = under?.closest('[data-week-date],#someday');
    drag.zone = zone && view.contains(zone) ? zone : null;
    view.querySelectorAll('.drop-target').forEach(c => { if (c !== drag.zone) c.classList.remove('drop-target'); });
    if (!drag.zone) { drag.line.remove(); return; }
    drag.zone.classList.add('drop-target');
    const inSomeday = drag.zone === someday, list = inSomeday ? somedayList : drag.zone.querySelector('.week-list');
    const before = [...list.querySelectorAll('.todo[data-id],.todo[data-someday]')].filter(l => l !== drag.li).find(l => {
      const r = l.getBoundingClientRect();
      return inSomeday ? y < r.top || (y <= r.bottom && x < r.left + r.width / 2) : y < r.top + r.height / 2;
    });
    list.insertBefore(drag.line, before || null);
  }
  // On a phone holding a task at the screen edge turns to the next day.
  function edge() {
    if (!drag) return;
    if (narrow()) {
      const r = strip.getBoundingClientRect(), dir = drag.x > r.right - 36 ? 1 : drag.x < r.left + 36 ? -1 : 0;
      if (dir) { strip.scrollLeft += dir * 7; follow(drag.x, drag.y); }
    }
    requestAnimationFrame(edge);
  }
  addEventListener('pointermove', e => {
    if (!press || e.pointerId !== press.pointer) return;
    if (drag) { follow(e.clientX, e.clientY); return; }
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 6) return;
    if (press.touch) { clearTimeout(press.timer); press = null; } else begin(e.clientX, e.clientY);
  });
  view.addEventListener('touchmove', e => { if (drag) e.preventDefault(); }, {passive: false});
  view.addEventListener('contextmenu', e => { if (drag || press?.touch) e.preventDefault(); });
  view.addEventListener('dragstart', e => e.preventDefault());
  view.addEventListener('click', e => { if (suppressClick) { suppressClick = false; e.preventDefault(); e.stopPropagation(); } }, true);
  function finishDrag(apply) {
    if (press) clearTimeout(press.timer); press = null;
    if (!drag) return;
    const d = drag, dropped = apply && d.zone && d.line.isConnected;
    const order = dropped ? [...d.line.parentNode.children].filter(l => l !== d.li && (l === d.line || l.dataset.id || l.dataset.someday)) : [];
    drag = null; suppressClick = true;
    d.ghost.remove(); d.li.classList.remove('dragging'); view.classList.remove('is-dragging');
    view.querySelectorAll('.drop-target').forEach(c => c.classList.remove('drop-target'));
    if (dropped) drop(d, order.map(l => l === d.line ? null : l.dataset.id || l.dataset.someday));
    d.line.remove(); render();
    clearTimeout(idle); idle = setTimeout(settle, 200);
  }
  addEventListener('pointerup', e => { if (press?.pointer === e.pointerId) finishDrag(true); });
  addEventListener('pointercancel', e => { if (press?.pointer === e.pointerId) finishDrag(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && drag) { e.stopImmediatePropagation(); finishDrag(false); } }, true);

  // order: ids of the target list in the new order, null stands for the dragged item.
  function drop(d, order) {
    const day = d.zone.dataset?.weekDate, event = d.id && host.events().find(e => e.id === d.id), item = d.somedayId && data.someday.find(i => i.id === d.somedayId);
    if (d.zone === someday) {
      let target = item;
      if (event) {
        if (event.repeat !== 'none') { host.notice(t('Повторяющееся событие переносится целиком: откройте его и измените дату.')); return; }
        target = {id: crypto.randomUUID(), title: event.title, notes: event.notes || '', done: !!mark(event, d.from)?.done, position: 0};
        data.someday.push(target);
      }
      if (!target) return;
      const changed = order.map((id, i) => { const row = id ? data.someday.find(x => x.id === id) : target; row.position = i; return row; });
      // The Someday copy is saved before the event goes, so a failed request cannot lose the task.
      if (event) {
        data.marks = data.marks.filter(m => m.event_id !== event.id);
        const removed = host.remove(event.id);
        write(async () => { await commitWeek(host.user(), data, {someday: changed}); await removed(); });
      } else commit({someday: changed});
      return;
    }
    let moved = event, save = null;
    if (item) {
      if (full(day)) { host.upsell(); return; }
      moved = newEvent(item.title, day, item.notes || '');
      data.someday = data.someday.filter(i => i !== item);
      setMark(moved, day, {task: true, done: item.done}); save = {dropSomeday: [item.id]};
    } else if (event && day !== d.from) {
      if (event.repeat !== 'none') { host.notice(t('Повторяющееся событие переносится целиком: откройте его и измените дату.')); return; }
      if (full(day, event.id)) { host.upsell(); return; }
      moved = {...event, date: day}; save = {};
    }
    if (!moved) return;
    const marks = order.flatMap((id, i) => { const e = id ? host.events().find(x => x.id === id) : moved; return e ? setMark(e, day, {position: i}).marks : []; });
    if (save) saveEvent(moved, {...save, marks}); else commit({marks});
  }

  return {
    show(day) { open = true; view.hidden = false; goTo(day); return sync(); },
    hide() { finishDrag(false); open = false; view.hidden = true; },
    refresh: sync, goTo, step, place,
    tick() { if (open && column(today()) && !column(today()).classList.contains('today')) { rollover(); render(); } },
    get day() { const now = today(); return mondayOf(now) === anchor ? now : narrow() ? shown : anchor; },
    get year() { return parse(anchor).getFullYear(); },
  };
}
