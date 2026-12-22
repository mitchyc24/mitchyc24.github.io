/* miStarCrafty service worker: makes the app installable and playable offline against the AI.
   Files are served from the cache first and refreshed in the background, so an update shows
   on the next launch. Bump VERSION to drop old caches. */
var VERSION = 'miskirmish-3';
var SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/sprites.js', 'js/engine.js', 'js/ai.js', 'js/ai-worker.js', 'js/net.js', 'js/app.js', 'vendor/peerjs.min.js',
  'fonts/chakra-petch-latin-600-normal.woff2', 'fonts/chakra-petch-latin-700-normal.woff2',
  'fonts/ibm-plex-sans-latin-400-normal.woff2', 'fonts/ibm-plex-sans-latin-600-normal.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icon.svg'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  var fresh = caches.open(VERSION).then(function (cache) {
    return fetch(req).then(function (res) { if (res && res.ok && !url.search) cache.put(req, res.clone()); return res; });
  });
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || fresh; }));
  e.waitUntil(fresh.catch(function () {}));
});
