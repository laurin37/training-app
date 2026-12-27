/* Analyse einer einzelnen Einheit: Entkopplung, Blöcke und Runden, Vergleich mit ähnlichen Einheiten. Ohne Oberfläche, läuft auch in Node. */
(function (g) {
  'use strict';
  const T = g.T,
    M = g.TM,
    Z = (T.Z = {});
  const mittel = l => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null),
    median = l => {
      const s = l.slice().sort((a, b) => a - b),
        m = s.length >> 1;
      return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null;
    };
  Z.spur = (a, tr, cfg) => M.spur(tr, a.hrOk, T.ref(cfg));

  /* ---------- Blöcke ---------- */
  // Stellen der Blöcke, die zusammengehören: ähnlich lang und ähnlich hart. Bei mehreren Gruppen zählt die mit der meisten Zeit,
  // das Einfahren kurz vor dem Hauptteil fällt damit weg
  Z.gruppe = function (iv) {
    let best = [],
      zeit = 0;
    for (const x of iv || []) {
      const l = iv
          .map((y, i) => (Math.abs(y[2] - x[2]) <= 0.08 * x[2] && Math.abs(y[1] - x[1]) <= 0.2 * x[1] ? i : -1))
          .filter(i => i >= 0),
        s = T.sum(l, i => iv[i][1]);
      if (s > zeit) {
        best = l;
        zeit = s;
      }
    }
    return best;
  };
  // Machen die Blöcke die Einheit aus, oder sind es kurze Einlagen in einer Grundlagenfahrt?
  Z.intervalle = a => T.sum(Z.gruppe(a.iv), i => a.iv[i][1]) >= 0.2 * a.sec;
  // Werte je Block. erh: Schläge, um die der Puls in der ersten Minute danach fällt
  Z.bloecke = function (a, s) {
    const S = M.HD;
    return (a.iv || []).map(([von, dauer, w, hr, cad, c0, c1]) => {
      const x = { von, dauer, w, hr, cad, c0, c1, ef: hr ? w / hr : null, erh: null };
      if (s) {
        const e = Math.round((von + dauer) / S),
          puls = i => {
            const l = [];
            for (let k = i - 1; k <= i + 1; k++) if (s.ok[k]) l.push(s.h[k]);
            return l.length > 1 ? mittel(l) : null;
          },
          p0 = puls(e - 1),
          p1 = puls(e + 60 / S),
          danach = s.w && e + 60 / S < s.n ? mittel(s.w.slice(e + 1, e + 60 / S)) : null;
        if (p0 && p1 && danach != null && danach < 0.75 * w) x.erh = Math.round(p0 - p1);
      }
      return x;
    });
  };
  // Was sich vom ersten zum letzten Block der Gruppe getan hat. l: Werte aus Z.bloecke
  Z.trend = function (l) {
    if (l.length < 2) return null;
    const a = l[0],
      b = l[l.length - 1],
      mitPuls = a.hr && b.hr;
    return {
      n: l.length,
      w: ((b.w - a.w) / a.w) * 100,
      hr: mitPuls ? b.hr - a.hr : null,
      ef: mitPuls ? ((b.ef - a.ef) / a.ef) * 100 : null,
      cad: b.c0 && b.c1 ? b.c1 - b.c0 : null
    };
  };

  /* ---------- Runden ---------- */
  // geraet: die Runden vom Gerät (a.rd), sonst gleiche Stücke: Laufen je Kilometer, Schwimmen je 200 m, Rad nach Zeit.
  // Ergebnis: { nach: 'rd' | 'km' | 'm' | 'min', je, l: [{ von, dauer, w, v (m/s), hr, cad, ef }] }. Ein kurzer Rest am Ende fällt weg
  Z.runden = function (a, tr, cfg, geraet) {
    if (!tr || (geraet && !(Array.isArray(a.rd) && a.rd.length > 1))) return null;
    const dt = tr.dt,
      n = Math.max(...['w', 'v', 'cad'].map(k => (tr[k] || []).length), Math.floor(((tr.h || []).length * M.HD) / dt)),
      s = Z.spur(a, tr, cfg),
      l = [];
    if (!n || (!tr.w && !tr.v && !s)) return null;
    const strecke = a.sport !== 'ride' && tr.v && a.km,
      je = strecke ? (a.sport === 'swim' ? 200 : 1000) : a.sec <= 4500 ? 600 : a.sec <= 9000 ? 900 : 1800,
      // Das Tempo im Verlauf ist gerundet, die Strecke der Einheit ist genauer
      f = strecke ? (a.km * 1000) / (T.sum(tr.v, x => x / 100) * dt || 1) : 1,
      weg = i => (strecke ? ((tr.v[i] || 0) / 100) * dt * f : dt),
      aus = (r, i, j, lo) => {
        const q = r ? r.slice(i, j).filter(x => x != null && x > lo) : [];
        return q.length ? mittel(q) : null;
      };
    const stueck = (i0, j) => {
      const von = i0 * dt,
        dauer = (j - i0) * dt,
        x = { von, dauer, w: aus(tr.w, i0, j, -1), v: null, hr: null, cad: aus(tr.cad, i0, j, 25), ef: null };
      if (tr.v) x.v = (aus(tr.v, i0, j, -1) / 100) * f;
      if (s) {
        const q = [];
        for (let k = Math.round(von / M.HD), e = Math.min(s.n, Math.round((von + dauer) / M.HD)); k < e; k++) if (s.ok[k]) q.push(s.h[k]);
        if (q.length * M.HD >= 0.5 * dauer) x.hr = mittel(q);
      }
      if (x.hr) x.ef = x.w ? x.w / x.hr : a.sport !== 'ride' && x.v ? (x.v * 60) / x.hr : null;
      l.push(x);
    };
    if (geraet) {
      for (const [von, dauer, m] of a.rd) {
        const i = Math.round(von / dt),
          j = Math.min(n, Math.max(i + 1, Math.round((von + dauer) / dt)));
        if (i >= j) continue;
        stueck(i, j);
        const x = l[l.length - 1]; // genauer als das Raster des Verlaufs
        x.von = von;
        x.dauer = dauer;
        if (m) {
          x.v = m / dauer;
          x.m = m;
          if (x.hr && a.sport !== 'ride') x.ef = (x.v * 60) / x.hr;
        }
      }
      return l.length > 1 ? { nach: 'rd', l } : null;
    }
    let i0 = 0,
      sum = 0;
    const ab = j => {
      stueck(i0, j);
      i0 = j;
    };
    for (let i = 0; i < n; i++) {
      sum += weg(i);
      if (sum >= je) {
        ab(i + 1);
        sum -= je; // Der Überstand gehört zur nächsten Runde
      }
    }
    if (sum >= je / 2) ab(n);
    return l.length > 1 ? { nach: strecke ? (a.sport === 'swim' ? 'm' : 'km') : 'min', je: strecke ? je : je / 60, l } : null;
  };

  /* ---------- Entkopplung ---------- */
  // Wie M.entkopplung, dazu pts: Effizienz in 5-Minuten-Stücken [Minute, Wert, Leistung oder Tempo, Puls].
  // Rad: Watt je Schlag. Laufen: Meter je Schlag. null: keine Ausdauereinheit oder nichts zum Rechnen da
  Z.entkopplung = function (a, tr, cfg) {
    if (!['ride', 'run'].includes(a.sport)) return null;
    const s = tr && Z.spur(a, tr, cfg),
      lauf = a.sport === 'run',
      x = s && (lauf ? s.v && s.v.map(v => (v * 60) / 100) : a.ftp ? s.w : null), // Laufen: Meter pro Minute
      dauer = tr && a.sec >= 2400 && !(a.iv || []).length;
    if (!x) return dauer ? { grund: s ? 'daten' : 'gurt' } : null;
    const S = M.HD,
      m = lauf ? median(x.filter(v => v > 60)) || 0 : 0,
      r = M.entkopplung(
        x,
        s.h,
        s.ok,
        M.roll(x, 30 / S),
        lauf ? { lo: 0.75 * m, hi: 1.25 * m } : { lo: 0.5 * a.ftp, hi: 0.8 * a.ftp, hart: 0.84 * a.ftp },
        S
      );
    if (r.grund) return dauer ? r : null;
    const pts = [],
      N = 300 / S;
    for (let i = r.idx[0], e = r.idx[r.idx.length - 1]; i + N / 2 <= e; i += N) {
      let u = 0,
        h = 0,
        k = 0;
      for (const j of r.idx)
        if (j >= i && j < i + N && s.ok[j]) {
          u += x[j];
          h += s.h[j];
          k++;
        }
      if (k >= N / 2) pts.push([((i + N / 2) * S) / 60, u / h, u / k, h / k]);
    }
    return Object.assign(r, {
      lauf,
      pts,
      von: (r.idx[0] * S) / 60,
      mitte: (r.idx[r.half] * S) / 60,
      bis: (r.idx[r.idx.length - 1] * S) / 60
    });
  };

  /* ---------- Ähnliche Einheiten ---------- */
  // Kennwert einer Einheit für den Vergleich: { art, x Leistung oder Tempo, hr, ef, rel Anteil der FTP, n Zahl der Messungen, dauer }.
  // Intervalle: die ersten k Blöcke der Gruppe. Grundlage: gleichmäßige 5-Minuten-Stücke bis Minute 70, damit die Länge nicht zählt.
  // Laufen und Schwimmen: die ganze Einheit, Tempo in Metern pro Minute
  Z.kennwert = function (a, k = 3) {
    const wert = (art, l, dauer, ftp) => {
      const x = mittel(l.map(q => q[0])),
        hr = mittel(l.map(q => q[1]));
      return { art, x, hr, ef: x / hr, rel: ftp ? x / ftp : null, n: l.length, dauer };
    };
    if (a.sport === 'run' || a.sport === 'swim')
      return a.hr && a.hrq >= 50 && a.km ? wert('tempo', [[(a.km * 1000) / (a.sec / 60), a.hr]], a.sec) : null;
    if (a.sport !== 'ride' || !a.ftp) return null;
    if (Z.intervalle(a)) {
      const alle = Z.gruppe(a.iv).map(i => a.iv[i]),
        l = alle.slice(0, k).filter(i => i[3]);
      return alle.length >= k && l.length >= Math.max(1, k - 1)
        ? wert(
            'block',
            l.map(i => [i[2], i[3]]),
            median(alle.map(i => i[1])),
            a.ftp
          )
        : null;
    }
    const st = (a.st || []).filter(q => q[0] <= 65 && q[1] < 0.8 * a.ftp);
    return st.length >= 3
      ? wert(
          'grund',
          st.map(q => [q[1], q[2]]),
          a.sec,
          a.ftp
        )
      : null;
  };
  // Ähnlich heißt: dieselbe Sportart, dieselbe Art, drinnen oder draußen wie diese, vergleichbare Dauer und Intensität.
  // Mehr Watt heißen von allein mehr Watt je Schlag. Beim Rad wird der Puls deshalb erst auf die Leistung dieser Einheit umgerechnet.
  // Ergebnis: { ich, l: [{ a, …Kennwert }] nach Datum mit dieser Einheit, n Zahl der anderen, m ihr Mittel, d Abstand dazu in %,
  // dhr Abstand in Schlägen, besser Zahl der übertroffenen }
  Z.aehnlich = function (a, acts, cfg) {
    const k = Z.intervalle(a) ? Math.min(3, Z.gruppe(a.iv).length) : 3,
      ich = Z.kennwert(a, k);
    if (!ich) return null;
    const passt = (x, y, um) => Math.abs(y / x - 1) <= um,
      l = [];
    for (const b of acts) {
      if (b.id === a.id || b.cm || b.sport !== a.sport || !!b.in !== !!a.in) continue;
      const w = Z.kennwert(b, k);
      if (!w || w.art !== ich.art) continue;
      if (ich.art === 'block' ? !passt(ich.dauer, w.dauer, 0.25) : w.dauer < 0.5 * ich.dauer || w.dauer > 2 * ich.dauer) continue;
      if (ich.art === 'tempo' ? !passt(ich.x, w.x, 0.15) : !passt(ich.rel, w.rel, 0.08)) continue;
      const hr = w.hr + (ich.art === 'tempo' ? 0 : (ich.x - w.x) * T.ref(cfg).k);
      l.push(Object.assign({ a: b }, w, { hrG: hr, ef: (ich.art === 'tempo' ? w.x : ich.x) / hr }));
    }
    const m = mittel(l.map(q => q.ef));
    return {
      ich,
      k,
      n: l.length,
      m,
      d: m ? (ich.ef / m - 1) * 100 : null,
      dhr: m ? ich.hr - mittel(l.map(q => q.hrG)) : null,
      besser: l.filter(q => q.ef < ich.ef).length,
      l: l.concat(Object.assign({ a }, ich)).sort((p, q) => (p.a.date + p.a.start < q.a.date + q.a.start ? -1 : 1))
    };
  };

  if (typeof module !== 'undefined') module.exports = Z;
})(typeof globalThis !== 'undefined' ? globalThis : this);
