/* Trainingsplan: Phasen, Wochen mit ihren Einheiten, Kraftplan, Rennen, Zonen und Regeln.
   Hier steht alles, was geplant ist. Was gemacht wurde, zeigen Kalender und „Fortschritt“ */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    K = T.K,
    S = T.S,
    esc = T.esc,
    ic = T.ic,
    nf = T.nf,
    hh = T.hh;
  const std = w => Math.max(0, +(w && w.h) || 0), // geplante Radstunden einer Woche
    wo = b => (Array.isArray(b.weeks) ? b.weeks : []).filter(w => w && D.ok(w.from)),
    rennen = (von, bis) => T.events().filter(e => !e.kind && e.date >= von && e.date <= bis),
    offen = t => T.plans().filter(p => p.date >= t && p.type !== 'ruhe' && T.stateOf(p, T.dayOf(p.date).rows.find(r => r.p.id === p.id)?.acts || [], t) === 'planned'); // prettier-ignore

  /* ---------- Phasen ---------- */
  // Je Phase eine Karte mit den geplanten Radstunden jeder Woche. Antippen zeigt ihre Wochen darunter
  const phasen = function (B, wahl, t) {
    const max = Math.max(1, ...B.flatMap(b => wo(b).map(std)));
    return `<div id="phasen"><h2>Trainingsphasen</h2><ol>${B.map(b => {
      const r = rennen(b.from, b.to).filter(e => /[AB]/.test(e.prio)),
        jetzt = b.from <= t && t <= b.to;
      return `<li style="flex-grow:${Math.max(2, wo(b).length)}"><button type="button" class="ph${b.to < t ? ' war' : jetzt ? ' jetzt' : ''}" data-a="phase" data-id="${esc(b.id)}" aria-pressed="${b === wahl}"${jetzt ? ' aria-current="step"' : ''}><b>${esc(b.k || b.name)}</b><small>ab ${esc(D.short(b.from))}</small><span class="wo" aria-hidden="true">${wo(
        b
      )
        .map(
          w =>
            `<i${D.add(w.from, 6) < t ? ' class="war"' : w.from <= t ? ' class="jetzt"' : ''} style="height:${((std(w) / max) * 100).toFixed(0)}%"></i>`
        )
        .join(
          ''
        )}</span>${r.length ? `<span class="ziel" title="${esc(r.map(e => e.name).join(', '))}">${ic('flag')}</span>` : ''}</button></li>`;
    }).join('')}</ol></div>`;
  };
  const phase = function (b, t) {
    const h = wo(b).map(std).filter(Boolean),
      r = rennen(b.from, b.to),
      n = [...new Set([Math.min(...h), Math.max(...h)])].map(v => nf(v, v % 1 ? 1 : 0)).join(' bis ');
    return `<div id="phinfo"><h2>${esc(b.name)}</h2><p class="muted">${esc(
      [`${D.short(b.from)} bis ${D.short(b.to)}`, h.length ? `${n} h Rad je Woche` : '', ...r.map(e => e.name)].filter(Boolean).join(' · ')
    )}</p>${b.goal ? `<p style="margin-top:8px">${esc(b.goal)}</p>` : ''}${b.to < t && b.sum ? `<button type="button" class="btn q" data-a="rueckblick" data-id="${esc(b.id)}" style="margin-top:12px">${ic('ana', 's')}Rückblick</button>` : ''}</div>`;
  };

  /* ---------- Wochen ---------- */
  // Eine Woche ab Montag m. b: Phase, zu der sie gehört. Ohne geplante Einheiten bleibt nur das Ziel der Phase
  const woche = function (m, b, t, auf) {
    const bis = D.add(m, 6),
      z = b && wo(b).find(w => w.from >= m && w.from <= bis),
      w = T.weekStat(m),
      laeuft = m <= t,
      zeilen = Array.from({ length: 7 }, (_, i) => D.add(m, i)).flatMap(d => T.dayOf(d).rows),
      sport = T.SPORT.filter(s => T.an(s) && (w.soll[s] || (laeuft && w.ist[s]))).map(
        s => `${T.SP[s]} ${laeuft ? hh(w.ist[s] || 0) + (w.soll[s] ? ` von ${hh(w.soll[s])}` : '') : hh(w.soll[s])}`
      ),
      ses = zeilen.filter(r => r.p.type !== 'ruhe').length, // auch Ausgefallenes, wie bei den Stunden
      n = nf(ses) + (ses === 1 ? ' Einheit' : ' Einheiten'),
      titel = [z && z.t, ...rennen(m, bis).map(e => e.name)].filter(Boolean).join(' · '),
      kopf = `<span class="wt"><b>${esc(D.short(m))} – ${esc(D.short(bis))}${m <= t && t <= bis ? '<span class="dran">diese Woche</span>' : ''}</b>${titel ? `<span>${esc(titel)}</span>` : ''}<small>${
        sport.length ? sport.join(' · ') : std(z) && T.an('ride') ? `etwa ${nf(std(z), std(z) % 1 ? 1 : 0)} h Rad` : ''
      }</small></span><span class="wn">${ses ? (laeuft ? `${nf(w.d)} von ${n}` : n) : laeuft ? '' : 'noch offen'}</span>`;
    return zeilen.length
      ? `<details class="pwo"${auf ? ' open' : ''}><summary>${kopf}</summary><div class="list">${zeilen
          .map(r => T.ses(r, { wann: D.day(r.p.date) }))
          .join('')}</div></details>`
      : `<div class="pwo ohne">${kopf}</div>`;
  };
  // Montage von … bis, höchstens ein Jahr: Ein Tippfehler im Datum darf die Seite nicht aufhalten
  const montage = function (von, bis) {
    const l = [];
    for (let m = D.mon(von); m <= bis && l.length < 53; m = D.add(m, 7)) l.push(m);
    return l;
  };

  /* ---------- Was sonst zum Plan gehört ---------- */
  const kraft = function () {
    const l = T.gymPlans(),
      a = T.gymAktiv();
    if (!l.length)
      return `<div class="panel"><h2>Kraftplan</h2><p style="margin:8px 0 14px">Noch keiner angelegt.</p><button type="button" class="btn" data-a="gneu">${ic('plus', 's')}Plan anlegen</button></div>`;
    return `<div class="panel"><h2 style="margin-bottom:12px">Kraftplan</h2>${T.gymPlaene(l, a)}${
      a && a.tage.length
        ? `<div style="margin-top:14px">${a.tage
            .map(
              t =>
                `<details class="ktag"><summary><span>${esc(t.name)}<small>${T.umfang(t)}</small></span></summary><ul class="ueb">${t.ex
                  .map(
                    e => `<li><b>${esc(e.n)}</b><span class="num">${K.ziel(e)}</span>${e.info ? `<small>${esc(e.info)}</small>` : ''}</li>`
                  )
                  .join('')}</ul></details>`
            )
            .join('')}</div>`
        : ''
    }</div>`;
  };
  const termin = (e, t) => {
    const n = D.diff(t, e.date),
      mehr = [e.dist, e.goal && 'Ziel: ' + e.goal, !e.goal || e.kind ? e.info : ''].filter(Boolean).map(esc).join('<br>'),
      zeile = `<span><b>${esc(e.name)}</b><small>${[`${e.tent ? 'voraussichtlich ' : ''}${D.mid(e.date)}`, /[ABC]/.test(e.prio) ? e.prio + '-Rennen' : ''].filter(Boolean).map(esc).join(' · ')}</small></span><span class="in num">${n > 0 ? `<b>${n}</b> ${n === 1 ? 'Tag' : 'Tage'}` : '<b>jetzt</b>'}</span>`;
    return `<li>${mehr ? `<details><summary>${zeile}</summary><p>${mehr}</p></details>` : `<div class="ohne">${zeile}</div>`}</li>`;
  };
  const zonen = function (c, t) {
    const fi = T.ftpAt(c, t, true),
      fo = T.ftpAt(c, t, false);
    return `<details class="panel hinw"><summary><span>Zonen<small>FTP ${nf(fi)} W am Trainer, ${nf(fo)} W draußen</small></span></summary>${T.table(
      ['Zone', '% FTP', 'Trainer', 'Draußen', 'Puls'],
      c.zonen.map(z => [
        `${z[0]} ${z[1]}`,
        ...[100, fi, fo].map(f =>
          z[3] ? `${z[2] ? Math.round((z[2] * f) / 100) + '–' : '≤ '}${Math.round((z[3] * f) / 100)}` : `ab ${Math.round((z[2] * f) / 100)}`
        ),
        z[4]
      ]),
      'nw'
    )}</details>`;
  };

  /* ---------- Seite ---------- */
  T.viewPlan = function (el) {
    const t = D.today(),
      c = S.cfg,
      B = T.an('ride') ? T.blocks() : [], // die Phasen planen Radstunden
      naechste = (offen(t)[0] || {}).date,
      // Am Ende einer Woche zählt schon die nächste, wenn dort die nächste Einheit steht
      ab = naechste && D.diff(t, naechste) <= 7 ? naechste : t,
      b = B.find(x => x.id === T.ui.phase) || B.find(x => x.from <= ab && ab <= x.to) || B.find(x => x.from > ab) || B[B.length - 1],
      letzte = T.plans().reduce((m, p) => (p.date > m ? p.date : m), t),
      W = b ? montage(b.from, b.to) : letzte > t || T.plansBy().has(t) ? montage(t, letzte) : [],
      co = [...S.coach.values()].filter(x => x.art === 'stand').sort((x, y) => (x.date < y.date ? 1 : -1))[0],
      termine = T.events().filter(e => !e.done && (e.to || e.date) >= t),
      alt = T.$('#phasen ol', el),
      links = alt && alt.scrollLeft;
    el.innerHTML = `<section class="hero"><div class="top"><div><h1>Trainingsplan</h1></div></div>${B.length ? phasen(B, b, t) : '<div id="phasen"></div>'}</section>
  <section class="band"><div class="two plan"><div class="wrap">${
    co
      ? `<details class="panel hinw"><summary><span>${esc(co.titel)}<small>Hinweis vom ${esc(D.short(co.date))}</small></span></summary><p>${T.br(co.text)}</p></details>`
      : ''
  }<div>${b ? phase(b, t) : '<h2>Nächste Wochen</h2>'}<div class="wochen">${
    W.map(m => woche(m, b, t, m === D.mon(ab))).join('') ||
    '<p class="muted">Nichts geplant. Leg im Kalender eine Einheit an oder bitte Claude um den nächsten Block.</p>'
  }</div></div></div>
  <div class="wrap">${termine.length ? `<div class="panel"><h2 style="margin-bottom:12px">Rennen und Termine</h2><ul class="evl">${termine.map(e => termin(e, t)).join('')}</ul></div>` : ''}${T.an('gym') ? kraft() : ''}${(c.zonen || []).length ? zonen(c, t) : ''}${
    (c.regeln || []).length
      ? `<details class="panel hinw"><summary><span>Regeln<small>Danach plant Claude</small></span></summary><ul class="regeln">${c.regeln.map(r => `<li>${esc(r)}</li>`).join('')}</ul></details>`
      : ''
  }</div></div></section>`;
    // Auf schmalen Bildschirmen lassen sich die Karten schieben. Die gewählte steht vorn, die davor schaut noch heraus
    const ol = T.$('#phasen ol', el),
      k = ol && T.$('[aria-pressed="true"]', ol);
    if (k) ol.scrollLeft = alt ? links : k.parentElement.offsetLeft - ol.offsetLeft - 44;
  };
  Object.assign(T.ACT, {
    phase: z => T.go({ phase: z.dataset.id }, true),
    rueckblick: z => {
      T.go({ view: 'fortschritt', sport: 'ride', auf: { ...T.ui.auf, 'ride-block': true }, blk: z.dataset.id });
      const f = T.$('#th-ride-block');
      if (f) f.scrollIntoView({ block: 'start' });
    }
  });
})();
