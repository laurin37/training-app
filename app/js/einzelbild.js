/* Analyse unter einer fertigen Einheit: Entkopplung, Blöcke oder Runden, ähnliche Einheiten. Gerechnet wird in einzel.js */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    S = T.S,
    Z = T.Z,
    esc = T.esc,
    nf = T.nf,
    plus = (x, d = 0) => (x > 0 ? '+' : '') + nf(x, d),
    tempo = (v, sport) => (v > 0 ? T.ms((sport === 'swim' ? 100 : 1000) / v) : '–');

  /* ---------- Entkopplung ---------- */
  const GRUND = {
    kurz: () => 'Dafür braucht es nach 10 min Einfahren mindestens 30 gleichmäßige Minuten.',
    ungleich: a => `Dafür war ${a.sport === 'run' ? 'das Tempo' : 'die Leistung'} zu ungleichmäßig.`,
    puls: a => `Zu wenig gültiger Puls: ${nf(a.hrq)} % der Einheit sind gewertet.`,
    gurt: () => 'Zu dieser Einheit gibt es keinen Puls.',
    daten: a => `Zu dieser Einheit gibt es ${a.sport === 'run' ? 'kein Tempo' : 'keine Leistung'} im Verlauf.`
  };
  const entk = function (el, a, tr) {
    const r = Z.entkopplung(a, tr, S.cfg);
    if (!r) return;
    const box = document.createElement('div'),
      id = 'ez-dec-' + a.id;
    el.append(box);
    if (r.grund) {
      box.innerHTML = T.fig(esc(id), 'Entkopplung nicht messbar', GRUND[r.grund](a), { plot: false });
      return;
    }
    const u = r.lauf ? 'Meter je Schlag' : 'Watt je Schlag',
      x = nf(r.dec, 1),
      werte = `${nf(r.a.ef, 2)} → ${nf(r.b.ef, 2)} ${u} in ${nf(r.min)} min`;
    box.innerHTML = T.fig(
      esc(id),
      r.grob ? `Entkopplung etwa ${x} %` : `Entkopplung ${x} %: ${r.dec < 5 ? 'stabil' : r.dec < 8 ? 'leichte Drift' : 'deutliche Drift'}`,
      r.grob
        ? `${werte}. Nur ein Anhaltspunkt: ${r.grob === 'kurz' ? 'unter 55 min' : 'ein Teil des Pulses fehlt'}.`
        : `${werte}, unter 5 % gilt als stabil`,
      {
        legend: T.legend([
          [`var(--${a.sport})`, 'Je 5 min'],
          ['var(--ink)', 'Mittel je Hälfte', 'l']
        ]),
        info: `Verglichen wird, wie viel ${r.lauf ? 'Strecke' : 'Leistung'} du je Herzschlag schaffst, erste gegen zweite Hälfte des gleichmäßigen Teils. Die ersten 10 und die letzten 5 Minuten zählen nicht${r.lauf ? '' : ', harte Blöcke und alles danach auch nicht'}. Wärme, wenig Trinken und fehlende Kohlenhydrate erhöhen den Wert.${r.lauf ? ' Höhenmeter sind nicht herausgerechnet.' : ''}`,
        tab: T.table(
          ['', r.lauf ? 'Tempo' : 'Leistung', 'Puls', u],
          [
            ['1. Hälfte', r.a],
            ['2. Hälfte', r.b]
          ].map(([n, h]) => [n, r.lauf ? `${tempo(h.w / 60)} min/km` : nf(h.w) + ' W', nf(h.hr) + ' bpm', nf(h.ef, 2)])
        )
      }
    );
    const ys = r.pts.map(p => p[1]).concat(r.a.ef, r.b.ef),
      m = (r.a.ef + r.b.ef) / 2,
      rand = 0.02 * m;
    T.dotChart(T.$('.plot', box), {
      h: 190,
      x0: 0,
      x1: Math.max(r.bis, a.sec / 60),
      y0: Math.min(...ys, 0.95 * m) - rand,
      y1: Math.max(...ys, 1.05 * m) + rand,
      yf: v => nf(v, 2),
      yn: u,
      xn: 'Minute',
      label: 'Effizienz im Verlauf',
      c: 'var(--c)',
      r: 4.5,
      pts: r.pts.map(p => ({
        x: p[0],
        y: p[1],
        t: `Minute ${nf(p[0] - 2.5)} bis ${nf(p[0] + 2.5)}`,
        rows: [
          ['var(--c)', nf(p[1], 2), u],
          ['', r.lauf ? tempo(p[2] / 60) + ' min/km' : nf(p[2]) + ' W', r.lauf ? 'Tempo' : 'Leistung'],
          ['', nf(p[3]) + ' bpm', 'Puls']
        ]
      })),
      lines: [
        [r.von, r.mitte, r.a.ef],
        [r.mitte, r.bis, r.b.ef]
      ].map(([x0, x1, y]) => ({ x0, x1, y0: y, y1: y, c: 'var(--ink)' }))
    });
  };

  /* ---------- Blöcke und Runden ---------- */
  // Was sich je Block zeigen lässt: Name, Einheit, Nachkommastellen, kleinster Bereich der Achse
  const WERT = {
    hr: ['Puls', 'bpm', 0, 12],
    w: ['Leistung', 'W', 0, 24],
    v: ['Tempo', 'km/h', 1, 0.6],
    ef: ['Effizienz', 'je Schlag', 2, 0.08],
    cad: ['Kadenz', 'pro min', 0, 12]
  };
  const bloecke = function (p, a, tr) {
    const g = Z.gruppe(a.iv);
    if (!g.length) return null;
    const l = Z.bloecke(a, tr && Z.spur(a, tr, S.cfg)),
      G = g.map(i => l[i]),
      t = Z.trend(G),
      q = p && T.planOf(p),
      soll = q && q.iv.length === l.length ? q.iv.map(i => i[2]) : null,
      schnitt = k => T.sum(G, x => x[k] * x.dauer) / T.sum(G, x => x.dauer),
      letzter = G[G.length - 1];
    const titel = !t
      ? `${l.length === 1 ? 'Ein Block' : l.length + ' Blöcke'}, der ${l.length === 1 ? '' : 'wichtigste '}${nf(letzter.w)} W über ${T.ms(letzter.dauer)}`
      : Math.abs(t.w) >= 3
        ? `Leistung ${t.w < 0 ? 'fällt' : 'steigt'} vom ersten zum letzten Block um ${nf(Math.abs(t.w))} %`
        : t.cad != null && t.cad <= -10
          ? `Im letzten Block fällt die Kadenz um ${nf(-t.cad)}`
          : t.hr != null && t.hr >= 4
            ? `Gleiche Leistung, Puls steigt um ${nf(t.hr)} Schläge`
            : `Leistung in allen ${t.n} Blöcken gleich`;
    return {
      l: l.map((x, i) => ({ ...x, n: 'Block ' + (i + 1), x: String(i + 1), soll: soll && soll[i], matt: !g.includes(i) })),
      titel,
      kurz: `${G.length} × ${T.ms(schnitt('dauer'))}, Ø ${nf(schnitt('w'))} W${G.every(x => x.hr) ? ` bei ${nf(schnitt('hr'))} bpm` : ''}${t && t.ef != null ? `, Watt je Schlag ${plus(t.ef, 1)} %` : ''}`,
      xn: 'Block',
      info: `Verglichen werden die ${G.length > 1 ? 'Blöcke' : 'Werte'} mit ähnlicher Dauer und Leistung${l.length > G.length ? ', die übrigen sind blass' : ''}. Etwas mehr Puls von Block zu Block ist normal. „Puls nach 1 min“ zeigt, wie weit er in der ersten Minute danach fällt. Steigt er dort noch, misst der Gurt oder die Uhr verzögert.`,
      tab: T.ivTable(p, a, [
        ['Watt je Schlag', l.map(x => x.ef && nf(x.ef, 2))],
        ['Puls nach 1 min', l.map(x => x.erh != null && plus(-x.erh))]
      ])
    };
  };
  const runden = function (a, tr, geraet) {
    const r = Z.runden(a, tr, S.cfg, geraet);
    if (!r) return null;
    const l = r.l,
      feld = l[0].w != null ? 'w' : l[0].v != null ? 'v' : 'hr',
      // Ein- und Ausfahren sagen nichts darüber, wie gleichmäßig eine Fahrt war
      da = (r.nach === 'min' && l.length > 4 ? l.slice(1, -1) : l).filter(x => x[feld] != null),
      h = da.length >> 1,
      schnitt = z => T.sum(z, x => x[feld] * x.dauer) / T.sum(z, x => x.dauer),
      d = h ? (schnitt(da.slice(-h)) / schnitt(da.slice(0, h)) - 1) * 100 : 0,
      einheit = geraet ? 'Runden vom Gerät' : r.nach === 'km' ? 'Kilometer' : r.nach === 'm' ? '200-m-Abschnitte' : 'Abschnitte',
      wie = { w: ['mehr Leistung', 'weniger Leistung'], v: ['schneller', 'langsamer'], hr: ['mehr Puls', 'weniger Puls'] }[feld],
      t = (v, sp) => (sp === 'ride' ? nf(v * 3.6, 1) + ' km/h' : tempo(v, sp) + (sp === 'swim' ? ' min/100 m' : ' min/km')),
      mal = T.kadenzMal(a),
      // Sind die Runden verschieden lang, sagt der Vergleich der Hälften nichts. Dann zählt die beste
      langs = l.slice(0, -1).map(x => x.dauer),
      gleich = !geraet || (l.length > 3 && Math.max(...langs) <= 1.15 * Math.min(...langs)),
      beste = l.reduce((m, x, i) => (x.dauer >= 30 && x[feld] > (m < 0 ? -1 : l[m][feld]) ? i : m), -1),
      name = (x, i) =>
        geraet
          ? `Runde ${i + 1}`
          : r.nach === 'km'
            ? `Kilometer ${i + 1}`
            : r.nach === 'm'
              ? `${i * 200} bis ${(i + 1) * 200} m`
              : `${T.ms(x.von)} bis ${T.ms(x.von + x.dauer)}`,
      spalten = [
        ['Dauer', x => T.ms(x.dauer)],
        l.some(x => x.m) && ['Strecke', x => (x.m ? nf(x.m / 1000, 2) + ' km' : '–')],
        l.some(x => x.v != null) && ['Tempo', x => t(x.v, a.sport)],
        l.some(x => x.w != null) && ['Leistung', x => nf(x.w) + ' W'],
        l.some(x => x.hr) && ['Puls', x => nf(x.hr)],
        l.some(x => x.ef) && [a.sport === 'ride' ? 'Watt je Schlag' : 'Meter je Schlag', x => nf(x.ef, 2)],
        l.some(x => x.cad) && ['Kadenz', x => nf(x.cad && x.cad * mal)]
      ].filter(Boolean);
    return {
      l: l.map((x, i) => ({
        ...x,
        cad: x.cad && x.cad * mal,
        n: name(x, i),
        x: geraet || r.nach === 'km' ? String(i + 1) : r.nach === 'm' ? String((i + 1) * 200) : T.uhr(x.von, a.sec)
      })),
      titel: !gleich
        ? beste < 0
          ? `${l.length} Runden`
          : `Runde ${beste + 1} war die ${feld === 'v' ? 'schnellste' : feld === 'w' ? 'stärkste' : 'mit dem höchsten Puls'}: ${feld === 'v' ? t(l[beste].v, a.sport) : nf(l[beste][feld]) + (feld === 'w' ? ' W' : ' bpm')}`
        : Math.abs(d) < 3
          ? 'Gleichmäßig von Anfang bis Ende'
          : `Zweite Hälfte ${nf(Math.abs(d))} % ${wie[d > 0 ? 0 : 1]}`,
      kurz: `${l.length} ${einheit}${r.nach === 'min' ? ` zu ${r.je} min` : ''}`,
      xn: geraet ? 'Runde' : r.nach === 'km' ? 'Kilometer' : r.nach === 'm' ? 'Meter' : 'Beginn',
      info: geraet
        ? 'So hat dein Gerät die Runden gespeichert, von dir gedrückt oder automatisch. Pausen zählen nicht zur Dauer.'
        : `Die App teilt die Einheit selbst ein.${r.nach === 'min' ? ' Für die Überschrift zählen der erste und der letzte Abschnitt bei mehr als vier nicht mit, dort liegen Ein- und Ausfahren.' : ''}`,
      tab: T.table(
        ['', ...spalten.map(s => s[0])],
        l.map((x, i) => [name(x, i), ...spalten.map(s => s[1](x))]),
        'nw'
      )
    };
  };
  // Ein Wert je Block oder Runde, umschaltbar
  const zeichne = function (box, a, r, k) {
    const [n, u, d, min] = WERT[k],
      pace = k === 'v' && a.sport !== 'ride',
      txt = v => (pace ? tempo(v, a.sport) : nf(k === 'v' ? v * 3.6 : v, d)),
      einheit = pace
        ? a.sport === 'swim'
          ? 'min/100 m'
          : 'min/km'
        : k === 'ef'
          ? a.sport === 'ride'
            ? 'Watt je Schlag'
            : 'Meter je Schlag'
          : u,
      pts = r.l.map((x, i) => ({ ...x, i, y: x[k] })).filter(x => x.y != null && isFinite(x.y)),
      soll = k === 'w' ? r.l.map((x, i) => [i, x.soll]).filter(x => x[1]) : [],
      ys = pts.map(x => x.y).concat(soll.map(x => x[1])),
      mitte = (Math.min(...ys) + Math.max(...ys)) / 2,
      halb = Math.max((Math.max(...ys) - Math.min(...ys)) * 0.65, (k === 'v' ? min / 3.6 : min) / 2);
    for (const b of T.$$('[data-werte] button', box)) b.setAttribute('aria-pressed', String(b.dataset.n === k));
    T.$('[data-soll]', box).innerHTML = soll.length
      ? T.legend([
          [`var(--${a.sport})`, 'Ist'],
          ['var(--ink2)', 'Soll', 'l']
        ])
      : '';
    const je = Math.ceil(r.l.length / 8);
    T.dotChart(T.$('.plot', box), {
      h: 200,
      x0: -0.5,
      x1: r.l.length - 0.5,
      y0: mitte - halb,
      y1: mitte + halb,
      xt: r.l.map((_, i) => i).filter(i => i % je === 0),
      xf: i => r.l[i].x,
      yf: txt,
      yt: pace && a.sport === 'run' ? T.paceTicks((mitte - halb) * 3.6, (mitte + halb) * 3.6).map(v => v / 3.6) : null,
      yn: `${n}, ${einheit}`,
      xn: r.xn,
      label: `${n} je ${r.xn === 'Block' ? 'Block' : 'Abschnitt'}`,
      c: 'var(--c)',
      pts: pts.map(x => ({
        x: x.i,
        y: x.y,
        c: x.matt ? 'var(--ink2)' : 'var(--c)',
        lab: r.l.length <= 8 ? txt(x.y) : '',
        t: x.n,
        rows: [
          ['var(--c)', `${txt(x.y)} ${k === 'ef' ? '' : einheit}`.trim(), k === 'ef' ? einheit : n],
          ...(k === 'w' && x.soll ? [['var(--ink2)', nf(x.soll) + ' W', 'Soll']] : []),
          ['', T.ms(x.dauer), 'Dauer']
        ]
      })),
      lines: pts
        .slice(1)
        .map((x, i) => ({ x0: pts[i].i, y0: pts[i].y, x1: x.i, y1: x.y, c: 'color-mix(in srgb,var(--c) 35%,var(--land))' }))
        .concat(soll.map(([i, y]) => ({ x0: i - 0.3, x1: i + 0.3, y0: y, y1: y, c: 'var(--ink2)' })))
    });
  };
  const teile = function (el, p, a, tr) {
    const b = bloecke(p, a, tr),
      auto = b ? null : runden(a, tr),
      quellen = [
        ['Blöcke', b],
        ['Runden', runden(a, tr, true)],
        [a.sport === 'run' ? 'Kilometer' : a.sport === 'swim' ? '200 m' : 'Zeit', auto]
      ].filter(x => x[1]);
    if (!quellen.length) return;
    const box = document.createElement('div');
    el.append(box);
    teil(box, a, quellen, (quellen.find(x => x[0] === T.ui.einteilung) || quellen[0])[0]);
  };
  const teil = function (box, a, quellen, wahl) {
    const r = quellen.find(x => x[0] === wahl)[1];
    const da = Object.keys(WERT).filter(k => r.l.some(x => x[k] != null && isFinite(x[k])));
    if (!da.length) return;
    box.innerHTML = T.fig('ez-teile-' + esc(a.id), r.titel, r.kurz, {
      legend: `${quellen.length > 1 ? `<div><div class="seg" data-quelle role="group" aria-label="Einteilung">${quellen.map(([n]) => `<button type="button" aria-pressed="${n === wahl}">${n}</button>`).join('')}</div></div>` : ''}<div class="seg" data-werte role="group" aria-label="Wert im Diagramm">${da.map(k => `<button type="button" data-n="${k}">${WERT[k][0]}</button>`).join('')}</div><div data-soll></div>`,
      info: r.info,
      tab: r.tab
    });
    // Erst zeigen, was bei dieser Einheit am meisten sagt: beim Laufen und Schwimmen das Tempo, auf dem Rad den Puls
    const start = da.includes(T.ui.einzel) ? T.ui.einzel : a.sport !== 'ride' && da.includes('v') ? 'v' : da[0];
    for (const b of T.$$('[data-quelle] button', box))
      b.onclick = () => {
        T.ui.einteilung = b.textContent;
        teil(box, a, quellen, b.textContent);
      };
    for (const b of T.$$('[data-werte] button', box))
      b.onclick = () => {
        T.ui.einzel = b.dataset.n;
        zeichne(box, a, r, b.dataset.n);
      };
    zeichne(box, a, r, start);
  };

  /* ---------- Ähnliche Einheiten ---------- */
  const aehnlich = function (el, a) {
    const r = Z.aehnlich(a, T.acts(), S.cfg);
    if (!r) return;
    const box = document.createElement('div'),
      rad = a.sport === 'ride',
      u = rad ? 'Watt je Schlag' : 'Meter je Schlag',
      id = 'ez-gleich-' + esc(a.id),
      art = r.ich.art;
    el.append(box);
    if (r.n < 3) {
      box.innerHTML = T.fig(
        id,
        `Effizienz ${nf(r.ich.ef, 2)} ${u}`,
        `Für einen Vergleich gibt es erst ${r.n === 1 ? 'eine ähnliche Einheit' : r.n ? r.n + ' ähnliche Einheiten' : 'keine ähnliche Einheit'}, nötig sind 3.`,
        { plot: false }
      );
      return;
    }
    const schlaege = Math.round(Math.abs(r.dhr)),
      x = q => (rad ? nf(q.x) + ' W' : tempo(q.x / 60, a.sport) + (a.sport === 'swim' ? ' min/100 m' : ' min/km'));
    box.innerHTML = T.fig(
      id,
      Math.abs(r.d) < 2 ? 'So effizient wie sonst' : `${nf(Math.abs(r.d))} % ${r.d > 0 ? 'effizienter' : 'weniger effizient'} als sonst`,
      rad
        ? `${schlaege ? `${schlaege} ${schlaege === 1 ? 'Schlag' : 'Schläge'} ${r.dhr < 0 ? 'weniger' : 'mehr'}` : 'Gleicher Puls'} bei ${nf(r.ich.x)} W, verglichen mit ${r.n} ähnlichen Fahrten ${T.ort(a).toLowerCase()}`
        : `${nf(r.ich.ef, 2)} statt ${nf(r.m, 2)} ${u}, verglichen mit ${r.n} ähnlichen Einheiten`,
      {
        legend: T.legend([
          [`var(--${a.sport})`, 'Diese Einheit'],
          ['var(--ink2)', 'Ähnliche'],
          ['var(--ink2)', 'Mittel der ähnlichen', 'd']
        ]),
        info: `${
          art === 'block'
            ? `Ähnlich sind Einheiten mit Blöcken von vergleichbarer Dauer und Intensität. Verglichen ${r.k > 1 ? `werden die ersten ${r.k} Blöcke` : 'wird der erste Block'}.`
            : art === 'grund'
              ? 'Ähnlich sind lockere Fahrten mit vergleichbarer Dauer und Intensität. Verglichen werden gleichmäßige 5-Minuten-Stücke bis Minute 70.'
              : 'Ähnlich sind Einheiten mit vergleichbarer Dauer und vergleichbarem Tempo. Höhenmeter sind nicht herausgerechnet.'
        }${rad ? ` Der Puls der anderen ist auf ${nf(r.ich.x)} W umgerechnet, sonst sähe mehr Leistung schon effizienter aus.` : ''} Hitze, Koffein, Müdigkeit und die Tageszeit verändern den Puls auch, ein einzelner Tag sagt deshalb wenig.`,
        tab: T.table(
          ['Tag', 'Einheit', rad ? 'Leistung' : 'Tempo', 'Puls', u, 'Entkopplung'],
          r.l
            .slice()
            .reverse()
            .map(q => [
              {
                html: `<button type="button" class="lnk" data-a="day" data-d="${esc(q.a.date)}" data-id="${esc(q.a.id)}">${esc(D.day(q.a.date))}</button>`
              },
              q.a.id === a.id ? 'Diese Einheit' : q.a.name,
              x(q),
              nf(q.hr),
              nf(q.ef, 2),
              q.a.dec != null ? nf(q.a.dec, 1) + ' %' : '–'
            ])
        )
      }
    );
    const punkt = q => [q.a.date, q.ef, q.a.name];
    T.timeChart(T.$('.plot', box), {
      h: 200,
      left: 44,
      fmt: v => nf(v, 2),
      label: 'Effizienz ähnlicher Einheiten',
      x1: D.add(r.l[r.l.length - 1].a.date, 4), // Platz für den letzten Punkt
      refs: [{ y: r.m, t: 'Mittel' }],
      series: [
        { n: u, c: 'var(--ink2)', line: false, dots: true, pts: r.l.filter(q => q.a.id !== a.id).map(punkt) },
        { n: u, c: 'var(--c)', line: false, dots: true, r: 7, pts: [punkt(r.l.find(q => q.a.id === a.id))] }
      ]
    });
  };

  // el: leerer Kasten unter der Einheit, tr: Verlauf oder null
  T.einzelBox = function (el, p, a, tr) {
    el.textContent = '';
    if (Z.intervalle(a)) {
      teile(el, p, a, tr);
      entk(el, a, tr);
    } else {
      entk(el, a, tr);
      teile(el, p, a, tr);
    }
    aehnlich(el, a);
  };
})();
