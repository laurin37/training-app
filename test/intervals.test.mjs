// Austausch mit Intervals.icu gegen einen nachgebauten Dienst
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { abgleich } from '../scripts/abgleich.mjs';
import { D, Ordner, T } from '../scripts/lib/daten.mjs';
import { fitRunden } from '../scripts/lib/fit.mjs';
import { fitDatei } from './fit.mjs';
import { beispiel, strom } from './beispiel.mjs';

const HEUTE = '2026-12-25',
  JETZT = new Date('2026-12-25T10:00:00Z'),
  I = {};
const leer = () =>
  Object.assign(I, {
    ev: new Map(),
    n: 9000,
    akt: [],
    stroeme: {},
    dateien: {},
    werte: [],
    werteDown: 0,
    down: 0,
    stromDown: 0,
    rufe: [],
    uidOk: true,
    schlecht: null
  });
let server, api;
before(async () => {
  server = createServer(async (q, a) => {
    let b = '';
    for await (const x of q) b += x;
    const u = new URL(q.url, 'http://x'),
      m = q.method,
      p = u.pathname.replace('/athlete/0', ''),
      o = b ? JSON.parse(b) : null,
      zurueck = (c, r) => {
        a.writeHead(c, { 'Content-Type': 'application/json' });
        a.end(JSON.stringify(r));
      };
    I.rufe.push(m + ' ' + p);
    if (I.down) return zurueck(I.down, { error: 'x' });
    if (Buffer.from((q.headers.authorization || '').split(' ')[1] || '', 'base64').toString() !== 'API_KEY:geheim')
      return zurueck(403, { error: 'Access denied' });
    if (p === '/connections') return zurueck(200, { mywhoosh_connected: true, wahoo_connected: true });
    if (p === '/sport-settings/Ride') return zurueck(200, { ftp: 242, indoor_ftp: 230 });
    if (m === 'GET' && p === '/wellness' && I.werteDown) return zurueck(I.werteDown, { error: 'x' });
    if (m === 'GET' && p === '/wellness')
      return zurueck(
        200,
        I.werte.filter(x => !D.ok((x || {}).id) || (x.id >= u.searchParams.get('oldest') && x.id <= u.searchParams.get('newest')))
      );
    if (m === 'GET' && p === '/activities')
      return zurueck(
        200,
        I.akt.filter(x => x.start_date_local.slice(0, 10) >= u.searchParams.get('oldest'))
      );
    const s = p.match(/^\/activity\/(\w+)\/streams\.json$/);
    if (s && I.stromDown) return zurueck(I.stromDown, { error: 'x' });
    if (s) return I.stroeme[s[1]] ? zurueck(200, I.stroeme[s[1]]) : zurueck(404, { error: 'none' });
    const f = p.match(/^\/activity\/(\w+)\/file$/);
    if (f) {
      const x = I.dateien[f[1]];
      if (typeof x === 'number' || !x) return zurueck(x || 404, { error: 'x' });
      a.writeHead(200, { 'Content-Type': 'application/octet-stream' });
      return a.end(x);
    }
    if (m === 'GET' && p === '/events')
      return zurueck(
        200,
        [...I.ev.values()].filter(e => {
          const d = e.start_date_local.slice(0, 10);
          return e.category === 'WORKOUT' && d >= u.searchParams.get('oldest') && d <= u.searchParams.get('newest');
        })
      );
    if (m === 'POST' && p === '/events') {
      if ((!I.uidOk && o.uid) || o.name === I.schlecht) return zurueck(422, { error: 'Bad workout' });
      const da = u.searchParams.get('upsertOnUid') === 'true' && [...I.ev.values()].find(e => e.uid === o.uid);
      if (da) {
        Object.assign(da, o);
        return zurueck(200, da);
      }
      const e = Object.assign({ id: ++I.n }, o);
      I.ev.set(e.id, e);
      return zurueck(200, e);
    }
    const id = +p.split('/')[2];
    if (!I.ev.has(id)) return zurueck(404, { error: 'Not found' });
    if (m === 'PUT') return zurueck(200, Object.assign(I.ev.get(id), o));
    I.ev.delete(id);
    return zurueck(200, {});
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  api = { api: `http://127.0.0.1:${server.address().port}`, warten: 1 };
});
after(() => server.close());
const lauf = (dir, o = {}) => abgleich(dir, { key: 'geheim', jetzt: JETZT, api, ...o }),
  geschrieben = () => I.rufe.filter(r => !r.startsWith('GET')),
  plan = (dir, id, f) => {
    const o = new Ordner(dir),
      p = o.plan.get(id);
    if (f) o.schreib('plan', id, f(Object.assign({}, p)));
    return p;
  };
// Was übertragen wird. Krafttrainings aus dem Trainingsplan haben keinen eigenen Text und bleiben in der App
const kommend = dir => [...new Ordner(dir).plan.values()].filter(p => p.date >= HEUTE && T.icuText(p));
const kanaele = s =>
  Object.entries({ time: s.time, watts: s.watts, heartrate: s.heart_rate, cadence: s.cadence }).map(([type, data]) => ({ type, data }));

test('Plan anlegen, danach Ruhe, ändern, verschieben, ausfallen lassen, löschen', async () => {
  leer();
  const dir = beispiel({ t: HEUTE }),
    [mitText, ...ohne] = [...new Ordner(dir).plan.values()].filter(p => p.date >= HEUTE && p.sport === 'gym');
  assert.ok(ohne.length > 2);
  plan(dir, mitText.id, p => ({ ...p, struct: '3 Übungen, je 3 Sätze' }));
  const k = kommend(dir),
    r = await lauf(dir);
  assert.equal(I.ev.size, k.length);
  assert.equal([...I.ev.values()].filter(x => x.type === 'WeightTraining').length, 1);
  assert.equal(r.status.verbunden, true);
  assert.match(r.status.meldung, new RegExp(`^${k.length} von ${k.length} Einheiten`));
  assert.deepEqual(r.status.ftp, [230, 242]);
  assert.equal(r.status.geraete, 'MyWhoosh verbunden, Wahoo verbunden');
  const e = [...I.ev.values()].find(x => x.type === 'Ride');
  assert.equal(e.indoor, true);
  assert.match(e.description, /^Warmup\n- /);
  assert.match(e.uid, /-ride@trainingszentrale$/);
  assert.equal(e.moving_time, undefined);
  const g = [...I.ev.values()].find(x => x.type === 'WeightTraining');
  assert.equal(g.moving_time, 3300);
  const p0 = k.find(p => p.sport === 'ride' && p.date > HEUTE),
    st = new Ordner(dir).meta.get('status').einheiten[p0.id];
  assert.equal(st.hash, T.rowHash(T.row(T.planFull(p0, new Ordner(dir).cfg))), 'App und Automatik rechnen dieselbe Prüfsumme');
  I.rufe.length = 0;
  const ruhe = await lauf(dir);
  assert.deepEqual(geschrieben(), []);
  assert.deepEqual(ruhe.geaendert, [], 'ohne Änderung kein Commit');
  plan(dir, p0.id, p => ({ ...p, code: p.code.replace('66%', '64%') }));
  I.rufe.length = 0;
  await lauf(dir);
  assert.equal(geschrieben().length, 1);
  assert.match(geschrieben()[0], /^PUT/);
  plan(dir, p0.id, p => ({ ...p, date: '2027-03-01' }));
  await lauf(dir);
  assert.equal(I.ev.get(+st.icu).start_date_local, '2027-03-01T00:00:00');
  plan(dir, p0.id, p => ({ ...p, date: '2026-12-28' }));
  await lauf(dir);
  assert.equal(I.ev.get(+st.icu).start_date_local, '2026-12-28T00:00:00');
  assert.equal(I.ev.size, k.length);
  plan(dir, p0.id, p => ({ ...p, status: 'skipped' }));
  await lauf(dir);
  assert.equal(I.ev.has(+st.icu), false);
  plan(dir, p0.id, p => {
    const n = { ...p };
    delete n.status;
    return n;
  });
  await lauf(dir);
  assert.equal(I.ev.size, k.length);
  const o = new Ordner(dir);
  o.loesch('plan', p0.id);
  await lauf(dir);
  assert.equal(I.ev.size, k.length - 1);
});
test('Abbruch vor dem Speichern erzeugt keine Dubletten', async () => {
  leer();
  const dir = beispiel({ t: HEUTE }),
    n = kommend(dir).length;
  await lauf(dir);
  new Ordner(dir).loesch('meta', 'status');
  await lauf(dir);
  assert.equal(I.ev.size, n);
});
test('Verschwinden viele Einheiten auf einmal, wird nichts gelöscht', async () => {
  leer();
  const dir = beispiel({ t: HEUTE }),
    n = kommend(dir).length;
  await lauf(dir);
  const o = new Ordner(dir);
  for (const p of kommend(dir)) o.loesch('plan', p.id);
  const r = await lauf(dir);
  assert.equal(I.ev.size, n);
  assert.match(r.status.meldung, /Zur Sicherheit angehalten/);
});
test('Fremde Workouts bleiben unberührt', async () => {
  leer();
  const dir = beispiel({ t: HEUTE }),
    p = kommend(dir).filter(x => x.sport === 'ride');
  I.ev.set(1, {
    id: 1,
    category: 'WORKOUT',
    type: 'Ride',
    name: 'Eigenes',
    start_date_local: p[0].date + 'T00:00:00',
    description: '- 30m 50%'
  });
  I.ev.set(2, {
    id: 2,
    category: 'WORKOUT',
    type: 'VirtualRide',
    name: 'gleich',
    start_date_local: p[1].date + 'T00:00:00',
    description: p[1].code.toUpperCase() + '\n\n'
  });
  const s = (await lauf(dir)).status.einheiten;
  assert.equal(s[p[0].id].stand, 'steht schon dort');
  assert.match(s[p[0].id].hinweis, /„Eigenes“ steht an diesem Tag schon/);
  assert.deepEqual([s[p[1].id].stand, s[p[1].id].icu], ['übertragen', '2']);
  assert.equal(I.ev.get(1).name, 'Eigenes');
  I.ev.delete(1);
  assert.equal((await lauf(dir)).status.einheiten[p[0].id].stand, 'übertragen');
});
test('Störungen und abgelehnte Inhalte', async () => {
  leer();
  const dir = beispiel({ t: HEUTE });
  let r = await lauf(dir, { key: '' });
  assert.match(r.status.meldung, /INTERVALS_KEY/);
  assert.equal(r.status.verbunden, false);
  assert.equal(I.rufe.length, 0);
  r = await lauf(dir, { key: 'falsch' });
  assert.match(r.status.meldung, /nimmt den API-Schlüssel nicht an/);
  assert.equal(JSON.stringify(r).includes('falsch'), false, 'Schlüssel taucht nirgends auf');
  for (const [c, m] of [
    [500, /nicht erreichbar/],
    [429, /bittet um eine Pause/]
  ]) {
    I.down = c;
    r = await lauf(dir);
    assert.match(r.status.meldung, m);
  }
  I.down = 0;
  I.schlecht = kommend(dir).find(p => p.sport === 'ride').title;
  r = await lauf(dir);
  assert.ok(Object.values(r.status.einheiten).some(e => e.stand === 'Fehler'));
  assert.equal(r.status.verbunden, true);
  I.rufe.length = 0;
  await lauf(dir);
  assert.equal(geschrieben().length, 0, 'abgelehnte Inhalte nicht ständig wiederholen');
  I.schlecht = null;
  r = await lauf(dir, { voll: true });
  assert.ok(Object.values(r.status.einheiten).every(e => e.stand === 'übertragen'));
  leer();
  I.uidOk = false;
  const d2 = beispiel({ t: HEUTE });
  await lauf(d2);
  const n = I.ev.size;
  await lauf(d2);
  assert.equal(I.ev.size, n);
});
test('Dort gelöscht und Meldungen der Geräte', async () => {
  leer();
  const dir = beispiel({ t: HEUTE });
  let s = (await lauf(dir)).status.einheiten;
  const [a, b] = Object.keys(s);
  I.ev.delete(+s[a].icu);
  I.ev.get(+s[b].icu).push_errors = [{ service: 'WAHOO', message: 'Anmeldung abgelaufen' }];
  s = (await lauf(dir)).status.einheiten;
  assert.equal(s[a].stand, 'dort gelöscht');
  assert.equal(s[b].hinweis, 'WAHOO: Anmeldung abgelaufen');
  I.ev.get(+s[b].icu).push_errors = null;
  s = (await lauf(dir, { voll: true })).status.einheiten;
  assert.equal(s[a].stand, 'übertragen');
  assert.equal(s[b].hinweis, '');
});
test('Fertige Einheiten: holen, zuordnen, nicht doppeln, umbenennen, löschen', async () => {
  leer();
  const dir = beispiel({ t: HEUTE }),
    code = new Ordner(dir).plan.get('2026-12-24-ride').code,
    s = strom(code, 230),
    o0 = new Ordner(dir),
    alt = o0.acts().find(a => a.date === '2026-12-23' && a.sport === 'ride');
  o0.schreib('act', '777', { ...alt, id: '777' });
  o0.loesch('act', alt.id);
  o0.schreib('plan', '2026-12-25-ride', { date: HEUTE, sport: 'ride', type: 'ga', title: 'GA', in: 1, code }); // 777: Einheit aus der Zeit mit Strava
  I.akt = [
    {
      id: 'i3',
      type: 'VirtualRide',
      name: 'Morgenrunde',
      start_date_local: HEUTE + 'T07:10:00',
      moving_time: s.time.length,
      trainer: true,
      distance: 40000,
      source: 'MYWHOOSH'
    },
    {
      id: 'i2',
      type: 'VirtualRide',
      name: 'schon da',
      start_date_local: `2026-12-23T${alt.start}:20`,
      moving_time: alt.sec + 20,
      trainer: true,
      source: 'MYWHOOSH'
    },
    { id: 'x1', start_date_local: HEUTE + 'T09:00:00', source: 'STRAVA', _note: 'STRAVA activities are not available via the API' }
  ];
  I.stroeme.i3 = kanaele(s);
  let r = await lauf(dir),
    o = new Ordner(dir);
  assert.ok(o.act.has('i3'));
  assert.equal(o.act.has('i2'), false, 'nicht doppelt');
  assert.ok(o.act.get('i3').np > 150);
  assert.equal(o.act.get('i3').hrq, 100);
  assert.ok(o.lies('trace', 'i3').h.length > 500);
  assert.deepEqual([o.plan.get('2026-12-25-ride').status, o.plan.get('2026-12-25-ride').act], ['done', ['i3']]);
  assert.match(r.status.einheitenMsg, /^Aktuell bis Fr 25\.12\. 1 Einheit kommt nur über Strava .*\.$/);
  assert.doesNotMatch(r.status.einheitenMsg, /\.\./);
  assert.deepEqual(r.status.nurStrava, [HEUTE]);
  const puls = T.actPuls(o.act.get('i3'), o.lies('trace', 'i3'), [[0, 1800]], o.cfg, 1);
  o.schreib('act', 'i3', puls);
  I.akt[0].name = 'Umbenannt';
  await lauf(dir);
  o = new Ordner(dir);
  assert.equal(o.act.get('i3').name, 'Umbenannt');
  assert.deepEqual(o.act.get('i3').hrOk, [[0, 1800]], 'Pulsprüfung bleibt');
  assert.deepEqual((await lauf(dir)).geaendert, []);
});

/* ---------- Beim Import geht nichts verloren ---------- */
const spaeter = min => ({ jetzt: new Date(+JETZT + min * 6e4) }),
  VERLAUF = strom('- 40m 65% 88rpm', 230),
  SEK = VERLAUF.time.length;
// Eine Fahrt, wie Intervals.icu sie meldet
const fahrt = (id, tag, o = {}) => ({
  id,
  type: 'VirtualRide',
  name: 'Fahrt ' + id,
  start_date_local: `${tag}T17:00:00`,
  moving_time: SEK,
  trainer: true,
  source: 'MYWHOOSH',
  ...o
});
// Ordner ohne eigene Einheiten der letzten Wochen, damit nur zählt, was der Test anlegt
function ordner(...liste) {
  leer();
  const dir = beispiel({ t: HEUTE }),
    o = new Ordner(dir);
  for (const a of o.acts()) if (a.date > D.add(HEUTE, -60)) o.loesch('act', a.id);
  for (const x of liste) I.stroeme[x.id] = kanaele(VERLAUF);
  I.akt = liste;
  return dir;
}
// Puls von Hand prüfen, wie es die App macht
function geprueft(dir, id, abschnitte = [[60, 1200]]) {
  const o = new Ordner(dir),
    a = T.actPuls(o.act.get(id), o.lies('trace', id), abschnitte, o.cfg, 1);
  o.schreib('act', id, a);
  return a;
}
const ohnePuls = s => kanaele(s).filter(k => k.type !== 'heartrate');

test('Selbst geprüfter Puls übersteht jeden neuen Import', async () => {
  const dir = ordner(fahrt('i1', '2026-12-24')),
    lies = () => new Ordner(dir).act.get('i1');
  await lauf(dir);
  const a = geprueft(dir, 'i1'),
    verlauf = new Ordner(dir).lies('trace', 'i1');
  I.akt[0].moving_time = SEK - 60; // dort bearbeitet, deshalb wird neu geholt
  for (const [was, stoerung] of [
    ['Verlauf nicht erreichbar', () => (I.stromDown = 500)],
    ['Verlauf gibt es nicht mehr', () => ((I.stromDown = 0), (I.stroeme.i1 = null))],
    ['Verlauf ist leer', () => (I.stroeme.i1 = [])],
    ['Verlauf kommt ohne Puls', () => (I.stroeme.i1 = ohnePuls(VERLAUF))]
  ]) {
    stoerung();
    await lauf(dir);
    assert.deepEqual(lies(), a, was);
    assert.deepEqual(new Ordner(dir).lies('trace', 'i1'), verlauf, was);
  }
  I.akt[0].name = 'Neuer Name';
  await lauf(dir);
  assert.deepEqual(lies(), { ...a, name: 'Neuer Name' });
  I.stroeme.i1 = kanaele(VERLAUF);
  await lauf(dir);
  assert.equal(lies().sec, SEK - 60, 'mit vollständigem Verlauf kommt die Änderung an');
  assert.deepEqual([lies().hrOk, lies().hrBy, lies().hr], [a.hrOk, 1, a.hr]);
});
test('Ohne Verlauf angelegt, beim nächsten Lauf vollständig', async () => {
  const dir = ordner(fahrt('i1', '2026-12-24'));
  I.stromDown = 500;
  const r = await lauf(dir);
  assert.equal(new Ordner(dir).act.get('i1').part, 1);
  assert.match(r.status.einheitenMsg, /1 ohne Verlauf/);
  I.stromDown = 0;
  await lauf(dir);
  const a = new Ordner(dir).act.get('i1');
  assert.equal(a.part, undefined);
  assert.ok(a.np > 100);
});
test('Unlesbare Einheit oder unlesbares Archiv: nichts wird darüber gespeichert', async () => {
  const dir = ordner(fahrt('i1', '2026-12-24'), fahrt('i2', '2026-12-23')),
    kaputt = '{"date": "2026-12-24", "hrBy": 1, <<<<<<< HEAD';
  writeFileSync(join(dir, 'act', 'i1.json'), kaputt);
  await lauf(dir);
  assert.equal(readFileSync(join(dir, 'act', 'i1.json'), 'utf8'), kaputt);
  assert.ok(new Ordner(dir).act.has('i2'));
  mkdirSync(join(dir, 'arch'), { recursive: true });
  writeFileSync(join(dir, 'arch', 'acts-2026.json'), '{"items": [');
  I.akt.push(fahrt('i4', '2026-12-10'));
  const r = await lauf(dir);
  assert.equal(new Ordner(dir).act.has('i4'), false);
  assert.match(r.status.einheitenMsg, /arch\/acts-2026\.json repariert/);
});
test('Verspätete Einheiten kommen noch, auch nach langer Pause', async () => {
  const neu = fahrt('i9', '2026-12-24'),
    dir = ordner(neu, fahrt('i5', '2026-12-05'), fahrt('i2', '2026-10-20')),
    da = () => [...new Ordner(dir).act.keys()].filter(x => /^i\d/.test(x)).sort();
  I.akt = [neu];
  await lauf(dir);
  I.akt = [neu, fahrt('i5', '2026-12-05'), fahrt('i2', '2026-10-20')]; // zwei tauchen erst jetzt auf
  await lauf(dir);
  assert.deepEqual(da(), ['i5', 'i9'], 'jeder Lauf schaut 30 Tage zurück');
  await lauf(dir, { voll: true });
  assert.deepEqual(da(), ['i2', 'i5', 'i9'], 'voll schaut 90 Tage zurück');
  const d2 = ordner(fahrt('i7', '2026-11-12'));
  new Ordner(d2).schreib('act', 'i3', { date: '2026-11-01', start: '17:00', sport: 'ride', name: 'Letzte vor der Pause', sec: 3600 });
  I.akt.push(fahrt('i3', '2026-11-01', { moving_time: 3600 }));
  await lauf(d2);
  assert.ok(new Ordner(d2).act.has('i7'), 'nach acht Wochen Pause ist die Lücke geschlossen');
});
test('Dort gelöscht: verschwindet hier erst nach einer Weile, bei Störungen nie', async () => {
  const alle = [1, 2, 3, 4, 5].map(n => fahrt('i' + n, D.add(HEUTE, -n + 1))),
    dir = ordner(...alle),
    da = () => [...new Ordner(dir).act.keys()].filter(x => /^i\d/.test(x)).length;
  await lauf(dir);
  assert.equal(da(), 5);
  I.akt = []; // leere Antwort
  for (const min of [0, 60, 120]) await lauf(dir, spaeter(min));
  assert.equal(da(), 5, 'leere Liste');
  I.akt = alle.slice(4); // vier fehlen
  await lauf(dir, spaeter(180));
  const viele = await lauf(dir, spaeter(240));
  assert.equal(da(), 5, 'zu viele auf einmal');
  assert.match(viele.status.einheitenMsg, /bleibt aber hier, bis du es im Kalender löschst: „Fahrt i1“/);
  I.akt = [...alle];
  assert.equal((await lauf(dir, spaeter(300))).status.vermisst, undefined);
  I.akt[1] = { id: 'i2', start_date_local: alle[1].start_date_local, source: 'STRAVA', _note: 'x' }; // nur noch als Platzhalter
  I.akt.splice(0, 1); // i1 wirklich gelöscht
  await lauf(dir, spaeter(360));
  assert.equal(da(), 5, 'beim ersten Mal noch nicht');
  await lauf(dir, spaeter(365));
  assert.equal(da(), 5, 'auch nicht kurz danach');
  const r = await lauf(dir, spaeter(420)),
    o = new Ordner(dir);
  assert.deepEqual([o.act.has('i1'), o.lies('trace', 'i1'), da()], [false, null, 4]);
  assert.match(r.status.einheitenMsg, /Gelöscht, weil es sie in Intervals\.icu nicht mehr gibt: „Fahrt i1“ vom Fr 25\.12\.$/);
  await lauf(dir, spaeter(480));
  assert.deepEqual((await lauf(dir, spaeter(540))).geaendert, [], 'danach Ruhe');
});
test('Dort gelöscht, aber Puls selbst geprüft: bleibt, bis er sie selbst löscht', async () => {
  const dir = ordner(fahrt('i1', '2026-12-24'), fahrt('i2', '2026-12-23'));
  await lauf(dir);
  const a = geprueft(dir, 'i1');
  I.akt.shift();
  for (const min of [0, 60, 120]) await lauf(dir, spaeter(min));
  const r = await lauf(dir, spaeter(180));
  assert.deepEqual(r.geaendert, [], 'kein Commit, solange sich nichts ändert');
  assert.deepEqual(new Ordner(dir).act.get('i1'), a);
  assert.deepEqual(r.status.vermisst, { i1: '2026-12-25T10:00Z' });
  assert.match(r.status.einheitenMsg, /„Fahrt i1“ vom Do 24\.12\.$/);
  new Ordner(dir).loesch('act', 'i1');
  assert.equal((await lauf(dir, spaeter(240))).status.vermisst, undefined);
});
test('Von Hand eingetragen, dann doch noch aufgezeichnet: Die Aufzeichnung ersetzt den Eintrag, die Notiz bleibt', async () => {
  const dir = ordner(fahrt('i1', HEUTE)),
    o = new Ordner(dir),
    ich = {
      date: HEUTE,
      start: '18:30',
      sport: 'ride',
      type: 'Ride',
      name: 'Ausfahrt mit Tim',
      sec: 2700,
      src: 'ich',
      txt: 'Beine schwer'
    };
  o.schreib('plan', HEUTE + '-ride', { date: HEUTE, sport: 'ride', type: 'ga', title: 'GA', in: 1, dur: 2400, pin: ['ich-1'] });
  o.schreib('act', 'ich-1', ich);
  const post = { name: 'Ausfahrt', text: '', um: HEUTE + 'T19:00:00.000Z', fertig: HEUTE + 'T19:00:00.000Z', sid: '5' };
  o.schreib('post', 'ich-1', post);
  I.stromDown = 500;
  await lauf(dir);
  assert.ok(new Ordner(dir).act.has('ich-1'), 'ohne Verlauf wird noch nichts ersetzt');
  assert.equal(new Ordner(dir).act.has('i1'), false);
  I.stromDown = 0;
  await lauf(dir);
  const n = new Ordner(dir),
    p = n.plan.get(HEUTE + '-ride');
  assert.equal(n.act.has('ich-1'), false);
  assert.ok(n.act.get('i1').np > 100);
  assert.equal(n.act.get('i1').txt, 'Ausfahrt mit Tim\nBeine schwer');
  assert.deepEqual([p.status, p.act, p.pin], ['done', ['i1'], ['i1']]);
  assert.deepEqual([...n.post], [['i1', { id: 'i1', ...post }]], 'steht sie schon auf Strava, gilt das weiter');
  I.akt[0].moving_time -= 60; // neuer Import: Die Notiz bleibt trotzdem
  await lauf(dir);
  assert.equal(new Ordner(dir).act.get('i1').txt, 'Ausfahrt mit Tim\nBeine schwer');
});
test('Von Hand eingetragen: Kraft behält ihre Sätze, zwei verschiedene Fahrten bleiben zwei', async () => {
  const dir = ordner(
      fahrt('i1', HEUTE, { type: 'WeightTraining', moving_time: 3300, start_date_local: HEUTE + 'T08:20:00' }),
      fahrt('i2', HEUTE, { start_date_local: HEUTE + 'T17:00:00' })
    ),
    o = new Ordner(dir),
    kraft = {
      date: HEUTE,
      start: '08:00',
      sport: 'gym',
      name: 'Beine',
      sec: 3300,
      src: 'ich',
      ex: [['Kniebeuge', 3, 60, 8, 76]],
      k: ['60×8']
    },
    frueh = { date: HEUTE, start: '07:00', sport: 'ride', name: 'Zur Arbeit', sec: SEK, src: 'ich' };
  o.schreib('act', 'ich-1', kraft);
  o.schreib('act', 'ich-2', frueh);
  await lauf(dir);
  const n = new Ordner(dir);
  assert.deepEqual(n.act.get('ich-1'), { id: 'ich-1', ...kraft });
  assert.equal(n.act.has('i1'), false);
  assert.ok(n.act.has('ich-2') && n.act.has('i2'));
});
test('Krafttraining aus der App und von der Uhr ist eins, auch wenn die Uhr länger lief', async () => {
  const uhr = (id, start, sek) => fahrt(id, HEUTE, { type: 'WeightTraining', moving_time: sek, start_date_local: `${HEUTE}T${start}:00` }),
    dir = ordner(uhr('i1', '17:50', 5400), uhr('i2', '06:30', 1500)),
    app = { date: HEUTE, start: '18:05', sport: 'gym', name: 'Unterkörper 1', sec: 3300, src: 'ich', gt: 'uk1', gp: 'zweier-split' };
  new Ordner(dir).schreib('act', 'ich-1', { ...app, ex: [['Kniebeuge', 3, 80, 8, 101]], k: ['80×8 80×8 80×7'] });
  await lauf(dir);
  const n = new Ordner(dir);
  assert.equal(n.act.has('i1'), false, 'lief zur selben Zeit');
  assert.ok(n.act.has('i2'), 'das Training am Morgen ist ein anderes');
  assert.equal(n.act.get('ich-1').k[0], '80×8 80×8 80×7');
});
test('Unlesbare Datei hält den Rest nicht auf', async () => {
  leer();
  const dir = beispiel({ t: HEUTE }),
    n = kommend(dir).length;
  writeFileSync(join(dir, 'plan', '2026-12-30-run.json'), '{"date": "2026-12-30",');
  const r = await lauf(dir);
  assert.equal(I.ev.size, n);
  assert.match(r.status.meldung, /Unlesbar: plan\/2026-12-30-run\.json/);
  assert.match(readFileSync(join(dir, 'plan', '2026-12-30-run.json'), 'utf8'), /^\{"date"/);
});

/* ---------- Gewicht und Körperfett ---------- */
// Ein Tag, wie Intervals.icu ihn meldet. Ohne Messung steht dort das Gewicht von davor, erkennbar an tempWeight
const tagWert = (tag, weight, bodyFat = null, tempWeight = false) => ({ id: tag, weight, bodyFat, tempWeight, restingHR: 48 }),
  gewogen = (dir, o) => {
    const n = new Ordner(dir);
    if (o) n.schreib('config', 'main', { ...n.cfg, kg: 74, kgHist: undefined, ...o });
    return (({ kg, kgHist }) => ({ kg, kgHist }))(new Ordner(dir).cfg);
  };
test('Gewicht und Körperfett: Nur echte Messungen kommen an, danach Ruhe', async () => {
  const dir = ordner();
  gewogen(dir, {});
  const vorher = new Ordner(dir).cfg;
  I.werte = [
    tagWert(D.add(HEUTE, -91), 80),
    tagWert('2026-12-20', 73.4000015258789, 17.96),
    tagWert('2026-12-21', 73.4, 17.96, true),
    tagWert('2026-12-22', null),
    tagWert('2026-12-23', 72.96, 17.8),
    tagWert('2026-12-24', 73.3, 0),
    tagWert(HEUTE, 73.1, 17.6)
  ];
  const r = await lauf(dir);
  assert.deepEqual(gewogen(dir), {
    kg: 73.1,
    kgHist: [
      { from: '2026-12-20', kg: 73.4, fett: 18, src: 'icu' },
      { from: '2026-12-23', kg: 73, fett: 17.8, src: 'icu' },
      { from: HEUTE, kg: 73.1, fett: 17.6, src: 'icu' }
    ]
  });
  const { kg, kgHist, ...rest } = new Ordner(dir).cfg;
  assert.deepEqual({ ...rest, kg: 74 }, vorher, 'alles andere bleibt, wie es war');
  assert.equal(r.status.gewichtMsg, 'Letzte Messung vom Fr 25.12.');
  assert.ok(r.geaendert.includes('config/main'));
  assert.deepEqual((await lauf(dir)).geaendert, [], 'ohne neue Messung kein Commit');
});
test('Gewicht von Hand bleibt, das Körperfett kommt dazu', async () => {
  const dir = ordner(),
    hand = [
      { from: '2026-12-01', kg: 74.5 },
      { from: '2026-12-24', kg: 74 }
    ];
  gewogen(dir, { kgHist: hand });
  I.werte = [tagWert('2026-12-24', 61.2, 18.3), tagWert('2026-12-22', 73.8, 18.4)];
  await lauf(dir);
  const soll = {
    kg: 74,
    kgHist: [hand[0], { from: '2026-12-22', kg: 73.8, fett: 18.4, src: 'icu' }, { ...hand[1], fett: 18.3 }]
  };
  assert.deepEqual(gewogen(dir), soll);
  I.werte[0] = tagWert('2026-12-24', 74, null, true);
  await lauf(dir);
  assert.deepEqual(gewogen(dir), soll, 'auch wenn dort nichts mehr steht');
});
test('Gewicht: Korrektur und Löschung in Intervals.icu kommen an, ein Ausfall ändert nichts', async () => {
  const dir = ordner();
  gewogen(dir, { kgHist: [{ from: '2026-12-01', kg: 74 }] });
  I.werte = [tagWert('2026-12-22', 73.5, 18), tagWert('2026-12-23', 73.2, 17.9), tagWert('2026-12-24', 58.3, 25)];
  await lauf(dir);
  assert.equal(gewogen(dir).kg, 58.3);
  I.werte[2] = tagWert('2026-12-24', 73.1, 17.8);
  await lauf(dir);
  assert.deepEqual([gewogen(dir).kg, gewogen(dir).kgHist.at(-1)], [73.1, { from: '2026-12-24', kg: 73.1, fett: 17.8, src: 'icu' }]);
  I.werte[2] = tagWert('2026-12-24', 73.2, null, true);
  await lauf(dir);
  const stand = gewogen(dir);
  assert.deepEqual([stand.kg, stand.kgHist.map(x => x.from)], [73.2, ['2026-12-01', '2026-12-22', '2026-12-23']]);
  for (const [was, werte] of [
    ['leere Liste', []],
    ['einzelne Tage fehlen', [I.werte[1]]],
    ['nirgends mehr eine Messung', I.werte.map(x => ({ ...x, weight: null }))],
    ['keine Liste', { filter: () => ({ error: 'x' }) }]
  ]) {
    I.werte = werte;
    await lauf(dir);
    assert.deepEqual(gewogen(dir), stand, was);
  }
  I.werteDown = 500;
  const r = await lauf(dir);
  assert.deepEqual(gewogen(dir), stand);
  assert.match(r.status.gewichtMsg, /^Intervals\.icu ist gerade nicht erreichbar/);
  assert.match(r.status.meldung, /Einheiten/, 'der Plan kommt trotzdem an');
});
test('Gewicht: Unsinniges kommt nicht an, und das aktuelle Gewicht ändert nur eine neue letzte Messung', async () => {
  const dir = ordner();
  gewogen(dir, { kg: 71, kgHist: [{ from: '2026-12-24', kg: 74 }] }); // 71 steht von Hand in der Datei
  I.werte = [
    tagWert('2026-12-10', 7.3, 18),
    tagWert('2026-12-11', 730, 18),
    tagWert('2026-12-12', 'viel', 18),
    tagWert('2026-12-13', 73.1, 'x'),
    tagWert('2026-12-14', 73.1, 99),
    tagWert('2026-12-15', 73.2, 18),
    tagWert('kein Datum', 73.1, 18),
    null
  ];
  await lauf(dir);
  assert.deepEqual(gewogen(dir), {
    kg: 71,
    kgHist: [{ from: '2026-12-15', kg: 73.2, fett: 18, src: 'icu' }, { from: '2026-12-24', kg: 74 }] // prettier-ignore
  });
});
// Intervals.icu trägt an Trainingstagen auch das Gewicht aus einem Profil ein, zum Beispiel aus dem bei Strava. Gemessen hat das niemand
test('Gewicht aus einem Profil zählt nicht, und schon geholtes verschwindet', async () => {
  const dir = ordner(),
    profil = ['2026-11-10', '2026-12-05', '2026-12-22', '2026-12-24'].map(tag => tagWert(tag, tag < '2026-12' ? 69 : 70)),
    geholt = profil.map(x => ({ from: x.id, kg: x.weight, src: 'icu' })),
    hand = [
      { from: '2026-11-17', kg: 70.35, fett: 15.1 },
      { from: '2026-12-12', kg: 70.7, fett: 15.3 }
    ];
  I.werte = profil;
  gewogen(dir, { kg: 71 });
  let r = await lauf(dir);
  assert.deepEqual(gewogen(dir), { kg: 71, kgHist: undefined }, 'nichts davon kommt an');
  assert.match(r.status.gewichtMsg, /^Noch keine Messung von der Waage\. .*Gewicht und Körperfett/);
  gewogen(dir, { kg: 70, kgHist: geholt });
  await lauf(dir);
  assert.deepEqual(gewogen(dir), { kg: 70, kgHist: [] }, 'das aktuelle Gewicht bleibt, auch wenn kein Eintrag übrig ist');
  gewogen(dir, { kg: 70, kgHist: [...geholt, ...hand].sort((a, b) => (a.from < b.from ? -1 : 1)) });
  await lauf(dir);
  assert.deepEqual(gewogen(dir), { kg: 70.7, kgHist: hand }, 'es gilt wieder die letzte echte Messung');
  I.werte = [...profil, tagWert(HEUTE, 70.45, 15.2)];
  r = await lauf(dir);
  assert.deepEqual(gewogen(dir), { kg: 70.5, kgHist: [...hand, { from: HEUTE, kg: 70.5, fett: 15.2, src: 'icu' }] });
  assert.equal(r.status.gewichtMsg, 'Letzte Messung vom Fr 25.12.');
});
test('Gewicht aus einem Profil ersetzt keine Messung vom selben Tag', async () => {
  const dir = ordner(),
    morgens = { from: '2026-12-24', kg: 70.4, fett: 15.2, src: 'icu' };
  gewogen(dir, {});
  I.werte = [tagWert('2026-12-24', 70.35, 15.2)];
  await lauf(dir);
  assert.deepEqual(gewogen(dir), { kg: 70.4, kgHist: [morgens] });
  I.werte = [tagWert('2026-12-24', 72, 15.2)]; // nach dem Training
  let r = await lauf(dir);
  assert.deepEqual(gewogen(dir), { kg: 70.4, kgHist: [morgens] });
  assert.equal(r.status.gewichtMsg, 'Letzte Messung vom Do 24.12.');
  // War das Training zuerst da, fehlt die Messung. Das steht dann auch da
  I.werte.push(tagWert(HEUTE, 72, 15.4));
  r = await lauf(dir);
  assert.deepEqual(gewogen(dir), { kg: 70.4, kgHist: [morgens] });
  assert.match(r.status.gewichtMsg, /^Das Gewicht vom Fr 25\.12\. zählt nicht: .*Profil.*„Fortschritt“/);
  // Von Hand eingetragen gilt es, und das Körperfett kommt dazu
  gewogen(dir, { kg: 70.6, kgHist: [morgens, { from: HEUTE, kg: 70.6 }] });
  r = await lauf(dir);
  assert.deepEqual(gewogen(dir), { kg: 70.6, kgHist: [morgens, { from: HEUTE, kg: 70.6, fett: 15.4 }] });
  assert.equal(r.status.gewichtMsg, 'Letzte Messung vom Fr 25.12.');
  // Dort gelöscht: Dann war die Messung falsch, und das Profilgewicht hält sie nicht
  I.werte = [tagWert('2026-12-24', 72), tagWert(HEUTE, 72, 15.4)];
  await lauf(dir);
  assert.deepEqual(gewogen(dir), { kg: 70.6, kgHist: [{ from: HEUTE, kg: 70.6, fett: 15.4 }] });
});

/* ---------- Runden vom Gerät ---------- */
const DREI = [
    [0, 600, 5000],
    [600, 900, 7500],
    [1500, SEK - 1500, 6000]
  ],
  RUNDEN = fitDatei({ messungen: [0, 1, 2], runden: DREI });

test('Runden kommen aus der Originaldatei mit', async () => {
  const dir = ordner(fahrt('i1', '2026-12-24'));
  I.dateien.i1 = RUNDEN;
  await lauf(dir);
  assert.deepEqual(new Ordner(dir).act.get('i1').rd, DREI);
});
test('Runden: erst nicht erreichbar, dann nachgeholt, geprüfter Puls bleibt', async () => {
  const dir = ordner(fahrt('i1', '2026-12-24')),
    lies = () => new Ordner(dir).act.get('i1');
  I.dateien.i1 = 500;
  await lauf(dir);
  assert.equal(lies().rd, undefined);
  const a = geprueft(dir, 'i1');
  I.dateien.i1 = RUNDEN;
  await lauf(dir);
  assert.deepEqual(lies(), { ...a, rd: DREI });
  I.rufe = [];
  await lauf(dir);
  assert.ok(!I.rufe.some(r => r.includes('/file')), 'danach fragt der Abgleich nicht mehr');
});
test('Ohne Originaldatei oder mit einer einzigen Runde bleibt die Liste leer', async () => {
  const dir = ordner(fahrt('i1', '2026-12-24'), fahrt('i2', '2026-12-23'), fahrt('i3', '2026-12-22'));
  I.dateien.i2 = fitDatei({ runden: [[0, SEK, 18000]] });
  I.dateien.i3 = Buffer.from('<gpx></gpx>');
  await lauf(dir);
  for (const id of ['i1', 'i2', 'i3']) assert.deepEqual(new Ordner(dir).act.get(id).rd, [], id);
});
test('FIT-Datei lesen: beide Byte-Reihenfolgen, Zeit ab der ersten Messung, gepackt, beschädigt', () => {
  const runden = [
      [2, 100, 300],
      [102, 50, null]
    ],
    soll = [
      [0, 100, 300],
      [100, 150, null]
    ];
  for (const gross of [false, true]) {
    const b = fitDatei({ messungen: [2, 3], runden, gross });
    assert.deepEqual(fitRunden(b), soll);
    assert.deepEqual(fitRunden(gzipSync(b)), soll);
  }
  assert.deepEqual(fitRunden(fitDatei({ messungen: [], runden })), []);
  for (const x of ['', 'kein FIT, sondern Text']) assert.equal(fitRunden(Buffer.from(x)), null);
  const b = fitDatei({ runden });
  for (let n = 0; n < b.length; n++) fitRunden(b.subarray(0, n)); // darf nie abstürzen oder hängen
});
