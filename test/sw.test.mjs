// Der Start der App ohne Netz und bei schwachem Empfang (app/sw.js), mit nachgebautem Netz und Speicher
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const QUELLE = readFileSync(join(import.meta.dirname, '..', 'app', 'sw.js'), 'utf8'),
  ORT = 'https://beispiel.test',
  SCHNELL = 100; // Wartezeiten laufen im Test hundertmal so schnell

// antwort(Pfad) liefert den Text der Datei, null: keine Verbindung, 'hängt': es kommt nie eine Antwort
function starte() {
  const speicher = new Map(),
    handler = {},
    w = { antwort: () => null, gefragt: [], vor: 0 };
  const ctx = createContext({
    ...{ URL, Response, AbortController, location: { origin: ORT }, clearTimeout },
    setTimeout: (f, ms) => setTimeout(f, ms / SCHNELL),
    Date: { now: () => Date.now() + w.vor },
    self: { addEventListener: (n, f) => (handler[n] = f), skipWaiting() {}, clients: { claim() {} } },
    caches: {
      match: async k => speicher.has(k) && new Response(speicher.get(k)),
      open: async () => ({ put: async (k, r) => void speicher.set(k, await r.text()) })
    },
    fetch: (href, { signal }) => {
      const pfad = href.replace(ORT, '');
      w.gefragt.push(pfad);
      const a = w.antwort(pfad);
      return new Promise((ja, nein) => {
        signal.addEventListener('abort', () => nein(new Error('abgebrochen')));
        if (a === null) nein(new TypeError('keine Verbindung'));
        else if (a !== 'hängt') ja(new Response(a));
      });
    }
  });
  runInContext(QUELLE, ctx);
  // Öffnet eine Datei wie der Browser und wartet, bis auch der Speicher fertig ist. Liefert den Text, bei einem Fehler null
  w.hole = async (pfad, mode = 'no-cors') => {
    const l = [];
    let r;
    handler.fetch({
      request: { url: ORT + pfad, method: 'GET', mode },
      respondWith: p => (r = p),
      waitUntil: p => l.push(p)
    });
    const x = await r,
      t = x.type === 'error' ? null : await x.text();
    await Promise.all(l);
    return t;
  };
  w.seite = () => w.hole('/', 'navigate');
  w.speicher = pfad => speicher.get(ORT + pfad);
  return w;
}
// Seite und Skript sind schon einmal aus dem Netz gekommen
async function benutzt() {
  const w = starte();
  w.antwort = p => `alt ${p}`;
  assert.deepEqual([await w.seite(), await w.hole('/js/app.js')], ['alt /', 'alt /js/app.js']);
  w.gefragt.length = 0;
  return w;
}

test('Mit Netz kommt immer die neueste Fassung, ohne Netz die gespeicherte', async () => {
  const w = await benutzt();
  w.antwort = p => `neu ${p}`;
  assert.deepEqual([await w.seite(), await w.hole('/js/app.js')], ['neu /', 'neu /js/app.js']);
  w.antwort = () => null;
  assert.deepEqual([await w.seite(), await w.hole('/js/app.js')], ['neu /', 'neu /js/app.js']);
  assert.equal(await w.hole('/js/fehlt.js'), null);
});
test('Hängt die Verbindung, startet nach kurzer Zeit die gespeicherte Fassung, ohne je Datei neu zu warten', async () => {
  const w = await benutzt(),
    t = Date.now();
  w.antwort = () => 'hängt';
  assert.equal(await w.seite(), 'alt /');
  // Ab jetzt gehört alles zusammen, auch wenn das Netz gerade wiederkommt und es eine neue Fassung gibt
  w.antwort = p => `neu ${p}`;
  assert.equal(await w.hole('/js/app.js'), 'alt /js/app.js');
  assert.ok(Date.now() - t < 1000);
  assert.deepEqual(w.gefragt, ['/']);
  assert.equal(w.speicher('/'), 'alt /', 'nichts Halbes im Speicher');
  // Beim nächsten Öffnen gilt wieder das Netz, auch kurz danach
  assert.deepEqual([await w.seite(), await w.hole('/js/app.js')], ['neu /', 'neu /js/app.js']);
});
test('Später nachgeladene Dateien fragen wieder das Netz', async () => {
  const w = await benutzt();
  w.antwort = () => null;
  assert.equal(await w.seite(), 'alt /');
  w.antwort = p => `neu ${p}`;
  w.vor = 20000;
  assert.equal(await w.hole('/js/app.js'), 'neu /js/app.js');
});
test('Kam die Seite aus dem Netz, warten auch neue Dateien darauf', async () => {
  const w = await benutzt();
  let los;
  w.antwort = p => (p === '/js/neu.js' ? 'hängt' : `neu ${p}`);
  assert.equal(await w.seite(), 'neu /');
  w.hole('/js/neu.js').then(x => (los = x));
  await new Promise(f => setTimeout(f, 200));
  assert.equal(los, undefined, 'ohne gespeicherte Datei gibt es nichts, was früher kommen könnte');
  w.antwort = p => (p === '/js/app.js' ? 'hängt' : `neu ${p}`);
  assert.equal(await w.hole('/js/app.js'), 'alt /js/app.js', 'irgendwann hilft der Speicher');
});
