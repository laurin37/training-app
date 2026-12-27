// FTP halten, VO2max und Zeiten auf Strecken (app/js/leistung.js), mit erfundenen Zahlen
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { D, T } from '../scripts/lib/daten.mjs';
import { HEUTE, welt } from './welt.mjs';

const L = T.L,
  cfg = { kg: 72, outFactor: 1.05, ftpHist: [{ from: '2026-01-01', in: 200, out: 210 }] },
  fahrt = (tag, o) => ({ id: 'f' + tag, sport: 'ride', date: D.add(HEUTE, -tag), start: '10:00', sec: 5400, in: 1, name: 'Fahrt', ...o }),
  nah = (a, b, d, t) => assert.ok(Math.abs(a - b) <= d, `${t || ''} ${a} statt ${b}`);

test('FTP halten: das längste Stück ab 97 %, aus Blöcken und Bestwerten, draußen mit der FTP von draußen', () => {
  const iv = (s, w) => [600, s, w, null, 90, 90, 90, 0];
  assert.deepEqual(L.halten(fahrt(1, { iv: [iv(900, 200), iv(1200, 195), iv(1500, 180)] }), cfg), { s: 1200, w: 195, p: 0.975 });
  assert.equal(L.halten(fahrt(1, { iv: [iv(1800, 185)], best: { 300: 260, 1800: 185 } }), cfg), null, 'Sweet Spot zählt nicht');
  assert.equal(L.halten(fahrt(1, { best: { 1800: 201, 3600: 190 } }), cfg).s, 1800);
  assert.equal(L.halten(fahrt(1, { in: 0, best: { 1800: 201 } }), cfg), null, 'draußen sind 201 W weniger wert');
  const { n, l } = L.gehalten([fahrt(1, { best: { 1200: 200 } }), fahrt(2, { best: { 1200: 150 } }), fahrt(3)], cfg);
  assert.deepEqual([n, l.length], [2, 1]);
});

test('VO2max: Gewicht vom selben Tag, draußen umgerechnet, ohne vollen Einsatz nur ein Mindestwert', () => {
  const c = { ...cfg, kgHist: [{ from: '2027-01-01', kg: 75 }, { from: D.add(HEUTE, -5), kg: 70 }] }, // prettier-ignore
    [alt, neu, aussen] = L.fuenf([fahrt(10, { best: { 300: 225 } }), fahrt(3, { best: { 300: 245 } }), fahrt(2, { in: 0, best: { 300: 231 } })], c); // prettier-ignore
  assert.deepEqual([alt.kg, neu.kg], [75, 70]);
  nah(neu.lo, 16.6 + 8.87 * 3.5, 0.01);
  nah(neu.hi - neu.lo, 6.7, 0.01);
  nah(aussen.w, 220, 0.01);
  assert.deepEqual([alt.voll, neu.voll], [false, true], '225 W sind weniger als 1,2 mal FTP');
  const amTest = L.fuenf([fahrt(10, { best: { 300: 225 } })], c, [{ date: D.add(HEUTE, -10), kind: 'ramp' }]);
  assert.equal(amTest[0].voll, true, 'am Tag eines Tests war es voller Einsatz');
  assert.deepEqual(L.fuenf([fahrt(1, { best: { 300: 250 } })], { ftpHist: [] }), [], 'ohne Gewicht keine Schätzung');
});

test('Der Stand zählt nur die letzten 12 Wochen, der Verlauf je 4 Wochen den besten Wert', () => {
  const acts = [
      fahrt(100, { best: { 300: 300, 1800: 220 } }),
      fahrt(30, { best: { 300: 230, 1200: 200 } }),
      fahrt(3, { best: { 300: 240, 600: 200 } })
    ],
    s = L.stand(acts, cfg, [], HEUTE);
  assert.deepEqual([s.n, s.halten.s, Math.round(s.vo2.w)], [2, 1200, 240]);
  assert.deepEqual(
    L.vo2Verlauf(L.fuenf(acts, cfg), D.add(HEUTE, -120), HEUTE).map(x => x.w),
    [300, 230, 240]
  );
  assert.deepEqual(L.stand([], cfg, [], HEUTE), { n: 0, halten: null, vo2: null });
});

test('Streckenzeit: bekannte Größenordnung, mehr Watt schneller, mehr Höhenmeter und Gewicht langsamer', () => {
  const o = { km: 40, hm: 0, kg: 81, cda: 0.32 },
    v = 40000 / L.zeit(o, 200) / (1 / 3.6);
  nah(v, 33.8, 1, 'km/h bei 200 W in der Ebene');
  // Nur bergauf und bergab: 10 km mit 8 % und 200 W dauern gut eine Stunde
  const berg = L.zeit({ km: 20, hm: 800, kg: 81, cda: 0.32 }, 200);
  assert.ok(berg > 3000 && berg < 4500, String(berg));
  assert.ok(L.zeit(o, 250) < L.zeit(o, 200));
  assert.ok(L.zeit({ ...o, hm: 500 }, 200) > L.zeit(o, 200));
  assert.ok(L.zeit({ ...o, hm: 500, kg: 91 }, 200) > L.zeit({ ...o, hm: 500 }, 200));
  for (const hm of [0, 300, 1500]) nah(L.watt({ ...o, hm }, L.zeit({ ...o, hm }, 210)), 210, 0.5, 'hin und zurück');
});

// Fahrten von jemandem, der mit diesem Luftwiderstand unterwegs ist
const mitLuft = (cda, n, stoer = () => 0) =>
  Array.from({ length: n }, (_, i) => {
    const o = { km: 60 + 5 * (i % 4), hm: 300 + 100 * (i % 5), w: 160 + 5 * (i % 6) };
    return fahrt(5 + i * 6, { ...o, in: 0, sec: Math.round(L.zeit({ ...o, kg: 72 + L.A.rad, cda }, o.w) * (1 + stoer(i))) });
  });

test('Das Streckenmodell lernt aus eigenen Fahrten draußen und nimmt sonst übliche Werte', () => {
  const leer = L.strecke([], cfg, HEUTE);
  assert.deepEqual([leer.n, +leer.cda.toFixed(2), +leer.sd.toFixed(2), leer.hoch], [0, 0.38, 0.07, 1]);
  const m = L.strecke(mitLuft(0.3, 20), cfg, HEUTE);
  assert.equal(m.n, 20);
  nah(m.cda, 0.3, 0.015);
  assert.ok(m.sd < 0.04, 'viele passende Fahrten machen die Spanne schmaler');
  const wind = L.strecke(
    mitLuft(0.3, 20, i => (i % 2 ? 0.12 : -0.12)),
    cfg,
    HEUTE
  );
  assert.ok(wind.sd > 0.08, 'stark schwankende Zeiten machen sie breiter');
  // Indoor, kurz, ohne Höhenmeter, ohne Watt oder zu lange her: sagt nichts über das Tempo draußen
  const [a] = mitLuft(0.3, 1);
  for (const x of [{ in: 1 }, { sec: 1800 }, { hm: undefined }, { w: undefined }, { date: D.add(HEUTE, -400) }, { cm: 1 }])
    assert.equal(L.strecke([{ ...a, ...x }], cfg, HEUTE).n, 0, JSON.stringify(x));
});

test('Wer auf einer langen Fahrt schon mehr gehalten hat, bekommt auch mehr zugetraut', () => {
  const stark = fahrt(9, { sec: 3 * 3600, w: 180 }); // 90 % der FTP über drei Stunden
  nah(L.anteil(3 * 3600), 0.846, 0.005);
  nah(L.strecke([stark], cfg, HEUTE).hoch, 0.9 / 0.846, 0.01);
  assert.equal(L.strecke([{ ...stark, w: 130 }], cfg, HEUTE).hoch, 1);
  assert.equal(L.strecke([{ ...stark, w: 400 }], cfg, HEUTE).hoch, 1.1, 'ein Messfehler hebt sie nicht beliebig');
});

test('Prognose: Spanne um den Wert, in der Gruppe schneller, länger mit weniger Watt', () => {
  const M = L.strecke([], cfg, HEUTE),
    o = { km: 100, hm: 1000, kg: 72, ftp: 240, sf: 0.04 },
    a = L.prognose(M, o),
    b = L.prognose(M, o, true),
    lang = L.prognose(M, { ...o, km: 200, hm: 2000 });
  assert.ok(a.lo < a.s && a.s < a.hi && b.s < a.s);
  assert.ok(a.s > 3 * 3600 && a.s < 3.9 * 3600, T.hm(a.s));
  assert.ok(lang.p < a.p && a.p < 0.9 && lang.p > 0.7);
  assert.ok(Math.log(a.hi / a.lo) < Math.log(L.prognose(M, { ...o, sf: 0.15 }).hi / a.lo), 'unsichere FTP, breitere Spanne');
});

test('Rennen lesen: Strecke, Höhenmeter und Zielzeit', () => {
  for (const [text, soll] of [
    ['100 km, 1.000 hm', { km: 100, hm: 1000 }],
    ['42,2 km', { km: 42.2, hm: null }],
    ['180.5km / 2500 Höhenmeter', { km: 180.5, hm: 2500 }],
    ['Rund um den See', null],
    ['', null],
    [undefined, null]
  ])
    assert.deepEqual(L.lies(text), soll, String(text));
  for (const [text, soll] of [
    ['unter 3:10 h', 11400],
    ['sub 4 Stunden', 14400],
    ['58 min', 3480],
    ['3 h 10 min', 11400],
    ['3,5 h', 12600],
    ['1:02:30', 3750],
    ['Spaß haben', null],
    ['', null]
  ])
    assert.equal(L.ziel(text), soll, text);
});

test('Nur Rennen auf dem Rad bekommen eine Zeit', () => {
  const e = (name, mehr) => ({ name, date: '2027-06-01', dist: '42 km', ...mehr });
  for (const x of ['Radmarathon', 'Rund um Köln', 'Frühjahrsrennen', 'Alpenbrevet']) assert.equal(L.istRad(e(x)), true, x);
  for (const x of ['Volkslauf', 'Berlin-Marathon', 'Halbmarathon', 'Triathlon', 'Trail Run']) assert.equal(L.istRad(e(x)), false, x);
  assert.equal(L.istRad(e('Entscheidung', { kind: 'termin' })), false);
  assert.equal(L.istRad(e('Entscheidung', { bereich: 'run' })), false);
  assert.equal(L.istRad(e('Stadtrennen'), [{ date: '2027-06-01', type: 'race', sport: 'run' }]), false, 'der Kalender geht vor');
  assert.equal(L.istRad(e('Volkslauf'), [{ date: '2027-06-01', type: 'race', sport: 'ride' }]), true);
});

test('Ein Rennen mit Ziel: Zeit, nötige Watt und was davon zu halten ist', () => {
  const o = { modell: L.strecke([], cfg, HEUTE), ftp: null, cfg, heute: HEUTE },
    r = L.rennen({ name: 'Rennen', date: D.add(HEUTE, 60), dist: '100 km, 1.000 hm', goal: 'unter 3:10 h' }, o);
  assert.equal(r.ftp, 210);
  assert.ok(r.allein.braucht > r.gruppe.braucht && r.allein.teil > r.voll);
  nah(L.zeit(r.allein.q, r.allein.braucht), 11400, 20);
  const ohne = L.rennen({ name: 'Rennen', date: D.add(HEUTE, 60), dist: '100 km' }, o);
  assert.deepEqual([ohne.hm, ohne.ziel, ohne.allein.braucht], [null, null, undefined]);
  for (const dist of ['5 km', '100 km, 90.000 hm', 'Köln', '9000 km'])
    assert.equal(L.rennen({ name: 'x', date: HEUTE, dist }, o), null, dist);
  // Mit FTP-Modell zählt die FTP am Tag des Rennens, auf draußen umgerechnet
  const ftp = { bis: D.add(HEUTE, 90), at: () => ({ w: 220, lo: 210, hi: 230 }) };
  nah(L.rennen({ name: 'Rennen', date: D.add(HEUTE, 60), dist: '100 km' }, { ...o, ftp }).ftp, 231, 0.01);
});

/* ---------- Oberfläche ---------- */
const mitFahrten = () => {
  const w = welt(),
    c = w.lies('config/main');
  // Lange Fahrten draußen mit Höhenmetern und eine Fahrt mit einem Block an der FTP
  mitLuft(0.3, 8).forEach((a, i) => w.lege('act/aussen' + i, { ...a, id: undefined, date: D.add(HEUTE, -3 - 9 * i), type: 'Ride' }));
  w.lege('act/schwelle', {
    ...{ date: D.add(HEUTE, -4), start: '18:00', sport: 'ride', type: 'VirtualRide', name: 'Schwelle', sec: 4500, in: 1, w: 180 },
    ...{ best: { 300: 290, 600: 236, 1200: 232 }, iv: [[900, 1500, c.ftpHist[1].in, 160, 90, 90, 89, 100]] }
  });
  return w;
};

test('Plan: Beim Rennen steht, welche Zeit zu erwarten ist und was das Ziel verlangt', async () => {
  const w = mitFahrten(),
    a = await w.oeffne(),
    t = () => a.text('.rzeit');
  a.T.go({ view: 'plan' });
  assert.match(t(), /Allein \d:\d\d bis \d:\d\d h, in einer Gruppe \d:\d\d bis \d:\d\d h/);
  assert.match(t(), /Für 3:10 h brauchst du allein \d+ W, in einer Gruppe \d+ W\. So lange hältst du etwa \d+ W\./);
  assert.match(t(), /zeigen 8 Fahrten/);
  // Termine und Rennen ohne Strecke bekommen keine
  a.klick('[data-a="termin"][data-id="rennen"]');
  a.$('#ev-dist').value = 'Köln';
  a.klick('#f-termin .pri');
  a.T.go({ view: 'plan' });
  assert.equal(a.$('.rzeit'), null);
});

test('Plan: Zeit für eine beliebige Strecke, auch ohne eigene Fahrten', async () => {
  const a = await welt().oeffne();
  a.T.go({ view: 'plan' });
  a.klick('[data-a="strecke"]');
  a.tippe('#st-km', '80');
  assert.match(a.text('#st-out'), /Allein .*, ohne Höhenmeter gerechnet.*Bisher gelten übliche Werte/);
  const flach = a.text('#st-out b');
  a.tippe('#st-hm', '900');
  assert.notEqual(a.text('#st-out b'), flach);
  assert.doesNotMatch(a.text('#st-out'), /Höhenmeter gerechnet|brauchst du/);
  a.tippe('#st-ziel', '2:45');
  assert.match(a.text('#st-out'), /Für 2:45 h brauchst du allein/);
  a.tippe('#st-km', '');
  assert.equal(a.text('#st-out'), '');
});

test('Fortschritt, Rad: FTP halten und VO2max als Thema, ohne Daten fehlt es', async () => {
  const w = mitFahrten(),
    a = await w.oeffne();
  a.T.go({ view: 'fortschritt', sport: 'ride' });
  assert.match(a.text('#th-ride-koennen button'), /FTP 25 min am Stück gehalten, VO2max etwa 52 bis 59/);
  a.klick('#th-ride-koennen button');
  assert.ok(a.$('#c-halten svg') && a.$('#c-vo2 svg'));
  assert.match(a.text('#th-ride-koennen'), /mit 230 W, indoor\. 1 von \d+ Fahrten/);
  w.lege('config/main', { ...w.lies('config/main'), aus: ['ride'] });
  for (const p of Object.keys(w.inhalt())) if (p.startsWith('act/') && !p.startsWith('act/g')) w.weg(p);
  const b = await w.oeffne();
  b.T.go({ view: 'fortschritt', sport: 'ride' });
  assert.equal(b.$('#th-ride-koennen'), null);
  b.T.go({ view: 'plan' });
  assert.ok(!b.$('.rzeit') && !b.$('[data-a="strecke"]'), 'Rad ist ausgeblendet');
});

test('Claude bekommt dieselben Zahlen als Text', () => {
  const w = mitFahrten(),
    t = execFileSync(process.execPath, [new URL('../scripts/befunde.mjs', import.meta.url).pathname, w.dir, '--tag', HEUTE], { encoding: 'utf8' }); // prettier-ignore
  assert.match(t, /FTP gehalten: mindestens 25 min am Stück mit 230 W/);
  assert.match(t, /VO2max grob geschätzt: 52 bis 59/);
  assert.match(t, /Frühjahrsrennen, 100 km, 1\.000 hm: Allein .* Für 3:10 h brauchst du allein/);
});
