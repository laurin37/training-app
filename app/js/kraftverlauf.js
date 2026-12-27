/* Rückblick auf das Krafttraining (Fortschritt, Kraft): Verlauf einer Übung, Sätze je Muskelgruppe, alle Übungen mit Bestwert */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    K = T.K,
    esc = T.esc,
    nf = T.nf,
    viele = (n, eins, mehr) => `${nf(n)} ${n === 1 ? eins : mehr}`;
  const HELL = 'color-mix(in oklab, var(--gym) 70%, var(--paper))';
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
          ...(m === 'kg' ? [{ n: 'geschätztes Maximum', c: HELL, pts: l.map(x => [x.d, Math.round(K.wert(x, m))]), dash: 1 }] : []),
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
    return `<figure class="fig gym"><label class="fld wahl"><span>Übung</span><select data-a-change="ex">${reihen
      .map(x => `<option${x === r ? ' selected' : ''} value="${esc(x.n)}">${esc(x.n)} (${x.l.length}×)</option>`)
      .join('')}</select></label>
      <h3>${esc(r.n)}: ${l.length < 2 ? '' : 'zuletzt '}${satz(ende)}</h3>
      <p class="muted sm">${best === ende ? 'Bestwert in diesem Zeitraum.' : `Bestwert am ${D.short(best.d)}: ${satz(best)}.`} ${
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
              [HELL, 'geschätztes Maximum', 'd']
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

  T.keinKraft = (wann = '') =>
    `<div class="empty"><h2>Noch kein Krafttraining ${wann}</h2><p style="margin-top:8px">Starte ein Training unter „Kraft“ oder trag ein altes nach. Danach stehen hier Gewichte, Sätze und Bestwerte.</p><div class="row" style="margin-top:16px"><button type="button" class="btn" data-a="go" data-v="kraft">${T.ic('gym', 's')}Zum Krafttraining</button></div></div>`;
  T.progKraft = function (Z, jobs) {
    const heute = D.today(),
      A = T.gymActs().filter(a => a.date >= Z.from && a.date <= heute && Array.isArray(a.ex) && a.ex.length);
    if (!A.length) return { haupt: [], leer: T.keinKraft('in diesem Zeitraum') };
    const namen = K.namen(T.gymPlans()),
      reihen = K.reihen(K.verlauf(A, namen)),
      gewaehlt = reihen.find(r => r.n === T.ui.ex) || reihen.find(r => r.l.length > 3 && K.uebung(r.l[0].n).schwer === 3) || reihen[0],
      // stärker, gehalten, schwächer, zu wenig Daten, darin die größte Veränderung zuerst
      rang = t => (t ? 10 * t.gut + (t.m === 'kg' ? t.p / 1e3 : 0) : -99),
      liste = reihen.map(r => ({ ...r, t: K.trend(r.l) })).sort((a, b) => rang(b.t) - rang(a.t)),
      zahl = g => liste.filter(r => r.t && r.t.gut === g).length,
      da = liste.filter(r => r.t).length,
      befund = da
        ? [`${zahl(1)} von ${viele(da, 'Übung', 'Übungen')} stärker`, zahl(0) && `${zahl(0)} gehalten`, zahl(-1) && `${zahl(-1)} schwächer`]
            .filter(Boolean)
            .join(', ')
        : 'Entwicklung und Bestwert, ab vier Trainings je Übung';
    return {
      haupt: [verlauf(gewaehlt, reihen, jobs), muskeln(A[0].date, heute)],
      themen: [['uebungen', 'Alle Übungen', befund, () => uebungen(liste, namen)]]
    };
  };
  // Sätze pro Woche im Schnitt der ganzen Wochen, in der Tabelle Woche für Woche
  function muskeln(von, heute) {
    const S = schnitt(T.gymActs(), von, heute),
      M = K.muskeln(T.gymActs().filter(a => a.date >= S.von && a.date <= S.bis)),
      je = x => x / S.w,
      gross = Math.max(10, ...Object.values(M.je).map(je)),
      bereiche = K.BEREICH.slice(0, S.l.some(w => w.v[3]) ? 4 : 3);
    return `<figure class="fig gym"><h3>Sätze pro Woche je Muskelgruppe</h3><p class="muted sm">Schnitt ${S.ganz.length ? `in ${viele(S.w, 'ganzen Woche', 'ganzen Wochen')}` : 'in dieser Woche'}, Strich bei 10 Sätzen</p>
        <ul class="muskeln">${Object.entries(M.je)
          .map(
            ([k, x]) =>
              `<li><span>${K.GRUPPEN[k]}</span><span class="spur" aria-hidden="true"><i style="width:${(je(x) / gross) * 100}%"></i><b style="left:${(10 / gross) * 100}%"></b></span><strong class="num">${nf(je(x), 1)}</strong></li>`
          )
          .join(
            ''
          )}</ul>${M.fremd ? `<p class="muted sm" style="margin-top:8px">${viele(M.fremd, 'Satz gehört', 'Sätze gehören')} zu Übungen, deren Muskeln die App nicht kennt.</p>` : ''}${T.mehr(
          'Der Hauptmuskel einer Übung zählt ganz, ein Hilfsmuskel halb. 10 Sätze sind ein üblicher Richtwert zum Aufbauen. Zum Halten reicht deutlich weniger. Weniger Beinsätze vor harten Radwochen sind Absicht.',
          T.table(
            ['Woche ab', 'Trainings', ...bereiche],
            S.l
              .slice()
              .reverse()
              .map(w => [D.mid(w.x), nf(w.n), ...w.v.slice(0, bereiche.length).map(x => nf(x))])
          )
        )}</figure>`;
  }
  // Jede Übung mit ihrer Entwicklung im Zeitraum und dem Bestwert. Der zählt über alles, was jemals war
  function uebungen(liste, namen) {
    const immer = new Map(K.reihen(K.verlauf(T.gymActs(), namen)).map(r => [r.n, r.l])),
      tag = d => (d.slice(0, 4) === D.today().slice(0, 4) ? D.short(d) : D.mid(d)),
      leicht = T.gymActs().some(a => a.leicht) ? ' Bewusst leichte Trainings sind nicht dabei.' : '';
    return `<p class="muted sm">Antippen zeigt den Verlauf oben im Diagramm.</p>
        <ul class="ueb wahl breit">${liste
          .map(r => {
            const l = immer.get(r.n) || r.l,
              m = K.mass(l),
              b = K.spitze(l, m);
            return `<li><button type="button" data-a="guebung" data-n="${esc(r.n)}"><b>${esc(r.n)}</b><span class="${r.t && r.t.gut ? 'b' : 'muted'} num">${r.t ? r.t.t : 'zu wenig Daten'}</span>${T.ic('prog', 's')}<small>Bestwert ${K.satz(...K.top(b, m), b.n)} am ${tag(b.d)} · ${viele(r.l.length, 'Training', 'Trainings')}</small></button></li>`;
          })
          .join(
            ''
          )}</ul>${T.mehr(`Rechts steht die Entwicklung im gewählten Zeitraum, vom Schnitt der ersten zu dem der letzten Trainings (je höchstens drei): bei Gewichten das geschätzte Maximum für eine Wiederholung, sonst Wiederholungen oder Zusatzgewicht. Unter 3 % gilt als gehalten. Der Bestwert zählt über alle Trainings.${leicht}`)}`;
  }
  // Antippen in der Liste zeigt den Verlauf der Übung im Diagramm darüber
  T.ACT.guebung = b => {
    T.go({ ex: b.dataset.n }, true);
    T.$('[data-a-change="ex"]').focus({ preventScroll: true });
    T.$('#c-ex').closest('figure').scrollIntoView({ block: 'start' });
  };
})();
