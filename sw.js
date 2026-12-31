// Offline-Unterstützung. Netz zuerst: nach einem Push kommt sofort der neue Stand, der Cache springt nur ohne Verbindung ein.
const CACHE = 'rallye95';
const FILES = [
  './',
  'manifest.webmanifest',
  'css/style.css',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  ...'version base stages track gl dinge tafeln welt cars audio music input game bild update ui'
    .split(' ')
    .map(n => `js/${n}.js`),
];
/* Bilder: rund 3 MB. Sie kommen beim Einrichten nach und nach dazu und dürfen einzeln fehlen */
const FOTOS = [
  ...'asphalt eis erde fels gras matsch moosfels sand sandstein schnee schneefahrbahn schotter waldboden wiese'
    .split(' ')
    .flatMap(n => [n, n + '-n', n + '-r']),
  ...'alpenpass bayerwald duenental kueste polarnacht'.split(' ').flatMap(n => [`tafel-${n}`, `tafel-${n}-a`, `tafel-${n}-n`]),
  'holz',
  'wasser-n',
]
  .map(n => `bilder/${n}.png`)
  .concat('alpenpass bayerwald duenental kueste polarnacht'.split(' ').map(n => `bilder/himmel-${n}.png`));

const fotos = async () => {
  const c = await caches.open(CACHE);
  for (const f of FOTOS) if (!(await c.match(f))) await c.add(f).catch(() => {});
};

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
  if (e.request.mode === 'navigate') e.waitUntil(fotos());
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
