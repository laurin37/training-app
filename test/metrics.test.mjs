// Kennzahlen, Pulsprüfung und Auswertungen mit erfundenen Daten
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { D, Ordner, T, TM, umgebung } from '../scripts/lib/daten.mjs';
import { beispiel, strom } from './beispiel.mjs';

const GA = '- 10m ramp 45-65% 90rpm\n- 70m 66% 88rpm\n- 5m 50% 85rpm',
  cfg = { hfMax: 190, lthr: 172, ftpHist: [{ from: '2026-01-01', in: 230, out: 242 }] };
const act = (s, alt) =>
  T.actFull({ id: 'x', date: '2026-12-01', start: '12:00', sport: 'ride', in: 1, sec: s.time.length, name: 'x' }, s, cfg, alt);

test('Normalisierte Leistung und Belastung', () => {
  const s = strom('- 60m 100%', 230),
    r = TM.analyse(s, { ftp: 230, indoor: 1 });
  assert.ok(Math.abs(r.np - 230) <= 2);
  assert.ok(Math.abs(r.tss - 100) <= 2);
  assert.equal(TM.plan('Main 3x\n- 15m 90%\n- 5m 50%', 230, 'ride').sec, 3600);
});
test('Saubere Pulskurve zählt ganz, Ausfall und Zappeln nicht', () => {
  assert.equal(act(strom(GA, 230)).act.hrq, 100);
  const l = act(strom(GA, 230, { luecke: [1200, 2400] })).act;
  assert.deepEqual(
    l.hrOk.map(x => x.map(v => Math.round(v / 60))),
    [
      [0, 20],
      [40, 85]
    ]
  );
  const z = act(strom(GA, 230, { rauschen: [3000, 4200] })).act;
  assert.ok(
    z.hrOk.every(([a, b]) => b <= 3060 || a >= 4140),
    JSON.stringify(z.hrOk)
  );
});
test('Pulswerte kommen nur aus gültigen Abschnitten', () => {
  const s = strom(GA, 230, { rauschen: [3000, 4200] }),
    r = act(s),
    ganz = T.actPuls(r.act, r.trace, [[0, 5100]], cfg, 1),
    teil = T.actPuls(r.act, r.trace, [[0, 2700]], cfg, 1);
  assert.ok(ganz.hrMax > r.act.hrMax + 8);
  assert.equal(teil.hrq, 53);
  assert.equal(teil.dec, undefined);
  assert.ok(teil.hr150);
  assert.equal(T.actPuls(r.act, r.trace, [], cfg, 1).hr, undefined);
  assert.equal(teil.hrBy, 1);
  assert.deepEqual(teil.hrAuto, r.act.hrOk);
});
test('Von Hand geprüfte Abschnitte überstehen einen neuen Import', () => {
  const s = strom(GA, 230),
    r = act(s),
    m = T.actPuls(r.act, r.trace, [[600, 3000]], cfg, 1),
    n = act(s, m).act;
  assert.deepEqual(n.hrOk, [[600, 3000]]);
  assert.equal(n.hrBy, 1);
  assert.equal(n.hrq, m.hrq);
});
test('Abschnitte markieren', () => {
  assert.deepEqual(TM.mark([[0, 1000]], 300, 500, 0, 1000), [
    [0, 300],
    [500, 1000]
  ]);
  assert.deepEqual(
    TM.mark(
      [
        [0, 300],
        [500, 1000]
      ],
      200,
      600,
      1,
      1000
    ),
    [[0, 1000]]
  );
  assert.deepEqual(TM.mark([], 100, 203, 1, 1000), [[100, 205]]);
  assert.deepEqual(TM.mark([[100, 200]], 0, 1000, 0, 1000), []);
});
test('Sätze lesen', () => {
  assert.deepEqual(T.leseSaetze('60×8 60x8 55,5*10'), [
    [60, 8],
    [60, 8],
    [55.5, 10]
  ]);
  assert.deepEqual(T.leseSaetze('3×60×8'), [
    [60, 8],
    [60, 8],
    [60, 8]
  ]);
  assert.deepEqual(T.leseSaetze('0×12kg quatsch'), [[0, 12]]);
});
test('Auswertung erkennt, dass der Puls bei gleicher Leistung sinkt', () => {
  const t = '2026-12-25',
    E = umgebung(new Ordner(beispiel({ t })), t),
    j = [D.add(t, -41), t],
    d = [D.add(t, -83), D.add(t, -42)],
    q = T.B.pulsLeistung(E, j, d);
  assert.equal(q.ok, 1);
  assert.ok(q.d < -2 && q.p < 0.05);
  assert.equal(T.B.changes(E, j, d).find(c => c.w.k === 'h150').u, 'besser');
  assert.ok(T.B.pairs(E).all > 10);
  assert.ok(T.B.key(E).length > 15);
  assert.deepEqual(T.B.pairs(E), T.B.pairs(E), 'gleiche Daten, gleiches Ergebnis');
});
test('Zu wenig Daten werden auch so benannt', () => {
  const E = { acts: [], days: new Map(), plans: [], actsBy: new Map(), rows: [], rides: [], cfg, today: '2026-12-25' };
  assert.deepEqual(T.B.changes(E, ['2026-12-01', '2026-12-25'], ['2026-11-01', '2026-11-30']), []);
  assert.equal(T.B.pulsLeistung(E, ['a', 'b'], ['a', 'b']).ok, 0);
  assert.equal(T.B.pair(E, 'form', 'legs').why, 'wenig');
});
test('Belastung: Kraft zählt über Dauer und Anstrengung, das Rad bleibt für sich lesbar', () => {
  const t = '2027-03-10',
    gym = { id: 'g', date: '2027-03-09', start: '08:00', sport: 'gym', sec: 3600 },
    rad = { id: 'r', date: '2027-03-09', start: '17:00', sport: 'ride', sec: 3600, tss: 50 };
  assert.deepEqual(
    [gym, { ...gym, rpe: 8 }, { ...gym, leicht: 1 }, { sport: 'gym', dur: 3600, title: 'Unterkörper 1, leicht' }, rad].map(T.tssVon),
    [36, 64, 16, 16, 50]
  );
  const letzte = (plans, nur, acts = [gym, rad]) => T.load(acts, plans, [], t, t, nur).map(x => x.l);
  assert.deepEqual(letzte([]), [86, 0]);
  assert.deepEqual(letzte([], 'ride'), [50, 0]);
  // Heute: Morgens Kraft gemacht, die Radeinheit am Abend steht noch an und zählt trotzdem schon
  const plan = { id: 'p', date: t, sport: 'ride', type: 'ga', dur: 3600, tss: 60 },
    kraft = { id: 'k', date: t, sport: 'gym', type: 'ok', dur: 3600, title: 'Oberkörper 1' };
  assert.deepEqual(letzte([plan, kraft], '', [gym, rad, { ...gym, id: 'g2', date: t, rpe: 5 }]), [86, 85]);
  assert.deepEqual(letzte([{ ...plan, status: 'skipped' }], '', [gym, rad]), [86, 0]);
});
test('Form: in den ersten sechs Wochen ohne Wert, danach der Abstand von Fitness und Ermüdung', () => {
  const t = '2027-03-10',
    acts = Array.from({ length: 60 }, (_, i) => ({ id: 'a' + i, date: D.add(t, i - 59), sport: 'ride', sec: 3600, tss: 60 })),
    L = T.load(acts, [], [], t, t);
  assert.equal(L.length, 60);
  assert.equal(
    L.findIndex(x => T.formPct(x) != null),
    42
  );
  for (const x of [L[10], null]) assert.deepEqual([T.formZahl(x), T.formText(T.formPct(x))], ['–', 'noch zu früh']);
  assert.deepEqual(
    [59, 40, 50].map(f => T.formZahl({ c: 50, f })),
    ['−18\u00a0%', '+20\u00a0%', '0\u00a0%']
  );
});
test('Pause vor dem Lauf: Vergleich erst ab je drei Läufen mit und ohne Schmerzen', () => {
  const acts = [
      ['2027-02-01', 'schmerzfrei'],
      ['2027-02-03', 'tut weh'],
      ['2027-02-07', 'ohne Schmerzen'],
      ['2027-02-09', 'Schmerzen'],
      ['2027-02-14', 'schmerzfrei'],
      ['2027-02-15', 'mit Schmerzen'],
      ['2027-02-19', 'ohne Schmerzen'],
      ['2027-02-22', 'schöne Runde'] // ohne Angabe
    ].map(([date, txt]) => ({ id: date, date, start: '07:00', sport: 'run', sec: 1800, km: 5, txt })),
    pause = l => T.B.laufPause({ acts: l, days: new Map(), today: '2027-03-10' }),
    p = pause(acts);
  assert.deepEqual([p.ohne, p.mit, p.n], [4, 2, 6]);
  assert.ok(p.p > 0 && p.p <= 1);
  assert.deepEqual([p.tage.has('2027-02-01'), p.tage.get('2027-02-03'), p.tage.get('2027-02-22')], [false, 2, 3]);
  const wenig = pause(acts.slice(0, 5));
  assert.deepEqual([wenig.mit, wenig.p, wenig.tage.size], [undefined, undefined, 4]);
  assert.equal(pause([]).n, 0);
});
test('Ampel: Beine, Schlaf, Ermüdung, Krankheit und Schmerzen in der Brust', () => {
  const rad = { sport: 'ride', type: 'vo2', key: 1 },
    uk = { sport: 'gym', type: 'uk' },
    ga = { sport: 'ride', type: 'ga' },
    k = (l, c, form = 0) => (T.ampel(l, c, form) || {}).k,
    gut = { legs: 3, sleep: 7 };
  assert.equal(k([rad], gut), 'gruen');
  assert.equal(k([rad], undefined), 'offen');
  assert.equal(k([rad], { legs: 2 }), 'offen');
  assert.equal(k([rad], { legs: 4 }), 'gelb', 'was auffällt, zählt auch ohne die zweite Angabe');
  assert.equal(k([rad], { legs: 4, sleep: 6.5 }), 'rot');
  assert.equal(k([rad], gut, -31), 'gelb');
  assert.match(T.ampel([uk], { legs: 4, sleep: 8 }, 0).t, /Schwere Beine\. Starte das Training leicht/);
  assert.equal(k([ga], { legs: 5, sleep: 5 }), undefined, 'lockere Einheiten brauchen keine Ampel');
  assert.equal(k([ga], { ...gut, krank: 1 }), 'rot');
  assert.equal(k([], { ...gut, krank: 1 }), undefined);
  assert.match(T.ampel([], { ...gut, weh: 1, wo: 'Brust' }, 0).t, /ärztlich abklären/);
  assert.equal(k([rad], { ...gut, weh: 0, wo: 'Brust' }), 'gruen');
});
test('Beine und harte Radeinheit am selben Tag', () => {
  const d = '2027-03-10',
    rad = { id: 'r', sport: 'ride', type: 'sst', date: d },
    uk = { id: 'u', sport: 'gym', type: 'uk', date: d },
    by = l => new Map([[d, l]]);
  assert.deepEqual(T.konflikte(uk, d, by([rad])), ['Am selben Tag steht eine harte Radeinheit.']);
  assert.deepEqual(T.konflikte(rad, d, by([uk])), ['Am selben Tag ist Beintraining.']);
  assert.deepEqual(T.konflikte(uk, d, by([{ ...rad, type: 'ga' }])), []);
  assert.deepEqual(T.konflikte({ ...uk, type: 'ok' }, d, by([rad])), []);
});
test('Laufen ohne Schmerzen: Der Folgetag zählt mit, Schmerzen setzen zurück', () => {
  const heute = '2027-03-10', // Mittwoch
    lauf = date => ({ id: date, date, sport: 'run', sec: 1800, name: 'Lauf' }),
    woche = m => [0, 2, 4].map(i => D.add(m, i)),
    tage = [...woche('2027-02-22'), ...woche('2027-03-01')],
    check = l => new Map(l.flatMap(d => [d, D.add(d, 1)]).map(d => [d, { date: d, weh: 0 }])),
    ziel = (t, days) => T.laufZiel(t.map(lauf), days, [4, 3, 30], heute);
  assert.equal(ziel(tage, check(tage)).da, 2);
  const offen = check(tage);
  offen.delete('2027-03-06');
  assert.equal(ziel(tage, offen).da, 0, 'ohne Angabe am Folgetag ist die letzte Woche nicht voll');
  const jetzt = [...tage, '2027-03-08'],
    c = check(tage).set('2027-03-08', { weh: 0 });
  assert.deepEqual(ziel(jetzt, c).jetzt, { gut: 0, warten: 1, weh: false });
  assert.equal(ziel(jetzt, c.set('2027-03-09', { weh: 2, wo: 'Schulter' })).jetzt.gut, 1, 'die Schulter hat mit dem Laufen nichts zu tun');
  assert.deepEqual(
    [ziel(jetzt, c.set('2027-03-09', { weh: 1, wo: 'Knöchel' }))].map(z => [z.da, z.jetzt.weh]),
    [[0, true]]
  );
  // Der Tages-Check geht der Notiz vor
  const a = { ...lauf('2027-03-08'), txt: 'ohne Schmerzen' };
  assert.equal(T.laufWeh(a, new Map()), 1);
  assert.equal(T.laufWeh(a, new Map([['2027-03-08', { weh: 1 }]])), 0);
});
test('Ausdauer und Kraft im Vergleich', () => {
  const tests = [
      { date: '2027-01-01', ftp: 200 },
      { date: '2027-02-10', ftp: 210 }
    ],
    reihe = kg => ({ l: kg.map((x, i) => ({ d: D.add('2027-01-20', 7 * i), n: 'Bankdrücken', a: {}, s: [[x, 8]] })) }),
    q = T.B.beides(tests, [reihe([60, 60, 60, 60]), reihe([50, 50, 50, 50]), reihe([40, 40, 41, 41])], '2027-01-10');
  assert.deepEqual([q.ur, Math.round(q.pr), q.uk, q.n], ['stärker', 5, 'gehalten', 3]);
  assert.equal(q.rad[0][0], '2027-01-10', 'der Test davor ist der Ausgangspunkt');
  assert.equal(q.kraft.length, 4);
  assert.deepEqual(
    [T.B.beides([], [], '2027-01-10')].map(x => [x.ur, x.uk]),
    [[null, null]]
  );
});
