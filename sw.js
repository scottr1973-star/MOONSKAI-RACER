const CACHE = 'moonskai-racer-v2-8';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/moonskai_logo.jpg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/asphalt_pbr.jpg',
  './assets/terrain_rock_pbr.jpg',
  './src/main.mjs',
  './src/track.mjs',
  './src/vehicles.mjs',
  './src/textures.mjs',
  './src/audio.mjs'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then(cached => cached || fetch(event.request).then(res => {
      if (res.ok && new URL(event.request.url).origin === location.origin) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(event.request, copy));
      }
      return res;
    }).catch(() => cached))
  );
});
