/* Analyse: alle Sportarten zusammen, Kraft, Laufen und Schwimmen. Das Rad steht in analyse.js */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    B = T.B,
    K = T.K,
    A = T.ANA,
    esc = T.esc,
    nf = T.nf,
    fig = T.fig,
    { JETZT, DAVOR } = A;
  const inR = (l, r) => l.filter(a => a.date >= r[0] && a.date <= r[1]);
  const viele = (n, eins, mehr) => `${nf(n)} ${n === 1 ? eins : mehr}`;
  const figs = (l, weich) =>
    l.filter(Boolean).length
      ? `<section class="band"${weich ? ' style="background:var(--soft)"' : ''}><div class="figs">${l.filter(Boolean).join('')}</div></section>`
      : '';
  // Je Zeile zwei Balken, oben davor, unten jetzt. l: [Name, davor, jetzt], f: Zahl als Text
  const paare = (l, f) => {
    const max = Math.max(...l.flatMap(x => [x[1], x[2]])) || 1,
      balken = (v, c) => `<i style="width:${(v / max) * 100}%;background:${c}"></i>`;
    return `<ul class="muskeln breit">${l
      .map(
        ([n, a, b]) =>
          `<li><span>${esc(n)}</span><span class="spur zwei" aria-hidden="true">${balken(a, DAVOR)}${balken(b, JETZT)}</span><strong class="num">${f(b)}<small class="muted"> statt ${f(a)}</small></strong></li>`
      )
      .join('')}</ul>`;
  };

  /* ---------- Alle ---------- */
  A.alle = function (E, R) {
    const acts = E.acts.filter(a => !a.cm),
      std = (s, r) =>
        T.sum(
          inR(acts, r).filter(a => a.sport === s),
          a => a.sec
        ) /
        3600 /
        R.w,
      l = Object.keys(T.SP)
        .map(s => [T.SP[s], std(s, R.davor), std(s, R.jetzt)])
        .filter(x => Math.max(x[1], x[2]) >= 0.05),
      mehr = l.slice().sort((a, b) => Math.abs(b[2] - b[1]) - Math.abs(a[2] - a[1]))[0],
      d = mehr ? mehr[2] - mehr[1] : 0;
    return `${A.kacheln(E, R, 'alle')}${A.hinweise()}${figs([
      l.length &&
        fig(
          '',
          Math.abs(d) < 0.25
            ? 'Zeit je Sportart fast unverändert'
            : `${mehr[0]}: ${nf(Math.abs(d), 1)} h pro Woche ${d > 0 ? 'mehr' : 'weniger'} als davor`,
          `Stunden pro Woche aus ${viele(inR(acts, [R.davor[0], R.jetzt[1]]).length, 'Einheit', 'Einheiten')}`,
          { plot: false, legend: A.zeiten(R), body: paare(l, v => nf(v, 1)), info: 'Alltagsfahrten zählen nicht mit.' }
        ),
      A.planTreue(E)
    ])}${A.bezug(E, B.TAG)}${A.claude()}`;
  };

  /* ---------- Kraft ---------- */
  const WDH = [
    ['1–5 Wdh.', 1, 5],
    ['6–8 Wdh.', 6, 8],
    ['9–12 Wdh.', 9, 12],
    ['ab 13 Wdh.', 13, 999]
  ];
  function entwicklung(l, R) {
    const namen = K.namen(T.gymPlans()),
      alle = K.reihen(K.verlauf(l, namen)).map(r => ({ n: r.n, l: r.l, t: K.trend(r.l) })),
      da = alle.filter(x => x.t),
      kg = da.filter(x => x.t.m === 'kg' && x.t.gut).sort((a, b) => b.t.p - a.t.p),
      gut = da.filter(x => x.t.gut > 0).length,
      max = Math.max(5, ...kg.map(x => Math.abs(x.t.p)));
    if (!da.length)
      return fig('', 'Entwicklung je Übung: noch zu wenig Trainings', `Es braucht dieselbe Übung viermal in ${2 * R.w} Wochen.`, {
        plot: false
      });
    return fig(
      '',
      `${gut} von ${viele(da.length, 'Übung', 'Übungen')} stärker geworden`,
      `Letzte ${2 * R.w} Wochen, ${nf(da.filter(x => !x.t.gut).length)} gehalten, ${nf(da.filter(x => x.t.gut < 0).length)} schwächer`,
      {
        plot: false,
        body: kg.length
          ? `<ul class="muskeln breit gym">${kg
              .map(
                x =>
                  `<li><button type="button" class="lnk" data-a="uebzeigen" data-n="${esc(x.n)}">${esc(x.n)}</button><span class="spur mitte" aria-hidden="true"><i class="${x.t.p < 0 ? 'minus' : ''}" style="width:${(Math.abs(x.t.p) / max) * 50}%"></i></span><strong class="num">${esc(x.t.t)}</strong></li>`
              )
              .join('')}</ul>`
          : '',
        info: 'Die Balken zeigen das geschätzte Maximum für eine Wiederholung. Verglichen wird der Schnitt der ersten mit dem der letzten Trainings, je höchstens drei. Unter 3 % gilt als gehalten. Bewusst leichte Trainings zählen nicht. Gehaltene Übungen und solche ohne Gewicht stehen nur in der Tabelle.',
        tab: T.table(
          ['Übung', 'Entwicklung', 'Trainings'],
          alle.map(x => [x.n, x.t ? x.t.t : 'zu wenig Daten', x.l.length])
        )
      }
    );
  }
  A.gym = function (E, R) {
    const l = T.gymActs().filter(a => a.date <= R.jetzt[1]),
      davor = inR(l, R.davor),
      jetzt = inR(l, R.jetzt);
    if (!l.length) return `<section class="band">${T.keinKraft()}</section>`;
    const M = [davor, jetzt].map(x => K.muskeln(x).je),
      mus = Object.keys(K.GRUPPEN)
        .map(k => [K.GRUPPEN[k], M[0][k] / R.w, M[1][k] / R.w])
        .filter(x => x[1] || x[2])
        .sort((a, b) => b[2] - a[2]),
      // Sätze nach Wiederholungen, ohne Übungen auf Zeit
      wdh = x =>
        [...K.verlauf(x, K.namen(T.gymPlans()), true).values()]
          .flat()
          .filter(y => !K.zeit(y.n))
          .flatMap(y => y.s.map(s => s[1]))
          .filter(r => r > 0),
      W = [davor, jetzt].map(wdh),
      anteil = (w, a, b) => (w.length ? (w.filter(r => r >= a && r <= b).length / w.length) * 100 : 0),
      wd = WDH.map(([n, a, b]) => [n, anteil(W[0], a, b), anteil(W[1], a, b)]),
      viel = wd.reduce((m, x) => (x[2] > m[2] ? x : m), wd[0]),
      q = B.pair(E, 'uk', 'legs', null, B.TAG);
    if (q && q.r != null) A.plot('a-uk', el => A.scatter(el, q));
    return `${A.kacheln(E, R, 'gym')}${figs([
      entwicklung(inR(l, [R.davor[0], R.jetzt[1]]), R),
      mus.length &&
        fig('', `Am meisten Sätze: ${mus[0][0]}, ${nf(mus[0][2], 1)} pro Woche`, 'Sätze pro Woche je Muskelgruppe', {
          plot: false,
          legend: A.zeiten(R),
          body: paare(mus, v => nf(v, 1)),
          info: 'Der Hauptmuskel einer Übung zählt ganz, ein Hilfsmuskel halb. 10 Sätze pro Woche sind ein üblicher Richtwert zum Aufbauen, zum Halten reicht deutlich weniger.'
        }),
      W[1].length &&
        fig(
          '',
          `${nf(viel[2])} % deiner Sätze mit ${viel[0].replace(' Wdh.', '').replace('–', '\u2060–\u2060')} Wiederholungen`,
          `${nf(W[0].length)} Sätze davor, ${nf(W[1].length)} jetzt`,
          {
            plot: false,
            legend: A.zeiten(R),
            body: paare(wd, v => nf(v) + '\u00a0%'),
            info: 'Schwere Sätze mit wenigen Wiederholungen bringen vor allem Maximalkraft. Muskeln wachsen in allen Bereichen, solange der Satz anstrengend ist.'
          }
        ),
      fig('a-uk', q.r != null && Math.abs(q.r) >= 0.3 ? B.say(q) : 'Beintraining und die Beine am Tag danach', A.satz(q), {
        plot: q.r != null,
        info: 'Aus allen Tagen mit Tages-Check. Ein Zusammenhang ist noch keine Ursache.'
      }),
      A.planTreue(E, 'gym')
    ])}`;
  };
  T.ACT.uebzeigen = b => {
    T.go({ view: 'fortschritt', sport: 'gym', ex: b.dataset.n });
    const c = T.$('#c-ex');
    if (c) c.closest('figure').scrollIntoView({ block: 'start' });
  };

  /* ---------- Laufen ---------- */
  A.run = function (E, R) {
    const alle = E.acts.filter(a => a.sport === 'run' && a.date <= R.jetzt[1]);
    if (!alle.length)
      return '<section class="band"><div class="empty"><h2>Noch kein Lauf</h2><p style="margin-top:8px">Sobald ein Lauf aufgezeichnet oder eingetragen ist, stehen hier Umfang, Pausen und Schmerzen.</p></div></section>';
    const ART = [
        ['ohne Schmerzen', 'var(--good)'],
        ['mit Schmerzen (!)', 'var(--bad)'],
        ['keine Angabe', 'var(--run)']
      ],
      art = a => [1, 0, null].indexOf(T.schmerzfrei(a)),
      L = alle.map((a, i) => ({ a, k: art(a), km: B.laufKm(a), pause: i ? D.diff(alle[i - 1].date, a.date) : null })),
      P = L.filter(x => x.pause != null),
      ohne = P.filter(x => x.k === 0).map(x => x.pause),
      mit = P.filter(x => x.k === 1).map(x => x.pause),
      klar = ohne.length > 2 && mit.length > 2,
      pts = P.filter(x => x.km),
      leg = T.legend(ART.map(([n, c]) => [c, n])),
      o = [];
    const M = [];
    for (let m = D.mon(R.davor[0]); m <= R.jetzt[1]; m = D.add(m, 7)) M.push(m);
    const n = [R.davor, R.jetzt].map(r => inR(alle, r).length);
    if (n[0] + n[1]) {
      o.push(
        fig('a-lw', `${viele(n[1], 'Lauf', 'Läufe')} in ${R.w} Wochen, davor ${nf(n[0])}`, 'Läufe je Woche', {
          legend: leg,
          info: 'Ob etwas wehgetan hat, sagt dein Tages-Check vom selben und vom nächsten Tag. Ohne Angabe liest die App deine Notiz.'
        })
      );
      A.plot('a-lw', el =>
        T.weekBars(el, {
          h: 220,
          label: 'Läufe je Woche',
          fmt: v => (v % 1 ? '' : nf(v)),
          cols: ART.map(x => x[1]),
          names: ART.map(x => x[0]),
          rows: M.map(m => ({ x: m, v: ART.map((_, k) => L.filter(x => x.k === k && D.mon(x.a.date) === m).length) }))
        })
      );
    }
    if (pts.length > 2) {
      o.push(
        fig(
          'a-lp',
          klar
            ? `Läufe ohne Schmerzen nach ${nf(B.med(ohne))} Tagen Pause, mit Schmerzen nach ${nf(B.med(mit))}`
            : 'Pause und Strecke je Lauf',
          klar
            ? `${ohne.length} ohne, ${mit.length} mit Schmerzen. ${A.sicher(B.pDiff(ohne, mit, B.med), ohne.length + mit.length)}`
            : `${viele(pts.length, 'Lauf', 'Läufe')}, für einen Vergleich braucht es je 3 mit und ohne Schmerzen`,
          {
            legend: leg,
            info: 'Alle Läufe, nicht nur die im gewählten Zeitraum. Die Pause zählt ab dem Lauf davor, der Vergleich nimmt den mittleren Wert. Ein Zusammenhang ist noch keine Ursache.',
            tab: T.table(
              ['Lauf', 'Pause davor', 'Strecke', 'Schmerzen'],
              P.slice()
                .reverse()
                .map(x => [
                  A.dayBtn(x.a.date),
                  viele(x.pause, 'Tag', 'Tage'),
                  x.km ? nf(x.km, 1) + ' km' : '–',
                  ['keine', 'ja', 'keine Angabe'][x.k]
                ])
            )
          }
        )
      );
      A.plot('a-lp', el =>
        T.dotChart(el, {
          h: 260,
          x0: 0,
          x1: Math.max(7, ...pts.map(x => x.pause)) * 1.06,
          y0: 0,
          y1: Math.max(...pts.map(x => x.km)) * 1.2,
          xn: 'Tage seit dem letzten Lauf',
          yn: 'Strecke (km)',
          label: 'Strecke gegen Pause vor dem Lauf',
          pts: pts.map(x => ({
            x: x.pause,
            y: x.km,
            c: ART[x.k][1],
            lab: x.k === 1 ? '!' : '',
            t: `${D.day(x.a.date)} ${x.a.name || ''}`.trim(),
            rows: [
              [ART[x.k][1], ART[x.k][0].replace(' (!)', ''), ''],
              ['', nf(x.km, 1) + ' km', 'Strecke'],
              ['', viele(x.pause, 'Tag', 'Tage'), 'Pause davor']
            ]
          }))
        })
      );
    }
    return A.kacheln(E, R, 'run') + figs([...o, A.planTreue(E, 'run')]);
  };

  /* ---------- Schwimmen ---------- */
  A.swim = function (E, R) {
    const alle = E.acts.filter(a => a.sport === 'swim' && a.date <= R.jetzt[1]),
      P = alle.filter(a => a.km > 0.05),
      f = a => (a.date >= R.jetzt[0] ? JETZT : DAVOR),
      tempo = a => a.sec / a.km / 10;
    if (!alle.length) return `<section class="band">${T.keinSchwimmen()}</section>`;
    const o = [];
    if (P.length > 2) {
      const xs = P.map(a => a.km * 1000),
        ys = P.map(tempo),
        q = B.corr(B.rank(xs), B.rank(ys)),
        klar = P.length > 7 && Math.abs(q) >= 0.3;
      o.push(
        fig(
          'a-st',
          klar ? `Je länger die Strecke, desto ${q > 0 ? 'langsamer' : 'schneller'} pro 100 m` : 'Tempo und Strecke',
          `${nf(P.length)} Einheiten. ${klar ? A.sicher(B.pCorr(xs, ys), P.length) : P.length > 7 ? 'Kein erkennbarer Zusammenhang.' : 'Zu wenig Daten für einen Zusammenhang.'}`,
          {
            legend: T.legend([
              [DAVOR, 'früher'],
              [JETZT, `letzte ${R.w} Wochen`]
            ]),
            info: 'Durchschnittstempo je Einheit mit Pausen, niedriger ist schneller. Ein Zusammenhang ist noch keine Ursache.',
            tab: T.table(
              ['Tag', 'Strecke', 'Tempo pro 100 m'],
              P.slice()
                .reverse()
                .map(a => [A.dayBtn(a.date), nf(a.km * 1000) + ' m', T.ms(tempo(a))])
            )
          }
        )
      );
      A.plot('a-st', el =>
        T.dotChart(el, {
          h: 260,
          x0: Math.min(...xs) * 0.9,
          x1: Math.max(...xs) * 1.08,
          y0: Math.min(...ys) - 6,
          y1: Math.max(...ys) + 6,
          yf: T.ms,
          xn: 'Strecke (m)',
          yn: 'Tempo pro 100 m',
          label: 'Tempo gegen Strecke',
          pts: P.map(a => ({
            x: a.km * 1000,
            y: tempo(a),
            c: f(a),
            t: `${D.day(a.date)} ${a.name || ''}`.trim(),
            rows: [
              ['', T.ms(tempo(a)), 'pro 100 m'],
              ['', nf(a.km * 1000) + ' m', 'Strecke']
            ]
          }))
        })
      );
    }
    return A.kacheln(E, R, 'swim') + figs([...o, A.planTreue(E, 'swim')]);
  };
})();
