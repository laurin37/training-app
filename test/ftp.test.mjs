// FTP zwischen den Tests und Prognose (app/js/ftp.js), mit erfundenen Zahlen
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { D, T } from '../scripts/lib/daten.mjs';
import { welt } from './welt.mjs';

const START = '2027-01-04', // ein Montag
  cfg = { ramp: { ftp: 0.634 }, ftpHist: [{ from: START, in: 200, out: 210 }] },
  tag = n => D.add(START, n),
  // Jeden Tag gleich viel, n Tage lang
  fahrten = (n, tss, ab = 0) =>
    Array.from({ length: n }, (_, i) => ({ id: 'f' + (ab + i), sport: 'ride', date: tag(ab + i), sec: 3600, in: 1, tss })),
  bloecke = (ab, wochen, h) => [{ weeks: Array.from({ length: wochen }, (_, i) => ({ from: tag(ab + 7 * i), h })) }],
  ramp = (n, ftp) => ({ date: tag(n), kind: 'ramp', ftp }),
  modell = o =>
    T.F.modell({ acts: fahrten(70, 60), plans: [], blocks: [], tests: [ramp(7, 200)], cfg, today: tag(70), end: tag(196), ...o }),
  breite = x => Math.log(x.hi / x.lo);

test('Ohne Test keine Prognose, mit einem schon', () => {
  assert.equal(modell({ tests: [] }), null);
  assert.equal(modell({ acts: [] }), null);
  assert.equal(modell({ tests: [{ date: tag(7), kind: 'ref', w: 200 }] }), null);
  const m = modell();
  for (const d of [tag(7), tag(70), tag(196)]) {
    const x = m.at(d);
    assert.ok(x.lo < x.w && x.w < x.hi, d);
  }
});

test('Die Kurve folgt den Tests, dort ist die Spanne schmal und wird mit der Zeit breiter', () => {
  const m = modell({ tests: [ramp(7, 200), ramp(35, 210), ramp(63, 216)] });
  assert.ok(Math.abs(m.at(tag(35)).w - 210) < 4);
  const b = [63, 100, 150, 196].map(n => breite(m.at(tag(n))));
  for (let i = 1; i < b.length; i++) assert.ok(b[i] > b[i - 1], String(b));
});

test('Mehr geplantes Training hebt die Prognose, eine lange Pause senkt sie', () => {
  const w = h => modell({ blocks: bloecke(70, 18, h) }).at(tag(190)).w;
  assert.ok(w(10) > w(6) && w(6) > w(0), [w(10), w(6), w(0)].join());
  assert.ok(w(0) < modell().at(tag(70)).w);
});

test('Ohne Plan geht es weiter wie in den letzten sechs Wochen, nicht mit null', () => {
  const x = modell();
  assert.ok(x.at(tag(190)).w > x.at(tag(70)).w);
});

test('Wer seinen Plan zuletzt nur halb geschafft hat, bekommt auch eine vorsichtigere Prognose', () => {
  const m = h => modell({ blocks: bloecke(0, 28, h) }),
    voll = m((60 * 7) / 52),
    halb = m((60 * 7) / 26);
  assert.ok(Math.abs(voll.quote - 1) < 0.02);
  assert.ok(halb.quote > 0.55 && halb.quote < 0.75, String(halb.quote));
});

test('Eine geplante Woche ohne lesbares Datum hält die Prognose nicht auf', async () => {
  const gut = bloecke(70, 18, 8);
  assert.equal(
    modell({ blocks: [...gut, { weeks: [{ h: 5 }, null, { from: 'Mai', h: 5 }] }, {}] }).at(tag(190)).w,
    modell({ blocks: gut }).at(tag(190)).w
  );
  const w = welt();
  w.lege('block/kaputt', { n: 99, name: 'Kaputt', from: '2028-01-03', to: '9999-01-09', weeks: [{ h: 5 }] });
  const a = await w.oeffne();
  for (const o of [{ view: 'start' }, { view: 'plan' }, { view: 'fortschritt', sport: 'ride' }]) {
    a.T.go(o);
    assert.doesNotMatch(a.text(), /lässt sich gerade nicht zeigen/, o.view);
  }
});

test('Ein Ramp ohne FTP zählt mit der besten Minute, ein unpassender nur schwach', () => {
  const m = T.F.messungen(
    [
      { date: tag(1), kind: 'ramp', best: 360 },
      { date: tag(2), kind: 'ramp', best: 300, ftp: 222 },
      { date: tag(3), kind: 'cp', cp: 240, ftp: 228 }
    ],
    cfg
  );
  assert.deepEqual(
    m.map(x => [Math.round(x.w), x.art]),
    [
      [228, 'ramp'],
      [222, 'unsicher'],
      [228, 'cp']
    ]
  );
  assert.ok(m[1].sd > 2 * m[0].sd);
});

test('Nur eine Fahrt über der Kurve hebt sie an, eine lockere oder unmögliche ändert nichts', () => {
  const mit = (best, drin = 1) => {
      const acts = fahrten(70, 60);
      Object.assign(acts[60], { best, in: drin });
      return modell({ acts });
    },
    normal = modell().at(tag(70)).w;
  assert.ok(mit({ 3600: 225 }).at(tag(70)).w > normal + 3);
  assert.deepEqual(mit({ 3600: 150 }).fahrten, []);
  assert.equal(mit({ 3600: 150 }).at(tag(70)).w, normal);
  assert.equal(mit({ 3600: 400 }).at(tag(70)).w, normal);
  assert.equal(Math.round(mit({ 3600: 231 }, 0).fahrten[0].w), 220, 'draußen auf den Trainer umgerechnet');
});

test('Der Rückblick kennt nur, was vor dem Test da war', () => {
  const r = letzter => modell({ tests: [ramp(7, 200), ramp(35, 208), ramp(63, letzter)] }).rueck();
  assert.equal(r(214).length, 2);
  assert.deepEqual(r(214)[1].erwartet, r(260)[1].erwartet);
  assert.deepEqual([r(214)[1].drin, r(260)[1].drin], [true, false]);
});

test('Die Chance auf ein Ziel passt zur Spanne', () => {
  const m = modell(),
    d = tag(150),
    x = m.at(d);
  assert.ok(Math.abs(m.chance(d, x.w) - 0.5) < 0.001);
  assert.ok(Math.abs(m.chance(d, x.hi) - 0.1) < 0.001);
  assert.ok(Math.abs(m.chance(d, x.lo) - 0.9) < 0.001);
});

test('Übersicht und Fortschritt zeigen dieselbe Prognose, ohne Rad verschwindet sie', async () => {
  const w = welt(),
    a = await w.oeffne();
  a.klick('[data-a="saison"][data-s="ftp"]');
  assert.ok(a.$('#s-ftp svg'));
  const t = a.text('.saison h2');
  assert.match(t, /^FTP indoor bis zum Frühjahrsrennen: etwa \d+ bis \d+ W$/);
  assert.ok(a.text('.hero').includes(t.match(/etwa .*/)[0]), 'dieselbe Spanne steht auch ganz oben');
  a.klick('[data-a="kurve"].btn');
  assert.equal(a.$('#c-ftp').closest('figure').querySelector('h3').textContent, t);
  assert.match(a.text(), /Vorher erwartet/);
  w.lege('config/main', { ...w.lies('config/main'), aus: ['ride'] });
  const b = await w.oeffne();
  assert.ok(b.$('#season svg') && !b.$('[data-a="saison"]'), 'es bleibt die Fitness aus den anderen Sportarten');
});
