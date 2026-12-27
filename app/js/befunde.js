/* Befunde: Auswertungen, die direkt aus den Daten gerechnet werden. Läuft in der Seite und in Node.
   Alle Funktionen bekommen E = { acts, days, plans, dayOf, loadAt, planOf, cfg, today }. */
(function (g) {
  'use strict';
  const T = g.T || (g.T = {}),
    D = T.D,
    B = (T.B = {});

  /* ---------- Statistik ---------- */
  const sum = a => a.reduce((s, x) => s + x, 0),
    mean = a => (a.length ? sum(a) / a.length : null);
  const med = a => {
    if (!a.length) return null;
    const s = a.slice().sort((x, y) => x - y),
      m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  // Ränge mit Mittelwert bei Gleichstand
  const rank = a => {
    const i = a.map((v, k) => [v, k]).sort((x, y) => x[0] - y[0]),
      r = [];
    for (let k = 0; k < i.length;) {
      let j = k;
      while (j < i.length && i[j][0] === i[k][0]) j++;
      for (let q = k; q < j; q++) r[i[q][1]] = (k + j - 1) / 2;
      k = j;
    }
    return r;
  };
  const corr = (x, y) => {
    const a = mean(x),
      b = mean(y);
    let n = 0,
      p = 0,
      q = 0;
    for (let i = 0; i < x.length; i++) {
      n += (x[i] - a) * (y[i] - b);
      p += (x[i] - a) ** 2;
      q += (y[i] - b) ** 2;
    }
    return p && q ? n / Math.sqrt(p * q) : 0;
  };
  // Fester Zufall, damit dieselben Daten immer dasselbe Ergebnis liefern
  const rng = seed => () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const mix = (a, r) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  // Wie oft käme ein mindestens so großer Unterschied zufällig zustande? (Permutationstest)
  const pDiff = (a, b, f = mean, N = 2000) => {
    const d = Math.abs(f(a) - f(b)),
      all = a.concat(b),
      r = rng(7);
    let c = 0;
    for (let i = 0; i < N; i++) {
      mix(all, r);
      if (Math.abs(f(all.slice(0, a.length)) - f(all.slice(a.length))) >= d - 1e-9) c++;
    }
    return (c + 1) / (N + 1);
  };
  const pCorr = (x, y, N = 1000) => {
    const rx = rank(x),
      ry = rank(y),
      d = Math.abs(corr(rx, ry)),
      z = ry.slice(),
      r = rng(11);
    let c = 0;
    for (let i = 0; i < N; i++) {
      mix(z, r);
      if (Math.abs(corr(rx, z)) >= d - 1e-9) c++;
    }
    return (c + 1) / (N + 1);
  };
  // Robuste Gerade (Theil-Sen)
  const line = p => {
    const s = [];
    for (let i = 0; i < p.length; i++)
      for (let j = 0; j < i; j++) if (Math.abs(p[i][0] - p[j][0]) > 1e-9) s.push((p[i][1] - p[j][1]) / (p[i][0] - p[j][0]));
    const b = med(s) || 0;
    return { b, a: med(p.map(q => q[1] - b * q[0])) };
  };
  Object.assign(B, { sum, mean, med, rank, corr, pDiff, pCorr, line });

  /* ---------- Radeinheiten mit Umständen und Ergebnissen ---------- */
  const tss = (E, d) => sum((E.actsBy.get(d) || []).map(T.tssVon));
  const legDay = (E, d) => (E.actsBy.get(d) || []).some(a => a.sport === 'gym' && (a.art === 'uk' || /unter|bein|leg/i.test(a.name)));
  const inR = (d, r) => d >= r[0] && d <= r[1];
  // Blöcke mit hoher Trittfrequenz zwischen 14 und 25 Minuten: dort zeigt sich, ob die Kadenz hält
  B.longBlocks = function (E, a, p) {
    if (a.sport !== 'ride' || !a.in || (p && !['sst', 'dur', 'lang', 'ga'].includes(p.type))) return [];
    const q = p && E.planOf(p),
      iv = a.iv || [];
    return iv.filter((i, k) => {
      if (i[1] < 840 || i[1] > 1500 || !(i[5] >= 70) || !i[6]) return false;
      const s = q && q.iv.length === iv.length ? E.stepAt(p, q.iv[k]) : null;
      return !(s && s.rpm && parseInt(s.rpm) <= 70);
    });
  };
  B.rides = function (E) {
    return E.acts
      .filter(a => a.sport === 'ride' && !a.cm && a.sec >= 1500 && a.w)
      .map(a => {
        const r = E.dayOf(a.date).rows.find(x => x.acts.includes(a)),
          p = r ? r.p : null,
          c = E.days.get(a.date) || {},
          n = E.days.get(D.add(a.date, 1)) || {},
          y = D.add(a.date, -1),
          l = E.loadAt(y),
          lb = B.longBlocks(E, a, p),
          first = !(E.actsBy.get(a.date) || []).some(x => x !== a && x.sport === 'ride' && !x.cm && x.start < a.start && x.sec > 1500);
        return {
          a,
          p,
          first,
          x: {
            form: l ? T.formPct(l) : null,
            t3: tss(E, y) + tss(E, D.add(y, -1)) + tss(E, D.add(y, -2)),
            t1: tss(E, y),
            legs: c.legs,
            sleep: c.sleep,
            uk: legDay(E, y) ? 1 : 0,
            gh: c.gh,
            min: a.sec / 60,
            start: parseInt(a.start) + parseInt(a.start.slice(3)) / 60
          },
          y: {
            legs: c.legs,
            legs1: n.legs,
            h150: a.in ? a.hr150 : null, // draußen zeigen die Pedale andere Watt, das verschiebt den Puls bei 150 W
            dec: a.dec,
            kad: lb.length ? Math.min(...lb.map(i => i[6] - i[5])) : null,
            felt: c.felt,
            magen: c.stomach
          }
        };
      });
  };

  /* ---------- Was sich verändert hat ---------- */
  // Sweet-Spot-Blöcke am Trainer mit gültigem Puls; Intervallsätze aus VO2max und Tests zählen nicht
  B.sweet = ({ a, p }) =>
    a.in && p && ['sst', 'dur', 'ga', 'lang'].includes(p.type)
      ? (a.iv || []).filter(i => i[1] >= 480 && i[3] && i[2] >= 0.84 * a.ftp && i[2] <= 1.02 * a.ftp)
      : [];
  const bestOf = (E, d) => a => (a.best && a.best[d] ? a.best[d] / (a.in ? 1 : T.outF(E.cfg)) : null);
  const each = f => (E, r, ort) =>
    E.rides
      .filter(x => inR(x.a.date, r) && (ort == null || T.drin(x.a) === ort))
      .map(x => f(x, E))
      .flat()
      .filter(v => v != null && isFinite(v));
  const checks = k => (E, r) => [...E.days.values()].filter(c => inR(c.date, r) && c[k] != null).map(c => +c[k]);
  const wk = r => (D.diff(r[0], r[1]) + 1) / 7,
    inA = (E, r) => E.acts.filter(a => inR(a.date, r));
  // dir: +1 mehr ist besser, -1 weniger ist besser, 0 ohne Wertung; eq: darunter gilt es als unverändert; saeule: Summe je Woche;
  // ort: indoor und outdoor nie mischen, es zählt der Ort mit mehr Messungen. sp: Sportart, unter der die Analyse den Wert zeigt, alle = für jede Sportart wichtig
  // Strecke eines Laufs, notfalls aus der Notiz
  B.laufKm = a => {
    const m = (a.txt || '').match(/(\d+(?:,\d+)?)\s*km/);
    return a.km || (m ? parseFloat(m[1].replace(',', '.')) : null);
  };
  const jeWoche = (sport, f) => (E, r) => {
    const l = inA(E, r).filter(a => (!sport || a.sport === sport) && !a.cm && f(a) > 0);
    return l.length ? { v: sum(l.map(f)) / wk(r), n: l.length } : null;
  };
  // Ausdauer und Kraft im selben Maß: Veränderung in % seit dem Anfang des Zeitraums.
  // rad: FTP je Test gegen den letzten Test davor. kraft: je Woche der mittlere Wert aller Übungen, jede gegen ihren eigenen Anfang
  B.beides = function (tests, reihen, from) {
    const t = tests.filter(x => x.ftp > 0),
      davor = t.filter(x => x.date <= from).pop(),
      l = (davor ? [davor] : []).concat(t.filter(x => x.date > from)),
      pz = (x, a) => (x / a - 1) * 100,
      rad = l.length > 1 ? l.map((x, i) => [i || !davor ? x.date : from, pz(x.ftp, l[0].ftp)]) : [],
      W = new Map(),
      d = [];
    for (const r of reihen) {
      const q = T.K.trend(r.l);
      if (!q || q.m !== 'kg' || !(q.a > 0)) continue;
      d.push(q.p);
      for (const x of r.l) {
        const m = D.mon(x.d);
        W.set(m, (W.get(m) || []).concat(pz(T.K.wert(x, 'kg'), q.a)));
      }
    }
    const urteil = (v, eq) => (v == null ? null : v >= eq ? 'stärker' : v <= -eq ? 'schwächer' : 'gehalten'),
      pr = rad.length ? rad[rad.length - 1][1] : null,
      pk = d.length > 2 ? med(d) : null;
    return {
      ...{ rad, pr, ur: urteil(pr, 2), tests: l.length, pk, uk: urteil(pk, 3), n: d.length },
      kraft:
        pk == null
          ? []
          : [...W]
              .sort((a, b) => (a[0] < b[0] ? -1 : 1))
              .filter(x => x[1].length > 1)
              .map(([m, v]) => [m, med(v)])
    };
  };
  B.WERTE = [
    { k: 'h150', sp: 'ride', n: 'Puls bei 150 W', u: 'bpm', d: 0, dir: -1, eq: 2, f: med, v: each(x => x.a.hr150), puls: 1, ort: 1 },
    {
      k: 'wps',
      sp: 'ride',
      n: 'Watt je Herzschlag im Sweet Spot, indoor',
      u: '',
      d: 2,
      dir: 1,
      eq: 0.03,
      f: med,
      v: each(x => B.sweet(x).map(i => i[2] / i[3])),
      puls: 1
    },
    { k: 'dec', sp: 'ride', n: 'Entkopplung', u: '%', d: 1, dir: -1, eq: 0.8, f: med, v: each(x => x.a.dec), puls: 1, ort: 1 },
    {
      k: 'kad',
      sp: 'ride',
      n: 'Kadenzverlust in langen Blöcken, indoor',
      u: 'rpm',
      d: 0,
      dir: 1,
      eq: 1.5,
      f: med,
      v: each((x, E) => B.longBlocks(E, x.a, x.p).map(i => i[6] - i[5]))
    },
    { k: 'b300', sp: 'ride', n: 'Beste 5 Minuten', u: 'W', d: 0, dir: 1, eq: 3, max: 1, v: each((x, E) => bestOf(E, 300)(x.a)) },
    { k: 'b1200', sp: 'ride', n: 'Beste 20 Minuten', u: 'W', d: 0, dir: 1, eq: 3, max: 1, v: each((x, E) => bestOf(E, 1200)(x.a)) },
    { k: 'b3600', sp: 'ride', n: 'Beste Stunde', u: 'W', d: 0, dir: 1, eq: 3, max: 1, v: each((x, E) => bestOf(E, 3600)(x.a)) },
    { k: 'legs', sp: 'alle', n: 'Beine (1 frisch, 5 schwer)', u: '', d: 1, dir: -1, eq: 0.4, f: mean, v: checks('legs') },
    { k: 'sleep', sp: 'alle', n: 'Schlaf', u: 'h', d: 1, dir: 1, eq: 0.4, f: mean, v: checks('sleep') },
    { k: 'gh', sp: 'ride', n: 'Kohlenhydrate pro Stunde', u: 'g', d: 0, dir: 1, eq: 5, f: med, v: checks('gh') },
    {
      k: 'plan',
      sp: 'alle',
      n: 'Geplante Einheiten gemacht',
      u: '%',
      d: 0,
      dir: 1,
      eq: 5,
      one: (E, r) => {
        const l = E.rows.filter(x => inR(x.p.date, r));
        return l.length ? { v: (l.filter(x => x.st === 'done').length / l.length) * 100, n: l.length } : null;
      }
    },
    {
      k: 'h',
      sp: 'ride',
      saeule: 1,
      n: 'Rad pro Woche',
      u: 'h',
      d: 1,
      dir: 0,
      eq: 0.5,
      one: (E, r) => {
        const l = inA(E, r).filter(a => a.sport === 'ride' && !a.cm);
        return l.length ? { v: sum(l.map(a => a.sec)) / 3600 / wk(r), n: l.length } : null;
      }
    },
    { k: 'std', sp: 'alle', saeule: 1, n: 'Training pro Woche', u: 'h', d: 1, dir: 0, eq: 0.5, one: jeWoche('', a => a.sec / 3600) },
    {
      k: 'tage',
      sp: 'alle',
      saeule: 1,
      n: 'Trainingstage pro Woche',
      u: '',
      d: 1,
      dir: 0,
      eq: 0.4,
      one: (E, r) => {
        const n = new Set(
          inA(E, r)
            .filter(a => !a.cm)
            .map(a => a.date)
        ).size;
        return n ? { v: n / wk(r), n } : null;
      }
    },
    {
      k: 'tss',
      sp: 'alle',
      saeule: 1,
      n: 'Belastung pro Woche',
      u: 'TSS',
      d: 0,
      dir: 0,
      eq: 20,
      one: (E, r) => {
        const l = inA(E, r);
        return l.length ? { v: sum(l.map(T.tssVon)) / wk(r), n: l.length } : null;
      }
    },
    {
      k: 'tssr',
      sp: 'ride',
      saeule: 1,
      n: 'Belastung Rad pro Woche',
      u: 'TSS',
      d: 0,
      dir: 0,
      eq: 20,
      one: (E, r) => {
        const l = inA(E, r).filter(a => a.sport === 'ride');
        return l.length ? { v: sum(l.map(T.tssVon)) / wk(r), n: l.length } : null;
      }
    },
    {
      k: 'easy',
      sp: 'ride',
      n: 'Anteil locker (bis 75 % FTP)',
      u: '%',
      d: 0,
      dir: 0,
      eq: 3,
      one: (E, r) => {
        const l = inA(E, r).filter(a => a.lmh);
        if (!l.length) return null;
        const s = [0, 1, 2].map(i => sum(l.map(a => a.lmh[i])));
        return { v: (s[0] / sum(s)) * 100, n: l.length };
      }
    },
    {
      k: 'hard',
      sp: 'ride',
      saeule: 1,
      n: 'Über FTP pro Woche',
      u: 'min',
      d: 0,
      dir: 0,
      eq: 3,
      one: (E, r) => {
        const l = inA(E, r).filter(a => a.lmh);
        return l.length ? { v: sum(l.map(a => a.lmh[2])) / 60 / wk(r), n: l.length } : null;
      }
    },
    {
      k: 'gym',
      sp: 'gym',
      saeule: 1,
      n: 'Krafteinheiten pro Woche',
      u: '',
      d: 1,
      dir: 0,
      eq: 0.4,
      one: (E, r) => {
        const l = inA(E, r).filter(a => a.sport === 'gym');
        return l.length ? { v: l.length / wk(r), n: l.length } : null;
      }
    },
    {
      k: 'saetze',
      sp: 'gym',
      saeule: 1,
      n: 'Kraftsätze pro Woche',
      u: '',
      d: 0,
      dir: 0,
      eq: 4,
      one: (E, r) => {
        const l = inA(E, r).filter(a => a.sport === 'gym' && a.sets);
        return l.length ? { v: sum(l.map(a => a.sets)) / wk(r), n: l.length } : null;
      }
    },
    {
      k: 'vol',
      sp: 'gym',
      saeule: 1,
      n: 'Bewegtes Gewicht pro Woche',
      u: 't',
      d: 1,
      dir: 0,
      eq: 0.5,
      one: jeWoche('gym', a => (a.vol || 0) / 1000)
    },
    { k: 'lauf', sp: 'run', saeule: 1, n: 'Läufe pro Woche', u: '', d: 1, dir: 0, eq: 0.3, one: jeWoche('run', () => 1) },
    {
      k: 'lkm',
      sp: 'run',
      saeule: 1,
      n: 'Laufstrecke pro Woche',
      u: 'km',
      d: 1,
      dir: 0,
      eq: 1,
      one: jeWoche('run', a => B.laufKm(a) || 0)
    },
    { k: 'schw', sp: 'swim', saeule: 1, n: 'Schwimmeinheiten pro Woche', u: '', d: 1, dir: 0, eq: 0.3, one: jeWoche('swim', () => 1) },
    { k: 'skm', sp: 'swim', saeule: 1, n: 'Schwimmstrecke pro Woche', u: 'km', d: 1, dir: 0, eq: 0.3, one: jeWoche('swim', a => a.km || 0) }
  ];
  // urteil: besser, schlechter, gleich, offen (Unterschied noch nicht sicher), duenn (zu wenig Daten), kein (kein neuer Bestwert), mehr, weniger
  // Derselbe Wert in Abschnitten von so vielen Tagen, für die kleine Kurve dazu. null: in dem Abschnitt nichts gemessen
  B.verlauf = function (E, w, von, bis, tage, ort) {
    const o = [];
    for (let d = von; d <= bis; d = D.add(d, tage)) {
      const e = D.add(d, tage - 1),
        r = [d, e < bis ? e : bis];
      if (w.one) {
        const x = w.one(E, r);
        o.push(x ? x.v : null);
      } else {
        const l = w.v(E, r, ort);
        o.push(l.length ? (w.max ? Math.max(...l) : w.f(l)) : null);
      }
    }
    return o;
  };
  B.changes = function (E, jetzt, davor) {
    return B.WERTE.map(w => {
      let a,
        b,
        na,
        nb,
        p = null, // a davor, b jetzt
        ort = null;
      if (w.one) {
        const x = w.one(E, davor),
          y = w.one(E, jetzt);
        a = x && x.v;
        b = y && y.v;
        na = x ? x.n : 0;
        nb = y ? y.n : 0;
      } else {
        if (w.ort) {
          const n = o => Math.min(w.v(E, davor, o).length, w.v(E, jetzt, o).length) * 1e4 + w.v(E, jetzt, o).length;
          ort = n(0) > n(1) ? 0 : 1;
        }
        const x = w.v(E, davor, ort),
          y = w.v(E, jetzt, ort),
          f = w.max ? l => (l.length ? Math.max(...l) : null) : w.f;
        a = f(x);
        b = f(y);
        na = x.length;
        nb = y.length;
        if (!w.max && na > 2 && nb > 2) p = pDiff(x, y, w.f);
      }
      if (a == null && b == null) return null;
      const need = w.one || w.max ? 1 : 3,
        d = a != null && b != null ? b - a : null;
      const u =
        na < need || nb < need || d == null
          ? 'duenn'
          : w.max
            ? d >= w.eq
              ? 'besser'
              : 'kein'
            : Math.abs(d) < w.eq
              ? 'gleich'
              : w.dir === 0
                ? d > 0
                  ? 'mehr'
                  : 'weniger'
                : p != null && p >= 0.2
                  ? 'offen'
                  : d * w.dir > 0
                    ? 'besser'
                    : 'schlechter';
      return { w, n: ort == null ? w.n : `${w.n}, ${T.ORT[ort].toLowerCase()}`, ort, a, b, d, na, nb, p, u, klar: p == null || p < 0.05 };
    }).filter(Boolean);
  };

  /* ---------- Puls zu Leistung ---------- */
  // Vergleicht zwei Zeiträume mit gemeinsamer Steigung: wie viele Schläge mehr oder weniger bei gleicher Leistung?
  B.pulsLeistung = function (E, jetzt, davor) {
    const get = r =>
        E.rides
          .filter(x => inR(x.a.date, r) && x.a.st && x.a.in)
          .map(x => ({ a: x.a, p: x.a.st.filter(s => s[0] <= 75).map(s => [s[1], s[2], s[0]]) }))
          .filter(x => x.p.length > 1),
      A = get(davor),
      C = get(jetzt);
    if (A.length < 3 || C.length < 3) return { A, C, ok: 0 };
    const inner = []; // Steigung aus Punkten innerhalb desselben Zeitraums
    for (const l of [A, C]) {
      const pts = l.flatMap(x => x.p);
      for (let i = 0; i < pts.length; i++)
        for (let j = 0; j < i; j++)
          if (Math.abs(pts[i][0] - pts[j][0]) >= 20) inner.push((pts[i][1] - pts[j][1]) / (pts[i][0] - pts[j][0]));
    }
    const k = Math.min(0.6, Math.max(0.25, med(inner) || 0.42)),
      at = l => l.map(x => med(x.p.map(q => q[1] - k * (q[0] - 150)))),
      a = at(A),
      b = at(C),
      d = med(b) - med(a);
    return { A, C, ok: 1, k, a: med(a), b: med(b), d, w: -d / k, p: pDiff(a, b, med) };
  };
  // Wie weit läuft der Puls im Lauf der Fahrt weg? Bezogen auf Minute 10 bis 35 derselben Fahrt, auf gleiche Leistung umgerechnet
  B.BINS = [
    [10, 35, '0:20'],
    [40, 70, '1:00'],
    [75, 105, '1:30'],
    [110, 140, '2:05'],
    [145, 175, '2:40']
  ];
  B.drift = function (E, r) {
    const L = E.rides
      .filter(x => inR(x.a.date, r) && x.a.st && x.a.sec >= 5000 && x.a.in)
      .map(x => {
        const s = x.a.st.filter(q => q[1] >= 0.5 * x.a.ftp && q[1] <= 0.8 * x.a.ftp),
          z = B.BINS.map(([a, b]) => {
            const l = s.filter(q => q[0] >= a && q[0] <= b).map(q => q[2] - (q[1] - 150) * 0.42);
            return l.length ? mean(l) : null;
          });
        return z[0] == null ? null : { a: x.a, z: z.map(v => (v == null ? null : v - z[0])) };
      })
      .filter(x => x && x.z.slice(1).some(v => v != null));
    return {
      L,
      m: B.BINS.map((_, i) => {
        const l = L.map(x => x.z[i]).filter(v => v != null);
        return l.length >= 2 ? mean(l) : null;
      }),
      n: B.BINS.map((_, i) => L.filter(x => x.z[i] != null).length)
    };
  };

  /* ---------- Schlüsseleinheiten: Ergebnis und Umstände ---------- */
  B.key = function (E) {
    return E.rows
      .filter(r => r.p.key && r.p.sport === 'ride' && r.acts.length)
      .map(r => {
        const a = r.acts.slice().sort((x, y) => y.sec - x.sec)[0],
          R = E.rides.find(x => x.a === a),
          q = E.planOf(r.p),
          c = E.days.get(r.p.date) || {},
          g = [],
          s = [],
          pl = q ? q.iv : [],
          iv = a.iv || [];
        if (pl.length) {
          const need = sum(pl.map(i => i[1])),
            got = sum(iv.map(i => i[1]));
          if (got < 0.85 * need) s.push(`nur ${Math.round((got / need) * 100)} % der Belastungszeit`);
        }
        const lb = B.longBlocks(E, a, r.p),
          kd = lb.length ? lb[lb.length - 1][6] - lb[lb.length - 1][5] : null;
        if (kd != null) {
          if (kd <= -8) s.push(`Kadenz ${kd} rpm`);
          else if (kd >= -3) g.push('Kadenz gehalten');
        }
        if (c.felt === 1) s.push('schwerer als geplant');
        if (c.felt === -1) g.push('leichter als geplant');
        if (c.stomach >= 2) s.push('Magen');
        return { p: r.p, a, x: R ? R.x : {}, s, g, u: s.length ? 'schwach' : g.length ? 'gut' : 'ok' };
      });
  };

  /* ---------- Zusammenhänge ---------- */
  B.X = {
    // kurz: Name in der Farbtafel
    form: { n: 'Form am Vorabend', u: '%', je: 'Je frischer du startest' },
    t3: { n: 'Belastung in den 3 Tagen davor', kurz: 'Belastung 3 Tage', u: 'TSS', je: 'Je mehr Belastung in den 3 Tagen davor' },
    t1: { n: 'Belastung am Vortag', kurz: 'Belastung Vortag', u: 'TSS', je: 'Je mehr Belastung am Vortag' },
    legs: { n: 'Beine', u: '', je: 'Je schwerer die Beine' },
    sleep: { n: 'Schlaf', u: 'h', je: 'Je länger der Schlaf', d: 1 },
    uk: { n: 'Beintraining am Vortag', kurz: 'Beintraining Vortag', u: '', bin: 1, je: 'Nach Beintraining am Vortag' },
    gh: { n: 'Kohlenhydrate pro Stunde', kurz: 'Kohlenhydrate', u: 'g', je: 'Je mehr Kohlenhydrate pro Stunde' },
    min: { n: 'Dauer der Fahrt', u: 'min', je: 'Je länger die Fahrt' },
    start: { n: 'Startzeit', u: 'Uhr', je: 'Je später am Tag' }
  };
  B.Y = {
    // up/dn: Satzteil nach „Je mehr …, desto …“; jaUp/jaDn: nach „Nach Beintraining am Vortag …“
    legs: {
      n: 'Beine am selben Tag',
      kurz: 'Beine',
      u: '',
      achse: 'Beine: 1 frisch, 5 schwer',
      up: 'schwerer die Beine',
      dn: 'frischer die Beine',
      jaUp: 'sind die Beine schwerer',
      jaDn: 'sind die Beine frischer'
    },
    legs1: {
      n: 'Beine am Tag danach',
      kurz: 'Beine danach',
      u: '',
      achse: 'Beine am Folgetag: 1 frisch, 5 schwer',
      up: 'schwerer die Beine am Tag danach',
      dn: 'frischer die Beine am Tag danach',
      jaUp: 'sind die Beine am Folgetag schwerer',
      jaDn: 'sind die Beine am Folgetag frischer'
    },
    h150: {
      n: 'Puls bei 150 W, indoor',
      kurz: 'Puls 150 W',
      u: 'bpm',
      up: 'höher der Puls bei 150 W',
      dn: 'niedriger der Puls bei 150 W',
      jaUp: 'ist der Puls bei 150 W höher',
      jaDn: 'ist der Puls bei 150 W niedriger'
    },
    dec: {
      n: 'Entkopplung',
      u: '%',
      d: 1,
      up: 'stärker läuft der Puls weg',
      dn: 'stabiler bleibt der Puls',
      jaUp: 'läuft der Puls stärker weg',
      jaDn: 'bleibt der Puls stabiler'
    },
    kad: {
      n: 'Kadenzverlust in langen Blöcken',
      kurz: 'Kadenz',
      u: 'rpm',
      achse: 'Kadenz Ende minus Anfang (rpm)',
      up: 'besser hältst du die Kadenz',
      dn: 'stärker fällt die Kadenz',
      jaUp: 'hältst du die Kadenz besser',
      jaDn: 'fällt die Kadenz stärker'
    },
    felt: {
      n: 'Gefühl gegen Plan',
      kurz: 'Gefühl',
      u: '',
      achse: '−1 leichter, 1 schwerer als geplant',
      up: 'schwerer fühlt es sich an als geplant',
      dn: 'leichter fühlt es sich an als geplant',
      jaUp: 'fühlt es sich schwerer an als geplant',
      jaDn: 'fühlt es sich leichter an als geplant'
    },
    magen: {
      n: 'Magen',
      u: '',
      achse: 'Magen: 0 nichts, 3 abgebrochen',
      up: 'mehr Magenprobleme',
      dn: 'weniger Magenprobleme',
      jaUp: 'gibt es mehr Magenprobleme',
      jaDn: 'gibt es weniger Magenprobleme'
    }
  };
  // Zwei Sichten: jede Fahrt mit ihren Umständen oder jeder Tag mit Tages-Check, egal in welcher Sportart
  B.FAHRT = { X: B.X, Y: B.Y, l: E => E.rides.filter(q => q.first) };
  B.TAG = {
    X: {
      form: B.X.form,
      t1: B.X.t1,
      t3: B.X.t3,
      h1: { n: 'Trainingszeit am Vortag', kurz: 'Trainingszeit Vortag', u: 'h', d: 1, je: 'Je länger das Training am Vortag' },
      uk: B.X.uk,
      sleep: B.X.sleep
    },
    Y: {
      legs: B.Y.legs,
      sleep: {
        n: 'Schlaf',
        u: 'h',
        d: 1,
        up: 'länger der Schlaf',
        dn: 'kürzer der Schlaf',
        jaUp: 'ist der Schlaf länger',
        jaDn: 'ist der Schlaf kürzer'
      },
      felt: B.Y.felt
    },
    l: E => E.tage || (E.tage = B.tage(E))
  };
  B.tage = E =>
    [...E.days.values()]
      .filter(c => c.date <= E.today && ['legs', 'sleep', 'felt'].some(k => c[k] != null))
      .map(c => {
        const y = D.add(c.date, -1),
          l = E.loadAt(y);
        return {
          a: { date: c.date, name: '' },
          x: {
            form: l ? T.formPct(l) : null,
            t1: tss(E, y),
            t3: tss(E, y) + tss(E, D.add(y, -1)) + tss(E, D.add(y, -2)),
            h1: sum((E.actsBy.get(y) || []).filter(a => !a.cm).map(a => a.sec)) / 3600,
            uk: legDay(E, y) ? 1 : 0,
            sleep: c.sleep
          },
          y: { legs: c.legs, sleep: c.sleep, felt: c.felt }
        };
      });
  B.pair = function (E, xk, yk, r, art = B.FAHRT) {
    if (xk === yk) return null;
    const pts = art
        .l(E)
        .filter(q => (!r || inR(q.a.date, r)) && q.x[xk] != null && q.y[yk] != null)
        .map(q => ({ x: +q.x[xk], y: +q.y[yk], a: q.a })),
      n = pts.length,
      vx = new Set(pts.map(p => Math.round(p.x * 10))).size,
      vy = new Set(pts.map(p => p.y)).size,
      o = { xk, yk, pts, n, art };
    const bin = art.X[xk].bin,
      few = bin && Math.min(pts.filter(p => p.x).length, pts.filter(p => !p.x).length) < 3;
    if (n < 8 || vx < (bin ? 2 : 4) || vy < 2 || few) return Object.assign(o, { why: n < 8 ? 'wenig' : few ? 'gruppe' : 'gleich' });
    const x = pts.map(p => p.x),
      y = pts.map(p => p.y),
      cnt = {};
    for (const v of y) cnt[v] = (cnt[v] || 0) + 1;
    o.var = n - Math.max(...Object.values(cnt)); // Tage, die vom häufigsten Ergebnis abweichen
    o.r = corr(rank(x), rank(y));
    o.p = pCorr(x, y);
    o.line = line(pts.map(p => [p.x, p.y]));
    return o;
  };
  // Alle Paare prüfen, die auffälligen nach vorn
  B.pairs = function (E, r, art = B.FAHRT) {
    const o = [];
    for (const xk in art.X)
      for (const yk in art.Y) {
        const q = B.pair(E, xk, yk, r, art);
        if (q && q.r != null) o.push(q);
      }
    const top = o
      .filter(q => q.n >= 10 && q.p < 0.1 && Math.abs(q.r) >= 0.4 && q.var >= 5)
      .sort((a, b) => a.p - b.p || Math.abs(b.r) - Math.abs(a.r));
    return { l: o, all: o.length, top, zufall: Math.round(o.length * 0.1) };
  };
  B.say = q => {
    const X = q.art.X[q.xk],
      Y = q.art.Y[q.yk];
    return X.bin ? `${X.je} ${q.r > 0 ? Y.jaUp : Y.jaDn}` : `${X.je}, desto ${q.r > 0 ? Y.up : Y.dn}`;
  };
  // Wie belastbar ist ein Unterschied? p aus dem Permutationstest, n = Zahl der Messungen
  B.sicher = (p, n) => (p == null ? '' : p < 0.01 && n >= 12 ? 'hoch' : p < 0.05 ? 'mittel' : 'gering');
  B.stark = r =>
    (Math.abs(r) >= 0.7 ? 'starker' : Math.abs(r) >= 0.5 ? 'deutlicher' : Math.abs(r) >= 0.3 ? 'schwacher' : 'kein erkennbarer') +
    ' Zusammenhang';

  if (typeof module !== 'undefined') module.exports = T;
})(typeof globalThis !== 'undefined' ? globalThis : this);
