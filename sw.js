// Service worker do Kage: funciona offline (cache primeiro, atualiza em segundo plano).
const CACHE = 'kage-v2';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  "./css/style.css",
  "./js/app.js",
  "./js/core/day.js",
  "./js/core/evaluation.js",
  "./js/core/missions.js",
  "./js/core/progress.js",
  "./js/core/rank.js",
  "./js/core/scale.js",
  "./js/core/scoring.js",
  "./js/core/state.js",
  "./js/core/workouts.js",
  "./js/data/characters.js",
  "./js/data/exercises.json",
  "./js/data/missions.js",
  "./js/data/norms.js",
  "./js/store.js",
  "./js/ui/calibration.js",
  "./js/ui/dom.js",
  "./js/ui/icons.js",
  "./js/ui/missions.js",
  "./js/ui/more.js",
  "./js/ui/status.js",
  "./js/ui/tasks.js",
  "./js/ui/training.js",
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(cached => {
      const net = fetch(e.request).then(res => {
        if (res.ok) caches.open(CACHE).then(c => c.put(e.request, res.clone()));
        return res;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
