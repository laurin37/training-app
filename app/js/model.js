/* Datenmodell: Datum, Sportarten, Belastung, Soll/Ist-Zuordnung. Läuft in der Seite und in Node. */
(function (g) {
  'use strict';
  const T = g.T || (g.T = {});
  const pad = n => String(n).padStart(2, '0');

  /* ---------- Datum (YYYY-MM-DD, lokal) ---------- */
  const D = (T.D = {
    WD: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
    WL: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'],
    MO: ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'],
    ML: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
    iso: d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    today: () => T.fakeToday || D.iso(new Date()),
    now: () => `${D.today()}T${new Date().toTimeString().slice(0, 8)}`, // 2027-01-31T18:30:05
    clock: d => `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    utc: s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)),
    add: (s, n) => new Date(D.utc(s) + n * 864e5).toISOString().slice(0, 10),
    diff: (a, b) => Math.round((D.utc(b) - D.utc(a)) / 864e5),
    dow: s => (new Date(D.utc(s)).getUTCDay() + 6) % 7,
    mon: s => D.add(s, -D.dow(s)),
    first: s => s.slice(0, 8) + '01',
    addM: (s, n) => {
      const y = +s.slice(0, 4),
        m = +s.slice(5, 7) - 1 + n,
        d = new Date(Date.UTC(y, m, 1));
      return d.toISOString().slice(0, 10);
    },
    short: s => `${+s.slice(8, 10)}.${+s.slice(5, 7)}.`,
    day: s => `${D.WD[D.dow(s)]} ${D.short(s)}`,
    long: s => `${D.WL[D.dow(s)]}, ${+s.slice(8, 10)}. ${D.ML[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`,
    mid: s => `${+s.slice(8, 10)}.\u00a0${D.MO[+s.slice(5, 7) - 1]}\u00a0${s.slice(0, 4)}`,
    ok: s => /^\d{4}-\d\d-\d\d$/.test(s || '') && (new Date(s + 'T12:00:00Z').toJSON() || '').slice(0, 10) === s
  });

  /* ---------- Zahlen ---------- */
  T.nf = (x, d = 0) => {
    if (x == null || !isFinite(x)) return '–';
    const s = Number(x).toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
    return /[1-9]/.test(s) ? s.replace('-', '−') : s.replace('-', '');
  };
  // Zahl aus einer Eingabe, mit Komma oder Punkt. Leer: null, keine Zahl zwischen von und bis: NaN
  T.zahl = (s, von = -Infinity, bis = Infinity) => {
    s = String(s).trim();
    if (!s) return null;
    const x = /^\d*[.,]?\d*$/.test(s) ? parseFloat(s.replace(',', '.')) : NaN;
    return x >= von && x <= bis ? x : NaN;
  };
  T.hm = sec => {
    if (sec == null) return '–';
    const m = Math.round(sec / 60);
    return m < 60 ? m + ' min' : Math.floor(m / 60) + ':' + pad(m % 60) + ' h';
  };
  T.hh = sec => {
    const m = Math.round((sec || 0) / 60);
    return Math.floor(m / 60) + ':' + pad(m % 60) + ' h';
  };
  T.ms = sec => {
    sec = Math.round(sec);
    const h = Math.floor(sec / 3600),
      m = Math.floor(sec / 60) % 60,
      s = sec % 60;
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  };

  /* ---------- Sportarten & Einheitstypen ---------- */
  T.SP = { ride: 'Rad', gym: 'Kraft', run: 'Laufen', swim: 'Schwimmen', other: 'Sonstiges' };
  T.SPORT = ['ride', 'gym', 'run', 'swim'];
  // Sportarten, die in den Einstellungen ausgeblendet sind. Eine bleibt immer übrig
  T.aus = cfg => {
    const l = T.SPORT.filter(s => cfg && Array.isArray(cfg.aus) && cfg.aus.includes(s));
    return l.length < T.SPORT.length ? l : [];
  };
  T.TY = {
    ga: 'Grundlage',
    lang: 'Lange Fahrt',
    sst: 'Sweet Spot',
    dur: 'Durability',
    vo2: 'VO2max',
    test: 'Test',
    rekom: 'Locker',
    race: 'Rennen',
    frei: 'Frei',
    ok: 'Oberkörper',
    uk: 'Unterkörper',
    kraft: 'Kraft',
    lauf: 'Lauf',
    schwimm: 'Schwimmen',
    ruhe: 'Ruhetag'
  };
  T.sportOf = function (a) {
    const s = a.sport_type || '',
      n = (a.name || '') + ' ' + (a.description || '');
    if (/Ride$/.test(s) || s === 'Velomobile') return 'ride';
    if (/Run$/.test(s)) return 'run';
    if (/Swim/.test(s)) return 'swim';
    if (/Weight|Crossfit|HighIntensity/.test(s)) return 'gym';
    if (s === 'Workout') return /\d+\s?W\b/.test(n) ? 'ride' : /kraft|gym|körper|core/i.test(n) ? 'gym' : 'other';
    return 'other';
  };
  T.isIndoor = a =>
    a.sport_type === 'VirtualRide' || a.is_trainer === true || (T.sportOf(a) === 'ride' && !(a.summary && a.summary.distance > 0));

  T.ftpAt = function (cfg, date, indoor) {
    let r = null;
    for (const f of (cfg && cfg.ftpHist) || []) if (f.from <= date) r = f;
    r = r || { in: 220, out: 220 };
    return indoor ? r.in : r.out || r.in;
  };
  // Was das Powermeter draußen mehr anzeigt als der Trainer. Teilen macht Outdoor-Watt mit denen vom Trainer vergleichbar
  T.outF = cfg => (cfg && cfg.outFactor) || 1;
  // Wo eine Radeinheit war oder geplant ist: 1 indoor, 0 outdoor. Bei Plänen ohne Angabe gilt indoor, bei anderen Sportarten null
  T.drin = x => (!x || x.sport !== 'ride' ? null : x.sec != null ? +!!x.in : +(x.in !== 0));
  T.ORT = ['Outdoor', 'Indoor'];
  T.ort = x => T.ORT[T.drin(x)] || '';
  // Gefahren zählt mehr als geplant, bei mehreren Aufzeichnungen die längste
  T.haupt = acts => acts.reduce((m, a) => (!m || a.sec > m.sec ? a : m), null);
  // Der Plan mit dem Ort, an dem wirklich gefahren wurde: Prozente vom Plan heißen dort andere Watt
  T.mitOrt = (p, a) => (p && a && T.drin(a) != null && T.drin(p) != null && T.drin(a) !== T.drin(p) ? { ...p, in: T.drin(a) } : p);
  T.ref = cfg => ({ w: 150, hr: 125, k: 0.42, max: (cfg && cfg.hfMax) || 193 });

  /* ---------- Belastung schätzen, wenn keine Leistung vorliegt ---------- */
  T.estTss = function (a, sport, cfg) {
    const s = a.summary,
      h = s.moving_time / 3600,
      n = (a.name || '') + ' ' + (a.description || ''),
      date = a.start_local.slice(0, 10);
    if (sport === 'ride') {
      const f = T.ftpAt(cfg, date, true),
        np = n.match(/NP:\s*(\d+)/);
      if (np) return h * (np[1] / T.ftpAt(cfg, date, T.isIndoor(a))) ** 2 * 100;
      const w = (n.match(/\d{2,3}(?=\s?W\b)/g) || []).map(Number).filter(x => x > 80 && x < 420),
        hard = /interval|sweet|\dx\d|test/i.test(n);
      if (hard) return h * 68;
      if (w.length && !(s.distance > 0)) return h * (w.reduce((x, y) => x + y, 0) / w.length / f) ** 2 * 100;
      if (T.commute(a)) return h * 28;
      const re = s.relative_effort;
      if (re) {
        const x = re / h;
        return h * (x > 90 ? 78 : x > 60 ? 64 : x > 30 ? 55 : 45);
      }
      return h * 52;
    }
    if (sport === 'run') return h * 70;
    if (sport === 'swim') return h * 55;
    if (sport === 'other') return h * 25;
    return 0;
  };
  // Belastung einer Einheit oder eines Plans in TSS, für alle Sportarten vergleichbar. Kraft hat keine Leistung und keinen Schwellenwert:
  // Dort zählt Dauer mal Anstrengung (rpe, 1 bis 10) zum Quadrat, eine Stunde am Anschlag wären 100. Ohne Angabe gilt 6, leicht 4
  T.rpeTss = (sec, rpe) => ((sec || 0) / 3600) * rpe * rpe;
  T.tssVon = a =>
    a.sport !== 'gym'
      ? a.tss || 0
      : a.type === 'ruhe'
        ? 0
        : Math.round(T.rpeTss(a.sec == null ? a.dur : a.sec, a.rpe || (a.leicht || /\bleicht\b/i.test(a.title || '') ? 4 : 6)));
  T.commute = a =>
    a.sport_type === 'Ride' &&
    a.summary.distance > 0 &&
    a.summary.distance < 8000 &&
    a.summary.moving_time < 1800 &&
    a.summary.elevation_gain < 60;

  // Grunddokument aus einem Eintrag der Aktivitätenliste
  T.actBase = function (a, cfg) {
    const s = a.summary || {},
      sport = T.sportOf(a),
      o = {
        id: String(a.id),
        date: a.start_local.slice(0, 10),
        start: a.start_local.slice(11, 16),
        sport,
        type: a.sport_type,
        name: a.name || '',
        sec: s.moving_time || 0
      };
    if (s.elapsed_time && s.elapsed_time !== s.moving_time) o.el = s.elapsed_time;
    if (s.distance > 0) o.km = +(s.distance / 1000).toFixed(2);
    if (s.elevation_gain > 0 && !/Virtual/.test(a.sport_type)) o.hm = Math.round(s.elevation_gain);
    if (s.total_calories) o.kcal = Math.round(s.total_calories);
    if (s.avg_cadence) o.cad = Math.round(s.avg_cadence);
    if (sport === 'ride') {
      if (T.isIndoor(a)) o.in = 1;
      if (T.commute(a)) o.cm = 1;
    }
    const d = String(a.description || '')
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean)
      .join(' ');
    if (d) o.txt = d.slice(0, 240);
    if (a.weather && a.weather.temperature != null && !o.in) o.temp = Math.round(a.weather.temperature);
    const t = T.estTss(a, sport, cfg);
    if (t > 0) {
      o.tss = Math.round(t);
      o.est = 1;
    }
    return o;
  };
  // Messwerte aus Streams ergänzen. alt: bisheriges Dokument, damit eine Prüfung der Pulsdaten von Hand erhalten bleibt
  const HRK = (T.HRK = ['hr', 'hrMax', 'hrq', 'hr150', 'dec', 'decMin', 'st', 'h90', 'ivq']);
  T.actFull = function (o, stream, cfg, alt) {
    const M = g.TM,
      keep = alt && alt.hrBy && alt.hrOk,
      r = M.analyse(stream, { ftp: T.ftpAt(cfg, o.date, !!o.in), indoor: !!o.in, ref: T.ref(cfg), hrOk: keep || null }),
      tr = r.trace;
    for (const k of ['w', 'np', 'if', 'tss', 'kj', 'ftp', 'z', 'lmh', 'best', 'iv', 'hrOk', ...HRK]) if (r[k] != null) o[k] = r[k];
    if (keep) {
      o.hrBy = 1;
      if (alt.hrAuto) o.hrAuto = alt.hrAuto;
    }
    if (r.cad) o.cad = r.cad;
    if (r.tss != null) delete o.est;
    return { act: o, trace: Object.assign({ id: o.id }, tr) };
  };
  // Schritte pro Minute: Beim Laufen zählen viele Geräte nur ein Bein
  T.kadenzMal = a => (a.sport === 'run' && a.cad > 0 && a.cad < 120 ? 2 : 1);
  // Pulswerte nach einer neuen Markierung neu rechnen
  T.actPuls = function (a, tr, ranges, cfg, by) {
    const o = Object.assign({}, a),
      r = g.TM.hrStats(tr, ranges, { ftp: a.ftp, iv: a.iv, ref: T.ref(cfg) });
    if (!r) return o;
    for (const k of HRK) delete o[k];
    Object.assign(o, r, { hrOk: ranges });
    if (by) {
      if (!a.hrBy && a.hrOk) o.hrAuto = a.hrOk;
      o.hrBy = 1;
    } else delete o.hrBy;
    return o;
  };
  T.actGym = function (o, sets) {
    const G = g.TM.gym(sets);
    if (!G.sets) return o;
    o.sets = G.sets;
    o.vol = G.vol;
    o.ex = G.ex.map(e => [e.n, e.sets, e.kg, e.reps, e.rm]);
    o.mus = G.mus;
    o.k = G.ex.map(e => e.k.map(x => x.join('×')).join(' '));
    return o;
  };

  // „60×8 60×8 55×10“ oder „3×60×8“ (drei Sätze) in [[kg, Wdh.], …]
  T.leseSaetze = text =>
    String(text)
      .trim()
      .split(/[\s;]+/)
      .flatMap(x => {
        const n = x
          .replace(/kg/gi, '')
          .split(/[x×*]/i)
          .map(v => parseFloat(v.replace(',', '.')));
        if (n.some(v => !isFinite(v) || v < 0)) return [];
        if (n.length === 2) return [[n[0], n[1]]];
        return n.length === 3 && n[0] <= 20 ? Array.from({ length: n[0] }, () => [n[1], n[2]]) : [];
      });

  /* ---------- Soll/Ist-Zuordnung ---------- */
  T.matchDay = function (plans, acts) {
    const res = plans.map(p => ({ p, acts: [] })),
      used = new Set();
    for (const r of res)
      for (const id of r.p.pin || []) {
        const a = acts.find(x => x.id === id);
        if (a) {
          r.acts.push(a);
          used.add(id);
        }
      }
    const cand = acts.filter(a => !used.has(a.id) && !a.cm).sort((a, b) => b.sec - a.sec);
    for (const a of cand) {
      let best = null,
        bs = 1e9;
      for (const r of res) {
        if (r.p.sport !== a.sport || r.p.type === 'ruhe' || r.p.status === 'skipped') continue;
        if (r.acts.length && !(r.acts.reduce((s, x) => s + x.sec, 0) < 0.75 * r.p.dur && a.sec < 1.3 * r.p.dur)) continue;
        let sc = Math.abs((r.p.dur || a.sec) - a.sec) / 60 + (r.acts.length ? 40 : 0);
        const ort = T.drin(r.p) === T.drin(a) ? 0 : 30; // entscheidet nur zwischen zwei Radeinheiten am selben Tag
        if (a.sport === 'gym') {
          const k = x => (/unter|uk\d/i.test(x) ? 'u' : /ober|ok\d/i.test(x) ? 'o' : '');
          const x = k(r.p.title),
            y = k(a.name);
          if (x && y && x !== y) sc += 200;
        }
        if (sc < 200 && sc + ort < bs) {
          bs = sc + ort;
          best = r;
        }
      }
      if (best) {
        best.acts.push(a);
        used.add(a.id);
      }
    }
    for (const r of res) r.acts.sort((a, b) => (a.start < b.start ? -1 : 1));
    return { rows: res, extra: acts.filter(a => !used.has(a.id)).sort((a, b) => (a.start < b.start ? -1 : 1)) };
  };
  T.stateOf = function (p, acts, today) {
    if (acts && acts.length) return 'done';
    if (p.status === 'skipped') return 'skipped';
    if (p.status === 'done') return 'done';
    return p.date < today ? 'missed' : 'planned';
  };
  T.sum = (a, f) => a.reduce((s, x) => s + (f(x) || 0), 0);
  // Soll/Ist-Urteil in Worten
  T.verdict = function (p, acts) {
    if (!acts.length) return null;
    const sec = T.sum(acts, a => a.sec),
      r = p.dur ? sec / p.dur : 1,
      ts = T.sum(acts, a => a.tss),
      tr = p.tss && ts ? ts / p.tss : null;
    if (p.sport === 'gym') return { k: 'ok', t: 'erledigt' };
    if (tr && tr > 1.35 && ts - p.tss > 25) return { k: 'hard', t: `deutlich härter (${T.nf(ts)} statt ${T.nf(p.tss)} TSS)` };
    if (r < 0.75) return { k: 'short', t: `kürzer (${T.nf(r * 100)} % der Dauer)` };
    if (r > 1.25) return { k: 'long', t: `länger (${T.nf(r * 100)} % der Dauer)` };
    return { k: 'ok', t: 'wie geplant' };
  };

  /* ---------- Fitness / Ermüdung / Form ---------- */
  // Geplante Wochen einer Phase. Eine ohne lesbares Datum hält nichts auf
  T.wochen = b => (Array.isArray(b.weeks) ? b.weeks : []).filter(w => w && D.ok(w.from));
  // Istwerte bis heute, danach Plan; ohne Tagesplan das Wochenziel des Blocks (52 TSS je Stunde Rad), dazu die anderen Sportarten
  // wie im Schnitt der letzten 6 Wochen. nur: allein diese Sportart zählt
  T.load = function (acts, plans, blocks, today, end, nur) {
    if (nur) [acts, plans] = [acts, plans].map(l => l.filter(x => x.sport === nur));
    if (!acts.length) return [];
    const day = {},
      start = acts.reduce((m, a) => (a.date < m ? a.date : m), acts[0].date),
      out = [];
    for (const a of acts) day[a.date] = (day[a.date] || 0) + T.tssVon(a);
    const pl = {},
      has = {};
    for (const p of plans) {
      has[D.mon(p.date)] = 1;
      if (p.status !== 'skipped') pl[p.date] = (pl[p.date] || 0) + T.tssVon(p);
    }
    // Was heute noch ansteht, zählt zu dem dazu, was schon gemacht ist
    const am = l => l.filter(x => x.date === today),
      heute =
        (day[today] || 0) +
        T.sum(
          T.matchDay(am(plans), am(acts)).rows.filter(r => T.stateOf(r.p, r.acts, today) === 'planned'),
          r => T.tssVon(r.p)
        ),
      sonst =
        T.sum(
          acts.filter(a => a.sport !== 'ride' && a.date < today && a.date >= D.add(today, -42)),
          T.tssVon
        ) / 42;
    const wk = {};
    for (const w of blocks.flatMap(T.wochen)) wk[w.from] = w;
    const SH = [0, 0.15, 0.16, 0.13, 0, 0.32, 0.24];
    let c = 0,
      f = 0;
    for (let d = start; d <= end; d = D.add(d, 1)) {
      let l;
      if (d < today) l = day[d] || 0;
      else if (d === today && has[D.mon(d)]) l = heute;
      else if (d === today && day[d]) l = day[d];
      else {
        const m = D.mon(d);
        l = has[m] ? pl[d] || 0 : wk[m] ? wk[m].h * 52 * SH[D.dow(d)] + sonst : 0;
      }
      c += (l - c) * (1 - Math.exp(-1 / 42));
      f += (l - f) * (1 - Math.exp(-1 / 7));
      out.push({ d, l, c, f, fut: d > today, neu: out.length < 42 });
    }
    return out;
  };
  // Form in Prozent der Fitness. In den ersten 6 Wochen mit Daten baut sich die Fitness erst auf, so lange sagt die Form nichts: null
  T.formPct = x => (!x || x.neu ? null : x.c > 5 ? ((x.c - x.f) / x.c) * 100 : 0);
  T.formZahl = x => {
    const p = T.formPct(x),
      s = T.nf(p);
    return p == null ? s : `${p > 0 && s !== '0' ? '+' : ''}${s}\u00a0%`;
  };
  T.formText = p =>
    p == null ? 'noch zu früh' : p > 20 ? 'sehr frisch' : p > 5 ? 'frisch' : p > -10 ? 'neutral' : p > -30 ? 'im Aufbau' : 'hohe Ermüdung';

  T.weekOf = function (blocks, date) {
    for (const b of blocks)
      if (b.from <= date && date <= b.to) {
        const m = D.mon(date),
          W = T.wochen(b),
          i = W.findIndex(w => w.from === m);
        return { b, w: W[i], i, n: W.length };
      }
    return null;
  };

  /* ---------- Trainingsregeln: Was spricht gegen Einheit p am Tag d? ---------- */
  const HART = ['vo2', 'sst', 'test', 'dur', 'race'];
  T.konflikte = function (p, d, by) {
    const am = x => (by.get(x) || []).filter(q => q.id !== p.id && q.status !== 'skipped' && q.type !== 'ruhe'),
      hart = q => q.sport === 'ride' && HART.includes(q.type),
      vor = am(D.add(d, -1)),
      nach = am(D.add(d, 1)),
      o = [];
    if (am(d).some(q => q.sport === p.sport)) o.push(`Am ${D.day(d)} steht schon eine Einheit ${T.SP[p.sport]}.`);
    if (hart(p) && am(d).some(q => q.sport === 'gym' && q.type === 'uk')) o.push('Am selben Tag ist Beintraining.');
    if (p.type === 'uk' && am(d).some(hart)) o.push('Am selben Tag steht eine harte Radeinheit.');
    if (hart(p)) {
      if (vor.some(hart)) o.push('Am Vortag liegt schon eine harte Einheit.');
      if (nach.some(hart)) o.push('Am Tag danach folgt eine harte Einheit.');
      if (['vo2', 'test'].includes(p.type) && vor.some(q => q.sport === 'gym' && q.type === 'uk')) o.push('Am Vortag ist Beintraining.');
    }
    if (p.type === 'uk' && nach.some(q => hart(q) && ['vo2', 'test'].includes(q.type)))
      o.push('Am Tag danach steht VO2max oder ein Test an.');
    return o;
  };

  /* ---------- Ampel: Wie hart darf es heute sein? ---------- */
  // Stellen für Schmerzen. Die ersten sechs zählen beim Laufen
  T.STELLEN = ['Knöchel', 'Fuß', 'Wade', 'Knie', 'Oberschenkel', 'Hüfte', 'Rücken', 'Schulter', 'Arm', 'Brust', 'Andere'];
  T.WEH = ['keine', 'leicht', 'mittel', 'stark'];
  // l: was heute noch ansteht, c: Tages-Check, form: Form in % vom Vortag. Ergebnis { k: gruen | gelb | rot | offen, t } oder null,
  // wenn nichts ansteht, wofür es darauf ankommt
  T.ampel = function (l, c, form) {
    c = c || {};
    if (c.weh > 0 && c.wo === 'Brust')
      return { k: 'rot', t: 'Heute kein hartes Training. Lass Beschwerden in der Brust ärztlich abklären.' };
    const p = l.find(x => x.key) || l.find(x => x.type === 'uk') || (c.krank ? l[0] : null);
    if (!p) return null;
    const gym = p.sport === 'gym',
      auf = [
        c.legs > 3 ? 'schwere Beine' : '',
        c.sleep != null && c.sleep < 7 ? 'wenig Schlaf' : '',
        form < -30 ? 'hohe Ermüdung' : ''
      ].filter(Boolean),
      grund = auf.length ? auf.slice(0, -1).join(', ') + (auf.length > 1 ? ' und ' : '') + auf[auf.length - 1] : '';
    if (c.krank)
      return {
        k: 'rot',
        t: gym ? 'Du bist krank. Lass das Krafttraining heute aus.' : 'Du bist krank. Höchstens 60 min locker oder Pause.'
      };
    if (auf.length > 1) return { k: 'rot', t: `${T.gross(grund)}. ${gym ? 'Verschieb das Beintraining.' : 'Heute nur 60 min locker.'}` };
    if (auf.length) return { k: 'gelb', t: `${T.gross(grund)}. ${gym ? 'Starte das Training leicht.' : 'Heute ein Satz weniger.'}` };
    if (c.legs == null || c.sleep == null)
      return { k: 'offen', t: 'Trag Beine und Schlaf ein, dann siehst du, wie hart es heute sein darf.' };
    return { k: 'gruen', t: gym ? 'Trainier wie geplant.' : 'Wie geplant, wenn sich auch das Aufwärmen normal anfühlt.' };
  };
  T.gross = s => s.charAt(0).toUpperCase() + s.slice(1);

  /* ---------- Laufen ohne Schmerzen ---------- */
  // Aus einem Tages-Check: 1 schmerzfrei, 0 Schmerzen, die das Laufen betreffen, null ohne Angabe
  T.wehBein = c => (!c || c.weh == null ? null : c.weh > 0 && (!c.wo || T.STELLEN.indexOf(c.wo) < 6) ? 0 : 1);
  // Der Tages-Check vom selben und vom nächsten Tag geht vor, sonst zählt die Notiz: 1 ohne Schmerzen, 0 mit, null ohne Angabe
  T.laufWeh = function (a, days) {
    const h = T.wehBein(days.get(a.date)),
      x = (a.name || '') + ' ' + (a.txt || '');
    if (h === 0 || T.wehBein(days.get(D.add(a.date, 1))) === 0) return 0;
    return h === 1 || /ohne schmerz|schmerzfrei|👍/i.test(x) ? 1 : /weh|schmerz|👎|☠|leider nein/i.test(x) ? 0 : null;
  };
  // Wie viele Wochen in Folge das Ziel [Wochen, Läufe pro Woche, Minuten] geschafft ist. Ein Lauf zählt erst, wenn auch der Tag
  // danach schmerzfrei war. Eine Woche mit Schmerzen beim Laufen zählt nicht. Die laufende Woche zählt mit, sobald sie voll ist
  T.laufZiel = function (acts, days, [wochen, n, min], today) {
    const L = acts.filter(a => a.sport === 'run' && a.date <= today),
      woche = m => {
        const l = L.filter(a => D.mon(a.date) === m),
          lang = l.filter(a => a.sec >= min * 60 && T.laufWeh(a, days) === 1),
          gut = lang.filter(a => T.wehBein(days.get(D.add(a.date, 1))) === 1);
        return { gut: gut.length, warten: lang.length - gut.length, weh: l.some(a => T.laufWeh(a, days) === 0) };
      },
      m = D.mon(today),
      jetzt = woche(m);
    let da = !jetzt.weh && jetzt.gut >= n ? 1 : 0;
    if (!jetzt.weh)
      for (let i = 1; i <= wochen; i++) {
        const w = woche(D.add(m, -7 * i));
        if (w.weh || w.gut < n) break;
        da++;
      }
    return { da: Math.min(da, wochen), wochen, n, min, jetzt };
  };

  /* ---------- Übergabe an Intervals.icu ---------- */
  T.hash = s => {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  };
  T.icuText = p => (p.sport === 'gym' ? [p.struct, p.goal].filter(Boolean).join('\n') : p.code || p.struct || '');
  // Was übertragen wird. Die Prüfsumme zeigt App und Automatik, ob der Stand in Intervals.icu noch passt.
  T.row = p =>
    [
      p.id,
      p.date,
      p.sport,
      p.sport !== 'ride' ? '' : p.in === 0 ? 'draußen' : 'indoor',
      p.title,
      p.dur ? String(Math.round(p.dur / 60)) : '',
      p.tss && p.sport !== 'gym' ? String(p.tss) : '',
      T.icuText(p)
    ].map(x =>
      String(x == null ? '' : x)
        .replace(/\r/g, '')
        .trim()
    );
  T.rowHash = r => T.hash(r.join('|'));

  /* ---------- Plan ergänzen: Dauer und Belastung kommen aus dem Workout-Text ---------- */
  T.planFull = (p, cfg) => {
    const o = Object.assign({ sport: 'ride', type: 'ga', title: 'Einheit' }, p),
      q = p.code && cfg ? g.TM.plan(p.code, T.ftpAt(cfg, p.date, p.in !== 0), p.sport || 'ride') : null;
    if (q) {
      o.dur = q.sec;
      o.tss = q.tss;
    }
    return o;
  };
  // Erledigte Einheiten festhalten: liefert die Pläne, bei denen sich die Zuordnung geändert hat
  T.settleList = (plans, acts, today) => {
    const by = l => {
        const m = new Map();
        for (const x of l) {
          if (!m.has(x.date)) m.set(x.date, []);
          m.get(x.date).push(x);
        }
        return m;
      },
      P = by(plans),
      A = by(acts),
      o = [];
    for (const [d, l] of P) {
      if (d > today || !A.has(d)) continue;
      for (const r of T.matchDay(l, A.get(d)).rows) {
        const ids = r.acts.map(a => a.id);
        if (r.p.type !== 'ruhe' && ids.length && (r.p.status !== 'done' || String(r.p.act) !== String(ids))) o.push([r.p, ids]);
      }
    }
    return o;
  };

  if (typeof module !== 'undefined') module.exports = T;
})(typeof globalThis !== 'undefined' ? globalThis : this);
