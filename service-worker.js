// Calemday as an installed app. Same-origin files are fetched from the network first (so a new
// version shows at once) and kept in a cache for opening without internet. Supabase, the CDN and
// Finik are never cached.
const CACHE = 'calemday-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './assets/app/icon-192.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('calemday-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(fetch(request).then(response => {
    if (response.ok && response.type === 'basic') {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(request, copy));
    }
    return response;
  }).catch(async () => (await caches.match(request, {ignoreSearch: request.mode === 'navigate'}))
    || (request.mode === 'navigate' ? caches.match('./index.html') : Response.error())));
});
