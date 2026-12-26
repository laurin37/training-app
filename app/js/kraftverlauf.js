/* Rückblick auf das Krafttraining (Fortschritt, Kraft): Kalender, Gewichte je Übung, Sätze pro Woche und Muskel, Bestwerte */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    K = T.K,
    esc = T.esc,
    ic = T.ic,
    nf = T.nf,
    viele = (n, eins, mehr) => `${nf(n)} ${n === 1 ? eins : mehr}`;
  // Drei Stufen der Kraft-Farbe: Oberkörper, Unterkörper, Rumpf. Auf Unterscheidbarkeit geprüft, hell und dunkel
  const mix = p => `color-mix(in oklab, var(--gym) ${p}%, var(--paper))`,
    FARBEN = ['var(--gym)', mix(48), mix(70), 'var(--other)'];
  // Was im Diagramm steht: [Name der Linie, Einheit, Erklärung]
  const MASS = {
    kg: [
      'Gewicht im besten Satz',
      'kg',
      'Dazu das geschätzte Maximum für eine Wiederholung (nach Epley). Es steigt auch, wenn du mit gleichem Gewicht mehr schaffst.'
    ],
    plus: ['Zusatzgewicht', 'kg', 'Schwerstes Zusatzgewicht je Training. 0 kg heißt: nur mit dem eigenen Körper.'],
    hilfe: ['Hilfsgewicht', 'kg', 'Das Gewicht hilft dir. Je tiefer die Linie, desto stärker bist du.'],
    wdh: ['Wiederholungen', 'Wdh.', 'Meiste Wiederholungen in einem Satz.']
  };

  function verlauf(r, reihen, jobs) {
    const l = r.l,
      m = K.mass(l),
      zeit = m === 'wdh' && K.zeit(l[0].n),
      [name, einheit, info] = zeit ? ['Längster Satz', 's', 'Längster Satz in Sekunden.'] : MASS[m],
      best = K.spitze(l, m),
      satz = x => K.satz(...K.top(x, m), x.n),
      t = K.trend(l),
      ende = l[l.length - 1],
      punkt = x => K.top(x, m)[m === 'wdh' ? 1 : 0],
      werte = l.flatMap(x => (m === 'kg' ? [punkt(x), K.wert(x, m)] : [punkt(x)])),
      tief = Math.min(...werte),
      hoch = Math.max(...werte),
      luft = 5 - (hoch - tief) / 2; // Mindestens 10 kg hoch, sonst sähe ein Kilo mehr oder weniger riesig aus
    jobs.push(() =>
      T.timeChart(T.$('#c-ex'), {
        h: 250,
        left: 46,
        unit: einheit,
        fmt: v => K.zahl(v),
        ...(luft > 0 ? { y0: Math.max(0, tief - luft), y1: hoch + luft } : {}),
        label: `${r.n}: ${name} je Training`,
        series: [
          ...(m === 'kg' ? [{ n: 'geschätztes Maximum', c: mix(70), pts: l.map(x => [x.d, Math.round(K.wert(x, m))]), dash: 1 }] : []),
          {
            n: name,
            c: 'var(--gym)',
            pts: l.map(x => [x.d, punkt(x), K.saetze(x.s, x.n)]),
            dots: 1,
            lab: [0, l.length - 1]
          }
        ]
      })
    );
    return `<figure class="fig wide gym"><label class="fld wahl"><span>Übung</span><select data-a-change="ex">${reihen
      .map(x => `<option${x === r ? ' selected' : ''} value="${esc(x.n)}">${esc(x.n)} (${x.l.length}×)</option>`)
      .join('')}</select></label>
      <h3>${esc(r.n)}: ${l.length < 2 ? '' : 'zuletzt '}${satz(ende)}</h3>
      <p class="muted sm">${best === ende ? 'Das ist der Bestwert in diesem Zeitraum.' : `Bestwert am ${D.short(best.d)}: ${satz(best)}.`} ${
        t
          ? t.gut
            ? `Entwicklung: ${t.t.replace(' ', '\u00a0')}.`
            : 'Stärke gehalten.'
          : 'Für eine Entwicklung sind es noch zu wenig Trainings.'
      }</p>
      ${
        m === 'kg'
          ? T.legend([
              ['var(--gym)', name, 'l'],
              [mix(70), 'geschätztes Maximum', 'd']
            ])
          : ''
      }<div class="plot" id="c-ex"></div>${T.mehr(
        `${info}${t && t.gut ? ' Die Entwicklung vergleicht die ersten und die letzten Trainings.' : ''}`,
        T.table(
          ['Datum', 'Alle Sätze', ...(m === 'kg' ? ['Geschätztes Maximum'] : [])],
          l
            .slice()
            .reverse()
            .map(x => [D.mid(x.d), K.saetze(x.s, x.n), ...(m === 'kg' ? [nf(K.wert(x, m)) + ' kg'] : [])])
        )
      )}</figure>`;
  }

  // Wochen im Schnitt: nur ganze, seit dem ersten Training. In der allerersten Woche zählt die laufende
  function schnitt(acts, von, heute) {
    const l = K.wochen(acts, von, heute),
      ganz = l.slice(0, -1);
    return { l, ganz, w: ganz.length || 1, von: l[0].x, bis: ganz.length ? D.add(l[l.length - 1].x, -1) : heute };
  }

  // Monat mit gemachten und geplanten Trainings
  const monat = function (f) {
    const heute = D.today(),
      von = D.mon(f),
      ende = D.add(D.addM(f, 1), -1),
      l = T.gymActs().filter(a => a.date >= f && a.date <= ende),
      { w, n } = K.haeufig(T.acts(), heute);
    let h = D.WD.map(x => `<div class="wh">${x}</div>`).join('');
    for (let d = von; d <= ende || D.dow(d); d = D.add(d, 1)) {
      if (d < f || d > ende) {
        h += '<div></div>';
        continue;
      }
      const x = T.dayOf(d),
        gemacht = l.filter(a => a.date === d),
        geplant = x.rows.filter(r => r.p.sport === 'gym' && T.stateOf(r.p, r.acts, heute) === 'planned').map(r => r.p),
        da = gemacht.length ? gemacht : geplant,
        namen = da.map(e => e.name || e.title);
      h += namen.length
        ? `<button type="button" class="kt ${gemacht.length ? 'ja' : 'soll'}${d === heute ? ' heute' : ''}" data-a="day" data-d="${d}"${da.length === 1 ? ` data-id="${esc(da[0].id)}"` : ''} aria-label="${esc(`${D.long(d)}: ${namen.join(', ')}, ${gemacht.length ? 'gemacht' : 'geplant'}`)}">${+d.slice(8)}<span>${esc(K.kurz(namen[0]))}</span></button>`
        : `<div class="kt${d === heute ? ' heute' : ''}">${+d.slice(8)}</div>`;
    }
    const saetze = T.sum(l, a => a.sets);
    return `<figure class="fig gym"><div class="head eng"><h3>${D.ML[+f.slice(5, 7) - 1]} ${f.slice(0, 4)}</h3><div class="row"><button type="button" class="ib" data-a="gmonat" data-n="-1" aria-label="Monat zurück">${ic('left')}</button><button type="button" class="ib" data-a="gmonat" data-n="1" aria-label="Monat weiter">${ic('right')}</button></div></div>
    <div class="kmo gym">${h}</div><p style="margin-top:12px">${viele(l.length, 'Training', 'Trainings')} in diesem Monat${saetze ? `, ${viele(saetze, 'Satz', 'Sätze')}` : ''}.${w > 1 ? ` Im Schnitt ${nf(n / w, 1)} pro Woche in den letzten ${w} Wochen.` : ''}</p><p class="muted sm">Gefüllt: gemacht. Umrandet: geplant.</p></figure>`;
  };

  T.keinKraft = (wann = '') =>
    `<div class="empty"><h2>Noch kein Krafttraining ${wann}</h2><p style="margin-top:8px">Starte ein Training unter „Kraft“ oder trag ein altes nach. Danach stehen hier Gewichte, Sätze und Bestwerte.</p><div class="row" style="margin-top:16px"><button type="button" class="btn" data-a="go" data-v="kraft">${T.ic('gym', 's')}Zum Krafttraining</button></div></div>`;
  T.progKraft = function (von, jobs) {
    const heute = D.today(),
      A = T.gymActs().filter(a => a.date >= von && a.date <= heute && Array.isArray(a.ex) && a.ex.length);
    if (!A.length) return T.keinKraft('in diesem Zeitraum');
    const namen = K.namen(T.gymPlans()),
      reihen = K.reihen(K.verlauf(A, namen)),
      ohne = A.some(a => a.leicht) ? ' Bewusst leichte Trainings sind nicht dabei.' : '',
      gewaehlt = reihen.find(r => r.n === T.ui.ex) || reihen.find(r => r.l.length > 3 && K.uebung(r.l[0].n).schwer === 3) || reihen[0],
      S = schnitt(T.gymActs(), A[0].date, heute),
      inW = T.gymActs().filter(a => a.date >= S.von && a.date <= S.bis),
      je = x => x / S.w,
      saetze = T.sum(inW, a => a.sets || 0),
      geplant = T.plans().filter(p => p.sport === 'gym' && p.type !== 'ruhe' && p.date >= S.von && p.date <= S.bis).length,
      // Bestwerte zählen gegen alles, was jemals davor war, nicht nur gegen den gewählten Zeitraum
      alle = new Map([...K.verlauf(T.gymActs(), namen)].map(([k, l]) => [k, K.sauber(l)])),
      rekorde = K.rekorde(alle).filter(x => x.d >= von),
      M = K.muskeln(inW),
      gross = Math.max(10, ...Object.values(M.je).map(je)),
      andere = S.l.some(w => w.v[3]),
      bereiche = K.BEREICH.slice(0, andere ? 4 : 3);
    const zeitraum = S.ganz.length ? `in ${viele(S.w, 'ganzen Woche', 'ganzen Wochen')}` : 'in dieser Woche';
    jobs.push(() =>
      T.weekBars(T.$('#c-sets'), {
        h: 230,
        label: 'Arbeitssätze pro Woche',
        cols: FARBEN,
        names: bereiche,
        rows: S.l.map(w => ({
          x: w.x,
          v: w.v.slice(0, bereiche.length),
          note: w.n ? viele(w.n, 'Training', 'Trainings') : 'kein Training'
        }))
      })
    );
    return `<dl class="kpi" style="margin-bottom:26px">
      <div><dt>Trainings pro Woche</dt><dd>${nf(je(inW.length), 1)}<small>${viele(inW.length, 'Training', 'Trainings')} ${zeitraum}</small></dd></div>
      <div><dt>Geplant pro Woche</dt><dd>${geplant ? nf(je(geplant), 1) : '–'}<small>${geplant ? 'laut Kalender' : 'nichts im Kalender'}</small></dd></div>
      <div><dt>Sätze pro Woche</dt><dd>${nf(je(saetze))}<small>ohne Aufwärmsätze</small></dd></div>
      <div><dt>Neue Bestwerte</dt><dd>${nf(rekorde.length)}<small>${rekorde.length ? `zuletzt am ${D.short(rekorde[0].d)}` : 'in diesem Zeitraum'}</small></dd></div>
    </dl>
    <div class="figs">${verlauf(gewaehlt, reihen, jobs)}
      ${monat(T.ui.gm || D.first(heute))}
      ${T.fig('c-sets', `${nf(je(saetze))} Sätze pro Woche im Schnitt`, '', {
        info: 'Arbeitssätze je Woche. Weniger Beinsätze vor harten Radwochen sind Absicht.',
        legend: T.legend(bereiche.map((n, i) => [FARBEN[i], n])),
        tab: T.table(
          ['Woche ab', 'Trainings', ...bereiche],
          S.l
            .slice()
            .reverse()
            .map(w => [D.mid(w.x), nf(w.n), ...w.v.slice(0, bereiche.length).map(x => nf(x))])
        )
      })}
      <figure class="fig gym"><h3>Sätze pro Woche je Muskelgruppe</h3><p class="muted sm">Schnitt ${zeitraum}, Strich bei 10 Sätzen</p>
        <ul class="muskeln">${Object.entries(M.je)
          .map(
            ([k, x]) =>
              `<li><span>${K.GRUPPEN[k]}</span><span class="spur" aria-hidden="true"><i style="width:${(je(x) / gross) * 100}%"></i><b style="left:${(10 / gross) * 100}%"></b></span><strong class="num">${nf(je(x), 1)}</strong></li>`
          )
          .join(
            ''
          )}</ul>${M.fremd ? `<p class="muted sm" style="margin-top:8px">${viele(M.fremd, 'Satz gehört', 'Sätze gehören')} zu Übungen, deren Muskeln die App nicht kennt.</p>` : ''}${T.mehr('Der Hauptmuskel einer Übung zählt ganz, ein Hilfsmuskel halb. 10 Sätze sind ein üblicher Richtwert zum Aufbauen. Zum Halten reicht deutlich weniger.')}</figure>
      <figure class="fig wide"><h3>Alle Übungen</h3><p class="muted sm">Antippen zeigt den Verlauf oben.</p>
        <ul class="ueb wahl breit">${reihen
          .map(r => {
            const m = K.mass(r.l),
              s = x => K.satz(...K.top(x, m), x.n),
              t = K.trend(r.l);
            return `<li><button type="button" data-a="guebung" data-n="${esc(r.n)}"><b>${esc(r.n)}</b><span class="${t && t.gut ? 'b' : 'muted'} num">${t ? t.t : 'zu wenig Daten'}</span>${T.ic('prog', 's')}<small>${r.l.length > 1 ? `${s(r.l[0])} → ` : ''}${s(r.l[r.l.length - 1])} · ${viele(r.l.length, 'Training', 'Trainings')}</small></button></li>`;
          })
          .join(
            ''
          )}</ul>${T.mehr(`Bester Satz am Anfang und am Ende des Zeitraums. Rechts die Entwicklung vom Schnitt der ersten zu dem der letzten Trainings (je höchstens drei): bei Gewichten das geschätzte Maximum, sonst Wiederholungen oder Zusatzgewicht.${ohne}`)}</figure>
      ${
        rekorde.length
          ? `<figure class="fig wide"><h3>Neueste Bestwerte</h3>        <ul class="ueb breit">${rekorde
              .slice(0, 10)
              .map(
                x => `<li><b>${esc(x.n)}</b><span class="num">${K.satz(x.kg, x.r, x.n)}</span><small>${D.mid(x.d)} · ${x.t}</small></li>`
              )
              .join(
                ''
              )}</ul>${rekorde.length > 10 ? `<p class="muted sm" style="margin-top:8px">und ${viele(rekorde.length - 10, 'weiterer', 'weitere')}</p>` : ''}</figure>`
          : ''
      }</div>`;
  };
  T.ACT.gmonat = b => T.go({ gm: D.addM(T.ui.gm || D.first(D.today()), +b.dataset.n) }, true);
  // Antippen in der Liste zeigt den Verlauf der Übung im Diagramm darüber
  T.ACT.guebung = b => {
    T.go({ ex: b.dataset.n }, true);
    T.$('[data-a-change="ex"]').focus({ preventScroll: true });
    T.$('#c-ex').closest('figure').scrollIntoView({ block: 'start' });
  };
})();
