// Calemday plans and what each one opens. The server enforces the daily event limit;
// themes and overview levels are switched here.
export const TIERS = {
  free:     {themes: ['calm', 'light'], perDay: 3, year: 'locked', years: 'hidden'},
  calemday: {themes: ['calm', 'green', 'light', 'dark'], perDay: Infinity, year: 'open', years: 'locked'},
  bundle:   {themes: null, perDay: Infinity, year: 'open', years: 'open'}, // null: every theme
};
export const PRICES = {calemday: 1194, bundle: 2300}; // som; must match calemday.finik_orders
export const TERMS = {calemday: 6, bundle: 12}; // months
// Bundle saving: a year of Calemday (2 × 1194) plus a year of SuperTable (1999, SuperTable's 12-month Finik price) minus 2300.
export const BUNDLE_SAVING = 2 * 1194 + 1999 - 2300;
export const ORDER = ['free', 'calemday', 'bundle'];
const KEY = 'calemday.plan';
let current = (() => { try { const v = localStorage.getItem(KEY); return v in TIERS ? v : 'free'; } catch { return 'free'; } })();
let until = null;
export const plan = () => current;
export const planUntil = () => until;
export const features = () => TIERS[current];
export const themeAllowed = id => { const list = TIERS[current].themes; return !list || list.includes(id); };
// The cheapest plan that opens a theme.
export const themeTier = id => ORDER.find(p => { const l = TIERS[p].themes; return !l || l.includes(id); });
export function setPlan(next, validUntil = null) {
  if (!(next in TIERS)) next = 'free';
  until = validUntil; const changed = next !== current; current = next;
  try { localStorage.setItem(KEY, next); } catch {}
  document.documentElement.dataset.plan = next;
  if (changed) dispatchEvent(new CustomEvent('calemday:plan', {detail: next}));
}
if (globalThis.document) document.documentElement.dataset.plan = current;
