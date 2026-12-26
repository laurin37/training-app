/* Hält die Dateien der App für den Start ohne Netz bereit. Mit Netz gilt immer die neueste Fassung,
   deshalb „no-cache“: GitHub Pages erlaubt sonst zehn Minuten alte Dateien.
   Bei schwachem Empfang, etwa im Kraftraum, hängt eine Anfrage oft lange ohne Antwort. Dann startet die gespeicherte Fassung,
   und zwar ganz: Alte und neue Dateien passen nicht zusammen.
   Trainingsdaten laufen nicht hierüber, die liegen in IndexedDB (siehe js/host.js). */
const CACHE = 'app',
  GEDULD = 4000, // so lange wartet die Seite selbst auf eine Antwort
  DATEI = 15000; // so lange warten ihre Dateien, wenn die Seite aus dem Netz kam
let gespeichert = 0; // bis zu diesem Zeitpunkt gehören alle Dateien zu einer Seite aus dem Speicher
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(hole(e, u));
});
async function hole(e, u) {
  const name = u.origin + u.pathname,
    seite = e.request.mode === 'navigate',
    da = await caches.match(name);
  if (da && !seite && Date.now() < gespeichert) return da;
  const halt = new AbortController(),
    uhr = da && setTimeout(() => halt.abort(), seite ? GEDULD : DATEI);
  try {
    const r = await fetch(u.href, { cache: 'no-cache', signal: halt.signal });
    if (seite) gespeichert = 0;
    if (r.ok) {
      const kopie = r.clone();
      e.waitUntil(caches.open(CACHE).then(c => c.put(name, kopie)));
    }
    return r;
  } catch {
    if (seite && da) gespeichert = Date.now() + 10000;
    return da || Response.error();
  } finally {
    clearTimeout(uhr);
  }
}
