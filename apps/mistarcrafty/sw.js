/* miStarCrafty service worker: makes the app installable and playable offline against the AI.
   Files are served from the cache first and refreshed in the background, so an update shows
   on the next launch. Bump VERSION to drop old caches.
   The whole site shares one Cache Storage, so this worker only ever touches caches named mistarcrafty-*
   and only answers requests for files inside its own folder. */
var VERSION = 'mistarcrafty-1';
var SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/sprites.js', 'js/maps.js', 'js/engine.js', 'js/ai.js', 'js/ai-worker.js', 'js/net.js',
  'js/board.js', 'js/zoom.js', 'js/view-lowpoly.js', 'js/view-hd.js', 'js/app.js',
  'vendor/peerjs.min.js', 'vendor/three.module.min.js',
  'fonts/chakra-petch-latin-600-normal.woff2', 'fonts/chakra-petch-latin-700-normal.woff2',
  'fonts/ibm-plex-sans-latin-400-normal.woff2', 'fonts/ibm-plex-sans-latin-600-normal.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icon.svg'
];
var HOME = new URL('./', self.location.href).pathname;
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('mistarcrafty-') === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.indexOf(HOME) !== 0) return;
  var cache = caches.open(VERSION);
  var fresh = cache.then(function (c) {
    return fetch(req).then(function (res) { if (res && res.ok && !url.search) c.put(req, res.clone()); return res; });
  });
  e.respondWith(cache.then(function (c) { return c.match(req, { ignoreSearch: true }); }).then(function (hit) { return hit || fresh; }));
  e.waitUntil(fresh.catch(function () {}));
});
