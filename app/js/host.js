/* Anbindung an GitHub: Daten aus dem privaten Daten-Repository, Automatik über GitHub Actions.
   Alles, was die übrige App von außen braucht, steht in T.host. */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    S = T.S,
    esc = T.esc,
    ic = T.ic;
  const LOKAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname),
    AUTOMATIK = 'abgleich.yml',
    KEY = 'training.zugang';
  let daten = null; // Speicher aus gh.js
  Object.assign(S, { sync: { st: 'idle', msg: '' }, lauf: null, laufMsg: '', login: '' });

  /* ---------- Zugang auf diesem Gerät ---------- */
  const zugang = {
    lesen() {
      if (LOKAL) return { repo: 'lokal/daten', token: 'lokal', api: '/github' };
      try {
        return JSON.parse(localStorage.getItem(KEY));
      } catch (e) {
        return null;
      }
    },
    merken(z) {
      try {
        localStorage.setItem(KEY, JSON.stringify(z));
        return true;
      } catch (e) {
        return false;
      }
    },
    weg() {
      try {
        localStorage.removeItem(KEY);
      } catch (e) {
        /* nichts gespeichert */
      }
    }
  };
  const besitzer = () => (location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i) || [])[1] || '';
  const web = p => `https://github.com/${(daten || zugang.lesen() || {}).repo || `${besitzer()}/training-daten`}${p || ''}`;
  // GitHub verlangt je Schlüssel einen eigenen Namen, deshalb stehen Gerät und Uhrzeit darin (höchstens 40 Zeichen)
  const geraet = () => (navigator.userAgent.match(/iPhone|iPad|Android|Windows|Mac/) || ['Browser'])[0];
  const schluesselUrl = (wofuer, description, rechte) =>
    'https://github.com/settings/personal-access-tokens/new?' +
    new URLSearchParams({
      name: `Trainings-App ${wofuer} ${new Date().toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '')}`,
      description,
      expires_in: '366',
      ...rechte
    });
  const tokenUrl = () => schluesselUrl(geraet(), 'Zugang der Trainings-App auf diesem Gerät', { contents: 'write', actions: 'write' });

  /* ---------- Zwischenspeicher im Browser ---------- */
  const speicher = name => {
    const auf = new Promise((gut, schlecht) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => gut(r.result);
      r.onerror = () => schlecht(r.error);
    });
    const tun = async (f, sofort = true) => {
      const db = await auf;
      return new Promise((gut, schlecht) => {
        const t = db.transaction('kv', 'readwrite'),
          r = f(t.objectStore('kv'));
        if (sofort && t.commit) t.commit(); // sofort abschließen, falls die App gleich zugeht
        t.oncomplete = () => gut(r && r.result);
        t.onerror = t.onabort = () => schlecht(t.error);
      });
    };
    return {
      alle: async () => {
        const db = await auf;
        return new Promise((gut, schlecht) => {
          const m = new Map(),
            r = db.transaction('kv').objectStore('kv').openCursor();
          r.onsuccess = () => {
            const c = r.result;
            if (!c) return gut(m);
            m.set(c.key, c.value);
            c.continue();
          };
          r.onerror = () => schlecht(r.error);
        });
      },
      set: (k, v) => tun(s => s.put(v, k)),
      // wenn: nur löschen, falls der gespeicherte Wert noch passt. Ein anderes Fenster kann ihn geändert haben
      del: (k, wenn) =>
        wenn
          ? tun(s => {
              const r = s.get(k);
              r.onsuccess = () => wenn(r.result) && s.delete(k);
              return r;
            }, false)
          : tun(s => s.delete(k)),
      leeren: () => tun(s => s.clear())
    };
  };

  /* ---------- Datenbank im Format, das store.js erwartet ---------- */
  const abos = new Map();
  const bild = (c, frisch) => ({ docs: [...daten.ordner(c)].map(([id, o]) => ({ id, data: () => o })), metadata: { fromCache: !frisch } });
  const melden = (c, frisch) => (abos.get(c) || []).forEach(f => f(bild(c, frisch)));
  const db = {
    collection: c => ({
      onSnapshot(f) {
        abos.set(c, (abos.get(c) || []).concat(f));
        f(bild(c, daten.bereit));
        return () =>
          abos.set(
            c,
            abos.get(c).filter(x => x !== f)
          );
      }
    }),
    kennungen: c => daten.kennungen(c),
    lesbar: p => !daten.kaputt.has(p + '.json'),
    // Aus einer Sicherung: [[Sammlung, Kennung, Inhalt]], überschreibt nichts
    ergaenzen: l =>
      daten.schreibenAlle(
        l.map(([c, id, o]) => [`${c}/${id}.json`, o]),
        true
      ),
    doc: p => ({
      get: async merken => {
        const o = await daten.lesen(p + '.json', merken);
        return { exists: !!o, data: () => o };
      },
      set: o => daten.schreiben(p + '.json', o),
      delete: () => daten.schreiben(p + '.json', null)
    })
  };

  /* ---------- Öffnen ---------- */
  async function oeffnen() {
    const z = zugang.lesen();
    if (!z || !z.token) {
      S.state = 'login';
      return null;
    }
    let cache;
    try {
      cache = speicher('training:' + z.repo);
      await cache.alle();
    } catch (e) {
      cache = undefined;
    } // z. B. im privaten Fenster
    const abgelehnt = code => ['token', 'fehlt', 'leer'].includes(code); // ohne neuen Schlüssel geht es nicht weiter
    daten = new GH.Daten(
      Object.assign(
        {
          onChange: c => {
            for (const x of c) {
              if (x === 'trace') S.trace.clear();
              melden(x, daten.bereit);
            }
          },
          onState: s => {
            const netz = (S.sync.st === 'off') !== (s.st === 'off'); // weg oder wieder da
            S.sync = s;
            if (abgelehnt(s.code)) Object.assign(S, { state: 'login', login: s.msg });
            T.chips();
            if (s.st === 'err' || netz) T.refresh();
          }
        },
        z,
        cache ? { cache } : { pause: 1500 } // ohne Zwischenspeicher nicht lange sammeln
      )
    );
    const da = await daten.start(),
      erst = daten.abgleich().then(() => {
        daten.bereit = true;
        for (const c of abos.keys()) melden(c, true);
      });
    if (!da) await erst;
    else erst.catch(() => {}); // mit Zwischenspeicher sofort anzeigen
    return db;
  }
  async function anmelden(form) {
    const repo = T.$('#l-repo')
        .value.trim()
        .replace(/^https:\/\/github\.com\//, '')
        .replace(/\/+$|\.git$/g, ''),
      token = T.$('#l-token').value.trim(),
      out = T.$('#l-out');
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !token) {
      out.textContent = 'Trag das Repository als name/repository und den Schlüssel ein.';
      return;
    }
    out.textContent = 'Prüfe den Zugang …';
    const probe = new GH.Daten({ repo, token });
    T.$('button[type=submit]', form).disabled = true;
    try {
      await probe.ruf('GET', '/branches/main');
    } catch (e) {
      out.textContent = probe.meldung(e);
      T.$('button[type=submit]', form).disabled = false;
      return;
    }
    if (!zugang.merken({ repo, token })) {
      out.textContent = 'Dieser Browser speichert nichts. Öffne die App nicht im privaten Fenster.';
      return;
    }
    location.reload();
  }

  /* ---------- Automatik: GitHub Actions im Daten-Repository ---------- */
  const schlaf = ms => new Promise(r => setTimeout(r, ms)),
    lief = (r, min) => r && Date.now() - Date.parse(r.start) < min * 6e4;
  let holt = false;
  async function automatik(vonHand) {
    if (!daten || holt || LOKAL) {
      if (vonHand && LOKAL) T.toast('Im lokalen Modus läuft keine Automatik. Starte „npm run abgleich“.');
      return;
    }
    holt = true;
    try {
      let r = await daten.letzterLauf(AUTOMATIK).catch(e => {
        if (e.code === 'fehlt' || e.code === 'recht') return null;
        throw e;
      });
      S.lauf = r;
      T.refresh();
      if (!vonHand && lief(r, 20)) return;
      if (!(r && r.st !== 'completed')) {
        await daten.anstossen(AUTOMATIK, { voll: vonHand ? 'ja' : 'nein' });
        if (vonHand) T.toast('Der Abgleich läuft, das dauert etwa eine Minute.');
      }
      S.laufMsg = 'Der Abgleich läuft …';
      T.chips();
      T.refresh();
      const alt = r && r.st === 'completed' ? r.id : null;
      for (let i = 0; i < 40; i++) {
        await schlaf(i < 3 ? 6000 : 5000);
        r = await daten.letzterLauf(AUTOMATIK);
        if (r && r.id !== alt && r.st === 'completed') break;
      }
      S.lauf = r;
      await daten.abgleich(false);
      if (vonHand)
        T.toast(r && r.erg === 'success' ? 'Abgeglichen' : 'Der Abgleich ist nicht durchgelaufen. Mehr dazu in den Einstellungen.');
    } catch (e) {
      S.laufFehler =
        e.code === 'recht'
          ? 'Dem Zugangsschlüssel fehlt das Recht „Actions: Read and write“. Der Abgleich läuft trotzdem jede Stunde.'
          : e.code === 'fehlt'
            ? 'Im Daten-Repository fehlt die Automatik (.github/workflows/abgleich.yml).'
            : daten.meldung(e);
      if (vonHand) T.toast(S.laufFehler);
    } finally {
      holt = false;
      S.laufMsg = '';
      T.chips();
      T.refresh();
    }
  }

  T.host = {
    name: 'github',
    eintragen: true,
    db: oeffnen,
    owner: async () => true,
    err: () => '',
    later() {},
    auto() {
      if (T.host.an || S.state !== 'ok') return;
      T.host.an = true;
      automatik(false);
      T.postStart();
      setInterval(() => {
        if (!document.hidden) daten.abgleich(false).catch(() => {});
      }, 6e4);
      document.addEventListener('visibilitychange', () => {
        daten.eilig = document.hidden; // beim Verlassen der App sofort abschicken
        daten.abgleich(document.hidden).catch(() => {});
        if (!document.hidden) automatik(false);
      });
      addEventListener('online', () => daten.abgleich(false).catch(() => {}));
    },
    save: async (name, text) => {
      const a = document.createElement('a'),
        u = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.href = u;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(u), 3e5); // am iPhone fragt der Browser erst nach, das darf dauern
    },
    // Für posten.js: ein Ablauf im Daten-Repository, seine Ergebnisse und der Weg zu Strava
    lokal: LOKAL,
    takt: 8000, // so oft sieht die App nach einem Ergebnis
    holen: sofort => daten.abgleich(sofort),
    start: (datei, was) => daten.anstossen(datei, was),
    lauf: datei => daten.letzterLauf(datei),
    meldung: e => daten.meldung(e),
    web,
    geheimUrl: () => schluesselUrl('Secrets', 'Legt den Zugang zu Strava als Secret im Daten-Repository ab', { secrets: 'write' }),
    domain: () => location.hostname,
    adresse: () => location.origin + location.pathname,
    hin: url => void (location.href = url)
  };

  /* ---------- Stand der Übertragung an Intervals.icu (schreibt die Automatik nach meta/status) ---------- */
  const status = () => S.meta.get('status') || null,
    dran = p => p.date >= D.today() && p.type !== 'ruhe' && p.status !== 'skipped';
  T.icuWant = p => dran(p) && !!(S.cfg.icu || {})[p.sport] && !!T.icuText(p);
  T.icuState = p => {
    if (p.status === 'done' || !T.icuWant(p)) return 'none';
    const s = status();
    if (!s || !s.verbunden) return 'aus';
    const e = (s.einheiten || {})[p.id];
    if (!e || e.hash !== T.rowHash(T.row(p))) return p.date > D.add(D.today(), 28) ? 'spaeter' : 'wartet';
    return e.stand !== 'übertragen' ? 'halt' : e.hinweis && /^\S+: /.test(e.hinweis) ? 'warn' : 'ok';
  };
  // Eine Ablehnung nennt die ganze Adresse der Schnittstelle. Davon hilft nur die Nummer
  T.icuNote = p =>
    ((((status() || {}).einheiten || {})[p.id] || {}).hinweis || '').replace(
      /(?:Athlete \S+ )?(?:GET|POST|PUT|DELETE) https?:\/\/\S+ failed: (\d{3}):?\s*/g,
      (_, n) => (n === '429' ? 'zu viele Anfragen (429)' : `nicht angenommen (Fehler ${n})`)
    );
  // Einheit, die es in Intervals.icu nicht mehr gibt und die die Automatik nicht von selbst löscht (seit einer Stunde weg)
  T.icuFehlt = a => Date.now() - Date.parse(((status() || {}).vermisst || {})[a.id]) > 36e5;
  T.ziele = p => {
    const x = {
      ok: ['check', 'Steht in Intervals.icu. MyWhoosh, Wahoo und dein Kalender bekommen sie von dort.', 'ok'],
      wartet: ['sync', 'Geht in ein bis zwei Minuten an Intervals.icu.', ''],
      spaeter: ['sync', 'Geht 28 Tage vorher an Intervals.icu.', ''],
      halt: ['warn', T.icuNote(p) || 'Intervals.icu hat die Einheit nicht übernommen.', 'w'],
      warn: ['warn', T.icuNote(p), 'w'],
      aus: ['sync', 'Kommt noch nicht von selbst in MyWhoosh und auf den Wahoo.', '']
    }[T.icuState(p)];
    return x
      ? `<ul class="ziele"><li class="${x[2]}">${ic(x[0], 's')}<span>${esc(x[1])}${T.icuState(p) === 'aus' ? ' <button type="button" data-a="go" data-v="einstellungen">Einrichten</button>' : ''}</span></li></ul>`
      : '';
  };
  T.host.hints = () => {
    const o = [],
      s = status(),
      t = D.today(),
      fi = T.ftpAt(S.cfg, t, true),
      fo = T.ftpAt(S.cfg, t, false),
      los = (text, b) => o.push({ t: text, a: 'go', v: 'einstellungen', b: b || 'Ansehen' });
    if (S.sync.st === 'err') los(S.sync.msg);
    if (!s || !s.verbunden) {
      if (T.plans().some(p => p.date > t && T.icuWant(p)))
        los('Deine Einheiten kommen noch nicht von selbst in MyWhoosh und auf den Wahoo.', 'Einrichten');
      return o;
    }
    if (s.ftp && (s.ftp[0] !== fi || s.ftp[1] !== fo))
      los(`Intervals.icu rechnet mit ${s.ftp[0]} W indoor und ${s.ftp[1]} W outdoor, dein Plan mit ${fi} W und ${fo} W.`);
    const st = (s.nurStrava || []).filter(d => T.dayOf(d).rows.some(x => x.p.sport !== 'gym' && x.p.type !== 'ruhe' && !x.acts.length));
    if (st.length)
      los(`Am ${st.map(D.day).join(', ')} kam deine Einheit nur über Strava in Intervals.icu an. Verbinde MyWhoosh und Wahoo dort direkt.`);
    const h = T.plans().filter(p => p.date <= D.add(t, 7) && ['halt', 'warn'].includes(T.icuState(p)));
    if (h.length)
      los(
        `${h.length === 1 ? 'Eine Einheit' : h.length + ' Einheiten'} der nächsten 7 Tage ${h.length === 1 ? 'ist' : 'sind'} nicht in MyWhoosh und Wahoo angekommen.`
      );
    return o;
  };
  // Knopf oben rechts: Speicherstand, Klick stößt den Abgleich an
  T.host.chip = () => {
    const s = S.sync;
    return S.laufMsg && s.st !== 'err'
      ? { st: 'busy', kurz: 'Holt Einheiten', msg: S.laufMsg }
      : {
          st: s.st === 'off' ? 'off' : s.st,
          kurz: { busy: 'Speichert', ok: 'Aktuell', err: 'Prüfen', off: 'Offline', idle: 'Lädt' }[s.st],
          msg: s.msg
        };
  };

  /* ---------- Anmeldung ---------- */
  T.host.login = () => {
    const z = zugang.lesen() || {},
      iphone = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
    return `<section class="band"><div class="two"><div><h1>Mit deinen Daten verbinden</h1><p style="margin-top:12px;max-width:60ch">Deine Trainingsdaten liegen in einem privaten GitHub-Repository. Damit dieses Gerät sie lesen und ändern darf, braucht es einmal einen Zugangsschlüssel.</p>${iphone ? '<p class="note" style="margin-top:16px;max-width:60ch">Leg die App am iPhone zuerst auf den Home-Bildschirm (Teilen, „Zum Home-Bildschirm“) und verbinde sie dort. Safari und Home-Bildschirm merken sich den Schlüssel getrennt.</p>' : ''}
  <ol class="steps" style="margin-top:22px"><li><span>Öffne GitHub. Name, Laufzeit und Rechte sind schon ausgefüllt.<br><a class="btn" href="${esc(tokenUrl())}" target="_blank" rel="noopener">Schlüssel erstellen</a></span></li><li><span>Wähle bei „Repository access“ den Punkt „Only select repositories“ und dort nur dein Daten-Repository. Klicke unten auf „Generate token“ und kopiere den Schlüssel.</span></li><li><span>Füge ihn hier ein.</span></li></ol></div>
  <div class="panel"><form class="form" id="f-login"><label class="fld">Daten-Repository<input id="l-repo" value="${esc(z.repo || (besitzer() ? besitzer() + '/training-daten' : ''))}" placeholder="name/training-daten" autocomplete="off" autocapitalize="off" spellcheck="false" required></label><label class="fld">Zugangsschlüssel<input id="l-token" type="password" autocomplete="off" placeholder="github_pat_…" required></label><button type="submit" class="btn pri">Verbinden</button><p id="l-out" class="b" role="status">${esc(S.login)}</p></form><p class="muted sm" style="margin-top:12px">Der Schlüssel bleibt in diesem Browser und gilt nur für dieses eine Repository. Du kannst ihn auf GitHub jederzeit löschen.</p></div></div></section>`;
  };
  document.addEventListener('submit', e => {
    if (e.target.id === 'f-login') {
      e.preventDefault();
      anmelden(e.target);
    }
  });

  /* ---------- Verbindungen in den Einstellungen ---------- */
  const seit = iso => {
    if (!iso) return 'noch nie';
    const m = Math.round((Date.now() - new Date(iso)) / 6e4);
    return m < 2
      ? 'gerade eben'
      : m < 60
        ? `vor ${m} Minuten`
        : m < 1440
          ? `vor ${Math.round(m / 60)} Stunden`
          : D.mid(D.iso(new Date(iso)));
  };
  const zeilen = l =>
    `<dl class="zeilen">${l
      .filter(x => x[1])
      .map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${b.html || esc(b)}</dd></div>`)
      .join('')}</dl>`;
  const kalender = () =>
    `<details><summary>Plan im Google Kalender zeigen</summary><ol class="steps" style="margin-top:14px"><li><span>Öffne den <a href="https://intervals.icu/" target="_blank" rel="noopener">Kalender in Intervals.icu</a>, klicke dort auf „Options“, dann „Export Calendar“ und kopiere die Adresse.</span></li><li><span>Füge sie im Google Kalender am Computer ein: „Weitere Kalender“, Plus, „Per URL“.</span></li></ol><p class="muted sm" style="margin-top:12px">Google holt Änderungen nur alle paar Stunden.</p></details>`;
  // Am Handy liegt der Weg über Health Connect. Beide Apps dort übertragen nur, wenn man sie öffnet
  const waage = () =>
    `<details id="waage"><summary>Waage verbinden (Android)</summary><p class="muted">Gewicht und Körperfett kommen dann ohne Eintippen zu „Fortschritt“: von der App deiner Waage über Health Connect und Intervals.icu. So geht es mit Renpho:</p><ol class="steps" style="margin-top:14px"><li><span>Öffne in <b>Renpho Health</b> dein Profil („Me“), dann „Apps“ und „Health Connect“. Erlaube dort Gewicht und Körperfett. Die ältere App „RENPHO“ kann das nicht. Bis Android 13 brauchst du vorher Health Connect aus dem Play Store.</span></li><li><span>Hol dir die <a href="https://play.google.com/store/apps/details?id=icu.intervals.app" target="_blank" rel="noopener">App von Intervals.icu</a>, melde dich an und verbinde in ihren Einstellungen Health Connect. Erlaube auch hier Gewicht und Körperfett.</span></li><li><span>Ist Strava mit Intervals.icu verbunden, schalte in den <a href="https://intervals.icu/settings" target="_blank" rel="noopener">Einstellungen von Intervals.icu</a> bei Strava „Update weight from Strava“ aus. Sonst kann das Gewicht aus deinem Strava-Profil die Messung ersetzen.</span></li><li><span>Wiege dich barfuß, sonst fehlt das Körperfett. Öffne gleich danach Renpho Health und dann die App von Intervals.icu. Sie holt den Wert nur, wenn du sie öffnest.</span></li><li><span>Klicke hier auf „Jetzt abgleichen“. Dann steht oben bei „Gewicht“ der Tag der letzten Messung.</span></li></ol><p class="muted sm" style="margin-top:12px">Schritt 5 geht später von selbst, jede Stunde und beim Öffnen der App. Es zählen nur Tage mit Gewicht und Körperfett. Was du hier von Hand einträgst, geht vor. Stimmt ein Wert nicht, ändere ihn in Intervals.icu im Kalender.</p></details>`;
  T.host.html = function () {
    const s = status(),
      an = !!(s && s.verbunden),
      t = D.today(),
      fi = T.ftpAt(S.cfg, t, true),
      fo = T.ftpAt(S.cfg, t, false),
      i = S.cfg.icu || {},
      r = S.lauf,
      bad = an ? T.plans().filter(p => ['halt', 'warn'].includes(T.icuState(p))) : [];
    const knopf = `<div class="row" style="margin-top:14px"><button type="button" class="btn" data-a="abgleich"${holt ? ' disabled' : ''}>${ic('sync', 's')}Jetzt abgleichen</button>${r ? `<a class="btn q" href="${esc(r.url)}" target="_blank" rel="noopener">Protokoll ansehen</a>` : ''}</div>`,
      fehler =
        S.laufFehler ||
        (r && r.erg && r.erg !== 'success' && r.st === 'completed'
          ? 'Der letzte Abgleich ist abgebrochen. Im Protokoll steht, warum.'
          : '');
    return `<div class="panel" id="automatik"><div class="head"><h2>Intervals.icu, MyWhoosh und Wahoo</h2>${an ? `<span class="st ok">${ic('check')}verbunden</span>` : ''}</div>
    ${
      an
        ? `${zeilen([
            ['Zuletzt', r ? seit(r.ende) : ''],
            ['Plan', s.meldung],
            ['Fertige Einheiten', s.einheitenMsg],
            ['Gewicht', s.gewichtMsg],
            ['Angeschlossen', s.geraete],
            ['FTP in Intervals.icu', s.ftp ? `${s.ftp[0]} W indoor, ${s.ftp[1]} W outdoor` : '']
          ])}
    ${s.ftp && (s.ftp[0] !== fi || s.ftp[1] !== fo) ? `<p class="cond">${ic('warn')}<span>Dein Plan rechnet mit ${T.nf(fi)} W indoor und ${T.nf(fo)} W outdoor. Trag in Intervals.icu dieselben Werte ein, sonst stimmen die Watt in MyWhoosh nicht.</span></p>` : ''}
    ${bad.length ? `<ul class="ziele" style="margin-top:12px">${bad.map(p => `<li class="w">${ic('warn', 's')}<span><b>${esc(D.day(p.date))}, ${esc(p.title)}:</b> ${esc(T.icuNote(p) || 'nicht übernommen')}</span></li>`).join('')}</ul>` : ''}`
        : `<p>Damit dein Plan in MyWhoosh und auf den Wahoo kommt und fertige Einheiten hier erscheinen, braucht die Automatik einmal deinen API-Schlüssel von Intervals.icu.</p>
    <ol class="steps" style="margin-top:16px"><li><span>Kopiere den Schlüssel aus den <a href="https://intervals.icu/settings" target="_blank" rel="noopener">Einstellungen von Intervals.icu</a>, ganz unten bei „Developer Settings“.</span></li><li><span>Lege ihn auf GitHub als Secret mit dem Namen <b>INTERVALS_KEY</b> ab. Danach kann ihn niemand mehr auslesen, auch die App und Claude nicht.<br><a class="btn" href="${esc(web('/settings/secrets/actions/new'))}" target="_blank" rel="noopener">Secret anlegen</a></span></li><li><span>Starte den ersten Abgleich.</span></li></ol>${s && s.meldung ? `<p class="cond">${ic('warn')}<span>${esc(s.meldung)}</span></p>` : ''}`
    }
    ${fehler ? `<p class="cond">${ic('warn')}<span>${esc(fehler)}</span></p>` : ''}${S.laufMsg ? `<p class="muted" style="margin-top:12px">${esc(S.laufMsg)}</p>` : ''}${knopf}
    <details style="margin-top:14px"><summary>Was übertragen wird</summary><p class="muted">Dein Plan geht an Intervals.icu und von dort an MyWhoosh und Wahoo. Fertige Einheiten, Gewicht und Körperfett kommen zurück. Das passiert bei jeder Planänderung, beim Öffnen der App und jede Stunde.</p><div class="row" style="gap:0 22px">${[
      'ride',
      'run',
      'swim',
      'gym'
    ]
      .filter(T.an)
      .map(x => `<label class="sw"><input type="checkbox" data-icu="${x}"${i[x] ? ' checked' : ''}>${T.SP[x]}</label>`)
      .join(
        ''
      )}</div><p class="muted">Krafttraining läuft ganz hier in der App. In den Kalender von Intervals.icu gehen davon nur geplante Einheiten mit eigenem Ablauf. Was du selbst in Intervals.icu anlegst, bleibt unberührt.</p></details>${an ? waage() + kalender() : ''}</div>`;
  };
  // Wo die Daten liegen und wie frisch sie sind
  T.host.speicher = function () {
    const l = T.alleActs();
    return `${zeilen([
      ['Repository', LOKAL ? 'lokaler Ordner' : { html: `<a href="${esc(web())}" target="_blank" rel="noopener">${esc(daten.repo)}</a>` }],
      ['Stand', S.sync.msg || 'wird geladen'],
      ['Einheiten', `${T.nf(l.length)}${l[0] ? ' seit ' + D.mid(l[0].date) : ''}`]
    ])}<p class="muted sm" style="margin-top:10px">Jeden früheren Stand kannst du auf GitHub zurückholen.</p>`;
  };
  T.host.abmelden = () =>
    LOKAL
      ? ''
      : '<div class="row" style="margin-top:16px"><button type="button" class="btn q" data-a="abmelden">Auf diesem Gerät abmelden</button></div>';
  const SATZ = 'Lies zuerst CLAUDE.md in meinem Repository training-daten und plane dann direkt dort hinein: ';
  // Steht auf der Seite „Plan“
  T.host.claude = () =>
    `<p>Öffne dein Daten-Repository in Claude Code und sag zum Beispiel „Plane die nächste Woche“. Im Projekt-Chat beginnst du mit diesem Satz:</p><pre class="code">${esc(SATZ)}</pre><button type="button" class="btn" data-a="cpclaude" style="margin-top:12px">${ic('copy', 's')}Satz kopieren</button>`;

  Object.assign(T.ACT, {
    sync: () => {
      daten.abgleich().catch(() => {});
      automatik(true);
    },
    abgleich: () => {
      S.laufFehler = '';
      automatik(true);
    },
    // Von „Fortschritt“ zur Anleitung. Ohne Intervals.icu gibt es sie noch nicht, dann kommt erst diese Verbindung
    waage: () => {
      T.go({ view: 'einstellungen' });
      const d = T.$('#waage');
      if (d) d.open = true;
      (d || T.$('#automatik')).scrollIntoView({ block: 'start' });
    },
    cpclaude: () => T.copy(SATZ, 'Satz kopiert'),
    abmelden: async () => {
      if (daten.offen.size) await daten.abgleich().catch(() => {});
      if (daten.offen.size && !confirm('Es gibt Änderungen, die noch nicht auf GitHub sind. Trotzdem abmelden?')) return;
      zugang.weg();
      try {
        await daten.cache.leeren();
      } catch (e) {
        /* nichts gespeichert */
      }
      location.reload();
    }
  });
  document.addEventListener('change', e => {
    const x = e.target;
    if (x.dataset.icu)
      T.put('config', 'main', Object.assign({}, S.cfg, { icu: Object.assign({}, S.cfg.icu, { [x.dataset.icu]: x.checked }) })).catch(
        () => {}
      );
  });

  // Ohne Netz öffnen und auf dem Startbildschirm ablegen
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
