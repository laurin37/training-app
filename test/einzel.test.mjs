// Analyse einer einzelnen Einheit: Entkopplung, Blöcke, Runden, ähnliche Einheiten
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ordner, T, TM } from '../scripts/lib/daten.mjs';
import { strom } from './beispiel.mjs';
import { bis, warte } from './dom.mjs';
import { VORLAGE, welt } from './welt.mjs';

const { Z } = T,
  o = new Ordner(VORLAGE),
  cfg = o.cfg,
  acts = o.acts(),
  spur = a => o.lies('trace', a.id),
  fahrt = (code, ftp = 230) => {
    const kopf = { id: 'x', date: '2027-03-01', start: '10:00', sport: 'ride', in: 1, sec: TM.plan(code, ftp, 'ride').sec },
      f = T.actFull(kopf, strom(code, ftp), cfg);
    return [f.act, f.trace];
  },
  // Lauf mit festem Tempo je Abschnitt: [Sekunden, m/s, Puls]
  lauf = teile => {
    const s = { time: [], velocity_smooth: [], heart_rate: [], cadence: [] };
    for (const [n, v, h] of teile)
      for (let i = 0; i < n; i++) {
        s.time.push(s.time.length);
        s.velocity_smooth.push(v);
        s.heart_rate.push(h + (i % 3)); // ein Puls ohne jede Schwankung gilt als hängender Gurt
        s.cadence.push(84);
      }
    const km = teile.reduce((x, [n, v]) => x + (n * v) / 1000, 0),
      f = T.actFull({ id: 'l', date: '2027-03-01', start: '10:00', sport: 'run', sec: s.time.length, km }, s, cfg);
    return [f.act, f.trace];
  };

test('Entkopplung: derselbe Wert wie in der Statistik, dazu beide Hälften und der Verlauf', () => {
  const l = acts.filter(a => a.dec != null);
  assert.ok(l.length > 5);
  for (const a of l) {
    const r = Z.entkopplung(a, spur(a), cfg);
    assert.equal(r.dec, a.dec, a.name + a.date);
    assert.equal(r.min, a.decMin);
    assert.equal(r.grob, '');
    assert.ok(r.pts.length > 8);
  }
});

test('Entkopplung: kurze Fahrt nur als Anhaltspunkt, sonst mit Grund', () => {
  const [a, tr] = fahrt('- 10m ramp 45-65%\n- 45m 66%\n- 5m 50%');
  assert.equal(a.dec, undefined, 'zählt nicht für die Statistik');
  const r = Z.entkopplung(a, tr, cfg);
  assert.equal(r.grob, 'kurz');
  assert.ok(r.dec > 0 && r.dec < 5);
  assert.equal(Z.entkopplung(...fahrt('- 40m 66%'), cfg).grund, 'kurz');
  assert.equal(Z.entkopplung({ ...a, hrOk: [[0, 1200]] }, tr, cfg).grund, 'puls');
  assert.equal(Z.entkopplung(a, { ...tr, h: undefined }, cfg).grund, 'gurt');
  assert.equal(Z.entkopplung(a, { ...tr, w: undefined }, cfg).grund, 'daten');
  assert.equal(Z.entkopplung(...fahrt('Main Set 5x\n- 4m 115%\n- 6m 50%'), cfg), null, 'bei Intervallen kein Thema');
  assert.equal(Z.entkopplung({ ...a, sport: 'swim' }, tr, cfg), null);
});

test('Entkopplung beim Laufen: Meter je Schlag', () => {
  const [a, tr] = lauf([
      [2250, 3, 140],
      [1950, 3, 154]
    ]),
    r = Z.entkopplung(a, tr, cfg);
  assert.equal(r.lauf, true);
  assert.equal(r.grob, '');
  assert.ok(Math.abs(r.dec - (1 - 141 / 155) * 100) < 0.6, String(r.dec));
  assert.ok(Math.abs(r.a.ef - 180 / 141) < 0.02);
});

test('Blöcke: Einfahren gehört nicht dazu, Trend und Erholung stimmen', () => {
  const iv = [
    [600, 180, 200],
    [900, 1200, 210],
    [2400, 1200, 212],
    [3900, 1150, 205]
  ];
  assert.deepEqual(Z.gruppe(iv), [1, 2, 3]);
  assert.deepEqual(Z.gruppe([]), []);
  const [a, tr] = fahrt('Warmup\n- 15m 55%\n\nMain Set 4x\n- 4m 115%\n- 4m 50%\n\nCooldown\n- 5m 50%'),
    l = Z.bloecke(a, Z.spur(a, tr, cfg)),
    t = Z.trend(l);
  assert.equal(l.length, 4);
  assert.ok(Z.intervalle(a));
  assert.ok(
    l.every(x => x.erh > 20 && x.erh < 60),
    JSON.stringify(l.map(x => x.erh))
  );
  assert.ok(Math.abs(t.w) < 1 && t.hr >= 0 && t.ef < 1);
  assert.equal(Z.trend(l.slice(0, 1)), null);
  assert.equal(Z.bloecke(a, null)[0].erh, null, 'auch ohne Verlauf');
});

test('Runden: Laufen je Kilometer, Rad nach Zeit', () => {
  const [a, tr] = lauf([
      [1000, 3, 140],
      [1000, 2.5, 150]
    ]),
    r = Z.runden(a, tr, cfg);
  assert.equal(r.nach, 'km');
  assert.equal(r.l.length, 6, '5,5 km: der halbe Kilometer am Ende zählt noch');
  assert.ok(Math.abs(r.l[0].v - 3) < 0.05 && Math.abs(r.l[4].v - 2.5) < 0.05);
  assert.ok(Math.abs(r.l[0].hr - 141) < 1.5);
  const [b, tb] = fahrt('- 60m 66%'),
    q = Z.runden(b, tb, cfg);
  assert.deepEqual([q.nach, q.je, q.l.length], ['min', 10, 6]);
  assert.ok(q.l.every(x => Math.abs(x.w - 152) < 3 && x.dauer === 600));
  assert.equal(Z.runden(b, null, cfg), null);
});

test('Runden vom Gerät: Pausen zählen nicht, Strecke und Tempo aus der Datei', () => {
  const [a, tr] = lauf([
      [1000, 3, 140],
      [1000, 2.5, 150]
    ]),
    // 1000 s laufen, 300 s Pause, weiter
    time = Array.from({ length: 2000 }, (_, i) => i + (i < 1000 ? 0 : 300)),
    runden = [
      [0, 500, 1500],
      [500, 1400, 1700],
      [1400, 2300, 2300]
    ];
  assert.deepEqual(TM.rundenLage({ time }, runden), [
    [0, 500, 1500],
    [500, 600, 1700],
    [1100, 900, 2300]
  ]);
  assert.deepEqual(TM.rundenLage({ time }, [[0, 2300, 5500]]), []);
  a.rd = [
    [0, 500, 1550],
    [500, 1500, 3950]
  ];
  const r = Z.runden(a, tr, cfg, true);
  assert.equal(r.nach, 'rd');
  assert.ok(Math.abs(r.l[0].v - 3.1) < 0.001 && r.l[1].dauer === 1500);
  assert.ok(Math.abs(r.l[1].hr - 147.7) < 1.5);
  assert.equal(Z.runden({ ...a, rd: [] }, tr, cfg, true), null);
  assert.equal(Z.runden(a, tr, cfg).nach, 'km', 'Kilometer gibt es weiter');
});

test('Ähnliche Einheiten: nur Vergleichbares, mehr Watt allein gilt nicht als effizienter', () => {
  const a = acts.filter(x => x.sport === 'ride' && Z.intervalle(x) && x.name.startsWith('VO2max')).pop(),
    r = Z.aehnlich(a, acts, cfg);
  assert.ok(r.n >= 3);
  assert.ok(r.l.every(q => q.a.name === a.name));
  assert.equal(r.l.length, r.n + 1);
  // Gleicher Körper, 10 W mehr und der Puls dazu: gleich effizient
  const g = (n, w, hr) => ({
      ...{ id: 'g' + n, date: '2027-01-0' + n, start: '10:00', sport: 'ride', in: 1, ftp: 230, sec: 5400 },
      st: [15, 25, 35].map(m => [m, w, hr, 88])
    }),
    l = [g(1, 150, 130), g(2, 150, 130), g(3, 160, 134.2), g(4, 150, 124)];
  assert.ok(Math.abs(Z.aehnlich(l[2], l.slice(0, 3), cfg).d) < 0.01);
  const x = Z.aehnlich(l[3], l, cfg);
  assert.ok(Math.abs(x.dhr + 6) < 0.01);
  assert.equal(x.besser, 3);
  assert.equal(Z.aehnlich({ ...l[0], in: 0 }, l, cfg).n, 0, 'draußen ist nicht drinnen');
  assert.equal(Z.aehnlich({ ...l[0], st: [] }, l, cfg), null);
});

test('Einheit: Entkopplung, umschaltbare Blöcke, Vergleich', async () => {
  const w = welt(),
    a = await w.oeffne(),
    zeig = async x => {
      a.T.go({ view: 'kalender', mode: 'tag', einheit: x.id });
      await bis(() => a.$('.einzel') && a.$('.einzel').textContent, 'Analyse da');
      await warte(20);
      return a.text('.einzel');
    },
    letzte = n => acts.filter(x => x.name.startsWith(n) && x.hrq > 95).pop();
  const lang = await zeig(letzte('Lange'));
  assert.match(lang, /Entkopplung \d,\d %: stabil/);
  assert.match(lang, /als sonst|wie sonst/);
  const text = await zeig(letzte('VO2max'));
  assert.match(text, /5 × [34]:\d\d, Ø \d+ W bei \d+ bpm/);
  assert.doesNotMatch(text, /Entkopplung nicht/);
  const knopf = n => a.$$('.einzel .seg button').find(b => b.dataset.n === n);
  assert.equal(knopf('hr').getAttribute('aria-pressed'), 'true');
  knopf('w').onclick();
  assert.equal(knopf('w').getAttribute('aria-pressed'), 'true');
  assert.match(a.text('.einzel'), /Soll/);
});

test('Lauf auf seiner Seite: Pace, Puls und Kadenz im Verlauf, Runden und Kilometer umschaltbar', async () => {
  const w = welt(),
    [act, trace] = lauf([
      [1000, 3, 140],
      [1000, 2.5, 150]
    ]);
  act.rd = [
    [0, 1000, 3000],
    [1000, 1000, 2500]
  ];
  w.lege('act/l', { ...act, date: '2027-03-09', id: undefined });
  w.lege('trace/l', { ...trace, id: undefined });
  const a = await w.oeffne();
  a.T.go({ view: 'kalender', mode: 'tag', einheit: 'l' });
  await bis(() => a.$('.einzel') && a.$('.einzel').textContent, 'Analyse da');
  await warte(20);
  assert.match(a.text('.einzel'), /Runde 1 war die schnellste: 5:33 min\/km/);
  assert.match(a.text(), /Ø Kadenz ?168/, 'Schritte beider Beine');
  a.$$('[data-quelle] button')
    .find(b => b.textContent === 'Kilometer')
    .onclick();
  assert.match(a.text('.einzel'), /Zweite Hälfte \d+ % langsamer/);
});
