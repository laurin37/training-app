/* Navigation, Aktionen, Start */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    S = T.S,
    esc = T.esc,
    ic = T.ic;
  const NAV = [
      ['start', 'home', 'Übersicht'],
      ['kalender', 'cal', 'Kalender'],
      ['plan', 'plan', 'Plan'],
      ['kraft', 'gym', 'Kraft'],
      ['fortschritt', 'prog', 'Fortschritt'],
      ['einstellungen', 'regler', 'Einstellungen']
    ],
    // Am Handy ist unten Platz für fünf. „Einstellungen“ steht dort oben rechts
    LEISTEN = { nav: () => true, tabs: k => k !== 'einstellungen', oben: k => k === 'einstellungen' },
    BEREICH = { training: 'kraft', kraftplan: 'plan' }; // Ansichten innerhalb eines Bereichs
  T.ui = { view: 'start', mode: 'woche', date: D.today(), sport: 'alle', range: '12w' };
  const main = T.$('#main');

  /* ---------- Adresse und Navigation ---------- */
  const read = () => {
    const h = decodeURIComponent(location.hash.slice(1))
        .replace(/^daten$/, 'einstellungen')
        .replace(/^analyse$/, 'fortschritt'), // hießen früher so
      m = h.match(/^tag-(\d{4}-\d\d-\d\d)$/),
      plan = h.match(/^kraftplan-(.+)$/),
      einheit = h.match(/^einheit-(.+)$/);
    T.ui.einheit = einheit && einheit[1];
    if (einheit) {
      T.ui.view = 'kalender';
      T.ui.mode = 'tag';
    } else if (m) {
      T.ui.view = 'kalender';
      T.ui.mode = 'tag';
      T.ui.date = m[1];
    } else if (plan) {
      T.ui.view = 'kraftplan';
      T.ui.gp = plan[1];
    } else if (h === 'training' || NAV.some(n => n[0] === h)) {
      T.ui.view = h;
      if (h === 'kalender' && T.ui.mode === 'tag') T.ui.mode = T.ui.back || 'woche';
    }
  };
  const write = ersetzen => {
    const { view, mode, date, gp, einheit } = T.ui,
      h =
        '#' +
        (view === 'kalender' && mode === 'tag'
          ? einheit
            ? 'einheit-' + encodeURIComponent(einheit)
            : 'tag-' + date
          : view === 'kraftplan'
            ? 'kraftplan-' + encodeURIComponent(gp)
            : view);
    if (location.hash !== h) {
      try {
        history[ersetzen ? 'replaceState' : 'pushState'](null, '', h);
      } catch (e) {
        /* Adresse bleibt stehen */
      }
    }
  };
  const nav = () => {
    for (const [wo, zeigt] of Object.entries(LEISTEN)) {
      const n = T.$('nav.' + wo);
      n.hidden = S.state === 'login';
      n.innerHTML = NAV.filter(x => zeigt(x[0]) && (x[0] !== 'kraft' || T.an('gym')))
        .map(
          ([k, i, t]) =>
            `<button type="button" data-a="go" data-v="${k}" aria-label="${t}"${(BEREICH[T.ui.view] || T.ui.view) === k ? ' aria-current="page"' : ''}>${ic(i)}<span>${t}</span></button>`
        )
        .join('');
    }
    T.$('.brand').disabled = S.state === 'login'; // sonst wäre ein halb eingegebener Zugangsschlüssel weg
  };
  const go = (T.go = (o, keep) => {
    if (o.view || o.mode || o.date) T.ui.einheit = null; // woandershin, außer o nennt eine
    Object.assign(T.ui, o);
    write();
    render(true);
    if (!keep) window.scrollTo(0, 0);
  });
  window.addEventListener('popstate', () => {
    read();
    render(true);
    window.scrollTo(0, 0);
  });
  window.addEventListener('hashchange', () => {
    const b = JSON.stringify(T.ui);
    read();
    if (JSON.stringify(T.ui) !== b) {
      render(true);
      window.scrollTo(0, 0);
    }
  });

  /* ---------- Zeichnen ---------- */
  const VIEW = {
    start: () => T.viewStart(main),
    kalender: () => {
      if (T.ui.einheit && !T.einheitVon(T.ui.einheit)) {
        T.ui.einheit = null; // gelöscht: weiter mit ihrem Tag
        write(true);
      }
      T.viewCal(main);
    },
    plan: () => T.viewPlan(main),
    kraft: () => T.viewKraft(main),
    kraftplan: () => T.viewKraftplan(main),
    training: () => T.viewTraining(main),
    fortschritt: () => T.viewProg(main),
    einstellungen: () => T.viewEinst(main)
  };
  // Beim Tippen nicht neu zeichnen. Ein Klick im Tages-Check ist dagegen schon gespeichert und hält nichts auf
  const busy = () => {
    if (T.hold) return true;
    const a = document.activeElement;
    return a && main.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !(a.type === 'radio' && a.closest('[data-check]'));
  };
  let raf = 0,
    late = false,
    sig = '';
  function render(force) {
    clearTimeout(raf);
    raf = 0;
    if (!force && busy()) {
      late = true;
      return;
    }
    late = false;
    if (T.ui.view === 'training' && !T.laeuft()) T.ui.view = 'kraft';
    if (S.state === 'ok' && !T.an('gym') && ['kraft', 'kraftplan'].includes(T.ui.view)) {
      T.ui.view = 'start'; // Kraft ist ausgeblendet
      write(true);
    }
    const training = S.state === 'ok' && T.ui.view === 'training';
    nav();
    T.chips();
    document.body.className = training ? 'imtraining' : '';
    if (training && !force && T.$('.tr', main)) return; // hängt nicht an den Daten, und unter dem Finger soll nichts verrutschen
    T.leiste();
    if (S.state !== 'ok') {
      main.innerHTML = state();
      sig = '';
      return;
    }
    // „Details“ steht unter jedem Diagramm, deshalb gehört die Überschrift dazu
    const kenn = x => {
        const f = x.closest('figure'),
          h = f && T.$('h3', f);
        return (h ? h.textContent + '|' : '') + x.textContent;
      },
      open = T.$$('details[open]>summary', main).map(kenn),
      foc = document.activeElement && main.contains(document.activeElement) ? document.activeElement : null,
      fk =
        foc && foc.dataset && foc.dataset.a
          ? `[data-a="${foc.dataset.a}"]${foc.dataset.id ? `[data-id="${CSS.escape(foc.dataset.id)}"]` : ''}${foc.dataset.d ? `[data-d="${foc.dataset.d}"]` : ''}${foc.dataset.n != null ? `[data-n="${foc.dataset.n}"]` : ''}${foc.dataset.m ? `[data-m="${foc.dataset.m}"]` : ''}`
          : foc && foc.type === 'radio'
            ? `input[name="${foc.name}"][value="${foc.value}"]`
            : null,
      y = window.scrollY;
    T.untip();
    T.dropCharts(main);
    try {
      VIEW[T.ui.view]();
    } catch (e) {
      console.error(e);
      main.innerHTML = `<section class="band"><h1>Diese Ansicht lässt sich gerade nicht zeigen</h1><p style="margin-top:10px">Lade die Seite neu. Bleibt es dabei, gib Claude Code diese Meldung: „${esc(e.message)}“.</p></section>`;
      return;
    }
    if (!force || foc) {
      for (const s of T.$$('details>summary', main)) if (open.includes(kenn(s))) s.parentElement.open = true;
      if (fk) {
        try {
          const e = T.$(fk, main);
          if (e) e.focus({ preventScroll: true });
        } catch (e) {
          /* kein Fokusziel */
        }
      }
      if (!force) window.scrollTo(0, y);
    }
  }
  // Datenänderungen zusammenfassen; nur zeichnen, wenn sich etwas geändert hat
  T.refresh = () => {
    if (raf) return;
    raf = setTimeout(() => {
      raf = 0;
      const s = [S.v, S.state, S.owner, S.sync.st, S.laufMsg, S.lauf && S.lauf.id, D.today()].join('|');
      if (s === sig) return;
      sig = s;
      render(false);
    }, 80);
  };
  main.addEventListener('focusout', () =>
    setTimeout(() => {
      if (late && !busy()) render(false);
    }, 150)
  );
  main.addEventListener('pointerup', () =>
    setTimeout(() => {
      if (late && !busy()) render(false);
    }, 150)
  );
  const seite = (t, x, mehr = '') =>
    `<section class="band"><h1>${t}</h1><p class="muted" style="margin-top:10px;max-width:62ch">${x}</p>${mehr}</section>`;
  const state = () =>
    S.state === 'login'
      ? T.host.login()
      : S.state === 'nodb'
        ? seite(
            'Deine Daten sind gerade nicht erreichbar',
            esc(S.sync.msg || S.login || 'Prüfe die Internetverbindung und lade die Seite neu.')
          )
        : S.state === 'empty'
          ? !S.db.lesbar('config/main')
            ? seite(
                'Deine Einstellungen sind beschädigt',
                'Die Datei config/main.json auf GitHub ist nicht lesbar. Deine Daten sind noch da. Lass Claude die Datei reparieren oder hole auf GitHub den Stand davor zurück.'
              )
            : seite(
                'Hier ist noch kein Training',
                'Im Daten-Repository fehlt die Datei config/main.json. Wie du anfängst, steht in der README der App.',
                '<div class="row" style="margin-top:18px"><button type="button" class="btn" data-a="einspielen">Sicherung einspielen</button></div>'
              )
          : seite(
              'Lade dein Training …',
              S.state === 'slow'
                ? 'Das dauert länger als sonst. Lade die Seite neu, wenn in einer Minute nichts erscheint.'
                : 'Pläne, Einheiten und Auswertungen kommen aus deinem privaten Repository.'
            );
  T.chips = () => {
    const c = T.$('#syncchip'),
      s = T.host.chip(),
      [k, i] = { idle: ['', 'sync'], busy: ['busy', 'sync'], ok: ['ok', 'check'], err: ['bad', 'warn'], off: ['', 'warn'] }[s.st] || [
        '',
        'sync'
      ];
    c.className = 'chip ' + k;
    c.innerHTML = `${ic(i)}<span class="l">${esc(s.kurz)}</span>`;
    c.title = s.msg || 'Abgleichen';
    c.setAttribute('aria-label', `${s.kurz}${s.msg ? ': ' + s.msg : ''}. Klicken gleicht ab.`);
    c.hidden = S.state !== 'ok';
  };

  /* ---------- Aktionen ---------- */
  const step = n => {
    const u = T.ui;
    return n === 0 ? D.today() : u.mode === 'tag' ? D.add(u.date, n) : u.mode === 'woche' ? D.add(u.date, 7 * n) : D.addM(u.date, n);
  };
  T.openWeek = d => {
    T.ui.back = 'woche';
    go({ view: 'kalender', mode: 'woche', date: d });
  };
  const setP = (id, x, msg) => {
    const p = S.plan.get(id),
      old = Object.assign({}, p),
      n = Object.assign({}, p, x, { upd: new Date().toISOString() });
    for (const k in x) if (x[k] === undefined) delete n[k];
    T.put('plan', id, n).catch(() => {});
    T.toast(msg, () => {
      T.restore(id, old);
      T.host.later();
      T.refresh();
    });
    T.host.later();
    T.refresh();
  };
  const ACT = T.ACT;
  Object.assign(ACT, {
    go: b =>
      go({
        view: b.dataset.v,
        phase: null, // der Plan beginnt wieder bei der laufenden Phase
        mode: b.dataset.v === 'kalender' ? (T.ui.mode === 'tag' ? T.ui.back || 'woche' : T.ui.mode) : T.ui.mode,
        date: b.dataset.v === 'kalender' && T.ui.view === 'kalender' ? D.today() : T.ui.date
      }),
    // Mit data-id öffnet sich die Einheit, sonst der Tag
    day: b => {
      if (T.ui.mode !== 'tag') T.ui.back = T.ui.mode;
      go({ view: 'kalender', mode: 'tag', date: b.dataset.d, einheit: b.dataset.id || null });
    },
    cal: b => {
      T.ui.back = b.dataset.m === 'tag' ? T.ui.mode : b.dataset.m;
      go({ view: 'kalender', mode: b.dataset.m, date: b.dataset.d || T.ui.date });
    },
    nav: b => go({ date: step(+b.dataset.n) }, true),
    new: b => {
      T.editDlg(null, b.dataset.d);
      if (b.dataset.s) {
        const s = T.$('#e-sport');
        s.value = b.dataset.s;
        s.onchange();
      }
    },
    edit: b => T.editDlg(b.dataset.id),
    move: b => T.moveDlg(b.dataset.id),
    close: () => T.$('#dlg').close(),
    skip: b => {
      const p = S.plan.get(b.dataset.id);
      p.status === 'skipped'
        ? setP(p.id, { status: undefined, why: undefined }, 'Steht wieder im Plan')
        : setP(p.id, { status: 'skipped' }, 'Als ausgefallen markiert');
    },
    del: b => {
      const id = b.dataset.id,
        p = S.plan.get(id);
      T.$('#dlg').close();
      T.delPlan(id).catch(() => {});
      T.toast('Einheit gelöscht', () => {
        T.restore(id, p);
        T.host.later();
        T.refresh();
      });
      T.host.later();
      T.refresh();
    },
    copy: b => {
      const p = S.plan.get(b.dataset.id);
      T.copy(b.dataset.n != null ? p.alt[+b.dataset.n].code : p.code, 'Workout-Text kopiert');
    },
    usealt: b => {
      const p = S.plan.get(b.dataset.id),
        a = p.alt[+b.dataset.n],
        n = Object.assign({}, p, { code: a.code, in: a.in != null ? a.in : p.in }),
        q = T.planOf(n);
      setP(
        p.id,
        {
          code: a.code,
          in: n.in,
          dur: q ? q.sec : p.dur,
          tss: q ? q.tss : p.tss,
          alt: [{ t: 'Ursprünglicher Plan: ' + p.title, code: p.code, in: p.in }].concat(p.alt.filter((x, i) => i !== +b.dataset.n))
        },
        `Geändert: ${a.t}`
      );
    },
    sport: b => go({ sport: b.dataset.s }, true),
    range: b => go({ range: b.dataset.r }, true),
    blk: b => go({ blk: b.dataset.id }, true),
    unkeep: b => {
      const id = b.dataset.id,
        o = S.coach.get(id);
      T.del('coach', id).catch(() => {});
      T.toast('Antwort gelöscht', () => {
        T.put('coach', id, o).catch(() => {});
        T.refresh();
      });
      T.refresh();
    },
    export: () => T.exportAll()
  });
  document.addEventListener('click', e => {
    let b = e.target.closest('[data-a]');
    if (!b) {
      // Freie Fläche eines Tages im Kalender: zählt wie der Knopf mit dem Datum
      const z = e.target.closest('[data-drop]');
      b = z && z.querySelector('[data-a="day"]');
    }
    if (!b || b.disabled || !ACT[b.dataset.a]) return;
    e.preventDefault();
    ACT[b.dataset.a](b);
  });
  document.addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    if (f.id === 'f-edit') T.saveEdit(f);
    else if (f.id === 'f-move') {
      const d = T.$('#mv-date').value,
        id = f.dataset.id;
      T.$('#dlg').close();
      T.moveTo(id, d);
    } else if (f.id === 'f-test') T.saveTest();
    else if (f.id === 'f-kg') {
      const kg = T.feldZahl(T.$('#kg-neu')),
        tag = D.today(),
        kgAlt = S.cfg.kg,
        alt = (S.cfg.kgHist || []).find(x => x.from === tag),
        neu = { ...alt, from: tag, kg }, // Körperfett von der Waage bleibt
        setze = (kg, x) => T.put('config', 'main', Object.assign({}, S.cfg, T.mitKg(kg, tag, x))).catch(() => {});
      if (!kg) return;
      delete neu.src; // ab jetzt von Hand eingetragen, das überschreibt der Abgleich nicht
      document.activeElement.blur(); // sonst wartet das Diagramm, bis der Cursor das Feld verlässt
      setze(kg, neu);
      T.toast('Gewicht eingetragen', () => {
        // Nur dieser Eintrag: Andere Tage kann der Abgleich inzwischen geholt haben
        setze(S.cfg.kg === kg ? kgAlt : S.cfg.kg, alt);
        T.refresh();
      });
      T.refresh();
    } else if (f.id === 'f-cfg') {
      const o = {};
      let falsch = false;
      for (const [k, id] of Object.entries({ hfMax: 'hf', lthr: 'lt' })) {
        const e = T.$('#v-' + id),
          v = T.feldZahl(e);
        if (Number.isNaN(v)) falsch = true;
        else if (v && e.value !== e.defaultValue) o[k] = v; // Unberührtes kann inzwischen woanders geändert sein
      }
      if (falsch) return;
      if (!Object.keys(o).length) return T.toast('Nichts geändert');
      T.put('config', 'main', Object.assign({}, S.cfg, o))
        .then(() => T.toast('Gespeichert'))
        .catch(() => {});
      T.refresh();
    }
  });
  document.addEventListener('change', e => {
    const x = e.target,
      f = x.closest('[data-check]');
    if (f) return T.saveCheck(f, x);
    if (x.id === 'mv-date') return T.moveWarn();
    if (x.dataset.aChange === 'ex') return go({ ex: x.value }, true);
  });
  document.addEventListener('input', e => {
    const x = e.target,
      f = x.closest('[data-check]');
    if (f && x.type !== 'radio') {
      getippt = Date.now();
      return T.saveCheck(f, x);
    }
    if (x.id === 't-best' || x.id === 't-cp' || x.id === 't-ort') T.testOut();
  });
  document.addEventListener('keydown', e => {
    if (
      (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
      T.ui.view === 'kalender' &&
      !T.ui.einheit &&
      !e.altKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.shiftKey &&
      !T.$('#dlg').open &&
      !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)
    )
      go({ date: step(e.key === 'ArrowLeft' ? -1 : 1) }, true);
  });
  T.$('#dlg').addEventListener('click', e => {
    if (e.target.id === 'dlg') {
      const r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close();
    }
  });

  /* ---------- Ziehen auf einen anderen Tag ---------- */
  let drag = null;
  const clear = () => T.$$('.drop').forEach(x => x.classList.remove('drop'));
  main.addEventListener('dragstart', e => {
    const b = e.target.closest('[draggable="true"]');
    if (!b) return;
    drag = b.dataset.id;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', drag);
  });
  main.addEventListener('dragover', e => {
    const z = drag && e.target.closest('[data-drop]');
    if (!z) return;
    e.preventDefault();
    if (!z.classList.contains('drop')) {
      clear();
      z.classList.add('drop');
    }
  });
  main.addEventListener('drop', e => {
    const z = drag && e.target.closest('[data-drop]');
    if (!z) return;
    e.preventDefault();
    clear();
    T.moveTo(drag, z.dataset.drop);
    drag = null;
  });
  main.addEventListener('dragend', () => {
    drag = null;
    clear();
  });

  /* ---------- Tageswechsel ---------- */
  // Der Tages-Check der Übersicht gehört nach Mitternacht zu einem anderen Tag. Blieb die App über Nacht offen, wird er neu gezeichnet,
  // bevor eine Eingabe noch beim Vortag landet. Wer um Mitternacht gerade tippt, schreibt erst zu Ende.
  let day = D.today(),
    getippt = 0; // letzte getippte Eingabe im Tages-Check
  const tagNeu = () => {
    const t = D.today(),
      a = document.activeElement;
    if (t === day || Date.now() - getippt < 12e4) return;
    if (T.ui.date === day) T.ui.date = t;
    day = t;
    if (a && a.closest('[data-check]')) a.blur(); // dort ist alles schon gespeichert, der Cursor hält nichts auf
    render(false);
  };
  setInterval(tagNeu, 6e4);
  addEventListener('focus', tagNeu);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) tagNeu();
  });
  for (const art of ['pointerdown', 'keydown'])
    document.addEventListener(
      art,
      e => {
        if (e.target.closest && e.target.closest('[data-check]')) tagNeu();
      },
      true
    );

  /* ---------- Start ---------- */
  if (location.hash.length > 1) read();
  else if (T.imTraining()) T.ui.view = 'training'; // iOS beendet die App gern im Hintergrund, auch mitten in der Pause
  nav();
  T.chips();
  T.boot();
})();
