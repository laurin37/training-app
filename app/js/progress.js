/* Seite „Fortschritt“: erst alle Sportarten zusammen, dann jede für sich. Oben steht das Wichtigste, der Rest als Themen zum
   Aufklappen. Hier Aufbau der Seite, „Alle“, Rad, Laufen und Schwimmen. Kraft steht in kraftverlauf.js, die Vertiefung in analyse.js */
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
  // Ein Zeitraum für alles: Verläufe zeigen ihn ganz, Vergleiche stellen seine zweite Hälfte gegen die erste. [Name, Wochen je Hälfte]
  const R = { '12w': ['12 Wochen', 6], '6m': ['6 Monate', 13], all: ['Alles', 0] };
  const wahl = () => (R[T.ui.range] ? T.ui.range : '12w');
  // w: Wochen je Hälfte, k: Wochen je Punkt in den kleinen Kurven, from: erster Tag der Verläufe
  const zeitraum = function () {
    const t = D.today(),
      r = wahl(),
      first = (T.acts()[0] || {}).date || t,
      halb = Math.min(R[r][1] || 1e4, Math.max(4, Math.ceil((D.diff(first, t) + 1) / 14))), // nie mehr, als es Daten gibt
      k = Math.ceil(halb / 13),
      w = Math.ceil(halb / k) * k,
      ab = D.add(t, -14 * w + 1);
    return { w, k, jetzt: [D.add(t, -7 * w + 1), t], davor: [ab, D.add(t, -7 * w)], from: ab < first ? first : ab };
  };
  const col = s => `var(--${s})`;
  T.sport = () => (T.SPORT.includes(T.ui.sport) && T.an(T.ui.sport) ? T.ui.sport : 'alle');
  const seg = (name, a, l) =>
    `<div class="seg" role="group" aria-label="${name}">${l.map(([k, t, an]) => `<button type="button" data-a="${a}" data-${a === 'sport' ? 's' : 'r'}="${k}" aria-pressed="${an}">${t}</button>`).join('')}</div>`;
  const jobs = (T.jobs = []); // Diagramme, die nach dem Einsetzen gezeichnet werden
  const fig = T.fig;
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
        hi = Math.max(...all) * 1.05,
        lo = Math.min(...all) * 0.9,
        f = Math.log,
        Y = v => TT + ((f(hi) - f(v)) / (f(hi) - f(lo))) * (h - TT - B);
      let s = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(o.label || '')}">`;
      for (const v of [150, 200, 250, 300, 400, 500, 700, 1000])
        if (v > lo && v < hi)
          s += `<line class="grid" x1="${L}" x2="${w - Rr}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${nf(v)}</text>`;
      (w < 520 ? o.axs || o.cats : o.ax || o.cats).forEach((c, i) => {
        if (c) s += `<text class="ax" x="${X(i)}" y="${h - 8}" text-anchor="middle">${esc(c)}</text>`;
      });
      for (const q of o.series) {
        const P = q.v.map((v, i) => [X(i), v == null ? null : Y(v)]);
        s += `<path d="${T.pathOf(P)}" fill="none" stroke="${q.c}" stroke-width="${q.b || 2}" stroke-linejoin="round"/>`;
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
          o.series.filter(q => q.v[b] != null).map(q => [q.c, nf(q.v[b]) + ' W', q.n])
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

  // Wochen mit Ist und Plan. Für vergangene Wochen gilt beim Rad das Ziel aus dem Block
  const std = v => nf(v, v % 1 ? 1 : 0) + ' h';
  const wochen = (from, t) =>
    weeks(from, t).map(m => {
      const w = T.weekStat(m),
        b = T.weekOf(T.blocks(), m);
      return { m, w, b, plan: (D.add(m, 6) < t && b && b.w ? b.w.h * 3600 : w.soll.ride || (b && b.w ? b.w.h * 3600 : 0)) / 3600 };
    });

  /* ---------- Alle Sportarten ---------- */
  // Fitness und Ermüdung in einem Bild. Der Abstand der beiden Linien ist die Form
  function fitness(from, h) {
    const t = D.today(),
      L = T.loadAll().filter(x => x.d >= from && x.d <= t);
    if (L.length < 4) return;
    const n = L[L.length - 1],
      mx = L.reduce((m, x) => (x.c > m.c ? x : m), L[0]),
      st = Math.max(1, Math.floor(L.length / 180)),
      pk = L.filter((x, i) => i % st === 0 || i === L.length - 1),
      da = x => T.formPct(x) != null,
      L12 = L.filter(x => x.d > D.add(t, -84) && da(x)),
      tief = L12.filter(x => T.formPct(x) < -30).length;
    h.push(
      fig(
        'c-fit',
        `Fitness ${nf(n.c)}${da(n) ? `, Form ${T.formZahl(n)}: ${T.formText(T.formPct(n))}` : ''}`,
        `Alle Sportarten, ${n.c < mx.c - 1 ? `Höchstwert ${nf(mx.c)} am ${D.short(mx.d)}` : 'so hoch wie nie in diesem Zeitraum'}`,
        {
          legend: T.legend([
            [col('ride'), 'Fitness', 'l'],
            ['var(--ink2)', 'Ermüdung', 'l']
          ]),
          info: `Fitness ist der Belastungsschnitt über etwa 6 Wochen, Ermüdung der über eine Woche, beide in TSS pro Tag. Beim Krafttraining ist die Belastung aus Dauer und Anstrengung geschätzt. Die Form ist der Abstand der beiden Linien in Prozent der Fitness. In Aufbauwochen liegt sie meist zwischen −10 und −30\u00a0%${L12.length ? `, in den letzten ${nf(Math.round(L12.length / 7))} Wochen lagst du an ${nf(tief)} ${tief === 1 ? 'Tag' : 'Tagen'} darunter` : ''}. Über +20\u00a0% kostet so viel Frische auf Dauer Fitness.`,
          tab: T.table(
            ['Woche ab', 'Fitness', 'Ermüdung', 'Form'],
            weeks(from, t)
              .slice(-26)
              .reverse()
              .map(m => {
                const x = T.loadAt(D.add(m, 6) > t ? t : D.add(m, 6));
                return [D.short(m), nf(x.c), nf(x.f), T.formZahl(x)];
              })
          )
        }
      )
    );
    jobs.push(() =>
      T.timeChart(T.$('#c-fit'), {
        h: 240,
        y0: 0,
        label: 'Fitness und Ermüdung',
        series: [
          { n: 'Ermüdung', c: 'var(--ink2)', pts: pk.map(x => [x.d, x.f]) },
          { n: 'Fitness', c: col('ride'), pts: pk.map(x => [x.d, x.c, da(x) ? 'Form ' + T.formZahl(x) : '']), area: 1 }
        ]
      })
    );
  }
  // Werde ich in beidem besser?
  function beides(from, h) {
    const K = T.K,
      q = T.B.beides(
        T.an('ride') ? T.tests() : [],
        K.reihen(
          K.verlauf(
            T.gymActs().filter(a => a.date >= from),
            K.namen(T.gymPlans())
          )
        ),
        from
      ),
      teil = [
        T.an('ride') && (q.ur ? `FTP ${sign(q.pr)}\u00a0% aus ${nf(q.tests)} Tests` : 'Rad: noch kein zweiter Test'),
        T.an('gym') && (q.uk ? `Kraft ${sign(q.pk)}\u00a0% aus ${nf(q.n)} Übungen` : 'Kraft: noch zu wenig Trainings')
      ].filter(Boolean);
    if (!q.ur && !q.uk) return;
    h.push(
      fig('c-beides', [q.ur && `Rad ${q.ur}`, q.uk && `Kraft ${q.uk}`].filter(Boolean).join(', '), teil.join(' · '), {
        wide: 1,
        legend: T.legend([
          ...(q.rad.length ? [[col('ride'), 'Rad (FTP)', 'l']] : []),
          ...(q.kraft.length ? [[col('gym'), 'Kraft', 'l']] : [])
        ]),
        info: 'Veränderung seit dem Anfang des Zeitraums. Rad: FTP aus deinen Tests, ab 2 % gilt sie als verändert. Kraft: mittleres geschätztes Maximum der Übungen mit Gewicht, jede gegen ihren eigenen Anfang, ab 3 %. Die Überschrift vergleicht je Übung die ersten mit den letzten Trainings.'
      })
    );
    jobs.push(() =>
      T.timeChart(T.$('#c-beides'), {
        h: 240,
        left: 54,
        x1: D.today(),
        fmt: v => sign(v, v % 1 ? 1 : 0) + ' %',
        label: 'Ausdauer und Kraft, Veränderung in Prozent',
        refs: [{ y: 0, t: '' }],
        series: [
          { n: 'Rad (FTP)', c: col('ride'), pts: q.rad, dots: 1, r: 5 },
          { n: 'Kraft', c: col('gym'), pts: q.kraft, dots: 1, r: 4 }
        ].filter(s => s.pts.length)
      })
    );
  }
  // Körpergewicht und Körperfett: eintragen und Verlauf. Je Messung d Tag, v Wert, m Schnitt mit den drei Tagen davor und danach:
  // Täglich gewogen schwankt das Gewicht mit Essen und Trinken um mehr, als sich in Wochen ändert. Seltener gewogen ist m der Wert selbst
  const eins = v => nf(v, v % 1 ? 1 : 0),
    kg = v => `${eins(v)}\u00a0kg`,
    messungen = (from, k) =>
      (S.cfg.kgHist || [])
        .filter(x => x && D.ok(x.from) && x[k] > 0)
        .map(x => ({ d: x.from, v: +x[k] }))
        .map((x, i, l) => {
          const nah = l.slice(Math.max(0, i - 3), i + 4).filter(y => Math.abs(D.diff(x.d, y.d)) <= 3);
          return { ...x, m: T.sum(nah, y => y.v) / nah.length };
        })
        .filter(x => x.d >= from),
    dicht = l => l.some(x => Math.abs(x.m - x.v) > 1e-9), // so oft gewogen, dass der Schnitt etwas anderes zeigt als die Werte
    gewichtText = from => {
      const l = messungen(from, 'kg'),
        f = messungen(from, 'fett').pop(),
        d = l.length > 1 ? l[l.length - 1].m - l[0].m : 0;
      return `Eintragen und Verlauf, ${kg(+S.cfg.kg)}${l.length > 1 ? `, ${Math.abs(d) < 0.05 ? 'unverändert' : `${sign(d, 1)}\u00a0kg`} seit ${D.short(l[0].d)}` : ''}${f ? `, Körperfett ${eins(f.v)}\u00a0%` : ''}`;
    };
  // Ein Bild dazu, ab zwei Messungen
  function verlauf(id, l, name, einheit, o) {
    const da = l.length > 1,
      mitSchnitt = dicht(l),
      blass = 'color-mix(in oklab,var(--ink2) 65%,var(--paper))',
      reihe = (n, k, x) => ({ n, c: 'var(--ink2)', pts: l.map(y => [y.d, y[k]]), ...x });
    if (da)
      jobs.push(() =>
        T.timeChart(T.$('#' + id), {
          ...{ h: 200, fmt: eins, unit: einheit, label: `${name} in ${einheit}` },
          series: mitSchnitt
            ? [reihe('gemessen', 'v', { c: blass, dots: 1, r: 3.5, line: false }), reihe('Schnitt aus 7 Tagen', 'm')]
            : [reihe('gemessen', 'v', { dots: 1, r: 5 })]
        })
      );
    return fig(id, '', da ? `${name} in ${einheit}, ${nf(l.length)} Messungen` : 'Ab der zweiten Messung siehst du hier den Verlauf', {
      plot: da,
      legend: mitSchnitt
        ? T.legend([
            [blass, 'gemessen'],
            ['var(--ink2)', 'Schnitt aus 7 Tagen', 'l']
          ])
        : '',
      tab: da
        ? T.table(
            ['Tag', name],
            l
              .slice()
              .reverse()
              .map(x => [D.mid(x.d), `${nf(x.v, 1)}\u00a0${einheit}`])
          )
        : '',
      ...o
    });
  }
  function gewicht(from) {
    const l = messungen(from, 'kg'),
      f = messungen(from, 'fett');
    return [
      verlauf('c-kg', l, 'Gewicht', 'kg', {
        wide: f.length < 2,
        info: dicht(l)
          ? 'Einzelne Messungen schwanken mit Essen, Trinken und Training. Die Linie zeigt deshalb den Schnitt aus 7 Tagen, und damit rechnet auch die Veränderung in der Überschrift. Für W/kg, VO2max und Rennzeiten gilt die jeweils letzte Messung.'
          : '',
        body:
          S.owner !== false
            ? `<form class="form kgneu" id="f-kg"><label class="fld">Heute (kg)${T.zahlFeld('kg-neu', 40, 150)}</label><button class="btn">Eintragen</button></form>${
                (S.cfg.kgHist || []).some(x => x && x.src === 'icu')
                  ? ''
                  : '<p class="muted sm" style="margin-top:12px">Mit einer Waage, die ihre Werte ans Handy schickt, geht es ohne Eintippen. <button type="button" class="lnk" data-a="waage">Waage verbinden</button></p>'
              }`
            : ''
      }),
      f.length > 1 &&
        verlauf('c-fett', f, 'Körperfett', '%', {
          info: 'Eine Waage schätzt das Körperfett aus einem schwachen Strom durch den Körper. Für Einzelne ist das ungenau und hängt davon ab, was du getrunken und trainiert hast. Achte deshalb auf den Verlauf, nicht auf den Wert, und wiege dich am besten immer morgens auf derselben Waage.'
        })
    ];
  }
  function alle(from) {
    const t = D.today(),
      h = [];
    beides(from, h);
    fitness(from, h);
    const W = wochen(from, t).map(x => ({
        ...x,
        plan: x.plan + T.sum(Object.keys(x.w.soll), s => (s === 'ride' ? 0 : x.w.soll[s])) / 3600
      })),
      sp = T.SPORT.concat('other').filter(s => W.some(x => x.w.ist[s])),
      je = x => T.sum(sp, s => x.w.ist[s] || 0),
      ges = T.sum(W, je);
    if (!ges) return h;
    // Ganze Wochen seit der ersten mit Training. Am Anfang zählt die laufende
    const ganz = W.slice(W.findIndex(je)).filter(x => D.add(x.m, 6) < t),
      voll = ganz.length ? ganz : W.slice(-1);
    h.push(
      fig(
        'c-std',
        `Im Schnitt ${hh(T.sum(voll, je) / voll.length)} Training pro Woche`,
        sp
          .map(s => [s, (T.sum(W, x => x.w.ist[s] || 0) / ges) * 100])
          .sort((a, b) => b[1] - a[1])
          .map(([s, p]) => `${T.SP[s]} ${p < 1 ? 'unter 1' : nf(p)}\u00a0%`)
          .join(', '),
        {
          legend: T.legend([...sp.map(s => [col(s), T.SP[s]]), ['var(--ink)', 'geplant', 'o']]),
          info: `Schnitt aus ${nf(voll.length)} ${voll.length === 1 ? 'Woche' : 'Wochen'}. Alltagsfahrten zählen nicht mit.`,
          tab: T.table(
            ['Woche ab', ...sp.map(s => T.SP[s]), 'geplant', 'TSS'],
            W.slice()
              .reverse()
              .map(x => [D.short(x.m), ...sp.map(s => hh(x.w.ist[s] || 0)), x.plan ? nf(x.plan, 1) + ' h' : '–', nf(x.w.tI)])
          )
        }
      )
    );
    jobs.push(() =>
      T.weekBars(T.$('#c-std'), {
        h: 240,
        label: 'Trainingsstunden pro Woche nach Sportart',
        fmt: std,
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
    return h;
  }
  /* ---------- Rad ---------- */
  // Prognose an den Rennen und an den Zielen aus den Einstellungen (prognose.realistisch), dort mit der Chance, sie zu erreichen
  const prognose = (m, c) => {
    const aussen = T.ftpAt(c, m.heute, false) / T.ftpAt(c, m.heute, true),
      ziele = ((c.prognose || {}).realistisch || []).filter(z => z[0] > m.heute && z[0] <= m.bis),
      an = d => (T.events().find(e => e.date === d) || {}).name,
      tage = T.events()
        .filter(e => !e.done && !e.kind && e.date > m.heute && e.date <= m.bis)
        .map(e => e.date)
        .concat(ziele.map(z => z[0]));
    return T.table(
      ['Prognose', 'Datum', 'FTP indoor', 'In 8 von 10 Fällen', 'W/kg', 'FTP outdoor', ...(ziele.length ? ['Ziel', 'Chance darauf'] : [])],
      [...new Set(tage.length ? tage : [m.bis])].sort().map(d => {
        const r = m.at(d),
          z = ziele.find(y => y[0] === d);
        return [
          an(d) || 'Stand',
          D.mid(d),
          nf(r.w) + '\u00a0W',
          `${nf(r.lo)}–${nf(r.hi)} W`,
          nf(r.w / c.kg, 2),
          `${nf(r.w * aussen)}\u00a0W`,
          ...(ziele.length ? (z ? [z[1] + '\u00a0W', `etwa ${nf(Math.round(m.chance(d, z[1]) * 20) * 5)} %`] : ['–', '–']) : [])
        ];
      })
    );
  };
  // Alle Tests, dazu was das Modell vorher erwartet hätte
  const testTab = (l, vor, c, spanne) =>
    T.table(
      ['Datum', 'Test', 'Wo', 'Beste Minute', 'FTP indoor', 'Vorher erwartet', 'CP', 'W/kg', 'Anmerkung'],
      l.map(x => [
        D.mid(x.date),
        x.kind === 'cp' ? 'CP-Test' : 'Ramp',
        T.ORT[x.in === 0 ? 0 : 1],
        x.best ? x.best + ' W' : '–',
        x.ftp ? x.ftp + '\u00a0W' : '–',
        vor.has(x.date) ? spanne(vor.get(x.date).erwartet) : '–',
        x.cp ? x.cp + ' W' : '–',
        x.ftp ? nf(x.ftp / c.kg, 2) : '–',
        x.note || ''
      ])
    );
  function ride(from) {
    const t = D.today(),
      c = S.cfg,
      acts = T.acts().filter(a => a.sport === 'ride'),
      A = fahrten(from),
      h = [];
    // FTP
    const fm = T.ftpModell(),
      tests = T.tests().filter(x => x.kind !== 'ref'),
      eintragen =
        S.owner !== false
          ? '<div class="row" style="margin-top:12px"><button type="button" class="btn" data-a="testneu">Test eintragen</button></div>'
          : '';
    if (fm || T.F.messungen(tests, c).length) {
      const x = fm ? T.ftpText(fm) : { titel: 'FTP aus deinen Tests', kurz: 'Für eine Kurve fehlen noch Radeinheiten' },
        vor = new Map(fm ? fm.rueck().map(r => [r.d, r]) : []),
        spanne = r => `${nf(r.lo)}–${nf(r.hi)} W`;
      h.push(
        fig('c-ftp', x.titel, x.kurz, {
          wide: 1,
          legend: T.ftpLegende(fm),
          info: fm
            ? `Die Kurve verbindet deine Tests mit deinem Radtraining: Wochen mit viel Training heben sie, Pausen senken sie, und je länger du aufbaust, desto kleiner wird der Zuwachs. Eine starke Fahrt zählt mit, wenn ihre beste Stunde oder 95 % der besten 20 Minuten über der Kurve liegen. Die Prognose nimmt an, dass du deinen Plan zu etwa ${nf(fm.quote * 100)} % schaffst, wie in den letzten 12 Wochen. Die Fläche enthält deine FTP in 8 von 10 Fällen. Wie stark Training bei dir wirkt, ist bei wenigen Tests vor allem eine Annahme, mit jedem Test wird es genauer. Schlaf, Kraft und Puls fließen nicht ein, dafür gibt es noch zu wenige Tests.`
            : '',
          body: eintragen,
          tab: (fm ? prognose(fm, c) : '') + testTab(tests, vor, c, spanne)
        })
      );
      jobs.push(() => T.ftpBild(T.$('#c-ftp'), 300));
    } else
      h.push(
        fig('c-ftp', 'Noch kein FTP-Test', 'Trag einen ein, dann siehst du hier deine FTP und wohin sie sich entwickelt', {
          ...{ wide: 1, plot: false, body: eintragen }
        })
      );
    // Wochenstunden nach Intensität
    const W = wochen(from, t);
    if (A.length) {
      const full = W.filter(x => D.add(x.m, 6) < t && (x.w.ist.ride || 0) > 0).slice(-8),
        avg = full.length ? T.sum(full, x => x.w.ist.ride) / full.length : 0,
        best = W.reduce((m, x) => ((x.w.ist.ride || 0) > (m.w.ist.ride || 0) ? x : m), W[0]);
      // Zeit je Intensität aus den Fahrten mit Leistung, der Rest hat keine
      const lmh = x => {
          const l = A.filter(a => a.lmh && a.date >= x.m && a.date <= D.add(x.m, 6)),
            q = [0, 1, 2].map(i => T.sum(l, a => a.lmh[i])),
            r = (x.w.ist.ride || 0) - q[0] - q[1] - q[2];
          return [...q, r > 300 ? r : 0];
        },
        weiteste = l => l.reduce((m, a) => (a && (!m || a.sec > m.sec) ? a : m), null),
        Z = W.map(x => ({ ...x, q: lmh(x), lang: weiteste(A.filter(a => a.date >= x.m && a.date <= D.add(x.m, 6))) })),
        lang = weiteste(Z.map(x => x.lang)),
        s = Z.slice(-8).reduce((a, x) => a.map((v, i) => v + x.q[i]), [0, 0, 0]),
        tot = s[0] + s[1] + s[2],
        pc = s.map(v => nf((v / tot) * 100) + ' %'),
        k = Z.some(x => x.q[3]) ? 4 : 3,
        cs = [
          'color-mix(in oklab,var(--ride) 34%,var(--paper))',
          'color-mix(in oklab,var(--ride) 68%,var(--paper))',
          'color-mix(in oklab,var(--ride) 72%,var(--ink))',
          'var(--other)'
        ].slice(0, k),
        nm = ['locker (bis 75 %)', 'mittel (76–100 %)', 'hart (über FTP)', 'ohne Leistung'].slice(0, k);
      h.push(
        fig(
          'c-vol',
          `Im Schnitt ${hh(avg)} Rad pro Woche`,
          tot ? `${pc[0]} locker, ${pc[1]} mittel, ${pc[2]} hart` : `Letzte ${full.length} volle Wochen mit Radtraining`,
          {
            info: `Schnitt aus den letzten ${full.length} vollen Wochen mit Radtraining, Verteilung aus höchstens 8 Wochen${c.zielVerteilung ? `, Ziel: ${c.zielVerteilung}` : ''}. Stärkste Woche ab ${D.short(best.m)} mit ${hh(best.w.ist.ride || 0)}. Längste Fahrt: ${hh(lang.sec)} am ${D.short(lang.date)}, ${T.ort(lang).toLowerCase()}.${c.zielLang ? ' ' + c.zielLang : ''}`,
            legend: T.legend([...cs.map((q, i) => [q, nm[i]]), ['var(--ink)', 'geplant', 'o']]),
            tab: T.table(
              ['Woche ab', 'Rad', 'geplant', 'TSS', 'locker', 'mittel', 'hart', 'längste Fahrt'],
              Z.slice()
                .reverse()
                .map(x => [
                  D.short(x.m),
                  hh(x.w.ist.ride || 0),
                  x.plan ? nf(x.plan, 1) + ' h' : '–',
                  nf(x.w.tR),
                  ...x.q.slice(0, 3).map(v => (v ? hm(v) : '–')),
                  x.lang ? hm(x.lang.sec) : '–'
                ])
            )
          }
        )
      );
      jobs.push(() =>
        T.weekBars(T.$('#c-vol'), {
          h: 240,
          label: 'Radstunden pro Woche nach Intensität',
          fmt: std,
          cols: cs,
          names: nm,
          rows: Z.map(x => ({
            x: x.m,
            v: x.q.slice(0, k).map(v => v / 3600),
            plan: x.plan,
            note: x.b ? x.b.b.name + (x.b.w ? ': ' + x.b.w.t : '') : ''
          }))
        })
      );
    }
    // Leistungskurve je Block (draußen auf Trainerwerte umgerechnet)
    const BD = [5, 15, 30, 60, 120, 300, 480, 600, 1200, 1800, 3600],
      lab = ['5 s', '15 s', '30 s', '1 min', '2 min', '5 min', '8 min', '10 min', '20 min', '30 min', '60 min'],
      ax = ['5 s', '15', '30 s', '1 min', '2', '5', '8', '10', '20', '30', '60 min'],
      axs = ['5 s', '', '30 s', '', '2 min', '', '8 min', '', '20 min', '', '60 min'],
      of = T.outF(c);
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
          'In Indoor-Watt',
          {
            info: `Beste Durchschnittsleistung je Dauer und Block. Fahrten draußen sind durch ${nf(of, 2)} geteilt, damit sie zu den Indoor-Watt passen. Lange Dauern sind oft Trainingsvorgaben, keine Maximaltests.`,
            legend: T.legend(cur.map((x, i) => [cs[i], x.b.name, 'l'])),
            tab: T.table(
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
    return h;
  }
  const mitOrt = a => [a.name, T.ort(a)].filter(Boolean).join(' · ');
  const fahrten = from => T.acts().filter(a => a.sport === 'ride' && a.date >= from && !a.cm);
  function entkopplung(from) {
    const t = D.today(),
      E = fahrten(from).filter(a => a.dec != null),
      h = [];
    if (E.length >= 3) {
      const g = E.filter(a => a.dec < 5).length;
      h.push(
        fig('c-dec', `Entkopplung in ${g} von ${E.length} Fahrten unter 5 %`, 'Große Punkte: über 2 Stunden', {
          info: 'Wie stark der Puls im gleichmäßigen Teil gegenüber der Leistung wegläuft, nur aus gültigen Pulsdaten. Unter 5 % gilt die Grundlage für diese Dauer als stabil.',
          tab: T.table(
            ['Datum', 'Einheit', 'Wo', 'Gewertete Minuten', 'Entkopplung'],
            E.slice()
              .reverse()
              .map(x => [D.mid(x.date), x.name, T.ort(x), x.decMin, nf(x.dec, 1) + ' %'])
          )
        })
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
              pts: E.filter(a => a.decMin >= 110).map(x => [x.date, x.dec, mitOrt(x)]),
              dots: 1,
              r: 7,
              line: false
            },
            {
              n: 'bis 2 h',
              c: 'color-mix(in oklab,var(--ride) 55%,var(--paper))',
              pts: E.filter(a => a.decMin < 110).map(x => [x.date, x.dec, mitOrt(x)]),
              dots: 1,
              r: 4.5,
              line: false
            }
          ]
        })
      );
    }
    return h;
  }
  // Indoor und Outdoor nebeneinander: Umfang je Woche und was die Fahrten auszeichnet. Watt wie gemessen, nicht umgerechnet
  const orte = from => [1, 0].map(o => fahrten(from).filter(a => T.drin(a) === o)),
    dauer = l => T.sum(l, a => a.sec),
    ortText = from => {
      const [drin, aus] = orte(from).map(dauer);
      return drin + aus ? `${nf((drin / (drin + aus)) * 100)}\u00a0% der Radzeit indoor` : 'Zeit, Leistung und Puls im Vergleich';
    };
  function drinDraussen(from) {
    const t = D.today(),
      G = orte(from),
      sec = dauer;
    if (!G.flat().length) return [];
    const cs = ['color-mix(in oklab,var(--ride) 40%,var(--paper))', 'color-mix(in oklab,var(--ride) 80%,var(--ink))'],
      mit = (k, f) => l => {
        const x = l.filter(a => a[k] != null);
        return x.length ? `${f(med(x.map(a => a[k])))} (${nf(x.length)})` : '–';
      },
      best = d => l => {
        const x = l.filter(a => a.best && a.best[d]);
        return x.length ? nf(Math.max(...x.map(a => a.best[d]))) + '\u00a0W' : '–';
      },
      zeilen = [
        ['Fahrten', l => nf(l.length)],
        ['Zeit', l => hh(sec(l))],
        ['Dauer im Schnitt', l => (l.length ? hm(sec(l) / l.length) : '–')],
        ['FTP heute', (l, o) => nf(T.ftpAt(S.cfg, t, o)) + '\u00a0W'],
        ['NP, Median', mit('np', v => nf(v) + '\u00a0W')],
        ['Beste 5 Minuten', best(300)],
        ['Beste 20 Minuten', best(1200)],
        ['Puls bei 150 W, Median', mit('hr150', v => nf(v) + '\u00a0bpm')],
        ['Entkopplung, Median', mit('dec', v => nf(v, 1) + '\u00a0%')]
      ],
      W = weeks(from, t).map(m => ({ x: m, v: G.map(l => sec(l.filter(a => a.date >= m && a.date <= D.add(m, 6))) / 3600) }));
    jobs.push(() =>
      T.weekBars(T.$('#c-ort'), {
        h: 240,
        label: 'Radstunden pro Woche, indoor und outdoor',
        fmt: std,
        cols: cs,
        names: ['indoor', 'outdoor'],
        rows: W
      })
    );
    return [
      fig('c-ort', 'Radstunden pro Woche', '', {
        legend: T.legend([
          [cs[0], 'indoor'],
          [cs[1], 'outdoor']
        ])
      }),
      `<figure class="fig"><h3>Im Vergleich</h3><p class="muted sm">Watt wie gemessen, in Klammern die Zahl der Fahrten</p>${T.table(
        ['', 'Indoor', 'Outdoor'],
        zeilen.map(([n, f]) => [n, f(G[0], true), f(G[1], false)])
      )}${T.mehr(`Draußen zeigen deine Pedale andere Watt als der Trainer, dafür gibt es die eigene FTP. Der gleiche Puls gehört deshalb nicht zur gleichen Wattzahl. Wetter, Verkehr und Höhenmeter kommen dazu.`)}</figure>`
    ];
  }
  /* ---------- FTP halten und VO2max ---------- */
  const vo2 = x => (x.voll ? `etwa ${nf(x.lo)} bis ${nf(x.hi)}` : `mindestens ${nf(x.lo)}`),
    stand = () => T.L.stand(T.acts(), S.cfg, T.tests(), D.today()),
    standText = s =>
      [s.halten && `FTP ${nf(s.halten.s / 60)} min am Stück gehalten`, s.vo2 && `VO2max ${vo2(s.vo2)}`].filter(Boolean).join(', ');
  // jetzt: das Beste der letzten 12 Wochen. Die Bilder zeigen den gewählten Zeitraum
  function koennen(from, jetzt) {
    const t = D.today(),
      A = fahrten(from),
      { n, l } = T.L.gehalten(A, S.cfg),
      H = jetzt.halten,
      F = T.L.fuenf(A, S.cfg, T.tests()),
      V = T.L.vo2Verlauf(F, from, t),
      x = jetzt.vo2,
      h = [
        fig(
          'c-halten',
          H ? `FTP ${nf(H.s / 60)} min am Stück gehalten` : 'Zuletzt kein Stück ab 10 min an der FTP',
          H
            ? `Am ${D.short(H.a.date)} mit ${nf(H.w)} W, ${T.ort(H.a).toLowerCase()}. ${nf(l.length)} von ${nf(n)} Fahrten hatten so ein Stück`
            : 'In den letzten 12 Wochen lagen alle Blöcke darunter',
          {
            plot: l.length > 0,
            info: 'Je Fahrt zählt das längste Stück ab 10 min mit mindestens 97 % der FTP, die an dem Tag dort galt. So viel kannst du sicher, deine Grenze liegt höher: Die siehst du erst, wenn du einmal an der FTP fährst, bis nichts mehr geht. In einer Studie hielten Freizeitfahrer ihre FTP im Mittel 35 min, Profis 51 min (Sitko 2022).',
            tab: l.length
              ? T.table(
                  ['Einheit', 'Wo', 'Am Stück', 'Leistung', '% der FTP'],
                  l
                    .slice()
                    .reverse()
                    .map(y => [T.ANA.dayBtn(y.a), T.ort(y.a), hm(y.s), nf(y.w) + '\u00a0W', nf(y.p * 100) + '\u00a0%'])
                )
              : ''
          }
        )
      ];
    if (l.length)
      jobs.push(() =>
        T.timeChart(T.$('#c-halten'), {
          ...{ h: 220, left: 54, x0: from, x1: t, y0: 0, y1: Math.max(40, ...l.map(y => y.s / 60)) * 1.1 },
          fmt: v => nf(v) + ' min',
          label: 'Längstes Stück an der FTP je Fahrt',
          refs: [{ y: 35, t: 'Freizeitfahrer im Mittel: 35 min' }],
          series: [
            {
              ...{ n: 'an der FTP', c: col('ride'), dots: 1, r: 5.5, line: false },
              pts: l.map(y => [y.a.date, y.s / 60, `${nf(y.w)} W, ${mitOrt(y.a)}`])
            }
          ]
        })
      );
    if (!x) return h;
    h.push(
      fig(
        'c-vo2',
        `VO2max ${vo2(x)}`,
        `ml/min/kg, geschätzt aus ${nf(x.w)} W über 5 Minuten am ${D.short(x.a.date)}${x.voll ? '' : '. Mehr zeigt ein Test mit vollem Einsatz'}`,
        {
          plot: V.length > 1,
          info: `Rechnung: 16,6 + 8,87 × W/kg aus den besten 5 Minuten (Sitko 2022, 46 Radfahrer). Eine Nachprüfung im Labor maß im Mittel 6,7 mehr, bei Einzelnen bis 4 weniger oder 17 mehr (Borszcz 2024). Die Zahl ist also grob. Aussagekräftiger ist der Verlauf, denn er rechnet immer gleich. Ein Punkt steht für den besten Wert aus vier Wochen, die Fläche für die Spanne. „Mindestens“ steht da, wenn die 5 Minuten eher ein Trainingsblock waren als ein Test. Outdoor-Watt sind auf Indoor umgerechnet.`,
          tab: T.table(
            ['Einheit', 'VO2max', 'Beste 5 Minuten', 'W/kg', 'Gewicht', 'Wo'],
            V.slice()
              .reverse()
              .map(y => [
                T.ANA.dayBtn(y.a),
                y.voll ? `${nf(y.lo)}–${nf(y.hi)}` : `ab ${nf(y.lo)}`,
                nf(y.w) + '\u00a0W',
                nf(y.x, 2),
                kg(y.kg),
                T.ort(y.a)
              ])
          )
        }
      )
    );
    if (V.length > 1)
      jobs.push(() =>
        T.timeChart(T.$('#c-vo2'), {
          ...{ h: 220, x0: from, x1: t, label: 'Geschätzte VO2max' },
          bands: [{ c: col('ride'), lo: V.map(y => [y.a.date, y.lo]), hi: V.map(y => [y.a.date, y.hi]) }],
          series: [
            {
              ...{ n: 'mindestens', c: col('ride'), dots: 1, r: 4.5 },
              pts: V.map(y => [y.a.date, y.lo, `${nf(y.w)} W über 5 min${y.voll ? ', voller Einsatz' : ''}`])
            }
          ]
        })
      );
    return h;
  }
  /* ---------- Laufen und Schwimmen ---------- */
  T.schmerzfrei = a => T.laufWeh(a, T.days());
  // Wie weit es bis zur Bedingung eines Termins ist, zum Beispiel 4 Wochen lang 3 Läufe ab 30 min
  const laufZiel = function (e) {
    if (!Array.isArray(e.lauf) || e.lauf.length !== 3 || !e.lauf.every(x => x > 0))
      return `<p class="cond" style="margin:0 0 22px;max-width:78ch">${ic('flag')}<span>${esc(e.name)} am ${esc(D.mid(e.date))}. Bedingung: ${esc(e.info)}</span></p>`;
    const z = T.laufZiel(T.acts(), T.days(), e.lauf.map(Number), D.today()),
      j = z.jetzt;
    return `<div class="panel lziel"><h3>${nf(z.da)} von ${nf(z.wochen)} Wochen schmerzfrei gelaufen</h3><p class="muted sm">${esc(e.name)} am ${esc(D.mid(e.date))}</p>
  <div class="stufen" aria-hidden="true">${Array.from({ length: Math.min(12, z.wochen) }, (_, i) => `<i${i < z.da ? ' class="ok"' : ''}></i>`).join('')}</div>
  <p>${j.weh ? 'Diese Woche hatte ein Lauf Schmerzen, deshalb zählt es wieder von vorn.' : `Diese Woche ${nf(j.gut)} von ${nf(z.n)} Läufen ab ${nf(z.min)} min.`}${j.warten ? ` ${j.warten === 1 ? 'Einer wartet' : `${nf(j.warten)} warten`} noch auf deine Angabe zu Schmerzen am Tag danach.` : ''}</p>${e.info ? T.mehr(e.info) : ''}</div>`;
  };
  const zielLauf = () => {
    const e = T.events().find(e => e.bereich === 'run' && !e.done);
    return e ? laufZiel(e) : '';
  };
  const laeufe = from => T.acts().filter(a => a.sport === 'run' && a.date >= from);
  function run(from, E) {
    const A = laeufe(from);
    if (!A.length) return [];
    const strecke = T.B.laufKm,
      ART = { 1: ['keine', 'var(--good)', ''], 0: ['ja', 'var(--bad)', '!'] },
      art = a => ART[T.schmerzfrei(a)] || ['keine Angabe', 'var(--run)', ''],
      gut = A.filter(a => T.schmerzfrei(a) === 1),
      zuletzt = gut[gut.length - 1],
      P = T.B.laufPause(E),
      tage = n => `${nf(n, n % 1 ? 1 : 0)} ${n === 1 ? 'Tag' : 'Tage'}`;
    jobs.push(() =>
      T.timeChart(T.$('#c-run'), {
        h: 240,
        left: 50,
        y0: 0,
        fmt: v => nf(v, v % 1 ? 1 : 0) + ' km',
        label: 'Strecke je Lauf',
        series: [
          {
            n: 'Schmerzen',
            c: col('run'),
            pts: A.filter(strecke).map(a => [a.date, strecke(a), ...art(a)]),
            dots: 1,
            r: 7,
            line: false
          }
        ]
      })
    );
    return [
      fig(
        'c-run',
        `${nf(gut.length)} von ${nf(A.length)} Läufen ohne Schmerzen${zuletzt ? `, zuletzt am ${D.short(zuletzt.date)}` : ''}`,
        P.mit == null
          ? 'Strecke je Lauf'
          : `Pause davor: ${tage(P.ohne)} bei Läufen ohne Schmerzen, ${tage(P.mit)} bei denen mit. ${T.ANA.sicher(P.p, P.n)}`,
        {
          wide: 1,
          legend: T.legend([
            ['var(--good)', 'ohne Schmerzen'],
            ['var(--bad)', 'mit Schmerzen (!)'],
            ['var(--run)', 'keine Angabe']
          ]),
          info: `Ob etwas wehgetan hat, sagt dein Tages-Check vom selben und vom nächsten Tag. Ohne Angabe liest die App deine Notiz.${P.mit == null ? '' : ' Die Pause ist der mittlere Wert aus allen Läufen, nicht nur aus diesem Zeitraum. Ein Zusammenhang ist noch keine Ursache.'}`,
          tab: T.table(
            ['Lauf', 'Strecke', 'Zeit', 'Tempo', 'Pause davor', 'Schmerzen'],
            A.slice()
              .reverse()
              .map(a => [
                T.ANA.dayBtn(a),
                strecke(a) ? nf(strecke(a), 1) + ' km' : '–',
                hm(a.sec),
                a.km ? T.ms(a.sec / a.km) + ' /km' : '–',
                P.tage.has(a.id) ? tage(P.tage.get(a.id)) : '–',
                art(a)[0]
              ])
          )
        }
      )
    ];
  }
  T.keinSchwimmen = () =>
    `<div class="empty"><h2>Noch keine Schwimmeinheit</h2><p style="margin-top:8px">Sobald eine Schwimmeinheit aufgezeichnet oder eingetragen ist, stehen hier Strecke, Tempo pro 100 m und Wochenmeter. Planen kannst du schon jetzt: Im Kalender „Einheit“ wählen und die Sportart auf Schwimmen stellen.</p><div class="row" style="margin-top:16px"><button type="button" class="btn" data-a="new" data-d="${D.today()}" data-s="swim">${ic('plus', 's')}Schwimmeinheit planen</button></div></div>`;
  function swim(from) {
    const A = T.acts().filter(a => a.sport === 'swim' && a.date >= from);
    if (!A.length) return [];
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
    return [
      fig(
        'c-sw',
        `${nf(
          T.sum(P, a => a.km),
          1
        )} km in ${P.length} ${P.length === 1 ? 'Einheit' : 'Einheiten'}`,
        'Strecke je Einheit'
      ),
      b &&
        fig('c-sp', `Schnellstes Tempo: ${T.ms(b.sec / b.km / 10)} pro 100 m`, 'Schnitt mit Pausen, niedriger ist schneller', {
          tab: T.table(
            ['Einheit', 'Strecke', 'Zeit', 'Pro 100 m'],
            P.slice()
              .reverse()
              .map(a => [T.ANA.dayBtn(a), nf(a.km * 1000) + ' m', hm(a.sec), T.ms(a.sec / a.km / 10)])
          )
        })
    ];
  }

  /* ---------- Seite ---------- */
  // Je Sportart: nach (steht unter den Kacheln), kopf (Text oder Kasten über den Bildern), haupt (die wichtigsten Bilder), leer (statt
  // der Bilder, wenn es keine gibt), themen [Kürzel, Name, was darin steht, Inhalt]. Der Inhalt wird erst beim Aufklappen gerechnet
  const gab = (E, s) => E.acts.some(a => a.sport === s),
    rad = E => gab(E, 'ride'),
    // Ohne Einheit im Zeitraum. Gab es früher schon welche, ist das nicht der Anfang
    ohne = (E, s, anfang) => (gab(E, s) ? none(`In diesem Zeitraum gibt es keine Einheit. Wähle oben „${R.all[0]}“.`) : anfang);
  const SEITE = {
    alle: (E, Z) => ({
      nach: T.ANA.hinweise(),
      haupt: alle(Z.from),
      leer: none('In diesem Zeitraum gibt es kein Training.'),
      themen: [
        T.ANA.planTreue(E),
        ['gewicht', messungen(Z.from, 'fett').length ? 'Gewicht und Körperfett' : 'Gewicht', gewichtText(Z.from), () => gewicht(Z.from)],
        E.acts.length && ['einfluss', 'Zusammenhänge', 'Womit hängen schwere Beine und Schlaf zusammen?', () => T.ANA.bezug(E, T.B.TAG)],
        T.ANA.notizen()
      ]
    }),
    ride: (E, Z) => ({
      kopf: rad(E) ? '' : none('Noch keine Radeinheit.'),
      haupt: ride(Z.from),
      themen: rad(E) && [
        (s => (s.halten || s.vo2) && ['koennen', 'FTP halten und VO2max', standText(s), () => koennen(Z.from, s)])(stand()),
        ['ort', 'Indoor und Outdoor', ortText(Z.from), () => drinDraussen(Z.from)],
        ['puls', 'Puls und Ausdauer', 'Puls bei gleicher Leistung, Entkopplung, Pulsdaten', () => T.ANA.puls(E, Z, entkopplung(Z.from))],
        ['einheiten', 'Schlüsseleinheiten und Verpflegung', 'Was gelungen ist und was du dabei vertragen hast', () => T.ANA.einheiten(E)],
        ['einfluss', 'Zusammenhänge', 'Womit hängen Beine, Puls und Kadenz zusammen?', () => T.ANA.bezug(E)],
        T.ANA.block()
      ]
    }),
    gym: (E, Z) => T.progKraft(Z, jobs),
    run: (E, Z) => ({
      kopf: zielLauf(),
      haupt: run(Z.from, E),
      leer: ohne(
        E,
        'run',
        none('Noch kein Lauf. Sobald einer aufgezeichnet oder eingetragen ist, stehen hier Strecke, Pausen und Schmerzen.')
      )
    }),
    swim: (E, Z) => ({ haupt: swim(Z.from), leer: ohne(E, 'swim', T.keinSchwimmen()) })
  };
  const figs = l => (Array.isArray(l) ? `<div class="figs">${l.filter(Boolean).join('')}</div>` : l);
  T.viewProg = function (el) {
    const sp = T.sport(),
      Z = zeitraum(),
      E = T.env(),
      auf = T.ui.auf || {};
    jobs.length = 0;
    const s = SEITE[sp](E, Z),
      da = s.haupt.filter(Boolean),
      thema = ([k, name, kurz, inhalt]) => {
        const id = sp + '-' + k,
          x = auf[id] && inhalt();
        return `<section class="thema" id="th-${id}"><h2><button type="button" data-a="thema" data-n="${id}" aria-expanded="${!!auf[id]}"><span>${name}<small>${esc(kurz)}</small></span>${ic('right')}</button></h2>${
          auf[id]
            ? `<div class="inhalt">${(Array.isArray(x) ? x.some(Boolean) : x) ? figs(x) : none('Dafür gibt es noch zu wenig Daten.')}</div>`
            : ''
        }</section>`;
      },
      themen = (s.themen || []).filter(Boolean);
    el.innerHTML = `<section class="band"><h1>Fortschritt</h1><div class="row ana" style="margin-top:16px">${seg(
      'Sportart',
      'sport',
      ['alle', ...T.SPORT.filter(T.an)].map(k => [k, k === 'alle' ? 'Alle' : T.SP[k], k === sp])
    )}${seg(
      'Zeitraum',
      'range',
      Object.keys(R).map(k => [k, R[k][0], k === wahl()])
    )}</div></section>${T.ANA.kacheln(E, Z, sp)}${s.nach || ''}<section class="band">${s.kopf || ''}${da.length ? figs(da) : s.leer || ''}</section>${
      themen.length ? `<section class="band themen">${themen.map(thema).join('')}</section>` : ''
    }`;
    for (const j of jobs) j();
    jobs.length = 0;
  };
  T.ACT.thema = b => {
    const k = b.dataset.n,
      y = window.scrollY;
    T.go({ auf: { ...T.ui.auf, [k]: !(T.ui.auf || {})[k] } }, true);
    window.scrollTo(0, y);
  };
  // Von einer anderen Seite direkt in ein Thema, mehr: was sonst noch gewählt sein soll
  T.zuThema = (sport, k, mehr) => {
    T.go({ view: 'fortschritt', sport, auf: { ...T.ui.auf, [`${sport}-${k}`]: true }, ...mehr });
    const f = T.$(`#th-${sport}-${k}`);
    if (f) f.scrollIntoView({ block: 'start' });
  };
  T.ACT.zuthema = b => T.zuThema(b.dataset.s, b.dataset.n);
  Object.assign(T, { med, sign });
})();
