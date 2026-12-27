/* Tag (Liste und Tages-Check) und Einheit (Soll gegen Ist), Bearbeiten */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    S = T.S,
    esc = T.esc,
    ic = T.ic,
    nf = T.nf,
    hm = T.hm;

  /* ---------- Tages-Check ---------- */
  const scale = (d, k, vals, cur) =>
    `<fieldset class="scale">${vals.map(([v, l]) => `<label title="${esc(l)}"><input type="radio" name="${k}-${d}" data-k="${k}" value="${v}"${String(cur) === String(v) ? ' checked' : ''} aria-label="${esc(l)}">${esc(k === 'felt' || k === 'weh' ? l : v)}</label>`).join('')}</fieldset>`;
  // Warum die App heute von sich aus nach Schmerzen fragt. Leer: Die Frage bleibt zugeklappt
  const nachfrage = d => {
    const g = D.add(d, -1),
      c = T.days().get(g) || {},
      lauf = x => (T.actsBy().get(x) || []).some(a => a.sport === 'run');
    return lauf(d)
      ? 'nach dem Lauf'
      : c.weh > 0
        ? 'gestern war da etwas'
        : lauf(g)
          ? 'am Tag nach dem Lauf'
          : c.krank
            ? 'gestern warst du krank'
            : '';
  };
  // Die Stelle vom letzten Mal ist vorausgewählt
  const letzteStelle = d => {
    for (let i = 1; i <= 30; i++) {
      const c = T.days().get(D.add(d, -i));
      if (c && c.weh > 0 && c.wo) return c.wo;
    }
    return '';
  };
  // Die Ampel für heute. Steht auf der Übersicht und auf der Seite des Tages, immer nur einmal
  T.ampelZeile = function (d) {
    const x = T.dayOf(d),
      a =
        d === D.today() &&
        T.ampel(
          x.rows.filter(r => r.p.type !== 'ruhe' && T.stateOf(r.p, r.acts, d) === 'planned').map(r => r.p),
          T.days().get(d),
          T.formPct(T.loadAt(D.add(d, -1)))
        );
    return a
      ? `<p class="ampel ${a.k}">${ic({ gruen: 'check', offen: 'edit' }[a.k] || 'warn')}<span><b>${{ gruen: 'Grün', gelb: 'Gelb', rot: 'Rot', offen: 'Ampel' }[a.k]}:</b> ${esc(a.t)}</span></p>`
      : '';
  };
  // Gefragt wird nur, was an dem Tag zu beantworten ist: morgens Beine und Schlaf, der Rest steht unter „Nach der Einheit“ und
  // klappt auf, sobald sie gemacht ist. kurz: nur Beine und Schlaf, für Tage ohne Einheit auf der Übersicht
  T.checkForm = function (d, kurz) {
    const c = T.days().get(d) || {},
      x = T.dayOf(d),
      extra = x.extra.filter(a => !a.cm),
      plan = x.rows.filter(r => r.p.type !== 'ruhe' && T.stateOf(r.p, r.acts, d) !== 'skipped'),
      sport = plan.map(r => r.p.sport).concat(extra.map(a => a.sport)),
      rennen = T.evOn(d).some(e => !e.kind),
      gemacht = extra.length > 0 || plan.some(r => r.acts.length || r.p.status === 'done'),
      felt = plan.length > 0 || c.felt != null,
      // Kohlenhydrate und Magen gehören zu Rad, Laufen und Rennen
      essen = rennen || sport.includes('ride') || sport.includes('run') || c.gh != null || c.stomach != null,
      frag = nachfrage(d),
      da = !!(c.krank || c.weh != null),
      wo = c.wo || letzteStelle(d);
    const beine = `<div class="fld"><span>Beine <small>1 frisch · 3 leicht müde · 5 sehr schwer</small></span>${scale(
        d,
        'legs',
        [
          [1, '1 frisch'],
          [2, '2 normal'],
          [3, '3 leicht müde'],
          [4, '4 schwer oder Muskelkater'],
          [5, '5 sehr schwer']
        ],
        c.legs
      )}</div>`,
      schlaf = `<label class="fld">Schlaf in Stunden${T.zahlFeld('sl-' + d, 0, 14, c.sleep, 'data-k="sleep"')}</label>`,
      weh = `<details class="besch"${frag || da ? ' open' : ''}><summary>Krank oder Schmerzen?</summary><div class="form"><label class="sw"><input type="checkbox" data-k="krank"${c.krank ? ' checked' : ''}>Ich fühle mich krank</label>
  <div class="fld"><span>Schmerzen${frag ? ` <small>${esc(frag)}</small>` : ''}</span>${scale(
    d,
    'weh',
    T.WEH.map((n, i) => [i, n]),
    c.weh
  )}</div><label class="fld" data-wo${c.weh > 0 ? '' : ' hidden'}>Wo?<select data-k="wo"><option value="">Bitte wählen</option>${T.STELLEN.map(s => `<option value="${s}"${s === wo ? ' selected' : ''}>${s}</option>`).join('')}</select></label></div></details>`,
      gefuehl = `<div class="fld"><span>Einheit im Vergleich zum Plan</span>${scale(
        d,
        'felt',
        [
          [-1, 'deutlich leichter'],
          [0, 'wie geplant'],
          [1, 'deutlich schwerer']
        ],
        c.felt == null ? '' : c.felt
      )}</div>`,
      magen = `<label class="fld neben">KH pro Stunde (g)${T.zahlFeld('gh-' + d, 0, 150, c.gh, 'data-k="gh"')}</label>
  <div class="fld"><span>Magen <small>0 nichts · 1 Grummeln · 2 Beschwerden · 3 abgebrochen</small></span>${scale(
    d,
    'stomach',
    [
      [0, '0 nichts'],
      [1, '1 Grummeln'],
      [2, '2 Beschwerden'],
      [3, '3 Menge reduziert oder abgebrochen']
    ],
    c.stomach
  )}</div>`,
      notiz = `<label class="fld">Notiz <small>nur wenn etwas auffällt</small><textarea id="nt-${d}" data-k="note">${esc(c.note || '')}</textarea></label>`,
      offen = gemacht || c.felt != null || c.gh != null || c.stomach != null || !!c.note,
      danach =
        felt || essen
          ? `<details class="besch"${offen ? ' open' : ''}><summary><span>Nach der Einheit <small>${[felt && 'Gefühl', essen && 'Verpflegung', 'Notiz'].filter(Boolean).join(', ')}</small></span></summary><div class="form">${felt ? gefuehl : ''}${essen ? magen : ''}${notiz}</div></details>`
          : notiz;
    return `<form class="form check" data-check="${d}" aria-label="Tages-Check">${beine}${schlaf}${!kurz || frag || da ? weh : ''}${kurz ? '' : danach}</form>`;
  };
  // Jede Eingabe geht sofort in den Speicher des Geräts, gh.js fasst sie zu einem Commit zusammen.
  // Gespeichert wird nur das Feld x, in dem sich etwas tat: Die übrigen können veraltet sein, wenn inzwischen ein anderes Gerät eingetragen hat
  T.saveCheck = function (f, x) {
    const d = f.dataset.check,
      k = x.dataset.k,
      alt = Object.assign({}, T.days().get(d) || {}, { date: d });
    delete alt.id;
    if (!k || (x.type === 'radio' && !x.checked)) return;
    const o = Object.assign({}, alt),
      v = x.type === 'checkbox' ? +x.checked || '' : x.type === 'radio' ? +x.value : x.dataset.bis ? T.feldZahl(x) : x.value.trim();
    if (v || v === 0) o[k] = v;
    else delete o[k];
    if (k === 'weh') {
      // Die Stelle gehört zu den Schmerzen: Ohne sie fällt sie weg, sonst gilt die vorausgewählte
      const wo = T.$('[data-wo]', f),
        s = T.$('select', wo);
      wo.hidden = !v;
      if (!v) delete o.wo;
      else if (!o.wo && s.value) o.wo = s.value;
    }
    if (GH.gleich(alt, o)) return; // nur das Feld verlassen
    o.at = new Date().toISOString();
    T.put('day', d, o)
      .then(() => {
        const h = T.$(`[data-saved="${d}"]`);
        if (h) h.textContent = 'Gespeichert';
      })
      .catch(() => {});
    const z = T.$('[data-ampel]');
    if (z) z.innerHTML = T.ampelZeile(z.dataset.ampel);
  };

  /* ---------- Leistungsverlauf ---------- */
  const hm2 = s => (s < 60 ? s + ' s' : s % 60 ? T.ms(s) : s / 60 + ' min');
  // Mittel um die Stelle i herum, Lücken zählen nicht
  const mitte = (l, i, n) => {
    let s = 0,
      k = 0;
    for (let j = Math.max(0, i - (n >> 1)); j <= Math.min(l.length - 1, i + (n >> 1)); j++)
      if (l[j] != null) {
        s += l[j];
        k++;
      }
    return k ? s / k : null;
  };
  // Runde Zeiten pro Kilometer für eine Achse in km/h
  const paceTicks = (T.paceTicks = (lo, hi) => {
    const a = 3600 / hi,
      b = 3600 / lo,
      st = [10, 15, 30, 60, 120, 300].find(x => (b - a) / x <= 5) || 600,
      o = [];
    for (let v = Math.ceil(a / st) * st; v <= b; v += st) o.push(3600 / v);
    return o;
  });
  T.ridePlot = function (el, p, a, tr) {
    // Beim Laufen und Schwimmen gibt es keine Watt: dort in Prozent der Schwelle zeichnen
    let q = p && T.planOf(p);
    const ride = (p ? p.sport : a.sport) === 'ride';
    if (!q && !tr) {
      el.remove();
      return;
    }
    const lauf = a && a.sport === 'run',
      tempo = v => T.ms(3600 / v),
      rd = (tr && a && Array.isArray(a.rd) && a.rd) || [];
    if (q && !ride) q = Object.assign({}, q, { w: q.w.map(v => (v / q.ftp) * 100), ftp: 100 });
    T.draw(el, w => {
      const L = 44,
        R = 10,
        hoch = w > 700 ? 1.35 : 1, // auf breiten Seiten auch höher, sonst wird alles flach
        dur = Math.max(q ? q.w.length : 0, tr ? Math.max((tr.w || tr.v || tr.cad || []).length * tr.dt, (tr.h || []).length * TM.HD) : 0),
        X = s => L + (s / dur) * (w - L - R),
        ftp = ride ? (a && a.ftp) || (q && q.ftp) : 100;
      const rows = [];
      if (q || tr.w) rows.push({ k: 'w', n: ride ? 'Leistung' : 'Intensität in % der Schwelle', u: ride ? 'W' : '%', h: 176 });
      if (tr && tr.v)
        rows.push(
          lauf
            ? { k: 'v', n: 'Pace', u: 'min/km', h: 176, f: v => (v > 80 ? v * 0.036 : null), glatt: Math.round(20 / tr.dt), txt: tempo } // Stehen zählt nicht
            : { k: 'v', n: 'Geschwindigkeit', u: 'km/h', h: 130, f: v => v * 0.036 }
        );
      if (tr && tr.h && tr.h.some(Boolean))
        rows.push({ k: 'h', dt: TM.HD, n: `Puls${a && a.hrq < 97 ? ` (${a.hrq} % gewertet)` : ''}`, u: 'bpm', h: lauf ? 140 : 108 });
      if (tr && tr.cad && tr.cad.some(Boolean))
        rows.push({ k: 'cad', n: 'Kadenz', u: a.sport === 'ride' ? 'rpm' : 'spm', h: 92, f: v => v * T.kadenzMal(a) });
      if (tr && tr.alt && tr.alt.some(Boolean)) rows.push({ k: 'alt', n: 'Höhe', u: 'm', h: 92 });
      let y = 0,
        s = '';
      for (const r of rows) {
        const g = r.f || (v => v),
          dt = r.dt || (tr && tr.dt),
          gut = i => (a.hrOk || []).some(q => (i + 0.5) * dt >= q[0] && (i + 0.5) * dt < q[1]),
          act =
            tr && tr[r.k]
              ? (r.glatt > 1 ? tr[r.k].map((_, i, l) => mitte(l, i, r.glatt)) : tr[r.k]).map(v =>
                  v == null || (r.k === 'cad' && v < 30) || (r.k === 'h' && (v < 60 || v > 210)) ? null : g(v)
                )
              : [],
          ok = r.k === 'h' ? act.map((v, i) => (v != null && gut(i) ? v : null)) : act,
          vals = (z => (z.length > 10 ? z : act))(ok).filter(v => v != null),
          sort = r.txt ? vals.slice().sort((m, n) => m - n) : [], // Pace: Ausreißer und Gehpausen reißen die Achse nicht auf
          hi = sort.length
            ? sort[Math.floor(sort.length * 0.995)] * 1.04
            : (r.k === 'w' ? Math.max(ftp * 1.12, q ? Math.max(...q.w) : 0, ...vals) : Math.max(...vals)) * (r.k === 'w' ? 1.06 : 1.02),
          lo = sort.length
            ? Math.min(sort[Math.floor(sort.length * 0.03)], hi * 0.8) * 0.96
            : r.k === 'w' || r.k === 'v'
              ? 0
              : Math.min(...vals) - 4,
          t = y + 24,
          H = r.h * hoch - 30,
          Y = v => t + ((hi - v) / (hi - lo)) * H;
        r.act = act;
        r.ok = ok;
        r.dt = dt;
        s += `<text x="0" y="${y + 14}" class="lb" style="stroke:none">${esc(r.n)}</text>`;
        for (const v of sort.length ? paceTicks(lo, hi) : T.nice(lo, hi, r.k === 'w' ? 4 : 3))
          s += `<line class="grid" x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${r.txt ? r.txt(v) : nf(v)}</text>`;
        if (r.k === 'w') {
          if (q) {
            const n = Math.min(q.w.length, Math.round(w)),
              st = q.w.length / n;
            let d = `M${L} ${Y(0)}`;
            for (let i = 0; i < n; i++) {
              let m = 0;
              for (let j = Math.floor(i * st); j <= (i + 1) * st && j < q.w.length; j++) m = Math.max(m, q.w[j]);
              d += `L${X(i * st).toFixed(1)} ${Y(m).toFixed(1)}L${X((i + 1) * st).toFixed(1)} ${Y(m).toFixed(1)}`;
            }
            s += `<path d="${d}L${X(q.w.length)} ${Y(0)}Z" fill="var(--c)" opacity="${tr ? 0.26 : 0.42}"/>`;
          }
          s += `<line class="ref" x1="${L}" x2="${w - R}" y1="${Y(ftp)}" y2="${Y(ftp)}"/>`;
        }
        const pfad = l =>
          T.pathOf(
            l.map((v, i) => [
              X((i + 0.5) * dt),
              v == null || (!r.txt && (v < lo - 3 || v > hi + 3)) ? null : Math.max(t, Math.min(t + H, Y(v)))
            ])
          );
        if (r.k === 'h' && ok.some((v, i) => v == null && act[i] != null))
          s += `<path d="${pfad(act)}" fill="none" stroke="var(--ink2)" stroke-width="1" opacity=".55"/>`;
        if (act.length) s += `<path d="${pfad(ok)}" fill="none" stroke="var(--ink)" stroke-width="1.6" stroke-linejoin="round"/>`;
        if (r.k === 'w')
          s += `<text class="lb" x="${w - R}" y="${Y(ftp) - 5}" text-anchor="end">${ride ? `FTP ${nf(ftp)} W` : 'Schwelle'}</text>`; // über der Linie, sonst unlesbar
        y += r.h * hoch;
      }
      const step = [120, 300, 600, 900, 1800, 3600].find(x => dur / x <= Math.min(12, (w - L - R) / 48)) || 7200; // sonst laufen die Zeiten ineinander
      for (let v = 0; v <= dur - step * 0.3; v += step)
        s += `<text class="ax" x="${X(v)}" y="${y + 12}" text-anchor="${v ? 'middle' : 'start'}">${T.uhr(v, dur)}</text>`;
      // Runden vom Gerät als senkrechte Linien durch alle Reihen, die Nummer steht oben, solange Platz ist
      const oben = rd.length ? 16 : 0,
        runden = rd
          .map(([von, d], i) => [i, X(von), X(von + d)])
          .filter(x => isFinite(x[1]) && isFinite(x[2]))
          .map(
            ([i, x0, x1]) =>
              `${x0 > L + 1 ? `<line x1="${x0.toFixed(1)}" x2="${x0.toFixed(1)}" y1="0" y2="${y}" stroke="var(--ink2)" stroke-dasharray="2 4" opacity=".7"/>` : ''}${x1 - x0 > 18 ? `<text class="ax" x="${((x0 + x1) / 2).toFixed(1)}" y="-4" text-anchor="middle">${i + 1}</text>` : ''}`
          )
          .join('');
      const Hh = y + 20 + oben;
      el.innerHTML = `${
        p && tr && q && tr.w
          ? T.legend([
              [`color-mix(in srgb,var(--${p.sport}) 40%,var(--land))`, 'Soll'],
              ['var(--ink)', 'Ist', 'l']
            ])
          : ''
      }<svg viewBox="0 0 ${w} ${Hh}" width="${w}" height="${Hh}" role="img" aria-label="Verlauf der Einheit"><g transform="translate(0 ${oben})">${s}${runden}</g><line class="cross" x1="0" x2="0" y1="${oben + 20}" y2="${y + oben}" visibility="hidden"/><rect class="hit" x="${L}" y="0" width="${w - L - R}" height="${Hh}" fill="transparent"/></svg>`;
      const cr = T.$('.cross', el),
        hit = T.$('.hit', el);
      hit.onpointermove = e => {
        const b = T.$('svg', el).getBoundingClientRect(),
          x = Math.max(0, Math.min(dur - 1, ((e.clientX - b.left - L) / (w - L - R)) * dur)),
          rr = [];
        cr.setAttribute('x1', X(x));
        cr.setAttribute('x2', X(x));
        cr.setAttribute('visibility', 'visible');
        if (q && q.w[Math.floor(x)] != null) rr.push(['var(--c)', nf(q.w[Math.floor(x)]) + (ride ? ' W' : ' %'), 'Soll']);
        for (const r of rows) {
          const i = tr ? Math.floor(x / r.dt) : 0,
            v = r.act[i];
          if (v != null)
            rr.push([
              'var(--land)',
              (r.txt ? r.txt(v) : nf(v, r.k === 'v' ? 1 : 0)) + ' ' + r.u,
              r.n.split(' (')[0] + (r.ok[i] == null ? ', nicht gewertet' : '')
            ]);
        }
        const nr = rd.findIndex(z => x >= z[0] && x < z[0] + z[1]);
        T.tip(e.clientX, b.top + 40, T.ms(x) + (nr < 0 ? '' : `, Runde ${nr + 1}`), rr);
      };
      hit.onpointerleave = () => {
        cr.setAttribute('visibility', 'hidden');
        T.untip();
      };
    });
  };
  T.stepAt = (p, i) => {
    const q = p && T.planOf(p);
    if (!q || !i) return null;
    let t = 0,
      b = null,
      bd = 0;
    for (const s of q.steps) {
      const d = TM.stepDur(s, p.sport),
        m = t + d / 2;
      if (m > i[0] && m < i[0] + i[1] && d > bd) {
        b = s;
        bd = d;
      }
      t += d;
    }
    return b;
  };
  T.ivName = (p, i) => {
    const q = p && T.planOf(p);
    if (!q || !i) return null;
    let t = 0;
    const hit = [];
    for (const s of q.steps) {
      const d = TM.stepDur(s, p.sport),
        m = t + d / 2;
      if (m > i[0] && m < i[0] + i[1]) hit.push(s);
      t += d;
    }
    if (!hit.length) return { t: '', r: '' };
    const pc = s => (s.lw != null ? s.lw + ' W' : nf((s.lo + s.hi) * 50) + ' %');
    if (hit.length > 3) {
      const h = hit.slice().sort((x, y) => TM.frac(y, q.ftp)[0] - TM.frac(x, q.ftp)[0])[0];
      const c = hit.filter(s => s.dur === h.dur && pc(s) === pc(h)).length;
      return { t: `${c} × ${hm2(h.dur)} @ ${pc(h)}${h.lw != null ? '' : ` (${nf(TM.frac(h, q.ftp)[0] * q.ftp)} W)`}`, r: h.rpm };
    }
    const h = hit.sort((x, y) => y.dur - x.dur)[0];
    return { t: `${h.label ? h.label + ' ' : ''}${hm2(h.dur)} @ ${pc(h)}`, r: h.rpm };
  };
  // Geplante Blöcke, gleiche hintereinander in einer Zeile
  const sollBloecke = function (p) {
    const q = T.planOf(p),
      l = [];
    for (const i of q ? q.iv : []) {
      const nm = T.ivName(p, i),
        z = [nm.t || '–', nf(i[2]) + ' W', nm.r || '–'],
        v = l[l.length - 1];
      if (v && String(v.z) === String(z)) v.n++;
      else l.push({ z, n: 1 });
    }
    return l.length
      ? `<div style="margin-top:16px">${T.table(
          ['Blöcke', 'Ø Soll', 'Kadenz'],
          l.map(({ z, n }) => [n > 1 ? `${n} × ${/ × /.test(z[0]) ? `(${z[0]})` : z[0]}` : z[0], z[1], z[2]]),
          'nw'
        )}</div>`
      : '';
  };
  // Blöcke aus Plan und Fahrt nebeneinander. mehr: weitere Spalten je Block [[Kopf, Werte]]
  T.ivTable = function (p, a, mehr) {
    const q0 = p && T.planOf(p),
      pi = q0 ? q0.iv : [],
      q = pi.length ? q0 : null,
      ai = a.iv || [];
    if (!pi.length && !ai.length) return '';
    const name = i => T.ivName(p, i);
    const n = Math.max(pi.length, ai.length),
      same = pi.length === ai.length,
      rows = [];
    for (let i = 0; i < n; i++) {
      const x = pi[i],
        y = ai[i],
        nm = name(x),
        drop = y && y[5] && y[6] ? y[6] - y[5] : 0;
      rows.push([
        String(i + 1),
        ...(q ? [nm ? nm.t : '–', x ? nf(x[2]) + ' W' : '–'] : []),
        y ? nf(y[2]) + ' W' : 'fehlt',
        y ? T.ms(y[1]) : '–',
        y && y[4] ? { html: `${nf(y[5])} → ${nf(y[6])}${drop <= -10 ? ' <b style="color:var(--warn)">fällt</b>' : ''}` } : '–',
        y && y[3] ? nf(y[3]) : '–',
        y && y[7] != null ? nf(y[7]) + ' kJ' : '–',
        ...mehr.map(m => m[1][i] || '–')
      ]);
    }
    return `<div>${T.table(['', ...(q ? ['Vorgabe', 'Ø Soll'] : []), 'Ø Ist', 'Dauer', 'Kadenz', 'Puls', 'Arbeit davor', ...mehr.map(m => m[0])], rows, 'nw')}${q && !same ? `<p class="muted sm" style="margin-top:6px">Geplant waren ${pi.length} Blöcke, gefahren ${ai.length}.</p>` : ''}${ai.some(x => x[5]) ? '<p class="muted sm" style="margin-top:6px">Kadenz: erstes Viertel → letztes Viertel des Blocks.</p>' : ''}</div>`;
  };

  /* ---------- Tag und Einheit ---------- */
  // Zeilen [Name, Soll, Ist, 1 = steht zugeklappt unter „Weitere Werte“]
  const cmp = (p, acts) => {
    const s = f => T.sum(acts, f),
      one = acts.length === 1 && acts[0],
      q = p && T.planOf(T.mitOrt(p, T.haupt(acts))),
      rows = [['Dauer', p ? hm(p.dur) : null, acts.length ? hm(s(a => a.sec)) : null]];
    if ((p && p.sport === 'gym') || (one && one.sport === 'gym')) {
      const tr = p && T.trainingZu(p);
      if (tr || (one && one.sets))
        rows.push(['Sätze', tr && tr.ex.length ? nf(T.sum(tr.ex, e => e.s)) : null, one && one.sets ? nf(one.sets) : null]);
      if (one && one.vol) rows.push(['Volumen', null, nf(one.vol) + ' kg']);
      if (one && one.rpe) rows.push(['Anstrengung', null, nf(one.rpe) + ' von 10']);
      rows.push(['Belastung (TSS)', p ? nf(T.tssVon(p)) : null, acts.length ? nf(s(T.tssVon)) + ' geschätzt' : null]);
      return rows;
    }
    if ((p && p.tss) || s(a => a.tss))
      rows.push([
        'Belastung (TSS)',
        p && p.tss ? nf(p.tss) : null,
        acts.length ? nf(s(a => a.tss)) + (acts.some(a => a.est) ? ' geschätzt' : '') : null
      ]);
    if (one && one.rpe) rows.push(['Anstrengung', null, nf(one.rpe) + ' von 10']);
    const rd = (p ? p.sport : one.sport) === 'ride';
    if (rd && (q || (one && one.np))) rows.push(['NP', q ? nf(q.np) + ' W' : null, one && one.np ? nf(one.np) + ' W' : null]);
    if (rd && (q || (one && one.kj))) rows.push(['Arbeit', q ? nf(q.kj) + ' kJ' : null, one && one.kj ? nf(one.kj) + ' kJ' : null, 1]);
    const z = l => (l ? l.map(x => nf(x / 60)).join(' / ') + ' min' : null);
    if (q || (one && one.lmh)) rows.push(['Locker / mittel / hart', q ? z(q.lmh) : null, one ? z(one.lmh) : null, 1]);
    if (one) {
      if (one.km) rows.push(['Strecke', null, nf(one.km, 1) + ' km' + (one.hm ? `, ${nf(one.hm)} hm` : '')]);
      if (one.sport === 'run' && one.km) rows.push(['Tempo', null, T.ms(one.sec / one.km) + ' min/km']);
      if (one.sport === 'swim' && one.km) rows.push(['Tempo', null, T.ms(one.sec / one.km / 10) + ' min/100 m']);
      if (one.hr) rows.push(['Ø Puls / max', null, `${one.hr}${one.hrMax ? ' / ' + one.hrMax : ''} bpm`]);
      if (p && p.type === 'vo2' && one.h90 != null)
        rows.push([`Über ${nf(0.9 * S.cfg.hfMax)} bpm (90 %)`, null, one.ivq >= 70 ? T.ms(one.h90) + ' min' : 'zu wenig gültiger Puls']);
      if (one.hr && one.hrq < 97) rows.push(['Puls gewertet', null, one.hrq + ' %', 1]);
      if (one.cad) rows.push(['Ø Kadenz', null, nf(one.cad * T.kadenzMal(one)), 1]);
      if (one.dec != null) rows.push(['Entkopplung', null, nf(one.dec, 1) + ' %', 1]);
      if (one.temp != null) rows.push(['Temperatur', null, one.temp + ' °C', 1]);
    }
    return rows;
  };
  const spalten = (links, rechts) => (rechts ? `<div class="two"><div>${links}</div>${rechts}</div>` : `<div>${links}</div>`);
  // rechts: was neben den Einzelheiten steht. Der Verlauf darüber nimmt die ganze Breite
  const unit = function (p, acts, rechts) {
    const t = D.today(),
      main = acts.slice().sort((a, b) => b.sec - a.sec)[0],
      sp = p ? p.sport : main.sport,
      st = p ? T.stateOf(p, acts, t) : 'done',
      v = p && T.verdict(p, acts),
      has = acts.length,
      rows = cmp(p, acts).filter(r => (p && r[1]) || (has && r[2])),
      werte = l =>
        T.table(
          ['', ...(p ? [has ? 'Soll' : 'Plan'] : []), ...(has ? ['Ist'] : [])],
          l.map(r => [r[0], ...(p ? [r[1] || '–'] : []), ...(has ? [r[2] || '–'] : [])])
        ),
      weitere = rows.filter(r => r[3]),
      is = S.owner !== false;
    const f = [
      ['Ablauf', p && p.struct],
      ['Verpflegung', p && p.fuel],
      ['So soll es sich anfühlen', p && p.feel],
      ['Wofür', p && p.goal]
    ].filter(x => x[1]);
    const facts = f.length ? `<dl class="facts">${f.map(([a, b]) => `<div><dt>${a}</dt><dd>${T.br(b)}</dd></div>`).join('')}</dl>` : '',
      code =
        p && p.code
          ? `<details style="margin-top:12px"><summary>Workout-Text für Intervals.icu</summary><pre class="code">${esc(p.code)}</pre><div class="row" style="margin-top:10px"><button type="button" class="btn q" data-a="copy" data-id="${esc(p.id)}">${ic('copy', 's')}Kopieren</button></div></details>`
          : '',
      statt = ((p && p.alt) || [])
        .map(
          (x, k) =>
            `<details><summary>${esc(x.t)}${sp === 'ride' && x.in != null && !!x.in !== (p.in !== 0) ? ` (${T.ORT[+!!x.in]})` : ''}</summary><pre class="code">${esc(x.code)}</pre><div class="row" style="margin-top:10px"><button type="button" class="btn q" data-a="copy" data-id="${esc(p.id)}" data-n="${k}">${ic('copy', 's')}Kopieren</button>${st === 'planned' && is ? `<button type="button" class="btn q" data-a="usealt" data-id="${esc(p.id)}" data-n="${k}">Stattdessen planen</button>` : ''}</div></details>`
        )
        .join(''),
      knopf = (a, icon, text) =>
        `<button type="button" class="btn q" data-a="${a}" data-id="${esc(p.id)}">${icon ? ic(icon, 's') : ''}${text}</button>`,
      // Nach der Einheit braucht man den Plan selten: Dann steht er zugeklappt darunter
      plan = !p
        ? ''
        : has
          ? `<details style="margin-top:20px"><summary>So war es geplant</summary>${facts}${code}${statt}${is ? `<div class="row" style="margin-top:16px">${knopf('edit', 'edit', 'Plan bearbeiten')}</div>` : ''}</details>`
          : `${facts}${code}${statt}${is ? `<div class="row" style="margin-top:16px">${knopf('edit', 'edit', 'Bearbeiten')}${knopf('move', 'move', 'Verschieben')}${knopf('skip', '', st === 'skipped' ? 'Doch machen' : 'Fällt aus')}${p.date <= t && p.status !== 'done' ? knopf('log', 'check', 'Gemacht, eintragen') : ''}</div>${st === 'planned' && T.ziele ? T.ziele(p) : ''}` : ''}`;
    return `<article class="unit ${sp}"><div class="uh"><span class="tile">${ic(sp)}</span><div><h1>${esc(p ? p.title : main.name || T.SP[sp])}</h1><p class="muted">${esc([p ? T.TY[p.type] || T.SP[sp] : main.gt ? T.TY[main.art] : 'ungeplant', has && main.leicht && !(p && T.K.sollLeicht(p, main)) ? 'leicht' : '', p && p.key ? 'Schlüsseleinheit' : '', T.ort(main || p), p && p.was ? 'verschoben vom ' + D.day(p.was) : '', has ? `${main.start} Uhr` + (p && main.name && main.name !== p.title && !T.K.passt(p, main) ? `, aufgezeichnet als „${main.name}“` : '') : ''].filter(Boolean).join(' · '))}</p></div>${v ? `<span class="st ${v.k === 'ok' ? 'ok' : 'warn'}">${ic(v.k === 'ok' ? 'check' : 'warn')}${esc(v.t)}</span>` : T.badge(st)}</div>
  ${p && p.why && st === 'skipped' ? `<p class="muted" style="margin-top:10px">${esc(p.why)}</p>` : ''}${p && p.cond && !has ? `<p class="cond">${ic('warn')}<span>${esc(p.cond)}</span></p>` : ''}${is && T.testOffen(p, main) ? `<div class="cond">${ic('spark')}<span>Beste Minute ${nf(main.best[60])} W. Daraus rechnet die App deine neue FTP.<br><button type="button" class="btn" data-a="testneu" data-id="${esc(main.id)}" style="margin-top:10px">Test eintragen</button></span></div>` : ''}
  ${p && T.mitOrt(p, main) !== p ? `<p class="muted" style="margin-top:10px">Geplant war ${T.ort(p).toLowerCase()}.${p.code ? ` Die Soll-Watt gelten hier für deine FTP ${T.ort(main).toLowerCase()}, ${nf(T.ftpAt(S.cfg, p.date, !!main.in))} W.` : ''}</p>` : ''}
  ${sp !== 'gym' ? `<div class="plot" data-plot></div>${has ? '<div data-pb></div>' : ''}` : ''}
  ${spalten(
    `<div style="margin-top:14px;max-width:560px">${werte(rows.filter(r => !r[3]))}${weitere.length ? `<details class="tabv"><summary>Weitere Werte</summary>${werte(weitere)}</details>` : ''}</div>${has ? T.postZeile(acts, is) : ''}
  ${has ? (sp === 'gym' ? '' : '<div class="einzel" data-einzel></div>') : sp === 'ride' ? sollBloecke(p) : ''}
  ${main && main.ex ? `<div style="margin-top:16px">${T.gymSaetze(main, true)}</div>` : ''}${sp === 'gym' && st === 'planned' ? T.gymGeplant(p) : ''}
  ${main && main.txt ? `<p class="muted" style="margin-top:12px">Notiz zur Aufzeichnung: ${T.br(main.txt)}</p>` : ''}
  ${acts
    .filter(T.icuFehlt)
    .map(
      a =>
        `<p class="cond">${ic('warn')}<span>„${esc(a.name || T.SP[a.sport])}“ gibt es in Intervals.icu nicht mehr. Hier bleibt die Einheit, bis du sie löschst.</span></p>${is ? `<div class="row" style="margin-top:12px"><button type="button" class="btn dan" data-a="logweg" data-id="${esc(a.id)}">${ic('trash', 's')}Hier löschen</button></div>` : ''}`
    )
    .join('')}
  ${main && main.src === 'ich' && is ? `<div class="row" style="margin-top:12px"><button type="button" class="btn q" data-a="log" data-act="${esc(main.id)}">${ic('edit', 's')}Eintrag ändern</button></div>` : ''}${plan}`,
    rechts
  )}</article>`;
  };
  // Letzte vergleichbare Einheit
  T.lastLike = function (p) {
    const k = x => (T.trainingZu(x) || {}).id || (String(x.title).match(/(Ober|Unter)körper \d/) || [''])[0],
      l = T.plans().filter(
        x => x.id !== p.id && x.sport === p.sport && x.type === p.type && x.date < p.date && (p.sport !== 'gym' || k(x) === k(p))
      );
    let sonst = null;
    for (let i = l.length - 1; i >= 0; i--) {
      const r = T.dayOf(l[i].date).rows.find(y => y.p.id === l[i].id);
      if (!r || !r.acts.length) continue;
      const x = { p: l[i], a: T.haupt(r.acts), c: T.days().get(l[i].date) || {} };
      if (T.drin(x.a) === T.drin(p)) return x;
      sonst = sonst || x;
    }
    return sonst; // indoor mit indoor vergleichen, nur ohne passende Einheit auch über Kreuz
  };
  const FELT = { '-1': 'deutlich leichter als geplant', 0: 'wie geplant', 1: 'deutlich schwerer als geplant' };
  // Vor der Einheit und beim Krafttraining: wie es beim letzten Mal war. Fertige Fahrten und Läufe vergleicht einzelbild.js
  const letztes = function (p, acts) {
    const x = (p.sport === 'gym' || !acts.length) && T.lastLike(p);
    if (!x || (!acts.length && T.trainingZu(p))) return ''; // beim geplanten Training steht das letzte Mal schon an jeder Übung
    const a = x.a,
      i = a.iv && a.iv[a.iv.length - 1],
      R = [
        i ? ['Letzter Block', `${nf(i[2])} W über ${T.ms(i[1])}`] : a.np ? ['NP', nf(a.np) + ' W'] : ['Dauer', hm(a.sec)],
        i && i[3] ? ['Puls darin', i[3] + ' bpm'] : a.hr && ['Ø Puls', a.hr + ' bpm'],
        a.dec != null && ['Entkopplung', nf(a.dec, 1) + ' %'],
        x.c.legs != null && ['Beine', nf(x.c.legs)],
        x.c.gh && ['Verpflegung', nf(x.c.gh) + ' g KH/h'],
        x.c.felt != null && ['Gefühl', FELT[x.c.felt]],
        x.c.note && ['Notiz', x.c.note]
      ].filter(Boolean);
    return `<div class="panel ${p.sport}"><h3>Letztes Mal: <button type="button" class="lnk" data-a="day" data-d="${x.p.date}" data-id="${esc(x.p.id)}">${esc(D.day(x.p.date))}</button></h3><p class="muted" style="margin:2px 0 8px">${esc([x.p.title, T.ort(a)].filter(Boolean).join(' · '))}</p>${
      a.ex ? T.gymSaetze(a) : T.table(['', ''], R).replace(/<thead>.*?<\/thead>/, '')
    }</div>`;
  };
  // Der Tag zählt seine Einheiten nur auf. Alles Genaue steht auf der Seite der Einheit
  T.viewDay = function (el) {
    const d = T.ui.date,
      x = T.dayOf(d),
      wk = T.weekOf(T.blocks(), d),
      l = T.loadAt(d),
      units = [...x.rows.map(r => T.ses(r)), ...x.extra.filter(a => !a.cm).map(a => T.xtra(a))],
      cm = x.extra.filter(a => a.cm),
      c = T.days().get(d) || {},
      bis = d <= D.today();
    el.innerHTML = `<section class="band"><div class="wrap">${T.calBar(D.long(d), [wk ? `${wk.b.name}, Woche ${wk.i + 1} von ${wk.n}` : '', l ? `Fitness ${nf(l.c)}, Form ${T.formZahl(l)}${l.fut ? ' (Prognose)' : ''}` : ''].filter(Boolean).join(' · '))}${spalten(
      `${T.evTag(d)}<div data-ampel="${d}">${T.ampelZeile(d)}</div>${units.length ? `<div class="list tagl">${units.join('')}</div>` : `<div class="empty"><h2>Frei</h2><p class="muted" style="margin-top:6px">An diesem Tag ist nichts geplant${bis ? ' und es wurde keine Einheit aufgezeichnet' : ''}.</p></div>`}${bis ? `<div class="row" style="margin-top:26px"><button type="button" class="btn q" data-a="log" data-d="${d}">${ic('plus', 's')}Einheit nachtragen</button></div>` : ''}${cm.length ? `<p class="muted" style="margin-top:20px">Alltagsfahrten: ${cm.map(a => `${hm(a.sec)}${a.km ? ', ' + nf(a.km, 1) + ' km' : ''}`).join(' · ')}</p>` : ''}`,
      bis
        ? `<div class="panel"><div class="head"><h3>Tages-Check</h3><span class="muted sm" data-saved="${d}">${c.at ? 'Gespeichert' : ''}</span></div>${T.checkForm(d)}${c.rpe || c.reserve ? `<p class="muted sm" style="margin-top:12px">Aus dem alten Logbuch: ${esc([c.rpe ? 'RPE ' + c.rpe : '', c.reserve ? 'Reserve ' + c.reserve : ''].filter(Boolean).join(', '))}</p>` : ''}</div>`
        : ''
    )}</div></section>`;
  };

  /* ---------- Einheit ---------- */
  // Zur Kennung einer geplanten oder aufgezeichneten Einheit: [Plan oder null, Aufzeichnungen, Tag]
  T.einheitVon = function (id) {
    const p = T.plans().find(x => x.id === id),
      a = !p && T.acts().find(x => x.id === id),
      d = (p || a || {}).date;
    if (!d) return null;
    const r = T.dayOf(d).rows.find(x => (p ? x.p.id === id : x.acts.some(y => y.id === id)));
    return r ? [r.p, r.acts, d] : p ? [p, [], d] : [null, [a], d];
  };
  T.viewEinheit = async function (el) {
    const [p, acts, d] = T.einheitVon(T.ui.einheit),
      s = p ? letztes(p, acts) : '',
      offen = p && T.stateOf(p, acts, D.today()) === 'planned';
    T.ui.date = d; // nach dem Verschieben führt der Weg zurück zum neuen Tag
    el.innerHTML = `<section class="band"><div class="wrap"><div class="head" style="align-items:center"><button type="button" class="btn q" data-a="day" data-d="${d}">${ic('left', 's')}${esc(D.day(d))}</button><div class="seg" role="group" aria-label="Zum Kalender"><button type="button" data-a="cal" data-m="woche">Woche</button><button type="button" data-a="cal" data-m="monat">Monat</button></div></div>${offen ? `<div data-ampel="${d}">${T.ampelZeile(d)}</div>` : ''}${unit(p, acts, s && `<div style="margin-top:14px">${s}</div>`)}</div></section>`;
    const box = T.$('[data-plot]', el);
    if (!box) return;
    const a = acts.slice().sort((m, n) => n.sec - m.sec)[0];
    if (p) T.ridePlot(box, T.mitOrt(p, a), null, null);
    if (!a) return;
    const tr = await T.trace(a.id),
      ez = T.$('[data-einzel]', el);
    if (!ez || !ez.isConnected || !el.contains(box)) return; // inzwischen steht dort etwas anderes
    if (tr) {
      T.ridePlot(box, T.mitOrt(p, a), a, tr);
      T.pulsBox(T.$('[data-pb]', el), a, tr);
    } else if (!p) box.remove();
    T.einzelBox(ez, T.mitOrt(p, a), a, tr);
  };

  /* ---------- Regeln beim Verschieben ---------- */
  T.clash = (p, d) => T.konflikte(p, d, T.plansBy());

  /* ---------- Dialoge ---------- */
  T.dlg = (title, body) => {
    const d = T.$('#dlg');
    d.innerHTML = `<div class="in"><div class="head eng" style="margin:0"><h2 id="dlgt">${esc(title)}</h2><button type="button" class="ib" data-a="close" aria-label="Schließen">${ic('x')}</button></div>${body}</div>`;
    if (!d.open) d.showModal();
    return d;
  };
  T.moveDlg = function (id) {
    const p = S.plan.get(id);
    T.dlg(
      'Verschieben',
      `<form class="form" id="f-move" data-id="${esc(id)}"><p>${esc(p.title)}, bisher ${esc(D.day(p.date))}</p><label class="fld">Neuer Tag<input type="date" id="mv-date" value="${D.add(p.date, 1)}" required></label><div id="mv-warn"></div><div class="row"><button class="btn pri">Verschieben</button></div></form>`
    );
    T.moveWarn();
  };
  T.moveWarn = () => {
    const f = T.$('#f-move'),
      p = S.plan.get(f.dataset.id),
      d = T.$('#mv-date').value,
      c = D.ok(d) ? T.clash(p, d) : [];
    T.$('#mv-warn').innerHTML = c.length ? `<p class="cond" style="margin:0">${ic('warn')}<span>${c.map(esc).join(' ')}</span></p>` : '';
  };
  T.moveTo = function (id, d) {
    const p = S.plan.get(id);
    if (!p || !D.ok(d) || d === p.date) return;
    const c = T.clash(p, d),
      old = Object.assign({}, p);
    T.put('plan', id, Object.assign({}, p, { date: d, was: p.was || p.date, upd: new Date().toISOString() })).catch(() => {});
    T.toast(`Verschoben auf ${D.day(d)}${c.length ? ' Achtung: ' + c[0] : ''}`, () => {
      T.restore(id, old);
      T.host.later();
      T.refresh();
    });
    T.host.later();
    T.refresh();
  };
  const parseDur = s => {
    s = String(s).trim().replace(',', '.');
    let m;
    if ((m = s.match(/^(\d+):(\d\d)$/))) return +m[1] * 3600 + +m[2] * 60;
    if ((m = s.match(/^(\d+)\s*(min|m)?$/))) return +m[1] * 60;
    if ((m = s.match(/^(\d+(?:\.\d+)?)\s*h$/))) return Math.round(+m[1] * 3600);
    return 0;
  };
  const TYPES = {
    ride: ['ga', 'lang', 'sst', 'dur', 'vo2', 'test', 'rekom', 'race', 'frei'],
    gym: ['ok', 'uk', 'kraft'],
    run: ['lauf', 'ga', 'lang', 'test', 'race'],
    swim: ['schwimm', 'test', 'race']
  };
  // Was im Fenster „Einheit bearbeiten“ steht. Beim Speichern zählt nur, was sich seit dem Öffnen geändert hat
  let offen = null;
  const felder = () => {
    const o = { in: T.$('#e-in').value === '1', key: T.$('#e-key').checked };
    for (const k of ['title', 'date', 'sport', 'type', 'dur', 'code', 'struct', 'fuel', 'cond']) o[k] = T.$('#e-' + k).value.trim();
    return o;
  };
  T.editDlg = function (id, date) {
    const p = id ? S.plan.get(id) : { date: date || D.today(), sport: T.SPORT.find(T.an), type: 'ga', in: 1 };
    const sp = TYPES[p.sport] ? p.sport : 'ride';
    T.dlg(
      id ? 'Einheit bearbeiten' : 'Neue Einheit',
      `<form class="form" id="f-edit" data-id="${esc(id || '')}"><label class="fld">Titel<input id="e-title" value="${esc(p.title || '')}" required maxlength="120"></label>
  <div class="f2"><label class="fld">Tag<input type="date" id="e-date" value="${esc(p.date)}" required></label><label class="fld">Sportart<select id="e-sport">${[
    'ride',
    'run',
    'swim',
    'gym'
  ]
    .filter(s => T.an(s) || s === sp)
    .map(s => `<option value="${s}"${s === sp ? ' selected' : ''}>${T.SP[s]}</option>`)
    .join(
      ''
    )}</select></label><label class="fld">Art<select id="e-type"></select></label><label class="fld">Dauer (h:mm)<input id="e-dur" value="${p.dur ? Math.floor(p.dur / 3600) + ':' + String(Math.round(p.dur / 60) % 60).padStart(2, '0') : ''}"  placeholder="1:15" inputmode="text"></label><label class="fld" id="e-inw">Wo<select id="e-in"><option value="1">Indoor</option><option value="0"${p.in === 0 ? ' selected' : ''}>Outdoor</option></select></label></div>
  <div class="row" style="gap:6px 24px"><label class="sw"><input type="checkbox" id="e-key"${p.key ? ' checked' : ''}>Schlüsseleinheit</label></div>
  <label class="fld" id="e-codew">Workout-Text <small>Format von Intervals.icu, z. B. „- 20m 90% 85-90rpm“. Dauer und Belastung rechne ich daraus.</small><textarea class="mono" id="e-code" spellcheck="false">${esc(p.code || '')}</textarea></label><div id="e-prev" class="${sp}"></div>
  <label class="fld">Ablauf<textarea id="e-struct">${esc(p.struct || '')}</textarea></label><div class="f2"><label class="fld">Verpflegung<textarea id="e-fuel">${esc(p.fuel || '')}</textarea></label><label class="fld">Bedingung<textarea id="e-cond">${esc(p.cond || '')}</textarea></label></div>
  <div class="row" style="justify-content:space-between"><button class="btn pri">Speichern</button>${id ? `<button type="button" class="btn dan" data-a="del" data-id="${esc(id)}">${ic('trash', 's')}Löschen</button>` : ''}</div></form>`
    );
    const typ = () => {
      const s = T.$('#e-sport').value,
        cur = T.$('#e-type').value || p.type;
      T.$('#e-type').innerHTML = TYPES[s].map(k => `<option value="${k}"${k === cur ? ' selected' : ''}>${T.TY[k]}</option>`).join('');
      T.$('#e-inw').hidden = s !== 'ride';
      T.$('#e-codew').hidden = s === 'gym';
      T.$('#e-prev').className = s;
      prev();
    };
    const prev = () => {
      const s = T.$('#e-sport').value,
        code = T.$('#e-code').value,
        box = T.$('#e-prev');
      if (s === 'gym' || !code.trim()) {
        box.innerHTML = '';
        return;
      }
      const x = { date: T.$('#e-date').value || D.today(), sport: s, in: +T.$('#e-in').value, code },
        q = T.planOf(x);
      if (!q) {
        box.innerHTML = '<p class="muted sm">Noch kein lesbarer Schritt. Jede Zeile beginnt mit „- “ und enthält Dauer und Ziel.</p>';
        return;
      }
      box.innerHTML = `${T.mini(x, 160, 40).replace('class="mini"', 'class="mini" style="height:60px"')}<p class="sm muted" style="margin-top:6px">${hm(q.sec)} · ${nf(q.tss)} TSS · NP ${nf(q.np)} W${s === 'ride' ? ` · FTP ${T.ort(x).toLowerCase()} ${nf(q.ftp)} W` : ''}</p>`;
      T.$('#e-dur').value = Math.floor(q.sec / 3600) + ':' + String(Math.round(q.sec / 60) % 60).padStart(2, '0');
    };
    T.$('#e-sport').onchange = typ;
    for (const k of ['#e-code', '#e-date']) T.$(k).oninput = prev;
    T.$('#e-in').onchange = prev;
    typ();
    offen = { p: id ? p : null, w: felder() };
  };
  T.saveEdit = async function (f) {
    const id = f.dataset.id,
      alt = (id && S.plan.get(id)) || null, // wie die Einheit jetzt ist, vielleicht inzwischen von Claude geändert
      w = felder(),
      neu = k => !alt || w[k] !== offen.w[k];
    if (!D.ok(w.date) || !w.title) return;
    const lesbar = !w.dur || !neu('dur') || (parseDur(w.dur) > 0 && parseDur(w.dur) <= 86400);
    T.feldFalsch(T.$('#e-dur'), lesbar ? '' : 'Schreib die Dauer als h:mm oder in Minuten, zum Beispiel 1:15 oder 75.');
    if (!lesbar) return T.$('#e-dur').focus();
    const o = Object.assign({}, alt || offen.p || { src: 'ich' }, { upd: new Date().toISOString() });
    for (const k of ['title', 'date', 'sport', 'type', 'struct', 'fuel', 'cond', 'code'])
      if (neu(k)) {
        if (w[k]) o[k] = w[k];
        else delete o[k];
      }
    if (neu('in') || neu('sport')) o.in = w.in ? 1 : 0;
    if (neu('key')) {
      if (w.key) o.key = 1;
      else delete o.key;
    }
    const sport = o.sport,
      date = o.date;
    if (sport !== 'ride') delete o.in;
    if (sport === 'gym') delete o.code;
    const q = T.planOf(o);
    if (q) {
      o.dur = q.sec;
      o.tss = q.tss;
    } else if (neu('dur') || neu('sport') || neu('code')) {
      o.dur = parseDur(w.dur);
      o.tss = Math.round((o.dur / 3600) * ({ ride: 50, run: 70, swim: 55 }[sport] || 50));
      if (sport === 'gym') delete o.tss;
    }
    if (alt && alt.date !== date) o.was = alt.was || alt.date;
    const b = T.weekOf(T.blocks(), date);
    if (b) o.blk = b.b.id;
    const nid = id || `${date}-${sport}-${Math.random().toString(36).slice(2, 6)}`;
    o.id = nid;
    T.$('#dlg').close();
    await T.put('plan', nid, o).catch(() => {});
    T.toast(id ? 'Gespeichert' : 'Einheit angelegt', () => {
      T.restore(nid, alt);
      T.host.later();
      T.refresh();
    });
    T.host.later();
    T.refresh();
  };
})();
