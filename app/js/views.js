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
  const meta = (p, acts, st) => {
    const s = acts.length ? T.sum(acts, a => a.sec) : p.dur,
      t = acts.length ? T.sum(acts, a => a.tss) : p.tss;
    return [s ? hm(s) : '', t && p.sport !== 'gym' ? nf(t) + ' TSS' : ''].filter(Boolean).join(' · ') || (st === 'done' ? 'erledigt' : '');
  };
  T.keym = p => (p.key ? `<span class="keym" title="Schlüsseleinheit">${ic('key')}</span>` : '');
  const wann = x => (x ? `<span class="w">${esc(x)}</span>` : '');
  T.ses = function (r, o = {}) {
    // Einheit als Karte, mit o.wann steht der Tag darin
    const { p, acts } = r,
      st = T.stateOf(p, acts, D.today());
    return `<button type="button" class="ses ${p.sport} ${st}" data-a="day" data-d="${p.date}" data-id="${esc(p.id)}"${st === 'planned' && o.drag ? ' draggable="true"' : ''}><span class="tile">${ic(p.sport)}</span>${wann(o.wann)}<span class="t">${T.keym(p)}${esc(p.title)}</span><span class="d">${esc(meta(p, acts, st))}</span>${T.badge(st, T.verdict(p, acts))}${o.mini !== false && p.sport !== 'gym' && st !== 'skipped' && st !== 'missed' ? T.mini(p) : ''}</button>`;
  };
  // Ohne geplante Einheit im Kalender. Ein Training aus dem Trainingsplan (gt) ist deshalb nicht ungeplant
  T.xtra = (a, o = {}) =>
    `<button type="button" class="ses ${a.sport} ${a.gt ? 'done' : 'extra'}" data-a="day" data-d="${a.date}" data-id="${esc(a.id)}"><span class="tile">${ic(a.sport)}</span>${wann(o.wann)}<span class="t">${esc(a.name || T.SP[a.sport])}</span><span class="d">${esc([hm(a.sec), a.km ? nf(a.km, 1) + ' km' : '', a.gt ? '' : 'ungeplant'].filter(Boolean).join(' · '))}</span>${a.gt ? T.badge('done') : ''}</button>`;
  const evOn = d => T.events().filter(e => e.date <= d && (e.to || e.date) >= d);
  T.evTag = d =>
    evOn(d)
      .map(
        e =>
          `<div class="cond" style="margin:0 0 18px;background:var(--sky)">${ic('flag')}<span>${esc(e.name)}${e.dist ? ': ' + esc(e.dist) : ''}. ${esc(e.goal || e.res || e.info || '')}</span></div>`
      )
      .join('');
  T.dayCard = function (d, o = {}) {
    // Tag in der Woche
    const x = T.dayOf(d),
      t = D.today(),
      ck = T.days().get(d),
      al = x.extra.filter(a => a.cm),
      ex = x.extra.filter(a => !a.cm),
      ld = T.sum(T.actsBy().get(d) || [], T.tssVon);
    const c = ck
      ? [
          ck.legs ? 'Beine ' + nf(ck.legs) : '',
          ck.sleep ? 'Schlaf ' + nf(ck.sleep, ck.sleep % 1 ? 1 : 0) + ' h' : '',
          ck.stomach ? 'Magen ' + ck.stomach : ''
        ]
          .filter(Boolean)
          .join(' · ')
      : '';
    return `<div class="dayc${d === t ? ' today' : ''}" data-drop="${d}"><button type="button" class="dh" data-a="day" data-d="${d}">${esc(D.day(d))}<span>${d === t ? 'heute' : ld ? nf(ld) + ' TSS' : ''}</span></button><div class="dcs">${evOn(
      d
    )
      .map(e => `<div class="pill race">${ic('flag')}<span>${esc(e.name)}</span></div>`)
      .join(
        ''
      )}${x.rows.map(r => T.ses(r, { drag: 1, mini: o.mini })).join('')}${ex.map(a => T.xtra(a)).join('')}${!x.rows.length && !ex.length && !evOn(d).length ? '<p class="ck">frei</p>' : ''}${al.length ? `<p class="ck">Alltag: ${hm(T.sum(al, a => a.sec))} Rad</p>` : ''}${c ? `<p class="ck">${esc(c)}</p>` : ''}</div></div>`;
  };
  T.weekMeters = function (m) {
    // Soll/Ist der Woche
    const w = T.weekStat(m),
      sp = [...T.SPORT, 'other'].filter(s => w.soll[s] || w.ist[s]),
      past = m <= D.today();
    const bl = T.weekOf(T.blocks(), m),
      max = Math.max(1, ...sp.map(s => Math.max(w.soll[s] || 0, w.ist[s] || 0)));
    const tot = w.lmh.reduce((a, b) => a + b, 0) || w.sl.reduce((a, b) => a + b, 0),
      q = w.lmh.reduce((a, b) => a + b, 0) ? w.lmh : w.sl;
    return `<div class="meters">${
      sp
        .map(s => {
          const a = w.ist[s] || 0,
            b = w.soll[s] || 0;
          return `<div class="meter ${s}"><span class="b">${T.SP[s]}</span><span class="bar" style="width:${Math.max(6, (Math.max(a, b) / max) * 100)}%"><i style="width:${Math.min(100, (a / Math.max(a, b, 1)) * 100)}%"></i></span><span class="num">${past ? hh(a) + (b ? ` von ${hh(b)}` : '') : hh(b)}</span></div>`;
        })
        .join('') || '<p class="muted">Noch nichts geplant.</p>'
    }</div>
  <p class="muted sm" style="margin-top:10px">${[w.ses ? (past ? `${w.d} von ${w.ses} geplanten Einheiten erledigt` : `${w.ses} Einheiten geplant`) : '', past ? `Belastung ${nf(w.tI)}${w.tS ? ' von ' + nf(w.tS) : ''} TSS` : w.tS ? `Belastung ${nf(w.tS)} TSS` : '', tot ? `Rad: ${nf((q[0] / tot) * 100)} % locker, ${nf((q[1] / tot) * 100)} % mittel, ${nf((q[2] / tot) * 100)} % hart` : '', bl && bl.w && !w.ses && bl.w.h ? `Blockziel ~${nf(bl.w.h, bl.w.h % 1 ? 1 : 0)} h Rad` : ''].filter(Boolean).join(' · ')}</p>`;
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
      info = p
        ? [T.TY[p.type], meta(p, acts, st), p.sport === 'ride' ? (p.in === 0 ? 'draußen' : 'indoor') : '']
        : [x.gt ? T.TY[x.art] : 'ungeplant', meta(x, acts, st), x.km ? nf(x.km, 1) + ' km' : ''];
    return `<article class="${x.sport}"><div class="uh"><span class="tile">${ic(x.sport)}</span><div><h3><button type="button" class="zu" data-a="day" data-d="${x.date}" data-id="${esc(x.id)}">${p ? T.keym(p) + esc(p.title) : esc(x.name || T.SP[x.sport])}${ic('right', 's')}</button></h3><p class="muted">${esc(info.filter(Boolean).join(' · '))}</p></div>${T.badge(st, p && T.verdict(p, acts))}</div>${p ? T.mini(p, 160, 40).replace('class="mini"', 'class="mini" style="height:54px;margin-top:14px"') : ''}${vor && p.cond ? `<p class="cond">${ic('warn')}<span>${esc(p.cond)}</span></p>` : ''}${vor && p.struct ? `<p style="margin-top:12px">${esc(p.struct)}</p>` : ''}${vor && p.fuel ? `<p class="muted" style="margin-top:8px">Verpflegung: ${esc(p.fuel)}</p>` : ''}${vor && p.sport === 'gym' ? T.gymGeplant(p, true) : ''}</article>`;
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
  // Die letzten n erledigten Einheiten vor heute, die neueste zuerst
  const zuletzt = function (t, n) {
    const o = [],
      ab = (T.acts()[0] || { date: t }).date;
    for (let d = D.add(t, -1); d >= ab && o.length < n; d = D.add(d, -1)) {
      const x = T.dayOf(d),
        w = { wann: wieWeit(t, d) };
      o.push(
        ...x.rows
          .filter(r => T.stateOf(r.p, r.acts, t) === 'done')
          .map(r => [(r.acts[0] || {}).start || '', T.ses(r, w)])
          .concat(x.extra.filter(a => !a.cm).map(a => [a.start || '', T.xtra(a, w)]))
          .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      );
    }
    return o.slice(0, n).map(z => z[1]);
  };
  const naechste = (t, n) =>
    T.plans()
      .filter(p => p.date > t && p.type !== 'ruhe' && T.stateOf(p, [], t) === 'planned')
      .slice(0, n)
      .map(p => T.ses({ p, acts: [] }, { wann: wieWeit(t, p.date) }));
  const wieWeit = (t, d) => ({ '-1': 'Gestern', 1: 'Morgen' })[D.diff(t, d)] || D.day(d);
  // Kennzahl mit kleinem Verlauf, führt zum großen Diagramm unter „Fortschritt“
  const kennzahl = (id, name, wert, klein) =>
    `<button type="button" class="kz" data-a="kurve" data-z="${id}"><span>${name}</span><b class="num">${wert}</b><small>${klein}</small><i id="k-${id}"></i></button>`;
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
      tage.map(d => (T.loadAt(d) ? T.formPct(T.loadAt(d)) : null))
    );
    zeig(
      'c-vol',
      W.map(m => T.weekStat(m).ist.ride || 0),
      1
    );
  };
  // Heute in der Mitte, drei Tage davor und danach. Säulen: gemacht, der Strich zeigt das Geplante
  const woche = function (t) {
    const ab = D.add(t, -3),
      tage = Array.from({ length: 7 }, (_, i) => {
        const d = D.add(ab, i),
          x = T.dayOf(d),
          l = x.rows
            .filter(r => r.p.type !== 'ruhe' && T.stateOf(r.p, r.acts, t) !== 'skipped')
            .map(r => ({ sport: r.p.sport, soll: r.p.dur || 0, ist: T.sum(r.acts, a => a.sec), n: r.p.title }))
            .concat(x.extra.filter(a => !a.cm).map(a => ({ sport: a.sport, soll: 0, ist: a.sec, n: a.name || T.SP[a.sport] })));
        return { d, l, ist: T.sum(l, e => e.ist), soll: T.sum(l, e => e.soll) };
      }),
      max = Math.max(3600, ...tage.flatMap(x => [x.ist, x.soll])),
      pz = v => ((v / max) * 100).toFixed(1) + '%';
    return `<section class="band" style="background:var(--soft)"><div class="head"><h2>Rund um heute</h2><button type="button" class="btn q" data-a="cal" data-m="woche" data-d="${t}">Zum Kalender</button></div>
  <div class="wbar">${tage
    .map(({ d, l, ist, soll }) => {
      const da = ist || soll;
      return `<button type="button" data-a="day" data-d="${d}"${d === t ? ' class="heut"' : ''} aria-label="${esc(`${D.day(d)}: ${l.map(e => e.n).join(', ') || 'frei'}${da ? `, ${hm(da)} ${ist ? 'gemacht' : 'geplant'}` : ''}`)}"><span class="s"><small class="num" style="bottom:${pz(Math.max(ist, soll))}">${da ? hh(da) : ''}</small><span class="${ist ? 'ist' : 'ist leer'}" style="height:${pz(ist)}">${l
        .filter(e => e.ist)
        .map(e => `<i class="${e.sport}" style="flex-grow:${Math.round(e.ist)}"></i>`)
        .join(
          ''
        )}</span>${soll ? `<span class="soll" style="height:${pz(soll)}"></span>` : ''}</span><span class="sy">${[...new Set(l.map(e => e.sport))].map(k => `<span class="${k}">${ic(k)}</span>`).join('')}</span><b>${d === t ? 'Heute' : D.WD[D.dow(d)]}<small>${esc(D.short(d))}</small></b></button>`;
    })
    .join('')}</div>
  <p class="muted sm" style="margin-top:12px">Säule: gemacht · Strich: geplant</p></section>`;
  };
  const termin = (e, t) => {
    const n = D.diff(t, e.date),
      mehr = [e.dist, e.goal && 'Ziel: ' + e.goal, !e.goal || e.kind ? e.info : ''].filter(Boolean).map(esc).join('<br>'),
      zeile = `<span><b>${esc(e.name)}</b><small>${[`${e.tent ? 'voraussichtlich ' : ''}${D.mid(e.date)}`, /[ABC]/.test(e.prio) ? e.prio + '-Rennen' : ''].filter(Boolean).map(esc).join(' · ')}</small></span><span class="in num">${n > 0 ? `<b>${n}</b> ${n === 1 ? 'Tag' : 'Tage'}` : '<b>jetzt</b>'}</span>`;
    return `<li>${mehr ? `<details><summary>${zeile}</summary><p>${mehr}</p></details>` : `<div class="ohne">${zeile}</div>`}</li>`;
  };
  T.viewStart = function (el) {
    const t = D.today(),
      c = S.cfg,
      ev = T.events().filter(e => !e.done && !e.kind && (e.to || e.date) >= t),
      A = ev.find(e => e.prio === 'A') || ev[0],
      n = A ? Math.max(0, D.diff(t, A.date)) : 0,
      L = T.loadAt(t),
      L4 = T.loadAt(D.add(t, -28)),
      fp = T.formPct(L),
      ft = T.ftpAt(c, t, true),
      w = T.weekStat(D.mon(t)),
      termine = T.events().filter(e => !e.done && (e.to || e.date) >= t),
      co = [...S.coach.values()].filter(x => x.art === 'stand').sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    el.innerHTML = `<section class="hero"><div class="top"><div><h1>${A ? (n === 0 ? `Heute: ${esc(A.name)}` : `Noch ${n} ${n === 1 ? 'Tag' : 'Tage'} bis ${esc(A.bis || A.name)}`) : 'Dein Training'}</h1></div>
  <div class="kzs">${T.an('ride') ? kennzahl('c-ftp', 'FTP', nf(ft) + ' W', nf(ft / c.kg, 2) + ' W/kg') : ''}${kennzahl('c-fit', 'Fitness', L ? nf(L.c) : '–', L && L4 ? `${L.c >= L4.c ? '+' : '−'}${nf(Math.abs(L.c - L4.c))} in 4 Wochen` : '')}${kennzahl('c-form', 'Form', `${fp > 0 ? '+' : fp < 0 ? '−' : ''}${nf(Math.abs(fp))} %`, T.formText(fp))}${T.an('ride') ? kennzahl('c-vol', 'Rad diese Woche', hh(w.ist.ride || 0), w.soll.ride ? `von ${hh(w.soll.ride)}` : 'nichts geplant') : ''}</div></div>${L ? `<h2 class="sh">${T.an('ride') && T.loadAll('ride').length ? 'Rad-Fitness' : 'Fitness'}</h2>` : ''}<div id="season"></div><div id="phasen"></div></section>
  <section class="band"><div class="wrap">${heute(t)}
  ${co ? `<details class="panel hinw"><summary><span>${esc(co.titel)}<small>Hinweis vom ${esc(D.short(co.date))}</small></span></summary><p>${T.br(co.text)}</p></details>` : ''}
  <div class="paar"><div><h2>Zuletzt</h2>${zuletzt(t, 3).join('') || '<p class="muted">Noch keine Einheit.</p>'}</div><div><h2>Als Nächstes</h2>${naechste(t, 3).join('') || '<p class="muted">Nichts geplant. Leg im Kalender eine Einheit an oder bitte Claude um den nächsten Block.</p>'}</div></div></div></section>
  ${woche(t)}
  ${termine.length ? `<section class="band"><h2 style="margin-bottom:12px">Rennen und Termine</h2><ul class="evl">${termine.map(e => termin(e, t)).join('')}</ul></section>` : ''}`;
    T.season(T.$('#season', el));
    if (T.an('ride')) T.phasen(T.$('#phasen', el), T.$('#season', el)); // die Phasen planen Radstunden
    kurven(el, t);
  };
  T.ACT.kurve = b => {
    T.go({ view: 'fortschritt', sport: ['c-fit', 'c-form'].includes(b.dataset.z) ? 'alle' : 'ride' });
    const f = T.$('#' + b.dataset.z);
    if (f) f.closest('figure').scrollIntoView({ block: 'start' });
  };

  /* ---------- Kalender ---------- */
  T.viewCal = function (el) {
    const u = T.ui,
      m = u.mode,
      d = u.date,
      t = D.today();
    if (m === 'tag') return u.einheit ? T.viewEinheit(el) : T.viewDay(el);
    const mon = D.mon(d),
      f = D.first(d),
      wk = T.weekOf(T.blocks(), mon),
      title =
        m === 'woche'
          ? `${D.short(mon)} – ${D.short(D.add(mon, 6))} ${D.add(mon, 6).slice(0, 4)}`
          : `${D.ML[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
    el.innerHTML = `<section class="band"><div class="wrap">${T.calBar(title, m === 'woche' && wk ? `${wk.b.name}, Woche ${wk.i + 1} von ${wk.n}${wk.w ? ': ' + wk.w.t : ''}` : '')}${m === 'woche' ? `<div class="wk auto">${Array.from({ length: 7 }, (_, i) => T.dayCard(D.add(mon, i))).join('')}</div><div class="two"><div><h2 style="margin-bottom:14px">Soll und Ist</h2>${T.weekMeters(mon)}</div><div>${wk ? `<h2 style="margin-bottom:10px">Ziel des Blocks</h2><p>${esc(wk.b.goal)}</p>` : ''}</div></div>` : T.monthGrid(f)}</div></section>`;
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
            return `<button type="button" class="pill ${r.p.sport} ${st}" data-a="day" data-d="${d}" data-id="${esc(r.p.id)}"${st === 'planned' ? ' draggable="true"' : ''} title="${esc(r.p.title)}">${ic(r.p.sport)}<span>${esc(r.p.title)}</span></button>`;
          })
          .join('')}${x.extra
          .filter(a => !a.cm)
          .map(
            a =>
              `<button type="button" class="pill ${a.sport} ${a.gt ? 'done' : 'extra'}" data-a="day" data-d="${d}" data-id="${esc(a.id)}" title="${esc(a.name)}">${ic(a.sport)}<span>${esc(a.name)}</span></button>`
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
    return `<div class="mo">${h}</div>${T.legend([...sp.map(s => [`var(--${s})`, T.SP[s]]), ['var(--ink)', 'Rennen']])}<p class="muted sm">Gefüllt: erledigt. Hell: geplant. Durchgestrichen: ausgefallen. Umrandet: ungeplant. Geplante Einheiten kannst du am Computer auf einen anderen Tag ziehen.</p>`;
  };
})();
