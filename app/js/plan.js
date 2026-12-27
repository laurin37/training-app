/* Trainingsplan: Phasen, Wochen mit ihren Einheiten, Rennen und Termine, Kraftplan, Zonen, Planen mit Claude.
   Hier steht alles, was geplant ist. Was gemacht wurde, zeigen Kalender und „Fortschritt“ */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    S = T.S,
    esc = T.esc,
    ic = T.ic,
    nf = T.nf,
    hh = T.hh;
  const std = w => Math.max(0, +(w && w.h) || 0), // geplante Radstunden einer Woche
    wo = T.wochen,
    rennen = (von, bis) => T.events().filter(e => !e.kind && e.date >= von && e.date <= bis),
    offen = t => T.plans().filter(p => p.date >= t && p.type !== 'ruhe' && T.stateOf(p, T.dayOf(p.date).rows.find(r => r.p.id === p.id)?.acts || [], t) === 'planned'); // prettier-ignore

  /* ---------- Phasen ---------- */
  // Je Phase eine Karte mit den geplanten Radstunden jeder Woche. Antippen zeigt ihre Wochen darunter
  const phasen = function (B, wahl, t) {
    const max = Math.max(1, ...B.flatMap(b => wo(b).map(std)));
    return `<div id="phasen"><ol aria-label="Trainingsphasen">${B.map(b => {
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
      [soll, ist] = [w.soll, w.ist].map(o => T.sum(Object.values(o), v => v)),
      ses = zeilen.filter(r => r.p.type !== 'ruhe').length, // auch Ausgefallenes, wie bei den Stunden
      n = nf(ses) + (ses === 1 ? ' Einheit' : ' Einheiten'),
      titel = [z && z.t, ...rennen(m, bis).map(e => e.name)].filter(Boolean).join(' · '),
      dauer = laeuft && (ist || soll) ? hh(ist) + (soll ? ` von ${hh(soll)}` : '') : soll ? hh(soll) : '',
      etwa = std(z) && T.an('ride') ? `etwa ${nf(std(z), std(z) % 1 ? 1 : 0)} h Rad` : '',
      kopf = `<span class="wt"><b>${esc(D.short(m))} – ${esc(D.short(bis))}${m <= t && t <= bis ? '<span class="dran">diese Woche</span>' : ''}</b>${titel ? `<span>${esc(titel)}</span>` : ''}</span><span class="wn"><b>${dauer || etwa}</b><span>${ses ? (laeuft ? `${nf(w.d)} von ${n}` : n) : laeuft ? '' : 'noch offen'}</span></span>`;
    return zeilen.length
      ? `<details class="pwo"${auf ? ' open' : ''}><summary>${kopf}</summary><div class="list">${zeilen
          .map(r => T.ses(r, { wann: D.day(r.p.date), kurz: 1 }))
          .join('')}</div></details>`
      : `<div class="pwo ohne">${kopf}</div>`;
  };
  // Montage von … bis, höchstens ein Jahr: Ein Tippfehler im Datum darf die Seite nicht aufhalten
  const montage = function (von, bis) {
    const l = [];
    for (let m = D.mon(von); m <= bis && l.length < 53; m = D.add(m, 7)) l.push(m);
    return l;
  };

  /* ---------- Rennen und Termine ---------- */
  // Welche Zeit zu erwarten ist und was das Ziel verlangt
  const prognose = r => {
    const x = T.L.text(r, T.L.kg(S.cfg, D.today()));
    return `<div class="rzeit"><p><b>${esc(x.zeit)}</b></p>${x.ziel ? `<p>${esc(x.ziel)}</p>` : ''}${T.mehr(x.wie)}</div>`;
  };
  // Dasselbe für jede andere Strecke, gerechnet mit der FTP von heute
  T.streckeDlg = () => {
    T.dlg(
      'Zeit für eine Strecke',
      `<form class="form" id="f-strecke"><div class="f2"><label class="fld">Strecke (km)${T.zahlFeld('st-km', 10, 1000, null, 'placeholder="80"')}</label><label class="fld">Höhenmeter${T.zahlFeld('st-hm', 0, 20000, null, 'placeholder="900"')}</label></div><label class="fld">Zielzeit, wenn du eine hast<input id="st-ziel" maxlength="40" autocomplete="off" placeholder="2:45 h"></label><div id="st-out" role="status"></div></form>`
    );
  };
  const strecke = () => {
    const [km, hm] = ['#st-km', '#st-hm'].map(id => T.feldZahl(T.$(id))),
      o = T.strecke(),
      r = km > 0 && !Number.isNaN(hm) ? T.L.rechne({ km, hm, tag: o.heute, ziel: T.L.ziel(T.$('#st-ziel').value) }, o) : null;
    T.$('#st-out').innerHTML = r ? prognose(r) : '';
  };
  document.addEventListener('input', e => {
    if (/^st-/.test(e.target.id)) strecke();
  });
  const termin = (e, t) => {
    const n = D.diff(t, e.date),
      vorbei = e.done || (e.to || e.date) < t,
      mehr = [e.dist, e.goal && 'Ziel: ' + e.goal, e.res && 'Ergebnis: ' + e.res, e.info].filter(Boolean).map(T.br).join('<br>'),
      zeit = vorbei ? null : T.rennzeit(e);
    return `<li><details><summary><span><b>${esc(e.name)}</b><small>${[
      `${e.tent ? 'voraussichtlich ' : ''}${D.mid(e.date)}${e.to > e.date ? ' bis ' + D.mid(e.to) : ''}`,
      /[ABC]/.test(e.prio) ? e.prio + '-Rennen' : ''
    ]
      .filter(Boolean)
      .map(esc)
      .join(
        ' · '
      )}</small></span><span class="in num">${vorbei ? esc(e.res || '') : n > 0 ? `<b>${n}</b> ${n === 1 ? 'Tag' : 'Tage'}` : '<b>jetzt</b>'}</span></summary>${mehr ? `<p>${mehr}</p>` : ''}${zeit ? prognose(zeit) : ''}${S.owner !== false ? `<button type="button" class="btn q" data-a="termin" data-id="${esc(e.id)}">${ic('edit', 's')}Ändern</button>` : ''}</details></li>`;
  };
  const termine = function (t) {
    const alle = T.events(),
      war = alle.filter(e => e.done || (e.to || e.date) < t).reverse(),
      l = alle.filter(e => !war.includes(e));
    return `<div class="panel"><div class="head eng"><h2>Rennen und Termine</h2>${S.owner !== false ? `<button type="button" class="btn q" data-a="termin">${ic('plus', 's')}Neu</button>` : ''}</div>${
      l.length ? `<ul class="evl">${l.map(e => termin(e, t)).join('')}</ul>` : '<p class="muted">Noch nichts eingetragen.</p>'
    }${war.length ? `<details class="besch"><summary>Vergangene</summary><ul class="evl">${war.map(e => termin(e, t)).join('')}</ul></details>` : ''}${
      T.an('ride')
        ? `<button type="button" class="btn q" data-a="strecke" style="margin-top:12px">${ic('ride', 's')}Zeit für eine Strecke</button>`
        : ''
    }</div>`;
  };
  // Felder im Fenster. Gespeichert wird nur, was sich darin geändert hat
  const FELD = {
      name: 'ev-name',
      art: 'ev-art',
      date: 'ev-date',
      to: 'ev-to',
      dist: 'ev-dist',
      goal: 'ev-goal',
      res: 'ev-res',
      info: 'ev-info'
    },
    ART = { A: 'A-Rennen, dein Saisonziel', B: 'B-Rennen, wichtig', C: 'C-Rennen, zum Testen', termin: 'Termin' },
    artVon = e => (e.kind ? 'termin' : ART[e.prio] ? e.prio : ''),
    felder = () => ({
      ...Object.fromEntries(
        Object.entries(FELD)
          .map(([k, id]) => [k, T.$('#' + id)])
          .filter(x => x[1])
          .map(([k, e]) => [k, e.value.trim()])
      ),
      tent: T.$('#ev-tent').checked
    });
  let auf = null; // der Eintrag im Fenster und seine Felder beim Öffnen
  T.terminDlg = function (id) {
    const e = (id && S.event.get(id)) || {},
      art = id ? artVon(e) : 'A',
      feld = (k, name, mehr = '') =>
        `<label class="fld">${name}<input id="${FELD[k]}" value="${esc(e[k] || '')}" maxlength="160" autocomplete="off" ${mehr}></label>`;
    T.dlg(
      id ? 'Eintrag ändern' : 'Rennen oder Termin',
      `<form class="form" id="f-termin" data-id="${esc(id || '')}">${feld('name', 'Name', 'required')}
  <label class="fld">Art<select id="ev-art">${[...Object.entries(ART), ...(art ? [] : [['', 'Rennen']])].map(([k, n]) => `<option value="${k}"${k === art ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
  <div class="f2"><label class="fld">Tag<input type="date" id="ev-date" value="${esc(e.date || '')}" required></label><label class="fld">Letzter Tag, wenn es länger geht<input type="date" id="ev-to" value="${esc(e.to || '')}"></label></div>
  <label class="sw"><input type="checkbox" id="ev-tent"${e.tent ? ' checked' : ''}>Der Tag steht noch nicht fest</label>
  <div class="f2">${feld('dist', 'Strecke oder Ort', 'placeholder="100 km, 1.000 hm"')}${feld('goal', 'Ziel', 'placeholder="unter 3:10 h"')}</div>
  ${id && e.date <= D.today() ? feld('res', 'Ergebnis') : ''}<label class="fld">Notiz<textarea id="ev-info">${esc(e.info || '')}</textarea></label>
  <div class="row" style="justify-content:space-between"><button class="btn pri">Speichern</button>${id ? `<button type="button" class="btn dan" data-a="terminweg" data-id="${esc(id)}">${ic('trash', 's')}Löschen</button>` : ''}</div></form>`
    );
    auf = { e, w: felder() };
  };
  const zurueck = (id, alt) => () => {
    (alt ? T.put('event', id, alt) : T.del('event', id)).catch(() => {});
    T.refresh();
  };
  const speichern = function (f) {
    const w = felder(),
      kennung = f.dataset.id,
      alt = (kennung && S.event.get(kennung)) || null, // wie er jetzt ist, vielleicht inzwischen von Claude geändert
      neu = k => k in w && (!kennung || w[k] !== auf.w[k]),
      falsch = w.to && w.to < w.date;
    if (!w.name || !D.ok(w.date)) return;
    T.feldFalsch(T.$('#ev-to'), falsch ? 'Der letzte Tag liegt vor dem ersten.' : '');
    if (falsch) return T.$('#ev-to').focus();
    const o = Object.assign({}, alt || auf.e);
    for (const k of ['name', 'date', 'to', 'dist', 'goal', 'res', 'info'])
      if (neu(k)) {
        if (w[k]) o[k] = w[k];
        else delete o[k];
      }
    if (neu('art')) {
      delete o.kind;
      delete o.prio;
      if (w.art === 'termin') o.kind = 'termin';
      else if (w.art) o.prio = w.art;
    }
    if (neu('tent')) {
      if (w.tent) o.tent = 1;
      else delete o.tent;
    }
    // „bis“ und „kurz“ sind andere Schreibweisen des alten Namens, „done“ galt für den alten Tag
    if (neu('name')) for (const k of ['bis', 'kurz']) delete o[k];
    if (neu('date')) delete o.done;
    const id = kennung || T.kennung(w.name, S.event, 'termin');
    T.$('#dlg').close();
    T.put('event', id, o).catch(() => {});
    T.toast(kennung ? 'Gespeichert' : 'Eingetragen', zurueck(id, alt));
    T.refresh();
  };
  document.addEventListener('submit', e => {
    if (e.target.id !== 'f-termin') return;
    e.preventDefault();
    speichern(e.target);
  });

  /* ---------- Was sonst zum Plan gehört ---------- */
  const kraft = function () {
    const l = T.gymPlans();
    return `<div class="panel"><h2 style="margin-bottom:12px">Kraftplan</h2>${
      l.length
        ? T.gymPlaene(l, T.gymAktiv())
        : `<p style="margin:-4px 0 14px">Noch keiner angelegt.</p><button type="button" class="btn" data-a="gneu">${ic('plus', 's')}Plan anlegen</button>`
    }</div>`;
  };
  const zonen = function (c, t) {
    const fi = T.ftpAt(c, t, true),
      fo = T.ftpAt(c, t, false);
    return `<details class="panel hinw"><summary><span>Zonen<small>FTP ${nf(fi)} W indoor, ${nf(fo)} W outdoor</small></span></summary>${T.table(
      ['Zone', '% FTP', 'Indoor', 'Outdoor', 'Puls'],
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
      alt = T.$('#phasen ol', el),
      links = alt && alt.scrollLeft;
    el.innerHTML = `<section class="hero"><div class="top"><div><h1>Trainingsplan</h1></div></div>${B.length ? phasen(B, b, t) : '<div id="phasen"></div>'}</section>
  <section class="band"><div class="two plan"><div class="wrap">${
    co
      ? `<details class="panel hinw"><summary><span>${esc(co.titel)}<small>Hinweis vom ${esc(D.short(co.date))}</small></span></summary><p>${T.br(co.text)}</p></details>`
      : ''
  }<div>${b ? phase(b, t) : '<h2>Nächste Wochen</h2>'}<div class="wochen">${
    W.map(m => woche(m, b, t, m === D.mon(ab))).join('') ||
    '<p class="muted" style="margin-bottom:16px">Nichts geplant. Leg im Kalender eine Einheit an oder bitte Claude um den nächsten Block.</p>'
  }</div></div></div>
  <div class="wrap">${termine(t)}${T.an('gym') ? kraft() : ''}${(c.zonen || []).length ? zonen(c, t) : ''}<details class="panel hinw"><summary><span>Mit Claude planen<small>So geht es${(c.regeln || []).length ? ', und welche Regeln dabei gelten' : ''}</small></span></summary>${T.host.claude()}${
    (c.regeln || []).length ? `<h3>Deine Regeln</h3><ul class="regeln">${c.regeln.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''
  }</details></div></div></section>`;
    // Auf schmalen Bildschirmen lassen sich die Karten schieben. Die gewählte steht vorn, die davor schaut noch heraus
    const ol = T.$('#phasen ol', el),
      k = ol && T.$('[aria-pressed="true"]', ol);
    if (k) ol.scrollLeft = alt ? links : k.parentElement.offsetLeft - ol.offsetLeft - 44;
  };
  Object.assign(T.ACT, {
    termin: b => T.terminDlg(b.dataset.id),
    terminweg: b => {
      const id = b.dataset.id,
        alt = S.event.get(id);
      T.$('#dlg').close();
      if (!alt) return;
      T.del('event', id).catch(() => {});
      T.toast('Eintrag gelöscht', zurueck(id, alt));
      T.refresh();
    },
    strecke: () => T.streckeDlg(),
    phase: z => T.go({ phase: z.dataset.id }, true),
    rueckblick: z => T.zuThema('ride', 'block', { blk: z.dataset.id })
  });
})();
