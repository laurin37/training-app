// Tages-Check vom Klick bis zum Commit: Änderungen kurz nacheinander ergeben einen Commit,
// und nichts geht verloren, wenn die App sofort zugeht oder das Netz fehlt.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { GH, T as KERN } from '../scripts/lib/daten.mjs';
import { ghLokal } from '../scripts/lib/ghlokal.mjs';

const TAG = '2027-01-01',
  js = f => readFileSync(join(import.meta.dirname, '../app/js', f), 'utf8'),
  warte = ms => new Promise(r => setTimeout(r, ms)),
  // So lange, wie der Browser braucht, um einen Klick zu verarbeiten; kein Zeitgeber der App ist bis dahin abgelaufen
  klickFertig = () => new Promise(r => setImmediate(r));
async function bis(f) {
  for (let i = 0; i < 400; i++) {
    if (f()) return;
    await warte(5);
  }
  assert.fail('Zeit abgelaufen: ' + f);
}

function welt() {
  const dir = mkdtempSync(join(tmpdir(), 'sammeln-')),
    geraet = new Map(), // überlebt das Schließen der App
    w = { netz: true };
  mkdirSync(join(dir, 'config'));
  writeFileSync(join(dir, 'config/main.json'), GH.format({ kg: 70 }));
  const gh = ghLokal({ dir });
  w.commits = () => gh.commits.size;
  w.tag = () => {
    const p = join(dir, `day/${TAG}.json`);
    if (!existsSync(p)) return null;
    const o = JSON.parse(readFileSync(p, 'utf8'));
    delete o.at;
    return o;
  };
  w.lege = (p, o) => {
    mkdirSync(join(dir, p.split('/')[0]), { recursive: true });
    writeFileSync(join(dir, p + '.json'), GH.format(o));
  };

  // Öffnet die App mit store.js und day.js auf dem echten Speicher aus gh.js
  w.oeffnen = async (extra = {}) => {
    const app = { zu: false, zuBei: null };
    const fetch = async (url, o) => {
      if (app.zu) return new Promise(() => {}); // geschlossen: keine Antwort kommt mehr an
      if (!w.netz) throw new TypeError('offline');
      const u = new URL(url),
        pfad = u.pathname.replace('/repos/a/b', '') + u.search,
        treffer = app.zuBei && o.method + ' ' + pfad === app.zuBei.ruf;
      if (treffer && !app.zuBei.nach) {
        app.schliessen();
        return new Promise(() => {});
      }
      const [code, r] = await gh.antwort(o.method, pfad, '', o.body ? JSON.parse(o.body) : null);
      if (treffer) {
        app.schliessen();
        return new Promise(() => {});
      }
      return { ok: code < 300, status: code, json: async () => r, text: async () => r };
    };
    const cache = {
      alle: async () => new Map(structuredClone([...geraet])),
      set: async (k, v) => {
        if (app.zu) return;
        geraet.set(k, structuredClone(v)); // angestoßen ist gesichert, die Bestätigung dauert wie bei IndexedDB
        await warte(extra.traege || 0);
      },
      del: async (k, wenn) => void (app.zu || (wenn && !wenn(geraet.get(k))) || geraet.delete(k))
    };
    const d = (app.daten = new GH.Daten({ repo: 'a/b', token: 'x', fetch, cache, pause: 60, ...extra }));
    app.schliessen = () => {
      app.zu = true;
      clearTimeout(d.uhr);
    };
    await d.start();

    const T = {
      D: { today: () => TAG },
      $: () => null,
      feldZahl: e => KERN.zahl(e.value, +e.dataset.von, +e.dataset.bis),
      ACT: {},
      toast() {},
      host: { err: () => '' }
    };
    const ctx = vm.createContext({ window: { T }, GH, console, setTimeout, clearTimeout });
    vm.runInContext(js('store.js'), ctx);
    vm.runInContext(js('day.js'), ctx);
    T.S.db = { doc: p => ({ set: o => d.schreiben(p + '.json', o) }) };
    for (const [id, o] of d.ordner('day')) T.S.day.set(id, { id, ...o });
    const felder = [
      { type: 'radio', value: '2', checked: false, dataset: { k: 'legs' } },
      { type: 'text', value: '', dataset: { k: 'sleep', von: '0', bis: '14' } },
      { type: 'radio', value: '0', checked: false, dataset: { k: 'stomach' } },
      { type: 'textarea', value: '', dataset: { k: 'note' } }
    ];
    app.eingeben = (k, v) => {
      const e = felder.find(x => x.dataset.k === k);
      if (e.type === 'radio') e.checked = true;
      else e.value = v;
      T.saveCheck({ dataset: { check: TAG } }, e);
    };
    return app;
  };
  return w;
}
const ALLES = { date: TAG, legs: 2, sleep: 7.5, stomach: 0, note: 'müde' },
  ausfuellen = async (a, abstand = 0) => {
    for (const [k, v] of [['legs'], ['sleep', '7,5'], ['stomach'], ['note', 'müde']]) {
      a.eingeben(k, v);
      if (abstand) await warte(abstand);
    }
  };

test('Voreinstellung: 10 Sekunden sammeln, höchstens 60', () => {
  const d = new GH.Daten({ repo: 'a/b', token: 'x' });
  assert.equal(d.pause, 10000);
  assert.equal(d.hoechstens, 60000);
});

test('Ein ganzer Tages-Check ergibt genau einen Commit, auch wenn die App zwischendurch nachsieht', async () => {
  const w = welt(),
    a = await w.oeffnen({ pause: 300 });
  await a.daten.abgleich();
  const vorher = w.commits();
  a.eingeben('legs');
  await warte(20);
  await a.daten.abgleich(false); // der Abruf jede Minute
  assert.equal(w.commits(), vorher, 'Abruf unterbricht die Sammlung nicht');
  assert.equal(a.daten.stand.st, 'busy', 'noch nicht als gespeichert gemeldet');
  await ausfuellen(a, 20);
  await bis(() => a.daten.stand.st === 'ok');
  assert.equal(w.commits(), vorher + 1);
  assert.deepEqual(w.tag(), ALLES);
  a.eingeben('note', 'müde'); // Feld verlassen, ohne etwas zu ändern
  await klickFertig();
  assert.equal(a.daten.offen.size, 0);
});

test('Wer immer weiter ändert, wartet nicht endlos auf den Commit', async () => {
  const w = welt(),
    a = await w.oeffnen({ pause: 400, hoechstens: 500 });
  await a.daten.abgleich();
  const vorher = w.commits();
  for (let i = 0; i < 40 && w.commits() === vorher; i++) {
    a.eingeben('note', 'Text ' + i);
    await warte(50);
  }
  assert.ok(w.commits() > vorher);
  a.schliessen();
});

test('App sofort nach der letzten Eingabe geschlossen: alles kommt beim nächsten Öffnen an', async () => {
  const w = welt(),
    a = await w.oeffnen();
  await a.daten.abgleich();
  const vorher = w.commits();
  await ausfuellen(a);
  await klickFertig();
  a.schliessen();
  await warte(100);
  assert.equal(w.commits(), vorher);
  const b = await w.oeffnen();
  assert.equal(b.daten.ordner('day').get(TAG).note, 'müde', 'sofort wieder sichtbar');
  await b.daten.abgleich();
  assert.equal(w.commits(), vorher + 1);
  assert.deepEqual(w.tag(), ALLES);
});

test('Schnell getippt und sofort zu: auch der letzte Buchstabe ist gesichert', async () => {
  const w = welt(),
    a = await w.oeffnen({ traege: 30 });
  await a.daten.abgleich();
  for (const t of ['m', 'mü', 'müd', 'müde']) a.eingeben('note', t);
  await klickFertig();
  a.schliessen();
  const b = await w.oeffnen();
  await b.daten.abgleich();
  assert.equal(w.tag().note, 'müde');
});

for (const ruf of ['GET /branches/main', 'POST /git/trees', 'POST /git/commits', 'PATCH /git/refs/heads/main'])
  for (const nach of [false, true])
    test(`App geschlossen während des Speicherns, ${nach ? 'nach' : 'vor'} ${ruf}`, async () => {
      const w = welt(),
        a = await w.oeffnen();
      await a.daten.abgleich();
      const vorher = w.tag();
      assert.equal(vorher, null);
      await ausfuellen(a);
      await klickFertig();
      a.zuBei = { ruf, nach };
      a.daten.abgleich().catch(() => {});
      await bis(() => a.zu);
      const b = await w.oeffnen();
      await b.daten.abgleich();
      assert.deepEqual(w.tag(), ALLES);
      assert.equal(b.daten.offen.size, 0);
    });

test('Beim Verlassen der App geht alles sofort raus, auch was dann noch dazukommt', async () => {
  const w = welt(),
    a = await w.oeffnen({ pause: 60000 });
  await a.daten.abgleich();
  a.eingeben('legs');
  await klickFertig();
  a.daten.eilig = true;
  const lauf = a.daten.abgleich();
  await ausfuellen(a);
  await lauf;
  await bis(() => a.daten.stand.st === 'ok' && !a.daten.offen.size);
  assert.deepEqual(w.tag(), ALLES);
});

test('Ohne Netz ausgefüllt und geschlossen: später ein Commit, Änderungen von woanders bleiben', async () => {
  const w = welt(),
    a = await w.oeffnen();
  await a.daten.abgleich();
  w.netz = false;
  await ausfuellen(a);
  await bis(() => a.daten.stand.st === 'off');
  a.eingeben('note', 'sehr müde'); // nach dem Fehlversuch geht es weiter
  await klickFertig();
  a.schliessen();
  w.lege('day/' + TAG, { date: TAG, gh: 60 }); // inzwischen auf einem anderen Gerät
  const b = await w.oeffnen();
  await assert.rejects(b.daten.abgleich());
  const vorher = w.commits();
  w.netz = true;
  await b.daten.abgleich(false); // Netz ist wieder da
  assert.deepEqual(w.tag(), { ...ALLES, gh: 60, note: 'sehr müde' });
  // einer von außen, einer von der App
  assert.equal(w.commits(), vorher + 2);
});

test('Sichert das Gerät nichts, wartet die Änderung nur kurz', async () => {
  const w = welt(),
    a = await w.oeffnen({ pause: 60000 });
  await a.daten.abgleich();
  a.daten.cache.set = async () => {
    throw new Error('voll');
  };
  const t = Date.now();
  await ausfuellen(a);
  await bis(() => w.tag());
  assert.ok(Date.now() - t < 5000);
  await bis(() => a.daten.stand.st === 'ok');
  assert.deepEqual(w.tag(), ALLES);
});
