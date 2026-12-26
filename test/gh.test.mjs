// Speichern über GitHub: Commits, gleichzeitige Änderungen, Ausfall der Verbindung
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import { GH } from '../scripts/lib/daten.mjs';
import { ghLokal } from '../scripts/lib/ghlokal.mjs';

const auf = []; // geöffnete Apps, ihre Zeitgeber sollen den Testlauf nicht aufhalten
afterEach(() => auf.splice(0).forEach(d => clearTimeout(d.uhr)));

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
    w = { netz: true, rufe: [], vorPatch: null, nachPatch: null, haengt: null };
  const fetch = async (url, o) => {
    if (!w.netz) throw new TypeError('offline');
    if (w.haengt && w.haengt(o.method, url))
      return new Promise((_, ab) => {
        const wach = setTimeout(() => {}, 5000); // hält Node wach wie eine echte offene Verbindung
        if (o.signal)
          o.signal.addEventListener('abort', () => {
            clearTimeout(wach);
            ab(o.signal.reason);
          });
      });
    const u = new URL(url),
      pfad = u.pathname.replace('/repos/a/b', '') + u.search;
    if (o.method === 'PATCH' && w.vorPatch) {
      const f = w.vorPatch;
      w.vorPatch = null;
      f();
    }
    const [code, r] = await gh.antwort(o.method, pfad, o.headers.Authorization, o.body ? JSON.parse(o.body) : null);
    w.rufe.push([o.method, pfad.split(/[/?]/)[2] || pfad]);
    if (o.method === 'PATCH' && w.nachPatch) {
      const f = w.nachPatch;
      w.nachPatch = null;
      f();
      throw new TypeError('Verbindung weg'); // der Commit ist angekommen, die Antwort nicht
    }
    return { ok: code < 300, status: code, json: async () => r, text: async () => r };
  };
  const neu = (o = {}) => {
    const d = new GH.Daten({ repo: 'a/b', token: 'x', fetch, pause: 5, ...extra, ...o });
    auf.push(d);
    return d;
  };
  return Object.assign(w, { dir, gh, lege, lies, neu, fetch });
}
const warte = ms => new Promise(r => setTimeout(r, ms));
// Zwischenspeicher eines Geräts, überlebt das Schließen der App. nochSo: nach so vielen Schreibvorgängen geht die App zu
const geraet = () => {
  const m = new Map(),
    g = {
      m,
      nochSo: Infinity,
      cache: () => {
        const tun = f => async (k, v) => {
          if (g.nochSo-- > 0) f(k, v);
        };
        return {
          alle: async () => new Map(structuredClone([...m])),
          set: tun((k, v) => m.set(k, structuredClone(v))),
          del: tun((k, wenn) => (!wenn || wenn(m.get(k))) && m.delete(k))
        };
      },
      offen: () => [...m].filter(([k]) => k.startsWith('o:')).length
    };
  return g;
};
const oeffnen = async (w, g, o = {}) => {
  const fetch = async (...a) => {
      if (g.nochSo <= 0) throw new TypeError('App ist zu');
      return w.fetch(...a);
    },
    d = w.neu({ cache: g.cache(), pause: 60000, fetch, ...o });
  await d.start();
  return d;
};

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

test('Zusammenführen der FTP-Liste: je Tag, auch beim Löschen', () => {
  const f = (from, w) => ({ from, in: w, out: w }),
    [a, b, c, d] = [f('2027-01-01', 200), f('2027-02-01', 210), f('2027-03-01', 220), f('2027-04-01', 230)],
    v = (basis, meins, dort) => GH.vereinen({ ftpHist: basis }, { ftpHist: meins }, { ftpHist: dort }).ftpHist;
  assert.deepEqual(v([a], [a, d], [a, c]), [a, c, d]); // beide ergänzt, nach Datum sortiert
  assert.deepEqual(v([a, b], [a], [a, b, c]), [a, c]); // hier gelöscht, dort ergänzt
  assert.deepEqual(v([a, b], [a, b, c], [b]), [b, c]); // hier ergänzt, dort gelöscht
  const b1 = f(b.from, 211),
    b2 = f(b.from, 212);
  assert.deepEqual(v([a, b], [a, b1], [a, b2, c]), [a, b1, c]); // derselbe Tag: die eigene Änderung
  assert.deepEqual(v([a, b], [a, b, c], [a, b2]), [a, b2, c]);
  assert.deepEqual(v(undefined, [a, c], [a, b]), [a, b, c]); // Stand davor unbekannt: nichts fällt weg
  assert.deepEqual(v([a], [a, { in: 1 }], [a, c]), [a, { in: 1 }]); // ohne Datum nicht zuzuordnen: wie jedes andere Feld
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
  const w = welt({ cache: geraet().cache() }),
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

/* ---------- Nichts doppelt, nichts vergessen ---------- */
test('Antwort ging verloren: was schon ankam, überschreibt später nichts Neueres', async () => {
  const w = welt(),
    g = geraet(),
    a = await oeffnen(w, g);
  await a.abgleich();
  a.schreiben('plan/a.json', { date: '2027-01-02', title: 'verschoben', status: 'offen' });
  w.nachPatch = () => {};
  await assert.rejects(a.abgleich()); // App geht zu, bevor die Antwort kommt
  assert.equal(w.lies('plan/a').date, '2027-01-02');
  assert.equal(g.offen(), 1);
  w.lege('plan/a', { date: '2027-01-05', title: 'verschoben', status: 'offen' }); // am Rechner noch einmal verschoben
  const b = await oeffnen(w, g);
  await b.abgleich();
  assert.equal(w.lies('plan/a').date, '2027-01-05');
  assert.equal(b.ordner('plan').get('a').date, '2027-01-05');
  assert.equal(b.offen.size, 0);
  assert.equal(g.offen(), 0);
});

test('Antwort ging verloren und danach weiter geändert: nur das Neue geht noch raus, auch ein Zurück', async () => {
  const w = welt(),
    g = geraet(),
    a = await oeffnen(w, g);
  await a.abgleich();
  a.schreiben('plan/a.json', { date: '2027-01-02', title: 'A', status: 'skipped' });
  w.nachPatch = () => {};
  await assert.rejects(a.abgleich());
  a.schreiben('plan/a.json', { date: '2027-01-02', title: 'A', status: 'offen' }); // doch nicht ausgelassen
  w.lege('plan/a', { date: '2027-01-05', title: 'A', status: 'skipped' });
  await a.abgleich();
  assert.deepEqual(w.lies('plan/a'), { date: '2027-01-05', title: 'A', status: 'offen' });
  assert.equal(a.offen.size, 0);
});

test('Versuch kam nie an: die Änderung wird nachgeholt', async () => {
  const w = welt(),
    g = geraet(),
    a = await oeffnen(w, g);
  await a.abgleich();
  a.schreiben('plan/a.json', { date: '2027-01-02', title: 'A', status: 'offen' });
  w.haengt = m => m === 'PATCH';
  a.frist = 30;
  await assert.rejects(a.abgleich());
  await assert.rejects(a.abgleich());
  w.haengt = null;
  assert.equal(w.lies('plan/a').date, '2027-01-01');
  w.lege('plan/a', { date: '2027-01-01', title: 'A', status: 'offen', note: 'von Claude' });
  const b = await oeffnen(w, g);
  await b.abgleich();
  assert.deepEqual(w.lies('plan/a'), { date: '2027-01-02', title: 'A', status: 'offen', note: 'von Claude' });
  assert.equal(b.offen.size, 0);
});

test('App geht an irgendeiner Stelle des Abgleichs zu: Änderungen beider Geräte bleiben, nichts geht zweimal raus', async () => {
  const kam = [];
  for (let n = 1, fertig = false; !fertig; n++) {
    const w = welt(),
      g = geraet(),
      a = await oeffnen(w, g);
    await a.abgleich();
    await a.schreiben('plan/a.json', { date: '2027-01-01', title: 'vom Handy', status: 'offen' });
    w.lege('plan/a', { date: '2027-01-01', title: 'A', status: 'offen', note: 'vom Rechner' });
    g.nochSo = n;
    await a.abgleich().catch(() => {});
    fertig = g.nochSo > 0;
    const da = w.lies('plan/a').title === 'vom Handy';
    kam.push(da);
    w.lege('plan/a', { ...w.lies('plan/a'), title: 'später am Rechner' });
    g.nochSo = Infinity;
    const b = await oeffnen(w, g);
    await b.abgleich();
    assert.deepEqual(
      w.lies('plan/a'),
      // Kam die Änderung schon an, gilt die spätere vom Rechner. Sonst kommt sie jetzt
      { date: '2027-01-01', title: da ? 'später am Rechner' : 'vom Handy', status: 'offen', note: 'vom Rechner' },
      `App zu nach ${n} Schreibvorgängen`
    );
    assert.equal(b.offen.size, 0);
    assert.equal(g.offen(), 0);
  }
  assert.ok(kam.includes(false) && kam.filter(x => x).length > 2, 'vor und nach dem Ankommen unterbrochen');
});

test('Hängende Anfrage gilt nach der Frist als gescheitert, danach geht es weiter', async () => {
  const w = welt(),
    d = w.neu({ frist: 40, pause: 60000 });
  await d.start();
  await d.abgleich();
  w.haengt = () => true;
  d.schreiben('plan/a.json', { date: '2027-01-02', title: 'A', status: 'offen' });
  await assert.rejects(d.abgleich());
  assert.equal(d.stand.st, 'off');
  assert.match(d.stand.msg, /auf diesem Gerät gesichert/);
  w.haengt = null;
  await d.abgleich();
  assert.equal(w.lies('plan/a').date, '2027-01-02');
});

test('Antwort bricht beim Lesen ab: gilt als keine Verbindung', async () => {
  const d = new GH.Daten({
    repo: 'a/b',
    token: 'x',
    fetch: async () => ({
      ok: true,
      status: 200,
      json: async () => {
        throw new TypeError('abgebrochen');
      }
    })
  });
  await assert.rejects(d.abgleich());
  assert.equal(d.stand.st, 'off');
});

/* ---------- Beschädigte Dateien ---------- */
test('Beschädigte Datei auf GitHub: alles andere läuft weiter, die Änderung daran wartet und kommt später an', async () => {
  const w = welt(),
    g = geraet(),
    kaputt = t => writeFileSync(join(w.dir, 'plan/a.json'), t),
    a = await oeffnen(w, g);
  await a.abgleich();
  kaputt('{ "date": "2027-01-01", "title": ');
  w.lege('plan/b', { date: '2027-01-02', title: 'B' });
  await a.abgleich();
  assert.equal(a.stand.st, 'err');
  assert.match(a.stand.msg, /Eine Datei auf GitHub ist beschädigt: plan\/a\.json\./);
  assert.equal(a.ordner('plan').get('a').title, 'A', 'letzter lesbarer Stand');
  assert.equal(a.ordner('plan').get('b').title, 'B', 'Neues kommt trotzdem an');
  a.schreiben('plan/a.json', { date: '2027-01-01', title: 'A', status: 'done' });
  a.schreiben('day/2027-01-01.json', { legs: 2 });
  await a.abgleich();
  assert.deepEqual(w.lies('day/2027-01-01'), { legs: 2 }, 'anderes wird gespeichert');
  assert.match(readFileSync(join(w.dir, 'plan/a.json'), 'utf8'), /"title": $/, 'die beschädigte Datei bleibt, wie sie ist');
  assert.match(a.stand.msg, /auf diesem Gerät gesichert/);

  const b = await oeffnen(w, g); // neu geöffnet
  assert.equal(b.ordner('plan').get('a').status, 'done');
  w.rufe.length = 0;
  await b.abgleich();
  assert.equal(b.stand.code, 'unlesbar');
  assert.equal(w.rufe.length, 1, 'fragt nicht jedes Mal nach der beschädigten Datei');
  w.lege('plan/a', { date: '2027-01-03', title: 'A', status: 'offen' }); // repariert und dabei verschoben
  await b.abgleich();
  assert.deepEqual(w.lies('plan/a'), { date: '2027-01-03', title: 'A', status: 'done' });
  assert.equal(b.stand.st, 'ok');
  assert.equal(b.offen.size, 0);
});

test('Neues Gerät und eine beschädigte Datei: der Rest ist da', async () => {
  for (const inhalt of ['', '<<<<<<< HEAD\n{}', 'null', '[1]', '"x"']) {
    const w = welt();
    writeFileSync(join(w.dir, 'plan/kaputt.json'), inhalt);
    const d = w.neu();
    await d.start();
    await d.abgleich();
    assert.deepEqual([...d.ordner('plan').keys()], ['a']);
    assert.equal(d.ordner('config').get('main').kg, 70);
    assert.match(d.stand.msg, /plan\/kaputt\.json/);
    assert.equal(await d.lesen('plan/kaputt.json'), null);
  }
});

/* ---------- Lücken im Zwischenspeicher, mehrere Fenster ---------- */
test('Lücke im Zwischenspeicher: die Datei wird nachgeladen, eine Änderung ohne Kenntnis des Stands löscht nichts', async () => {
  const w = welt(),
    g = geraet(),
    a = await oeffnen(w, g);
  await a.abgleich();
  const sha = a.baum.get('plan/a.json');
  g.m.delete('b:' + sha);
  const b = await oeffnen(w, g);
  assert.equal(b.ordner('plan').has('a'), false);
  b.schreiben('plan/a.json', { note: 'blind geändert' });
  await b.abgleich();
  assert.deepEqual(w.lies('plan/a'), { date: '2027-01-01', title: 'A', status: 'offen', note: 'blind geändert' });
  g.m.delete('b:' + b.baum.get('plan/a.json'));
  const c = await oeffnen(w, g),
    neu = [];
  c.onChange = x => neu.push([...x].join());
  await c.abgleich();
  assert.equal(c.ordner('plan').get('a').note, 'blind geändert');
  assert.deepEqual(neu, ['plan']);
});

test('Zwei Fenster ohne Netz: die Änderungen beider überleben das Schließen', async () => {
  const w = welt(),
    g = geraet(),
    a = await oeffnen(w, g);
  await a.abgleich();
  const b = await oeffnen(w, g);
  await b.abgleich();
  w.netz = false;
  await a.schreiben('plan/a.json', { date: '2027-01-02', title: 'A', status: 'offen' });
  await a.schreiben('day/2027-01-01.json', { legs: 2 });
  await warte(3);
  await b.schreiben('plan/a.json', { date: '2027-01-01', title: 'A', status: 'offen', note: 'zweites Fenster' });
  await b.schreiben('day/2027-01-02.json', { legs: 4 });
  await assert.rejects(b.abgleich());
  w.netz = true;
  const c = await oeffnen(w, g);
  await c.abgleich();
  assert.deepEqual(w.lies('plan/a'), { date: '2027-01-02', title: 'A', status: 'offen', note: 'zweites Fenster' });
  assert.deepEqual(w.lies('day/2027-01-01'), { legs: 2 });
  assert.deepEqual(w.lies('day/2027-01-02'), { legs: 4 });
  assert.equal(g.offen(), 0);
});

test('Zweites Fenster übernimmt nur, was sich nicht mehr ändert', async () => {
  const w = welt(),
    g = geraet(),
    a = await oeffnen(w, g);
  await a.abgleich();
  await a.schreiben('day/2027-01-01.json', { legs: 2 });
  const b = w.neu({ cache: g.cache(), pause: 60000 }),
    alle = b.cache.alle;
  b.cache.alle = async () => {
    const m = await alle();
    await a.schreiben('day/2027-01-01.json', { legs: 2, note: 'weiter getippt' }); // genau dazwischen
    return m;
  };
  await b.start();
  w.netz = false; // Fenster a geht zu, ohne zu senden
  await assert.rejects(b.abgleich());
  w.netz = true;
  const c = await oeffnen(w, g);
  await c.abgleich();
  assert.deepEqual(w.lies('day/2027-01-01'), { legs: 2, note: 'weiter getippt' });
});

test('Offene Änderungen im Format der vorigen Version gehen nicht verloren', async () => {
  const w = welt(),
    g = geraet(),
    a = await oeffnen(w, g);
  await a.abgleich();
  g.m.set('offen', [
    [
      'plan/a.json',
      { neu: { date: '2027-01-02', title: 'A', status: 'offen' }, basis: { date: '2027-01-01', title: 'A', status: 'offen' } }
    ],
    ['day/2027-01-01.json', { neu: { legs: 2 }, basis: null }]
  ]);
  w.lege('plan/a', { date: '2027-01-01', title: 'A von Claude', status: 'offen' });
  const b = await oeffnen(w, g);
  assert.equal(g.m.has('offen'), false);
  assert.equal(b.ordner('plan').get('a').date, '2027-01-02');
  await b.abgleich();
  assert.deepEqual(w.lies('plan/a'), { date: '2027-01-02', title: 'A von Claude', status: 'offen' });
  assert.deepEqual(w.lies('day/2027-01-01'), { legs: 2 });
});

test('Viele Änderungen auf einmal: mehrere Commits, alles kommt an', async () => {
  const w = welt(),
    d = w.neu({ jeCommit: 10, pause: 60000 }),
    neu = [];
  await d.start();
  await d.abgleich();
  const vorher = w.gh.commits.size;
  d.onChange = c => neu.push([...c].join());
  d.schreibenAlle(Array.from({ length: 25 }, (_, i) => [`day/2027-02-${String(i + 1).padStart(2, '0')}.json`, { legs: 1 + (i % 5) }]));
  assert.deepEqual(neu, ['day'], 'die Oberfläche wird nur einmal verständigt');
  await d.abgleich();
  assert.equal(w.gh.commits.size, vorher + 3);
  assert.deepEqual(w.lies('day/2027-02-25'), { legs: 5 });
  assert.equal(d.offen.size, 0);
});

test('Lokaler Stand-in für GitHub: schreibt nie außerhalb des Datenordners', async () => {
  const w = welt(),
    s = w.gh.stand();
  for (const path of [
    '../drin.json',
    'plan/../../drin.json',
    '/tmp/drin.json',
    'plan/a/b.json',
    'plan\\x.json',
    'plan/..\\x.json',
    'plan/a.txt',
    '.git/config'
  ]) {
    const [code] = await w.gh.antwort('POST', '/git/trees', 'Bearer x', { base_tree: s.tree, tree: [{ path, content: '{}' }] });
    assert.equal(code, 422, path);
  }
});
