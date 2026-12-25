/* Hält die Dateien der App für den Start ohne Netz bereit. Mit Netz gilt immer die neueste Fassung,
   deshalb „no-cache“: GitHub Pages erlaubt sonst zehn Minuten alte Dateien.
   Trainingsdaten laufen nicht hierüber, die liegen in IndexedDB (siehe js/host.js). */
const CACHE = 'app';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(
    fetch(u.href, { cache: 'no-cache' })
      .then(r => {
        if (r.ok) {
          const kopie = r.clone();
          e.waitUntil(caches.open(CACHE).then(c => c.put(u.origin + u.pathname, kopie)));
        }
        return r;
      })
      .catch(async () => (await caches.match(u.origin + u.pathname)) || Response.error())
  );
});
