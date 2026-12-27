/* Auf Strava posten: Knopf an der fertigen Einheit, Fenster mit Titel und Text, Einrichtung in den Einstellungen.
   Die App selbst spricht nicht mit Strava. Sie legt einen Auftrag in post/ ab, den der Workflow „Strava“ im Daten-Repository
   ausführt (scripts/strava.mjs). Ohne Verbindung bleibt der Text zum Kopieren */
(function () {
  'use strict';
  const T = window.T,
    S = T.S,
    P = T.P,
    K = T.K,
    esc = T.esc,
    ic = T.ic,
    ABLAUF = 'strava.yml',
    MERK = 'training.strava', // erkennt beim Zurückkommen von Strava, dass die Verbindung hier begonnen hat
    LANGE = 10; // Minuten, nach denen ein Auftrag als hängen geblieben gilt
  const cfg = () => (S.cfg && S.cfg.strava) || {},
    stand = () => S.meta.get('strava') || {},
    an = () => !!(cfg().id && stand().seit);
  let sagt = '', // Meldung in den Einstellungen
    protokoll = ''; // Adresse des letzten Ablaufs, wenn etwas hängt
  const schlaf = ms => new Promise(r => setTimeout(r, ms)),
    // Auch ohne neue Daten zeichnen, aber nicht, während du gerade tippst
    zeichnen = () => {
      S.v++;
      T.refresh();
    };

  /* ---------- Unter der Einheit ---------- */
  const juenger = (iso, min) => Date.now() - Date.parse(iso) < min * 6e4,
    haengt = x => P.stand(x) === 'offen' && !juenger(x.um, LANGE),
    welche = (a, acts) => (acts.length > 1 ? ` (${T.hm(a.sec)})` : ''); // zwei Aufzeichnungen zu einer Einheit
  const zustand = acts =>
    acts
      .map(a => {
        const x = S.post.get(a.id),
          st = P.stand(x),
          link = x && P.link(x),
          wer = esc(welche(a, acts));
        if (!st) return '';
        if (st === 'da')
          return `<li class="ok">${ic('check', 's')}<span>${link ? `<a href="${esc(link)}" target="_blank" rel="noopener">Auf Strava ansehen</a>` : 'Auf Strava'}${wer}${x.hinweis && juenger(x.fertig, 1440) ? '. ' + esc(x.hinweis) : ''}</span></li>`;
        if (st === 'fehler')
          return `<li class="w">${ic('warn', 's')}<span>${x.sid ? 'Der Text auf Strava ist noch der alte' : 'Nicht auf Strava'}${wer}: ${esc(x.grund || 'Strava hat nicht geantwortet.')}</span></li>`;
        return haengt(x)
          ? `<li class="w">${ic('warn', 's')}<span>Noch nicht auf Strava angekommen${wer}.${protokoll ? ` <a href="${esc(protokoll)}" target="_blank" rel="noopener">Protokoll ansehen</a>` : ''}</span></li>`
          : `<li>${ic('sync', 's')}<span>${S.sync.st === 'off' ? 'Geht an Strava, sobald du wieder Netz hast' : 'Geht an Strava, das dauert etwa eine Minute'}${wer}.</span></li>`;
      })
      .join('');
  const knoepfe = acts =>
    acts
      .map(a => {
        const x = S.post.get(a.id),
          st = P.stand(x);
        if (st === 'offen' && !haengt(x)) return '';
        const t = !an() ? 'Text für Strava' : st === 'da' ? 'Text auf Strava ändern' : st ? 'Noch einmal posten' : 'Auf Strava posten';
        return `<button type="button" class="btn q" data-a="post" data-id="${esc(a.id)}">${ic('send', 's')}${t}${esc(welche(a, acts))}</button>`;
      })
      .join('');
  // Steht unter den Werten einer fertigen Einheit. is: Du darfst ändern
  T.postZeile = (acts, is) => {
    const l = zustand(acts),
      k = is ? knoepfe(acts) : '';
    return `${l ? `<ul class="ziele">${l}</ul>` : ''}${k ? `<div class="row" style="margin-top:12px">${k}</div>` : ''}`;
  };

  /* ---------- Fenster ---------- */
  const vorschlag = a =>
    P.abschnitte(a, {
      ...{ cfg: S.cfg, acts: T.acts(), last: T.loadAt(a.date) },
      ...{ namen: K.namen(T.gymPlans()), v: T.gymVerlauf() }
    });
  const fehlt = l => l.map(x => x[0]).filter(k => !T.$(`#f-post [data-teil="${k}"]`).checked);
  let teile = [];
  T.postDlg = function (id) {
    const a = T.acts().find(x => x.id === id);
    if (!a) return;
    const [p] = T.einheitVon(id),
      x = S.post.get(id) || {},
      da = !!x.sid,
      wer = x.wer || cfg().wer || '',
      ohne = Array.isArray(cfg().ohne) ? cfg().ohne : [];
    teile = vorschlag(a);
    const text = x.text == null ? P.text(teile, ohne) : String(x.text);
    T.dlg(
      !an() ? 'Text für Strava' : da ? 'Text auf Strava ändern' : 'Auf Strava posten',
      `<form class="form" id="f-post" data-id="${esc(id)}"><label class="fld">Titel<input id="p-name" value="${esc(x.name || P.titel(a, p))}" maxlength="120" required></label>
      <label class="fld">Text<textarea id="p-text" rows="9" maxlength="5000">${esc(text)}</textarea></label>
      ${teile.length ? `<details><summary>Was im Text steht</summary><div class="teile">${teile.map(([k, t]) => `<label class="sw"><input type="checkbox" data-teil="${k}"${(x.text == null ? !ohne.includes(k) : text.includes(t)) ? ' checked' : ''}>${P.TEILE[k]}</label>`).join('')}</div></details>` : ''}
      ${an() && !da && a.src === 'ich' && a.sport === 'gym' && a.sets ? '<p class="muted sm">Dazu bekommt Strava jeden Satz mit Übung, Wiederholungen und Gewicht.</p>' : ''}
      ${
        an() && !da
          ? `<label class="fld">Wer es sieht<select id="p-wer">${[
              ['', 'Wie in Strava eingestellt'],
              ['follower', 'Nur deine Follower'],
              ['ich', 'Nur du']
            ]
              .map(([k, t]) => `<option value="${k}"${k === wer ? ' selected' : ''}>${t}</option>`)
              .join('')}</select><small class="muted">Mehr Leuten zeigen kannst du es später nur in Strava selbst.</small></label>`
          : ''
      }
      <div class="row">${an() ? `<button class="btn pri">${da ? 'Ändern' : 'Posten'}</button>` : ''}<button type="button" class="btn${an() ? ' q' : ' pri'}" data-a="postkopie">${ic('copy', 's')}Text kopieren</button></div>
      ${an() ? '' : '<p class="muted sm">Mit einer Verbindung zu Strava postet die App selbst. <button type="button" class="lnk" data-a="stravaein">Einrichten</button></p>'}</form>`
    );
  };
  document.addEventListener('change', e => {
    const k = e.target.dataset.teil;
    if (!k) return;
    const f = T.$('#p-text'),
      neu = fehlt(teile),
      vor = e.target.checked ? neu.concat(k) : neu.filter(x => x !== k);
    f.value = P.schalte(f.value, teile, vor, k, e.target.checked);
  });
  // Welche Abschnitte künftig im Vorschlag stehen und wer es sieht. Gemerkt wird nur, was du hier umgestellt hast
  const merken = f => {
    const c = cfg(),
      um = T.$$('[data-teil]', f).filter(x => x.checked !== x.defaultChecked),
      wer = T.$('#p-wer', f),
      neu = { ...c };
    if (um.length) {
      const ohne = (Array.isArray(c.ohne) ? c.ohne : []).filter(k => !um.some(x => x.dataset.teil === k));
      neu.ohne = ohne.concat(um.filter(x => !x.checked).map(x => x.dataset.teil));
      if (!neu.ohne.length) delete neu.ohne;
    }
    if (wer && wer.value !== (c.wer || '')) {
      neu.wer = wer.value;
      if (!neu.wer) delete neu.wer;
    }
    if (!window.GH.gleich(neu, c)) T.put('config', 'main', { ...S.cfg, strava: neu }).catch(() => {});
  };
  function posten(f) {
    const id = f.dataset.id,
      feld = k => T.$('#p-' + k, f),
      alt = S.post.get(id), // auf dem neuesten Stand aufsetzen: Die Automatik schreibt in dieselbe Datei
      name = feld('name').value.trim(),
      text = feld('text').value.trim(),
      wer = feld('wer');
    if (!name) return;
    if (P.stand(alt) === 'da' && alt.name === name && alt.text === text) {
      T.$('#dlg').close();
      return T.toast('Nichts geändert');
    }
    merken(f);
    const neu = { ...alt, name, text, um: new Date().toISOString() };
    if (wer) neu.wer = wer.value;
    if (!neu.wer) delete neu.wer;
    T.$('#dlg').close();
    T.put('post', id, neu)
      .then(() => begleiten(id))
      .catch(() => {});
    T.refresh();
  }
  document.addEventListener('submit', e => {
    if (e.target.id === 'f-post') {
      e.preventDefault();
      if (an()) posten(e.target);
    } else if (e.target.id === 'f-strava') {
      e.preventDefault();
      const id = T.$('#v-stravaid').value.trim();
      if (!/^\d{1,12}$/.test(id)) return T.feldFalsch(T.$('#v-stravaid'), 'Die Client-ID ist eine Zahl.');
      if (id !== cfg().id) T.put('config', 'main', { ...S.cfg, strava: { ...cfg(), id } }).catch(() => {});
      T.toast('Gespeichert');
      T.go({}, true);
    }
  });

  /* ---------- Den Ablauf im Daten-Repository begleiten ---------- */
  // Sieht nach, bis da() stimmt oder der Ablauf ohne Ergebnis endet. Danach steht in protokoll, wo man den Grund findet
  async function warten(da) {
    for (let i = 0; i < 25 && !da(); i++) {
      await schlaf(T.host.takt);
      await T.host.holen(false).catch(() => {});
    }
    if (da()) return '';
    const r = await T.host.lauf(ABLAUF).catch(e => ({ fehlt: e.code === 'fehlt' }));
    protokoll = (r && r.url) || '';
    return !r || r.fehlt
      ? 'Im Daten-Repository fehlt der Ablauf .github/workflows/strava.yml, oder er ist noch nie gelaufen.'
      : 'Das dauert länger als sonst. Im Protokoll auf GitHub steht, woran es liegt.';
  }
  const dabei = new Set();
  async function begleiten(id) {
    if (T.host.lokal) return T.toast('Im lokalen Modus geht es erst an Strava, wenn du den Ordner hochlädst.');
    if (dabei.has(id)) return;
    dabei.add(id);
    T.toast('Geht an Strava');
    await T.host.holen(true).catch(() => {});
    const x = () => S.post.get(id),
      haken = await warten(() => P.stand(x()) !== 'offen');
    dabei.delete(id);
    T.toast(haken || (P.stand(x()) === 'da' ? 'Steht auf Strava' : 'Strava hat es nicht angenommen. Der Grund steht an der Einheit.'));
    zeichnen();
  }

  /* ---------- Verbinden ---------- */
  const sag = t => {
    sagt = t;
    zeichnen();
  };
  // Strava schickt nach der Freigabe zurück zur App und hängt einen Code an die Adresse. Der gilt einmal und nur kurz
  const suche = new URLSearchParams(location.search || '');
  let antwort = suche.get('state') && (suche.get('code') || suche.get('error')) ? Object.fromEntries(suche) : null;
  if (antwort) history.replaceState(null, '', location.pathname + '#einstellungen');
  T.postStart = () => {
    if (antwort) verbinden(antwort);
    antwort = null;
  };
  const verbinden = (T.stravaVerbinden = async ({ code, state, scope = '', error }) => {
    const soll = localStorage.getItem(MERK);
    localStorage.removeItem(MERK);
    T.go({ view: 'einstellungen' });
    if (error) return sag('Du hast die Freigabe bei Strava abgebrochen.');
    if (!soll || soll !== state) return sag('Diese Verbindung hat nicht auf diesem Gerät begonnen. Tippe hier auf „Mit Strava verbinden“.');
    if (!['activity:write', 'activity:read_all'].every(x => scope.includes(x)))
      return sag('Bei Strava fehlte ein Häkchen. Verbinde noch einmal und lass alle an.');
    const vor = stand().um;
    sag('Die Verbindung wird eingerichtet, das dauert etwa eine Minute …');
    try {
      await T.host.start(ABLAUF, { code });
    } catch (e) {
      return sag(
        e.code === 'fehlt'
          ? 'Im Daten-Repository fehlt der Ablauf .github/workflows/strava.yml.'
          : e.code === 'recht'
            ? 'Dem Zugangsschlüssel der App fehlt das Recht „Actions: Read and write“.'
            : T.host.meldung(e)
      );
    }
    sag(await warten(() => stand().um !== vor));
  });
  // Eigene Seite statt neuem Fenster: Nur so landet die Antwort wieder in dieser App
  const hin = () => {
    const state = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(MERK, state);
    T.host.hin(
      'https://www.strava.com/oauth/authorize?' +
        new URLSearchParams({
          ...{ client_id: cfg().id, redirect_uri: T.host.adresse(), response_type: 'code', approval_prompt: 'force' },
          ...{ scope: 'activity:write,activity:read_all', state }
        })
    );
  };

  /* ---------- Einrichtung in den Einstellungen ---------- */
  T.postEinst = () => {
    const da = an(),
      x = stand(),
      id = cfg().id || '',
      link = (u, t, k = '') => `<a${k && ` class="${k}"`} href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`,
      schritte = [
        'Schalte in der Wahoo-App und in MyWhoosh das automatische Hochladen zu Strava aus. Sonst steht jede Einheit dort, bevor du sie hier auswählst.',
        `Stell in Strava unter ${link('https://www.strava.com/settings/privacy', 'Datenschutz')} ein, wer deine Aktivitäten sehen soll. So erscheinen sie, wenn du postest. „Nur du“ passt hier nicht, denn öffnen darf eine App nichts.`,
        `Leg in Strava eine ${link('https://www.strava.com/settings/api', 'eigene Anwendung')} an. Bei „Authorization Callback Domain“ gehört <b>${esc(T.host.domain())}</b> hinein. Trag dann hier ihre Client-ID ein.<form class="row" id="f-strava" style="margin-top:8px"><label class="fld">Client-ID<input id="v-stravaid" value="${esc(id)}" inputmode="numeric" autocomplete="off" maxlength="12"></label><button class="btn">Speichern</button></form>`,
        `Leg auf GitHub zwei Secrets an. <b>STRAVA_SECRET</b> ist das „Client Secret“ von derselben Seite in Strava. <b>SECRETS_KEY</b> ist ein neuer GitHub-Schlüssel nur für dein Daten-Repository: Damit legt der Ablauf den Zugang zu Strava ab und erneuert ihn.<br><span class="row" style="margin-top:8px">${link(T.host.geheimUrl(), 'Schlüssel erstellen', 'btn')}${link(T.host.web('/settings/secrets/actions/new'), 'Secret anlegen', 'btn')}</span>`,
        `Verbinde die App, am einfachsten am Computer. Lass bei Strava alle Häkchen an.<br><button type="button" class="btn${da ? '' : ' pri'}" data-a="stravahin"${id ? '' : ' disabled'} style="margin-top:8px">Mit Strava verbinden</button>`
      ];
    return `<div class="panel" id="strava"><div class="head"><h2>Strava</h2>${da ? `<span class="st ok">${ic('check')}verbunden</span>` : ''}</div>
    <p>${da ? 'An jeder fertigen Einheit steht „Auf Strava posten“. Von selbst geht nichts dorthin.' : 'Poste fertige Einheiten mit einem Knopf, mit Titel und Text aus deinen Daten. Von selbst geht nichts dorthin. Für den Zugang verlangt Strava ein Abo.'}</p>
    ${x.meldung ? `<p class="cond">${ic('warn')}<span>${esc(x.meldung)}</span></p>` : ''}${sagt ? `<p class="b" role="status" style="margin-top:12px">${esc(sagt)}</p>` : ''}
    <details style="margin-top:14px"><summary>${da ? 'Einrichtung ansehen oder neu verbinden' : 'Einrichten'}</summary><ol class="steps" style="margin-top:14px">${schritte.map(s => `<li><span>${s}</span></li>`).join('')}</ol></details></div>`;
  };

  Object.assign(T.ACT, {
    post: b => T.postDlg(b.dataset.id),
    postkopie: () => T.copy(T.$('#p-text').value, 'Text kopiert'),
    stravahin: hin,
    stravaein: () => {
      T.$('#dlg').close();
      T.go({ view: 'einstellungen' });
      const d = T.$('#strava details');
      d.open = true;
      T.$('#strava').scrollIntoView({ block: 'start' });
    }
  });
})();
