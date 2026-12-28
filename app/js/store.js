/* Zustand, Datenbank und abgeleitete Daten. Alles, was nach außen geht, steht in host.js */
(function () {
  'use strict';
  const T = window.T,
    D = T.D;
  const S = (T.S = {
    cfg: null,
    plan: new Map(),
    gym: new Map(),
    act: new Map(),
    day: new Map(),
    block: new Map(),
    event: new Map(),
    test: new Map(),
    insight: new Map(),
    coach: new Map(),
    post: new Map(),
    arch: new Map(),
    meta: new Map(),
    v: 0,
    got: new Set(),
    db: null,
    owner: null,
    state: 'load'
  });
  const COLS = ['config', 'plan', 'gym', 'act', 'day', 'block', 'event', 'test', 'insight', 'coach', 'post', 'arch', 'meta'];

  /* ---------- Laden ---------- */
  // T.host.db() liefert die Datenbank: collection(c).onSnapshot(cb, fehler) und doc(pfad).get() / set() / delete()
  T.boot = async function () {
    const slow = setTimeout(() => {
      if (S.state === 'load') {
        S.state = 'slow';
        T.refresh();
      }
    }, 10000);
    try {
      S.db = await T.host.db();
    } catch (e) {
      S.db = null;
    }
    clearTimeout(slow);
    if (!S.db) {
      if (S.state !== 'login') S.state = 'nodb';
      T.refresh();
      return;
    }
    T.host
      .owner()
      .then(o => {
        S.owner = o;
        T.refresh();
        T.host.auto();
      })
      .catch(() => {
        S.owner = null;
        T.refresh();
      });
    for (const c of COLS)
      S.db.collection(c).onSnapshot(
        q => {
          if (c === 'config') {
            const d = q.docs.find(x => x.id === 'main');
            if (d) S.cfg = d.data();
          } else {
            const m = new Map();
            q.docs.forEach(d => m.set(d.id, Object.assign({ id: d.id }, d.data())));
            S[c] = m;
          }
          if (!q.metadata || !q.metadata.fromCache || q.docs.length) S.got.add(c);
          if (!q.metadata || !q.metadata.fromCache) S.fresh = (S.fresh || new Set()).add(c);
          S.v++;
          if (S.state !== 'login' && (S.got.size >= COLS.length - 1 || S.cfg))
            S.state = S.cfg ? 'ok' : S.fresh && S.fresh.has('config') ? 'empty' : S.state;
          T.refresh();
          T.host.auto();
        },
        e => {
          S.err = e;
          if (S.state !== 'ok') S.state = 'nodb';
          T.refresh();
        }
      );
  };

  /* ---------- Schreiben: sofort weitergeben, gh.js hält die Reihenfolge ein ---------- */
  const melde = p =>
    p.catch(e => {
      T.toast(T.host.err(e) || 'Speichern hat nicht geklappt. Bitte noch einmal versuchen.');
      throw e;
    });
  T.put = (c, id, data) => {
    const o = Object.assign({}, data);
    delete o._;
    S[c] instanceof Map ? S[c].set(id, Object.assign({ id }, o)) : (S.cfg = o);
    S.v++;
    return melde(S.db.doc(c + '/' + id).set(o));
  };
  // Neues Gewicht: Es gilt ab sofort und kommt in den Verlauf, je Tag einmal. Ohne Eintrag verschwindet dieser Tag daraus
  T.mitKg = (kg, tag, eintrag) => ({
    kg,
    kgHist: (S.cfg.kgHist || [])
      .filter(x => x.from !== tag)
      .concat(eintrag || [])
      .sort((a, b) => (a.from < b.from ? -1 : 1))
  });
  // Gelöschte Einheiten und „Rückgängig“: host.js kann beides ergänzen, zum Beispiel um den Kalendereintrag
  T.delPlan = id => T.del('plan', id);
  T.restore = (id, old) => (old ? T.put('plan', id, old).catch(() => {}) : T.delPlan(id));
  T.del = (c, id) => {
    S[c].delete(id);
    S.v++;
    return melde(S.db.doc(c + '/' + id).delete());
  };

  /* ---------- Abgeleitete Daten (je Datenstand einmal) ---------- */
  // Einträge ohne echten Tag fallen weg, sonst hielte eine einzige fehlerhafte Datei die ganze Ansicht auf. Tag und Sportart sind
  // danach immer gültig: Beide stehen überall in der Oberfläche, auch in Klassen und Farben.
  const mitTag = (l, k = 'date') => l.filter(x => D.ok(x[k])),
    mitSport = x => (Object.hasOwn(T.SP, x.sport) ? x : Object.assign({}, x, { sport: 'other' }));
  const memo = {};
  const der = (k, f) => {
    const m = memo[k];
    if (m && m.v === S.v && m.t === D.today()) return m.r;
    const r = f();
    memo[k] = { v: S.v, t: D.today(), r };
    return r;
  };
  // Ausgeblendete Sportarten fehlen in T.acts und T.plans, also überall. Nur Fitness, Form und Ampel rechnen mit allen (T.loadAll)
  T.an = s => !T.aus(S.cfg).includes(s);
  T.acts = () => der('acts', () => T.alleActs().filter(a => T.an(a.sport)));
  T.plans = () => der('plans', () => T.allePlans().filter(p => T.an(p.sport)));
  T.alleActs = () =>
    der('alleActs', () => {
      const m = new Map();
      for (const a of S.arch.values()) if (/^acts/.test(a.id)) for (const x of a.items || []) m.set(x.id, x);
      for (const [k, x] of S.act) m.set(k, x);
      return mitTag([...m.values()])
        .map(mitSport)
        .sort((a, b) => (a.date + a.start < b.date + b.start ? -1 : 1));
    });
  // Dauer und Belastung kommen immer aus dem Workout-Text, wenn es einen gibt; so genügt beim Planen der Text
  const full = p => {
    const o = mitSport(Object.assign({ sport: 'ride', type: 'ga', title: p.type === 'ruhe' ? T.TY.ruhe : 'Einheit' }, p)),
      q = p.code && S.cfg ? T.planOf(p) : null;
    if (q) {
      o.dur = q.sec;
      o.tss = q.tss;
    }
    return o;
  };
  T.allePlans = () =>
    der('allePlans', () =>
      mitTag([...S.plan.values()])
        .map(full)
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.sport === 'gym' ? 0 : 1) - (b.sport === 'gym' ? 0 : 1)))
    );
  T.days = () =>
    der('days', () => {
      const m = new Map();
      for (const a of S.arch.values()) if (/^days/.test(a.id)) for (const x of a.items || []) m.set(x.date, x);
      for (const x of S.day.values()) m.set(x.date || x.id, x);
      return m;
    });
  T.blocks = () => der('blocks', () => mitTag(mitTag([...S.block.values()], 'from'), 'to').sort((a, b) => a.n - b.n));
  T.events = () => der('events', () => mitTag([...S.event.values()]).sort((a, b) => (a.date < b.date ? -1 : 1)));
  T.tests = () => der('tests', () => mitTag([...S.test.values()]).sort((a, b) => (a.date < b.date ? -1 : 1)));
  const byDate = (k, f) => () =>
    der(k, () => {
      const m = new Map();
      for (const x of f()) {
        if (!m.has(x.date)) m.set(x.date, []);
        m.get(x.date).push(x);
      }
      return m;
    });
  T.actsBy = byDate('actsBy', () => T.acts());
  T.plansBy = byDate('plansBy', () => T.plans());
  T.matches = () => der('match', () => new Map());
  T.dayOf = d => {
    const c = T.matches();
    if (!c.has(d)) c.set(d, T.matchDay(T.plansBy().get(d) || [], T.actsBy().get(d) || []));
    return c.get(d);
  };
  // So weit reichen die Prognosen: bis zum letzten Termin, mindestens 60 Tage
  const bisWann = () =>
    T.events()
      .filter(e => !e.done)
      .reduce((m, e) => (e.date > m ? e.date : m), D.add(D.today(), 60));
  // nur: allein diese Sportart, zum Beispiel 'ride'
  T.loadAll = (nur = '') => der('load' + nur, () => T.load(T.alleActs(), T.allePlans(), T.blocks(), D.today(), bisWann(), nur));
  // FTP zwischen den Tests und Prognose, null ohne Test (siehe ftp.js)
  T.ftpModell = () =>
    der('ftpModell', () =>
      T.F.modell({
        ...{ acts: T.alleActs(), plans: T.allePlans(), blocks: T.blocks(), tests: T.tests() },
        ...{ cfg: S.cfg, today: D.today(), end: bisWann() }
      })
    );
  // Zeiten auf Strecken: Modell aus eigenen Fahrten draußen, und was es für ein Rennen erwartet (siehe leistung.js)
  T.strecke = () => ({
    ...{ modell: der('strecke', () => T.L.strecke(T.acts(), S.cfg, D.today())), ftp: T.ftpModell() },
    ...{ cfg: S.cfg, heute: D.today(), plans: T.plans() }
  });
  T.rennzeit = e => (T.an('ride') ? T.L.rennen(e, T.strecke()) : null);
  T.loadAt = (d, nur) => {
    const L = T.loadAll(nur);
    if (!L.length) return null;
    const i = D.diff(L[0].d, d);
    return L[Math.max(0, Math.min(L.length - 1, i))];
  };
  // Eine Woche ab Montag m: Sekunden je Sportart (soll, ist), Belastung geplant, gemacht und davon Rad (tS, tI, tR), Einheiten (ses, d erledigt)
  T.weekStat = m => {
    const r = { soll: {}, ist: {}, tS: 0, tI: 0, tR: 0, d: 0, ses: 0 };
    for (let i = 0; i < 7; i++) {
      const d = D.add(m, i),
        x = T.dayOf(d);
      for (const { p, acts } of x.rows) {
        if (p.type === 'ruhe') continue;
        if (p.status !== 'skipped' || acts.length) {
          r.ses++;
          if (acts.length || p.status === 'done') r.d++;
        }
        r.soll[p.sport] = (r.soll[p.sport] || 0) + (p.dur || 0);
        r.tS += T.tssVon(p);
      }
      for (const a of T.actsBy().get(d) || []) {
        r.tI += T.tssVon(a);
        if (a.sport === 'ride') r.tR += a.tss || 0;
        if (a.cm) continue;
        r.ist[a.sport] = (r.ist[a.sport] || 0) + a.sec;
      }
    }
    return r;
  };

  /* ---------- Kraft: Trainingspläne und Verlauf je Übung (siehe kraft.js) ---------- */
  T.gymPlans = () => der('gym', () => [...S.gym.values()].map(T.K.plan).sort((a, b) => (a.name < b.name ? -1 : 1)));
  T.gymAktiv = () => T.K.aktiv(T.gymPlans(), D.now());
  T.gymVerlauf = () => der('gymVerlauf', () => T.K.verlauf(T.acts(), T.K.namen(T.gymPlans())));
  T.gymActs = () => T.acts().filter(a => a.sport === 'gym');
  // Krafttrainings im Kalender, die noch keine Aufzeichnung haben: Erledigt trägt sie die Automatik erst später als solche ein
  T.gymKal = () =>
    der('gymKal', () => T.plans().filter(p => p.sport === 'gym' && !T.dayOf(p.date).rows.some(r => r.p.id === p.id && r.acts.length)));

  /* ---------- Verlauf einer Einheit ---------- */
  S.trace = new Map();
  T.trace = async id => {
    if (S.trace.has(id)) return S.trace.get(id);
    try {
      const s = await S.db.doc('trace/' + id).get(),
        d = s.exists ? s.data() : null;
      if (!d) return null;
      if (!d.h && d.hr) {
        d.h = [];
        for (let i = 0; i < (d.hr.length * d.dt) / 5; i++) d.h.push(d.hr[Math.floor((i * 5) / d.dt)]);
      } // älteres Format
      S.trace.set(id, d);
      return d;
    } catch (e) {
      return null;
    }
  };

  /* ---------- Umgebung für die Auswertungen in befunde.js ---------- */
  T.env = () =>
    der('env' + (T.ui.nurGeprueft ? 1 : 0), () => {
      const only = T.ui.nurGeprueft,
        strip = a => {
          const o = Object.assign({}, a);
          for (const k of T.HRK) delete o[k];
          if (o.iv) o.iv = o.iv.map(i => i.slice(0, 3).concat(null, i.slice(4)));
          return o;
        };
      const acts = T.acts().map(a => (only && a.hrq != null && !a.hrBy ? strip(a) : a)),
        t = D.today(),
        actsBy = new Map();
      for (const a of acts) {
        if (!actsBy.has(a.date)) actsBy.set(a.date, []);
        actsBy.get(a.date).push(a);
      }
      const c = new Map(),
        dayOf = d => {
          if (!c.has(d)) c.set(d, T.matchDay(T.plansBy().get(d) || [], actsBy.get(d) || []));
          return c.get(d);
        };
      const E = {
        acts,
        actsBy,
        days: T.days(),
        plans: T.plans(),
        dayOf,
        loadAt: d => T.loadAt(d),
        planOf: T.planOf,
        stepAt: T.stepAt,
        cfg: S.cfg,
        today: t
      };
      E.rows = E.plans
        .filter(p => p.date <= t && p.type !== 'ruhe')
        .map(p => {
          const r = dayOf(p.date).rows.find(x => x.p.id === p.id),
            l = r ? r.acts : [];
          return { p, acts: l, st: T.stateOf(p, l, t) };
        });
      E.rides = T.B.rides(E);
      return E;
    });
})();
