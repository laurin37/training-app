/* Saison auf der Übersicht: Rad-Fitness mit Prognose, Rennen als Fahnen, wahlweise die FTP. Das FTP-Bild zeigt auch „Fortschritt“ */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    esc = T.esc;
  // Einzeilige Beschriftungen so setzen, dass sich weder Texte noch Masten noch Kurve berühren
  function place(F, w, top) {
    const N = F.length,
      out = [],
      box = [],
      hit = (a, b, p) => a[0] < b[1] + p && a[1] > b[0] - p && a[2] < b[3] + 2 && a[3] > b[2] - 2;
    let n = 0;
    const C = F.map(f =>
      (f.px + f.tw + 18 < w ? [1, -1] : [-1])
        .map(r => {
          const x0 = r > 0 ? f.px + 14 : f.px - 14 - f.tw;
          return { r, x0, m: top(x0 - 6, x0 + f.tw + 6) };
        })
        .filter(c => c.x0 >= 4)
    );
    const dfs = i => {
      if (i === N) return true;
      const f = F[i];
      for (let off = 24; f.py - off > 14; off += 4)
        for (const c of C[i]) {
          if (++n > 40000) return false;
          const y = f.py - off,
            b = [c.x0, c.x0 + f.tw, y - 13, y + 5],
            p = [f.px - 1, f.px + 1, y - 13, f.py];
          if (b[3] > c.m - 6 || box.some(q => hit(b, q, 7) || hit(p, q, 3))) continue;
          box.push(b, p);
          out[i] = [y, c.r];
          if (dfs(i + 1)) return true;
          box.length -= 2;
          out.length = i;
        }
      return false;
    };
    return dfs(0) ? out : F.map(() => null);
  }
  T.season = function (el) {
    T.draw(el, w => {
      const nur = T.an('ride') && T.loadAll('ride').length ? 'ride' : '', // Rennen und Blockziele gelten dem Rad, also auch das Profil
        L = T.loadAll(nur),
        t = D.today(),
        small = w < 700;
      if (!L.length) {
        el.innerHTML = '';
        return;
      }
      const ev = T.events().filter(e => !e.kind),
        end = D.add(L[L.length - 1].d, small ? 4 : 10),
        i0 = L.findIndex(p => p.c > 3),
        x0 = small ? (T.blocks()[0] ? T.blocks()[0].from : L[0].d) : L[Math.max(0, i0 - 12)].d,
        span = D.diff(x0, end);
      const h = Math.round(Math.max(250, Math.min(380, w * 0.3))),
        bot = 28,
        top = Math.max(50, Math.min(small ? 84 : 118, 28 + 18 * ev.filter(e => e.date >= x0 && (!small || e.prio === 'A')).length)), // Platz für die Namen der Rennen
        V = L.filter(p => p.d >= x0),
        mx = Math.max(60, ...V.map(p => p.c)) * 1.02;
      const X = d => (D.diff(x0, d) / span) * w,
        Y = c => h - bot - (c / mx) * (h - bot - top),
        st = Math.max(1, Math.floor(V.length / (w / 2.5)));
      // Bis heute jeder Tag, die Prognose nur einmal je Woche: Das Auf und Ab einzelner Tage kennt sie nicht
      const past = V.filter((p, i) => p.d <= t && ((V.length - 1 - i) % st === 0 || p.d === t)),
        fut = V.filter((p, i) => p.d >= t && (D.diff(t, p.d) % 7 === 0 || i === V.length - 1)),
        P = past.concat(fut),
        base = h - bot;
      const line = a => T.pathOf(a.map(p => [X(p.d), Y(p.c)])),
        area = a => (a.length > 1 ? `${line(a)}L${X(a[a.length - 1].d).toFixed(1)} ${base}L${X(a[0].d).toFixed(1)} ${base}Z` : '');
      let s = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${nur ? 'Rad-Fitness' : 'Fitness'} seit ${esc(D.mid(x0))} und Prognose bis ${esc(D.mid(end))}">`;
      s += `<defs><linearGradient id="s-grad" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--paper)" stop-opacity=".95"/><stop offset="1" stop-color="var(--paper)" stop-opacity=".35"/></linearGradient></defs>`;
      const yt = T.nice(0, mx, 3).filter(v => v > 0);
      for (const v of yt) s += `<path d="M0 ${Y(v)}H${w}" class="sgrid"/>`;
      s += `<path d="${area(past)}" fill="url(#s-grad)"/><path d="${area(fut)}" fill="url(#s-grad)" opacity=".5"/>`;
      s += `<path d="${line(fut)}" class="route plan"/><path d="${line(past)}" class="route"/><path d="M0 ${base}H${w}" class="sbase"/>`;
      for (const v of yt) s += `<text x="${small ? 6 : 10}" y="${Y(v) - 5}" class="sax">${T.nf(v)}</text>`;
      // Monate, jeder an seinem Ersten
      const mb = (30.4 / span) * w,
        jeder = Math.max(1, Math.ceil(32 / mb));
      for (let m = D.first(x0), i = 0; m <= end; m = D.addM(m, 1), i++) {
        const x = X(m);
        if (m < x0 || i % jeder || x + 28 > w) continue;
        s += `<path d="M${x} ${base}v6" class="sbase"/><text x="${x + 4}" y="${base + 18}" class="sax">${D.MO[+m.slice(5, 7) - 1]}</text>`;
      }
      const B = T.blocks();
      // Rennen als Fahnen
      const nmOf = e => (small ? (e.kurz || e.name).replace(/ 20\d\d$/, '') : e.name),
        F = ev
          .filter(e => e.date >= x0)
          .map(e => {
            const nm = nmOf(e),
              l = T.loadAt(e.date, nur),
              dt = `${e.tent ? 'vsl. ' : ''}${D.short(e.date)}`;
            return { e, nm, dt, px: X(e.date), py: Y(l ? l.c : 0), tw: nm.length * 7.9 + dt.length * 7 + 6, A: e.prio === 'A' || e.done };
          });
      const big = small ? F.filter(f => f.e.prio === 'A') : F,
        pos = place(big, w, (a, b) => {
          let m = base;
          for (const p of P) {
            const q = X(p.d);
            if (q >= a && q <= b) m = Math.min(m, Y(p.c));
          }
          return m;
        });
      F.forEach(f => {
        const i = big.indexOf(f),
          q = i >= 0 ? pos[i] : null;
        if (!q) {
          const b = f.px > w - 12 ? -9 : 9; // am rechten Rand weht die Fahne nach links
          s += `<path d="M${f.px} ${f.py}V${f.py - 18}" class="pole"/><path d="M${f.px} ${f.py - 18}l${b} 4 ${-b} 4z" class="pen${f.A ? ' a' : ''}"/>`;
          return;
        }
        const [y, r] = q,
          tx = f.px + 14 * r,
          an = r > 0 ? 'start' : 'end';
        s += `<path d="M${f.px} ${f.py}V${y - 12}" class="pole"/><path d="M${f.px} ${y - 12}l${11 * r} 4.5 ${-11 * r} 4.5z" class="pen${f.A ? ' a' : ''}"/><text x="${tx}" y="${y - 2}" text-anchor="${an}" class="fl">${esc(f.nm)} <tspan class="fd">${esc(f.dt)}</tspan></text>`;
      });
      const now = T.loadAt(t, nur),
        nx = X(t),
        ny = Y(now.c);
      s += `<path d="M${nx} ${ny}V${base}" class="nowl"/><circle cx="${nx}" cy="${ny}" r="7" class="nowd"/><text x="${nx + 7}" y="${base - 9}" class="nowt">Heute</text>`;
      s += `<line class="cross" x1="0" x2="0" y1="20" y2="${base}" visibility="hidden"/><rect class="hit" x="0" y="0" width="${w}" height="${h}" fill="transparent"/></svg>`;
      el.innerHTML = s;
      const cr = T.$('.cross', el),
        hit = T.$('.hit', el);
      hit.onpointermove = e => {
        const r = el.getBoundingClientRect(),
          i = Math.round(((e.clientX - r.left) / w) * span),
          p = V[Math.max(0, Math.min(V.length - 1, i))];
        if (!p) return;
        cr.setAttribute('x1', X(p.d));
        cr.setAttribute('x2', X(p.d));
        cr.setAttribute('visibility', 'visible');
        const q = T.weekOf(B, p.d),
          x = ev.find(e => e.date <= p.d && (e.to || e.date) >= p.d);
        T.tip(e.clientX, r.top + 60, D.day(p.d) + p.d.slice(0, 4), [
          ['var(--ride)', T.nf(p.c), (nur ? 'Rad-Fitness' : 'Fitness') + (p.fut ? ' (Prognose)' : '')],
          ['', T.nf(p.f), 'Ermüdung'],
          ['', T.formZahl(p), 'Form'],
          ...(q ? [['', q.b.name, q.w ? q.w.t : '']] : []),
          ...(x ? [['', x.name, x.goal || x.res || '']] : [])
        ]);
      };
      hit.onpointerleave = () => {
        cr.setAttribute('visibility', 'hidden');
        T.untip();
      };
      hit.onclick = e => {
        const r = el.getBoundingClientRect(),
          d = D.add(x0, Math.round(((e.clientX - r.left) / w) * span));
        T.openWeek(d);
      };
    });
  };

  /* ---------- FTP: Tests, Kurve dazwischen, Prognose mit Spannweite ---------- */
  const w0 = v => T.nf(v) + ' W',
    spanne = r => `${T.nf(r.lo)} bis ${w0(r.hi)}`;
  // Worauf es ankommt: das nächste große Rennen, sonst das Ende der Prognose
  const ziel = m => {
    const l = T.events().filter(e => !e.done && !e.kind && e.date > m.heute && e.date <= m.bis);
    return l.find(e => e.prio === 'A') || l[0] || { date: m.bis };
  };
  // Überschrift und eine Zeile zum Bild, dazu Tag und Spanne für den Kopf der Übersicht
  T.ftpText = m => {
    const e = ziel(m),
      r = m.at(e.date),
      n = m.tests.length;
    return {
      ziel: e.date,
      spanne: spanne(r),
      titel: `FTP indoor ${e.bis ? `bis ${e.bis}` : `am ${D.mid(e.date)}`}: etwa ${spanne(r)}`,
      kurz: `Geschätzt aus ${n} ${n === 1 ? 'Test' : 'Tests'} und deinem Radtraining. Heute etwa ${w0(m.at(m.heute).w)}, eingestellt sind ${w0(T.ftpAt(T.S.cfg, m.heute, true))}, outdoor ${w0(T.ftpAt(T.S.cfg, m.heute, false))}`
    };
  };
  T.ftpLegende = m =>
    T.legend([
      ['var(--ride)', 'Test', 'p'],
      ...(m && m.fahrten.length ? [['var(--ink2)', 'starke Fahrt', 'p']] : []),
      ...(m
        ? [
            ['var(--ride)', 'geschätzt', 'l'],
            ['var(--ink)', 'Prognose', 'd'],
            ['color-mix(in srgb,var(--ride) 22%,transparent)', 'in 8 von 10 Fällen']
          ]
        : [])
    ]);
  T.ftpBild = (el, h) => {
    const m = T.ftpModell(),
      mess = m ? m.tests : T.F.messungen(T.tests(), T.S.cfg);
    if (!mess.length) return;
    const t = D.today(),
      extra = m ? mess.concat(m.fahrten).map(x => x.d) : [],
      // Bis heute alle drei Tage, danach einmal je Woche, dazu jeder Tag mit einer Messung
      tage = [];
    if (m) for (let d = m.von; d < m.bis; d = D.add(d, d < t ? 3 : 7)) tage.push(d);
    const reihe = [...new Set(tage.concat(extra, m ? [t, ziel(m).date, m.bis] : []))].sort(),
      punkt = d => {
        const r = m.at(d);
        return [d, r.w, spanne(r), r];
      },
      P = m ? reihe.map(punkt) : [],
      past = P.filter(p => p[0] <= t),
      fut = P.filter(p => p[0] >= t),
      ohne = l => l.map(p => p.slice(0, 3));
    T.timeChart(el, {
      ...{ h, left: 54, fmt: w0, today: t },
      x0: mess[0].d,
      x1: m ? m.bis : t,
      label: 'FTP indoor: Tests, Verlauf und Prognose',
      bands: m ? [{ c: 'var(--ride)', lo: P.map(p => [p[0], p[3].lo]), hi: P.map(p => [p[0], p[3].hi]) }] : [],
      series: [
        ...(m
          ? [
              { n: 'geschätzt', c: 'var(--ride)', pts: ohne(past) },
              {
                n: 'Prognose',
                c: 'var(--ink)',
                pts: ohne(fut.length > 1 ? fut : []),
                dash: 1,
                lab: [fut.findIndex(p => p[0] === ziel(m).date), fut.length - 1]
              }
            ]
          : []),
        {
          ...{ n: 'gemessen', c: 'var(--ride)', dots: 1, r: 5.5, line: false },
          pts: mess.map(x => [x.d, x.w, { cp: 'CP-Test', ramp: 'Ramp', unsicher: 'kein voller Test' }[x.art]]),
          lab: [mess.length - 1]
        },
        ...(m && m.fahrten.length
          ? [{ n: 'mindestens', c: 'var(--ink2)', dots: 1, r: 4, line: false, pts: m.fahrten.map(x => [x.d, x.w, 'starke Fahrt']) }]
          : [])
      ]
    });
  };
})();
