/* Analyse: zeigt, was befunde.js aus den Daten rechnet. Hier das Rad und die gemeinsamen Bausteine,
   alle Sportarten zusammen, Kraft, Laufen und Schwimmen stehen in analysesport.js */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    S = T.S,
    B = T.B,
    esc = T.esc,
    ic = T.ic,
    nf = T.nf,
    hm = T.hm,
    hh = T.hh;
  const WEEKS = [4, 6, 12],
    JETZT = 'var(--ride)',
    DAVOR = 'var(--swim)',
    TEILE = [
      ['ueber', 'Überblick'],
      ['puls', 'Puls'],
      ['einheiten', 'Einheiten'],
      ['einfluss', 'Einflüsse']
    ];
  const range = () => {
    const w = T.ui.wochen || 6,
      t = D.today();
    return { w, jetzt: [D.add(t, -7 * w + 1), t], davor: [D.add(t, -14 * w + 1), D.add(t, -7 * w)] };
  };
  const pl = (n, a, b) => `${nf(n)} ${n === 1 ? a : b}`;
  const sicher = (p, n) => (p == null ? '' : `Sicherheit: ${B.sicher(p, n)}${B.sicher(p, n) === 'gering' ? ', kann Zufall sein' : ''}.`);
  const fig = T.fig;
  const dayBtn = x => ({
    html: `<button type="button" class="lnk" data-a="day" data-d="${x.date}" data-id="${esc(x.id)}">${esc(D.day(x.date))}</button>`
  });
  let jobs = [];
  const plot = (id, f) => jobs.push(el => f(T.$('#' + id, el)));

  /* ---------- Überblick ---------- */
  const URTEIL = {
    besser: ['ok', 'check', 'besser'],
    schlechter: ['warn', 'warn', 'schlechter'],
    gleich: ['off', '', 'unverändert'],
    offen: ['off', '', 'noch unklar'],
    duenn: ['off', '', 'zu wenig Daten'],
    mehr: ['off', '', 'mehr'],
    weniger: ['off', '', 'weniger'],
    kein: ['off', '', 'kein neuer Bestwert']
  };
  const urteil = c => {
    const [k, i, t] = URTEIL[c.u],
      txt = c.w.max && c.u === 'besser' ? 'neuer Bestwert' : (c.u === 'besser' || c.u === 'schlechter') && !c.klar ? 'eher ' + t : t;
    return { html: `<span class="st ${k}">${i ? ic(i) : ''}${esc(txt)}</span>` };
  };
  const wert = (w, v) => (v == null ? '–' : `${nf(v, w.d)}${w.u ? '\u00a0' + w.u : ''}`);
  const seg = (name, l) =>
    `<div class="seg" role="group" aria-label="${name}">${l.map(([a, n, an, t]) => `<button type="button" data-a="${a}" data-n="${n}" aria-pressed="${an}">${t}</button>`).join('')}</div>`;
  // Zeitraum nur dort, wo er etwas ändert. Rad ist noch einmal unterteilt
  const kopf = (sp, teil, R) =>
    `<section class="band"><h1>Analyse</h1><div class="row ana" style="margin-top:16px">${T.sportWahl()}${
      sp === 'ride'
        ? seg(
            'Bereich',
            TEILE.map(([k, t]) => ['anateil', k, k === teil, t])
          )
        : ''
    }${
      sp !== 'ride' || teil === 'ueber' || teil === 'puls'
        ? seg(
            'Zeitraum',
            WEEKS.map(w => ['wochen', w, w === R.w, w + ' Wochen'])
          )
        : ''
    }</div></section>`;
  const zeiten = (R, k) =>
    T.legend([
      [DAVOR, `${R.w} Wochen davor`, k],
      [JETZT, `letzte ${R.w} Wochen`, k]
    ]);
  // Was sich in den Werten dieser Sportart verändert hat
  function kacheln(E, R, sp) {
    const C = B.changes(E, R.jetzt, R.davor).filter(c => c.w.sp === sp),
      tage = R.w > 6 ? 14 : 7,
      kachel = c => {
        plot('a-w-' + c.w.k, el =>
          T.spark(el, { v: B.verlauf(E, c.w, R.davor[0], R.jetzt[1], tage), cut: (R.w * 7) / tage, bars: c.w.saeule })
        );
        return `<li><h3>${esc(c.w.n)}</h3><p class="wert"><b class="num">${esc(wert(c.w, c.b))}</b> <span class="muted sm num">statt ${esc(wert(c.w, c.a))}</span></p><div id="a-w-${c.w.k}"></div>${urteil(c).html}</li>`;
      },
      da = C.filter(c => c.u !== 'duenn'),
      rang = c => ['besser', 'schlechter'].indexOf(c.u) + 1 || 3,
      form = da.filter(c => c.w.dir).sort((a, b) => rang(a) - rang(b)),
      umfang = da.filter(c => !c.w.dir);
    if (!da.length)
      return `<section class="band" style="background:var(--soft)"><h2>Was sich verändert hat</h2><p class="muted" style="margin-top:8px">Dafür gibt es in diesen ${2 * R.w} Wochen noch zu wenig Daten.</p></section>`;
    return `<section class="band" style="background:var(--soft)"><div class="wrap">${[
      [form, 'Was sich verändert hat'],
      [umfang, 'Wie viel du trainierst']
    ]
      .filter(x => x[0].length)
      .map(([l, t], i) => `<div><h2>${t}</h2>${i ? '' : zeiten(R)}<ul class="kacheln">${l.map(kachel).join('')}</ul></div>`)
      .join('')}
  ${T.mehr(
    `„Eher“ heißt: Der Unterschied könnte noch Zufall sein. „Noch unklar“: Die Werte streuen zu stark.${sp === 'ride' ? ' Bestwerte draußen sind auf den Trainer umgerechnet.' : ''} Ein Punkt in der Kurve oder eine Säule steht für ${tage === 7 ? 'eine Woche' : 'zwei Wochen'}.`,
    T.table(
      ['Wert', 'Davor → jetzt', 'Urteil', 'Messungen'],
      C.map(c => [
        c.w.n,
        { html: `<span class="num">${esc(wert(c.w, c.a))} → <b>${esc(wert(c.w, c.b))}</b></span>` },
        urteil(c),
        `${c.na} / ${c.nb}`
      ]),
      'chg3'
    )
  )}</div></section>`;
  }
  function hinweise() {
    const hi = T.hints();
    return hi.length
      ? `<section class="band"><h2 style="margin-bottom:12px">Das fällt auf</h2><ul class="hints">${hi.map(h => `<li>${ic('warn')}<div>${esc(h.t)} ${h.a ? `<button type="button" data-a="${h.a}"${h.d ? ` data-d="${h.d}"` : ''}${h.v ? ` data-v="${h.v}"` : ''}>${esc(h.b)}</button>` : ''}</div></li>`).join('')}</ul></section>`
      : '';
  }

  /* ---------- Pulsdaten ---------- */
  function pulsdaten() {
    const H = T.acts().filter(a => a.hrq != null),
      all = T.sum(H, a => a.sec),
      ok = T.sum(H, a => (a.sec * a.hrq) / 100),
      done = H.filter(a => a.hrBy).length,
      next = T.pulsOffen()[0],
      zeile = (n, a, b, t) =>
        `<li><span>${n}</span><span class="spur voll" aria-hidden="true"><i style="width:${b ? (a / b) * 100 : 0}%"></i></span><strong class="num">${t}</strong></li>`;
    return `<section class="band"><div class="panel ride" style="max-width:640px"><h2>Pulsdaten</h2><ul class="muskeln breit">${zeile('Gültig', ok, all, `${nf(ok / 3600)} von ${nf(all / 3600)} h`)}${zeile('Von dir geprüft', done, H.length, `${nf(done)} von ${nf(H.length)}`)}</ul>
  ${next && S.owner !== false ? `<div class="row" style="margin-top:14px"><button type="button" class="btn" data-a="pulsnext" data-id="${esc(next.id)}">${done ? 'Weiter prüfen' : 'Jetzt prüfen'}</button></div>` : ''}
  <label class="sw" style="margin-top:12px"><input type="checkbox" data-geprueft${T.ui.nurGeprueft ? ' checked' : ''}>Nur von mir geprüfte Einheiten verwenden</label>
  ${T.mehr('Nur gültige Abschnitte zählen in den Auswertungen. Der Rest ist als unglaubwürdig markiert, zum Beispiel weil der Brustgurt aussetzt. Solange du eine Einheit nicht geprüft hast, gilt der Vorschlag der App.')}</div></section>`;
  }

  /* ---------- Puls und Leistung ---------- */
  function puls(E, R) {
    const h = [],
      q = B.pulsLeistung(E, R.jetzt, R.davor),
      wn = `${R.w} Wochen davor`;
    if (q.ok) {
      const d = Math.round(q.d),
        w = Math.abs(Math.round(q.w)),
        eq = Math.abs(q.d) < 2 || q.p >= 0.2,
        pts = (l, c, n) =>
          l.flatMap(x =>
            x.p.map(s => ({
              x: s[0],
              y: s[1],
              c,
              t: `${D.day(x.a.date)} ${x.a.name}`,
              rows: [
                [c, `${s[1]} bpm`, `${s[0]} W, ab Minute ${s[2]}`],
                ['', '', n]
              ]
            }))
          ),
        all = [...pts(q.A, DAVOR, wn), ...pts(q.C, JETZT, `letzte ${R.w} Wochen`)],
        xs = all.map(p => p.x),
        ys = all.map(p => p.y),
        x0 = Math.min(...xs),
        x1 = Math.max(...xs),
        ln = (m, c) => ({ x0, y0: m + q.k * (x0 - 150), x1, y1: m + q.k * (x1 - 150), c });
      h.push(
        fig(
          'a-pl',
          eq
            ? 'Gleicher Puls bei gleicher Leistung'
            : `Gleiche Leistung, ${pl(Math.abs(d), 'Schlag', 'Schläge')} ${d < 0 ? 'weniger' : 'mehr'}`,
          `${q.A.length} Fahrten davor, ${q.C.length} jetzt. ${sicher(q.p, q.A.length + q.C.length)}`,
          {
            legend: zeiten(R),
            info: `${eq ? '' : `Bei gleichem Puls trittst du rund ${w} W ${d < 0 ? 'mehr' : 'weniger'} als in den ${wn}. `}Gezeigt sind gleichmäßige 5-Minuten-Stücke am Trainer bis Minute 80.`
          }
        )
      );
      plot('a-pl', el =>
        T.dotChart(el, {
          h: 270,
          x0: x0 - 8,
          x1: x1 + 8,
          y0: Math.min(...ys) - 4,
          y1: Math.max(...ys) + 4,
          xn: 'Watt',
          yn: 'Puls (bpm)',
          label: 'Puls gegen Leistung',
          c: JETZT,
          r: 4,
          pts: all,
          lines: [ln(q.a, DAVOR), ln(q.b, JETZT)]
        })
      );
    } else
      h.push(
        fig(
          'a-pl',
          'Puls zu Leistung: noch zu wenig gültige Fahrten',
          `Es braucht je Zeitraum 3 am Trainer, davor sind es ${q.A.length}, jetzt ${q.C.length}.`,
          { plot: false }
        )
      );
    // Drift
    const a = B.drift(E, R.davor),
      b = B.drift(E, R.jetzt),
      i = [4, 3, 2, 1].find(k => a.n[k] >= 4 && b.n[k] >= 4) || [4, 3, 2, 1].find(k => a.n[k] >= 3 && b.n[k] >= 3),
      j = [4, 3, 2, 1].find(k => b.n[k] >= 2);
    if (j) {
      const t = B.BINS[i || j][2],
        v = b.m[i || j],
        u = i ? a.m[i] : null;
      h.push(
        fig(
          'a-drift',
          `Nach ${t} h liegt dein Puls ${pl(Math.round(v), 'Schlag', 'Schläge')} höher als am Anfang${u != null ? `, davor waren es ${nf(u)}` : ''}`,
          i ? `${a.n[i]} Fahrten davor, ${b.n[i]} jetzt` : `Aus ${b.n[j]} Fahrten`,
          {
            info: 'Auf gleiche Leistung umgerechnet, nur lockere Teile langer Trainerfahrten. Weniger Anstieg heißt bessere Ausdauer.',
            legend: T.legend([...(a.L.length ? [[DAVOR, wn, 'l']] : []), [JETZT, `letzte ${R.w} Wochen`, 'l']]),
            tab: T.table(
              ['Fahrt', ...B.BINS.slice(1).map(x => 'nach ' + x[2])],
              [...b.L, ...a.L].map(x => [dayBtn(x.a), ...x.z.slice(1).map(z => (z == null ? '–' : T.sign(z)))])
            )
          }
        )
      );
      plot('a-drift', el =>
        T.catChart(el, {
          h: 270,
          lin: 1,
          unit: 'Schläge',
          zero: 1,
          cats: B.BINS.map(x => x[2] + ' h'),
          label: 'Pulsanstieg im Lauf der Fahrt',
          series: [...(a.L.length ? [{ n: wn, c: DAVOR, v: a.m }] : []), { n: `letzte ${R.w} Wochen`, c: JETZT, v: b.m, b: 2.6 }]
        })
      );
    }
    // Zeit über 90 % HFmax
    const V = E.rides.filter(x => x.p && x.p.type === 'vo2' && (x.a.iv || []).length && x.a.h90 != null),
      gut = V.filter(x => x.a.ivq >= 70),
      weg = V.length - gut.length,
      g90 = Math.round(0.9 * S.cfg.hfMax);
    if (gut.length > 1) {
      const l = gut[gut.length - 1].a,
        m = gut.reduce((x, y) => (y.a.h90 > x.a.h90 ? y : x)).a;
      h.push(
        fig(
          'a-h90',
          `VO2max: zuletzt ${nf(l.h90 / 60)} min über 90 % des Maximalpulses`,
          `Zeit über ${g90} bpm in ${nf(gut.length)} Einheiten`,
          {
            info: `Am meisten am ${D.short(m.date)}: ${nf(m.h90 / 60)} min.${weg ? ` ${pl(weg, 'Einheit fehlt', 'Einheiten fehlen')}, weil dort weniger als 70 % des Pulses in den Intervallen gültig sind.` : ''}`,
            tab: T.table(
              ['Einheit', 'Titel', 'Über 90 %', 'Puls gültig'],
              V.slice()
                .reverse()
                .map(x => [dayBtn(x.a), x.p.title, x.a.ivq >= 70 ? nf(x.a.h90 / 60) + ' min' : 'nicht gewertet', x.a.ivq + ' %'])
            )
          }
        )
      );
      plot('a-h90', el =>
        T.weekBars(el, {
          h: 230,
          left: 54,
          val: v => nf(v),
          label: 'Minuten über 90 Prozent des Maximalpulses',
          fmt: v => nf(v, v % 1 ? 1 : 0) + ' min',
          cols: [JETZT],
          names: ['über 90 %'],
          head: r => `${D.day(r.x)} ${r.t}`,
          rows: gut.map(x => ({ x: x.a.date, t: x.p.title, v: [x.a.h90 / 60] }))
        })
      );
    }
    // Sweet Spot: Watt je Schlag
    const W = E.rides.map(x => ({ a: x.a, l: B.sweet(x) })).filter(x => x.l.length);
    if (W.length > 2) {
      const P = W.map(x => ({ a: x.a, w: B.mean(x.l.map(v => v[2])), h: B.mean(x.l.map(v => v[3])), n: x.l.length })),
        f = P[0],
        z = P[P.length - 1];
      h.push(
        fig(
          'a-wps',
          `Sweet Spot: ${nf(z.w / z.h, 2)} Watt je Herzschlag, am Anfang ${nf(f.w / f.h, 2)}`,
          `${nf(P.length)} Fahrten, zuletzt ${nf(z.w)} W bei ${nf(z.h)} bpm`,
          {
            info: 'Mittel aller Blöcke ab 8 Minuten zwischen 84 und 102 % der FTP, je Fahrt am Trainer, ohne VO2max und Tests.',
            tab: T.table(
              ['Fahrt', 'Blöcke', 'Ø Watt', 'Ø Puls', 'Watt je Schlag'],
              P.slice()
                .reverse()
                .map(x => [dayBtn(x.a), x.n, nf(x.w) + ' W', nf(x.h) + ' bpm', nf(x.w / x.h, 2)])
            )
          }
        )
      );
      plot('a-wps', el =>
        T.timeChart(el, {
          h: 230,
          fmt: v => nf(v, 2),
          x0: P[0].a.date,
          x1: D.today(),
          label: 'Watt je Herzschlag im Sweet Spot',
          series: [{ n: 'Watt je Schlag', c: JETZT, pts: P.map(x => [x.a.date, x.w / x.h, x.a.name]), dots: 1 }]
        })
      );
    }
    return h;
  }

  /* ---------- Ermüdung in der Fahrt ---------- */
  function kadenz(E, odd) {
    const pts = E.rides.flatMap(x => B.longBlocks(E, x.a, x.p).map(i => ({ x: i[7] || 0, y: i[6] - i[5], a: x.a, i })));
    if (pts.length < 8) return [];
    const lo = pts.filter(p => p.x < 900),
      hi = pts.filter(p => p.x >= 900),
      ml = B.med(lo.map(p => p.y)),
      mh = B.med(hi.map(p => p.y)),
      d10 = pts.filter(p => p.y <= -10),
      big = d10.length ? Math.min(...d10.map(p => p.x)) : null,
      p =
        lo.length > 2 && hi.length > 2
          ? B.pDiff(
              lo.map(q => q.y),
              hi.map(q => q.y),
              B.med
            )
          : null;
    plot('a-cad', el =>
      T.dotChart(el, {
        h: 250,
        x0: 0,
        x1: Math.max(1600, ...pts.map(q => q.x)) + 60,
        y0: Math.min(-18, ...pts.map(q => q.y)) - 2,
        y1: Math.max(4, ...pts.map(q => q.y)) + 2,
        xn: 'kJ vor dem Block',
        yn: 'Kadenz Ende minus Anfang (rpm)',
        yf: v => T.sign(v),
        c: JETZT,
        label: 'Kadenzverlust gegen geleistete Arbeit',
        refs: [{ y: -10, t: '−10 rpm' }],
        pts: pts.map(q => ({
          x: q.x,
          y: q.y,
          t: `${D.day(q.a.date)} ${q.a.name}`,
          rows: [
            [JETZT, `${q.i[5]} → ${q.i[6]} rpm`, 'Kadenz'],
            ['', q.i[2] + ' W', hm(q.i[1])],
            ['', nf(q.x) + ' kJ', 'davor']
          ]
        }))
      })
    );
    const spaet = mh != null && ml != null && mh < ml - 1;
    return [
      fig(
        'a-cad',
        spaet
          ? `Spät in der Fahrt verlierst du ${nf(-mh)} rpm, früh nur ${nf(Math.max(0, -ml))}`
          : `Kadenz in langen Blöcken: ${d10.length === 1 ? 'einer' : d10.length} von ${pts.length} mit mehr als 10 rpm Verlust`,
        `${pts.length} Blöcke.${spaet ? ' ' + sicher(p, pts.length) : ''}`,
        {
          wide: odd,
          info: `Kadenz am Ende minus Anfang in Blöcken von 14 bis 25 Minuten (ohne die 60-rpm-Blöcke), nach geleisteter Arbeit davor.${big != null ? ` Der ${d10.length === 1 ? 'einzige' : 'früheste'} Einbruch um mehr als 10 rpm kam nach ${nf(big)} kJ.` : ''}`
        }
      )
    ];
  }

  /* ---------- Schlüsseleinheiten ---------- */
  const COND = [
    ['form', 'Form am Vorabend', '%', 0],
    ['t3', 'Belastung in den 3 Tagen davor', 'TSS', 0],
    ['legs', 'Beine', '', 1],
    ['gh', 'Kohlenhydrate pro Stunde', 'g', 0],
    ['start', 'Startzeit', 'Uhr', 0]
  ];
  function schluessel(E) {
    const K = B.key(E);
    if (!K.length) return '';
    const gut = K.filter(k => k.u === 'gut'),
      schw = K.filter(k => k.u === 'schwach'),
      diff = COND.map(([k, n, u, d]) => {
        const a = gut.map(x => x.x[k]).filter(v => v != null),
          b = schw.map(x => x.x[k]).filter(v => v != null);
        return a.length > 2 && b.length > 2 ? { n, u, d, a: B.mean(a), b: B.mean(b), p: B.pDiff(a, b) } : null;
      }).filter(Boolean),
      auff = diff.filter(x => x.p < 0.2).sort((x, y) => x.p - y.p);
    const icon = { gut: ['ok', 'check', 'gut'], ok: ['off', '', 'unauffällig'], schwach: ['warn', 'warn', 'schwach'] },
      wort = u => `<span class="st ${icon[u][0]}">${icon[u][1] ? ic(icon[u][1]) : ''}${icon[u][2]}</span>`;
    return fig(
      '',
      `Schlüsseleinheiten: ${nf(gut.length)} gut, ${nf(schw.length)} schwach`,
      `${nf(K.length)} Einheiten, die neueste zuletzt`,
      {
        wide: 1,
        plot: false,
        body: `<ul class="urteile">${K.slice(-24)
          .map(
            k =>
              `<li><button type="button" class="${k.u}" data-a="day" data-d="${k.p.date}" data-id="${esc(k.p.id)}" title="${esc(k.p.title)}" aria-label="${esc(`${D.day(k.p.date)} ${k.p.title}: ${icon[k.u][2]}`)}">${icon[k.u][1] ? ic(icon[k.u][1]) : '<b>·</b>'}<span>${esc(D.short(k.p.date))}</span></button></li>`
          )
          .join(
            ''
          )}</ul>${auff.length ? `<p style="margin-top:12px">Vor schwachen Einheiten war etwas anders: ${auff.map(x => `${esc(x.n)} ${nf(x.b, x.d)}${x.u ? ' ' + x.u : ''} statt ${nf(x.a, x.d)}`).join(', ')}. ${sicher(auff[0].p, gut.length + schw.length)}</p>` : ''}`,
        info: `Gut: Kadenz im letzten langen Block gehalten oder leichter als geplant. Schwach: weniger als 85 % der Belastungszeit, 8 rpm Kadenzverlust, schwerer als geplant oder Magenprobleme.${auff.length ? '' : ` Die Umstände davor unterscheiden sich bisher nicht klar, ${nf(schw.length)} schwache Einheiten sind dafür zu wenige.`}`,
        tab: T.table(
          ['Tag', 'Einheit', 'Ergebnis', 'Form', '3 Tage davor', 'Beine', 'KH/h'],
          K.slice(-24)
            .reverse()
            .map(k => [
              dayBtn(k.p),
              k.p.title,
              {
                html: `${wort(k.u)}${[...k.s, ...k.g].length ? `<br><span class="muted sm">${esc([...k.s, ...k.g].join(', '))}</span>` : ''}`
              },
              k.x.form != null ? T.sign(k.x.form) + ' %' : '–',
              k.x.t3 != null ? nf(k.x.t3) + ' TSS' : '–',
              k.x.legs != null ? nf(k.x.legs) : '–',
              k.x.gh ? nf(k.x.gh) + ' g' : '–'
            ])
        )
      }
    );
  }

  /* ---------- Zusammenhänge ---------- */
  const xLab = ({ X }, k, v) =>
      X[k].bin
        ? v
          ? 'ja'
          : 'nein'
        : k === 'start'
          ? `${Math.floor(v)}:${String(Math.round((v % 1) * 60)).padStart(2, '0')} Uhr`
          : `${nf(v, X[k].d || 0)}${X[k].u ? ' ' + X[k].u : ''}`,
    yLab = ({ Y }, k, v) => `${nf(v, Y[k].d || 0)}${Y[k].u ? ' ' + Y[k].u : ''}`;
  function scatter(el, q) {
    const X = q.art.X[q.xk],
      Y = q.art.Y[q.yk],
      xs = q.pts.map(p => p.x),
      ys = q.pts.map(p => p.y),
      x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      y0 = Math.min(...ys),
      y1 = Math.max(...ys),
      px = (x1 - x0) * 0.06 || 1,
      py = (y1 - y0) * 0.14 || 1,
      cnt = {};
    T.dotChart(el, {
      h: 280,
      x0: X.bin ? -0.6 : x0 - px,
      x1: X.bin ? 1.6 : x1 + px,
      y0: y0 - py,
      y1: y1 + py,
      xt: X.bin ? [0, 1] : null,
      xf: X.bin ? v => (v ? 'ja' : 'nein') : null,
      yt: q.yk === 'legs' || q.yk === 'legs1' ? [1, 2, 3, 4, 5].filter(v => v >= y0 - 1 && v <= y1 + 1) : null,
      xn: `${X.n}${X.u && !X.bin ? ` (${X.u})` : ''}`,
      yn: Y.achse || `${Y.n}${Y.u ? ` (${Y.u})` : ''}`,
      c: JETZT,
      label: `${Y.n} gegen ${X.n}`,
      lines: q.line && !X.bin ? [{ x0, y0: q.line.a + q.line.b * x0, x1, y1: q.line.a + q.line.b * x1, c: 'var(--ink2)', dash: 1 }] : [],
      pts: q.pts.map(p => {
        const k = p.x.toFixed(1) + '|' + p.y,
          n = (cnt[k] = (cnt[k] || 0) + 1);
        return {
          x: X.bin ? p.x + (n - 1) * 0.07 : p.x,
          y: p.y,
          t: `${D.day(p.a.date)} ${p.a.name}`.trim(),
          rows: [
            ['', yLab(q.art, q.yk, p.y), Y.n],
            ['', xLab(q.art, q.xk, p.x), X.n]
          ]
        };
      })
    });
  }
  const WHY = {
    wenig: 'Dafür gibt es noch zu wenig Tage mit beiden Angaben',
    gruppe: 'In einer der beiden Gruppen liegen weniger als 3 Tage',
    gleich: 'Einer der beiden Werte war fast immer gleich, daraus lässt sich nichts ablesen'
  };
  const satz = q =>
    !q
      ? 'Wähle zwei verschiedene Werte.'
      : q.r == null
        ? `${WHY[q.why]} (${nf(q.n)}).`
        : Math.abs(q.r) < 0.3
          ? `Kein erkennbarer Zusammenhang in ${nf(q.n)} Tagen.`
          : `${B.stark(q.r).replace(/^./, c => c.toUpperCase())} in ${nf(q.n)} Tagen. ${sicher(q.p, q.n)}`;
  // Farbtafel: jede Zeile ein Umstand, jede Spalte ein Ergebnis. Antippen zeigt die einzelnen Tage
  function bezug(E, art = B.FAHRT) {
    const P = B.pairs(E, null, art),
      name = x => x.kurz || x.n,
      kenn = q => q.xk + '|' + q.yk,
      alle = new Map(P.l.map(q => [kenn(q), q])),
      auf = new Set(P.top.map(kenn)),
      erstes = P.top[0] || P.l[0] || { xk: 'form', yk: 'legs' },
      xk = art.X[T.ui.xk] ? T.ui.xk : erstes.xk,
      yk = art.Y[T.ui.yk] ? T.ui.yk : erstes.yk,
      q = B.pair(E, xk, yk, null, art),
      Y = Object.keys(art.Y);
    if (!P.all)
      return '<section class="band"><h2>Was hängt womit zusammen?</h2><p class="muted" style="margin-top:8px">Dafür braucht es mindestens 8 Tage mit Tages-Check.</p></section>';
    if (q && q.n > 2) plot('a-zz', el => scatter(el, q));
    const zelle = (x, y) => {
      if (x === y) return '<span></span>';
      const z = alle.get(x + '|' + y),
        an = x === xk && y === yk,
        r = z ? z.r : 0;
      return `<button type="button" data-a="paar" data-x="${x}" data-y="${y}" aria-pressed="${an}"${auf.has(x + '|' + y) ? ' class="auf"' : ''} style="--f:${r > 0 ? JETZT : DAVOR};--p:${Math.round(Math.abs(r) * 60)}%" aria-label="${esc(`${art.X[x].n} und ${art.Y[y].n}: ${z ? T.sign(r, 1) : 'zu wenig Daten'}`)}">${z ? (Math.abs(r) < 0.05 ? '0' : T.sign(r, 1)) : '·'}</button>`;
    };
    return `<section class="band"><div class="figs"><figure class="fig"><h3>Was hängt womit zusammen?</h3><p class="muted sm">${nf(P.top.length)} von ${nf(P.all)} Paaren fallen auf, etwa ${nf(P.zufall)} davon wären Zufall.</p>
  <div class="heat" style="--n:${Y.length}"><span></span>${Y.map(y => `<span class="k">${esc(name(art.Y[y]))}</span>`).join('')}${Object.keys(
    art.X
  )
    .map(x => `<span class="z">${esc(name(art.X[x]))}</span>${Y.map(y => zelle(x, y)).join('')}`)
    .join('')}</div>${T.legend([
    [JETZT, 'steigt mit'],
    [DAVOR, 'sinkt mit'],
    ['var(--ink)', 'fällt auf', 'ring']
  ])}${T.mehr(`${art === B.TAG ? 'Jeder Tag mit Tages-Check zählt einmal, egal in welcher Sportart. ' : ''}Links steht der Umstand, oben das Ergebnis. ±1 wäre ein vollkommener Zusammenhang, 0 gar keiner. Ein Punkt heißt: zu wenig Daten. Bei Beinen und Gefühl heißt ein höherer Wert schwerer, bei der Kadenz heißt er weniger Verlust. Ein Zusammenhang ist noch keine Ursache.`)}</figure>
  <figure class="fig" id="a-paar"><h3>${esc(q && q.r != null && Math.abs(q.r) >= 0.3 ? B.say(q) : `${art.X[xk].n} und ${art.Y[yk].n}`)}</h3><p class="muted sm">${esc(satz(q))}</p>${q && q.n > 2 ? '<div class="plot" id="a-zz"></div>' : ''}</figure></div></section>`;
  }

  /* ---------- Verpflegung und Plantreue ---------- */
  const balken = l => `<ul class="muskeln breit">${l.join('')}</ul>`,
    zeile = (n, a, b, max, t, sp = 'ride') =>
      `<li><span>${esc(n)}</span><span class="spur soll" style="--c:var(--${sp})" aria-hidden="true"><em style="width:${(b / max) * 100}%"></em><i style="width:${(a / max) * 100}%"></i></span><strong class="num">${t}</strong></li>`;
  function verpflegung(E) {
    const gh = [...E.days.values()].filter(c => c.gh && c.stomach != null),
      ok = gh.filter(c => c.stomach === 0),
      top = ok.reduce((m, c) => Math.max(m, c.gh), 0);
    if (gh.length < 4) return '';
    const G = [
        [0, 50],
        [50, 70],
        [70, 80],
        [80, 90],
        [90, 200]
      ]
        .map(([a, b]) => {
          const l = gh.filter(c => c.gh >= a && c.gh < b);
          return {
            t: b > 150 ? `ab ${a} g` : `${a}–${b - 1} g`,
            n: l.length,
            ok: l.filter(c => c.stomach === 0).length,
            m: Math.max(...l.map(c => c.stomach))
          };
        })
        .filter(g => g.n),
      max = Math.max(...G.map(g => g.n));
    return fig(
      '',
      top ? `Bis ${nf(top)} g Kohlenhydrate pro Stunde ohne Beschwerden` : 'Verpflegung',
      `${gh.length} Einheiten. Gefüllt: ohne Beschwerden.`,
      {
        plot: false,
        body: balken(G.map(g => zeile(g.t, g.ok, g.n, max, `${g.ok} von ${g.n}`))),
        info: 'Magenwert: 0 nichts, 3 abgebrochen.',
        tab: T.table(
          ['KH pro Stunde', 'Einheiten', 'ohne Beschwerden', 'höchster Magenwert'],
          G.map(g => [g.t, g.n, g.ok, g.m])
        )
      }
    );
  }
  // Geplant und gemacht: ohne Sportart je Sportart, sonst je Art der Einheit
  function planTreue(E, sport) {
    const by = {},
      name = k => (sport ? T.TY[k] : T.SP[k]) || k,
      R = E.rows.filter(r => !sport || r.p.sport === sport),
      n = R.length,
      d = R.filter(r => r.st === 'done').length;
    for (const r of R) {
      const x = (by[r.p[sport ? 'type' : 'sport']] = by[r.p[sport ? 'type' : 'sport']] || { n: 0, d: 0, s: 0, i: 0, h: 0 });
      x.n++;
      if (r.st === 'done') {
        x.d++;
        if (r.acts.length && r.p.sport !== 'gym') {
          x.s += r.p.dur;
          x.i += T.sum(r.acts, a => a.sec);
          const v = T.verdict(r.p, r.acts);
          if (v && v.k === 'hard') x.h++;
        }
      }
    }
    if (!n) return '';
    const A = Object.keys(by).sort((a, b) => by[b].n - by[a].n),
      max = by[A[0]].n;
    return fig('', `${nf((d / n) * 100)} % der geplanten Einheiten gemacht`, `${nf(d)} von ${nf(n)} seit Beginn des Plans`, {
      plot: false,
      body: balken(A.map(k => zeile(name(k), by[k].d, by[k].n, max, `${by[k].d} von ${by[k].n}`, sport || k))),
      info: 'Die Dauer vergleicht nur erledigte Einheiten.',
      tab: T.table(
        [sport ? 'Art' : 'Sportart', 'Gemacht', 'Geplant', 'Dauer Ist / Soll', 'Deutlich härter'],
        A.map(k => [name(k), by[k].d, by[k].n, by[k].s ? nf((by[k].i / by[k].s) * 100) + ' %' : '–', by[k].h || '–'])
      )
    });
  }

  /* ---------- Blockrückblick ---------- */
  T.blockView = function (b) {
    const t = D.today(),
      ms = (b.weeks || []).map(w => ({ w, s: T.weekStat(w.from) })).filter(x => x.w.from <= t),
      R = T.env().rows.filter(r => r.p.date >= b.from && r.p.date <= b.to),
      done = R.filter(r => r.st === 'done').length,
      ist = T.sum(ms, x => x.s.ist.ride),
      soll = T.sum(ms, x => x.w.h * 3600),
      ft = T.tests().filter(x => x.ftp),
      t0 = ft.filter(x => x.date < b.from).slice(-1)[0],
      t1 = ft.filter(x => x.date >= b.from && x.date <= b.to).slice(-1)[0],
      L0 = T.loadAt(b.from, 'ride'),
      L1 = T.loadAt(b.to < t ? b.to : t, 'ride');
    if (ms.length)
      plot('a-block', el =>
        T.weekBars(el, {
          h: 220,
          label: 'Radstunden je Woche im Block',
          fmt: v => nf(v, v % 1 ? 1 : 0) + ' h',
          cols: [JETZT],
          names: ['Rad'],
          rows: ms.map(x => ({ x: x.w.from, v: [(x.s.ist.ride || 0) / 3600], plan: x.w.h, note: x.w.t }))
        })
      );
    return `<p class="muted" style="max-width:76ch">${esc(b.goal)}</p><dl class="kpi" style="margin:18px 0 22px"><div><dt>Rad</dt><dd>${hh(ist)}<small>Ziel ~${hh(soll)}</small></dd></div><div><dt>Einheiten</dt><dd>${done} / ${R.length}<small>gemacht / geplant</small></dd></div><div><dt>FTP</dt><dd>${t1 ? nf(t1.ftp) + ' W' : t0 ? nf(t0.ftp) + ' W' : '–'}<small>${t1 && t0 ? `${T.sign(t1.ftp - t0.ftp)} W im Block` : t1 ? 'erster Messwert' : 'kein neuer Test'}</small></dd></div><div><dt>Rad-Fitness</dt><dd>${L1 ? nf(L1.c) : '–'}<small>${L0 && L1 ? `${T.sign(L1.c - L0.c)} seit Blockbeginn` : ''}</small></dd></div></dl>${
      ms.length
        ? `${T.legend([
            [JETZT, 'Rad'],
            ['var(--ink)', 'geplant', 'o']
          ])}<div class="plot" id="a-block" style="max-width:640px"></div>`
        : ''
    }`;
  };

  /* ---------- Notizen von Claude ---------- */
  const note = i =>
    `<li><h3>${esc(i.titel)}</h3><p>${esc(i.text)}</p>${i.folge ? `<p class="fo">${esc(i.folge)}</p>` : ''}${i.sicher || i.beleg ? `<p class="be">${esc([i.sicher, i.beleg].filter(Boolean).join(', '))}</p>` : ''}</li>`;
  const GRP = [
    ['gut', 'Das funktioniert', 'var(--good)'],
    ['schwierig', 'Das bremst dich', 'var(--bad)'],
    ['offen', 'Noch offen', 'var(--ink)']
  ];
  function claude() {
    const I = [...S.insight.values()].sort((a, b) => a.pos - b.pos),
      sv = [...S.coach.values()].filter(x => x.art === 'antwort').sort((a, b) => (a.at < b.at ? 1 : -1)),
      rb = T.blocks()
        .filter(b => b.sum)
        .reverse();
    if (!I.length && !sv.length && !rb.length) return '';
    return `<section class="band"><h2>Notizen von Claude</h2>${
      I.length
        ? `<details style="margin-top:12px"><summary>${nf(I.length)} Erkenntnisse</summary><div class="ins" style="margin-top:16px">${GRP.map(
            ([k, n, c]) =>
              `<section style="--k:${c}"><h3>${n}</h3><ul>${I.filter(i => i.art === k)
                .map(note)
                .join('')}</ul></section>`
          ).join('')}</div></details>`
        : ''
    }${rb.map(b => `<details><summary>Rückblick ${esc(b.name)}</summary><p style="max-width:76ch;margin:8px 0 14px">${T.br(b.sum)}</p></details>`).join('')}${sv.map(x => `<details><summary>${esc(D.short(x.date))} ${esc(x.titel)}</summary><p class="ans">${esc(x.text)}</p><button type="button" class="btn q" data-a="unkeep" data-id="${esc(x.id)}" style="margin:10px 0">Löschen</button></details>`).join('')}</section>`;
  }

  // Bausteine für die anderen Sportarten, siehe analysesport.js
  T.ANA = { kacheln, hinweise, claude, bezug, planTreue, scatter, satz, sicher, zeiten, plot, dayBtn, JETZT, DAVOR };

  /* ---------- Seite ---------- */
  function einheiten(E) {
    const t = D.today(),
      bs = T.blocks().filter(b => b.from <= t),
      cur = bs.find(b => b.id === T.ui.blk) || bs[bs.length - 1],
      l = [schluessel(E), verpflegung(E), planTreue(E, 'ride')].filter(Boolean);
    return `<section class="band">${l.length ? `<div class="figs">${l.join('')}</div>` : '<p class="muted">Dafür gibt es noch zu wenig Daten.</p>'}</section>
  ${cur ? `<section class="band" style="background:var(--soft)"><div class="head"><h2>Rückblick: ${esc(cur.name)}</h2><div class="seg" role="group" aria-label="Block">${bs.map(b => `<button type="button" data-a="blk" data-id="${esc(b.id)}" aria-pressed="${b === cur}">${esc(b.name)}</button>`).join('')}</div></div>${T.blockView(cur)}</section>` : ''}`;
  }
  function pulsteil(E, R) {
    const p = puls(E, R);
    return `<section class="band" style="background:var(--soft)"><div class="figs">${p.concat(kadenz(E, p.length % 2 === 0)).join('')}</div></section>${pulsdaten()}`;
  }
  T.viewAna = function (el) {
    jobs = [];
    const R = range(),
      E = T.env(),
      sp = T.sport(),
      teil = TEILE.some(x => x[0] === T.ui.ana) ? T.ui.ana : 'ueber',
      rad = { ueber: (E, R) => kacheln(E, R, 'ride'), puls: pulsteil, einheiten, einfluss: E => bezug(E) };
    el.innerHTML = kopf(sp, teil, R) + (sp === 'ride' ? rad[teil] : T.ANA[sp])(E, R);
    for (const j of jobs) j(el);
    jobs = [];
  };
  Object.assign(T.ACT, {
    wochen: b => T.go({ wochen: +b.dataset.n }, true),
    anateil: b => T.go({ ana: b.dataset.n }),
    paar: b => {
      T.go({ xk: b.dataset.x, yk: b.dataset.y }, true);
      // Am Handy steht das Diagramm unter der Farbtafel
      const f = T.$('#a-paar');
      if (f && document.documentElement.clientWidth <= 980) f.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  });
  document.addEventListener('change', e => {
    const x = e.target;
    if (x.dataset.geprueft != null) T.go({ nurGeprueft: x.checked }, true);
  });
})();
