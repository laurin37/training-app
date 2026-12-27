/* Übersicht und Kalender (Woche, Monat) */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    S = T.S,
    esc = T.esc,
    ic = T.ic,
    nf = T.nf,
    hm = T.hm,
    hh = T.hh;

  /* ---------- Bausteine ---------- */
  T.badge = (st, v) =>
    st === 'done' && v && v.k === 'hard'
      ? `<span class="st warn" title="${esc(v.t)}">${ic('warn')}</span>`
      : st === 'done'
        ? `<span class="st ok" title="erledigt">${ic('check')}</span>`
        : st === 'skipped'
          ? '<span class="st off">fällt aus</span>'
          : st === 'missed'
            ? '<span class="st off">verpasst</span>'
            : '';
  const dauer = (p, acts) => {
      const s = acts.length ? T.sum(acts, a => a.sec) : p.dur;
      return s ? hm(s) : '';
    },
    meta = (p, acts, st) => {
      const t = acts.length ? T.sum(acts, a => a.tss) : p.tss;
      return (
        [dauer(p, acts), t && p.sport !== 'gym' ? nf(t) + '\u00a0TSS' : ''].filter(Boolean).join(' · ') || (st === 'done' ? 'erledigt' : '')
      );
    };
  const mitOrtTag = (x, text) => [T.ortTag(x), esc(text)].filter(Boolean).join(' · ');
  T.keym = p => (p.key ? `<span class="keym" title="Schlüsseleinheit">${ic('key')}</span>` : '');
  // Einheit als Karte. o: wann = der Tag steht darin, kurz = nur Titel, Ort und Dauer, drag = lässt sich auf einen anderen Tag ziehen
  T.ses = function (r, o = {}) {
    const { p, acts } = r,
      st = T.stateOf(p, acts, D.today()),
      x = T.haupt(acts) || p,
      d = o.kurz ? T.ortTag(x, 1) + dauer(p, acts) : mitOrtTag(x, meta(p, acts, st));
    return `<button type="button" class="ses ${p.sport} ${st}" data-a="day" data-d="${p.date}" data-id="${esc(p.id)}"${st === 'planned' && o.drag ? ' draggable="true"' : ''}><span class="tile">${ic(p.sport)}</span>${o.wann ? `<span class="w">${esc(o.wann)}</span>` : ''}<span class="t">${T.keym(p)}${esc(p.title)}</span><span class="d">${d}</span>${T.badge(st, T.verdict(p, acts))}${!o.kurz && p.sport !== 'gym' && st !== 'skipped' && st !== 'missed' ? T.mini(p) : ''}</button>`;
  };
  // Ohne geplante Einheit im Kalender. Ein Training aus dem Trainingsplan (gt) ist deshalb nicht ungeplant
  T.xtra = (a, o = {}) =>
    `<button type="button" class="ses ${a.sport} ${a.gt ? 'done' : 'extra'}" data-a="day" data-d="${a.date}" data-id="${esc(a.id)}"><span class="tile">${ic(a.sport)}</span><span class="t">${esc(a.name || T.SP[a.sport])}</span><span class="d">${o.kurz ? T.ortTag(a, 1) + hm(a.sec) : mitOrtTag(a, [hm(a.sec), a.km ? nf(a.km, 1) + ' km' : '', a.gt ? '' : 'ungeplant'].filter(Boolean).join(' · '))}</span>${a.gt ? T.badge('done') : ''}</button>`;
  const evOn = (T.evOn = d => T.events().filter(e => e.date <= d && (e.to || e.date) >= d));
  T.evTag = d =>
    evOn(d)
      .map(
        e =>
          `<div class="cond" style="margin:0 0 18px;background:var(--sky)">${ic('flag')}<span>${esc(e.name)}${e.dist ? ': ' + esc(e.dist) : ''}. ${esc(e.goal || e.res || e.info || '')}</span></div>`
      )
      .join('');
  // Ein Tag mit seinen Einheiten. kurz: für die Übersicht, ohne Belastung, Tages-Check und Alltagsfahrten
  T.dayCard = function (d, kurz) {
    const x = T.dayOf(d),
      t = D.today(),
      ck = T.days().get(d),
      al = x.extra.filter(a => a.cm),
      ex = x.extra.filter(a => !a.cm),
      ld = T.sum(T.actsBy().get(d) || [], T.tssVon);
    const c =
      ck && !kurz
        ? [
            ck.legs ? 'Beine ' + nf(ck.legs) : '',
            ck.sleep ? 'Schlaf ' + nf(ck.sleep, ck.sleep % 1 ? 1 : 0) + ' h' : '',
            ck.stomach ? 'Magen ' + ck.stomach : ''
          ]
            .filter(Boolean)
            .join(' · ')
        : '';
    return `<div class="dayc${d === t ? ' today' : ''}" data-drop="${d}"><button type="button" class="dh" data-a="day" data-d="${d}">${esc(D.day(d))}<span>${d === t ? 'heute' : ld && !kurz ? nf(ld) + ' TSS' : ''}</span></button><div class="dcs">${evOn(
      d
    )
      .map(e => `<div class="pill race">${ic('flag')}<span>${esc(e.name)}</span></div>`)
      .join(
        ''
      )}${x.rows.map(r => T.ses(r, { drag: 1, kurz })).join('')}${ex.map(a => T.xtra(a, { kurz })).join('')}${!x.rows.length && !ex.length && !evOn(d).length ? '<p class="ck">frei</p>' : ''}${al.length && !kurz ? `<p class="ck">Alltag: ${hm(T.sum(al, a => a.sec))} Rad</p>` : ''}${c ? `<p class="ck">${esc(c)}</p>` : ''}</div></div>`;
  };
  // Soll und Ist der Woche ab Montag m, je Sportart ein Balken
  T.weekMeters = function (m) {
    const w = T.weekStat(m),
      sp = [...T.SPORT, 'other'].filter(s => w.soll[s] || w.ist[s]),
      past = m <= D.today(),
      max = Math.max(1, ...sp.map(s => Math.max(w.soll[s] || 0, w.ist[s] || 0)));
    return `<div class="meters">${
      sp
        .map(s => {
          const a = w.ist[s] || 0,
            b = w.soll[s] || 0;
          return `<div class="meter ${s}"><span class="b">${T.SP[s]}</span><span class="bar" style="width:${Math.max(6, (Math.max(a, b) / max) * 100)}%"><i style="width:${Math.min(100, (a / Math.max(a, b, 1)) * 100)}%"></i></span><span class="num">${past ? hh(a) + (b ? ` von ${hh(b)}` : '') : hh(b)}</span></div>`;
        })
        .join('') || '<p class="muted">Noch nichts geplant.</p>'
    }</div>
  <p class="muted sm" style="margin-top:10px">${[w.ses ? (past ? `${w.d} von ${w.ses} geplanten Einheiten erledigt` : `${w.ses} Einheiten geplant`) : '', past ? `Belastung ${nf(w.tI)}${w.tS ? ' von ' + nf(w.tS) : ''} TSS` : w.tS ? `Belastung ${nf(w.tS)} TSS` : ''].filter(Boolean).join(' · ')}</p>`;
  };

  /* ---------- Hinweise aus den Daten ---------- */
  T.hints = function () {
    const t = D.today(),
      o = [],
      days = T.days(),
      acts = T.acts();
    // fehlender Tages-Check an Trainingstagen der letzten Woche
    const miss = [];
    for (let i = 0; i < 7; i++) {
      const d = D.add(t, -i),
        x = T.dayOf(d);
      if (x.rows.some(r => r.acts.length) || x.extra.some(a => !a.cm && a.sec > 1200)) {
        const c = days.get(d);
        if (!c || c.legs == null || c.sleep == null) miss.push(d);
      }
    }
    if (miss.length) o.push({ t: `Für ${miss.map(D.day).join(', ')} fehlen Beine und Schlaf.`, a: 'day', d: miss[0], b: 'Nachtragen' });
    let n = 0;
    for (let i = 1; i <= 6; i++) {
      const c = days.get(D.add(t, -i));
      if (c && c.legs >= 4) n++;
    }
    if (n >= 3)
      o.push({ t: `Beine an ${n} der letzten 6 Tage bei 4 oder höher. Kürze zuerst das nächste Beintraining um einen Satz je Übung.` });
    const by = {};
    for (const p of T.plans()) {
      if (p.date > t || !p.key) continue;
      const c = days.get(p.date),
        r = T.dayOf(p.date).rows.find(x => x.p.id === p.id);
      if (r && r.acts.length) (by[p.type] = by[p.type] || []).push((c && c.felt) || 0);
    }
    for (const k in by) {
      const l = by[k].slice(-2);
      if (l.length === 2 && l[0] === -1 && l[1] === -1)
        o.push({ t: `${T.TY[k]}: zweimal „deutlich leichter“. Nach deiner Regel gibt es +2 % Watt.` });
      else if (l[l.length - 1] === -1)
        o.push({ t: `${T.TY[k]} war zuletzt deutlich leichter als geplant. Beim nächsten Mal wieder so: +2 % Watt.` });
    }
    const hr = acts.filter(a => a.sport === 'ride' && a.hrq != null).slice(-6);
    if (hr.length >= 4) {
      const b = hr.filter(a => a.hrq < 85).length;
      if (b >= 3)
        o.push({
          t: `Der Brustgurt war in ${b} der letzten ${hr.length} Radeinheiten lückenhaft. Band anfeuchten, enger stellen oder tauschen.`
        });
    }
    if (T.host.hints) o.push(...T.host.hints());
    const f = T.formPct(T.loadAt(t));
    if (f < -30) o.push({ t: `Form bei ${nf(f)} %: hohe Ermüdung. Die nächste Schlüsseleinheit nur bei grüner Ampel fahren.` });
    return o;
  };

  /* ---------- Übersicht ---------- */
  // Einheit im Block „Heute“, bei einer ungeplanten ist p leer. Was man nur vorher wissen muss, fällt weg, sobald sie erledigt ist
  const heuteEinheit = function (p, acts) {
    const x = p || acts[0],
      st = p ? T.stateOf(p, acts, D.today()) : 'done',
      vor = st === 'planned',
      info = p ? [T.TY[p.type], meta(p, acts, st)] : [x.gt ? T.TY[x.art] : 'ungeplant', meta(x, acts, st), x.km ? nf(x.km, 1) + ' km' : ''];
    return `<article class="${x.sport}"><div class="uh"><span class="tile">${ic(x.sport)}</span><div><h3><button type="button" class="zu" data-a="day" data-d="${x.date}" data-id="${esc(x.id)}">${p ? T.keym(p) + esc(p.title) : esc(x.name || T.SP[x.sport])}${ic('right', 's')}</button></h3><p class="muted">${mitOrtTag(T.haupt(acts) || p, info.filter(Boolean).join(' · '))}</p></div>${T.badge(st, p && T.verdict(p, acts))}</div>${p ? T.mini(p, 160, 40).replace('class="mini"', 'class="mini" style="height:54px;margin-top:14px"') : ''}${vor && p.cond ? `<p class="cond">${ic('warn')}<span>${esc(p.cond)}</span></p>` : ''}${vor && p.struct ? `<p style="margin-top:12px">${esc(p.struct)}</p>` : ''}${vor && p.fuel ? `<p class="muted" style="margin-top:8px">Verpflegung: ${esc(p.fuel)}</p>` : ''}${vor && p.sport === 'gym' ? T.gymGeplant(p, true) : ''}</article>`;
  };
  // Heute und Tages-Check in einem Block. Ohne Einheit bleibt er klein und fragt nur nach Beinen und Schlaf
  const heute = function (t) {
    const x = T.dayOf(t),
      aus = r => T.stateOf(r.p, r.acts, t) === 'skipped',
      l = x.rows
        .filter(r => r.p.type !== 'ruhe' && !aus(r))
        .map(r => heuteEinheit(r.p, r.acts))
        .concat(x.extra.filter(a => !a.cm).map(a => heuteEinheit(null, [a]))),
      ev = evOn(t),
      voll = l.length > 0 || ev.some(e => !e.kind), // auch am Renntag zählen Magen und Verpflegung
      sonst = x.rows
        .filter(r => r.p.type === 'ruhe' || aus(r))
        .map(r => (aus(r) ? 'Fällt aus: ' + r.p.title : [r.p.title, r.p.struct].filter(Boolean).join(': ')));
    if (!l.length && !ev.length && !sonst.length) sonst.push('Frei, nichts geplant.');
    return `<div class="panel heute${voll ? '' : ' klein'}"><div class="two"><div><div class="head"><div><h2>Heute</h2><p class="muted">${esc(D.long(t).slice(0, -5))}</p></div><button type="button" class="btn q" data-a="day" data-d="${t}">Zum Tag</button></div>${T.evTag(t)}<div data-ampel="${t}">${T.ampelZeile(t)}</div>${l.join('')}${sonst.map(z => `<p class="sonst">${esc(z)}</p>`).join('')}</div>
  <div>${voll ? '<h3 style="margin-bottom:12px">Tages-Check</h3>' : ''}${T.checkForm(t, !voll)}</div></div></div>`;
  };
  // Kennzahl mit kleinem Verlauf, führt zum großen Diagramm unter „Fortschritt“ (ziel)
  const kennzahl = (id, name, wert, klein, ziel = id) =>
    `<button type="button" class="kz" data-a="kurve" data-z="${ziel}"><span>${name}</span><b class="num">${wert}</b><small>${klein}</small><i id="k-${id}"></i></button>`;
  const kurven = function (el, t) {
    const W = Array.from({ length: 12 }, (_, i) => D.add(D.mon(t), 7 * (i - 11))),
      tage = Array.from({ length: 29 }, (_, i) => D.add(t, 3 * (i - 28))),
      seit = (S.cfg.ftpHist || []).reduce((m, f) => (f.from < m ? f.from : m), t),
      zeig = (id, v, bars) => T.$('#k-' + id, el) && T.spark(T.$('#k-' + id, el), { v, bars, h: 36 });
    zeig(
      'c-ftp',
      tage.map(d => (d >= seit ? T.ftpAt(S.cfg, d, true) : null))
    );
    zeig(
      'c-fit',
      tage.map(d => (T.loadAt(d) || {}).c)
    );
    zeig(
      'c-form',
      tage.map(d => T.formPct(T.loadAt(d)))
    );
    zeig(
      'c-std',
      W.map(m => T.sum(Object.values(T.weekStat(m).ist), v => v)),
      1
    );
  };
  // Heute in der Mitte, drei Tage davor und danach. Zeigt, was zuletzt war und was als Nächstes kommt
  const rundum = function (t) {
    const p = T.plans().find(x => x.date > t && x.type !== 'ruhe' && T.stateOf(x, [], t) === 'planned'),
      dann = !p
        ? 'Danach ist nichts geplant. Leg im Kalender eine Einheit an oder bitte Claude um den nächsten Block.'
        : D.diff(t, p.date) > 3
          ? `Danach geht es am ${D.day(p.date)} weiter: ${p.title}`
          : '';
    return `<section class="band rund"><div class="head"><h2>Rund um heute</h2><button type="button" class="btn q" data-a="cal" data-m="woche" data-d="${t}">Zum Kalender</button></div>
  <div class="wk auto kurz">${Array.from({ length: 7 }, (_, i) => T.dayCard(D.add(t, i - 3), 1)).join('')}</div>${dann ? `<p class="muted" style="margin-top:14px">${esc(dann)}</p>` : ''}</section>`;
  };
  // Ein Bild für die Saison, beide mit Prognose: die Fitness oder die FTP (fm, leer ohne Test)
  const saison = function (t, fm) {
    const rad = T.an('ride') && T.loadAll('ride').length ? 'ride' : '',
      L = T.loadAt(t, rad);
    if (!L && !fm) return '';
    const ftp = !!fm && (T.ui.saison === 'ftp' || !L),
      x = ftp && T.ftpText(fm),
      wahl = [
        ['fit', 'Fitness'],
        ['ftp', 'FTP']
      ];
    return `<section class="hero saison"><div class="top"><div><h2>${ftp ? esc(x.titel) : `${rad ? 'Rad-Fitness' : 'Fitness'} ${nf(L.c)}${zuwachs(t, rad)}`}</h2>${ftp ? `<p class="sm">${esc(x.kurz)}</p>` : ''}</div>${
      fm && L
        ? `<div class="seg" role="group" aria-label="Diagramm">${wahl
            .map(([k, n]) => `<button type="button" data-a="saison" data-s="${k}" aria-pressed="${ftp === (k === 'ftp')}">${n}</button>`)
            .join('')}</div>`
        : ''
    }</div>${
      ftp
        ? `<div class="innen">${T.ftpLegende(fm)}<div class="plot" id="s-ftp"></div><button type="button" class="btn q" data-a="kurve" data-z="c-ftp">${ic('prog', 's')}Tests und Erklärung</button></div>`
        : '<div id="season"></div>'
    }</section>`;
  };
  // Leer, solange die Daten keine 4 Wochen zurückreichen
  const zuwachs = (t, nur) => {
    const a = T.loadAt(D.add(t, -28), nur),
      b = T.loadAt(t, nur);
    return a && D.diff(a.d, t) === 28 ? `, ${b.c >= a.c ? '+' : '−'}${nf(Math.abs(b.c - a.c))} in 4 Wochen` : '';
  };
  T.viewStart = function (el) {
    const t = D.today(),
      c = S.cfg,
      rad = T.an('ride'),
      ev = T.events().filter(e => !e.done && !e.kind && (e.to || e.date) >= t),
      A = ev.find(e => e.prio === 'A') || ev[0],
      n = A ? Math.max(0, D.diff(t, A.date)) : 0,
      L = T.loadAt(t),
      w = T.weekStat(D.mon(t)),
      std = o => T.sum(Object.values(o), v => v),
      fm = rad && T.ftpModell(),
      x = fm && T.ftpText(fm);
    el.innerHTML = `<section class="hero kopfz"><div class="top"><div><h1>${A ? (n === 0 ? `Heute: ${esc(A.name)}` : `Noch ${n} ${n === 1 ? 'Tag' : 'Tage'} bis ${esc(A.bis || A.name)}`) : 'Dein Training'}</h1>${x && A && x.ziel === A.date ? `<p>FTP indoor bis dahin: etwa ${x.spanne}</p>` : ''}</div>
  <div class="kzs">${rad ? kennzahl('c-ftp', 'FTP indoor', nf(T.ftpAt(c, t, true)) + ' W', `outdoor ${nf(T.ftpAt(c, t, false))}\u00a0W`) : ''}${kennzahl('c-fit', 'Fitness', L ? nf(L.c) : '–', L ? zuwachs(t).slice(2) : '')}${kennzahl('c-form', 'Form', T.formZahl(L), L ? T.formText(T.formPct(L)) : '', 'c-fit')}${kennzahl('c-std', 'Woche', hh(std(w.ist)), std(w.soll) ? `von ${hh(std(w.soll))}`.replace(/ /g, '\u00a0') : 'nichts geplant')}</div></div></section>
  <section class="band">${heute(t)}</section>
  ${rundum(t)}
  ${saison(t, fm)}`;
    T.season(T.$('#season', el));
    T.ftpBild(T.$('#s-ftp', el), 280);
    kurven(el, t);
  };
  T.ACT.saison = b => T.go({ saison: b.dataset.s }, true);
  T.ACT.kurve = b => {
    T.go({ view: 'fortschritt', sport: b.dataset.z === 'c-ftp' ? 'ride' : 'alle' });
    const f = T.$('#' + b.dataset.z);
    if (f) f.closest('figure').scrollIntoView({ block: 'start' });
  };

  /* ---------- Kalender ---------- */
  T.viewCal = function (el) {
    const u = T.ui,
      m = u.mode,
      d = u.date;
    if (m === 'tag') return u.einheit ? T.viewEinheit(el) : T.viewDay(el);
    const mon = D.mon(d),
      f = D.first(d),
      wk = T.weekOf(T.blocks(), mon),
      title =
        m === 'woche'
          ? `${D.short(mon)} – ${D.short(D.add(mon, 6))} ${D.add(mon, 6).slice(0, 4)}`
          : `${D.ML[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
    el.innerHTML = `<section class="band"><div class="wrap">${T.calBar(title, m === 'woche' && wk ? `${wk.b.name}, Woche ${wk.i + 1} von ${wk.n}${wk.w ? ': ' + wk.w.t : ''}` : '')}${m === 'woche' ? `<div class="wk auto">${Array.from({ length: 7 }, (_, i) => T.dayCard(D.add(mon, i))).join('')}</div><div class="stand7"><h2 style="margin-bottom:14px">Soll und Ist</h2>${T.weekMeters(mon)}</div>` : T.monthGrid(f)}</div></section>`;
  };
  T.calBar = (title, sub) => {
    const m = T.ui.mode;
    return `<div><div class="head" style="align-items:center"><div class="row"><button type="button" class="ib" data-a="nav" data-n="-1" aria-label="Zurück">${ic('left')}</button><button type="button" class="ib" data-a="nav" data-n="1" aria-label="Weiter">${ic('right')}</button><button type="button" class="btn q" data-a="nav" data-n="0">Heute</button></div><div class="row"><div class="seg" role="group" aria-label="Ansicht">${[
      ['tag', 'Tag'],
      ['woche', 'Woche'],
      ['monat', 'Monat']
    ]
      .map(([k, n]) => `<button type="button" data-a="cal" data-m="${k}" aria-pressed="${m === k}">${n}</button>`)
      .join(
        ''
      )}</div><button type="button" class="btn pri" data-a="new" data-d="${T.ui.date}">${ic('plus', 's')}Einheit</button></div></div><h1 style="font-size:clamp(26px,3.6vw,38px)">${esc(title)}</h1>${sub ? `<p class="muted" style="margin-top:4px">${esc(sub)}</p>` : ''}</div>`;
  };
  T.monthGrid = function (f) {
    const t = D.today(),
      a = D.mon(f),
      last = D.add(D.addM(f, 1), -1),
      n = Math.ceil((D.diff(a, last) + 1) / 7);
    let h = D.WD.map(x => `<div class="wh">${x}</div>`).join('') + '<div class="wh w">Woche</div>';
    for (let w = 0; w < n; w++) {
      for (let i = 0; i < 7; i++) {
        const d = D.add(a, w * 7 + i),
          x = T.dayOf(d);
        h += `<div class="mc${d.slice(0, 7) !== f.slice(0, 7) ? ' out' : ''}${d === t ? ' today' : ''}" data-drop="${d}"><button type="button" class="dn" data-a="day" data-d="${d}" aria-label="${esc(D.long(d))}">${+d.slice(8)}</button>${evOn(
          d
        )
          .map(e => `<div class="pill race">${ic('flag')}<span>${esc(e.name)}</span></div>`)
          .join('')}${x.rows
          .map(r => {
            const st = T.stateOf(r.p, r.acts, t);
            return `<button type="button" class="pill ${r.p.sport} ${st}" data-a="day" data-d="${d}" data-id="${esc(r.p.id)}"${st === 'planned' ? ' draggable="true"' : ''} title="${esc([r.p.title, T.ort(T.haupt(r.acts) || r.p)].filter(Boolean).join(', '))}">${ic(r.p.sport)}<span>${esc(r.p.title)}</span>${T.ortTag(T.haupt(r.acts) || r.p, 1)}</button>`;
          })
          .join('')}${x.extra
          .filter(a => !a.cm)
          .map(
            a =>
              `<button type="button" class="pill ${a.sport} ${a.gt ? 'done' : 'extra'}" data-a="day" data-d="${d}" data-id="${esc(a.id)}" title="${esc([a.name, T.ort(a)].filter(Boolean).join(', '))}">${ic(a.sport)}<span>${esc(a.name)}</span>${T.ortTag(a, 1)}</button>`
          )
          .join('')}</div>`;
      }
      const m = D.add(a, w * 7),
        s = T.weekStat(m),
        bl = T.weekOf(T.blocks(), m),
        ist = T.sum(Object.values(s.ist), x => x),
        soll = T.sum(Object.values(s.soll), x => x);
      h += `<div class="ws"><b>${hh(m <= t ? ist : soll || (bl && bl.w ? bl.w.h * 3600 : 0))}</b>${m <= t && soll ? 'von ' + hh(soll) : soll ? 'geplant' : bl && bl.w ? 'Rad, Blockziel' : ''}<br>${s.tI || s.tS ? nf(m <= t ? s.tI : s.tS) + ' TSS' : ''}${bl && bl.w ? `<br><span class="muted">${esc(bl.b.name)}</span>` : ''}</div>`;
    }
    const sp = T.SPORT.filter(T.an);
    return `<div class="mo">${h}</div>${T.legend([...sp.map(s => [`var(--${s})`, T.SP[s]]), ['var(--ink)', 'Rennen']])}${T.mehr(`Gefüllt: erledigt. Hell: geplant. Durchgestrichen: ausgefallen. Umrandet: ungeplant. ${T.an('ride') ? 'Haus: Rad indoor. Sonne: Rad outdoor. ' : ''}Geplante Einheiten kannst du am Computer auf einen anderen Tag ziehen.`)}`;
  };
})();
