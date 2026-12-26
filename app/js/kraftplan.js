/* Kraft: nächstes Training, Kalender der Krafttrainings, Trainingspläne anlegen und bearbeiten.
   Gerechnet wird in kraft.js, das laufende Training steht in training.js */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    K = T.K,
    S = T.S,
    esc = T.esc,
    ic = T.ic,
    nf = T.nf;
  const viele = (n, eins, mehr) => `${nf(n)} ${n === 1 ? eins : mehr}`;

  /* ---------- Bausteine, auch für Übersicht und Tagesansicht ---------- */
  const verlauf = n => T.gymVerlauf().get(K.key(n)) || [];
  T.gymHeute = (e, t) => K.vorschlag(e, verlauf(e.n), t, D.today());
  // Übungen eines Trainings: was der Plan vorsieht, das Gewicht für heute und das letzte Mal
  T.uebungen = t =>
    `<ul class="ueb">${t.ex
      .map(e => {
        const { s, x } = T.gymHeute(e, t),
          kg = s[0][0];
        return `<li><b>${esc(e.n)}</b><span class="num">${K.ziel(e)}</span><small>${kg > 0 ? `Heute ${K.zahl(kg)} kg. ` : ''}${x ? `Letztes Mal ${K.saetze(x.s, e.n)}` : 'Noch nie gemacht'}</small></li>`;
      })
      .join('')}</ul>`;
  T.umfang = t =>
    `${viele(t.ex.length, 'Übung', 'Übungen')} · ${viele(
      T.sum(t.ex, e => e.s),
      'Satz',
      'Sätze'
    )} · etwa\u00a0${T.hm(Math.round(K.dauer(t) / 300) * 300).replace(' ', '\u00a0')}`;
  // Was im Kalender zur Einheit p steht, etwa „Langsam ablassen“. Beim Training muss es zu sehen sein
  T.gymNotiz = p =>
    `${p && p.cond ? `<p class="cond">${ic('warn')}<span>${esc(p.cond)}</span></p>` : ''}${p && p.struct ? `<p class="hinweis">Im Kalender: ${T.br(p.struct)}</p>` : ''}`;
  // Training des aktiven Plans, das zu einer geplanten Einheit gehört, leichter, wenn es so geplant ist
  T.trainingZu = p => {
    const a = p.sport === 'gym' && T.gymAktiv(),
      t = a && a.tage.find(x => K.passt(p, x));
    return t ? (K.sollLeicht(p, t) ? K.leicht(t) : t) : null;
  };
  // Geplante Krafteinheit in Übersicht (kurz) und Tagesansicht. Starten geht für alles, was in dieser Woche liegt
  T.gymGeplant = (p, kurz) => {
    const t = T.trainingZu(p),
      hier = D.mon(p.date) === D.mon(D.today());
    return `${
      t && t.ex.length
        ? `<div style="margin-top:14px">${kurz ? `<p>${esc(t.ex.map(e => e.n).join(', '))}</p>` : (t.info ? `<p style="margin-bottom:8px">${T.br(t.info)}</p>` : '') + T.uebungen(t)}</div>`
        : ''
    }${hier ? `<div class="row" style="margin-top:14px">${T.startKnopf(t, p)}</div>` : ''}`;
  };
  // Gemachte Sätze einer Einheit. mitBest: dazu die Bestwerte gegenüber allem, was davor war
  T.gymSaetze = (a, mitBest) => {
    const zeit = x => x.date + (x.start || '');
    return T.table(
      ['Übung', 'Sätze'],
      [...K.verlauf([a], K.namen(T.gymPlans()), true).values()].map(([x]) => {
        const best = mitBest && K.rekordIn(x.n, x.s, K.best(verlauf(x.n).filter(y => zeit(y.a) < zeit(a)))),
          rir = x.rir.some(r => r != null) ? `Reserve ${x.rir.map(r => (r == null ? '–' : r)).join(', ')}` : '';
        return [
          x.n,
          {
            html: `${esc(K.saetze(x.s, x.n))}${rir ? `<br><span class="muted sm">${rir}</span>` : ''}${best ? `<span class="best sm">${ic('spark', 's')}<span>Bestwert: ${esc(best.t)}</span></span>` : ''}`
          }
        ];
      })
    );
  };
  // t: Training des Plans, ohne beginnt ein freies zur Einheit p im Kalender
  T.startKnopf = (t, p) =>
    T.laeuft()
      ? `<button type="button" class="btn pri" data-a="go" data-v="training">${ic('play', 's')}Weiter trainieren</button>`
      : `<button type="button" class="btn pri" data-a="gstart" ${t ? `data-p="${esc(t.plan)}" data-t="${esc(t.id)}"` : `data-id="${esc(p.id)}"`}>${ic('play', 's')}Training starten</button>`;

  /* ---------- Übersicht Kraft ---------- */
  const karte = function (training, dran) {
    const heute = D.today(),
      a = T.gymActs()
        .filter(x => K.vonTraining(x, training))
        .pop(),
      woche = K.imKalender(training, T.gymKal(), heute), // dazu gehört das Training, wenn es jetzt startet
      p = woche || T.gymKal().find(x => x.date > heute && !x.status && K.passt(x, training)),
      leicht = !!woche && K.sollLeicht(woche, training),
      t = leicht ? K.leicht(training) : training,
      geplant = p && `${K.sollLeicht(p, training) ? 'leicht ' : ''}geplant`,
      wann = [p && (p.date === heute ? `heute ${geplant}` : `${geplant} am ${D.day(p.date)}`), a && `zuletzt ${D.day(a.date)}`].filter(
        Boolean
      ),
      warnung = t.ex.length ? T.clash({ id: p && p.id, sport: 'gym', type: t.type }, heute) : [];
    return `<details class="tag gym"${dran ? ' open' : ''}><summary><span class="tile">${ic('gym')}</span><span class="t">${esc(t.name)}${dran ? '<span class="dran">als Nächstes</span>' : ''}</span><span class="d">${T.umfang(t)}${wann.length ? '<br>' + esc(wann.join(', ').replace(/ (?=\d)/g, '\u00a0')) : ''}</span></summary>
    ${t.info ? `<p>${T.br(t.info)}</p>` : ''}${T.gymNotiz(p)}${t.ex.length ? T.uebungen(t) : '<p class="muted">Noch keine Übung.</p>'}
    ${warnung.map(w => `<p class="cond">${ic('warn')}<span>${esc(w)}</span></p>`).join('')}
    <div class="row">${t.ex.length ? T.startKnopf(t) : ''}${t.ex.length && !T.laeuft() ? `<button type="button" class="btn q" data-a="gstart" data-p="${esc(t.plan)}" data-t="${esc(t.id)}" data-leicht="${leicht ? 0 : 1}">${leicht ? 'Normal starten' : 'Leicht starten'}</button>` : ''}${dran ? `<button type="button" class="btn q" data-a="gskip" data-p="${esc(t.plan)}" data-t="${esc(t.id)}">${ic('skip', 's')}Überspringen</button>` : ''}</div></details>`;
  };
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
        geplant = x.rows.filter(r => r.p.sport === 'gym' && T.stateOf(r.p, r.acts, heute) === 'planned').map(r => r.p.title),
        namen = gemacht.length ? gemacht.map(a => a.name) : geplant;
      h += namen.length
        ? `<button type="button" class="kt ${gemacht.length ? 'ja' : 'soll'}${d === heute ? ' heute' : ''}" data-a="day" data-d="${d}" aria-label="${esc(`${D.long(d)}: ${namen.join(', ')}, ${gemacht.length ? 'gemacht' : 'geplant'}`)}">${+d.slice(8)}<span>${esc(K.kurz(namen[0]))}</span></button>`
        : `<div class="kt${d === heute ? ' heute' : ''}">${+d.slice(8)}</div>`;
    }
    const saetze = T.sum(l, a => a.sets);
    return `<div class="head eng"><h2>${D.ML[+f.slice(5, 7) - 1]} ${f.slice(0, 4)}</h2><div class="row"><button type="button" class="ib" data-a="gmonat" data-n="-1" aria-label="Monat zurück">${ic('left')}</button><button type="button" class="ib" data-a="gmonat" data-n="1" aria-label="Monat weiter">${ic('right')}</button></div></div>
    <div class="kmo gym">${h}</div><p style="margin-top:12px">${viele(l.length, 'Training', 'Trainings')} in diesem Monat${saetze ? `, ${viele(saetze, 'Satz', 'Sätze')}` : ''}.${w > 1 ? ` Im Schnitt ${nf(n / w, 1)} pro Woche in den letzten ${w} Wochen.` : ''}</p><p class="muted sm">Gefüllt: gemacht. Umrandet: geplant.</p>
    <div class="row" style="margin-top:12px"><button type="button" class="btn q" data-a="gauswertung">${ic('prog', 's')}Gewichte und Sätze im Verlauf</button></div>`;
  };
  const plaene = (l, aktiv) =>
    `<div class="head"><h2>Trainingspläne</h2></div><ul class="plaene">${[aktiv, ...l.filter(p => p !== aktiv)]
      .map(
        p => `<li><div><h3>${esc(p.name)}</h3><p class="muted sm">${p === aktiv ? '' : 'nicht aktiv · '}${viele(p.tage.length, 'Training', 'Trainings')}${p.tage.length ? ': ' + esc(p.tage.map(t => t.name).join(', ')) : ''}</p></div>
    ${p === aktiv ? `<span class="st ok">${ic('check')}aktiv</span>` : `<button type="button" class="btn q" data-a="gaktiv" data-p="${esc(p.id)}">Aktivieren</button>`}<button type="button" class="ib" data-a="gplan" data-p="${esc(p.id)}" aria-label="${esc(p.name)} bearbeiten">${ic('edit')}</button></li>`
      )
      .join(
        ''
      )}</ul><div class="row" style="margin-top:14px"><button type="button" class="btn q" data-a="gneu">${ic('plus', 's')}Neuer Plan</button></div>`;
  T.viewKraft = function (el) {
    const l = T.gymPlans(),
      p = T.gymAktiv(),
      heute = D.today(),
      n = p && K.naechstes(p, T.acts(), T.gymKal(), heute),
      ab = n ? p.tage.indexOf(n.tag) : 0, // das nächste steht oben, die anderen in der Reihenfolge, in der sie danach kommen
      frei = T.laeuft()
        ? ''
        : `<button type="button" class="btn q" data-a="gstart">${ic('plus', 's')}Freies Training ohne Plan starten</button>`;
    el.innerHTML = `<section class="band"><div class="wrap"><div><h1>Krafttraining</h1>${p ? `<p class="muted" style="margin-top:6px">Aktiver Plan: ${esc(p.name)}${p.info ? '. ' + esc(p.info) : ''}</p>` : ''}</div>
    <div class="two"><div class="list">${
      p
        ? [...p.tage.slice(ab), ...p.tage.slice(0, ab)].map((t, i) => karte(t, !i)).join('') ||
          `<div class="empty"><h2>Noch kein Training im Plan</h2><div class="row" style="margin-top:14px"><button type="button" class="btn pri" data-a="gplan" data-p="${esc(p.id)}">${ic('edit', 's')}Plan bearbeiten</button></div></div>`
        : `<div class="panel"><h2>Leg deinen Trainingsplan an</h2><p style="margin:8px 0 14px">Nimm deine letzten Trainings, eine Vorlage oder fang leer an. Du kannst auch Claude im Daten-Repository um einen Plan bitten.</p><button type="button" class="btn pri" data-a="gneu">${ic('plus', 's')}Plan anlegen</button></div>`
    }<div class="row">${frei}</div></div>
    <div class="list" style="gap:clamp(20px,2.6vw,36px)"><div class="panel">${monat(T.ui.gm || D.first(heute))}</div>${l.length ? `<div class="panel">${plaene(l, p)}</div>` : ''}</div></div></div></section>`;
  };

  /* ---------- Plan bearbeiten ---------- */
  const daten = (e, t) => {
    const { s, art } = T.gymHeute(e, t),
      kg = s[0][0];
    return [
      K.ziel(e),
      e.p ? `Pause ${K.pause(e.p)}` : 'ohne Pause',
      kg > 0 ? `${K.zahl(kg)} kg` : art === 'neu' && kg == null ? 'Gewicht offen' : '',
      e.auf ? viele(e.auf, 'Aufwärmsatz', 'Aufwärmsätze') : ''
    ]
      .filter(Boolean)
      .join(' · ');
  };
  T.viewKraftplan = function (el) {
    const p = T.gymPlans().find(x => x.id === T.ui.gp);
    if (!p) return T.viewKraft(el);
    const aktiv = p === T.gymAktiv(),
      an = `data-p="${esc(p.id)}"`;
    el.innerHTML = `<section class="band"><div class="wrap"><div><button type="button" class="btn q" data-a="go" data-v="kraft">${ic('left', 's')}Krafttraining</button><div class="head" style="margin:18px 0 0"><div><h1 style="font-size:clamp(26px,3.6vw,38px)">${esc(p.name)}</h1><p class="muted" style="margin-top:4px">${p.info ? T.br(p.info) + '<br>' : ''}Alles wird sofort gespeichert.</p></div>${aktiv ? `<span class="st ok">${ic('check')}aktiver Plan</span>` : ''}</div>
    <div class="row" style="margin-top:14px">${aktiv ? '' : `<button type="button" class="btn pri" data-a="gaktiv" ${an}>${ic('check', 's')}Aktivieren</button>`}<button type="button" class="btn q" data-a="gname" ${an}>${ic('edit', 's')}Name</button><button type="button" class="btn q" data-a="gkopie" ${an}>${ic('copy', 's')}Kopieren</button><button type="button" class="btn dan" data-a="gweg" ${an}>${ic('trash', 's')}Löschen</button></div></div>
    <div class="spalten">${p.tage
      .map(
        t => `<div class="panel gym"><div class="head eng"><div><h2>${esc(t.name)}</h2><p class="muted sm">${T.TY[t.type]}${t.ex.length ? ' · ' + T.umfang(t) : ''}</p></div><button type="button" class="ib" data-a="gtag" data-i="${t.i}" aria-label="${esc(t.name)} ändern">${ic('edit')}</button></div>
      <ul class="ueb wahl">${t.ex
        .map(
          e =>
            `<li><button type="button" data-a="gueb" data-i="${t.i}" data-e="${e.i}"><b>${esc(e.n)}</b><small>${daten(e, t)}${e.info ? '<br>' + esc(e.info) : ''}</small>${ic('right', 's')}</button></li>`
        )
        .join('')}</ul><button type="button" class="btn q" data-a="gueb" data-i="${t.i}">${ic('plus', 's')}Übung</button></div>`
      )
      .join('')}<div><button type="button" class="btn q" data-a="gtag">${ic('plus', 's')}Training</button></div></div></div></section>`;
  };

  // Ändert einen Plan auf dem neuesten Stand. f bekommt eine Kopie der Datei und gibt false zurück, wenn es die Stelle nicht mehr gibt:
  // Claude oder ein anderes Gerät kann den Plan inzwischen geändert haben. Dann passt auch ein offenes Fenster nicht mehr
  T.gymAendern = function (id, f, meldung) {
    const alt = S.gym.get(id),
      neu = alt && JSON.parse(JSON.stringify(alt));
    if (!neu || f(neu) === false) {
      T.$('#dlg').close();
      T.toast('Der Plan hat sich inzwischen geändert. Sieh ihn dir noch einmal an.');
      T.refresh();
      return false;
    }
    T.put('gym', id, neu).catch(() => {});
    if (meldung)
      T.toast(meldung, () => {
        T.put('gym', id, alt).catch(() => {});
        T.refresh();
      });
    T.refresh();
    return true;
  };
  const frei = (von, da) => {
    let i = 1;
    while (da.includes(von + i)) i++;
    return von + i;
  };
  const kennung = name => {
    const k =
      K.key(name)
        .replace(/ä/g, 'ae')
        .replace(/ö/g, 'oe')
        .replace(/ü/g, 'ue')
        .replace(/ß/g, 'ss')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || 'plan';
    return S.gym.has(k) ? frei(k + '-', [...S.gym.keys()]) : k;
  };

  /* ---------- Fenster: Plan, Training, Übung ---------- */
  let eigene = []; // die eigenen Trainings, wie sie im Fenster zur Wahl stehen
  const neuDlg = function () {
    const l = (eigene = K.ausVerlauf(T.acts())),
      wahl = (v, name, info, an) =>
        `<label><input type="radio" name="np" value="${v}" data-name="${esc(name)}"${an ? ' checked' : ''}><span><b>${esc(name)}</b><br><span class="muted sm">${esc(info)}</span></span></label>`;
    T.dlg(
      'Neuer Trainingsplan',
      `<form class="form" id="f-gplan"><div class="chg" role="radiogroup" aria-label="Womit anfangen?">${
        l.length
          ? wahl('eigen', 'Meine letzten Trainings', 'Übungen, Sätze und Wiederholungen aus den letzten zwölf Wochen', true) +
            `<div id="np-tage" class="list" style="gap:0;padding-left:34px">${l
              .map(
                (t, i) =>
                  `<label class="sw" style="border:0;padding:0"><input type="checkbox" data-i="${i}"${t.n > 1 || l.length < 3 ? ' checked' : ''}><span>${esc(t.name)} <span class="muted sm">${viele(t.ex.length, 'Übung', 'Übungen')}, zuletzt ${D.day(t.d)}</span></span></label>`
              )
              .join('')}</div>`
          : ''
      }${K.VORLAGEN.map((v, i) => wahl(i, v.name, v.info, !l.length && !i)).join('')}${wahl('leer', 'Leerer Plan', 'Trainings und Übungen trägst du selbst ein')}</div>
      <label class="fld">Name<input id="np-name" maxlength="60" placeholder="${esc(l.length ? 'Mein Trainingsplan' : K.VORLAGEN[0].name)}"></label><div class="row"><button class="btn pri">Anlegen</button></div></form>`
    );
  };
  const anlegen = function (f) {
    const wahl = T.$$('input[name="np"]', f).find(x => x.checked).value,
      vorlage = K.VORLAGEN[wahl],
      tage =
        wahl === 'eigen'
          ? T.$$('#np-tage input', f)
              .filter(x => x.checked)
              .map((x, i) => {
                const { name, type, ex } = eigene[x.dataset.i];
                return { id: 't' + (i + 1), name, type, ex };
              })
          : vorlage
            ? vorlage.tage
            : [],
      name = T.$('#np-name', f).value.trim() || (vorlage ? vorlage.name : 'Mein Trainingsplan'),
      id = kennung(name),
      erster = !S.gym.size;
    T.$('#dlg').close();
    T.put('gym', id, { name, ...(erster ? { seit: D.now() } : {}), tage }).catch(() => {});
    T.toast(erster ? 'Plan angelegt und aktiv' : 'Plan angelegt. Aktiv ist weiter der bisherige.');
    T.go({ view: 'kraftplan', gp: id });
  };
  // Texte aus dem Fenster zu Plan und Training: Feld in der Datei → Eingabe
  const texte = l => Object.fromEntries(Object.entries(l).map(([k, id]) => [k, T.$('#' + id).value.trim()])),
    PLAN = { name: 'gn-name', info: 'gn-info' },
    TAG = { name: 'gt-name', type: 'gt-type', info: 'gt-info' };
  let vorher = {}; // Texte beim Öffnen. Gespeichert wird nur, was sich geändert hat
  const setze = (o, neu, alt = {}) => {
    for (const k in neu)
      if (neu[k] !== alt[k]) {
        if (neu[k]) o[k] = neu[k];
        else delete o[k];
      }
  };
  // Steht an Stelle i der Datei noch das Training mit diesem Namen?
  const istTag = (o, i, name) => K.plan(o).tage.some(t => t.i === +i && t.name === name);
  const tagDlg = function (t) {
    const p = T.gymPlans().find(x => x.id === T.ui.gp);
    T.dlg(
      t ? 'Training ändern' : 'Neues Training',
      `<form class="form" id="f-gtag" data-i="${t ? t.i : ''}"><label class="fld">Name<input id="gt-name" value="${esc(t ? t.name : '')}" maxlength="60" placeholder="Oberkörper 1" required></label>
      <label class="fld">Art<select id="gt-type">${K.ARTEN.map(a => `<option value="${a}"${t && t.type === a ? ' selected' : ''}>${T.TY[a]}</option>`).join('')}</select></label>
      <label class="fld">Hinweis<textarea id="gt-info">${esc(t ? t.info : '')}</textarea></label>
      ${t ? `<div class="fld" id="folge">${folge('gtaghoch', p.tage.indexOf(t), p.tage.length)}</div>` : ''}
      <div class="row" style="justify-content:space-between"><button class="btn pri">Speichern</button>${t ? `<button type="button" class="btn dan" data-a="gtagweg" data-i="${t.i}">${ic('trash', 's')}Löschen</button>` : ''}</div></form>`
    );
    vorher = t ? texte(TAG) : {};
  };
  // Stelle i von n, mit Knöpfen zum Verschieben
  const folge = (a, i, n) =>
    n < 2
      ? ''
      : `<span>Reihenfolge</span><div class="row"><button type="button" class="ib" data-a="${a}" data-n="-1" aria-label="Weiter nach oben"${i ? '' : ' disabled'}>${ic('up')}</button><span class="num" role="status">${i + 1}. von ${n}</span><button type="button" class="ib" data-a="${a}" data-n="1" aria-label="Weiter nach unten"${i < n - 1 ? '' : ' disabled'}>${ic('down')}</button></div>`;
  // Vertauscht einen Eintrag mit seinem Nachbarn und sagt im offenen Fenster, wo er jetzt steht. Was dort sonst schon geändert ist, bleibt
  const verschieben = (a, id, liste, i, n) => {
    let l;
    const gut = T.gymAendern(id, o => {
      l = liste(o);
      if (!l || !l[i] || !l[i + n]) return false;
      [l[i], l[i + n]] = [l[i + n], l[i]];
    });
    if (gut) T.$('#folge').innerHTML = folge(a, i + n, l.length);
    return gut;
  };

  // Pause zum Antippen, andere Werte über die Liste. n: Name der Felder
  const PAUSEN = { 120: 'leicht', 150: 'mittel', 180: 'schwer' };
  T.pausenFeld = (n, p) => {
    const l = [...new Set([p, ...Array.from({ length: 20 }, (_, i) => 15 * (i + 1)), 330, 360, 420, 480, 600])].sort((a, b) => a - b);
    return `<div class="fld"><span>Pause nach jedem Satz</span><fieldset class="scale">${Object.entries(PAUSEN)
      .map(
        ([v, t]) =>
          `<label><input type="radio" name="${n}" value="${v}"${+v === p ? ' checked' : ''}><span>${K.pause(v)}<small>${t}</small></span></label>`
      )
      .join(
        ''
      )}<label><input type="radio" name="${n}" value=""${PAUSEN[p] ? '' : ' checked'}>andere</label></fieldset><select id="${n}-x" aria-label="Andere Pause"${PAUSEN[p] ? ' hidden' : ''}>${l.map(x => `<option value="${x}"${x === p ? ' selected' : ''}>${x ? K.pause(x) + ' min' : 'ohne Pause'}</option>`).join('')}</select></div>`;
  };
  T.pausenWert = n => +(T.$$(`input[name="${n}"]`).find(x => x.checked) || {}).value || +T.$(`#${n}-x`).value;
  T.uebungsListe = id =>
    `<datalist id="${id}">${K.auswahl(T.gymVerlauf())
      .map(n => `<option value="${esc(n)}"></option>`)
      .join('')}</datalist>`;

  let offen = null; // Was beim Öffnen in den Feldern stand. Gespeichert wird nur, was sich geändert hat
  const felder = () => ({
    n: T.$('#gu-n').value.trim(),
    s: T.feldZahl(T.$('#gu-s')),
    w: [T.feldZahl(T.$('#gu-von')), T.feldZahl(T.$('#gu-bis'))],
    p: T.pausenWert('gu-p'),
    kg: T.feldZahl(T.$('#gu-kg')),
    st: T.feldZahl(T.$('#gu-st')),
    auf: +T.$('#gu-auf').value,
    rir: T.$('#gu-rir').value === '' ? null : +T.$('#gu-rir').value,
    info: T.$('#gu-info').value.trim()
  });
  const uebDlg = function (t, e) {
    const neu = !e,
      x = e || K.ex({ n: ' ' }),
      v = e ? T.gymHeute(e, t) : null,
      gesetzt = e && v.art === 'start' && e.kg != null && v.s[0][0] === e.kg, // gilt für das nächste Mal, sonst zählt längst der Verlauf
      wahl = (id, l, w) =>
        `<select id="${id}">${l.map(([k, n]) => `<option value="${k}"${String(k) === String(w == null ? '' : w) ? ' selected' : ''}>${n}</option>`).join('')}</select>`,
      feld = (id, name, a, b, w, hilfe = '', mehr = '') =>
        `<label class="fld">${name}${hilfe ? ` <small>${hilfe}</small>` : ''}${T.zahlFeld(id, a, b, w, mehr)}</label>`;
    T.dlg(
      neu ? 'Neue Übung' : 'Übung ändern',
      `<form class="form" id="f-gueb"><label class="fld">Übung<input id="gu-n" value="${esc(neu ? '' : x.n)}" list="gu-l" maxlength="80" autocomplete="off" required></label>${T.uebungsListe('gu-l')}
      <label class="sw" id="gu-altw" hidden><input type="checkbox" id="gu-alt">Nur anders benannt: Verlauf von „${esc(x.n)}“ übernehmen</label>
      <div class="f3">${feld('gu-s', 'Sätze', 1, 20, x.s, '', 'required')}${feld('gu-von', 'Wdh. von', 1, 600, x.w[0], '', 'required')}${feld('gu-bis', 'bis', 1, 600, x.w[1], '', 'required')}</div>
      ${T.pausenFeld('gu-p', x.p)}
      <div class="f2">${feld('gu-kg', 'Gewicht fürs nächste Mal (kg)', 0, 1000, gesetzt ? e.kg : null, 'Leer: Die App rechnet es aus dem Verlauf.', v && v.s[0][0] != null ? `placeholder="${K.zahl(v.s[0][0])}"` : '')}${feld('gu-st', 'Steigerung (kg)', 0.1, 50, x.st, 'So viel mehr, wenn alle Sätze oben sind.', neu ? '' : `placeholder="${K.zahl(K.schritt(x.n, verlauf(x.n)))}"`)}</div>
      <div class="f2"><label class="fld">Aufwärmsätze <small>Gewichte rechnet die App, Pause 1 Minute.</small>${wahl('gu-auf', [[0, 'keine'], ...[1, 2, 3, 4].map(i => [i, i])], x.auf)}</label>
      <label class="fld">Reserve im Blick <small>Wie viele Wiederholungen noch gehen sollen.</small>${wahl('gu-rir', [['', 'nicht fragen'], [0, '0, bis nichts mehr geht'], ...[1, 2, 3, 4].map(i => [i, i])], x.rir)}</label></div>
      <label class="fld">Hinweis<input id="gu-info" value="${esc(x.info)}" maxlength="200" placeholder="Sitz 4, enger Griff"></label>
      ${neu ? '' : `<div class="fld" id="folge">${folge('guebhoch', t.ex.indexOf(e), t.ex.length)}</div>`}
      <div class="row" style="justify-content:space-between"><button class="btn pri">Speichern</button>${neu ? '' : `<button type="button" class="btn dan" data-a="guebweg">${ic('trash', 's')}Entfernen</button>`}</div></form>`
    );
    offen = { p: t.plan, i: t.i, e: neu ? null : e.i, n: neu ? null : e.n, w: felder() };
    T.$('#gu-n').oninput = () => {
      const n = T.$('#gu-n').value;
      T.$('#gu-altw').hidden = neu || !verlauf(x.n).length || K.key(n) === K.key(x.n);
      if (neu && !offen.pause) for (const r of T.$$('input[name="gu-p"]')) r.checked = +r.value === K.PAUSE[K.uebung(n).schwer]; // bis er selbst wählt
    };
  };
  // Die Übung in der Datei, zu der das Fenster gehört
  const stelle = (o, x = offen) => {
    const t = (o.tage || [])[x.i],
      e = t && (t.ex || [])[x.e];
    return e && K.key(K.ex(e).n) === K.key(x.n) ? { l: t.ex, e } : null;
  };
  const uebSpeichern = function () {
    const w = felder(),
      v = offen.w,
      geaendert = k => JSON.stringify(w[k]) !== JSON.stringify(v[k]),
      falsch = [w.s, ...w.w, w.kg, w.st].some(Number.isNaN);
    T.feldFalsch(T.$('#gu-bis'), !falsch && w.w[0] > w.w[1] ? 'Das ist weniger als „von“.' : '');
    if (falsch || w.w[0] > w.w[1] || !w.n) return;
    T.$('#dlg').close();
    T.gymAendern(
      offen.p,
      o => {
        const z = offen.e == null ? (o.tage || [])[offen.i] : stelle(o);
        if (!z) return false;
        const e = offen.e == null ? {} : z.e;
        for (const k of ['s', 'p', 'st', 'auf', 'rir', 'info', 'w'])
          if (offen.e == null || geaendert(k)) {
            if (w[k] || (w[k] === 0 && k !== 'auf'))
              e[k] = w[k]; // Pause 0 und Reserve 0 sind gewollt
            else delete e[k];
          }
        if (geaendert('n') || offen.e == null) {
          if (offen.e != null && T.$('#gu-alt').checked) e.alt = [...new Set([...(e.alt || []), e.n])];
          else if (offen.e != null) for (const k of ['alt', 'kg', 'ab']) delete e[k]; // gehörte zur bisherigen Übung
          e.n = w.n;
        }
        if (geaendert('kg') || (geaendert('n') && w.kg != null && e.kg == null)) {
          if (w.kg == null) delete e.kg;
          else e.kg = w.kg;
          if (w.kg == null) delete e.ab;
          else e.ab = D.now();
        }
        if (offen.e == null) z.ex = [...(z.ex || []), e];
      },
      offen.e == null ? 'Übung dazugenommen' : 'Gespeichert'
    );
  };

  /* ---------- Aktionen ---------- */
  const training = b => {
    const p = T.gymPlans().find(x => x.id === (b.dataset.p || T.ui.gp));
    return p && (b.dataset.t != null ? p.tage.find(t => t.id === b.dataset.t) : p.tage.find(t => t.i === +b.dataset.i));
  };
  Object.assign(T.ACT, {
    gskip: b => {
      const t = training(b);
      if (!t) return;
      const heute = D.today(),
        p = K.imKalender(t, T.gymKal(), heute),
        roh = p && S.plan.get(p.id),
        alt = S.gym.get(t.plan);
      T.gymAendern(t.plan, o => void (o.aus = [...(o.aus || []), [D.now(), t.id]].slice(-60)));
      if (roh) T.put('plan', roh.id, { ...roh, status: 'skipped', upd: new Date().toISOString() }).catch(() => {});
      T.toast(`${t.name} übersprungen${roh ? `, auch im Kalender am ${D.day(roh.date)}` : ''}`, () => {
        T.put('gym', t.plan, alt).catch(() => {});
        if (roh) T.put('plan', roh.id, roh).catch(() => {});
        T.go({}, true);
      });
      T.go({}, true);
    },
    gmonat: b => T.go({ gm: D.addM(T.ui.gm || D.first(D.today()), +b.dataset.n) }, true),
    gauswertung: () => T.go({ view: 'fortschritt', sport: 'gym' }),
    gplan: b => T.go({ view: 'kraftplan', gp: b.dataset.p }),
    gneu: neuDlg,
    gaktiv: b => T.gymAendern(b.dataset.p, o => void (o.seit = D.now()), 'Der Plan ist jetzt aktiv') && T.go({}, true),
    gname: b => {
      const o = S.gym.get(b.dataset.p);
      T.dlg(
        'Trainingsplan',
        `<form class="form" id="f-gname" data-p="${esc(o.id)}"><label class="fld">Name<input id="gn-name" value="${esc(o.name)}" maxlength="60" required></label><label class="fld">Beschreibung<textarea id="gn-info">${esc(o.info)}</textarea></label><div class="row"><button class="btn pri">Speichern</button></div></form>`
      );
      vorher = texte(PLAN);
    },
    gkopie: b => {
      const o = S.gym.get(b.dataset.p),
        name = `${o.name || 'Trainingsplan'}, Kopie`,
        id = kennung(name);
      T.put('gym', id, { name, info: o.info, tage: o.tage }).catch(() => {});
      T.toast('Kopie angelegt, du siehst sie hier');
      T.go({ gp: id });
    },
    gweg: b => {
      const o = S.gym.get(b.dataset.p);
      T.del('gym', o.id).catch(() => {});
      T.toast('Plan gelöscht', () => {
        T.put('gym', o.id, o).catch(() => {});
        T.go({}, true);
      });
      T.go({ view: 'kraft' });
    },
    gtag: b => tagDlg(b.dataset.i == null ? null : training(b)),
    gtaghoch: b => {
      const f = T.$('#f-gtag'),
        i = +f.dataset.i,
        n = +b.dataset.n;
      if (verschieben('gtaghoch', T.ui.gp, o => istTag(o, i, vorher.name) && o.tage, i, n))
        f.dataset.i = T.$('#f-gtag [data-a="gtagweg"]').dataset.i = i + n;
    },
    gtagweg: b => {
      const t = training(b);
      T.$('#dlg').close();
      T.gymAendern(
        T.ui.gp,
        o => {
          if (!t || !istTag(o, t.i, t.name)) return false;
          o.tage.splice(t.i, 1);
        },
        'Training gelöscht'
      );
    },
    gueb: b => {
      const t = training(b);
      if (t) uebDlg(t, b.dataset.e == null ? null : t.ex.find(e => e.i === +b.dataset.e));
    },
    guebhoch: b => {
      const n = +b.dataset.n;
      if (verschieben('guebhoch', offen.p, o => (stelle(o) || {}).l, offen.e, n)) offen.e += n;
    },
    guebweg: () => {
      T.$('#dlg').close();
      T.gymAendern(
        offen.p,
        o => {
          const z = stelle(o);
          if (!z) return false;
          z.l.splice(offen.e, 1);
        },
        `${offen.n} entfernt`
      );
    }
  });
  document.addEventListener('submit', e => {
    const f = e.target;
    if (f.id === 'f-gplan') anlegen(f);
    else if (f.id === 'f-gueb') uebSpeichern();
    else if (f.id === 'f-gname') {
      const neu = texte(PLAN);
      if (!neu.name) return;
      T.$('#dlg').close();
      T.gymAendern(f.dataset.p, o => setze(o, neu, vorher), 'Gespeichert');
    } else if (f.id === 'f-gtag') {
      const neu = texte(TAG),
        i = f.dataset.i;
      if (!neu.name) return;
      T.$('#dlg').close();
      T.gymAendern(
        T.ui.gp,
        o => {
          if (i) return istTag(o, i, vorher.name) && setze(o.tage[i], neu, vorher);
          o.tage = o.tage || [];
          const alle = o.tage.map(t => t && t.id),
            t = { id: frei('t', alle) };
          setze(t, neu);
          o.tage.push({ ...t, ex: [] });
        },
        i ? 'Gespeichert' : 'Training angelegt'
      );
    }
  });
  document.addEventListener('change', e => {
    const x = e.target,
      l = /^(gu|tu)-p$/.test(x.name) && T.$(`#${x.name}-x`);
    if (l) l.hidden = x.value !== '';
    if (x.name === 'gu-p') offen.pause = 1;
    if (x.name === 'np') {
      T.$('#np-name').setAttribute('placeholder', /^\d$/.test(x.value) ? x.dataset.name : 'Mein Trainingsplan');
      if (T.$('#np-tage')) T.$('#np-tage').hidden = x.value !== 'eigen';
    }
  });
})();
