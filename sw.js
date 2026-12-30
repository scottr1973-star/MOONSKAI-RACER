const CACHE = 'moonskai-apex-v1-0-moonstone-native';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/moonskai_logo.jpg',
  './src/main.mjs',
  './src/track.mjs',
  './src/vehicles.mjs',
  './src/textures.mjs',
  './src/audio.mjs'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
