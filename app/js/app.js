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
    ['fortschritt', 'prog', 'Fortschritt'],
    ['analyse', 'ana', 'Analyse'],
    ['daten', 'data', 'Daten']
  ];
  T.ui = { view: 'start', mode: 'woche', date: D.today(), sport: 'ride', range: '6m' };
  const main = T.$('#main');

  /* ---------- Adresse und Navigation ---------- */
  const read = () => {
    const h = decodeURIComponent(location.hash.slice(1)),
      m = h.match(/^tag-(\d{4}-\d\d-\d\d)$/);
    if (m) {
      T.ui.view = 'kalender';
      T.ui.mode = 'tag';
      T.ui.date = m[1];
    } else if (NAV.some(n => n[0] === h)) {
      T.ui.view = h;
      if (h === 'kalender' && T.ui.mode === 'tag') T.ui.mode = T.ui.back || 'woche';
    }
  };
  const write = () => {
    const h = '#' + (T.ui.view === 'kalender' && T.ui.mode === 'tag' ? 'tag-' + T.ui.date : T.ui.view);
    if (location.hash !== h) {
      try {
        history.pushState(null, '', h);
      } catch (e) {
        /* Adresse bleibt stehen */
      }
    }
  };
  const nav = () => {
    for (const n of T.$$('.nav,.tabs')) {
      n.hidden = S.state === 'login';
      n.innerHTML = NAV.map(
        ([k, i, t]) =>
          `<button type="button" data-a="go" data-v="${k}"${T.ui.view === k ? ' aria-current="page"' : ''}>${ic(i)}<span>${t}</span></button>`
      ).join('');
    }
  };
  const go = (T.go = (o, keep) => {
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
    kalender: () => T.viewCal(main),
    fortschritt: () => T.viewProg(main),
    analyse: () => T.viewAna(main),
    daten: () => T.viewData(main)
  };
  const busy = () => {
    if (T.hold) return true;
    const a = document.activeElement;
    return a && main.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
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
    nav();
    T.chips();
    if (S.state !== 'ok') {
      main.innerHTML = state();
      sig = '';
      return;
    }
    const open = T.$$('details[open]>summary', main).map(x => x.textContent),
      foc = document.activeElement && main.contains(document.activeElement) ? document.activeElement : null,
      fk =
        foc && foc.dataset && foc.dataset.a
          ? `[data-a="${foc.dataset.a}"]${foc.dataset.id ? `[data-id="${CSS.escape(foc.dataset.id)}"]` : ''}${foc.dataset.d ? `[data-d="${foc.dataset.d}"]` : ''}${foc.dataset.n != null ? `[data-n="${foc.dataset.n}"]` : ''}${foc.dataset.m ? `[data-m="${foc.dataset.m}"]` : ''}`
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
      for (const s of T.$$('details>summary', main)) if (open.includes(s.textContent)) s.parentElement.open = true;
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
  const seite = (t, x) => `<section class="band"><h1>${t}</h1><p class="muted" style="margin-top:10px;max-width:62ch">${x}</p></section>`;
  const state = () =>
    S.state === 'login'
      ? T.host.login()
      : S.state === 'nodb'
        ? seite(
            'Deine Daten sind gerade nicht erreichbar',
            esc(S.sync.msg || S.login || 'Prüfe die Internetverbindung und lade die Seite neu.')
          )
        : S.state === 'empty'
          ? seite(
              'Hier ist noch kein Training',
              'Im Daten-Repository fehlt die Datei config/main.json. Wie du anfängst, steht in der README der App.'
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
        mode: b.dataset.v === 'kalender' ? (T.ui.mode === 'tag' ? T.ui.back || 'woche' : T.ui.mode) : T.ui.mode,
        date: b.dataset.v === 'kalender' && T.ui.view === 'kalender' ? D.today() : T.ui.date
      }),
    day: b => {
      if (T.ui.mode !== 'tag') T.ui.back = T.ui.mode;
      go({ view: 'kalender', mode: 'tag', date: b.dataset.d, focus: b.dataset.id || null });
      if (b.dataset.id) {
        const u = T.$('#u-' + CSS.escape(b.dataset.id));
        if (u && T.$$('.unit').length > 1 && u !== T.$('.unit')) u.scrollIntoView({ block: 'start' });
      }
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
    const b = e.target.closest('[data-a]');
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
    else if (f.id === 'f-cfg') {
      const g = k => parseFloat(T.$('#v-' + k).value.replace(',', '.')),
        o = {};
      if (g('kg') > 30) o.kg = g('kg');
      if (g('hf') > 100) o.hfMax = g('hf');
      if (g('lt') > 90) o.lthr = g('lt');
      T.put('config', 'main', Object.assign({}, S.cfg, o))
        .then(() => T.toast('Gespeichert'))
        .catch(() => {});
      T.refresh();
    }
  });
  document.addEventListener('change', e => {
    const x = e.target,
      f = x.closest('[data-check]');
    if (f) return T.saveCheck(f, x.type === 'radio');
    if (x.id === 'mv-date') return T.moveWarn();
    if (x.dataset.aChange === 'ex') return go({ ex: x.value }, true);
  });
  document.addEventListener('input', e => {
    const x = e.target,
      f = x.closest('[data-check]');
    if (f && x.type !== 'radio') return T.saveCheck(f);
    if (x.id === 't-best' || x.id === 't-cp') T.testOut();
  });
  document.addEventListener('keydown', e => {
    if (
      (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
      T.ui.view === 'kalender' &&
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

  /* ---------- Start ---------- */
  let day = D.today();
  setInterval(() => {
    if (D.today() !== day) {
      if (T.ui.date === day) T.ui.date = D.today();
      day = D.today();
      T.refresh();
    }
  }, 6e4);
  if (location.hash.length > 1) read();
  nav();
  T.chips();
  T.boot();
})();
