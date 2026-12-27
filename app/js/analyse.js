/* Vertiefung auf der Seite „Fortschritt“: zeigt, was befunde.js aus den Daten rechnet. Kacheln, Hinweise und Notizen für alle
   Sportarten, dazu Puls, Schlüsseleinheiten, Zusammenhänge und Rückblick fürs Rad. Den Aufbau der Seite bestimmt progress.js */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    S = T.S,
    B = T.B,
    esc = T.esc,
    ic = T.ic,
    nf = T.nf,
    hh = T.hh;
  const JETZT = 'var(--ride)',
    DAVOR = 'var(--swim)';
  const pl = (n, a, b) => `${nf(n)} ${n === 1 ? a : b}`;
  const sicher = (p, n) => (p == null ? '' : `Sicherheit: ${B.sicher(p, n)}${B.sicher(p, n) === 'gering' ? ', kann Zufall sein' : ''}.`);
  const fig = T.fig;
  const dayBtn = x => ({
    html: `<button type="button" class="lnk" data-a="day" data-d="${x.date}" data-id="${esc(x.id)}">${esc(D.day(x.date))}</button>`
  });
  const plot = (id, f) => T.jobs.push(() => f(T.$('#' + id)));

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
  const zeiten = (R, k) =>
    T.legend([
      [DAVOR, `${R.w} Wochen davor`, k],
      [JETZT, `letzte ${R.w} Wochen`, k]
    ]);
  // Welche Werte als Kachel zuerst dran sind, höchstens vier. Alle anderen stehen in der Tabelle darunter
  const ZUERST = { alle: ['legs', 'sleep', 'plan', 'std'], ride: ['b1200', 'h150', 'b300', 'dec', 'wps', 'kad'] };
  // Was sich in den Werten dieser Sportart verändert hat
  function kacheln(E, R, sp) {
    const rang = c => ((ZUERST[sp] || []).indexOf(c.w.k) + 100) % 100,
      C = B.changes(E, R.jetzt, R.davor).filter(c => c.w.sp === sp),
      l = C.filter(c => c.u !== 'duenn')
        .sort((a, b) => rang(a) - rang(b))
        .slice(0, 4),
      kachel = c => {
        plot('a-w-' + c.w.k, el =>
          T.spark(el, { v: B.verlauf(E, c.w, R.davor[0], R.jetzt[1], 7 * R.k, c.ort), cut: R.w / R.k, bars: c.w.saeule })
        );
        return `<li><h3>${esc(c.n)}</h3><p class="wert"><b class="num">${esc(wert(c.w, c.b))}</b> <span class="muted sm num">statt ${esc(wert(c.w, c.a))}</span></p><div id="a-w-${c.w.k}"></div>${urteil(c).html}</li>`;
      };
    if (!l.length) return '';
    return `<section class="band" style="background:var(--soft)"><h2>Was sich verändert hat</h2>${zeiten(R)}<ul class="kacheln">${l.map(kachel).join('')}</ul>${T.mehr(
      `„Eher“ heißt: Der Unterschied könnte noch Zufall sein. „Noch unklar“: Die Werte streuen zu stark.${sp === 'ride' ? ' Puls bei 150 W und Entkopplung vergleichen nur indoor mit indoor oder outdoor mit outdoor. Bestwerte von draußen sind auf Indoor-Watt umgerechnet.' : ''} Ein Punkt in der Kurve oder eine Säule steht für ${R.k === 1 ? 'eine Woche' : `${nf(R.k)} Wochen`}.`,
      T.table(
        ['Wert', 'Davor → jetzt', 'Urteil', 'Messungen'],
        C.map(c => [
          c.n,
          { html: `<span class="num">${esc(wert(c.w, c.a))} → <b>${esc(wert(c.w, c.b))}</b></span>` },
          urteil(c),
          `${c.na} / ${c.nb}`
        ]),
        'chg3'
      )
    )}</section>`;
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
    return `<div class="panel ride"><h3>Pulsdaten</h3><ul class="muskeln breit">${zeile('Gültig', ok, all, `${nf(ok / 3600)} von ${nf(all / 3600)} h`)}${zeile('Von dir geprüft', done, H.length, `${nf(done)} von ${nf(H.length)}`)}</ul>
  ${next && S.owner !== false ? `<div class="row" style="margin-top:14px"><button type="button" class="btn" data-a="pulsnext" data-id="${esc(next.id)}">${done ? 'Weiter prüfen' : 'Jetzt prüfen'}</button></div>` : ''}
  <label class="sw" style="margin-top:12px"><input type="checkbox" data-geprueft${T.ui.nurGeprueft ? ' checked' : ''}>Nur von mir geprüfte Einheiten verwenden</label>
  ${T.mehr('Nur gültige Abschnitte zählen in den Auswertungen. Der Rest ist als unglaubwürdig markiert, zum Beispiel weil der Brustgurt aussetzt. Solange du eine Einheit nicht geprüft hast, gilt der Vorschlag der App.')}</div>`;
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
          `Indoor: ${q.A.length} Fahrten davor, ${q.C.length} jetzt. ${sicher(q.p, q.A.length + q.C.length)}`,
          {
            legend: zeiten(R),
            info: `${eq ? '' : `Bei gleichem Puls trittst du rund ${w} W ${d < 0 ? 'mehr' : 'weniger'} als in den ${wn}. `}Gezeigt sind gleichmäßige 5-Minuten-Stücke indoor bis Minute 80.`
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
          'Puls bei gleicher Leistung: noch zu wenig gültige Fahrten',
          `Es braucht je Zeitraum 3 Fahrten indoor, davor sind es ${q.A.length}, jetzt ${q.C.length}.`,
          { plot: false }
        )
      );
    return h;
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
      K.length > 1 ? `${nf(K.length)} Einheiten, die neueste zuletzt` : 'Eine Einheit',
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
    if (!P.all) return '<p class="muted">Dafür braucht es mindestens 8 Tage mit Tages-Check.</p>';
    if (q && q.n > 2) plot('a-zz', el => scatter(el, q));
    const zelle = (x, y) => {
      if (x === y) return '<span></span>';
      const z = alle.get(x + '|' + y),
        an = x === xk && y === yk,
        r = z ? z.r : 0;
      return `<button type="button" data-a="paar" data-x="${x}" data-y="${y}" aria-pressed="${an}"${auf.has(x + '|' + y) ? ' class="auf"' : ''} style="--f:${r > 0 ? JETZT : DAVOR};--p:${Math.round(Math.abs(r) * 60)}%" aria-label="${esc(`${art.X[x].n} und ${art.Y[y].n}: ${z ? T.sign(r, 1) : 'zu wenig Daten'}`)}">${z ? (Math.abs(r) < 0.05 ? '0' : T.sign(r, 1)) : '·'}</button>`;
    };
    return `<div class="figs"><figure class="fig"><h3>Was hängt womit zusammen?</h3><p class="muted sm">${nf(P.top.length)} von ${nf(P.all)} Paaren fallen auf, etwa ${nf(P.zufall)} davon wären Zufall.</p>
  <div class="heat" style="--n:${Y.length}"><span></span>${Y.map(y => `<span class="k">${esc(name(art.Y[y]))}</span>`).join('')}${Object.keys(
    art.X
  )
    .map(x => `<span class="z">${esc(name(art.X[x]))}</span>${Y.map(y => zelle(x, y)).join('')}`)
    .join('')}</div>${T.legend([
    [JETZT, 'steigt mit'],
    [DAVOR, 'sinkt mit'],
    ['var(--ink)', 'fällt auf', 'ring']
  ])}${T.mehr(`${art === B.TAG ? 'Jeder Tag mit Tages-Check zählt einmal, egal in welcher Sportart. ' : ''}Links steht der Umstand, oben das Ergebnis. ±1 wäre ein vollkommener Zusammenhang, 0 gar keiner. Ein Punkt heißt: zu wenig Daten. Bei Beinen und Gefühl heißt ein höherer Wert schwerer, bei der Kadenz heißt er weniger Verlust. Ein Zusammenhang ist noch keine Ursache.`)}</figure>
  <figure class="fig" id="a-paar"><h3>${esc(q && q.r != null && Math.abs(q.r) >= 0.3 ? B.say(q) : `${art.X[xk].n} und ${art.Y[yk].n}`)}</h3><p class="muted sm">${esc(satz(q))}</p>${q && q.n > 2 ? '<div class="plot" id="a-zz"></div>' : ''}</figure></div>`;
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
  // Geplant und gemacht: ein Balken je Sportart, in der Tabelle darunter jede Art von Einheit
  function planTreue(E) {
    const G = {},
      zu = (o, k, r) => {
        const x = (o[k] = o[k] || { n: 0, d: 0, soll: 0, ist: 0, hart: 0, art: {} });
        x.n++;
        if (r.st !== 'done') return x;
        x.d++;
        if (r.acts.length && r.p.sport !== 'gym') {
          x.soll += r.p.dur;
          x.ist += T.sum(r.acts, a => a.sec);
          if ((T.verdict(r.p, r.acts) || {}).k === 'hard') x.hart++;
        }
        return x;
      };
    for (const r of E.rows) zu(zu(G, r.p.sport, r).art, r.p.type, r);
    const viel = o => Object.keys(o).sort((a, b) => o[b].n - o[a].n),
      sp = viel(G),
      n = T.sum(sp, s => G[s].n),
      d = T.sum(sp, s => G[s].d),
      name = (s, k) => (['lauf', 'schwimm', 'kraft'].includes(k) ? T.SP[s] : `${T.SP[s]}: ${T.TY[k] || k}`);
    return (
      n && [
        'plan',
        'Geplant und gemacht',
        `${nf(d)} von ${nf(n)} Einheiten, ${nf((d / n) * 100)}\u00a0%`,
        () => [
          fig('', '', 'Seit Beginn des Plans', {
            wide: 1,
            plot: false,
            body: balken(sp.map(s => zeile(T.SP[s] || s, G[s].d, G[s].n, G[sp[0]].n, `${G[s].d} von ${G[s].n}`, s))),
            info: 'Die Dauer vergleicht nur erledigte Einheiten.',
            tab: T.table(
              ['Einheit', 'Gemacht', 'Geplant', 'Dauer Ist / Soll', 'Deutlich härter'],
              sp.flatMap(s =>
                viel(G[s].art).map(k => {
                  const x = G[s].art[k];
                  return [name(s, k), x.d, x.n, x.soll ? nf((x.ist / x.soll) * 100) + ' %' : '–', x.hart || '–'];
                })
              )
            )
          })
        ]
      ]
    );
  }

  /* ---------- Rückblick je Phase ---------- */
  // Ziel, vier Zahlen und was Claude nach dem Abschluss dazu geschrieben hat
  function rueckblick(b) {
    const t = D.today(),
      ms = (b.weeks || []).filter(w => w.from <= t),
      R = T.env().rows.filter(r => r.p.date >= b.from && r.p.date <= b.to),
      done = R.filter(r => r.st === 'done').length,
      ist = T.sum(ms, w => T.weekStat(w.from).ist.ride),
      soll = T.sum(ms, w => w.h * 3600),
      ft = T.tests().filter(x => x.ftp),
      t0 = ft.filter(x => x.date < b.from).slice(-1)[0],
      t1 = ft.filter(x => x.date >= b.from && x.date <= b.to).slice(-1)[0],
      L0 = T.loadAt(b.from, 'ride'),
      L1 = T.loadAt(b.to < t ? b.to : t, 'ride'),
      zahl = (n, w, k) => `<div><dt>${n}</dt><dd>${w}<small>${k}</small></dd></div>`;
    return `<p class="muted" style="max-width:76ch">${esc(b.goal)}</p><dl class="kpi" style="margin:18px 0 0">${zahl('Rad', hh(ist), `Ziel ~${hh(soll)}`)}${zahl('Einheiten', `${done} / ${R.length}`, 'gemacht / geplant')}${zahl(
      'FTP',
      t1 || t0 ? nf((t1 || t0).ftp) + ' W' : '–',
      t1 && t0 ? `${T.sign(t1.ftp - t0.ftp)} W im Block` : t1 ? 'erster Messwert' : 'kein neuer Test'
    )}${zahl('Rad-Fitness', L1 ? nf(L1.c) : '–', L0 && L1 ? `${T.sign(L1.c - L0.c)} seit Blockbeginn` : '')}</dl>${b.sum ? `<p style="max-width:76ch;margin-top:18px">${T.br(b.sum)}</p>` : ''}`;
  }
  function block() {
    const bs = T.blocks().filter(b => b.from <= D.today()),
      cur = bs.find(b => b.id === T.ui.blk) || bs[bs.length - 1];
    return (
      cur && [
        'block',
        'Rückblick je Phase',
        'Ziel, Stunden, Einheiten, FTP und Fitness',
        () =>
          `<div class="head"><h3>${esc(cur.name)}</h3>${
            bs.length > 1
              ? `<div class="seg" role="group" aria-label="Phase">${bs.map(b => `<button type="button" data-a="blk" data-id="${esc(b.id)}" aria-pressed="${b === cur}">${esc(b.name)}</button>`).join('')}</div>`
              : ''
          }</div>${rueckblick(cur)}`
      ]
    );
  }

  /* ---------- Notizen von Claude ---------- */
  const note = i =>
    `<li><h3>${esc(i.titel)}</h3><p>${esc(i.text)}</p>${i.folge ? `<p class="fo">${esc(i.folge)}</p>` : ''}${i.sicher || i.beleg ? `<p class="be">${esc([i.sicher, i.beleg].filter(Boolean).join(', '))}</p>` : ''}</li>`;
  const GRP = [
    ['gut', 'Das funktioniert', 'var(--good)'],
    ['schwierig', 'Das bremst dich', 'var(--bad)'],
    ['offen', 'Noch offen', 'var(--ink)']
  ];
  function notizen() {
    const I = [...S.insight.values()].sort((a, b) => a.pos - b.pos),
      sv = [...S.coach.values()].filter(x => x.art === 'antwort').sort((a, b) => (a.at < b.at ? 1 : -1)),
      gruppe = ([k, n, c]) => {
        const l = I.filter(i => i.art === k);
        return l.length ? `<section style="--k:${c}"><h3>${n}</h3><ul>${l.map(note).join('')}</ul></section>` : '';
      };
    if (!I.length && !sv.length) return null;
    return [
      'notizen',
      'Notizen von Claude',
      [I.length && pl(I.length, 'Erkenntnis', 'Erkenntnisse'), sv.length && pl(sv.length, 'Antwort', 'Antworten')]
        .filter(Boolean)
        .join(', '),
      () =>
        `${I.length ? `<div class="ins">${GRP.map(gruppe).join('')}</div>` : ''}${sv.map(x => `<details><summary>${esc(D.short(x.date))} ${esc(x.titel)}</summary><p class="ans">${esc(x.text)}</p><button type="button" class="btn q" data-a="unkeep" data-id="${esc(x.id)}" style="margin:10px 0">Löschen</button></details>`).join('')}`
    ];
  }

  // Bausteine der Seite „Fortschritt“
  T.ANA = {
    ...{ kacheln, hinweise, notizen, bezug, planTreue, block, sicher, dayBtn },
    puls: (E, R, mehr) => [...puls(E, R), ...mehr, pulsdaten()],
    einheiten: E => [schluessel(E), verpflegung(E)]
  };
  Object.assign(T.ACT, {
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
