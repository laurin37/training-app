/* Fortschritt über die Zeit, je Sportart */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    S = T.S,
    esc = T.esc,
    ic = T.ic,
    nf = T.nf,
    hm = T.hm,
    hh = T.hh;
  const med = a => {
    if (!a.length) return null;
    const s = a.slice().sort((x, y) => x - y),
      m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  const sign = (x, d = 0) => (x > 0 ? '+' : x < 0 ? '−' : '±') + nf(Math.abs(x), d);
  const R = { '12w': ['12 Wochen', 84], '6m': ['6 Monate', 183], all: ['Alles', 0] };
  const col = s => `var(--${s})`;
  let jobs = []; // Diagramme, die nach dem Einsetzen gezeichnet werden
  const fig = (id, title, sub, body, wide) =>
    `<figure class="fig${wide ? ' wide' : ''}"><h3>${esc(title)}</h3><p class="muted sm">${esc(sub)}</p>${body.legend || ''}<div class="plot" id="${id}"></div>${body.after || ''}</figure>`;
  const none = t => `<p class="muted" style="padding:18px 0">${esc(t)}</p>`;

  /* Linien über Dauer-Kategorien (Leistungskurve) */
  T.catChart = function (el, o) {
    T.draw(el, w => {
      const h = o.h || 240,
        L = 44,
        Rr = 12,
        TT = 16,
        B = 26,
        n = o.cats.length,
        X = i => L + 16 + (i / Math.max(1, n - 1)) * (w - L - Rr - 32),
        all = o.series.flatMap(s => s.v).filter(v => v != null),
        hi = o.lin ? Math.max(...all, o.zero ? 1 : -1e9) * 1.12 : Math.max(...all) * 1.05,
        lo = o.lin ? Math.min(...all, o.zero ? 0 : 1e9) - (o.zero ? 0.4 : 0) : Math.min(...all) * 0.9,
        f = o.lin ? v => v : v => Math.log(v),
        un = ' ' + (o.unit || 'W'),
        Y = v => TT + ((f(hi) - f(v)) / (f(hi) - f(lo))) * (h - TT - B);
      let s = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(o.label || '')}">`;
      for (const v of o.lin ? T.nice(lo, hi, 4) : [150, 200, 250, 300, 400, 500, 700, 1000])
        if (v > lo && v < hi)
          s += `<line class="grid" x1="${L}" x2="${w - Rr}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${nf(v)}</text>`;
      (w < 520 ? o.axs || o.cats : o.ax || o.cats).forEach((c, i) => {
        if (c) s += `<text class="ax" x="${X(i)}" y="${h - 8}" text-anchor="middle">${esc(c)}</text>`;
      });
      for (const q of o.series) {
        const P = q.v.map((v, i) => [X(i), v == null ? null : Y(v)]);
        s += `<path d="${T.pathOf(P)}" fill="none" stroke="${q.c}" stroke-width="${q.b || 2}" stroke-linejoin="round"${q.dash ? ' stroke-dasharray="5 5"' : ''}/>`;
        if (!q.dash)
          P.forEach(p => {
            if (p[1] != null) s += `<circle class="ring" cx="${p[0]}" cy="${p[1]}" r="4" fill="${q.c}"/>`;
          });
      }
      el.innerHTML =
        s +
        `<line class="cross" x1="0" x2="0" y1="${TT}" y2="${h - B}" visibility="hidden"/><rect class="hit" x="${L}" y="0" width="${w - L}" height="${h}" fill="transparent"/></svg>`;
      const cr = T.$('.cross', el),
        hit = T.$('.hit', el);
      hit.onpointermove = e => {
        const r = el.getBoundingClientRect(),
          px = e.clientX - r.left;
        let b = 0;
        for (let i = 0; i < n; i++) if (Math.abs(X(i) - px) < Math.abs(X(b) - px)) b = i;
        cr.setAttribute('x1', X(b));
        cr.setAttribute('x2', X(b));
        cr.setAttribute('visibility', 'visible');
        T.tip(
          e.clientX,
          r.top + 40,
          o.cats[b],
          o.series.filter(q => q.v[b] != null).map(q => [q.c, (o.lin ? T.sign(q.v[b], 1) : nf(q.v[b])) + un, q.n])
        );
      };
      hit.onpointerleave = () => {
        cr.setAttribute('visibility', 'hidden');
        T.untip();
      };
    });
  };
  const weeks = (from, to) => {
    const o = [];
    for (let m = D.mon(from); m <= to; m = D.add(m, 7)) o.push(m);
    return o;
  };

  /* ---------- Rad ---------- */
  function ride(from) {
    const t = D.today(),
      c = S.cfg,
      acts = T.acts().filter(a => a.sport === 'ride'),
      A = acts.filter(a => a.date >= from && !a.cm),
      h = [];
    // FTP
    const ft = T.tests().filter(x => x.ftp),
      f0 = ft[0],
      f1 = ft[ft.length - 1];
    if (f1) {
      const P = c.prognose || {},
        st = P.start || [f0.date, f0.ftp],
        ln = k => [st].concat(P[k] || []),
        goal = (P.realistisch || [])[0],
        wk = f0 ? Math.round(D.diff(f0.date, f1.date) / 7) : 0;
      const need = goal ? (goal[1] - f1.ftp) / Math.max(1, D.diff(f1.date, goal[0]) / 28) : null,
        exp = goal ? st[1] + ((goal[1] - st[1]) * D.diff(st[0], f1.date)) / D.diff(st[0], goal[0]) : null;
      h.push(
        fig(
          'c-ftp',
          `FTP ${f0 !== f1 ? `von ${nf(f0.ftp)} auf ` : ''}${nf(f1.ftp)} W${f0 !== f1 ? ` in ${wk} Wochen` : ''}`,
          `${nf(f1.ftp / c.kg, 2)} W/kg am Trainer. ${exp ? `Im realistischen Verlauf wären es am ${D.short(f1.date)} ${nf(exp)} W; bis zum ${D.mid(goal[0])} fehlen ${nf(goal[1] - f1.ftp)} W, also etwa ${nf(need, 0)} W pro Block.` : ''}`,
          {
            legend: T.legend([
              [col('ride'), 'gemessen', 'l'],
              [col('ink'), 'realistisch', 'd'],
              ['color-mix(in srgb,var(--ink) 22%,transparent)', 'konservativ bis optimistisch']
            ]),
            after: T.tab(
              ['Datum', 'Test', 'Beste Minute', 'FTP', 'CP', 'W/kg', 'Anmerkung'],
              T.tests()
                .filter(x => x.kind !== 'ref')
                .map(x => [
                  D.mid(x.date),
                  x.kind === 'cp' ? 'CP-Test' : 'Ramp',
                  x.best ? x.best + ' W' : '–',
                  x.ftp ? x.ftp + ' W' : '–',
                  x.cp ? x.cp + ' W' : '–',
                  x.ftp ? nf(x.ftp / c.kg, 2) : '–',
                  x.note || ''
                ])
            )
          },
          1
        )
      );
      jobs.push(() =>
        T.timeChart(T.$('#c-ftp'), {
          h: 260,
          left: 54,
          fmt: v => nf(v) + ' W',
          x0: D.first(f0.date),
          x1: ((P.realistisch || []).slice(-1)[0] || [t])[0],
          today: t,
          label: 'FTP-Verlauf mit Prognose',
          bands: P.konservativ ? [{ c: 'var(--ink)', lo: ln('konservativ'), hi: ln('optimistisch') }] : [],
          series: [
            ...(P.realistisch ? [{ n: 'realistisch', c: 'var(--ink2)', pts: ln('realistisch'), dash: 1, lab: [1, 2] }] : []),
            {
              n: 'gemessen',
              c: col('ride'),
              pts: ft.map(x => [x.date, x.ftp, x.kind === 'cp' ? 'CP-Test' : 'Ramp']),
              dots: 1,
              r: 5.5,
              lab: ft.map((x, i) => i)
            }
          ]
        })
      );
    }
    // Fitness, Ermüdung, Form
    const L = T.loadAll().filter(x => x.d >= from && x.d <= t);
    if (L.length > 3) {
      const n = L[L.length - 1],
        mx = L.reduce((m, x) => (x.c > m.c ? x : m), L[0]),
        st = Math.max(1, Math.floor(L.length / 180)),
        pk = L.filter((x, i) => i % st === 0 || i === L.length - 1);
      h.push(
        fig(
          'c-fit',
          `Fitness ${nf(n.c)}${n.c < mx.c - 1 ? `, Höchstwert ${nf(mx.c)} am ${D.short(mx.d)}` : ', so hoch wie nie in diesem Zeitraum'}`,
          'Fitness ist der Belastungsschnitt über etwa 6 Wochen, Ermüdung der über eine Woche. Beide in TSS pro Tag, eigene Rechnung der App.',
          {
            legend: T.legend([
              [col('ride'), 'Fitness', 'l'],
              ['var(--ink2)', 'Ermüdung', 'l']
            ]),
            after: T.tab(
              ['Woche ab', 'Fitness', 'Ermüdung', 'Form'],
              weeks(from, t)
                .slice(-26)
                .reverse()
                .map(m => {
                  const x = T.loadAt(D.add(m, 6) > t ? t : D.add(m, 6));
                  return [D.short(m), nf(x.c), nf(x.f), nf(T.formPct(x)) + ' %'];
                })
            )
          }
        )
      );
      jobs.push(() =>
        T.timeChart(T.$('#c-fit'), {
          h: 220,
          y0: 0,
          label: 'Fitness und Ermüdung',
          series: [
            { n: 'Ermüdung', c: 'var(--ink2)', pts: pk.map(x => [x.d, x.f]) },
            { n: 'Fitness', c: col('ride'), pts: pk.map(x => [x.d, x.c]), area: 1 }
          ]
        })
      );
      const fp = T.formPct(n),
        L12 = L.filter(x => x.d > D.add(t, -84)),
        deep = L12.filter(x => T.formPct(x) < -30).length;
      h.push(
        fig(
          'c-form',
          `Form ${sign(fp)} %: ${T.formText(fp)}`,
          `${fp > 20 ? 'So viel Frische kostet auf Dauer Fitness. ' : ''}Aufbauwochen liegen meist zwischen −10 und −30\u00a0%. In den letzten ${Math.round(L12.length / 7)} Wochen lagst du an ${deep} ${deep === 1 ? 'Tag' : 'Tagen'} darunter.`,
          {}
        )
      );
      jobs.push(() =>
        T.timeChart(T.$('#c-form'), {
          h: 220,
          left: 54,
          y0: -60,
          y1: 50,
          fmt: v => nf(v) + ' %',
          label: 'Form in Prozent',
          bands: [
            {
              c: 'var(--good)',
              lo: [
                [pk[0].d, -30],
                [t, -30]
              ],
              hi: [
                [pk[0].d, -10],
                [t, -10]
              ]
            }
          ],
          refs: [{ y: 0, t: '' }],
          series: [{ n: 'Form', c: col('ride'), pts: pk.map(x => [x.d, x.c > 35 ? Math.max(-60, Math.min(50, T.formPct(x))) : null]) }]
        })
      );
    }
    // Wochenstunden
    const W = weeks(from, t).map(m => {
      const w = T.weekStat(m),
        b = T.weekOf(T.blocks(), m);
      return { m, w, b, plan: (D.add(m, 6) < t && b && b.w ? b.w.h * 3600 : w.soll.ride || (b && b.w ? b.w.h * 3600 : 0)) / 3600 };
    });
    if (W.length) {
      const full = W.filter(x => D.add(x.m, 6) < t && (x.w.ist.ride || 0) > 0).slice(-8),
        avg = full.length ? T.sum(full, x => x.w.ist.ride) / full.length : 0,
        sp = ['ride', 'gym', 'run', 'swim', 'other'].filter(s => W.some(x => x.w.ist[s])),
        best = W.reduce((m, x) => ((x.w.ist.ride || 0) > (m.w.ist.ride || 0) ? x : m), W[0]);
      h.push(
        fig(
          'c-vol',
          `Im Schnitt ${hh(avg)} Rad pro Woche`,
          `Schnitt der letzten ${full.length} vollen Wochen mit Radtraining. Stärkste Woche ab ${D.short(best.m)} mit ${hh(best.w.ist.ride || 0)}. Der Strich zeigt das geplante Rad-Volumen.`,
          {
            legend: T.legend([...sp.map(s => [col(s), T.SP[s]]), ['var(--ink)', 'Rad geplant', 'o']]),
            after: T.tab(
              ['Woche ab', ...sp.map(s => T.SP[s]), 'Rad geplant', 'TSS'],
              W.slice()
                .reverse()
                .map(x => [D.short(x.m), ...sp.map(s => hh(x.w.ist[s] || 0)), x.plan ? nf(x.plan, 1) + ' h' : '–', nf(x.w.tI)])
            )
          },
          1
        )
      );
      jobs.push(() =>
        T.weekBars(T.$('#c-vol'), {
          h: 230,
          label: 'Trainingsstunden pro Woche',
          fmt: v => nf(v, v % 1 ? 1 : 0) + ' h',
          cols: sp.map(col),
          names: sp.map(s => T.SP[s]),
          rows: W.map(x => ({
            x: x.m,
            v: sp.map(s => (x.w.ist[s] || 0) / 3600),
            plan: x.plan,
            note: x.b ? x.b.b.name + (x.b.w ? ': ' + x.b.w.t : '') : ''
          }))
        })
      );
      // Intensität
      const Z = W.filter(x => x.w.lmh.some(Boolean));
      if (Z.length > 1) {
        const s = Z.slice(-8).reduce((a, x) => a.map((v, i) => v + x.w.lmh[i]), [0, 0, 0]),
          tot = s[0] + s[1] + s[2],
          pc = s.map(v => (v / tot) * 100),
          cs = [
            'color-mix(in oklab,var(--ride) 34%,var(--paper))',
            'color-mix(in oklab,var(--ride) 68%,var(--paper))',
            'color-mix(in oklab,var(--ride) 72%,var(--ink))'
          ],
          nm = ['locker (bis 75 %)', 'mittel (76–100 %)', 'hart (über FTP)'];
        h.push(
          fig(
            'c-int',
            `${nf(pc[0])} % locker, ${nf(pc[1])} % mittel, ${nf(pc[2])} % hart`,
            `Zeit nach Watt in den letzten ${Math.min(8, Z.length)} Wochen mit Leistungsdaten.${c.zielVerteilung ? ` Dein Ziel: ${c.zielVerteilung}.` : ''}`,
            {
              legend: T.legend(cs.map((q, i) => [q, nm[i]])),
              after: T.tab(
                ['Woche ab', 'locker', 'mittel', 'hart'],
                Z.slice()
                  .reverse()
                  .map(x => {
                    const q = x.w.lmh,
                      y = q[0] + q[1] + q[2];
                    return [D.short(x.m), ...q.map(v => `${hm(v)} (${nf((v / y) * 100)} %)`)];
                  })
              )
            }
          )
        );
        jobs.push(() =>
          T.weekBars(T.$('#c-int'), {
            h: 220,
            label: 'Zeit nach Intensität pro Woche',
            fmt: v => nf(v, v % 1 ? 1 : 0) + ' h',
            cols: cs,
            names: nm,
            rows: W.filter(x => x.m >= Z[0].m).map(x => ({ x: x.m, v: x.w.lmh.map(v => v / 3600) }))
          })
        );
      }
    }
    // Leistungskurve je Block (draußen auf Trainerwerte umgerechnet)
    const BD = [5, 15, 30, 60, 120, 300, 480, 600, 1200, 1800, 3600],
      lab = ['5 s', '15 s', '30 s', '1 min', '2 min', '5 min', '8 min', '10 min', '20 min', '30 min', '60 min'],
      ax = ['5 s', '15', '30 s', '1 min', '2', '5', '8', '10', '20', '30', '60 min'],
      axs = ['5 s', '', '30 s', '', '2 min', '', '8 min', '', '20 min', '', '60 min'],
      of = c.outFactor || 1;
    const bl = T.blocks()
        .filter(b => acts.some(a => a.best && a.date >= b.from && a.date <= b.to))
        .slice(-3),
      bestOf = l =>
        BD.map(d => {
          let m = null;
          for (const a of l)
            if (a.best && a.best[d]) {
              const v = a.in ? a.best[d] : a.best[d] / of;
              if (m == null || v > m) m = v;
            }
          return m == null ? null : Math.round(m);
        });
    if (bl.length) {
      const cur = bl.map(b => ({ b, v: bestOf(acts.filter(a => a.date >= b.from && a.date <= b.to)) })),
        last = cur[cur.length - 1],
        allv = bestOf(acts),
        i20 = 8,
        old = cur
          .slice(0, -1)
          .map(x => x.v[i20])
          .filter(Boolean),
        cs = ['var(--other)', 'var(--swim)', 'var(--ride)'].slice(-bl.length);
      const up = old.length && last.v[i20] ? last.v[i20] - Math.max(...old) : null;
      h.push(
        fig(
          'c-pc',
          up != null && up > 0
            ? `Beste 20 Minuten: ${nf(last.v[i20])} W, ${nf(up)} W mehr als in den Blöcken davor`
            : `Beste 20 Minuten: ${nf(allv[i20])} W`,
          `Beste Durchschnittsleistung je Dauer und Block. Fahrten draußen sind durch ${nf(of, 2)} geteilt, damit sie zum Trainer passen. Lange Dauern sind oft Trainingsvorgaben, keine Maximaltests.`,
          {
            legend: T.legend(cur.map((x, i) => [cs[i], x.b.name, 'l'])),
            after: T.tab(
              ['Dauer', ...cur.map(x => x.b.name), 'Bestwert', 'W/kg'],
              BD.map((d, i) => [
                lab[i],
                ...cur.map(x => (x.v[i] ? x.v[i] + ' W' : '–')),
                allv[i] ? allv[i] + ' W' : '–',
                allv[i] ? nf(allv[i] / c.kg, 2) : '–'
              ])
            )
          }
        )
      );
      jobs.push(() =>
        T.catChart(T.$('#c-pc'), {
          cats: lab,
          ax,
          axs,
          label: 'Leistungskurve je Block',
          series: cur.map((x, i) => ({ n: x.b.name, c: cs[i], v: x.v, b: i === cur.length - 1 ? 2.6 : 2 }))
        })
      );
    }
    // Puls bei 150 W
    const H = A.filter(a => a.hr150 && a.in);
    if (H.length >= 3) {
      const cut = Math.max(2, H.length >> 1),
        a = med(H.slice(0, cut).map(x => x.hr150)),
        b = med(H.slice(-Math.min(6, H.length - cut)).map(x => x.hr150));
      h.push(
        fig(
          'c-hr',
          `Puls bei 150 W: ${nf(b)} statt ${nf(a)} Schläge`,
          `Median der letzten ${Math.min(6, H.length - cut)} Messungen gegen die ersten ${cut}. Weniger Puls bei gleicher Leistung heißt bessere Grundlage. Gleichmäßige Stücke zwischen Minute 10 und 35, nur Fahrten am Trainer und nur gültige Pulsdaten.`,
          {
            legend: T.legend([
              [col('ride'), 'einzelne Fahrt'],
              ['var(--ink2)', 'Median der letzten 5', 'l']
            ]),
            after: T.tab(
              ['Datum', 'Einheit', 'Puls @ 150 W'],
              H.slice()
                .reverse()
                .map(x => [D.mid(x.date), x.name, nf(x.hr150) + ' bpm'])
            )
          }
        )
      );
      jobs.push(() =>
        T.timeChart(T.$('#c-hr'), {
          h: 220,
          unit: 'bpm',
          x0: H[0].date,
          x1: t,
          label: 'Puls bei 150 Watt',
          series: [
            { n: 'Puls @ 150 W', c: col('ride'), pts: H.map(x => [x.date, x.hr150, x.name]), dots: 1, line: false },
            {
              n: 'Median der letzten 5',
              c: 'var(--ink2)',
              pts: H.map((x, i) => [x.date, med(H.slice(Math.max(0, i - 4), i + 1).map(y => y.hr150))])
            }
          ]
        })
      );
    }
    // Entkopplung
    const E = A.filter(a => a.dec != null);
    if (E.length >= 3) {
      const g = E.filter(a => a.dec < 5).length;
      h.push(
        fig(
          'c-dec',
          `Entkopplung in ${g} von ${E.length} Fahrten unter 5 %`,
          'Wie stark der Puls im gleichmäßigen Teil gegenüber der Leistung wegläuft, nur aus gültigen Pulsdaten. Unter 5 % gilt die Grundlage für diese Dauer als stabil. Große Punkte: mehr als 2 Stunden.',
          {
            after: T.tab(
              ['Datum', 'Einheit', 'Gewertete Minuten', 'Entkopplung'],
              E.slice()
                .reverse()
                .map(x => [D.mid(x.date), x.name, x.decMin, nf(x.dec, 1) + ' %'])
            )
          }
        )
      );
      jobs.push(() =>
        T.timeChart(T.$('#c-dec'), {
          h: 220,
          x0: E[0].date,
          x1: t,
          y0: Math.min(-2, ...E.map(a => a.dec)) - 0.5,
          y1: Math.max(7, ...E.map(a => a.dec)) + 0.5,
          fmt: v => nf(v, v % 1 ? 1 : 0) + ' %',
          label: 'Entkopplung je Fahrt',
          refs: [{ y: 5, t: 'Grenze 5 %' }],
          series: [
            {
              n: 'über 2 h',
              c: col('ride'),
              pts: E.filter(a => a.decMin >= 110).map(x => [x.date, x.dec, x.name]),
              dots: 1,
              r: 7,
              line: false
            },
            {
              n: 'bis 2 h',
              c: 'color-mix(in oklab,var(--ride) 55%,var(--paper))',
              pts: E.filter(a => a.decMin < 110).map(x => [x.date, x.dec, x.name]),
              dots: 1,
              r: 4.5,
              line: false
            }
          ]
        })
      );
    }
    // Längste Fahrt je Woche
    const lg = weeks(from, t).map(m => {
        const l = acts.filter(a => !a.cm && a.date >= m && a.date <= D.add(m, 6));
        return { m, a: l.reduce((x, a) => (!x || a.sec > x.sec ? a : x), null) };
      }),
      top = lg.reduce((m, x) => (x.a && (!m || x.a.sec > m.sec) ? x.a : m), null);
    if (top) {
      h.push(
        fig(
          'c-long',
          `Längste Fahrt: ${hh(top.sec)} am ${D.short(top.date)}`,
          'Längste Einheit pro Woche.' + (c.zielLang ? ' ' + c.zielLang : ''),
          {}
        )
      );
      jobs.push(() =>
        T.weekBars(T.$('#c-long'), {
          h: 220,
          label: 'Längste Fahrt pro Woche',
          fmt: v => nf(v, v % 1 ? 1 : 0) + ' h',
          cols: [col('ride')],
          names: ['längste Fahrt'],
          rows: lg.map(x => ({ x: x.m, v: [x.a ? x.a.sec / 3600 : 0], note: x.a ? x.a.name : '' }))
        })
      );
    }
    return `<div class="figs">${h.join('')}</div>`;
  }

  /* ---------- Kraft ---------- */
  const mode = n => /Raise|Crunch|Hanging/i.test(n);
  function gym(from) {
    const A = T.acts().filter(a => a.sport === 'gym' && a.date >= from && a.ex),
      h = [];
    if (!A.length) return none('In diesem Zeitraum gibt es keine Krafteinheit mit eingetragenen Übungen.');
    const by = new Map();
    for (const a of A)
      for (const e of a.ex) {
        const n = e[0];
        if (n === 'Unknown') continue;
        if (!by.has(n)) by.set(n, []);
        by.get(n).push({
          d: a.date,
          sets: e[1],
          kg: e[2],
          reps: e[3],
          rm: e[4],
          v: +(a.name.match(/\d/) || [0])[0],
          k: (a.k || [])[a.ex.indexOf(e)]
        });
      }
    // Gleicher Name, andere Ausführung: nach Einheit 1/2 trennen, wenn die Gewichte klar auseinanderliegen; Ausreißer weglassen
    for (const [n, v] of [...by]) {
      const g = [1, 2].map(k => v.filter(x => x.v === k));
      if (g[0].length > 1 && g[1].length > 1) {
        const m = g.map(l => med(l.map(x => x.kg)));
        if (Math.min(...m) > 0 && Math.max(...m) / Math.min(...m) > 1.15) {
          by.delete(n);
          g.forEach((l, k) => by.set(`${n}, Einheit ${k + 1}`, l));
        }
      }
    }
    for (const [n, v] of by) {
      const m = med(v.map(x => x.kg));
      if (m > 0)
        by.set(
          n,
          v.filter(x => x.kg <= 2.5 * m)
        );
    }
    const list = [...by].filter(([, v]) => v.length >= 3 && v.some(x => x.kg > 0)).sort((a, b) => b[1].length - a[1].length);
    const cur = list.some(l => l[0] === T.ui.ex) ? T.ui.ex : (list.find(l => /Deadlift|Squat/i.test(l[0])) || list[0] || [])[0];
    if (cur) {
      const v = by.get(cur),
        a = v[0],
        b = v[v.length - 1],
        mx = v.reduce((m, x) => (x.rm > m.rm ? x : m), v[0]);
      h.push(
        `<figure class="fig wide gym"><div class="head"><h3>${esc(cur)}: bester Satz zuletzt ${nf(b.kg, b.kg % 1 ? 1 : 0)} kg × ${nf(b.reps)}</h3><label class="fld" style="grid-template-columns:auto minmax(0,1fr);align-items:center;gap:10px">Übung<select data-a-change="ex">${list.map(([n, x]) => `<option${n === cur ? ' selected' : ''} value="${esc(n)}">${esc(n)} (${x.length}×)</option>`).join('')}</select></label></div><p class="muted sm">Geschätzte Maximalkraft für eine Wiederholung aus dem besten Satz (Epley). Erste Einheit: ${nf(a.kg, a.kg % 1 ? 1 : 0)} kg × ${nf(a.reps)}. Bestwert am ${D.short(mx.d)}: ${nf(mx.kg, mx.kg % 1 ? 1 : 0)} kg × ${nf(mx.reps)}.</p><div class="plot" id="c-ex"></div>${T.tab(
          ['Datum', 'Alle Sätze (kg × Wdh.)', 'Geschätztes Maximum'],
          v
            .slice()
            .reverse()
            .map(x => [D.mid(x.d), x.k || `${x.kg} × ${x.reps}`, x.rm ? nf(x.rm) + ' kg' : '–'])
        )}</figure>`
      );
      jobs.push(() =>
        T.timeChart(T.$('#c-ex'), {
          h: 230,
          unit: 'kg',
          label: cur + ', geschätztes Maximum',
          series: [
            {
              n: 'geschätztes Maximum',
              c: col('gym'),
              pts: v.filter(x => x.rm).map(x => [x.d, x.rm, `${nf(x.kg)} kg × ${x.reps}`]),
              dots: 1,
              lab: [0, v.filter(x => x.rm).length - 1]
            }
          ]
        })
      );
    }
    const W = weeks(A[0].date, D.today()).map(m => {
        const l = A.filter(a => a.date >= m && a.date <= D.add(m, 6));
        return {
          x: m,
          v: [
            T.sum(
              l.filter(a => /ober|ok/i.test(a.name)),
              a => a.sets
            ),
            T.sum(
              l.filter(a => /unter|uk/i.test(a.name)),
              a => a.sets
            )
          ],
          n: l.length
        };
      }),
      full = W.filter(x => x.n);
    h.push(
      fig(
        'c-sets',
        `${nf(T.sum(full, x => x.v[0] + x.v[1]) / full.length)} Sätze pro Woche im Schnitt`,
        'Gezählte Arbeitssätze je Woche. Weniger Beinsätze vor harten Radwochen sind Absicht.',
        {
          legend: T.legend([
            ['var(--gym)', 'Oberkörper'],
            ['color-mix(in oklab,var(--gym) 45%,var(--paper))', 'Unterkörper']
          ])
        }
      )
    );
    jobs.push(() =>
      T.weekBars(T.$('#c-sets'), {
        h: 230,
        label: 'Sätze pro Woche',
        cols: ['var(--gym)', 'color-mix(in oklab,var(--gym) 45%,var(--paper))'],
        names: ['Oberkörper', 'Unterkörper'],
        rows: W
      })
    );
    const rows = list.map(([n, v]) => {
      const a = v[0],
        b = v[v.length - 1],
        p = a.rm && b.rm ? (b.rm / a.rm - 1) * 100 : null;
      return [
        n,
        `${nf(a.kg, a.kg % 1 ? 1 : 0)} kg × ${a.reps}`,
        `${nf(b.kg, b.kg % 1 ? 1 : 0)} kg × ${b.reps}`,
        p == null ? '–' : Math.abs(p) < 3 ? 'gehalten' : `${sign(p)} %`
      ];
    });
    h.push(
      `<figure class="fig"><h3>Alle Übungen ab drei Einheiten</h3><p class="muted sm">Bester Satz der ersten und der letzten Einheit. Bei „Assisted Chin-Up“ und „Wide Pull-Up“ steht das eingetragene Zusatz- oder Hilfsgewicht.</p>${T.table(['Übung', 'Am Anfang', 'Zuletzt', 'Veränderung'], rows)}</figure>`
    );
    return `<div class="figs">${h.join('')}</div>`;
  }

  /* ---------- Laufen und Schwimmen ---------- */
  const schmerzfrei = a => {
    const x = (a.name || '') + ' ' + (a.txt || '');
    return /ohne schmerz|schmerzfrei|👍/i.test(x) ? 1 : /weh|schmerz|👎|☠|leider nein/i.test(x) ? 0 : null;
  };
  function run(from) {
    const A = T.acts().filter(a => a.sport === 'run' && a.date >= from),
      h = [];
    if (!A.length) return none('In diesem Zeitraum gibt es keinen Lauf.');
    const dist = a => {
        const m = (a.txt || '').match(/(\d+(?:,\d+)?)\s*km/);
        return a.km || (m ? parseFloat(m[1].replace(',', '.')) : null);
      },
      good = A.filter(a => schmerzfrei(a) === 1),
      last = A[A.length - 1],
      lg = good[good.length - 1],
      K = T.events().find(e => e.bereich === 'run' && !e.done);
    const cs = [
        ['var(--good)', 'keine'],
        ['var(--bad)', 'ja'],
        ['var(--run)', 'keine Angabe']
      ],
      cc = a => cs[schmerzfrei(a) === 1 ? 0 : schmerzfrei(a) === 0 ? 1 : 2];
    h.push(
      fig(
        'c-run',
        `${good.length} von ${A.length} Läufen ohne Schmerzen${lg ? `, zuletzt am ${D.short(lg.date)}` : ''}`,
        'Strecke je Lauf. Ob etwas wehgetan hat, liest die App aus deinen Notizen.',
        {
          legend: T.legend([
            ['var(--good)', 'ohne Schmerzen'],
            ['var(--bad)', 'mit Schmerzen'],
            ['var(--run)', 'keine Angabe']
          ])
        },
        1
      )
    );
    jobs.push(() =>
      T.timeChart(T.$('#c-run'), {
        h: 230,
        left: 50,
        y0: 0,
        fmt: v => nf(v, v % 1 ? 1 : 0) + ' km',
        label: 'Strecke je Lauf',
        series: [
          { n: 'Lauf', c: col('run'), pts: A.filter(dist).map(a => [a.date, dist(a), cc(a)[1], cc(a)[0]]), dots: 1, r: 7, line: false }
        ]
      })
    );
    h.push(
      `<figure class="fig wide"><h3>Alle Läufe</h3>${T.table(
        ['Datum', 'Strecke', 'Zeit', 'Tempo', 'Schmerzen', 'Notiz'],
        A.slice()
          .reverse()
          .map(a => [
            D.mid(a.date),
            dist(a) ? nf(dist(a), 1) + ' km' : '–',
            hm(a.sec),
            a.km ? T.ms(a.sec / a.km) + ' /km' : '–',
            cc(a)[1],
            a.txt || a.name
          ])
      )}</figure>`
    );
    return `${K ? `<p class="cond" style="margin:0 0 22px;max-width:78ch">${ic('flag')}<span>${esc(K.name)} am ${esc(D.mid(K.date))}. Bedingung: ${esc(K.info)}</span></p>` : ''}<div class="figs">${h.join('')}</div>`;
  }
  function swim(from) {
    const A = T.acts().filter(a => a.sport === 'swim' && a.date >= from);
    if (!A.length)
      return `<div class="empty"><h2>Noch keine Schwimmeinheit</h2><p style="margin-top:8px">Sobald eine Schwimmeinheit aufgezeichnet oder eingetragen ist, stehen hier Strecke, Tempo pro 100 m und Wochenmeter. Planen kannst du schon jetzt: Im Kalender „Einheit“ wählen und die Sportart auf Schwimmen stellen.</p><div class="row" style="margin-top:16px"><button type="button" class="btn" data-a="new" data-d="${D.today()}" data-s="swim">${ic('plus', 's')}Schwimmeinheit planen</button></div></div>`;
    const P = A.filter(a => a.km > 0.05),
      b = P.reduce((m, a) => (!m || a.sec / a.km < m.sec / m.km ? a : m), null);
    jobs.push(() =>
      T.timeChart(T.$('#c-sw'), {
        h: 220,
        y0: 0,
        unit: 'm',
        label: 'Strecke je Einheit',
        series: [{ n: 'Strecke', c: col('swim'), pts: P.map(a => [a.date, Math.round(a.km * 1000), a.name]), dots: 1, r: 6 }]
      })
    );
    jobs.push(() =>
      T.timeChart(T.$('#c-sp'), {
        h: 220,
        fmt: v => T.ms(v),
        label: 'Tempo pro 100 Meter',
        series: [{ n: 'pro 100 m', c: col('swim'), pts: P.map(a => [a.date, a.sec / a.km / 10, a.name]), dots: 1, r: 6 }]
      })
    );
    return `<div class="figs">${fig(
      'c-sw',
      `${nf(
        T.sum(P, a => a.km),
        1
      )} km in ${P.length} Einheiten`,
      'Strecke je Einheit.',
      {}
    )}${b ? fig('c-sp', `Schnellstes Tempo: ${T.ms(b.sec / b.km / 10)} pro 100 m`, 'Durchschnittstempo je Einheit, niedriger ist schneller.', {}) : ''}</div>`;
  }

  T.viewProg = function (el) {
    const u = T.ui,
      t = D.today(),
      sp = u.sport || 'ride',
      r = u.range || '6m',
      first = (T.acts()[0] || {}).date || t,
      from = r === 'all' ? first : (x => (x < first ? first : x))(D.add(t, -R[r][1]));
    jobs = [];
    const body = { ride, gym, run, swim }[sp](from);
    el.innerHTML = `<section class="band"><div class="wrap"><div><h1>Fortschritt</h1><div class="row" style="margin-top:18px;justify-content:space-between"><div class="seg" role="group" aria-label="Sportart">${['ride', 'gym', 'run', 'swim'].map(k => `<button type="button" data-a="sport" data-s="${k}" aria-pressed="${k === sp}">${T.SP[k]}</button>`).join('')}</div><div class="seg" role="group" aria-label="Zeitraum">${Object.keys(
      R
    )
      .map(k => `<button type="button" data-a="range" data-r="${k}" aria-pressed="${k === r}">${R[k][0]}</button>`)
      .join('')}</div></div></div><div>${body}</div></div></section>`;
    for (const j of jobs) j();
    jobs = [];
  };
  T.med = med;
  T.sign = sign;
})();
