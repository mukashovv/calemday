// "Install Calemday as an app": a quiet card offered once in a while, plus a permanent item in the account page.
// Chrome, Edge and Android use the browser's own install prompt; iPhone and iPad get the Share → Add to Home Screen steps.
import {t} from './i18n.js';
const KEY = 'calemday.install.dismissed', WAIT = 14 * 864e5; // ask again two weeks after "Не сейчас"
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ios = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
let prompt = null;

export function registerApp() {
  if (!('serviceWorker' in navigator) || !isSecureContext) return;
  addEventListener('load', () => navigator.serviceWorker.register('./service-worker.js').catch(() => {}));
}
export const canInstall = () => !standalone() && (!!prompt || ios());

function steps() {
  const share = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" style="vertical-align:-3px"><path d="M12 15V2m-4 4 4-4 4 4M7 9H4v12h16V9h-3"/></svg>';
  if (ios()) return t('Нажмите {share} «Поделиться», затем «На экран «Домой»» и «Добавить».').replace('{share}', share);
  return t('Откройте меню браузера и выберите «Установить приложение» или «Добавить на главный экран».');
}
export async function install() {
  if (prompt) { const p = prompt; prompt = null; p.prompt(); try { await p.userChoice; } catch {} hideCard(); paint(); return; }
  const card = document.querySelector('#install-card');
  card.querySelector('.install-text').innerHTML = steps();
  card.querySelector('[data-install]').hidden = true;
  card.hidden = false;
}
function hideCard() { const c = document.querySelector('#install-card'); if (c) c.hidden = true; }
function paint() { document.querySelectorAll('[data-install-item]').forEach(el => { el.hidden = !canInstall(); }); }
// The card shows on its own only in the calendar, after a while, and not again soon after "Не сейчас".
export function offerLater(ready) {
  let dismissed = 0; try { dismissed = Number(localStorage.getItem(KEY)) || 0; } catch {}
  if (Date.now() - dismissed < WAIT) return;
  setTimeout(() => {
    if (!canInstall() || !ready()) return;
    const card = document.querySelector('#install-card');
    card.querySelector('.install-text').textContent = ios() ? t('Добавьте Calemday на экран «Домой»: открывается как приложение, со своей иконкой.') : t('Установите Calemday как приложение: своя иконка и отдельное окно.');
    card.querySelector('[data-install]').hidden = false;
    card.hidden = false;
  }, 20000);
}
export function mountInstall() {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; paint(); });
  addEventListener('appinstalled', () => { prompt = null; hideCard(); paint(); });
  document.addEventListener('click', e => {
    if (e.target.closest('[data-install]')) install();
    if (e.target.closest('[data-install-close]')) { try { localStorage.setItem(KEY, String(Date.now())); } catch {} hideCard(); }
  });
  paint();
}
