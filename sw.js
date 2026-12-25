// Offline-Unterstützung. Netz zuerst: nach einem Push kommt sofort der neue Stand, der Cache springt nur ohne Verbindung ein.
const CACHE = 'rallye95';
const FILES = [
  './',
  'manifest.webmanifest',
  'css/style.css',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  ...['version', 'base', 'stages', 'track', 'gfx', 'atlas', 'cars', 'audio', 'music', 'input', 'game', 'update', 'ui'].map(
    n => `js/${n}.js`,
  ),
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then(c => c.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  if (e.request.url.includes('?frisch=')) return; // Versionsprüfung muss wirklich ins Netz
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(e.request, { cache: 'no-cache' });
        if (res.ok) await cache.put(e.request, res.clone());
        return res;
      } catch {
        return (await cache.match(e.request, { ignoreSearch: true })) ?? Response.error();
      }
    })(),
  );
});
