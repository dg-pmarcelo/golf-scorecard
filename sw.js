// Bump CACHE when deploying changes so installed copies pick up new files.
var CACHE = 'golf-scorecard-v16';
var FILES = [
  './', 'index.html', 'app.js', 'manifest.webmanifest',
  'js/domain/rules.js', 'js/domain/stats.js',
  'js/data/export.js', 'js/data/schema.js', 'js/data/store.js',
  'icon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});

// Network first so updates show up when online; cache is the offline fallback.
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      return res;
    }).catch(function () { return caches.match(e.request); })
  );
});
