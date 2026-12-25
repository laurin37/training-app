// Erzeugt erfundene Trainingsdaten für „npm start“ und die Tests. Enthält keine echten Daten.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { D, Ordner, T, TM, heute } from '../scripts/lib/daten.mjs';

const zufall = s => () => {
  s = (s * 1664525 + 1013904223) >>> 0;
  return s / 4294967296;
};
const CODE = {
  ga: 'Warmup\n- 10m ramp 45-65% 90rpm\n\nMain Set\n- 60m 66% 88rpm\n\nCooldown\n- 5m 50% 85rpm',
  lang: 'Warmup\n- 10m ramp 45-65% 90rpm\n\nMain Set\n- 130m 66% 88rpm\n\nCooldown\n- 10m 50% 85rpm',
  sst: 'Warmup\n- 15m ramp 45-75% 90rpm\n\nMain Set 3x\n- 15m 90% 88rpm\n- 5m 50% 90rpm\n\nCooldown\n- 10m 50% 85rpm',
  vo2: 'Warmup\n- 15m ramp 45-75% 90rpm\n\nMain Set 5x\n- 4m 112% 92rpm\n- 4m 50% 90rpm\n\nCooldown\n- 10m 50% 85rpm'
};
const NAME = { ga: 'Grundlage 1:15', lang: 'Lange Fahrt 2:30', sst: 'Sweet Spot 3 × 15 min', vo2: 'VO2max 5 × 4 min' };

// Sekundendaten zu einem Workout: Puls folgt der Leistung träge, wird mit der Zeit langsamer und läuft in langen Fahrten weg
export function strom(code, ftp, { basis = 135, seed = 1, luecke = null, rauschen = null } = {}) {
  const r = zufall(seed),
    w = TM.plan(code, ftp, 'ride').w,
    watts = [],
    heart_rate = [],
    cadence = [],
    time = [];
  let h = 95;
  w.forEach((x, i) => {
    const p = Math.max(0, x + (r() - 0.5) * 14),
      ziel = basis + (x - 150) * 0.42 + (i / 3600) * 3;
    h += (ziel - h) * (1 - Math.exp(-1 / 45));
    time.push(i);
    watts.push(Math.round(p));
    cadence.push(Math.round(88 + (r() - 0.5) * 4));
    heart_rate.push(
      luecke && i >= luecke[0] && i < luecke[1]
        ? 0
        : Math.round(h + (r() - 0.5) * 2 + (rauschen && i >= rauschen[0] && i < rauschen[1] ? 26 * Math.sin(i / 11) : 0))
    );
  });
  return { time, watts, heart_rate, cadence };
}

export function beispiel({ dir = mkdtempSync(join(tmpdir(), 'training-')), t = heute() } = {}) {
  const o = new Ordner(dir),
    mo = D.add(D.mon(t), -77),
    r = zufall(5);
  const cfg = {
    name: 'Beispiel',
    kg: 72,
    hfMax: 190,
    lthr: 172,
    cp: 250,
    wp: 20,
    outFactor: 1.05,
    ramp: { ftp: 0.634, cp: 0.667 },
    ftpHist: [
      { from: D.add(mo, -30), in: 220, out: 231 },
      { from: D.add(mo, 42), in: 230, out: 242 }
    ],
    zonen: [
      ['Z1', 'Regeneration', 0, 55, '≤ 120'],
      ['Z2', 'Grundlage', 56, 75, '121–146'],
      ['Z3', 'Tempo', 76, 87, '147–157'],
      ['Z4', 'Schwelle', 88, 105, '158–178'],
      ['Z5', 'VO2max', 106, null, 'ab 179']
    ],
    icu: { ride: true, run: true, swim: true, gym: true },
    regeln: [
      'Pro Woche eine harte kurze Einheit und eine mit Sweet Spot.',
      'Ampel vor Schlüsseleinheiten: Beine höchstens 3, Schlaf mindestens 7 Stunden.'
    ]
  };
  o.schreib('config', 'main', cfg);
  for (let b = 0; b < 4; b++)
    o.schreib('block', 'b' + (b + 1), {
      n: b + 1,
      name: 'Block ' + (b + 1),
      k: 'B' + (b + 1),
      from: D.add(mo, b * 28),
      to: D.add(mo, b * 28 + 27),
      goal: 'Grundlage und Sweet Spot ausbauen.',
      weeks: [0, 1, 2, 3].map(i => ({ from: D.add(mo, b * 28 + i * 7), h: i === 3 ? 5 : 8, t: i === 3 ? 'Entlastung' : 'Aufbau' }))
    });
  o.schreib('event', 'rennen', {
    name: 'Frühjahrsrennen',
    bis: 'zum Frühjahrsrennen',
    date: D.add(t, 96),
    prio: 'A',
    dist: '100 km, 1.000 hm',
    goal: 'unter 3:10 h'
  });
  o.schreib('test', `${D.add(mo, 1)}-ramp`, { date: D.add(mo, 1), kind: 'ramp', best: 347, ftp: 220 });
  o.schreib('test', `${D.add(mo, 42)}-ramp`, { date: D.add(mo, 42), kind: 'ramp', best: 363, ftp: 230 });
  for (let d = mo, n = 0; d <= D.add(t, 13); d = D.add(d, 1), n++) {
    const art = { 1: 'vo2', 2: 'ga', 3: 'sst', 5: 'lang', 6: 'ga' }[D.dow(d)];
    if ([0, 4].includes(D.dow(d))) {
      const u = D.dow(d) === 0 ? 'Oberkörper 1' : 'Unterkörper 1';
      o.schreib('plan', `${d}-gym`, {
        date: d,
        sport: 'gym',
        type: D.dow(d) ? 'uk' : 'ok',
        title: u,
        dur: 3300,
        struct: '3 Übungen, je 3 Sätze'
      });
      if (d < t)
        o.schreib(
          'act',
          `g${n}`,
          T.actGym(
            { date: d, start: '08:00', sport: 'gym', type: 'WeightTraining', name: u, sec: 3300, src: 'ich' },
            ['Kniebeuge', 'Rudern', 'Bankdrücken'].flatMap((e, i) =>
              [8, 8, 7].map(w => ({ exercise_name: e, weight: 60 + i * 5 + Math.floor(n / 14) * 2.5, reps: w }))
            )
          )
        );
    }
    if (!art) continue;
    const key = art === 'vo2' || art === 'sst' || undefined,
      ftp = T.ftpAt(cfg, d, true);
    o.schreib('plan', `${d}-ride`, {
      date: d,
      sport: 'ride',
      type: art,
      title: NAME[art],
      key: key && 1,
      in: 1,
      code: CODE[art],
      struct: 'Wie im Workout',
      fuel: '1 × 750 ml mit 60 g Zucker und 1 g Salz',
      goal: 'Beispiel'
    });
    if (d >= t || n % 13 === 9) continue;
    const s = strom(CODE[art], ftp, {
      basis: 140 - n * 0.12 + (r() - 0.5) * 4,
      seed: n + 1,
      luecke: n % 9 === 3 ? [1500, 2400] : null,
      rauschen: n % 11 === 5 ? [2400, 3600] : null
    });
    const a = T.actBase(
      {
        id: `bsp${1000 + n}`,
        name: NAME[art],
        sport_type: 'VirtualRide',
        start_local: `${d}T${n % 2 ? '17' : '12'}:30:00`,
        is_trainer: true,
        summary: { moving_time: s.time.length, distance: s.time.length * 8.6 }
      },
      cfg
    );
    const f = T.actFull(a, s, cfg);
    o.schreib('act', a.id, f.act);
    o.schreib('trace', a.id, f.trace);
    o.schreib('day', d, {
      date: d,
      legs: Math.min(5, Math.max(1, Math.round(1.6 + r() * 2 + (art === 'ga' ? 0.8 : 0)))),
      sleep: 6.5 + Math.round(r() * 4) / 2,
      stomach: r() < 0.9 ? 0 : 1,
      gh: art === 'lang' ? 60 + Math.round(r() * 20) : 40
    });
  }
  return dir;
}
