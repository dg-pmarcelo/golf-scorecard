// Service worker: makes the app work offline after the first visit.
// Bump CACHE whenever site files change so installed copies pick up the update,
// and list every file the site serves in FILES (tests/unit/sw.test.js checks this).
const CACHE = 'golf-scorecard-v19';
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/styles.css',
  'js/main.js',
  'js/state.js',
  'js/app-state.js',
  'js/domain/rules.js',
  'js/domain/stats.js',
  'js/data/schema.js',
  'js/data/store.js',
  'js/data/export.js',
  'js/ui/dom.js',
  'js/ui/effects.js',
  'js/ui/router.js',
  'js/ui/theme.js',
  'js/ui/views/hole.js',
  'js/ui/views/card.js',
  'js/ui/views/history.js',
  'js/ui/views/settings.js',
  'icon.svg',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

// Network first so updates show up when online; the cache is the offline fallback.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
