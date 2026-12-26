/* Puls prüfen: gültige Abschnitte der Pulskurve markieren. Nur sie zählen in Puls-Auswertungen. */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    S = T.S,
    esc = T.esc,
    ic = T.ic,
    nf = T.nf,
    M = window.TM;
  const P = (T.pulsS = { id: null, a: null, tr: null, r: [], hist: [], on: 0, t: 0 }); // on: 0 = beim Ziehen „stimmt nicht“, 1 = „stimmt“
  const endOf = tr => tr.h.length * M.HD,
    act = id => T.acts().find(a => a.id === id);
  // Noch nicht geprüfte Einheiten mit Puls, die unsicheren zuerst
  T.pulsOffen = () =>
    T.acts()
      .filter(a => a.hrq != null && !a.hrBy && a.hrOk)
      .sort((a, b) => (a.hrq >= 95) - (b.hrq >= 95) || (a.date < b.date ? 1 : -1));

  /* ---------- Ändern und speichern ---------- */
  const flush = async () => {
    clearTimeout(P.t);
    if (!P.t) return;
    P.t = 0;
    const a = act(P.id);
    if (!a || !P.tr) return;
    const o = T.actPuls(a, P.tr, P.r, S.cfg, 1);
    say('Speichere …');
    try {
      await T.put('act', a.id, o);
      say('Gespeichert');
      T.refresh();
    } catch (e) {
      say('Nicht gespeichert');
    }
  };
  const say = t => {
    const e = T.$('[data-ps]');
    if (e) e.textContent = t;
  };
  const apply = (r, undo) => {
    if (!undo) P.hist.push(P.r);
    P.r = r;
    clearTimeout(P.t);
    P.t = setTimeout(flush, 1500);
    draw();
  };
  const toggle = x => {
    const e = endOf(P.tr),
      hit = P.r.find(q => x >= q[0] && x < q[1]);
    if (hit) return apply(P.r.filter(q => q !== hit));
    let a = 0,
      b = e;
    for (const q of P.r) {
      if (q[1] <= x) a = q[1];
      else if (q[0] > x) {
        b = q[0];
        break;
      }
    }
    apply(M.mark(P.r, a, b, 1, e));
  };

  /* ---------- Diagramm ---------- */
  function chart(el) {
    T.draw(el, w => {
      const a = P.a,
        tr = P.tr,
        n = endOf(tr),
        L = 40,
        R = 8,
        TT = 10,
        B = 24,
        hp = tr.w ? 46 : 0,
        H = 236,
        y1 = H - B - hp,
        X = s => L + (s / n) * (w - L - R);
      const raw = tr.h.filter(v => v >= 60 && v <= 210).sort((x, y) => x - y),
        lo = Math.floor(((raw[Math.floor(raw.length * 0.01)] || 80) - 6) / 10) * 10,
        hi = (raw[Math.floor(raw.length * 0.995)] || 180) + 6,
        Y = v => TT + ((hi - Math.min(hi, Math.max(lo, v))) / (hi - lo)) * (y1 - TT - 6);
      const inR = i => {
          const s = (i + 0.5) * M.HD;
          return P.r.some(q => s >= q[0] && s < q[1]);
        },
        pts = tr.h.map((v, i) => [X((i + 0.5) * M.HD), v == null || v < 50 ? null : Y(v)]);
      let s = `<defs><pattern id="ph" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="7" fill="var(--ink2)" opacity=".35"/></pattern></defs>`;
      for (const v of T.nice(lo, hi, 4))
        s += `<line class="grid" x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${nf(v)}</text>`;
      if (hp) {
        const pw = M.roll(
            tr.w.map(v => v || 0),
            Math.max(1, Math.round(30 / tr.dt))
          ),
          top = Math.max(...pw, 1);
        s += `<path d="M${L} ${H - B}${[...pw].map((v, i) => `L${X(i * tr.dt).toFixed(1)} ${(H - B - ((v || 0) / top) * (hp - 8)).toFixed(1)}`).join('')}L${X(n)} ${H - B}Z" fill="var(--${a.sport})" opacity=".3"/>`;
      }
      let last = 0;
      for (const q of P.r.concat([[n, n]])) {
        if (q[0] > last) s += `<rect x="${X(last)}" y="${TT}" width="${X(q[0]) - X(last)}" height="${y1 - TT}" fill="url(#ph)"/>`;
        last = q[1];
      }
      s += `<path d="${T.pathOf(pts)}" fill="none" stroke="var(--ink2)" stroke-width="1" opacity=".75"/><path d="${T.pathOf(pts.map((p, i) => (inR(i) ? p : [p[0], null])))}" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/>`;
      const st = n > 9000 ? 1800 : n > 3600 ? 900 : n > 1200 ? 300 : 120;
      for (let v = 0; v <= n - st * 0.3; v += st)
        s += `<text class="ax" x="${X(v)}" y="${H - 6}" text-anchor="${v ? 'middle' : 'start'}">${T.uhr(v, n)}</text>`;
      el.innerHTML = `<svg viewBox="0 0 ${w} ${H}" width="${w}" height="${H}" role="img" aria-label="Pulskurve. Gewertet: ${esc(P.r.map(q => `${T.uhr(q[0], n)} bis ${T.uhr(q[1], n)}`).join(', ') || 'nichts')}"><g>${s}</g><rect class="sel" x="0" y="${TT}" width="0" height="${y1 - TT}" visibility="hidden"/><line class="cross" x1="0" x2="0" y1="${TT}" y2="${H - B}" visibility="hidden"/><rect class="hit pan" x="${L}" y="0" width="${w - L - R}" height="${H}" fill="transparent"/></svg>`;
      const hit = T.$('.hit', el),
        sel = T.$('.sel', el),
        cr = T.$('.cross', el),
        at = e => {
          const b = el.getBoundingClientRect();
          return Math.max(0, Math.min(n, ((e.clientX - b.left - L) / (w - L - R)) * n));
        };
      let x0 = null;
      const stop = () => {
        x0 = null;
        T.hold = false;
        sel.setAttribute('visibility', 'hidden');
        T.untip();
      };
      hit.onpointerdown = e => {
        if (e.button) return;
        x0 = at(e);
        T.hold = true;
        try {
          hit.setPointerCapture(e.pointerId);
        } catch (er) {
          /* alter Browser */
        }
      };
      hit.onpointermove = e => {
        const x = at(e),
          y = el.getBoundingClientRect().top + 30,
          i = Math.min(tr.h.length - 1, Math.floor(x / M.HD));
        if (x0 == null) {
          cr.setAttribute('x1', X(x));
          cr.setAttribute('x2', X(x));
          cr.setAttribute('visibility', 'visible');
          T.tip(e.clientX, y, T.ms(x), [
            ['var(--ink)', tr.h[i] ? tr.h[i] + ' bpm' : 'kein Signal', inR(i) ? 'gewertet' : 'nicht gewertet'],
            ...(tr.w ? [[`var(--${a.sport})`, nf(tr.w[Math.min(tr.w.length - 1, Math.floor(x / tr.dt))]) + ' W', 'Leistung']] : [])
          ]);
          return;
        }
        const u = Math.min(x, x0),
          v = Math.max(x, x0);
        sel.setAttribute('x', X(u));
        sel.setAttribute('width', X(v) - X(u));
        sel.setAttribute('class', 'sel' + (P.on ? ' ok' : ''));
        sel.setAttribute('visibility', 'visible');
        T.tip(e.clientX, y, `${T.ms(u)} bis ${T.ms(v)}`, [['', '', P.on ? 'stimmt' : 'stimmt nicht']]);
      };
      hit.onpointerup = e => {
        if (x0 == null) return;
        const x = at(e),
          u = Math.min(x, x0),
          v = Math.max(x, x0);
        stop();
        if (X(v) - X(u) < 7) toggle(x);
        else apply(M.mark(P.r, u, v, P.on, n));
      };
      hit.onpointercancel = stop;
      hit.onpointerleave = () => {
        if (x0 == null) {
          cr.setAttribute('visibility', 'hidden');
          T.untip();
        }
      };
    });
  }
  // Zahlen unter dem Diagramm
  const zahlen = () => {
    const o = T.actPuls(P.a, P.tr, P.r, S.cfg, 1);
    return [
      `${nf(o.hrq)} % gewertet`,
      o.hr ? `Ø ${o.hr}, höchstens ${o.hrMax} bpm` : '',
      o.hr150 ? `Puls bei 150 W: ${nf(o.hr150)}` : '',
      o.dec != null ? `Entkopplung ${nf(o.dec, 1)} %` : ''
    ]
      .filter(Boolean)
      .join(' · ');
  };
  function draw() {
    const el = T.$('[data-pc]');
    if (!el) return;
    chart(el);
    T.$('[data-pn]').textContent = zahlen();
    T.$('[data-a="pulsundo"]').disabled = !P.hist.length;
    for (const b of T.$$('[data-a="pulson"]')) b.setAttribute('aria-pressed', String(+b.dataset.n === P.on));
  }

  /* ---------- Kasten unter dem Verlauf ---------- */
  T.pulsBox = function (el, a, tr) {
    if (!tr || !tr.h || a.hrq == null) {
      el.remove();
      return;
    }
    const is = S.owner !== false;
    if (T.ui.puls !== a.id || !is) {
      el.innerHTML = `<p class="row pulsz"><span class="muted">Puls: ${nf(a.hrq)} % gewertet, ${a.hrBy ? 'von dir geprüft' : 'Vorschlag der App'}</span>${is ? `<button type="button" class="btn q" data-a="puls" data-id="${esc(a.id)}">${a.hrBy ? 'Ändern' : 'Puls prüfen'}</button>` : ''}</p>`;
      return;
    }
    if (P.id !== a.id) {
      flush();
      Object.assign(P, { id: a.id, r: a.hrOk || [], hist: [], t: 0 });
    }
    P.a = a;
    P.tr = tr;
    const next = T.pulsOffen().find(x => x.id !== a.id);
    el.innerHTML = `<section class="panel puls" id="puls"><div class="head"><h3>Puls prüfen</h3><span class="muted sm" data-ps role="status">${a.hrBy ? 'von dir geprüft' : 'Vorschlag der App'}</span></div><p>Zieh über den Teil der Kurve, der nicht stimmt. Antippen schaltet einen ganzen Abschnitt um. Gewertet wird nur die dunkle Linie.</p>
  <div class="row" style="margin-top:12px"><span class="b sm" id="pl-l">Gezogener Bereich:</span><div class="seg" role="group" aria-labelledby="pl-l"><button type="button" data-a="pulson" data-n="0">stimmt nicht</button><button type="button" data-a="pulson" data-n="1">stimmt</button></div><button type="button" class="btn q" data-a="pulsundo">Rückgängig</button></div>
  <div class="plot" data-pc></div><p class="b" data-pn style="margin-top:8px"></p>
  <div class="row" style="margin-top:12px">${a.hrBy ? '' : `<button type="button" class="btn pri" data-a="pulsok">${ic('check', 's')}Passt so</button>`}<button type="button" class="btn q" data-a="pulsset" data-n="auto">Vorschlag der App</button><button type="button" class="btn q" data-a="pulsset" data-n="alles">Alles stimmt</button><button type="button" class="btn q" data-a="pulsset" data-n="nichts">Nichts stimmt</button></div>
  <details style="margin-top:6px"><summary>Zeiten genau eingeben</summary><form class="form" id="f-puls"><div class="f2"><label class="fld">Von (min:s)<input id="p-von" inputmode="text" placeholder="12:30"></label><label class="fld">Bis (min:s)<input id="p-bis" inputmode="text" placeholder="18:00"></label></div><div class="row"><button class="btn" value="0">Stimmt nicht</button><button class="btn" value="1">Stimmt</button></div></form></details>
  <div class="row" style="margin-top:14px;justify-content:space-between">${next ? `<button type="button" class="btn" data-a="pulsnext" data-id="${esc(next.id)}">Nächste Einheit: ${esc(D.day(next.date))}${ic('right', 's')}</button>` : '<span class="muted">Alle Einheiten mit Puls sind geprüft.</span>'}<button type="button" class="btn q" data-a="puls" data-id="${esc(a.id)}">Schließen</button></div></section>`;
    draw();
  };
  const zeit = s => {
    const p = String(s).trim().split(':').map(Number);
    return p.some(x => !isFinite(x)) || !p.length
      ? null
      : p.length === 3
        ? p[0] * 3600 + p[1] * 60 + p[2]
        : p.length === 2
          ? p[0] * 60 + p[1]
          : p[0] * 60;
  };
  const show = id => {
    flush();
    const a = act(id);
    if (!a) return;
    T.go({ view: 'kalender', mode: 'tag', date: a.date, puls: id, focus: null });
    setTimeout(() => {
      const e = T.$('#puls');
      if (e) e.scrollIntoView({ block: 'start' });
    }, 250);
  };
  Object.assign(T.ACT, {
    puls: b => {
      flush();
      T.ui.puls = T.ui.puls === b.dataset.id ? null : b.dataset.id;
      T.go({}, true);
    },
    pulsnext: b => show(b.dataset.id),
    pulson: b => {
      P.on = +b.dataset.n;
      draw();
    },
    pulsundo: () => {
      const r = P.hist.pop();
      if (r) apply(r, 1);
    },
    pulsok: async () => {
      P.t = P.t || 1;
      await flush();
      T.toast('Puls geprüft');
    },
    pulsset: b => apply(b.dataset.n === 'auto' ? P.a.hrAuto || P.a.hrOk || [] : b.dataset.n === 'alles' ? [[0, endOf(P.tr)]] : [])
  });
  document.addEventListener('submit', e => {
    if (e.target.id !== 'f-puls') return;
    e.preventDefault();
    const a = zeit(T.$('#p-von').value),
      b = zeit(T.$('#p-bis').value);
    if (a == null || b == null || b <= a) {
      T.toast('Trag Anfang und Ende ein, zum Beispiel 12:30 und 18:00.');
      return;
    }
    apply(M.mark(P.r, a, b, +((e.submitter && e.submitter.value) || 0), endOf(P.tr)));
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flush();
  });
})();
