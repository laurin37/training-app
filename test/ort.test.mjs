// Indoor und Outdoor: was die App je Ort zeigt, womit sie rechnet und womit sie vergleicht
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { D, T } from '../scripts/lib/daten.mjs';
import { warte } from './dom.mjs';
import { HEUTE, welt } from './welt.mjs';

const DOCH = '2027-02-24', // indoor geplant, draußen gefahren
  SONNTAG = '2027-03-07'; // draußen geplant und gefahren

test('Ort einer Einheit: gefahren, geplant, andere Sportarten', () => {
  assert.equal(T.ort({ sport: 'ride', sec: 60, in: 1 }), 'Indoor');
  assert.equal(T.ort({ sport: 'ride', sec: 60 }), 'Outdoor');
  assert.equal(T.ort({ sport: 'ride', in: 0 }), 'Outdoor');
  assert.equal(T.ort({ sport: 'ride' }), 'Indoor', 'Pläne ohne Angabe sind indoor');
  assert.equal(T.ort({ sport: 'run', sec: 60 }), '');
});

test('Zwei Radeinheiten am selben Tag: drinnen gehört zu drinnen, draußen zu draußen', () => {
  const plan = [
      { id: 'i', sport: 'ride', dur: 3600, in: 1 },
      { id: 'o', sport: 'ride', dur: 3900, in: 0 }
    ],
    acts = [
      { id: 'a', sport: 'ride', sec: 3650, start: '08:00' },
      { id: 'b', sport: 'ride', sec: 3850, start: '17:00', in: 1 }
    ];
  assert.deepEqual(
    T.matchDay(plan, acts).rows.map(r => r.acts.map(a => a.id)),
    [['b'], ['a']]
  );
  // Nur eine Einheit geplant: Der andere Ort trennt sie nicht
  assert.equal(T.matchDay([plan[0]], [acts[0]]).rows[0].acts.length, 1);
});

test('Geschätzte Belastung aus NP rechnet mit der FTP des Orts', () => {
  const cfg = { ftpHist: [{ from: '2027-01-01', in: 200, out: 250 }] },
    a = x => ({
      sport_type: 'Ride',
      start_local: '2027-02-01T10:00:00',
      name: 'NP: 200',
      ...x,
      summary: { moving_time: 3600, distance: 3e4 }
    });
  assert.equal(Math.round(T.estTss(a({}), 'ride', cfg)), 64);
  assert.equal(Math.round(T.estTss(a({ is_trainer: true }), 'ride', cfg)), 100);
});

test('Ein Ramp draußen zählt in der Prognose umgerechnet', () => {
  const cfg = { ramp: { ftp: 0.634 }, outFactor: 1.05 },
    [m] = T.F.messungen([{ date: '2027-01-01', kind: 'ramp', best: 400, ftp: 242, in: 0 }], cfg);
  assert.equal(m.art, 'ramp', 'beste Minute und FTP passen zusammen');
  assert.equal(m.w, 242);
});

test('Puls bei 150 W vergleicht nie indoor mit outdoor', async () => {
  const a = await welt().oeffne(),
    E = a.T.env(),
    c = a.T.B.changes(E, [D.add(HEUTE, -34), HEUTE], [D.add(HEUTE, -69), D.add(HEUTE, -35)]).find(x => x.w.k === 'h150'),
    n = E.rides.filter(x => x.a.in && x.a.hr150 != null && x.a.date >= D.add(HEUTE, -34)).length;
  assert.equal(c.n, 'Puls bei 150 W, indoor');
  assert.equal(c.nb, n);
});

test('Kalender und Übersicht zeigen bei jeder Radeinheit den Ort', async () => {
  const a = await welt().oeffne();
  assert.match(a.text(), /FTP indoor\s*230 W\s*outdoor 242/);
  a.T.go({ view: 'kalender', mode: 'woche', date: SONNTAG });
  const l = a.T.$$('.ses.ride');
  assert.ok(l.length > 3);
  for (const x of l) assert.match(x.textContent, x.dataset.d === SONNTAG ? /Outdoor/ : /Indoor/);
  for (const x of a.T.$$('.ses.gym')) assert.doesNotMatch(x.textContent, /Indoor|Outdoor/);
  assert.match(a.text(), /Rad: \d:\d+ h? ?indoor, \d:\d+ h? ?outdoor/);
});

test('Indoor geplant, draußen gefahren: Soll-Watt mit der Outdoor-FTP', async () => {
  const a = await welt().oeffne(),
    p = a.T.plans().find(x => x.date === DOCH && x.sport === 'ride');
  a.T.go({ view: 'kalender', mode: 'tag', date: DOCH, einheit: p.id });
  assert.match(a.text(), /Geplant war indoor\. Die Soll-Watt gelten hier für deine FTP outdoor, 242 W\./);
  const soll = a.T.planOf({ ...p, in: 0 }).np;
  assert.ok(soll > a.T.planOf(p).np);
  assert.match(a.text(), new RegExp(`NP\\s*${Math.round(soll)} W`));
});

test('Test draußen: Outdoor-FTP gemessen, Indoor-FTP umgerechnet', async () => {
  const w = welt(),
    a = await w.oeffne();
  a.T.go({ view: 'einstellungen' });
  a.tippe('#t-best', '400');
  a.$('#t-ort').value = '0';
  a.$('#t-ort').melde('input');
  assert.match(a.$('#t-out').textContent, /^FTP 242 W indoor .* 254 W outdoor$/);
  a.$('#f-test').melde('submit');
  await warte(20);
  await a.fertig();
  const f = w.lies('config/main').ftpHist.at(-1),
    t = w.lies(`test/${HEUTE}-ramp`);
  assert.deepEqual([f.in, f.out], [242, 254]);
  assert.deepEqual([t.best, t.ftp, t.in], [400, 242, 0]);
  assert.equal(w.lies('config/main').cp, Math.round((400 * 0.667) / 1.05));
});

test('Radeinheit eintragen: Ort wählen, auch ohne Strecke', async () => {
  for (const [wert, drin] of [
    ['0', undefined],
    ['1', 1]
  ]) {
    const w = welt(),
      a = await w.oeffne(),
      setze = (k, v) => (a.$('#g-' + k).value = v);
    a.T.logDlg({ d: HEUTE });
    setze('sport', 'ride');
    setze('name', 'Von Hand');
    setze('dauer', '1:10');
    setze('ort', wert);
    a.$('#f-log').melde('submit');
    await a.fertig();
    assert.equal(Object.values(w.inhalt()).find(x => x.name === 'Von Hand').in, drin);
  }
});

test('Fortschritt, Rad: Thema Indoor und Outdoor', async () => {
  const a = await welt().oeffne();
  a.T.go({ view: 'fortschritt', sport: 'ride', auf: { 'ride-ort': true } });
  assert.ok(a.$('#c-ort svg'));
  assert.match(a.$('#th-ride-ort').textContent, /% der Radzeit indoor/);
  assert.match(a.$('#th-ride-ort').textContent, /FTP heute\s*230\sW\s*242\sW/);
});
