// Network first, so a new deploy shows up right away; the cache keeps the game playable offline.
// The whole site shares one Cache Storage, so this only touches miorbit-* caches and files in its own folder.
const CACHE = 'miorbit-2';
const HOME = new URL('./', self.location.href).pathname;
const FILES = ['./', 'index.html', 'game.js', 'sim.js', 'bot.js', 'net.js', 'manifest.webmanifest',
  'vendor/three.module.min.js', 'vendor/peerjs.min.js', 'icon.svg', 'icons/icon-maskable-512.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png',
  'fonts/bowlby-one-latin-400-normal.woff2', 'fonts/outfit-latin-wght-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('miorbit-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(HOME)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
