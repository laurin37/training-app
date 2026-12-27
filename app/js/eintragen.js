/* Einheiten von Hand eintragen: Krafttraining und alles, was kein Gerät aufzeichnet */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    S = T.S,
    esc = T.esc,
    ic = T.ic;
  const zeile = (name = '', saetze = '') =>
    `<div class="f2 satz"><label class="fld">Übung<input data-u="n" value="${esc(name)}" maxlength="80"></label><label class="fld">Sätze<input data-u="s" value="${esc(saetze)}" placeholder="60×8 60×8 55×10" inputmode="text"></label></div>`;
  const dauer = s => {
    const m = String(s)
      .trim()
      .match(/^(?:(\d+):)?(\d+)$/);
    return m ? (+(m[1] || 0) * 60 + +m[2]) * 60 : 0;
  };
  const alsText = sek =>
    sek
      ? sek >= 3600
        ? `${Math.floor(sek / 3600)}:${String(Math.round(sek / 60) % 60).padStart(2, '0')}`
        : String(Math.round(sek / 60))
      : '';

  // o: { p: geplante Einheit, a: vorhandener Eintrag, d: Tag }
  T.logDlg = function (o) {
    const { p, a } = o,
      sport = (a && a.sport) || (p && p.sport) || ['gym', 'ride', 'run', 'swim'].find(T.an),
      vor = !a && p ? T.lastLike(p) : null,
      muster = a || (vor && vor.a),
      datum = (a && a.date) || (p && p.date) || o.d,
      jetzt = new Date();
    const uebungen = muster && muster.ex ? muster.ex.map((e, i) => zeile(e[0], ((muster.k || [])[i] || '').replace(/\./g, ','))) : [];
    T.dlg(
      a ? 'Eintrag ändern' : 'Einheit eintragen',
      `<form class="form" id="f-log" data-act="${esc(a ? a.id : '')}" data-plan="${esc(p ? p.id : '')}">
    <div class="f2"><label class="fld">Sportart<select id="g-sport">${['gym', 'ride', 'run', 'swim', 'other']
      .filter(s => T.an(s) || s === sport)
      .map(s => `<option value="${s}"${s === sport ? ' selected' : ''}>${T.SP[s]}</option>`)
      .join(
        ''
      )}</select></label><label class="fld">Titel<input id="g-name" value="${esc((a && a.name) || (p && p.title) || '')}" maxlength="120" required></label>
    <label class="fld">Tag<input type="date" id="g-date" value="${esc(datum)}" max="${D.today()}" required></label><label class="fld">Beginn<input type="time" id="g-zeit" value="${esc((a && a.start) || (vor && vor.a.start) || `${String(jetzt.getHours()).padStart(2, '0')}:00`)}" required></label>
    <label class="fld">Dauer (h:mm oder Minuten)<input id="g-dauer" value="${alsText((a && a.sec) || (p && p.dur))}" placeholder="0:55" inputmode="text" required></label><label class="fld" id="g-kmw">Strecke (km)${T.zahlFeld('g-km', 0, 2000, (a && a.km) || '')}</label><label class="fld" id="g-ortw">Wo<select id="g-ort"><option value="0">Outdoor</option><option value="1"${(a && a.sport === 'ride' ? a : p && p.sport === 'ride' ? p : 0) && T.drin(a || p) ? ' selected' : ''}>Indoor</option></select></label></div>
    <div id="g-ueb"><p class="muted sm">Je Satz kg × Wiederholungen. „3×60×8“ heißt drei Sätze.${vor && vor.a.ex ? ` Vorausgefüllt mit den Werten vom ${esc(D.day(vor.p.date))}` : ''}</p><div id="g-liste" class="list" style="margin:8px 0">${uebungen.join('') || Array.from({ length: 4 }, () => zeile()).join('')}</div><button type="button" class="btn q" data-a="uebung">${ic('plus', 's')}Übung</button></div>
    ${T.rpeFeld('g-rpe', a && a.rpe)}
    <label class="fld">Notiz<textarea id="g-txt">${esc((a && a.txt) || '')}</textarea></label><p id="g-out" class="b" role="status"></p>
    <div class="row" style="justify-content:space-between"><button class="btn pri">Speichern</button>${a ? `<button type="button" class="btn dan" data-a="logweg" data-id="${esc(a.id)}">${ic('trash', 's')}Löschen</button>` : ''}</div></form>`
    );
    const wahl = () => {
      const g = T.$('#g-sport').value === 'gym';
      T.$('#g-ortw').hidden = T.$('#g-sport').value !== 'ride';
      T.$('#g-ueb').hidden = !g;
      T.$('#g-kmw').hidden = g;
    };
    T.$('#g-sport').onchange = wahl;
    wahl();
  };
  async function speichern(f) {
    const w = k => T.$('#g-' + k).value.trim(),
      sport = w('sport'),
      sek = dauer(w('dauer')),
      aus = t => {
        T.$('#g-out').textContent = t;
      };
    if (!sek || sek > 86400) return aus('Trag die Dauer als Minuten oder h:mm ein, zum Beispiel 55 oder 1:10.');
    const alt = T.acts().find(x => x.id === f.dataset.act),
      saetze = [];
    let falsch = '';
    if (sport === 'gym')
      for (const z of T.$$('.satz', f)) {
        const n = T.$('[data-u="n"]', z).value.trim(),
          s = T.$('[data-u="s"]', z).value.trim();
        if (!n && !s) continue;
        const l = T.leseSaetze(s);
        if (!n || !l.length) falsch = falsch || n || 'ohne Namen';
        for (const [kg, wdh] of l) saetze.push({ exercise_name: n, weight: kg, reps: wdh });
      }
    if (falsch) return aus(`Die Sätze bei „${falsch}“ kann ich nicht lesen. Schreib sie zum Beispiel als 60×8 60×8.`);
    const km = sport === 'gym' ? 0 : T.feldZahl(T.$('#g-km'));
    if (Number.isNaN(km)) return aus('Die Strecke kann ich nicht lesen. Schreib sie zum Beispiel als 32,5.');
    const id = alt ? alt.id : `ich-${w('date')}-${Math.random().toString(36).slice(2, 7)}`,
      typ = { gym: 'WeightTraining', ride: 'Ride', run: 'Run', swim: 'Swim', other: 'Workout' }[sport];
    let o = T.actBase(
      {
        id,
        name: w('name'),
        description: w('txt'),
        sport_type: typ,
        start_local: `${w('date')}T${w('zeit')}:00`,
        summary: { moving_time: sek, distance: km * 1000 }
      },
      S.cfg
    );
    o.sport = sport;
    o.src = 'ich';
    if (w('txt')) o.txt = w('txt'); // vollständig, actBase kürzt lange Beschreibungen
    delete o.cm;
    delete o.in;
    if (sport === 'ride' && w('ort') === '1') o.in = 1;
    if (sport === 'gym') {
      delete o.tss;
      delete o.est;
      o = T.actGym(o, saetze);
      // Was hier nicht steht, bleibt: Trainingsplan und Art, die Reserve nur bei unveränderten Sätzen
      for (const k of ['gp', 'gt', 'art', 'leicht', ...(alt && String(alt.k) === String(o.k) ? ['rir'] : [])])
        if (alt && alt[k] != null) o[k] = alt[k];
    }
    const rpe = T.rpeWert('g-rpe') || (alt && alt.rpe);
    if (rpe) {
      o.rpe = rpe;
      if (sport !== 'gym') Object.assign(o, { tss: Math.round(T.rpeTss(sek, rpe)), est: 1 }); // genauer als die Schätzung nach Dauer
    }
    T.$('#dlg').close();
    await T.put('act', id, o).catch(() => {});
    const p = f.dataset.plan && S.plan.get(f.dataset.plan);
    if (p && p.date === o.date && p.sport === sport)
      await T.put('plan', p.id, Object.assign({}, p, { status: 'done', act: [id] })).catch(() => {});
    T.toast('Eingetragen', () => {
      if (alt) T.put('act', id, alt).catch(() => {});
      else T.del('act', id).catch(() => {});
      if (p) T.put('plan', p.id, p).catch(() => {});
      T.refresh();
    });
    T.refresh();
  }
  document.addEventListener('submit', e => {
    if (e.target.id === 'f-log') {
      e.preventDefault();
      speichern(e.target);
    }
  });
  Object.assign(T.ACT, {
    log: b => {
      const a = b.dataset.act && T.acts().find(x => x.id === b.dataset.act),
        p = b.dataset.id && T.plans().find(x => x.id === b.dataset.id);
      T.logDlg({ a, p, d: b.dataset.d || D.today() });
    },
    uebung: () => {
      T.$('#g-liste').insertAdjacentHTML('beforeend', zeile());
      const l = T.$$('#g-liste [data-u="n"]');
      l[l.length - 1].focus();
    },
    logweg: b => {
      const a = S.act.get(b.dataset.id);
      T.$('#dlg').close();
      if (!a) return;
      T.del('act', a.id).catch(() => {});
      const p = T.plans().find(x => (x.act || []).includes(a.id)),
        roh = p && S.plan.get(p.id);
      if (roh) {
        const n = Object.assign({}, roh);
        delete n.status;
        delete n.act;
        T.put('plan', roh.id, n).catch(() => {});
      }
      T.toast('Gelöscht', () => {
        T.put('act', a.id, a).catch(() => {});
        if (roh) T.put('plan', roh.id, roh).catch(() => {});
        T.refresh();
      });
      T.refresh();
    }
  });
})();
