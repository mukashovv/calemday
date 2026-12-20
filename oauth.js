// Consent page for AI apps (MCP clients) that ask to manage Calemday events.
// Supabase Auth's OAuth 2.1 server redirects here with ?authorization_id=…; the user signs in with the
// SuperTable email and password (or is already signed in via the shared cookie), then approves or denies.
// Uses Supabase Auth's REST endpoints directly because the pinned SDK (2.49.8) predates auth.oauth.*.
import { config } from './config.js';
import * as store from './store.js';
import { t, applyStatic, lang } from './i18n.js';

const $ = s => document.querySelector(s);
const id = new URLSearchParams(location.search).get('authorization_id');
const show = (el, on = true) => { $(el).hidden = !on; };
const fail = m => { $('#auth-error').textContent = t(m); };

async function authApi(path, init = {}) {
  const s = await store.session();
  const r = await fetch(`${config.supabaseUrl}/auth/v1${path}`, { ...init, headers: { apikey: config.supabasePublishableKey, Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json' } });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(data.msg || data.message || data.error_description || 'Не удалось связаться с сервером входа.');
  return data;
}
function go(url) {
  // Supabase returns the client's registered redirect URI (https, localhost, or an app scheme like cursor://).
  const u = new URL(url);
  if (['javascript:', 'data:', 'vbscript:', 'blob:', 'file:'].includes(u.protocol)) throw Error('Bad redirect');
  location.assign(u.href);
}

async function load() {
  show('#auth-form', false); show('#consent', false); show('#client-name', false); fail('');
  if (!id) { $('#lead').textContent = t('Ссылка неполная. Начните подключение заново в вашем ИИ-приложении.'); return; }
  let s = null;
  try { s = store.hasStoredSession() ? await store.session() : null; } catch {}
  if (!s) { $('#lead').textContent = t('Войдите почтой и паролем от SuperTable, чтобы разрешить доступ.'); show('#auth-form'); $('#login-email').focus(); return; }
  $('#lead').textContent = t('Загрузка…');
  const details = await authApi(`/oauth/authorizations/${encodeURIComponent(id)}`);
  if (details.redirect_url && !details.authorization_id) { go(details.redirect_url); return; } // already approved earlier
  const name = details.client?.name || details.client?.client_name || t('ИИ-приложение');
  $('#client-name').textContent = name;
  let to = '';
  try { to = new URL(details.redirect_uri).host; } catch {}
  $('#client-to').textContent = to ? t('После ответа вы вернётесь на') + ' ' + to : '';
  $('#lead').textContent = t('просит доступ к календарю аккаунта') + ' ' + (s.user?.email || '');
  show('#client-name'); show('#consent');
  $('#approve').focus();
}
async function decide(action, button) {
  if (button.disabled) return;
  $('#approve').disabled = $('#deny').disabled = true; fail('');
  try { go((await authApi(`/oauth/authorizations/${encodeURIComponent(id)}/consent`, { method: 'POST', body: JSON.stringify({ action }) })).redirect_url); }
  catch (e) { fail(e.message); $('#approve').disabled = $('#deny').disabled = false; }
}
$('#approve').onclick = e => decide('approve', e.currentTarget);
$('#deny').onclick = e => decide('deny', e.currentTarget);
$('#auth-form').onsubmit = async e => {
  e.preventDefault(); const f = e.currentTarget, b = $('#login-submit'); if (b.disabled) return;
  b.disabled = true; fail('');
  try { await store.login(f.elements.email.value.trim(), f.elements.password.value); f.reset(); await load(); }
  catch (error) { fail(/invalid login/i.test(error?.message || '') ? 'Проверьте адрес почты и пароль.' : error.message || 'Не удалось войти.'); }
  finally { b.disabled = false; }
};
// The consent buttons must not work inside someone else's frame (GitHub Pages cannot send frame headers).
if (top !== self) { document.body.textContent = ''; throw Error('framed'); }
document.documentElement.lang = lang;
applyStatic();
load().catch(e => fail(e.message));
