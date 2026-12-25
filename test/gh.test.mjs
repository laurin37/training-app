// Speichern über GitHub: Commits, gleichzeitige Änderungen, Ausfall der Verbindung
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { GH } from '../scripts/lib/daten.mjs';
import { ghLokal } from '../scripts/lib/ghlokal.mjs';

function welt(extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'gh-'));
  const lege = (p, o) => {
    mkdirSync(join(dir, p.split('/')[0]), { recursive: true });
    writeFileSync(join(dir, p + '.json'), GH.format(o));
  };
  const lies = p => (existsSync(join(dir, p + '.json')) ? JSON.parse(readFileSync(join(dir, p + '.json'), 'utf8')) : null);
  lege('config/main', { kg: 70 });
  lege('plan/a', { date: '2027-01-01', title: 'A', status: 'offen' });
  lege('trace/t1', { dt: 5, w: [1, 2, 3] });
  const gh = ghLokal({ dir, token: 'x' }),
    w = { netz: true, rufe: [], vorPatch: null };
  const fetch = async (url, o) => {
    if (!w.netz) throw new TypeError('offline');
    const u = new URL(url),
      pfad = u.pathname.replace('/repos/a/b', '') + u.search;
    if (o.method === 'PATCH' && w.vorPatch) {
      const f = w.vorPatch;
      w.vorPatch = null;
      f();
    }
    const [code, r] = await gh.antwort(o.method, pfad, o.headers.Authorization, o.body ? JSON.parse(o.body) : null);
    w.rufe.push([o.method, pfad.split(/[/?]/)[2] || pfad]);
    return { ok: code < 300, status: code, json: async () => r, text: async () => r };
  };
  const neu = (o = {}) => new GH.Daten({ repo: 'a/b', token: 'x', fetch, pause: 5, ...extra, ...o });
  return Object.assign(w, { dir, gh, lege, lies, neu });
}
const warte = ms => new Promise(r => setTimeout(r, ms));

test('Prüfsumme wie in Git', async () => {
  const text = GH.format({ a: 'Übung „60×8“', b: [1, 2, 3] }),
    git = execFileSync('git', ['hash-object', '--stdin'], { input: text }).toString().trim();
  assert.equal(await GH.blobSha(text), git);
});

test('Format: ein Feld je Zeile, Objektlisten untereinander, wieder lesbar', () => {
  const o = {
      date: '2027-01-01',
      iv: [
        [1, 2],
        [3, 4]
      ],
      weeks: [
        { from: 'x', h: 8 },
        { from: 'y', h: 9 }
      ],
      n: undefined,
      regeln: ['Kurz', 'Ein Satz, der deutlich länger ist als vierzig Zeichen.']
    },
    t = GH.format(o);
  assert.deepEqual(JSON.parse(t), JSON.parse(JSON.stringify(o)));
  assert.match(t, /\n "iv": \[\[1,2\],\[3,4\]\],\n/);
  assert.equal(t.split('\n').filter(z => z.includes('"from"')).length, 2);
});

test('Zusammenführen: eigene Änderungen gewinnen, der Rest kommt von dort', () => {
  const basis = { a: 1, b: 2, c: 3, d: [1] };
  assert.deepEqual(GH.vereinen(basis, { a: 9, b: 2, d: [1] }, { a: 1, b: 5, c: 3, d: [1, 2], e: 7 }), { a: 9, b: 5, d: [1, 2], e: 7 });
  assert.equal(GH.vereinen(basis, null, { a: 4 }), null);
  assert.deepEqual(GH.vereinen(basis, { a: 9 }, null), { a: 9 });
});

test('Laden, mehrere Änderungen in einem Commit, Löschen', async () => {
  const w = welt(),
    d = w.neu();
  await d.start();
  await d.abgleich();
  assert.deepEqual([...d.ordner('plan').keys()], ['a']);
  assert.equal(d.ordner('trace').size, 0); // Verläufe erst bei Bedarf
  assert.deepEqual((await d.lesen('trace/t1.json')).w, [1, 2, 3]);
  const vorher = w.gh.commits.size;
  await d.schreiben('plan/b.json', { id: 'b', date: '2027-01-02', title: 'B' });
  await d.schreiben('day/2027-01-01.json', { legs: 2 });
  await d.schreiben('plan/a.json', null);
  await warte(60);
  assert.equal(w.gh.commits.size, vorher + 1);
  assert.deepEqual(w.lies('plan/b'), { date: '2027-01-02', title: 'B' });
  assert.deepEqual(w.lies('day/2027-01-01'), { legs: 2 });
  assert.equal(w.lies('plan/a'), null);
  assert.equal(d.offen.size, 0);
  assert.equal(d.stand.st, 'ok');
  w.rufe.length = 0;
  await d.schreiben('day/2027-01-01.json', { legs: 2 });
  await warte(40);
  assert.equal(w.rufe.filter(r => r[0] !== 'GET').length, 0, 'gleicher Inhalt erzeugt keinen Commit');
});

test('Gleichzeitig dieselbe Datei geändert: beide Änderungen bleiben', async () => {
  const w = welt(),
    d = w.neu();
  await d.start();
  await d.abgleich();
  w.vorPatch = () => w.lege('plan/a', { date: '2027-01-01', title: 'A', status: 'done', act: ['i1'] }); // die Automatik kommt dazwischen
  await d.schreiben('plan/a.json', { date: '2027-01-03', title: 'A neu', status: 'offen' });
  await warte(80);
  assert.deepEqual(w.lies('plan/a'), { date: '2027-01-03', title: 'A neu', status: 'done', act: ['i1'] });
  assert.equal(d.offen.size, 0);
  assert.equal(d.ordner('plan').get('a').status, 'done');
});

test('Weiter geändert, während noch gespeichert wird', async () => {
  const w = welt(),
    d = w.neu();
  await d.start();
  await d.abgleich();
  w.vorPatch = () => {
    d.schreiben('plan/a.json', { date: '2027-01-01', title: 'zweiter Stand', status: 'offen' });
  };
  await d.schreiben('plan/a.json', { date: '2027-01-01', title: 'erster Stand', status: 'offen' });
  await warte(120);
  assert.equal(w.lies('plan/a').title, 'zweiter Stand');
  assert.equal(d.offen.size, 0);
});

test('Ohne Netz: Änderung bleibt auf dem Gerät und geht beim nächsten Öffnen raus', async () => {
  const m = new Map(),
    cache = {
      alle: async () => new Map(m),
      set: async (k, v) => {
        m.set(k, structuredClone(v));
      },
      del: async k => {
        m.delete(k);
      }
    };
  const w = welt({ cache }),
    d = w.neu();
  await d.start();
  await d.abgleich();
  w.netz = false;
  await d.schreiben('plan/a.json', { date: '2027-01-01', title: 'offline', status: 'offen' });
  await warte(40);
  assert.equal(d.stand.st, 'off');
  assert.equal(w.lies('plan/a').title, 'A');
  const e = w.neu();
  assert.equal(await e.start(), true);
  assert.equal(e.ordner('plan').get('a').title, 'offline'); // App neu geöffnet, noch ohne Netz
  await assert.rejects(e.abgleich());
  w.netz = true;
  await e.abgleich();
  assert.equal(w.lies('plan/a').title, 'offline');
  assert.equal(e.offen.size, 0);
  w.rufe.length = 0;
  const f = w.neu();
  await f.start();
  await f.abgleich();
  assert.equal(w.rufe.length, 1, 'zweiter Start fragt nur nach dem Stand');
});

test('Änderungen von außen kommen an', async () => {
  const w = welt(),
    neu = [];
  const d = w.neu({ onChange: c => neu.push([...c].join()) });
  await d.start();
  await d.abgleich();
  neu.length = 0;
  w.lege('plan/c', { date: '2027-01-05', title: 'von Claude' });
  await d.abgleich();
  assert.equal(d.ordner('plan').get('c').title, 'von Claude');
  assert.deepEqual(neu, ['plan']);
});

test('Kurz veraltete Antwort nach dem Speichern wirft nichts zurück', async () => {
  const w = welt(),
    d = w.neu();
  await d.start();
  await d.abgleich();
  const alt = d.commit;
  await d.schreiben('plan/a.json', { date: '2027-01-01', title: 'neu', status: 'offen' });
  await warte(50);
  const echt = d.ruf.bind(d);
  d.ruf = async (m, p, ...x) => (p.startsWith('/branches/') ? { commit: { sha: alt, commit: { tree: { sha: 'x' } } } } : echt(m, p, ...x));
  await d.abgleich();
  assert.equal(d.ordner('plan').get('a').title, 'neu');
});

test('Verständliche Meldungen bei Fehlern', async () => {
  const w = welt(),
    d = w.neu({ token: 'falsch' });
  await d.start();
  await assert.rejects(d.abgleich());
  assert.match(d.stand.msg, /abgelaufen oder ungültig/);
  const l = new GH.Daten({
    repo: 'a/b',
    token: 'x',
    fetch: async () => ({ ok: false, status: 409, json: async () => ({ message: 'Git Repository is empty.' }) })
  });
  await assert.rejects(l.abgleich());
  assert.match(l.stand.msg, /noch leer/);
  await assert.rejects(d.schreiben('../x.json', {}), /Unerwarteter Pfad/);
});
