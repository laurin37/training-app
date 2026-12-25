// Austausch mit Intervals.icu gegen einen nachgebauten Dienst
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { abgleich } from '../scripts/abgleich.mjs';
import { D, Ordner, T } from '../scripts/lib/daten.mjs';
import { beispiel, strom } from './beispiel.mjs';

const HEUTE = '2026-12-25',
  JETZT = new Date('2026-12-25T10:00:00Z'),
  I = {};
const leer = () => Object.assign(I, { ev: new Map(), n: 9000, akt: [], stroeme: {}, down: 0, rufe: [], uidOk: true, schlecht: null });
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
    if (m === 'GET' && p === '/activities')
      return zurueck(
        200,
        I.akt.filter(x => x.start_date_local.slice(0, 10) >= u.searchParams.get('oldest'))
      );
    const s = p.match(/^\/activity\/(\w+)\/streams\.json$/);
    if (s) return I.stroeme[s[1]] ? zurueck(200, I.stroeme[s[1]]) : zurueck(404, { error: 'none' });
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
const kommend = dir => [...new Ordner(dir).plan.values()].filter(p => p.date >= HEUTE);
const kanaele = s =>
  Object.entries({ time: s.time, watts: s.watts, heartrate: s.heart_rate, cadence: s.cadence }).map(([type, data]) => ({ type, data }));

test('Plan anlegen, danach Ruhe, ändern, verschieben, ausfallen lassen, löschen', async () => {
  leer();
  const dir = beispiel({ t: HEUTE }),
    k = kommend(dir),
    r = await lauf(dir);
  assert.equal(I.ev.size, k.length);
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
  I.akt.shift();
  await lauf(dir);
  o = new Ordner(dir);
  assert.equal(o.act.has('i3'), false);
  assert.ok(o.act.has('777'));
  assert.equal(o.lies('trace', 'i3'), null);
});
test('Unlesbare Datei hält den Rest nicht auf', async () => {
  leer();
  const dir = beispiel({ t: HEUTE }),
    n = kommend(dir).length,
    { writeFileSync } = await import('node:fs');
  writeFileSync(join(dir, 'plan', '2026-12-30-run.json'), '{"date": "2026-12-30",');
  const r = await lauf(dir);
  assert.equal(I.ev.size, n);
  assert.match(r.status.meldung, /Unlesbar: plan\/2026-12-30-run\.json/);
  assert.match(readFileSync(join(dir, 'plan', '2026-12-30-run.json'), 'utf8'), /^\{"date"/);
});
