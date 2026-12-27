/* Kennzahlen aus Sekundendaten und Workout-Text. Läuft in der Seite und in Node. */
(function (g) {
  'use strict';
  const M = {};

  /* ---------- Aufbereitung ---------- */
  // Strava-Streams -> 1-Hz-Reihen. Lücken bis 5 s (bei ausgedünnten Streams entsprechend mehr) werden gehalten, längere sind Pausen.
  M.clean = function (s) {
    const t = s.time || [],
      n0 = t.length,
      T = [],
      W = s.watts ? [] : null,
      H = s.heart_rate ? [] : null,
      C = s.cadence ? [] : null,
      D = s.distance ? [] : null,
      V = s.velocity_smooth ? [] : null,
      A = s.altitude ? [] : null;
    const gaps = [];
    for (let i = 1; i < n0; i += Math.max(1, n0 >> 9)) gaps.push(t[i] - t[i - 1]);
    gaps.sort((a, b) => a - b);
    const hold = Math.max(5, 2.5 * (gaps[gaps.length >> 1] || 1));
    for (let i = 0; i < n0; i++) {
      const dt = i ? t[i] - t[i - 1] : 1,
        rep = i && dt > 1 && dt <= hold ? Math.round(dt) : 1;
      for (let k = rep - 1; k >= 0; k--) {
        T.push(t[i] - k);
        if (W) W.push(Math.max(0, +s.watts[i] || 0));
        if (H) H.push(+s.heart_rate[i] || 0);
        if (C) C.push(+s.cadence[i] || 0);
        if (D) D.push(+s.distance[i] || 0);
        if (V) V.push(+s.velocity_smooth[i] || 0);
        if (A) A.push(+s.altitude[i] || 0);
      }
    }
    return { t: T, w: W, hr: H, cad: C, dist: D, v: V, alt: A, n: T.length };
  };
  // Runden vom Gerät [[Beginn, Ende, Meter]] in Sekunden seit dem Start auf die Reihen aus M.clean legen, in denen Pausen fehlen:
  // [[Start s, Dauer s, Meter]]. Eine einzige Runde ist die ganze Einheit und sagt nichts, dann bleibt die Liste leer
  M.rundenLage = function (stream, l) {
    const t = M.clean(stream).t,
      t0 = t[0] || 0,
      ab = x => {
        let a = 0,
          b = t.length;
        while (a < b) {
          const m = (a + b) >> 1;
          if (t[m] - t0 < x) a = m + 1;
          else b = m;
        }
        return a;
      },
      r = (l || []).map(([x, y, m]) => [ab(x), ab(y) - ab(x), m == null ? null : Math.round(m)]).filter(x => x[1] >= 5);
    return r.length > 1 ? r : [];
  };
  const prefix = a => {
    const p = new Float64Array(a.length + 1);
    for (let i = 0; i < a.length; i++) p[i + 1] = p[i] + a[i];
    return p;
  };
  M.roll = function (a, k) {
    // gleitendes Mittel rückwärts
    const p = prefix(a),
      o = new Float32Array(a.length);
    for (let i = 0; i < a.length; i++) {
      const j = Math.max(0, i + 1 - k);
      o[i] = (p[i + 1] - p[j]) / (i + 1 - j);
    }
    return o;
  };
  const mean = (a, i = 0, j = a.length) => {
    let s = 0;
    for (let k = i; k < j; k++) s += a[k];
    return j > i ? s / (j - i) : 0;
  };
  M.np = function (w) {
    if (!w || !w.length) return 0;
    if (w.length < 60) return mean(w);
    const r = M.roll(w, 30);
    let s = 0,
      c = 0;
    for (let i = 29; i < r.length; i++) {
      s += r[i] ** 4;
      c++;
    }
    return Math.pow(s / c, 0.25);
  };
  M.tss = (sec, np, ftp) => (ftp ? ((sec * np * (np / ftp)) / (ftp * 3600)) * 100 : 0);

  /* ---------- Zonen ---------- */
  M.ZB = [0.555, 0.755, 0.875, 0.945, 1.055, 1.205, 1.505];
  M.ZN = ['Z1', 'Z2', 'Z3', 'SST', 'Z4', 'Z5', 'Z6', 'Z7'];
  M.zones = function (w, ftp, smooth) {
    const a = smooth ? M.roll(w, smooth) : w,
      z = [0, 0, 0, 0, 0, 0, 0, 0],
      l = [0, 0, 0];
    for (let i = 0; i < a.length; i++) {
      const f = a[i] / ftp;
      let k = 0;
      while (k < 7 && f > M.ZB[k]) k++;
      z[k]++;
      l[f <= 0.755 ? 0 : f <= 1 ? 1 : 2]++;
    }
    return { z, lmh: l };
  };

  /* ---------- Puls ---------- */
  // Referenz: 150 W ≈ 125 bpm, +0,42 bpm je Watt. Damit fallen Gurtausfälle und Sprünge auf.
  M.REF = { w: 150, hr: 125, k: 0.42, max: 193 };
  M.hrMask = function (hr, w, ref = M.REF) {
    const n = hr.length,
      ok = new Uint8Array(n),
      pw = w ? M.roll(w, 150) : null;
    let run = 0;
    const stuck = new Uint8Array(n);
    for (let i = 1; i <= n; i++) {
      if (i < n && hr[i] === hr[i - 1]) run++;
      else {
        if (run >= 60) for (let k = i - run - 1; k < i; k++) stuck[k] = 1;
        run = 0;
      }
    }
    const jump = new Float32Array(n);
    for (let i = 1; i < n; i++) jump[i] = Math.abs(hr[i] - hr[i - 1]) > 7 ? 1 : 0;
    const pj = prefix(jump);
    for (let i = 0; i < n; i++) {
      const h = hr[i];
      if (h < 50 || h > ref.max + 4 || stuck[i]) continue;
      const a = Math.max(0, i - 15),
        b = Math.min(n, i + 16);
      if (pj[b] - pj[a] > 1) continue;
      if (pw && i > 150 && pw[i] > 60) {
        const e = ref.hr + (pw[i] - ref.w) * ref.k;
        if (h < e - 28 || h > e + 42) continue;
      }
      ok[i] = 1;
    }
    return ok;
  };
  // Vorschlag, welche Abschnitte glaubwürdig sind: [[von, bis], …] in Sekunden.
  // Zusätzlich zu hrMask fällt auf, wenn der Puls stärker schwankt, als die Leistung erklärt.
  M.hrAuto = function (hr, w, ref) {
    ref = Object.assign({}, M.REF, ref);
    const n = hr.length,
      S = 10,
      N = Math.ceil(n / S),
      base = M.hrMask(hr, w, ref),
      b = new Float64Array(N).fill(NaN),
      e = new Float64Array(N);
    let m = w ? ref.hr + ((w[0] || 0) - ref.w) * ref.k : 0; // erwarteter Puls: träge Antwort auf die Leistung
    for (let i = 0; i < N; i++) {
      let s = 0,
        c = 0,
        p = 0,
        k = 0;
      for (let j = i * S; j < Math.min(n, (i + 1) * S); j++) {
        if (hr[j] > 30) {
          s += hr[j];
          c++;
        }
        if (w) {
          p += w[j];
          k++;
        }
      }
      if (c >= S / 2) b[i] = s / c;
      if (w) {
        m += (ref.hr + (p / k - ref.w) * ref.k - m) * (1 - Math.exp(-S / 45));
        e[i] = m;
      }
    }
    const W = 12,
      val = new Float64Array(N),
      avg = (x, y) => {
        let s = 0,
          k = 0;
        for (let q = x; q <= y; q++)
          if (b[q] === b[q]) {
            s += b[q];
            k++;
          }
        return k ? s / k : NaN;
      };
    for (let i = 0; i < N; i++) {
      // Auf und Ab in 2 Minuten, abzüglich Trend und Leistungswechsel
      const x = Math.max(0, i - W / 2),
        z = Math.min(N - 1, i + W / 2);
      let tv = 0,
        te = 0,
        c = 0;
      for (let q = x; q < z; q++) {
        if (b[q] === b[q] && b[q + 1] === b[q + 1]) {
          tv += Math.abs(b[q + 1] - b[q]);
          c++;
        }
        te += Math.abs(e[q + 1] - e[q]);
      }
      if (c < W * 0.6) continue;
      const net = Math.abs(avg(Math.max(0, z - 2), z) - avg(x, Math.min(N - 1, x + 2))) || 0;
      val[i] = (tv * W) / c - Math.max(net, te * 0.8);
    }
    const bad = new Uint8Array(N);
    for (let i = 0; i < N;) {
      if (!(val[i] > 42)) {
        i++;
        continue;
      }
      let j = i,
        mx = 0;
      while (j < N && val[j] > 42) mx = Math.max(mx, val[j++]);
      if (j - i >= 6 || mx > 60) bad.fill(1, i, j);
      i = j;
    }
    const ok = new Uint8Array(n);
    for (let i = 0; i < n; i++) ok[i] = base[i] && !bad[Math.floor(i / S)] ? 1 : 0;
    return M.ranges(ok, 20, 150);
  };
  // 0/1-Reihe in Abschnitte: kurze Lücken schließen, kurze Reste weglassen, auf 5 s runden
  M.ranges = function (ok, gap = 0, min = 0) {
    const r = [];
    let s = -1;
    for (let i = 0; i <= ok.length; i++) {
      if (i < ok.length && ok[i]) {
        if (s < 0) s = i;
      } else if (s >= 0) {
        if (r.length && s - r[r.length - 1][1] <= gap) r[r.length - 1][1] = i;
        else r.push([s, i]);
        s = -1;
      }
    }
    return M.norm(
      r.filter(x => x[1] - x[0] >= min),
      ok.length
    );
  };
  // Abschnitte ordnen, zusammenfassen und begrenzen
  M.norm = function (r, end) {
    const o = [];
    for (const [a, b] of (r || [])
      .map(x => [
        Math.max(0, Math.round(x[0] / 5) * 5),
        Math.min(end, Math.round(x[1] / 5) * 5 >= end - 5 ? end : Math.round(x[1] / 5) * 5)
      ])
      .filter(x => x[1] > x[0])
      .sort((x, y) => x[0] - y[0])) {
      const l = o[o.length - 1];
      if (l && a <= l[1]) l[1] = Math.max(l[1], b);
      else o.push([a, b]);
    }
    return o;
  };
  // Einen Abschnitt als gültig (on) oder ungültig eintragen
  M.mark = (r, a, b, on, end) =>
    M.norm(
      on
        ? (r || []).concat([[a, b]])
        : (r || []).flatMap(([x, y]) =>
            b <= x || a >= y
              ? [[x, y]]
              : [
                  [x, Math.min(y, a)],
                  [Math.max(x, b), y]
                ].filter(z => z[1] > z[0])
          ),
      end
    );

  /* Pulswerte nur aus gültigen Abschnitten. Rechnet auf dem gespeicherten Verlauf (trace.h: Rohpuls alle 5 s),
   damit eine Markierung ohne neuen Import wirkt. */
  M.HD = 5;
  // Verlauf im Raster des Pulses: h Rohpuls, ok gültige Stellen, dazu Leistung, Kadenz und Tempo (null, wenn nicht gemessen)
  M.spur = function (tr, ranges, ref) {
    const h = tr && tr.h,
      S = M.HD;
    if (!h || !h.length) return null;
    const n = h.length,
      ok = new Uint8Array(n),
      reihe = a => (a ? h.map((_, i) => a[Math.min(a.length - 1, Math.floor(((i + 0.5) * S) / tr.dt))] || 0) : null);
    for (const [a, b] of ranges || [])
      for (let i = Math.round(a / S); i < Math.min(n, Math.ceil(b / S)); i++) if (h[i] >= 45 && h[i] <= ref.max + 8) ok[i] = 1;
    return { n, h, ok, w: reihe(tr.w), cad: reihe(tr.cad), v: reihe(tr.v) };
  };
  M.hrStats = function (tr, ranges, o) {
    const S = M.HD,
      ref = Object.assign({}, M.REF, o.ref || {}),
      sp = M.spur(tr, ranges, ref);
    if (!sp) return null;
    const { n, h, ok, w, cad } = sp;
    const r = {};
    let v = 0,
      s = 0,
      m = 0;
    for (let i = 0; i < n; i++)
      if (ok[i]) {
        v++;
        s += h[i];
        if (h[i] > m) m = h[i];
      }
    r.hrq = Math.round((v / n) * 100);
    if (v >= 12) {
      r.hr = Math.round(s / v);
      r.hrMax = m;
    }
    const mw = (a, b, share) => {
      let q = 0,
        k = 0;
      for (let i = a; i < b; i++)
        if (ok[i]) {
          q += h[i];
          k++;
        }
      return k >= Math.max(3, share * (b - a)) ? q / k : null;
    };
    if (o.iv && o.iv.length)
      r.iv = o.iv.map(x => {
        const y = x.slice();
        y[3] = round(mw(Math.round((x[0] + Math.min(60, x[1] >> 2)) / S), Math.round((x[0] + x[1]) / S), 0.5));
        return y;
      });
    if (w && o.ftp) {
      const p30 = M.roll(w, 30 / S);
      const d = M.decouple(w, h, ok, p30, o.ftp, S);
      if (d) {
        r.dec = d.dec;
        r.decMin = d.min;
      }
      const st = M.steady(w, h, ok, cad, o.ftp, S);
      if (st.length) r.st = st;
      // Puls bei 150 W: gleichmäßige Stücke, die in Minute 10 bis 30 beginnen, auf 150 W umgerechnet
      const e = st.filter(x => x[0] <= 30 && x[1] >= 120 && x[1] <= 180);
      if (e.length > 1) r.hr150 = +(e.reduce((q, x) => q + x[2] - (x[1] - 150) * ref.k, 0) / e.length).toFixed(1);
    }
    // Zeit über 90 % des Maximalpulses und Anteil gültiger Pulsdaten in den Belastungsblöcken
    const t90 = 0.9 * ref.max;
    let a90 = 0;
    for (let i = 0; i < n; i++) if (ok[i] && h[i] >= t90) a90 += S;
    if (v) r.h90 = a90;
    if (o.iv && o.iv.length) {
      let all = 0,
        g = 0;
      for (const x of o.iv)
        for (let i = Math.round(x[0] / S); i < Math.min(n, Math.round((x[0] + x[1]) / S)); i++) {
          all++;
          if (ok[i]) g++;
        }
      if (all) r.ivq = Math.round((g / all) * 100);
    }
    return r;
  };
  // Entkopplung: Watt je Schlag, erste gegen zweite Hälfte des gleichmäßigen Grundlagenteils
  M.decouple = function (w, h, ok, p, ftp, S) {
    const r = M.entkopplung(w, h, ok, p, { lo: 0.5 * ftp, hi: 0.8 * ftp, hart: 0.84 * ftp }, S);
    return r.dec != null && !r.grob ? { dec: r.dec, min: r.min } : null;
  };
  // Dasselbe mit Zwischenwerten und Begründung. w: Leistung oder Tempo, g: lo und hi Grenzen für gleichmäßig, hart: ab hier endet der
  // Grundlagenteil. grob: zu kurz oder zu wenig Puls für die Statistik, als Anhaltspunkt aber brauchbar. grund: warum es nicht geht
  M.entkopplung = function (w, h, ok, p, g, S) {
    let end = w.length - 300 / S;
    for (let i = 900 / S, k = 0; g.hart && i < end; i++) {
      k = p[i] > g.hart ? k + 1 : 0;
      if (k > 90 / S) {
        end = i - Math.round(150 / S);
        break;
      }
    }
    const st = 600 / S;
    if ((end - st) * S < 1800) return { grund: 'kurz' };
    const idx = [];
    for (let i = st; i < end; i++) if (p[i] > g.lo && p[i] < g.hi) idx.push(i);
    if (idx.length < 0.8 * (end - st)) return { grund: 'ungleich' };
    const half = idx.length >> 1,
      teil = (a, b) => {
        let x = 0,
          y = 0,
          k = 0;
        for (let q = a; q < b; q++) {
          const i = idx[q];
          if (ok[i]) {
            x += w[i];
            y += h[i];
            k++;
          }
        }
        return { ef: x / y, w: x / k, hr: y / k, q: k / (b - a) };
      },
      a = teil(0, half),
      b = teil(half, idx.length),
      q = Math.min(a.q, b.q);
    if (q < 0.5) return { grund: 'puls' };
    return {
      dec: +(((a.ef - b.ef) / a.ef) * 100).toFixed(1),
      min: Math.round(((end - st) * S) / 60),
      grob: q < 0.8 ? 'puls' : (end - st) * S < 3300 ? 'kurz' : '',
      a,
      b,
      idx,
      half
    };
  };
  // Gleichmäßige 5-Minuten-Stücke mit gültigem Puls: [Minute, W, Puls, Kadenz]. Grundlage für „Puls zu Leistung“.
  // Lockere Stücke in den 10 Minuten nach harten Teilen fehlen, weil der Puls dort noch oben ist.
  M.steady = function (w, h, ok, cad, ftp, S) {
    const L = 300 / S,
      V = 120 / S,
      p = M.roll(w, 30 / S),
      hard = [];
    let last = -1e9;
    for (let i = 0; i < w.length; i++) {
      if (p[i] >= 0.84 * ftp) last = i;
      hard.push(last);
    } // letzte harte Stelle vor i
    const out = [];
    for (let i = 600 / S; i + L <= w.length;) {
      const m = mean(w, i, i + L),
        lead = mean(w, i - V, i);
      let lo = 1e9,
        hi = 0,
        k = 0,
        s = 0,
        c = 0,
        cn = 0;
      for (let j = i; j < i + L; j++) {
        if (j >= i + 30 / S) {
          if (p[j] < lo) lo = p[j];
          if (p[j] > hi) hi = p[j];
        }
        if (ok[j]) {
          k++;
          s += h[j];
        }
        if (cad && cad[j] > 25) {
          c += cad[j];
          cn++;
        }
      }
      if (
        m > 0.4 * ftp &&
        m < 1.1 * ftp &&
        hi - lo < 0.12 * m &&
        Math.abs(lead - m) < 0.1 * m &&
        k >= 0.9 * L &&
        (m >= 0.84 * ftp || i - hard[i] > 600 / S)
      ) {
        out.push([Math.round((i * S) / 60), Math.round(m), Math.round(s / k), cn ? Math.round(c / cn) : null]);
        i += L;
      } else i += 60 / S;
    }
    return out;
  };

  /* ---------- Bestwerte ---------- */
  M.BD = [5, 15, 30, 60, 120, 300, 480, 600, 1200, 1800, 3600];
  M.best = function (w) {
    const p = prefix(w),
      o = {};
    for (const d of M.BD) {
      if (w.length < d) break;
      let m = 0;
      for (let i = d; i <= w.length; i++) {
        const x = p[i] - p[i - d];
        if (x > m) m = x;
      }
      o[d] = Math.round(m / d);
    }
    return o;
  };

  /* ---------- Intervalle ---------- */
  // Findet Belastungsblöcke ab 2:30 min über ~84 % FTP; 30/15-Sätze werden als ein Block erkannt.
  M.blocks = function (w, ftp, opt = {}) {
    const sm = opt.smooth || 50,
      thr = (opt.thr || 0.84) * ftp,
      minD = opt.min || 150,
      a = M.roll(w, sm),
      n = w.length,
      out = [];
    let s = -1,
      low = 0;
    const push = (i, j) => {
      // Kanten am Rohsignal nachziehen
      let b = Math.max(0, i - sm),
        e = Math.min(n - 1, j);
      const raw = M.roll(w, 5);
      while (b < e && raw[b] < thr * 0.97) b++;
      while (e > b && raw[e] < thr * 0.97) e--;
      b = Math.max(0, b - 3);
      if (e - b >= minD) out.push([b, e - b]);
    };
    for (let i = 0; i < n; i++) {
      if (a[i] >= thr) {
        if (s < 0) s = i;
        low = 0;
      } else if (s >= 0 && ++low > 12) {
        push(s, i - low);
        s = -1;
        low = 0;
      }
    }
    if (s >= 0) push(s, n - 1);
    return out;
  };

  /* ---------- Auswertung einer Aktivität ---------- */
  // o: {ftp, indoor, ref, hrOk: von Hand geprüfte Abschnitte, pts, trace}
  M.analyse = function (stream, o) {
    const c = M.clean(stream),
      r = { sec: c.n },
      ftp = o.ftp,
      tr = M.trace(c, o.pts || 1200);
    if (c.cad) {
      let s = 0,
        k = 0;
      for (const x of c.cad)
        if (x > 25) {
          s += x;
          k++;
        }
      if (k) r.cad = Math.round(s / k);
    }
    if (c.w) {
      const w = c.w;
      r.w = Math.round(mean(w));
      r.np = Math.round(M.np(w));
      r.if = +(r.np / ftp).toFixed(2);
      r.tss = Math.round(M.tss(c.n, M.np(w), ftp));
      const kj = prefix(w);
      r.kj = Math.round(kj[w.length] / 1000);
      r.ftp = ftp;
      const z = M.zones(w, ftp, o.indoor ? 0 : 10);
      r.z = z.z;
      r.lmh = z.lmh;
      r.best = M.best(w);
      r.iv = M.blocks(w, ftp).map(([b, d]) => {
        // [Start s, Dauer s, W, Puls, Kadenz, Kadenz Anfang, Kadenz Ende, kJ davor]
        const q = Math.max(30, d >> 2);
        return [
          b,
          d,
          Math.round(mean(w, b, b + d)),
          null,
          c.cad ? cadm(c.cad, b, b + d) : null,
          c.cad ? cadm(c.cad, b, b + q) : null,
          c.cad ? cadm(c.cad, b + d - q, b + d) : null,
          Math.round(kj[b] / 1000)
        ];
      });
    }
    if (tr.h) {
      r.hrOk = o.hrOk ? M.norm(o.hrOk, c.n) : M.hrAuto(c.hr, c.w, o.ref);
      Object.assign(r, M.hrStats(tr, r.hrOk, { ftp, iv: r.iv, ref: o.ref }));
    }
    if (o.trace !== false) r.trace = tr;
    return r;
  };
  const round = x => (x == null ? null : Math.round(x));
  function cadm(a, i, j) {
    let s = 0,
      k = 0;
    for (let x = i; x < j; x++)
      if (a[x] > 25) {
        s += a[x];
        k++;
      }
    return k ? Math.round(s / k) : null;
  }
  // Verlauf fürs Diagramm: Leistung, Kadenz, Tempo in Schritten von dt Sekunden, Rohpuls (h) immer alle 5 s
  M.trace = function (c, pts) {
    const k = Math.max(5, Math.ceil(c.n / pts)),
      o = { dt: k };
    const f = (a, st, lo) => {
      const r = [];
      for (let i = 0; i < c.n; i += st) {
        let s = 0,
          m = 0,
          e = Math.min(c.n, i + st);
        for (let j = i; j < e; j++)
          if (lo == null || a[j] > lo) {
            s += a[j];
            m++;
          }
        r.push(m >= (e - i) / 2 ? Math.round(s / m) : null);
      }
      return r;
    };
    if (c.w) o.w = f(c.w, k);
    if (c.cad) o.cad = f(c.cad, k);
    if (c.v)
      o.v = f(
        c.v.map(x => x * 100),
        k
      );
    if (c.alt) o.alt = f(c.alt, k);
    if (c.hr && c.hr.some(x => x > 30)) o.h = f(c.hr, M.HD, 30);
    return o;
  };

  /* ---------- Workout-Text (Intervals.icu) ---------- */
  const DUR = /^(?:(\d+)h)?(?:(\d+)m(?:in)?)?(?:(\d+)s)?$/i;
  M.parse = function (code) {
    const steps = [];
    let rep = 1,
      buf = [],
      sec = '',
      secs = [];
    const flush = () => {
      if (buf.length) {
        secs.push({ name: sec, rep, steps: buf });
        for (let r = 0; r < rep; r++) for (const s of buf) steps.push(Object.assign({ r, sec }, s));
      }
      buf = [];
    };
    for (const raw of String(code || '').split(/\r?\n/)) {
      const l = raw.trim();
      if (!l) {
        flush();
        rep = 1;
        sec = '';
        continue;
      }
      if (l[0] !== '-') {
        flush();
        const m = l.match(/(?:^|\s)(\d+)x\s*$/i);
        rep = m ? +m[1] : 1;
        sec = l.replace(/\s*\d+x\s*$/i, '');
        continue;
      }
      const tk = l.slice(1).trim().split(/\s+/),
        s = { dur: 0, label: '' },
        lab = [];
      let got = false;
      for (const x of tk) {
        let m;
        if (!got && x && (m = x.match(DUR)) && (m[1] || m[2] || m[3])) {
          s.dur = (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
          got = true;
        } else if (!got && (m = x.match(/^(\d+(?:[.,]\d+)?)(km|mtr)$/i))) {
          s.dist = parseFloat(m[1].replace(',', '.')) * (m[2].toLowerCase() === 'km' ? 1000 : 1);
          got = true;
        } else if (got && /^ramp$/i.test(x)) s.ramp = true;
        else if (got && (m = x.match(/^(\d+)(?:-(\d+))?%$/))) {
          s.lo = +m[1] / 100;
          s.hi = (m[2] ? +m[2] : +m[1]) / 100;
        } else if (got && (m = x.match(/^(\d+)(?:-(\d+))?w$/i))) {
          s.lw = +m[1];
          s.hw = m[2] ? +m[2] : +m[1];
        } else if (got && (m = x.match(/^(\d+)(?:-(\d+))?rpm$/i))) s.rpm = m[2] ? m[1] + '–' + m[2] : m[1];
        else if (got && (m = x.match(/^Z(\d)$/i))) s.zone = +m[1];
        else if (got && /^(pace|hr|lthr|maxhr)$/i.test(x)) s.kind = x.toLowerCase();
        else if (!got) lab.push(x);
      }
      s.label = lab.join(' ');
      if (got) buf.push(s);
    }
    flush();
    return { steps, sections: secs };
  };
  const ZMID = [0, 0.5, 0.66, 0.82, 1, 1.13, 1.35, 1.6];
  M.frac = (s, ftp) => {
    // [Start, Ende] als Anteil der FTP
    if (s.lw != null) return s.ramp ? [s.lw / ftp, s.hw / ftp] : [(s.lw + s.hw) / 2 / ftp, (s.lw + s.hw) / 2 / ftp];
    if (s.lo != null) return s.ramp ? [s.lo, s.hi] : [(s.lo + s.hi) / 2, (s.lo + s.hi) / 2];
    const z = ZMID[s.zone || 2] || 0.66;
    return [z, z];
  };
  M.stepDur = (s, sport) => s.dur || (s.dist ? s.dist * (sport === 'swim' ? 1.3 : sport === 'run' ? 0.36 : 0.13) : 0);
  M.plan = function (code, ftp, sport) {
    const p = M.parse(code);
    if (!p.steps.length) return null;
    const w = [];
    for (const s of p.steps) {
      const [a, b] = M.frac(s, ftp),
        d = Math.round(M.stepDur(s, sport));
      for (let i = 0; i < d; i++) w.push((a + (b - a) * (d > 1 ? i / (d - 1) : 0)) * ftp);
    }
    const np = M.np(w);
    return {
      sec: w.length,
      np: Math.round(np),
      if: +(np / ftp).toFixed(2),
      tss: Math.round(M.tss(w.length, np, ftp)),
      kj: Math.round(prefix(w)[w.length] / 1000),
      lmh: M.zones(w, ftp).lmh,
      w,
      steps: p.steps,
      sections: p.sections,
      iv: M.blocks(w, ftp).map(([b, d]) => [b, d, Math.round(mean(w, b, b + d))])
    };
  };

  /* ---------- Kraft ---------- */
  const num = x => parseFloat(String(x && x.value != null ? x.value : x || 0).replace(',', '.')) || 0;
  M.gym = function (sets) {
    const by = {},
      mus = {};
    let vol = 0,
      cnt = 0;
    for (const s of sets || []) {
      const n = s.exercise_name || 'Übung',
        kg = num(s.weight),
        rp = num(s.reps);
      cnt++;
      const v = Math.max(0, kg) * rp;
      vol += v;
      const e = by[n] || (by[n] = { n, k: [], m: s.muscle_groups || [] });
      e.k.push([kg, rp]);
      for (const q of e.m.slice(0, 1)) mus[q] = (mus[q] || 0) + 1;
    }
    const ex = Object.values(by).map(e => {
      let b = e.k[0];
      const rm = x => x[0] * (1 + x[1] / 30);
      for (const x of e.k) if (rm(x) > rm(b)) b = x;
      return { n: e.n, sets: e.k.length, kg: b[0], reps: b[1], rm: Math.round(rm(b)), k: e.k };
    });
    return { sets: cnt, vol: Math.round(vol), ex, mus };
  };

  g.TM = M;
  if (typeof module !== 'undefined') module.exports = M;
})(typeof globalThis !== 'undefined' ? globalThis : this);
