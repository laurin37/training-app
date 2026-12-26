/* Laufendes Krafttraining: Sätze abhaken, Pausentimer, wacher Bildschirm, Abschluss.
   Der Stand liegt nach jeder Änderung auf diesem Gerät und übersteht so einen Neustart der App.
   In die Daten kommt erst das fertige Training */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    K = T.K,
    S = T.S,
    esc = T.esc,
    ic = T.ic,
    nf = T.nf;
  const AUFWAERMEN = 60, // Pause nach einem Aufwärmsatz in s
    VERGESSEN = 30 * 6e4; // so lange ohne Berührung, dann darf der Bildschirm wieder ausgehen

  /* ---------- Stand auf diesem Gerät ---------- */
  const geraet = {
    lies(k) {
      try {
        return JSON.parse(localStorage.getItem('training.' + k));
      } catch (e) {
        return null;
      }
    },
    setze(k, v) {
      try {
        if (v == null) localStorage.removeItem('training.' + k);
        else localStorage.setItem('training.' + k, JSON.stringify(v));
      } catch (e) {
        /* bleibt, solange die App offen ist */
      }
    }
  };
  const lesen = () => {
    const l = geraet.lies('laeuft');
    return l && D.ok(l.d) && l.t0 > 0 && Array.isArray(l.ex) && l.ex.every(e => e && e.n && Array.isArray(e.s)) ? l : null;
  };
  /* Das laufende Training, siehe K.beginne: id, d Tag, t0 Beginn, name, gp Plan, gt Training, p Einheit im Kalender,
     ex [{ n, von, w, p, st, rir, info, t Grund, vor letztes Mal, s [{ kg, r, w Aufwärmsatz, ok Zeitpunkt, q Reserve }] }],
     auf offene Karte, pause { bis, dauer, d Übung, n Satz, um }, txt Notiz */
  let L = lesen(),
    ton = geraet.lies('ton') !== false;
  T.laeuft = () => L;
  // Zuletzt vor höchstens zwei Stunden bewegt: Dann führt ein Neustart der App direkt zurück ins Training
  T.imTraining = () => !!L && Date.now() - Math.max(L.t0, ...L.ex.flatMap(e => e.s.map(x => x.ok || 0))) < 72e5;
  const sichern = () => geraet.setze('laeuft', L);
  const neu = () => {
    sichern();
    T.go({}, true);
  };
  addEventListener('storage', e => {
    // In einem zweiten Fenster weitergemacht oder beendet
    if (e.key !== 'training.laeuft') return;
    L = lesen();
    T.go({}, true);
  });

  /* ---------- Bildschirm bleibt an ---------- */
  // Der Browser gibt die Sperre frei, sobald die App in den Hintergrund geht. Beim Zurückkommen und bei jeder Berührung holen wir sie neu
  // Als App auf dem Home-Bildschirm wirkt sie am iPhone erst ab iOS 18.4. Ältere erteilen sie, der Bildschirm geht trotzdem aus
  const ios = navigator.standalone && /OS (\d+)_(\d+)/.exec(navigator.userAgent),
    WIRKT = !ios || +ios[1] + ios[2] / 100 >= 18.04;
  let sperre = null,
    holt = false,
    wach = '', // an, nein oder noch unbekannt
    beruehrt = Date.now();
  const WACH = () =>
    wach === 'an'
      ? `<p class="muted sm">${ic('sun', 's')}Bildschirm bleibt an</p>`
      : wach === 'nein'
        ? `<details class="schlaf"><summary>${ic('warn', 's')}Bildschirm kann ausgehen</summary><p>${
            /iPhone|iPad/.test(navigator.userAgent)
              ? 'Am iPhone hält die App ihn ab iOS 18.4 wach, aber nicht im Stromsparmodus. Sonst hilft: Einstellungen, Anzeige & Helligkeit, Automatische Sperre auf „Nie“.'
              : 'Dein Browser hält ihn gerade nicht wach. Schalte den Energiesparmodus aus oder stell in den Einstellungen ein, dass der Bildschirm später ausgeht.'
          }</p></details>`
        : '';
  const wachZeigen = w => {
    if (wach === w) return;
    wach = w;
    const e = T.$('#wach');
    if (e) e.innerHTML = WACH();
  };
  async function wachHalten() {
    if (!L || sperre || holt || document.hidden) return;
    if (!navigator.wakeLock || !WIRKT) return wachZeigen('nein');
    holt = true;
    try {
      const s = (sperre = await navigator.wakeLock.request('screen'));
      s.addEventListener('release', () => {
        if (sperre !== s) return; // selbst losgelassen
        sperre = null;
        setTimeout(wachHalten, 1000);
      });
      if (L) wachZeigen('an');
      else loslassen();
    } catch (e) {
      if (!document.hidden) wachZeigen('nein');
    }
    holt = false;
  }
  const loslassen = () => {
    if (sperre) sperre.release().catch(() => {});
    sperre = null;
  };

  /* ---------- Ton am Ende der Pause ---------- */
  // Browser erlauben Töne erst nach einer Berührung. Der Ton wird vorgemerkt und kommt deshalb auf die Sekunde genau
  let klang = null,
    vorgemerkt = [];
  const klangHolen = () => {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!ton || !A) return;
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'transient'; // Musik läuft weiter
      klang = klang || new A();
      if (klang.state !== 'running') klang.resume().then(vormerken, () => {});
    } catch (e) {
      klang = null;
    }
  };
  const piep = (in_s, hz) => {
    const o = klang.createOscillator(),
      g = klang.createGain(),
      t = klang.currentTime + in_s;
    o.frequency.value = hz;
    o.connect(g);
    g.connect(klang.destination);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.6, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.start(t);
    o.stop(t + 0.24);
    return o;
  };
  const vormerken = () => {
    for (const o of vorgemerkt.splice(0))
      try {
        o.stop();
      } catch (e) {
        /* schon vorbei */
      }
    const rest = L && L.pause ? (L.pause.bis - Date.now()) / 1000 : 0;
    if (!klang || !ton || rest <= 0) return;
    vorgemerkt = [
      [0, 880],
      [0.3, 880],
      [0.6, 1320]
    ].map(([s, hz]) => piep(rest + s, hz));
  };

  /* ---------- Pause und Uhr ---------- */
  const schreib = (s, t) => {
    for (const e of T.$$(s)) if (e.textContent !== t) e.textContent = t;
  };
  const takt = () => {
    if (!L) return;
    const jetzt = Date.now(),
      p = L.pause;
    schreib('[data-uhr]', T.ms(Math.max(0, jetzt - L.t0) / 1000));
    if (sperre && jetzt - beruehrt > VERGESSEN) loslassen();
    if (!p) return;
    const rest = (p.bis - jetzt) / 1000;
    if (rest <= 0 && !p.um) {
      p.um = 1;
      sichern();
      if (navigator.vibrate) navigator.vibrate([250, 120, 250, 120, 400]);
      return leiste();
    }
    if (rest < -900) {
      delete L.pause;
      sichern();
      return leiste();
    }
    schreib('[data-rest]', rest > 0 ? T.ms(Math.ceil(rest)) : '+' + T.ms(-rest));
    const b = T.$('#laeuft .balken');
    if (b) b.style.width = `${Math.max(0, Math.min(100, (rest / p.dauer) * 100))}%`;
  };
  setInterval(takt, 250);
  const naechsterSatz = () => {
    const e = L.ex[L.auf],
      i = e ? naechster(e) : -1;
    if (i < 0) return '';
    const x = e.s[i];
    return `${e.n}, ${x.w ? 'Aufwärmsatz' : `Satz ${e.s.slice(0, i + 1).filter(y => !y.w).length}`}${x.kg == null ? '' : ': ' + K.satz(x.kg, x.r, e.n)}`;
  };
  // Leiste unten: im Training der Pausentimer, in allen anderen Ansichten der Weg zurück
  const leiste = (T.leiste = () => {
    const el = T.$('#laeuft'),
      hier = T.ui.view === 'training',
      p = L && L.pause;
    el.hidden = !L || S.state !== 'ok' || (hier && !p);
    el.className = `gym${hier ? ' pause' : ''}${p && p.um ? ' um' : ''}`;
    if (el.hidden) {
      el.innerHTML = '';
      return;
    }
    if (!hier)
      el.innerHTML = `<button type="button" data-a="go" data-v="training"><span class="tile">${ic('gym')}</span><span class="t">${esc(L.name)} läuft<small>${p ? (p.um ? 'Pause vorbei' : 'Pause <span class="num" data-rest></span>') : '<span class="num" data-uhr></span>'}</small></span><span class="b">Weiter</span>${ic('right')}</button>`;
    else {
      const e = L.ex[p.d],
        x = e && e.s[p.n],
        frage = x && !x.w && e.rir != null;
      el.innerHTML = `<i class="balken"></i><div class="pz"><strong class="num" role="timer" data-rest></strong><p role="status">${p.um ? '<b>Weiter geht’s</b>' : '<b>Pause</b>'}<br>${esc(naechsterSatz())}</p></div>
      ${frage ? `<div class="rir"><span>Wie viele wären noch gegangen? Ziel ${e.rir}</span><div>${[0, 1, 2, 3, 4].map(n => `<button type="button" data-a="trir" data-n="${n}" aria-pressed="${x.q === n}">${n === 4 ? '4+' : n}</button>`).join('')}</div></div>` : ''}
      <div class="pk"><button type="button" data-a="tpause" data-n="-15" aria-label="15 Sekunden weniger">−15 s</button><button type="button" data-a="tpause" data-n="15" aria-label="15 Sekunden mehr">+15 s</button><button type="button" class="pri" data-a="tweiter">Weiter</button></div>`;
    }
    takt();
  });

  /* ---------- Ansicht ---------- */
  const arbeit = e => e.s.filter(x => !x.w),
    // Der Satz, der dran ist, sonst −1. Nach dem ersten Arbeitssatz ist das Aufwärmen vorbei, auch wenn dort Haken fehlen
    naechster = e => {
      const los = arbeit(e).some(x => x.ok);
      return e.s.findIndex(x => !x.ok && !(x.w && los));
    },
    offen = e => naechster(e) >= 0,
    feldText = v => (v == null ? '' : String(v).replace('.', ',')),
    bestwert = e =>
      K.rekordIn(
        e.n,
        arbeit(e)
          .filter(x => x.ok)
          .map(x => [x.kg || 0, x.r]),
        K.best(T.gymVerlauf().get(K.key(e.n)) || [])
      );
  const satz = function (e, d, x, n, nr, dran) {
    const wo = `data-d="${d}" data-n="${n}"`,
      name = x.w ? 'Aufwärmsatz' : 'Satz ' + nr,
      eins = K.zeit(e.n) ? 5 : 1,
      plus = (k, v, t) =>
        `<button type="button" data-a="tplus" ${wo} data-k="${k}" data-v="${v}" aria-label="${k === 'kg' ? 'Gewicht' : 'Wiederholungen'} ${t}">${t}</button>`;
    return `<div class="satz${x.ok ? ' ok' : ''}${dran ? ' dran' : ''}"><span class="nr" title="${name}">${x.w ? 'A' : nr}</span>
    <label>${T.zahlFeld(`kg-${d}-${n}`, 0, 1000, x.kg, `data-satz="kg" ${wo} aria-label="${name}: Gewicht in kg"`)}</label>
    <label>${T.zahlFeld(`r-${d}-${n}`, 1, 600, x.r, `data-satz="r" ${wo} aria-label="${name}: ${K.zeit(e.n) ? 'Sekunden' : 'Wiederholungen'}"`)}</label>
    <button type="button" class="haken" data-a="tsatz" ${wo} aria-pressed="${!!x.ok}" aria-label="${name} ${x.ok ? 'ist gemacht' : 'abhaken'}">${ic('check')}</button>
    ${dran ? `<div class="pm">${plus('kg', -1, '−' + K.zahl(e.st))}${plus('kg', 1, '+' + K.zahl(e.st))}${plus('r', -1, '−' + eins)}${plus('r', 1, '+' + eins)}</div>` : ''}</div>`;
  };
  const karte = function (e, d) {
    const a = arbeit(e),
      gemacht = a.filter(x => x.ok),
      zu = !offen(e);
    if (L.auf !== d)
      return `<button type="button" class="ueb-zu${zu ? ' ok' : ''}" id="ueb-${d}" data-a="tauf" data-d="${d}"><span class="stand num">${zu ? ic('check') : `${gemacht.length}/${a.length}`}</span><span class="t">${esc(e.n)}<small>${
        a.every(x => x.kg != null)
          ? K.saetze(
              (zu ? gemacht : a).map(x => [x.kg, x.r]),
              e.n
            )
          : K.ziel({ ...e, s: a.length })
      }</small></span>${ic('down')}</button>`;
    const dran = naechster(e),
      best = bestwert(e);
    let nr = 0;
    return `<article class="ueb-auf" id="ueb-${d}"><div class="uk"><div><h2>${esc(e.n)}</h2><p class="muted sm">${K.ziel({ ...e, s: a.length })} · ${e.p ? `Pause ${K.pause(e.p)}` : 'ohne Pause'}${e.s.length > a.length ? ' · A: Aufwärmsatz' : ''}</p></div><button type="button" class="ib" data-a="tmehr" data-d="${d}" aria-label="Mehr zu ${esc(e.n)}">${ic('mehr')}</button></div>
    ${e.info ? `<p class="hinweis">${T.br(e.info)}</p>` : ''}<p>${esc(e.t)}</p>${e.vor ? `<p class="muted sm">Letztes Mal am ${D.day(e.vor.d)}: ${esc(e.vor.t)}</p>` : ''}
    <div class="satz kopf" aria-hidden="true"><span>Satz</span><span>${K.hilfe(e.n) ? 'kg Hilfe' : 'kg'}</span><span>${K.zeit(e.n) ? 'Sekunden' : 'Wdh.'}</span><span></span></div>
    ${e.s.map((x, n) => satz(e, d, x, n, x.w ? 0 : ++nr, n === dran)).join('')}
    ${best ? `<p class="best">${ic('spark', 's')}Bestwert: ${K.satz(best.kg, best.r, e.n)}, ${best.t}</p>` : ''}
    <div class="row"><button type="button" class="btn q" data-a="tsatzneu" data-d="${d}">${ic('plus', 's')}Satz</button>${a.length > 1 && gemacht.length < a.length ? `<button type="button" class="btn q" data-a="tsatzweg" data-d="${d}">Letzten Satz weglassen</button>` : ''}</div></article>`;
  };
  T.viewTraining = function (el) {
    const l = L.ex.flatMap(arbeit),
      n = l.filter(x => x.ok).length,
      fertig = l.length > 0 && n === l.length;
    el.innerHTML = `<div class="tr gym"><header class="trk"><button type="button" class="ib" data-a="go" data-v="kraft" aria-label="Zurück. Das Training läuft weiter">${ic('left')}</button><div><h1>${esc(L.name)}</h1><p class="muted sm num">${L.leicht ? 'leicht · ' : ''}<span data-uhr></span> · ${n} von ${l.length}${L.leicht ? '' : ' Sätzen'}</p></div><button type="button" class="btn${fertig ? ' pri' : ''}" data-a="tende">Beenden</button><div class="fortschritt" role="progressbar" aria-label="Fortschritt" aria-valuemin="0" aria-valuemax="${l.length}" aria-valuenow="${n}"><i style="width:${l.length ? (n / l.length) * 100 : 0}%"></i></div></header>
    <div class="tri"><div class="row trs"><div id="wach">${WACH()}</div><button type="button" class="btn q" data-a="tton" aria-pressed="${ton}">${ic(ton ? 'ton' : 'stumm', 's')}${ton ? 'Ton an' : 'Ton aus'}</button></div>${T.gymNotiz(S.plan.get(L.p))}
    ${L.ex.map(karte).join('') || '<p class="muted">Noch keine Übung. Such dir die erste aus.</p>'}
    <div class="row"><button type="button" class="btn${L.ex.length ? ' q' : ' pri'}" data-a="ttausch">${ic('plus', 's')}Übung</button></div>
    ${fertig ? `<div class="panel fertig" id="fertig"><h2>Alle Sätze geschafft</h2><button type="button" class="btn pri" data-a="tende">${ic('check', 's')}Training beenden</button></div>` : ''}</div></div>`;
    takt();
  };
  // Blättert dorthin. Der Satz, der dran ist, rutscht nur so weit, dass er zwischen Kopf und Pause zu sehen ist
  const hin = (s, block = 'start') => {
    const e = T.$(s);
    if (e) e.scrollIntoView({ block, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  // Nächste Übung mit offenen Sätzen, erst dahinter, dann von vorn. Ohne eine: −1
  const weiter = ab => [...L.ex.keys()].map(i => (ab + 1 + i) % L.ex.length).find(i => offen(L.ex[i])) ?? -1;

  /* ---------- Beginnen und beenden ---------- */
  // t: Training des Plans, sonst ein freies zur Einheit x im Kalender. leicht: ja oder nein, sonst wie im Kalender
  const starten = function (t, x, leicht) {
    const heute = D.today(),
      p = t ? K.imKalender(t, T.gymKal(), heute) : x;
    L = K.beginne({
      ...{ id: `ich-${heute}-${Math.random().toString(36).slice(2, 7)}`, v: T.gymVerlauf(), heute, ms: Date.now(), p },
      t: t && (leicht ?? (p && K.sollLeicht(p, t))) ? K.leicht(t) : t
    });
    L.auf = 0;
    beruehrt = Date.now();
    sichern();
    klangHolen();
    wachHalten();
    T.go({ view: 'training' });
  };
  const beendet = () => {
    L = null;
    sichern();
    vormerken();
    loslassen();
  };
  // Zurück ins Training, nach „Rückgängig“
  const zurueck = alt => {
    L = alt;
    sichern();
    wachHalten();
    T.go({ view: 'training' });
  };
  // Das Training im Plan, wie es in der Datei steht
  const imPlan = o => ((o || {}).tage || []).find(t => t && t.id === L.gt);
  const endeDlg = function () {
    const sek = K.sekunden(L, Date.now()),
      a = K.fertig(L, sek, '');
    if (!a) {
      T.dlg(
        'Training beenden',
        `<p>Noch ist kein Satz abgehakt, also gibt es nichts zu speichern.</p><div class="row" style="justify-content:space-between"><button type="button" class="btn pri" data-a="close">Weiter trainieren</button><button type="button" class="btn dan" data-a="tweg">${ic('trash', 's')}Verwerfen</button></div>`
      );
      return;
    }
    const rest = L.ex.flatMap(arbeit).filter(x => !x.ok).length,
      vorher = T.gymActs()
        .filter(x => x.id !== L.id && !x.leicht && L.gt && K.vonTraining(x, { id: L.gt, plan: L.gp, name: L.name }))
        .pop(),
      best = L.ex.map(e => [e.n, bestwert(e)]).filter(x => x[1]),
      plan = imPlan(S.gym.get(L.gp)),
      anders = plan && !L.leicht ? K.anders(plan.ex, L).t : [];
    T.dlg(
      'Training beenden',
      `<form class="form" id="f-tende" data-sek="${sek}"><dl class="kpi"><div><dt>Dauer</dt><dd>${T.hm(sek)}</dd></div><div><dt>Sätze</dt><dd>${nf(a.sets)}${vorher && vorher.sets ? `<small>letztes Mal ${nf(vorher.sets)}</small>` : ''}</dd></div><div><dt>Volumen</dt><dd>${nf(a.vol)} kg${vorher && vorher.vol ? `<small>letztes Mal ${nf(vorher.vol)} kg</small>` : ''}</dd></div></dl>
      ${rest ? `<p class="cond" style="margin:0">${ic('warn')}<span>${rest === 1 ? 'Ein Satz ist' : `${nf(rest)} Sätze sind`} nicht abgehakt und zähl${rest === 1 ? 't' : 'en'} nicht.</span></p>` : ''}
      ${best.length ? `<ul class="beste">${best.map(([n, b]) => `<li class="best">${ic('spark', 's')}<span><b>${esc(n)}</b>: ${K.satz(b.kg, b.r, n)}, ${b.t}</span></li>`).join('')}</ul>` : ''}
      <div class="f2">${L.gt ? '' : `<label class="fld">Name<input id="te-name" value="${esc(L.name)}" maxlength="60" required></label>`}<label class="fld">Dauer (Minuten)${T.zahlFeld('te-min', 1, 600, Math.round(sek / 60), 'required')}</label></div>
      ${T.rpeFeld('te-rpe')}
      <label class="fld">Notiz<textarea id="te-txt" style="min-height:66px">${esc(L.txt || '')}</textarea></label>
      ${anders.length ? `<label class="sw"><input type="checkbox" id="te-plan"><span>Auch im Plan ändern <span class="muted sm">${esc(anders.join(', '))}</span></span></label>` : ''}
      <div class="row" style="justify-content:space-between"><button class="btn pri">Speichern</button><button type="button" class="btn dan" data-a="tweg">${ic('trash', 's')}Verwerfen</button></div></form>`
    );
  };
  const speichern = function (f) {
    const feld = T.$('#te-min'),
      min = T.feldZahl(feld),
      name = T.$('#te-name') && T.$('#te-name').value.trim();
    if (!min) return;
    const a = K.fertig(L, feld.value === feld.defaultValue ? +f.dataset.sek : min * 60, T.$('#te-txt').value.trim());
    if (name) a.name = name;
    if (T.rpeWert('te-rpe')) a.rpe = T.rpeWert('te-rpe');
    const alt = L,
      training = L.gt && { id: L.gt, plan: L.gp, name: L.name },
      p = [S.plan.get(L.p), training && K.imKalender(training, T.gymKal(), L.d)].find(x => x && !x.status),
      roh = p && S.plan.get(p.id),
      gym = S.gym.get(L.gp);
    T.put('act', a.id, a).catch(() => {});
    if (roh)
      T.put('plan', roh.id, {
        ...{ ...roh, status: 'done', act: [a.id], upd: new Date().toISOString() },
        ...(roh.date === a.date ? {} : { date: a.date, was: roh.was || roh.date })
      }).catch(() => {});
    if (T.$('#te-plan') && T.$('#te-plan').checked)
      T.gymAendern(L.gp, o => {
        const t = imPlan(o);
        if (!t) return false;
        t.ex = K.anders(t.ex, L).ex;
      });
    T.$('#dlg').close();
    beendet();
    T.toast(`Training gespeichert${roh && roh.date !== a.date ? `, im Kalender vom ${D.day(roh.date)} hierher verschoben` : ''}`, () => {
      T.del('act', a.id).catch(() => {});
      if (roh) T.put('plan', roh.id, roh).catch(() => {});
      if (gym) T.put('gym', gym.id, gym).catch(() => {});
      zurueck(alt);
    });
    T.go({ view: 'kalender', mode: 'tag', date: a.date, einheit: a.id });
  };

  /* ---------- Fenster zu einer Übung ---------- */
  const mehrDlg = function (d) {
    const e = L.ex[d],
      l = (T.gymVerlauf().get(K.key(e.n)) || []).slice(-6).reverse();
    T.dlg(
      e.n,
      `<form class="form" id="f-tueb" data-d="${d}">${T.pausenFeld('tu-p', e.p)}
      <label class="fld">Hinweis${e.von && L.gt ? ' <small>Steht dann auch im Plan.</small>' : ''}<input id="tu-info" value="${esc(e.info || '')}" maxlength="200" placeholder="Sitz 4, enger Griff"></label>
      <div class="row"><button class="btn pri">Übernehmen</button><button type="button" class="btn q" data-a="ttausch" data-d="${d}">${ic('sync', 's')}Andere Übung</button><button type="button" class="btn q" data-a="tlass" data-d="${d}">Heute weglassen</button></div></form>
      ${
        l.length
          ? `<div><h3>Die letzten Male</h3>${T.table(
              ['Tag', 'Sätze'],
              l.map(x => [D.day(x.d) + (x.a.leicht ? ', leicht' : ''), K.saetze(x.s, e.n)])
            )}</div>`
          : ''
      }`
    );
  };
  // d: Übung, die ersetzt wird. Ohne kommt eine dazu
  const wahlDlg = function (d) {
    const e = L.ex[d],
      da = L.ex.map(x => K.key(x.n)),
      l = K.auswahl(T.gymVerlauf(), e && e.n)
        .filter(n => !da.includes(K.key(n)))
        .slice(0, 14);
    T.dlg(
      e ? `Statt ${e.n}` : 'Übung hinzufügen',
      `<form class="form" id="f-twahl" data-d="${e ? d : ''}"><label class="fld">Übung<input id="tw-n" list="tw-l" maxlength="80" autocomplete="off" required></label>${T.uebungsListe('tw-l')}<div class="row"><button class="btn pri">Nehmen</button></div>
      ${l.length ? `<div><h3 style="margin-bottom:10px">${e ? 'Für dieselben Muskeln' : 'Vorschläge'}</h3><div class="row">${l.map(n => `<button type="button" class="btn q" data-a="twahl" data-id="${esc(n)}">${esc(n)}</button>`).join('')}</div></div>` : ''}</form>`
    );
  };
  // Setzt an die Stelle der Übung d eine andere oder nichts. Schon gemachte Arbeitssätze bleiben davor stehen: Dann ist das
  // Ergebnis true. Die Pause gehört zu einem Satz und zieht mit um
  const ersetze = (d, ...l) => {
    const e = L.ex[d],
      s = e.s.filter(x => x.ok),
      bleibt = s.some(x => !x.w),
      p = L.pause;
    L.ex.splice(d, 1, ...(bleibt ? [{ ...e, s }] : []), ...l);
    if (p && p.d > d) p.d += l.length + bleibt - 1;
    else if (p && p.d === d) {
      if (bleibt) p.n = s.indexOf(e.s[p.n]);
      else delete L.pause;
    }
    return bleibt;
  };
  const nimm = function (d, name) {
    const alt = L.ex[d],
      gleich = x => K.key(x.n) === K.key(name),
      plan = [T.gymAktiv(), ...T.gymPlans()]
        .flatMap(p => (p ? p.tage : []))
        .flatMap(t => t.ex)
        .find(gleich),
      l = T.gymVerlauf().get(K.key(name)) || [],
      muster = plan || K.ex(l.length ? K.wieZuletzt(l) : { n: name, w: alt && alt.w }),
      e = K.laufend({ ...muster, n: plan ? plan.n : name, s: alt ? arbeit(alt).filter(x => !x.ok).length || 1 : muster.s }, l, L, L.d);
    if (alt) {
      const bleibt = ersetze(+d, e);
      e.von = bleibt ? null : alt.von; // ohne einen Satz der alten steht die neue im Plan an deren Stelle
      L.auf = +d + bleibt;
    } else {
      e.von = null;
      L.auf = L.ex.push(e) - 1;
    }
    vormerken();
    T.$('#dlg').close();
    neu();
    hin('#ueb-' + L.auf);
  };

  /* ---------- Aktionen ---------- */
  // Neuer Wert für einen Satz. Ein geändertes Gewicht gilt auch für die folgenden Sätze, die bisher gleich schwer waren
  const setze = function (e, n, k, v, vorher) {
    e.s[n][k] = v;
    if (k === 'kg' && !e.s[n].w) for (const x of e.s.slice(n + 1)) if (!x.ok && !x.w && (x.kg === vorher || x.kg == null)) x.kg = v;
    sichern();
    for (const x of T.$$('[data-satz]')) {
      const t = feldText(L.ex[+x.dataset.d].s[+x.dataset.n][x.dataset.satz]);
      if (x.value !== t && T.zahl(x.value) !== T.zahl(t)) x.value = t;
      x.setAttribute('value', t);
    }
  };
  // Sagt unter dem Feld, was fehlt
  const fehlt = (d, n, k, t) => {
    const x = T.$(`#${k}-${d}-${n}`);
    T.feldFalsch(x, t, '');
    x.focus();
  };
  Object.assign(T.ACT, {
    gstart: b => {
      if (L) return T.go({ view: 'training' });
      const p = b.dataset.p && T.gymPlans().find(x => x.id === b.dataset.p),
        t = p && p.tage.find(x => x.id === b.dataset.t);
      if (b.dataset.p && !t) return T.toast('Dieses Training steht nicht mehr im Plan.');
      starten(t, S.plan.get(b.dataset.id), b.dataset.leicht && b.dataset.leicht === '1');
    },
    tauf: b => {
      L.auf = L.auf === +b.dataset.d ? -1 : +b.dataset.d;
      neu();
      hin('#ueb-' + b.dataset.d);
    },
    tsatz: b => {
      const d = +b.dataset.d,
        n = +b.dataset.n,
        e = L.ex[d],
        x = e.s[n],
        jetzt = Date.now();
      if (x.ok) {
        if (jetzt - x.ok < 700) return; // doppelt getippt
        delete x.ok;
        delete x.q;
        if (L.pause && L.pause.d === d && L.pause.n === n) delete L.pause;
        vormerken();
        return neu();
      }
      const falsch = ['kg', 'r'].map(k => T.$(`#${k}-${d}-${n}`)).find(f => f && Number.isNaN(T.feldZahl(f)));
      if (falsch) return falsch.focus();
      if (x.kg == null && K.eigen(e.n)) x.kg = 0;
      if (x.kg == null) return fehlt(d, n, 'kg', 'Trag das Gewicht ein. Ohne Gewicht: 0.');
      if (!x.r) return fehlt(d, n, 'r', K.zeit(e.n) ? 'Wie viele Sekunden waren es?' : 'Wie viele waren es?');
      x.ok = jetzt;
      const naechste = offen(e) ? d : weiter(d),
        p = x.w ? Math.min(AUFWAERMEN, e.p) : e.p;
      if (naechste >= 0 && p) L.pause = { bis: jetzt + p * 1000, dauer: p, d, n };
      else delete L.pause;
      L.auf = naechste;
      klangHolen();
      vormerken();
      neu();
      if (naechste === d) hin('.satz.dran', 'nearest');
      else hin(naechste < 0 ? '#fertig' : '#ueb-' + naechste);
    },
    tplus: b => {
      const e = L.ex[+b.dataset.d],
        n = +b.dataset.n,
        x = e.s[n],
        kg = b.dataset.k === 'kg',
        v = (x[b.dataset.k] || 0) + b.dataset.v * (kg ? e.st : K.zeit(e.n) ? 5 : 1);
      setze(e, n, b.dataset.k, kg ? Math.max(0, +v.toFixed(2)) : Math.max(1, v), x.kg);
      for (const k of ['kg', 'r']) T.feldZahl(T.$(`#${k}-${b.dataset.d}-${n}`)); // räumt einen alten Hinweis weg
    },
    tsatzneu: b => {
      const e = L.ex[+b.dataset.d],
        x = arbeit(e).pop() || { kg: null, r: e.w[0] };
      e.s.push({ kg: x.kg, r: x.r });
      neu();
    },
    tsatzweg: b => {
      const d = +b.dataset.d,
        e = L.ex[d],
        n = e.s.lastIndexOf(
          arbeit(e)
            .filter(x => !x.ok)
            .pop()
        ); // Aufwärmsätze und abgehakte bleiben
      e.s.splice(n, 1);
      if (L.pause && L.pause.d === d && L.pause.n > n) L.pause.n--;
      if (!offen(e)) L.auf = weiter(d);
      neu();
    },
    tmehr: b => mehrDlg(+b.dataset.d),
    ttausch: b => wahlDlg(b.dataset.d),
    twahl: b => nimm(b.closest('form').dataset.d, b.dataset.id),
    tlass: b => {
      const d = +b.dataset.d,
        e = L.ex[d],
        vorher = JSON.parse(JSON.stringify(L));
      ersetze(d);
      L.auf = L.ex.length ? weiter(d - 1) : -1;
      T.$('#dlg').close();
      vormerken();
      neu();
      T.toast(`${e.n} weggelassen`, () => {
        L = vorher;
        vormerken();
        neu();
      });
    },
    tpause: b => {
      const p = L.pause;
      if (!p) return;
      p.bis = Math.max(Date.now(), p.bis) + b.dataset.n * 1000;
      p.dauer = Math.max(p.dauer, (p.bis - Date.now()) / 1000);
      if (p.bis > Date.now()) delete p.um;
      sichern();
      klangHolen();
      vormerken();
      leiste();
    },
    tweiter: () => {
      delete L.pause;
      sichern();
      vormerken();
      leiste();
    },
    trir: b => {
      const x = L.ex[L.pause.d].s[L.pause.n],
        n = +b.dataset.n;
      if (x.q === n) delete x.q;
      else x.q = n;
      sichern();
      leiste();
    },
    tton: () => {
      ton = !ton;
      geraet.setze('ton', ton);
      if (ton) {
        klangHolen();
        if (klang) piep(0.05, 880);
      }
      vormerken();
      T.go({}, true);
    },
    tende: endeDlg,
    tweg: () => {
      const alt = L;
      T.$('#dlg').close();
      beendet();
      T.toast('Training verworfen', () => zurueck(alt));
      T.go({ view: 'kraft' });
    }
  });
  document.addEventListener('submit', ev => {
    const f = ev.target;
    if (f.id === 'f-tende') speichern(f);
    else if (f.id === 'f-twahl') {
      const n = T.$('#tw-n').value.trim();
      if (n) nimm(f.dataset.d, n);
    } else if (f.id === 'f-tueb') {
      const e = L.ex[+f.dataset.d],
        info = T.$('#tu-info').value.trim(),
        geaendert = info !== T.$('#tu-info').defaultValue;
      e.p = T.pausenWert('tu-p');
      T.$('#dlg').close();
      if (geaendert) {
        e.info = info;
        if (e.von && L.gt)
          T.gymAendern(L.gp, o => {
            const x = ((imPlan(o) || {}).ex || []).find(y => y && K.key(y.n) === K.key(e.von));
            if (!x) return false;
            if (info) x.info = info;
            else delete x.info;
          });
      }
      neu();
    }
  });

  /* ---------- Eingaben ---------- */
  const zuSatz = x => L && x.dataset && x.dataset.satz && L.ex[+x.dataset.d] && L.ex[+x.dataset.d].s[+x.dataset.n];
  document.addEventListener('input', ev => {
    const x = ev.target;
    if (x.id === 'te-txt' && L) {
      L.txt = x.value;
      return sichern();
    }
    const s = zuSatz(x);
    if (!s) return;
    const v = T.feldZahl(x);
    s[x.dataset.satz] = Number.isNaN(v) ? T.zahl(x.defaultValue) : v; // passt es nicht, gilt der Wert von vorher
    sichern();
  });
  // Erst wenn die Zahl fertig getippt ist, gilt sie auch für die folgenden Sätze
  document.addEventListener('change', ev => {
    const x = ev.target,
      s = zuSatz(x);
    if (s && !Number.isNaN(T.feldZahl(x)))
      setze(L.ex[+x.dataset.d], +x.dataset.n, x.dataset.satz, s[x.dataset.satz], T.zahl(x.defaultValue));
  });
  document.addEventListener('focusin', ev => {
    if (zuSatz(ev.target)) setTimeout(() => ev.target.select(), 0);
  });
  document.addEventListener('keydown', ev => {
    const x = ev.target;
    if (ev.key !== 'Enter' || !zuSatz(x)) return;
    x.blur();
    T.ACT.tsatz(x);
  });
  document.addEventListener(
    'pointerdown',
    () => {
      if (!L) return;
      beruehrt = Date.now();
      wachHalten();
      if (L.pause && !(klang && klang.state === 'running')) {
        klangHolen();
        vormerken();
      }
    },
    true
  );
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !L) return;
    beruehrt = Date.now();
    wachHalten();
    if (klang) klangHolen();
    vormerken();
    takt();
  });
  if (L) wachHalten();
})();
