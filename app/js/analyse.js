/* Analyse: zeigt, was befunde.js aus den Daten rechnet */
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
    DAVOR = 'var(--swim)';
  const range = () => {
    const w = T.ui.wochen || 6,
      t = D.today();
    return { w, jetzt: [D.add(t, -7 * w + 1), t], davor: [D.add(t, -14 * w + 1), D.add(t, -7 * w)] };
  };
  const pl = (n, a, b) => `${nf(n)} ${n === 1 ? a : b}`;
  const sicher = (p, n) => (p == null ? '' : `Sicherheit: ${B.sicher(p, n)}${B.sicher(p, n) === 'gering' ? ', kann Zufall sein' : ''}.`);
  const fig = (id, title, sub, o = {}) =>
    `<figure class="fig${o.wide ? ' wide' : ''}"><h3>${esc(title)}</h3><p class="muted sm">${esc(sub)}</p>${o.legend || ''}${o.plot === false ? '' : `<div class="plot" data-fig="${id}"></div>`}${o.after || ''}</figure>`;
  const dayBtn = d => ({ html: `<button type="button" class="lnk" data-a="day" data-d="${d}">${esc(D.day(d))}</button>` });
  let jobs = [];
  const plot = (id, f) => jobs.push(el => f(T.$(`[data-fig="${id}"]`, el)));

  /* ---------- Kopf: Zeitraum und Pulsdaten ---------- */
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
  function head(R, C) {
    const n = k => C.filter(c => c.u === k).length,
      gut = n('besser'),
      schlecht = n('schlechter'),
      offen = n('offen') + n('gleich') + n('kein'),
      H = T.acts().filter(a => a.hrq != null),
      all = T.sum(H, a => a.sec),
      ok = T.sum(H, a => (a.sec * a.hrq) / 100),
      done = H.filter(a => a.hrBy).length,
      next = T.pulsOffen()[0],
      hi = T.hints();
    return `<section class="band"><div class="wrap"><div><h1>Analyse</h1><p style="margin-top:10px;max-width:70ch">Alles hier rechnet die App aus deinen Einheiten und Tages-Checks. Letzte ${R.w} Wochen gegen die ${R.w} Wochen davor: ${pl(gut, 'Wert', 'Werte')} besser, ${nf(schlecht)} schlechter, ${nf(offen)} ohne klaren Unterschied.</p>
  <div class="row" style="margin-top:16px"><div class="seg" role="group" aria-label="Zeitraum">${WEEKS.map(w => `<button type="button" data-a="wochen" data-n="${w}" aria-pressed="${w === R.w}">${w} Wochen</button>`).join('')}</div></div></div>
  <div class="two"><div><h2 style="margin-bottom:12px">Was sich verändert hat</h2>${T.table(
    ['Wert', 'Davor → jetzt', 'Urteil', 'Messungen'],
    C.map(c => [
      c.w.n,
      { html: `<span class="num">${esc(wert(c.w, c.a))} → <b>${esc(wert(c.w, c.b))}</b></span>` },
      urteil(c),
      `${c.na} / ${c.nb}`
    ]),
    'chg3'
  )}<p class="muted sm" style="margin-top:10px;max-width:70ch">„Eher“ heißt: Der Unterschied könnte noch Zufall sein. „Noch unklar“: Die Werte streuen zu stark. Bestwerte draußen sind auf den Trainer umgerechnet.</p></div>
  <div class="wrap">${hi.length ? `<div class="panel"><h2 style="margin-bottom:12px">Das fällt auf</h2><ul class="hints">${hi.map(h => `<li>${ic('warn')}<div>${esc(h.t)} ${h.a ? `<button type="button" data-a="${h.a}"${h.d ? ` data-d="${h.d}"` : ''}${h.v ? ` data-v="${h.v}"` : ''}>${esc(h.b)}</button>` : ''}</div></li>`).join('')}</ul></div>` : ''}
  <div class="panel"><h2>Pulsdaten</h2><p style="margin-top:8px"><b>${hh(ok)}</b> von ${hh(all)} zählen in den Auswertungen. Der Rest ist als unglaubwürdig markiert, zum Beispiel weil der Brustgurt aussetzt.</p><p style="margin-top:8px">${done ? `${nf(done)} von ${nf(H.length)} Einheiten hast du selbst geprüft, bei den übrigen gilt der Vorschlag der App.` : `Bisher gilt überall der Vorschlag der App. Bei jeder Einheit kannst du ihn ansehen und ändern.`}</p>
  ${next && S.owner !== false ? `<div class="row" style="margin-top:14px"><button type="button" class="btn" data-a="pulsnext" data-id="${esc(next.id)}">${done ? 'Weiter prüfen' : 'Jetzt prüfen'}</button></div>` : ''}
  <label class="sw" style="margin-top:12px"><input type="checkbox" data-geprueft${T.ui.nurGeprueft ? ' checked' : ''}>Nur von mir geprüfte Einheiten verwenden</label></div></div></div></div></section>`;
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
          'pl',
          eq
            ? 'Gleicher Puls bei gleicher Leistung'
            : `Gleiche Leistung, ${pl(Math.abs(d), 'Schlag', 'Schläge')} ${d < 0 ? 'weniger' : 'mehr'}`,
          `${eq ? '' : `Bei gleichem Puls trittst du rund ${w} W ${d < 0 ? 'mehr' : 'weniger'} als in den ${wn}. `}Gleichmäßige 5-Minuten-Stücke am Trainer bis Minute 80, ${q.A.length} Fahrten davor und ${q.C.length} jetzt. ${sicher(q.p, q.A.length + q.C.length)}`,
          {
            legend: T.legend([
              [DAVOR, `${wn}`],
              [JETZT, `letzte ${R.w} Wochen`]
            ])
          }
        )
      );
      plot('pl', el =>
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
          'pl',
          'Puls zu Leistung: noch zu wenig gültige Fahrten',
          `Für den Vergleich braucht es in beiden Zeiträumen mindestens 3 Trainerfahrten mit gültigem Puls. Davor sind es ${q.A.length}, jetzt ${q.C.length}.`,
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
          'drift',
          `Nach ${t} h liegt dein Puls ${pl(Math.round(v), 'Schlag', 'Schläge')} höher als am Anfang${u != null ? `, davor waren es ${nf(u)}` : ''}`,
          `Gleiche Leistung vorausgesetzt, lockere Teile langer Trainerfahrten. ${i ? `${a.n[i]} Fahrten davor, ${b.n[i]} jetzt.` : `Aus ${b.n[j]} Fahrten der letzten ${R.w} Wochen.`} Weniger Anstieg heißt bessere Ausdauer.`,
          {
            legend: T.legend([...(a.L.length ? [[DAVOR, wn, 'l']] : []), [JETZT, `letzte ${R.w} Wochen`, 'l']]),
            after: T.tab(
              ['Fahrt', ...B.BINS.slice(1).map(x => 'nach ' + x[2])],
              [...b.L, ...a.L].map(x => [dayBtn(x.a.date), ...x.z.slice(1).map(z => (z == null ? '–' : T.sign(z)))])
            )
          }
        )
      );
      plot('drift', el =>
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
          'h90',
          `VO2max: zuletzt ${nf(l.h90 / 60)} min über 90 % des Maximalpulses`,
          `Zeit über ${g90} bpm je VO2max-Einheit. Am meisten am ${D.short(m.date)}: ${nf(m.h90 / 60)} min.${weg ? ` ${pl(weg, 'Einheit fehlt', 'Einheiten fehlen')}, weil dort weniger als 70 % des Pulses in den Intervallen gültig sind.` : ''}`,
          {
            after: T.tab(
              ['Einheit', 'Titel', 'Über 90 %', 'Puls gültig'],
              V.slice()
                .reverse()
                .map(x => [dayBtn(x.a.date), x.p.title, x.a.ivq >= 70 ? nf(x.a.h90 / 60) + ' min' : 'nicht gewertet', x.a.ivq + ' %'])
            )
          }
        )
      );
      plot('h90', el =>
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
          'wps',
          `Sweet Spot: ${nf(z.w / z.h, 2)} Watt je Herzschlag, am Anfang ${nf(f.w / f.h, 2)}`,
          `Mittel aller Blöcke ab 8 Minuten zwischen 84 und 102 % der FTP, je Fahrt am Trainer, ohne VO2max und Tests. Zuletzt ${nf(z.w)} W bei ${nf(z.h)} bpm.`,
          {
            after: T.tab(
              ['Fahrt', 'Blöcke', 'Ø Watt', 'Ø Puls', 'Watt je Schlag'],
              P.slice()
                .reverse()
                .map(x => [dayBtn(x.a.date), x.n, nf(x.w) + ' W', nf(x.h) + ' bpm', nf(x.w / x.h, 2)])
            )
          }
        )
      );
      plot('wps', el =>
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
    plot('cad', el =>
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
        'cad',
        spaet
          ? `Spät in der Fahrt verlierst du ${nf(-mh)} rpm, früh nur ${nf(Math.max(0, -ml))}`
          : `Kadenz in langen Blöcken: ${d10.length === 1 ? 'einer' : d10.length} von ${pts.length} mit mehr als 10 rpm Verlust`,
        `Kadenz am Ende minus Anfang in ${pts.length} Blöcken von 14 bis 25 Minuten (ohne die 60-rpm-Blöcke), nach geleisteter Arbeit davor.${big != null ? ` Der ${d10.length === 1 ? 'einzige' : 'früheste'} Einbruch um mehr als 10 rpm kam nach ${nf(big)} kJ.` : ''}${spaet ? ' ' + sicher(p, pts.length) : ''}`,
        { wide: odd }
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
    const icon = { gut: ['ok', 'check'], ok: ['off', ''], schwach: ['warn', 'warn'] };
    return `<figure class="fig wide"><h3>Schlüsseleinheiten: ${nf(gut.length)} gut, ${nf(schw.length)} schwach, ${nf(K.length - gut.length - schw.length)} unauffällig</h3><p class="muted sm">Gut: Kadenz im letzten langen Block gehalten oder leichter als geplant. Schwach: weniger als 85 % der Belastungszeit, 8 rpm Kadenzverlust, schwerer als geplant oder Magenprobleme.</p>
  <p style="margin:6px 0 12px">${auff.length ? `Vor schwachen Einheiten war etwas anders: ${auff.map(x => `${esc(x.n)} ${nf(x.b, x.d)}${x.u ? ' ' + x.u : ''} statt ${nf(x.a, x.d)}`).join(', ')}. ${sicher(auff[0].p, gut.length + schw.length)}` : `Die Umstände vor guten und schwachen Einheiten unterscheiden sich bisher nicht klar. Dafür sind ${nf(schw.length)} schwache Einheiten noch zu wenige.`}</p>
  ${T.table(
    ['Tag', 'Einheit', 'Ergebnis', 'Form', '3 Tage davor', 'Beine', 'KH/h'],
    K.slice(-12)
      .reverse()
      .map(k => [
        dayBtn(k.p.date),
        k.p.title,
        {
          html: `<span class="st ${icon[k.u][0]}">${icon[k.u][1] ? ic(icon[k.u][1]) : ''}${esc(k.u === 'ok' ? 'unauffällig' : k.u)}</span>${[...k.s, ...k.g].length ? `<br><span class="muted sm">${esc([...k.s, ...k.g].join(', '))}</span>` : ''}`
        },
        k.x.form != null ? T.sign(k.x.form) + ' %' : '–',
        k.x.t3 != null ? nf(k.x.t3) + ' TSS' : '–',
        k.x.legs != null ? nf(k.x.legs) : '–',
        k.x.gh ? nf(k.x.gh) + ' g' : '–'
      ])
  )}</figure>`;
  }

  /* ---------- Zusammenhänge ---------- */
  const xLab = (k, v) =>
      B.X[k].bin
        ? v
          ? 'ja'
          : 'nein'
        : k === 'start'
          ? `${Math.floor(v)}:${String(Math.round((v % 1) * 60)).padStart(2, '0')} Uhr`
          : `${nf(v, B.X[k].d || 0)}${B.X[k].u ? ' ' + B.X[k].u : ''}`,
    yLab = (k, v) => `${nf(v, B.Y[k].d || 0)}${B.Y[k].u ? ' ' + B.Y[k].u : ''}`;
  function scatter(el, q) {
    const X = B.X[q.xk],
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
      h: 230,
      x0: X.bin ? -0.6 : x0 - px,
      x1: X.bin ? 1.6 : x1 + px,
      y0: y0 - py,
      y1: y1 + py,
      xt: X.bin ? [0, 1] : null,
      xf: X.bin ? v => (v ? 'ja' : 'nein') : null,
      yt: q.yk === 'legs' || q.yk === 'legs1' ? [1, 2, 3, 4, 5].filter(v => v >= y0 - 1 && v <= y1 + 1) : null,
      xn: `${X.n}${X.u && !X.bin ? ` (${X.u})` : ''}`,
      yn: B.Y[q.yk].achse || `${B.Y[q.yk].n}${B.Y[q.yk].u ? ` (${B.Y[q.yk].u})` : ''}`,
      c: JETZT,
      label: `${B.Y[q.yk].n} gegen ${X.n}`,
      lines: q.line && !X.bin ? [{ x0, y0: q.line.a + q.line.b * x0, x1, y1: q.line.a + q.line.b * x1, c: 'var(--ink2)', dash: 1 }] : [],
      pts: q.pts.map(p => {
        const k = p.x.toFixed(1) + '|' + p.y,
          n = (cnt[k] = (cnt[k] || 0) + 1);
        return {
          x: X.bin ? p.x + (n - 1) * 0.07 : p.x,
          y: p.y,
          t: `${D.day(p.a.date)} ${p.a.name}`,
          rows: [
            ['', yLab(q.yk, p.y), B.Y[q.yk].n],
            ['', xLab(q.xk, p.x), X.n]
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
    q.r == null
      ? `${WHY[q.why]} (${nf(q.n)}).`
      : Math.abs(q.r) < 0.3
        ? `Kein erkennbarer Zusammenhang in ${nf(q.n)} Tagen.`
        : `${B.say(q)}. ${B.stark(q.r).replace(/^./, c => c.toUpperCase())} in ${nf(q.n)} Tagen. ${sicher(q.p, q.n)}`;
  function bezug(E) {
    const P = B.pairs(E),
      top = P.top.slice(0, 4),
      xk = T.ui.xk || 'form',
      yk = T.ui.yk || 'legs',
      q = B.pair(E, xk, yk);
    top.forEach((t, i) => plot('z' + i, el => scatter(el, t)));
    if (q && q.n > 2) plot('zz', el => scatter(el, q));
    return `<section class="band" style="background:var(--soft)"><div class="wrap"><div><h2>Was hängt womit zusammen?</h2><p style="margin-top:8px;max-width:76ch">${P.all ? `Die App hat ${nf(P.all)} Kombinationen aus Umständen und Ergebnissen durchgerechnet. ${pl(P.top.length, 'fällt', 'fallen')} auf; ${nf(P.zufall)} davon wären schon durch Zufall zu erwarten. Ein Zusammenhang ist noch keine Ursache.` : 'Dafür braucht es mindestens 8 Tage mit Tages-Check.'}</p></div>
  ${top.length ? `<div class="figs">${top.map((t, i) => fig('z' + i, B.say(t), `${B.stark(t.r).replace(/^./, c => c.toUpperCase())}, ${nf(t.n)} Tage. ${sicher(t.p, t.n)}`)).join('')}</div>` : ''}
  <div class="panel"><h3>Selbst vergleichen</h3><div class="f2 form" style="margin:12px 0 4px"><label class="fld">Umstand<select data-a-change="xk">${Object.keys(
    B.X
  )
    .map(k => `<option value="${k}"${k === xk ? ' selected' : ''}>${esc(B.X[k].n)}</option>`)
    .join('')}</select></label><label class="fld">Ergebnis<select data-a-change="yk">${Object.keys(B.Y)
    .map(k => `<option value="${k}"${k === yk ? ' selected' : ''}>${esc(B.Y[k].n)}</option>`)
    .join(
      ''
    )}</select></label></div><p class="b" style="margin-top:12px">${esc(q ? satz(q) : 'Wähle zwei verschiedene Werte.')}</p>${q && q.n > 2 ? '<div class="plot" data-fig="zz"></div>' : ''}</div></div></section>`;
  }

  /* ---------- Verpflegung und Plantreue ---------- */
  function rest(E) {
    const o = [],
      gh = [...E.days.values()].filter(c => c.gh && c.stomach != null),
      ok = gh.filter(c => c.stomach === 0),
      top = ok.reduce((m, c) => Math.max(m, c.gh), 0);
    if (gh.length >= 4)
      o.push(
        fig(
          'gh',
          top ? `Bis ${nf(top)} g Kohlenhydrate pro Stunde ohne Beschwerden` : 'Verpflegung',
          `Aus ${gh.length} Einheiten mit Menge und Magenwert (0 nichts, 3 abgebrochen).`,
          {
            plot: false,
            after: T.table(
              ['KH pro Stunde', 'Einheiten', 'ohne Beschwerden', 'höchster Magenwert'],
              [
                [0, 50],
                [50, 70],
                [70, 80],
                [80, 90],
                [90, 200]
              ]
                .map(([a, b]) => {
                  const l = gh.filter(c => c.gh >= a && c.gh < b);
                  return l.length
                    ? [
                        b > 150 ? `${a} g oder mehr` : `${a}–${b - 1} g`,
                        l.length,
                        l.filter(c => c.stomach === 0).length,
                        Math.max(...l.map(c => c.stomach))
                      ]
                    : null;
                })
                .filter(Boolean)
            )
          }
        )
      );
    const by = {},
      n = E.rows.length,
      d = E.rows.filter(r => r.st === 'done').length;
    for (const r of E.rows) {
      const x = (by[r.p.type] = by[r.p.type] || { n: 0, d: 0, s: 0, i: 0, h: 0 });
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
    if (n)
      o.push(
        fig(
          'plan',
          `${nf(d)} von ${nf(n)} geplanten Einheiten gemacht (${nf((d / n) * 100)} %)`,
          'Seit Beginn des Plans, nach Art der Einheit. Die Dauer vergleicht nur erledigte Einheiten.',
          {
            plot: false,
            after: T.table(
              ['Art', 'Gemacht', 'Geplant', 'Dauer Ist / Soll', 'Deutlich härter'],
              Object.keys(by)
                .sort((a, b) => by[b].n - by[a].n)
                .map(k => [T.TY[k] || k, by[k].d, by[k].n, by[k].s ? nf((by[k].i / by[k].s) * 100) + ' %' : '–', by[k].h || '–'])
            )
          }
        )
      );
    return o;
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
      L0 = T.loadAt(b.from),
      L1 = T.loadAt(b.to < t ? b.to : t);
    return `<p style="max-width:76ch">${esc(b.goal)}</p><dl class="kpi" style="margin:18px 0 22px"><div><dt>Rad</dt><dd>${hh(ist)}<small>Ziel ~${hh(soll)}</small></dd></div><div><dt>Einheiten</dt><dd>${done} / ${R.length}<small>gemacht / geplant</small></dd></div><div><dt>FTP</dt><dd>${t1 ? nf(t1.ftp) + ' W' : t0 ? nf(t0.ftp) + ' W' : '–'}<small>${t1 && t0 ? `${T.sign(t1.ftp - t0.ftp)} W im Block` : t1 ? 'erster Messwert' : 'kein neuer Test'}</small></dd></div><div><dt>Fitness</dt><dd>${L1 ? nf(L1.c) : '–'}<small>${L0 && L1 ? `${T.sign(L1.c - L0.c)} seit Blockbeginn` : ''}</small></dd></div></dl>`;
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
    return `<section class="band"><h2>Notizen von Claude</h2><p class="muted" style="margin-top:4px">Von Claude geschrieben, nicht von der App gerechnet.</p>${
      I.length
        ? `<details style="margin-top:12px"><summary>${nf(I.length)} Erkenntnisse aus Logbuch und Gesprächen</summary><div class="ins" style="margin-top:16px">${GRP.map(
            ([k, n, c]) =>
              `<section style="--k:${c}"><h3>${n}</h3><ul>${I.filter(i => i.art === k)
                .map(note)
                .join('')}</ul></section>`
          ).join('')}</div></details>`
        : ''
    }${rb.map(b => `<details><summary>Rückblick ${esc(b.name)}</summary><p style="max-width:76ch;margin:8px 0 14px">${T.br(b.sum)}</p></details>`).join('')}${sv.map(x => `<details><summary>${esc(D.short(x.date))} ${esc(x.titel)}</summary><p class="ans">${esc(x.text)}</p><button type="button" class="btn q" data-a="unkeep" data-id="${esc(x.id)}" style="margin:10px 0">Löschen</button></details>`).join('')}</section>`;
  }

  /* ---------- Seite ---------- */
  T.viewAna = function (el) {
    jobs = [];
    const E = T.env(),
      R = range(),
      C = B.changes(E, R.jetzt, R.davor),
      t = D.today(),
      bs = T.blocks().filter(b => b.from <= t),
      cur = bs.find(b => b.id === T.ui.blk) || bs[bs.length - 1];
    const p = puls(E, R),
      k = kadenz(E, p.length % 2 === 0),
      s = schluessel(E),
      r = rest(E),
      z = bezug(E);
    el.innerHTML = `${head(R, C)}<section class="band" style="background:var(--soft)"><h2 style="margin-bottom:22px">Puls, Leistung und Ermüdung</h2><div class="figs">${p.concat(k).join('')}</div></section>
  <section class="band"><div class="figs">${s}${r.join('')}</div></section>${z}
  ${cur ? `<section class="band"><div class="head"><h2>Rückblick: ${esc(cur.name)}</h2><div class="seg" role="group" aria-label="Block">${bs.map(b => `<button type="button" data-a="blk" data-id="${esc(b.id)}" aria-pressed="${b === cur}">${esc(b.name)}</button>`).join('')}</div></div>${T.blockView(cur)}</section>` : ''}
  ${T.askHtml ? `<section class="band" style="background:var(--soft)">${T.askHtml()}</section>` : ''}${claude()}`;
    for (const j of jobs) j(el);
    jobs = [];
    if (T.askDraw) T.askDraw();
  };
  Object.assign(T.ACT, {
    wochen: b => T.go({ wochen: +b.dataset.n }, true),
    unkeep: b => {
      const id = b.dataset.id,
        o = S.coach.get(id);
      T.del('coach', id).catch(() => {});
      T.toast('Antwort gelöscht', () => {
        T.put('coach', id, o).catch(() => {});
        T.refresh();
      });
      T.refresh();
    }
  });
  document.addEventListener('change', e => {
    const x = e.target;
    if (x.dataset.geprueft != null) T.go({ nurGeprueft: x.checked }, true);
    else if (x.dataset.aChange === 'xk' || x.dataset.aChange === 'yk') T.go({ [x.dataset.aChange]: x.value }, true);
  });
})();
