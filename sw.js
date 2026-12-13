/* Zebranada service worker — makes the game installable and offline-capable.
   Strategy: network-first for the page itself (so new pushes show up immediately
   when online), cache-first for static assets, cache-on-use for cross-origin
   libraries (Firebase SDK, fonts) so the shell still loads offline.
   Bump CACHE when the asset list changes to purge old caches. */
const CACHE = 'zebranada-v1';
const CORE = ['./', './index.html', './manifest.webmanifest',
  './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()).catch(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === location.origin;
  const isDoc = req.mode === 'navigate' || (sameOrigin && url.pathname.endsWith('index.html'));
  if (isDoc) {                    // network-first: always get the latest game when online
    e.respondWith(fetch(req).then(r => {
      const cp = r.clone(); caches.open(CACHE).then(c => c.put('./index.html', cp));
      return r;
    }).catch(() => caches.match('./index.html').then(r => r || caches.match('./'))));
    return;
  }
  if (sameOrigin) {               // static assets: cache-first
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => {
      if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); }
      return res;
    })));
    return;
  }
  // cross-origin (Firebase SDK, Google Fonts): use cache if present, else fetch and store
  e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => {
    const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)).catch(() => {});
    return res;
  }).catch(() => r)));
});
