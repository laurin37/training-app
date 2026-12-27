/* Einstellungen: Sportarten, Puls, Sicherung und das Fenster für FTP-Tests. Die Verbindungen kommen aus host.js */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    S = T.S,
    esc = T.esc,
    ic = T.ic,
    nf = T.nf;
  let laedt = false, // Sicherung wird gerade zusammengestellt
    sagt = ''; // Meldung dazu
  // Fenster für einen FTP-Test. a: die Testfahrt, aus der Tag, beste Minute und Ort schon feststehen
  T.testDlg = function (a) {
    const c = S.cfg,
      aussen = !!a && !T.drin(a);
    T.dlg(
      'FTP-Test eintragen',
      `<form class="form" id="f-test"><div class="f2"><label class="fld">Datum<input type="date" id="t-date" value="${esc(a ? a.date : D.today())}" required></label><label class="fld">Wo<select id="t-ort"><option value="1">Indoor</option><option value="0"${aussen ? ' selected' : ''}>Outdoor</option></select></label><label class="fld">Beste Minute (W)${T.zahlFeld('t-best', 100, 700, a && a.best ? a.best[60] : null, 'placeholder="370"')}</label><label class="fld">oder CP (W)${T.zahlFeld('t-cp', 100, 500)}</label></div><p class="muted sm">FTP = beste Minute im Ramp-Test × ${nf(c.ramp.ftp, 3)}</p><p class="b" id="t-out"></p><button class="btn pri">Übernehmen</button></form>`
    );
    T.testOut();
  };
  // Eine fertige Testfahrt, aus der noch keine FTP eingetragen ist
  T.testOffen = (p, a) =>
    !!a && a.sport === 'ride' && !!a.best && a.best[60] > 0 && !!p && p.type === 'test' && !T.tests().some(x => x.date === a.date);
  // Je Sportart eine Zeile mit Schalter. Ausgeblendet heißt nur: nicht mehr zu sehen, gelöscht wird nichts
  const sportarten = () => {
    const an = T.SPORT.filter(T.an),
      heute = D.today(),
      zeile = s => {
        const n = T.alleActs().filter(a => a.sport === s && !a.cm).length,
          p = T.allePlans().filter(x => x.sport === s && x.type !== 'ruhe' && x.date >= heute && !x.status).length;
        return `<label class="sw sport ${s}"><span class="tile">${ic(s)}</span><span>${T.SP[s]}<small>${[n ? `${nf(n)} ${n === 1 ? 'Einheit' : 'Einheiten'}` : 'Noch keine Einheit', p ? nf(p) + ' geplant' : ''].filter(Boolean).join(', ')}</small></span><input type="checkbox" role="switch" id="sp-${s}" data-sportan="${s}"${T.an(s) ? ' checked' : ''}${an.length === 1 && T.an(s) ? ' disabled' : ''}></label>`;
      };
    return `<div class="panel" id="sportarten"><h2>Sportarten</h2><p class="muted" style="margin:4px 0 8px">Was aus ist, verschwindet überall in der App.</p>${T.SPORT.map(zeile).join('')}${T.mehr('Deine Daten bleiben erhalten und sind beim Einschalten wieder da. Fitness, Form und Ampel rechnen weiter mit allen Einheiten. Geplante Einheiten bleiben im Plan und gehen weiter an Intervals.icu. Eine Sportart bleibt immer an.')}</div>`;
  };
  document.addEventListener('change', e => {
    const s = e.target.dataset.sportan;
    if (!s) return;
    const setze = an => {
      const cfg = Object.assign({}, S.cfg, { aus: T.aus(S.cfg).filter(x => x !== s) });
      if (!an) cfg.aus.push(s);
      if (!cfg.aus.length) delete cfg.aus;
      T.put('config', 'main', cfg).catch(() => {});
      T.go({}, true); // auch die Leiste oben und unten ändert sich
      const x = T.$('#sp-' + s);
      if (x) x.focus({ preventScroll: true });
    };
    setze(e.target.checked);
    T.toast(`${T.SP[s]} ${T.an(s) ? 'eingeblendet' : 'ausgeblendet'}`, () => setze(!T.an(s)));
  });
  T.viewEinst = function (el) {
    const c = S.cfg,
      is = S.owner !== false;
    el.innerHTML = `<section class="band"><div class="wrap"><h1>Einstellungen</h1><div class="two"><div class="wrap">${sportarten()}
  <div class="panel"><h2>Dein Puls</h2><form class="form" id="f-cfg" style="margin-top:14px"><div class="f2"><label class="fld">HFmax${T.zahlFeld('v-hf', 120, 230, c.hfMax)}</label><label class="fld">Schwellenpuls${T.zahlFeld('v-lt', 100, 210, c.lthr)}</label></div><button class="btn">Speichern</button></form><p class="muted sm" style="margin-top:12px">Gilt nur hier, nicht in Intervals.icu. Dein <button type="button" class="lnk" data-a="zuthema" data-s="alle" data-n="gewicht">Gewicht</button>${T.an('ride') ? ' und deine <button type="button" class="lnk" data-a="kurve" data-z="c-ftp">FTP-Tests</button>' : ''} trägst du unter „Fortschritt“ ein.</p></div></div>
  <div class="wrap">${T.host.html(is)}${is ? T.postEinst() : ''}
  <div class="panel"><h2>Speicher und Sicherung</h2>${T.host.speicher()}<p style="margin:14px 0">Die Sicherung enthält alles in einer Datei. Einspielen ergänzt nur, was hier fehlt.</p><div class="row"><button type="button" class="btn" data-a="export"${laedt ? ' disabled' : ''}>${ic('dl', 's')}Alles herunterladen</button>${is ? '<button type="button" class="btn q" data-a="einspielen">Sicherung einspielen</button>' : ''}</div><p id="sich-out" class="b" style="margin-top:12px" role="status">${esc(sagt)}</p>${T.host.abmelden()}</div></div></div></div></section>`;
  };
  // FTP indoor und outdoor aus dem Test. Gemessen ist nur eine von beiden, die andere folgt über outFactor
  T.testOut = () => {
    const c = S.cfg,
      b = T.zahl(T.$('#t-best').value, 100, 700),
      cp = T.zahl(T.$('#t-cp').value, 100, 500),
      f = cp ? Math.round(cp * 0.95) : b ? Math.round(b * c.ramp.ftp) : 0,
      e = T.$('#t-out');
    const r = !f
      ? null
      : T.$('#t-ort').value === '0'
        ? { in: Math.round(f / T.outF(c)), out: f }
        : { in: f, out: Math.round(f * T.outF(c)) };
    e.textContent = r ? `FTP ${r.in} W indoor (${nf(r.in / c.kg, 2)} W/kg), ${r.out} W outdoor` : '';
    return r;
  };
  T.saveTest = async function () {
    const c = S.cfg,
      d = T.$('#t-date').value,
      b = T.feldZahl(T.$('#t-best')),
      cp = T.feldZahl(T.$('#t-cp')),
      f = T.testOut();
    if (Number.isNaN(b) || Number.isNaN(cp)) return;
    if (!f || !D.ok(d)) {
      T.toast('Trag die beste Minute oder die CP ein.');
      return;
    }
    const id = `${d}-${cp ? 'cp' : 'ramp'}`,
      alt = S.test.get(id), // an diesem Tag schon einmal eingetragen
      aussen = T.$('#t-ort').value === '0';
    T.$('#dlg').close();
    await T.put(
      'test',
      id,
      Object.assign(
        { note: 'In der App eingetragen' },
        alt,
        { id, date: d, kind: cp ? 'cp' : 'ramp', ftp: f.in, cp: cp || Math.round(b * c.ramp.cp), in: aussen ? 0 : 1 },
        b ? { best: b } : {}
      )
    ).catch(() => {});
    // Immer auf dem neuesten Stand aufsetzen: Ein anderes Gerät kann inzwischen auch einen Test eingetragen haben
    const neu = { from: d, ...f, note: cp ? 'CP-Test' : 'Ramp' },
      cpNeu = Math.round((cp || b * c.ramp.cp) / (aussen ? T.outF(c) : 1)), // gilt wie überall indoor
      am = () => (S.cfg.ftpHist || []).filter(x => x.from === d),
      mit = l => ({
        ftpHist: (S.cfg.ftpHist || [])
          .filter(x => x.from !== d)
          .concat(l)
          .sort((a, b) => (a.from < b.from ? -1 : 1))
      }),
      vorher = am(),
      cpAlt = S.cfg.cp;
    await T.put('config', 'main', Object.assign({}, S.cfg, mit([neu]), { cp: cpNeu })).catch(() => {});
    T.toast(`FTP ab ${D.short(d)}: ${f.in} W indoor, ${f.out} W outdoor`, async () => {
      await (alt ? T.put('test', id, alt) : T.del('test', id)).catch(() => {});
      // Nur zurücknehmen, was noch von diesem Eintrag stammt
      const meiner = window.GH.gleich(am(), [neu]);
      await T.put('config', 'main', Object.assign({}, S.cfg, meiner ? mit(vorher) : {}, S.cfg.cp === cpNeu ? { cp: cpAlt } : {})).catch(
        () => {}
      );
      T.refresh();
    });
    T.refresh();
  };

  /* ---------- Sicherung ---------- */
  const TEILE = {
      plan: ['geplante Einheit', 'geplante Einheiten'],
      gym: ['Trainingsplan für Kraft', 'Trainingspläne für Kraft'],
      act: ['fertige Einheit', 'fertige Einheiten'],
      trace: ['Verlauf', 'Verläufe'],
      day: ['Tages-Check', 'Tages-Checks'],
      test: ['Test', 'Tests'],
      block: ['Trainingsblock', 'Trainingsblöcke'],
      event: ['Termin', 'Termine'],
      insight: ['Notiz', 'Notizen'],
      coach: ['Hinweis', 'Hinweise'],
      post: ['Eintrag für Strava', 'Einträge für Strava']
    },
    KENNUNG = /^[\p{L}\p{N}_-][\p{L}\p{N} ._-]{0,99}$/u; // wird zum Dateinamen
  const zahl = (n, c) => `${nf(n)} ${TEILE[c][n === 1 ? 0 : 1]}`;
  // Alles, was da ist, auch aus dem Archiv und auch, was die App wegen eines falschen Datums nicht zeigt
  const bestand = c => {
    const m = new Map();
    if (c === 'act' || c === 'day')
      for (const a of S.arch.values()) if (a.id.startsWith(c + 's')) for (const x of a.items || []) m.set(String(x.id || x.date), x);
    for (const [id, x] of S[c]) m.set(id, x);
    return m;
  };
  const melden = t => {
    sagt = t;
    const e = T.$('#sich-out');
    if (e) e.textContent = t;
  };
  const dateien = n => (n === 1 ? 'eine Datei' : nf(n) + ' Dateien');
  T.exportAll = async function () {
    if (laedt) return;
    laedt = true;
    T.refresh();
    const o = { exportiert: new Date().toISOString(), config: S.cfg },
      ids = S.db.kennungen('trace'),
      warten = ids.slice(),
      // Was auf GitHub liegt, hier aber nicht ankam, zum Beispiel weil es beschädigt ist
      fehlt = new Set(ids.map(id => 'trace/' + id));
    for (const c of ['arch', ...Object.keys(TEILE)])
      if (c !== 'trace') for (const id of S.db.kennungen(c)) if (!S[c].has(id)) fehlt.add(c + '/' + id);
    for (const c of Object.keys(TEILE)) o[c] = c === 'trace' ? [] : [...bestand(c)].map(([id, x]) => Object.assign({ id }, x));
    // Die Verläufe liegen einzeln auf GitHub. Antwortet es nicht mehr, nicht für jeden noch einmal warten
    const holen = async () => {
      while (warten.length) {
        const id = warten.pop();
        try {
          const x = await S.db.doc('trace/' + id).get(false);
          if (x.exists) o.trace.push(Object.assign({ id }, x.data()));
          fehlt.delete('trace/' + id);
        } catch (e) {
          if (e.code !== 'unlesbar') warten.length = 0;
        }
        if (o.trace.length % 10 === 0) melden(`Lade Verlauf ${nf(o.trace.length)} von ${nf(ids.length)} …`);
      }
    };
    await Promise.all(Array.from({ length: 8 }, holen));
    if (fehlt.size) o.fehlt = [...fehlt];
    // Je Eintrag eine Zeile, so bleibt die Datei klein und lesbar
    const zeile = v => (Array.isArray(v) ? `[\n${v.map(x => JSON.stringify(x)).join(',\n')}\n]` : JSON.stringify(v));
    try {
      await T.host.save(
        `trainingszentrale-${D.today()}.json`,
        `{\n${Object.entries(o)
          .map(([k, v]) => `${JSON.stringify(k)}: ${zeile(v)}`)
          .join(',\n')}\n}\n`
      );
      melden(
        fehlt.size
          ? `Nicht vollständig: Es fehlt ${dateien(fehlt.size)}, weil sie nicht zu laden war${fehlt.size === 1 ? '' : 'en'} (${[...fehlt].slice(0, 3).join(', ')}${fehlt.size > 3 ? ' …' : ''}). Alles andere ist in der Sicherung.`
          : `Heruntergeladen: ${['plan', 'act', 'day'].map(c => zahl(o[c].length, c)).join(', ')} und alle Verläufe.`
      );
    } catch (e) {
      melden('Die Datei ließ sich nicht speichern.');
    }
    laedt = false;
    T.refresh();
  };

  // Was in der Sicherung steht und hier fehlt. l: [[Sammlung, Kennung, Inhalt]]. null: keine Sicherung dieser App
  T.fehlend = function (text) {
    let o = null;
    try {
      o = JSON.parse(text);
    } catch (e) {
      /* keine Sicherung */
    }
    if (!o || !Array.isArray(o.plan) || !Array.isArray(o.act)) return null;
    const alle = Object.keys(TEILE).flatMap(c => {
        const da = new Set([...S.db.kennungen(c), ...(c === 'trace' ? [] : bestand(c).keys())]);
        return (
          (Array.isArray(o[c]) ? o[c] : [])
            .filter(x => x && typeof x === 'object')
            // Einspielen postet nichts: Ein offener Auftrag für Strava wird wieder zum Entwurf
            .map(x => (c === 'post' && T.P.stand(x) === 'offen' ? { ...x, um: x.fertig } : x))
            .map(x => [c, String(x.id || x.date || ''), x])
            .filter(x => !da.has(x[1]))
        );
      }),
      l = alle.filter(x => KENNUNG.test(x[1])),
      werte = o.config && typeof o.config === 'object' && S.db.lesbar('config/main') && !(S.cfg && window.GH.gleich(o.config, S.cfg));
    return {
      l,
      werte: werte ? o.config : null,
      vom: D.iso(new Date(o.exportiert)),
      ohne: alle.length - l.length, // Name unbrauchbar
      fehlt: Array.isArray(o.fehlt) ? o.fehlt.length : 0 // war schon beim Herunterladen nicht dabei
    };
  };
  let wahl = null;
  T.einspielDlg = function (text) {
    wahl = T.fehlend(text);
    if (!wahl) return T.toast('Das ist keine Sicherung aus dieser App.');
    const { l, werte, vom, ohne, fehlt } = wahl,
      n = c => l.filter(x => x[0] === c).length,
      neu = !S.cfg || !(S.plan.size + S.act.size + S.arch.size), // frisch angelegtes Repository
      haken = (c, t, an) => `<label class="sw"><input type="checkbox" name="${c}"${an ? ' checked' : ''}>${esc(t)}</label>`;
    T.dlg(
      'Sicherung einspielen',
      `<form class="form" id="f-sich"><p>${D.ok(vom) ? `Sicherung vom ${esc(D.mid(vom))}. ` : ''}${l.length ? 'Das fehlt hier und kommt dazu, auch was du seitdem gelöscht hast. Was schon da ist, bleibt, wie es ist.' : 'Hier fehlt nichts daraus.'}</p>
      ${fehlt ? `<p class="cond">${ic('warn')}<span>Diese Sicherung war beim Herunterladen nicht vollständig, es fehlt ${dateien(fehlt)}.</span></p>` : ''}
      ${ohne ? `<p class="cond">${ic('warn')}<span>${ohne === 1 ? 'Ein Eintrag hat' : nf(ohne) + ' Einträge haben'} einen unbrauchbaren Namen und bleib${ohne === 1 ? 't' : 'en'} draußen.</span></p>` : ''}
      ${Object.keys(TEILE)
        .filter(n)
        .map(c => haken(c, zahl(n(c), c), true))
        .join('')}
      ${werte ? haken('config', 'Auch deine Werte ersetzen: Gewicht, Puls, FTP, Zonen und Regeln', neu) : ''}
      ${l.length || werte ? '<div class="row"><button class="btn pri">Einspielen</button></div>' : ''}</form>`
    );
  };
  async function einspielen(f) {
    if (!wahl) return;
    const an = c => (T.$(`input[name="${c}"]`, f) || {}).checked,
      l = wahl.l.filter(x => an(x[0])),
      werte = an('config') && wahl.werte;
    wahl = null;
    T.$('#dlg').close();
    if (!l.length && !werte) return;
    if (werte) T.put('config', 'main', werte).catch(() => {});
    if (l.length) await S.db.ergaenzen(l);
    const was = [l.length ? `${nf(l.length)} ${l.length === 1 ? 'Eintrag' : 'Einträge'}` : '', werte ? 'deine Werte' : ''];
    melden(`Eingespielt: ${was.filter(Boolean).join(' und ')}. Oben rechts siehst du, wann alles auf GitHub ist.`);
    if (!T.$('#sich-out')) T.toast(sagt);
    T.refresh();
  }
  document.addEventListener('submit', e => {
    if (e.target.id !== 'f-sich') return;
    e.preventDefault();
    einspielen(e.target);
  });
  T.ACT.testneu = b => T.testDlg(b.dataset.id && T.alleActs().find(a => a.id === b.dataset.id));
  T.ACT.einspielen = () => {
    // Eigenes Feld außerhalb der Ansicht: Die darf sich neu zeichnen, während die Dateiauswahl offen ist
    const f = document.createElement('input');
    f.type = 'file';
    f.accept = '.json,application/json';
    f.hidden = true;
    f.oncancel = () => f.remove();
    f.onchange = async () => {
      const d = f.files[0];
      f.remove();
      if (d) T.einspielDlg(await d.text());
    };
    document.body.append(f);
    f.click();
  };
})();
