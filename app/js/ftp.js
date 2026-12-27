/* FTP zwischen den Tests und Prognose mit Spannweite. Ohne Oberfläche, läuft auch in Node.

   Modell: ln FTP(Tag) = Grundwert + a · Rad-Fitness (42 Tage) + b · Trainingsaufbau (200 Tage) + Zufallsweg + Messfehler.
   Der langsame Teil bildet ab, dass sich Monate an Training summieren und der Zuwachs dabei kleiner wird, der schnelle, dass Pausen
   kosten. Wie stark Training bei dir wirkt (a, b), startet mit einer Annahme und wird mit jedem Test genauer. Alles ist normalverteilt
   und linear, deshalb gibt es eine geschlossene Lösung (Gauß-Prozess) mit Spannweite, ohne Zufallszahlen */
(function (g) {
  'use strict';
  const T = g.T,
    D = T.D,
    F = (T.F = {});
  // Annahmen vor dem ersten Test. a, b: Zuwachs je Punkt (TSS pro Tag) mit Unsicherheit. weg: was sich in 30 Tagen ohne erkennbaren
  // Grund ändert. plan: wie weit das ganze Training vom Plan abweichen kann. Messfehler: 20-min-Test 2,9 % (Borszcz 2020)
  F.A = {
    a: [0.001, 0.0006],
    b: [0.003, 0.0015],
    weg: 0.015,
    plan: 0.15,
    lang: 200,
    fehler: { cp: 0.02, ramp: 0.03, fahrt: 0.03, unsicher: 0.08 }
  };
  F.Z80 = 1.2816; // 80 % der Normalverteilung liegen innerhalb von ± 1,28

  /* ---------- Messungen ---------- */
  // ftp gilt immer indoor, best ist gemessen, bei in: 0 also draußen. Ein Ramp ohne FTP zählt mit seiner besten Minute. Passen beste Minute und eingetragene FTP nicht zusammen, war es kein voller Test:
  // Dann zählt der eingetragene Wert, aber nur schwach
  F.messungen = (tests, cfg) =>
    tests
      .filter(x => x.kind !== 'ref')
      .map(x => {
        const r =
            x.kind !== 'cp' && x.best > 0 && cfg.ramp && cfg.ramp.ftp ? (x.best * cfg.ramp.ftp) / (x.in === 0 ? T.outF(cfg) : 1) : null,
          w = x.ftp > 0 ? x.ftp : r;
        if (!w) return null;
        const passt = !(x.ftp > 0 && r) || Math.abs(Math.log(x.ftp / r)) < 0.05,
          art = !passt ? 'unsicher' : x.kind === 'cp' ? 'cp' : 'ramp';
        return { d: x.date, w, art, sd: F.A.fehler[art] };
      })
      .filter(Boolean)
      .sort((a, b) => (a.d < b.d ? -1 : 1));
  // Was eine Fahrt mindestens zeigt: beste Stunde oder 95 % der besten 20 Minuten, draußen auf den Trainer umgerechnet
  F.mindestens = (a, cfg) => {
    const b = a.best || {},
      w = Math.max(b[3600] || 0, 0.95 * (b[1200] || 0));
    return w ? (w * T.ftpAt(cfg, a.date, true)) / T.ftpAt(cfg, a.date, !!a.in) : 0;
  };

  /* ---------- Belastung: Rad-Fitness c und Aufbau s je Tag ---------- */
  // Wie viel vom geplanten Training zuletzt wirklich zusammenkam (12 Wochen, dazu 4 Wochen „genau wie geplant“ als Gegengewicht)
  F.quote = (L, blocks, today) => {
    const tss = new Map(L.map(p => [p.d, p.l]));
    let soll = 0,
      ist = 0,
      n = 0;
    for (const w of blocks.flatMap(b => b.weeks || []).filter(w => D.add(w.from, 6) < today && w.from >= D.add(today, -90))) {
      soll += w.h * 52;
      for (let i = 0; i < 7; i++) ist += tss.get(D.add(w.from, i)) || 0;
      n++;
    }
    return n && soll ? Math.max(0.5, Math.min(1.1, ((ist / soll) * n + 4) / (n + 4))) : 1;
  };
  F.last = ({ acts, plans, blocks, today, end }) => {
    const L = T.load(acts, plans, blocks, today, end, 'ride'),
      m = F.quote(L, blocks, today),
      bekannt = new Set(
        plans
          .filter(p => p.sport === 'ride')
          .map(p => D.mon(p.date))
          .concat(blocks.flatMap(b => (b.weeks || []).map(w => w.from)))
      ),
      // Reicht der Plan nicht so weit, geht es weiter wie in den letzten 6 Wochen
      sonst =
        T.sum(
          L.filter(p => p.d < today && p.d >= D.add(today, -42)),
          p => p.l
        ) / 42,
      [kc, ks] = [42, F.A.lang].map(n => 1 - Math.exp(-1 / n)),
      x = { c: 0, s: 0, dc: 0, ds: 0 }; // dc, ds: wie stark c und s davon abhängen, ob der Plan aufgeht
    const tage = new Map();
    L.forEach((p, i) => {
      const plan = p.fut ? (bekannt.has(D.mon(p.d)) ? p.l * m : sonst) : 0,
        l = p.fut ? plan : p.l;
      x.c += (l - x.c) * kc;
      x.s += (l - x.s) * ks;
      x.dc += (plan - x.dc) * kc;
      x.ds += (plan - x.ds) * ks;
      tage.set(p.d, { d: p.d, i, ...x });
    });
    return { tage, quote: m };
  };

  /* ---------- Rechnen ---------- */
  // Löst K · x = v für mehrere rechte Seiten, K ist symmetrisch und positiv (Cholesky)
  const loeser = K => {
    const n = K.length,
      L = K.map(() => new Array(n).fill(0));
    for (let i = 0; i < n; i++)
      for (let j = 0; j <= i; j++) {
        let s = K[i][j];
        for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
        L[i][j] = i === j ? Math.sqrt(s) : s / L[j][j];
      }
    return v => {
      const y = v.slice();
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < i; k++) y[i] -= L[i][k] * y[k];
        y[i] /= L[i][i];
      }
      for (let i = n - 1; i >= 0; i--) {
        for (let k = i + 1; k < n; k++) y[i] -= L[k][i] * y[k];
        y[i] /= L[i][i];
      }
      return y;
    };
  };
  // M: Messungen, tage: Belastung je Tag. Ergebnis: Funktion Tag -> { m: Mittel, sd } von ln FTP
  F.anpassen = (M, tage) => {
    const A = F.A,
      mu = [Math.log(M[0].w), A.a[0], A.b[0]],
      va = [0.09, A.a[1] ** 2, A.b[1] ** 2],
      q = A.weg ** 2 / 30,
      p0 = tage.get(M[0].d),
      phi = p => [1, p.c - p0.c, p.s - p0.s],
      mal = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2],
      // Der Zufallsweg beginnt am ersten Test und läuft in beide Richtungen
      weg = (p, r) => {
        const x = p.i - p0.i,
          y = r.i - p0.i;
        return x * y > 0 ? q * Math.min(Math.abs(x), Math.abs(y)) : 0;
      },
      kov = (p, r) => {
        const x = phi(p),
          y = phi(r);
        return va[0] * x[0] * y[0] + va[1] * x[1] * y[1] + va[2] * x[2] * y[2] + weg(p, r);
      },
      P = M.map(x => tage.get(x.d)),
      los = loeser(P.map((p, i) => P.map((r, j) => kov(p, r) + (i === j ? M[i].sd ** 2 : 0)))),
      al = los(M.map((x, i) => Math.log(x.w) - mal(phi(P[i]), mu))),
      // Wirkung des Trainings, nachdem die Tests gesprochen haben
      wirkung = [1, 2].map(k => mu[k] + va[k] * P.reduce((s, p, i) => s + phi(p)[k] * al[i], 0));
    return d => {
      const p = tage.get(d);
      if (!p) return null;
      const k = P.map(r => kov(p, r)),
        b = los(k),
        v = kov(p, p) - k.reduce((s, x, i) => s + x * b[i], 0),
        pl = (wirkung[0] * p.dc + wirkung[1] * p.ds) * A.plan;
      return { m: mal(phi(p), mu) + k.reduce((s, x, i) => s + x * al[i], 0), sd: Math.sqrt(Math.max(0, v) + pl * pl) };
    };
  };
  // Starke Fahrten zählen nur, wenn sie über der Kurve liegen: Jede normale Fahrt liegt darunter und sagt nichts über die FTP.
  // Mehr als 15 % darüber ist eher ein Messfehler
  const mitFahrten = (M, fahrten, tage) => {
    let f = F.anpassen(M, tage);
    const l = fahrten.slice();
    for (let n = 0; n < 8; n++) {
      let best = null;
      for (const x of l) {
        const u = Math.log(x.w) - f(x.d).m;
        if (u > 0.005 && u < 0.15 && (!best || u > best.u)) best = { x, u };
      }
      if (!best) break;
      M = M.concat(best.x);
      l.splice(l.indexOf(best.x), 1);
      f = F.anpassen(M, tage);
    }
    return { M, f };
  };
  const wert = (r, mehr = 0) => {
    const sd = Math.sqrt(r.sd ** 2 + mehr ** 2);
    return { w: Math.exp(r.m), lo: Math.exp(r.m - F.Z80 * sd), hi: Math.exp(r.m + F.Z80 * sd) };
  };

  // o: { acts, plans, blocks, tests, cfg, today, end }. null ohne einen einzigen Test.
  // at(Tag): { w, lo, hi } in Watt am Trainer, die wahre FTP liegt in 8 von 10 Fällen zwischen lo und hi.
  // chance(Tag, Watt): Wahrscheinlichkeit, dass die FTP dann mindestens so hoch ist
  F.modell = o => {
    const { tage, quote } = F.last(o),
      M0 = F.messungen(o.tests, o.cfg).filter(x => x.d <= o.today && tage.has(x.d));
    if (!M0.length) return null;
    const am = new Set(M0.map(x => x.d)),
      fahrten = o.acts
        .filter(a => a.sport === 'ride' && a.date > M0[0].d && a.date <= o.today && !am.has(a.date))
        .map(a => ({ d: a.date, w: F.mindestens(a, o.cfg), art: 'fahrt', sd: F.A.fehler.fahrt }))
        .filter(x => x.w > 0),
      { M, f } = mitFahrten(M0, fahrten, tage);
    return {
      von: M0[0].d,
      heute: o.today,
      bis: [...tage.keys()].pop(),
      quote,
      tests: M0,
      fahrten: M.slice(M0.length).sort((a, b) => (a.d < b.d ? -1 : 1)),
      at: d => {
        const r = f(d);
        return r && wert(r);
      },
      chance: (d, w) => {
        const r = f(d);
        return r && phiN((r.m - Math.log(w)) / r.sd);
      },
      // Was das Modell vor jedem Test erwartet hätte, nur mit den Tests davor. Mit Messfehler, denn verglichen wird mit einer Messung
      rueck: () =>
        M0.slice(1).map((x, i) => {
          const davor = M0.slice(0, i + 1),
            r = mitFahrten(
              davor,
              fahrten.filter(y => y.d < x.d),
              tage
            ).f(x.d),
            e = wert(r, x.sd);
          return { ...x, erwartet: e, drin: x.w >= e.lo && x.w <= e.hi };
        })
    };
  };
  // Verteilungsfunktion der Normalverteilung (Abramowitz und Stegun 26.2.17)
  const phiN = z => {
    const t = 1 / (1 + 0.2316419 * Math.abs(z)),
      p =
        (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) *
        t *
        (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return z > 0 ? 1 - p : p;
  };

  if (typeof module !== 'undefined') module.exports = F;
})(typeof globalThis !== 'undefined' ? globalThis : this);
