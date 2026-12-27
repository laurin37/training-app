/* Kleine Helfer: DOM, Icons, Hinweise, Diagramme */
(function () {
  'use strict';
  const T = window.T,
    D = T.D;
  T.ACT = {}; // Aktionen für data-a="…"; jede Datei trägt ihre eigenen ein
  T.$ = (s, r = document) => r.querySelector(s);
  T.$$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (T.esc = s =>
    String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]));
  // Indoor oder Outdoor mit Symbol, leer bei allem außer Rad. kurz: nur das Symbol
  T.ortTag = (x, kurz) => {
    const o = T.ort(x);
    return o ? `<span class="ort"${kurz ? ` title="${o}"` : ''}>${T.ic(o === 'Indoor' ? 'haus' : 'sun', 's')}${kurz ? '' : o}</span>` : '';
  };
  T.br = s => esc(s).replace(/\n/g, '<br>');

  /* ---------- Icons (Strich, 24er Raster) ---------- */
  const I = {
    ride: '<circle cx="5.5" cy="16" r="4"/><circle cx="18.5" cy="16" r="4"/><path d="M5.5 16 9 8.5h6.5L18.5 16M9 8.5 12.2 16H5.5M12.2 16l3.3-7.5M15.5 8.5l-.8-2.7h2.6M7.6 8.5h2.8"/>',
    gym: '<path d="M3 9.5v5M6 7v10M18 7v10M21 9.5v5M6 12h12"/>',
    run: '<path d="M3.5 17.5h13.2c2.2 0 3.8-.6 3.8-2.1 0-1.7-2.3-1.9-4.1-2.7-1.7-.8-3.1-2.9-3.9-4.900l-2.1 1.2-2.4-2.200L3.5 11zM3.5 14.5h8M12.8 9.900l1.7-1M14.3 11.700l1.6-1"/>',
    swim: '<path d="M2.5 16.5c1.6 0 1.6 1.3 3.2 1.300s1.6-1.3 3.2-1.3 1.6 1.3 3.2 1.3 1.6-1.3 3.2-1.3 1.6 1.3 3.2 1.3 1.6-1.3 3-1.300M4 13l5-3.200L7 7l4.5-2 5.5 8"/><circle cx="17.5" cy="8" r="2"/>',
    other: '<path d="M3 19 9.5 7l4 7 2.5-3.5L21 19z"/>',
    home: '<path d="M3 18.5c2.5-1 3.5-6 6-6s2.5 3 5 3 3.5-8 7-9"/><circle cx="21" cy="6" r="1.6"/><path d="M3 21h18"/>',
    cal: '<path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4"/>',
    plan: '<path d="M5 4v17M5 5h9.500l-2 3 2 3H5M10 20h9.500M10 16h9.500"/>',
    prog: '<path d="M4 20V4M4 20h16M7.5 15.5l3.5-4 3 2.5 5-7"/>',
    ana: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5.5 5.5M8 10.5h5M10.5 8v5"/>',
    regler: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    left: '<path d="m14.5 5-7 7 7 7"/>',
    right: '<path d="m9.5 5 7 7-7 7"/>',
    sync: '<path d="M20 11a8 8 0 0 0-14.5-3.5L4 9M4 4.5V9h4.5M4 13a8 8 0 0 0 14.5 3.5L20 15M20 19.5V15h-4.5"/>',
    key: '<path d="M12 4 21 19.5H3z"/><circle cx="12" cy="14.5" r="1.2" fill="currentColor"/>',
    warn: '<path d="M12 4 21.5 20h-19zM12 10v4.5M12 17.2v.3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',
    move: '<path d="M4 12h15M13.5 6.5 19 12l-5.5 5.5"/>',
    copy: '<path d="M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4"/>',
    trash: '<path d="M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13"/>',
    send: '<path d="M12 19V6M6.5 11.5 12 6l5.5 5.5M5 21h14"/>',
    flag: '<path d="M6 21V4h11l-2.5 4L17 12H6"/>',
    spark: '<path d="M12 3.5 14 10l6.5 2-6.5 2-2 6.5L10 14l-6.5-2L10 10z"/>',
    dl: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
    play: '<path d="M8 5v14l11-7z"/>',
    skip: '<path d="M6 5v14l9-7zM18.5 5v14"/>',
    up: '<path d="m5 15 7-7 7 7"/>',
    down: '<path d="m5 9 7 7 7-7"/>',
    mehr: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
    haus: '<path d="M3.5 11.5 12 4l8.5 7.5M6 9.500V20h12V9.500M10 20v-5.500h4V20"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
    ton: '<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4zM15.5 9.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10"/>',
    stumm: '<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4zM16 9.5l5 5M21 9.5l-5 5"/>'
  };
  T.ic = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${I[n] || I.other}</svg>`;

  /* ---------- Meldung unten mit Rückgängig ---------- */
  let tt;
  T.toast = function (msg, undo) {
    const el = T.$('#toast');
    el.textContent = '';
    const s = document.createElement('span');
    s.textContent = msg;
    el.append(s);
    if (undo) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'Rückgängig';
      b.onclick = () => {
        el.classList.remove('on');
        undo();
      };
      el.append(b);
    }
    el.classList.add('on');
    clearTimeout(tt);
    tt = setTimeout(() => el.classList.remove('on'), undo ? 9000 : 4500);
  };
  T.copy = async (txt, ok = 'Kopiert', sonst) => {
    let r = false;
    try {
      await navigator.clipboard.writeText(txt);
      r = true;
    } catch (e) {
      // zweiter Weg für Browser, die das in eingebetteten Seiten sperren
      const f = document.activeElement,
        a = document.createElement('textarea'),
        d = T.$('#dlg');
      a.value = txt;
      a.setAttribute('readonly', '');
      a.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
      (d.open ? d : document.body).append(a);
      a.select();
      try {
        r = document.execCommand('copy');
      } catch (x) {
        /* bleibt false */
      }
      a.remove();
      if (f && f.focus) f.focus({ preventScroll: true });
    }
    if (r) T.toast(ok);
    else if (sonst) sonst();
    else T.toast('Kopieren hat der Browser abgelehnt. Markiere den Text und kopiere ihn von Hand.');
  };

  /* ---------- Zahlenfelder ---------- */
  // Textfeld statt type="number": Dort verschluckt ein englisch eingestellter Browser das Komma, aus 7,5 wird 75
  T.zahlFeld = (id, von, bis, wert, mehr = '') =>
    `<input id="${id}" data-von="${von}" data-bis="${bis}" inputmode="decimal" autocomplete="off" value="${esc(String(wert == null ? '' : wert).replace('.', ','))}" ${mehr}>`;
  // Grund unter einem Feld, dessen Eingabe nicht passt. Ohne Grund verschwindet er wieder
  T.feldFalsch = (e, grund, vor = 'Nicht gespeichert. ') => {
    let h = e.nextElementSibling;
    if (grund && !h) {
      h = document.createElement('small');
      h.className = 'falsch';
      h.setAttribute('role', 'alert');
      e.after(h);
    }
    if (h) h.textContent = grund ? vor + grund : '';
    e.setAttribute('aria-invalid', !!grund);
  };
  // Liest ein Zahlenfeld wie T.zahl
  T.feldZahl = e => {
    const { von, bis } = e.dataset,
      x = T.zahl(e.value, +von, +bis);
    T.feldFalsch(e, Number.isNaN(x) ? `Hier passt eine Zahl von ${T.nf(von)} bis ${T.nf(bis)}.` : '');
    return x;
  };

  // Anstrengung von 1 bis 10, freiwillig. Daraus rechnet T.tssVon die Belastung beim Krafttraining
  T.rpeFeld = (id, wert) =>
    `<div class="fld"><span>Wie anstrengend war es? <small>1 sehr leicht · 5 mittel · 10 alles gegeben</small></span><fieldset class="scale zehn">${Array.from(
      { length: 10 },
      (_, i) => i + 1
    )
      .map(
        v => `<label><input type="radio" name="${id}" value="${v}"${+wert === v ? ' checked' : ''} aria-label="${v} von 10">${v}</label>`
      )
      .join('')}</fieldset></div>`;
  T.rpeWert = id => {
    const x = T.$$(`input[name="${id}"]`).find(y => y.checked);
    return x ? +x.value : 0;
  };

  /* ---------- Tooltip ---------- */
  const tip = () => T.$('#tip');
  T.tip = function (x, y, head, rows) {
    const el = tip();
    el.textContent = '';
    const h = document.createElement('b');
    h.textContent = head;
    el.append(h);
    for (const [c, v, l] of rows) {
      const r = document.createElement('div'),
        k = document.createElement('i'),
        a = document.createElement('strong'),
        b = document.createElement('span');
      if (c) k.style.background = c;
      a.textContent = v;
      b.textContent = l;
      r.append(k, a, b);
      el.append(r);
    }
    el.hidden = false;
    const w = el.offsetWidth,
      H = el.offsetHeight,
      vw = document.documentElement.clientWidth;
    el.style.left = Math.max(8, Math.min(vw - w - 8, x + 14 + w > vw - 8 ? x - w - 14 : x + 14)) + 'px';
    el.style.top = Math.max(8, y - H - 12) + 'px';
  };
  T.untip = () => {
    const e = tip();
    if (e) e.hidden = true;
  };

  /* ---------- SVG-Diagramme ---------- */
  const charts = new Map(),
    ro = new ResizeObserver(es => {
      for (const e of es) {
        const f = charts.get(e.target),
          w = Math.round(e.contentRect.width);
        if (f && w && e.target._w !== w) {
          e.target._w = w;
          f(w);
        }
      }
    });
  // Zeichnet beim ersten Einhängen und bei jeder Breitenänderung neu
  T.draw = function (el, fn) {
    if (!el) return;
    charts.set(el, fn);
    const w = Math.round(el.clientWidth);
    if (w) {
      el._w = w;
      fn(w);
    }
    ro.observe(el);
  };
  T.dropCharts = root => {
    for (const el of [...charts.keys()])
      if (!el.isConnected || (root && root.contains(el))) {
        ro.unobserve(el);
        charts.delete(el);
      }
  };
  const nice = (lo, hi, n) => {
    const s = (hi - lo) / n || 1,
      m = 10 ** Math.floor(Math.log10(s)),
      r = s / m,
      k = (r > 7 ? 10 : r > 3.2 ? 5 : r > 1.4 ? 2 : 1) * m,
      o = [];
    for (let v = Math.ceil(lo / k) * k; v <= hi + 1e-9; v += k) o.push(+v.toFixed(6));
    return o;
  };
  T.nice = nice;
  const pathOf = pts => {
    let o = '',
      pen = false;
    for (const p of pts) {
      if (p == null || p[1] == null || !isFinite(p[1])) {
        pen = false;
        continue;
      }
      o += (pen ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1);
      pen = true;
    }
    return o;
  };
  T.pathOf = pathOf;
  const mtick = (x0, x1, w) => {
    const o = [],
      n = D.diff(x0, x1) / 30.4,
      st = Math.max(1, Math.ceil(n / (w / 52)));
    let d = D.first(x0);
    while (d <= x1) {
      if (d >= x0) o.push(d);
      d = D.addM(d, st);
    }
    return o;
  };

  /* Zeitreihe: series [{n, c, pts:[[iso, y, text?, Farbe?, Schrift am Punkt?]], dash, dots, line, area}], refs [{y, t}], bands [{c, lo:[[iso,y]], hi}] */
  T.timeChart = function (el, o) {
    T.draw(el, w => {
      const h = o.h || 220,
        L = o.left || 40,
        R = o.right || 12,
        TT = 14,
        B = 26,
        all = o.series.flatMap(s => s.pts),
        ys = all
          .map(p => p[1])
          .filter(v => v != null)
          .concat(
            (o.refs || []).map(r => r.y),
            (o.bands || []).flatMap(b => b.lo.concat(b.hi).map(p => p[1]))
          );
      if (!all.length) {
        el.innerHTML = '';
        return;
      }
      const x0 = o.x0 || all.reduce((m, p) => (p[0] < m ? p[0] : m), all[0][0]),
        x1 = o.x1 || all.reduce((m, p) => (p[0] > m ? p[0] : m), all[0][0]),
        span = Math.max(1, D.diff(x0, x1));
      let lo = o.y0 != null ? o.y0 : Math.min(...ys),
        hi = o.y1 != null ? o.y1 : Math.max(...ys);
      if (o.y0 == null) lo -= (hi - lo) * 0.12 || 1;
      if (o.y1 == null) hi += (hi - lo) * 0.1 || 1;
      const X = d => L + (D.diff(x0, d) / span) * (w - L - R),
        Y = v => TT + ((hi - v) / (hi - lo)) * (h - TT - B),
        f = o.fmt || (v => T.nf(v));
      let s = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(o.label || '')}">`;
      for (const v of nice(lo, hi, h < 150 ? 3 : 4))
        s += `<line class="grid" x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${esc(f(v))}</text>`;
      for (const d of mtick(x0, x1, w - L - R))
        if (X(d) < w - R - 14)
          s += `<text class="ax" x="${X(d)}" y="${h - 8}">${D.MO[+d.slice(5, 7) - 1]}${d.slice(5, 7) === '01' ? ' ' + d.slice(2, 4) : ''}</text>`;
      for (const b of o.bands || [])
        s += `<path d="${pathOf(b.hi.map(p => [X(p[0]), Y(p[1])]))}${pathOf(
          b.lo
            .slice()
            .reverse()
            .map(p => [X(p[0]), Y(p[1])])
        ).replace('M', 'L')}Z" fill="${b.c}" opacity=".14"/>`;
      for (const r of o.refs || [])
        s += `<line class="ref" x1="${L}" x2="${w - R}" y1="${Y(r.y)}" y2="${Y(r.y)}"/><text class="lb" x="${w - R}" y="${Y(r.y) - 5}" text-anchor="end">${esc(r.t)}</text>`;
      if (o.today && o.today >= x0 && o.today <= x1)
        s += `<line class="now" x1="${X(o.today)}" x2="${X(o.today)}" y1="${TT}" y2="${h - B}"/>`;
      for (const q of o.series) {
        const P = q.pts.map(p => [X(p[0]), p[1] == null ? null : Y(p[1])]);
        if (q.area)
          s += `<path d="${pathOf(P)}L${P[P.length - 1][0].toFixed(1)} ${Y(Math.max(lo, 0))}L${P[0][0].toFixed(1)} ${Y(Math.max(lo, 0))}Z" fill="${q.c}" opacity=".12"/>`;
        if (q.line !== false)
          s += `<path d="${pathOf(P)}" fill="none" stroke="${q.c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"${q.dash ? ' stroke-dasharray="5 5"' : ''}/>`;
        if (q.dots)
          P.forEach((p, i) => {
            if (p[1] != null)
              s += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${q.r || 4.5}" fill="${q.pts[i][3] || q.c}" class="ring"/>${q.pts[i][4] ? `<text class="lb" x="${p[0].toFixed(1)}" y="${(p[1] - 11).toFixed(1)}" text-anchor="middle">${esc(q.pts[i][4])}</text>` : ''}`;
          });
        if (q.end && P.length) {
          const e = P[P.length - 1];
          s += `<text class="lb" x="${Math.min(e[0] + 6, w - 4)}" y="${e[1] - 8}" text-anchor="${e[0] > w - 90 ? 'end' : 'start'}">${esc(q.end)}</text>`;
        }
        let lx = 1e9;
        for (const i of (q.lab || []).slice().sort((a, b) => b - a))
          if (P[i] && P[i][1] != null && lx - P[i][0] > 48 && (lx = P[i][0]) != null)
            s += `<text class="lb" x="${P[i][0]}" y="${P[i][1] - 10}" text-anchor="${P[i][0] > w - 60 ? 'end' : P[i][0] < L + 24 ? 'start' : 'middle'}">${esc(f(q.pts[i][1]))}</text>`;
      }
      s += `<line class="cross" x1="0" x2="0" y1="${TT}" y2="${h - B}" visibility="hidden"/><rect x="${L}" y="0" width="${w - L - R}" height="${h}" fill="transparent" class="hit"/></svg>`;
      el.innerHTML = s;
      const hit = T.$('.hit', el),
        cr = T.$('.cross', el);
      const xs = [...new Set(all.filter(p => p[1] != null).map(p => p[0]))].sort();
      hit.onpointermove = e => {
        const r = el.getBoundingClientRect(),
          px = e.clientX - r.left;
        let b = xs[0];
        for (const d of xs) if (Math.abs(X(d) - px) < Math.abs(X(b) - px)) b = d;
        cr.setAttribute('x1', X(b));
        cr.setAttribute('x2', X(b));
        cr.setAttribute('visibility', 'visible');
        const rows = [];
        for (const q of o.series) {
          const p = q.pts.find(p => p[0] === b);
          if (p && p[1] != null) rows.push([q.c, f(p[1]) + (o.unit ? ' ' + o.unit : ''), q.n + (p[2] ? ' · ' + p[2] : '')]);
        }
        T.tip(e.clientX, r.top + 40, D.day(b) + b.slice(0, 4), rows);
      };
      hit.onpointerleave = () => {
        cr.setAttribute('visibility', 'hidden');
        T.untip();
      };
    });
  };

  /* Gestapelte Wochenbalken: rows [{x: iso, v: [..], plan, note}] */
  T.weekBars = function (el, o) {
    T.draw(el, w => {
      const h = o.h || 220,
        L = o.left || 40,
        R = 8,
        TT = 14,
        B = 26,
        n = o.rows.length,
        bw = (w - L - R) / Math.max(1, n),
        b = Math.min(24, bw * 0.64),
        hi =
          Math.max(
            1,
            ...o.rows.map(r =>
              Math.max(
                r.v.reduce((a, c) => a + c, 0),
                r.plan || 0
              )
            )
          ) * 1.08,
        Y = v => TT + ((hi - v) / hi) * (h - TT - B),
        f = o.fmt || (v => T.nf(v));
      let s = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(o.label || '')}">`;
      for (const v of nice(0, hi, 4))
        s += `<line class="grid" x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${esc(f(v))}</text>`;
      const st = Math.ceil(46 / bw);
      o.rows.forEach((r, i) => {
        const x = L + bw * i + (bw - b) / 2;
        let y = 0,
          last = -1;
        r.v.forEach((v, k) => {
          if (v > 0) last = k;
        });
        r.v.forEach((v, k) => {
          if (!(v > 0)) return;
          const t = Y(y + v),
            u = Y(y),
            H = Math.max(1, u - t - (y ? 2 : 0)),
            rr = k === last ? Math.min(4, H / 2, b / 2) : 0;
          s += `<path d="M${x} ${t + H}V${t + rr}Q${x} ${t} ${x + rr} ${t}H${x + b - rr}Q${x + b} ${t} ${x + b} ${t + rr}V${t + H}Z" fill="${o.cols[k]}"/>`;
          y += v;
        });
        if (r.plan) s += `<path d="M${x - 3} ${Y(r.plan)}H${x + b + 3}" class="soll"/>`;
        if (i % st === (n - 1) % st) {
          const c = x + b / 2,
            e = c + 21 > w;
          s += `<text class="ax" x="${e ? w - 1 : c}" y="${h - 8}" text-anchor="${e ? 'end' : 'middle'}">${D.short(r.x)}</text>`;
        }
        s += `<rect class="hit" data-i="${i}" x="${L + bw * i}" y="0" width="${bw}" height="${h}" fill="transparent"/>`;
      });
      el.innerHTML = s + '</svg>';
      el.onpointermove = e => {
        const t = e.target.closest('.hit');
        if (!t) return T.untip();
        const r = o.rows[+t.dataset.i];
        T.tip(e.clientX, el.getBoundingClientRect().top + 40, 'Woche ab ' + D.short(r.x), [
          ...r.v.map((v, k) => [o.cols[k], f(v), o.names[k]]).filter((q, k) => r.v[k] > 0),
          ...(r.plan ? [['', f(r.plan), 'geplant']] : []),
          ...(r.note ? [['', '', r.note]] : [])
        ]);
      };
      el.onpointerleave = T.untip;
    });
  };

  /* Kleiner Verlauf ohne Achsen: v Werte (null = keine Messung), cut Zahl der Werte im Zeitraum davor, bars Säulen statt Linie */
  T.spark = function (el, o) {
    T.draw(el, w => {
      const h = o.h || 44,
        n = o.v.length,
        cut = o.cut || 0,
        c = i => (i < cut ? 'var(--swim)' : 'var(--ride)'),
        da = o.v.map((v, i) => [i, v]).filter(p => p[1] != null && isFinite(p[1])),
        ys = da.map(p => p[1]);
      let s = '';
      if (da.length && o.bars) {
        const hi = Math.max(...ys) || 1,
          bw = w / n,
          b = Math.min(14, bw - 2);
        for (const [i, v] of da) {
          const H = Math.max(1.5, (v / hi) * (h - 4));
          s += `<rect x="${(bw * i + (bw - b) / 2).toFixed(1)}" y="${(h - H).toFixed(1)}" width="${b.toFixed(1)}" height="${H.toFixed(1)}" rx="${Math.min(2, H / 2)}" fill="${c(i)}"/>`;
        }
      } else if (da.length) {
        const lo = Math.min(...ys),
          hi = Math.max(...ys),
          P = da.map(([i, v]) => [6 + (i / Math.max(1, n - 1)) * (w - 12), hi > lo ? 6 + ((hi - v) / (hi - lo)) * (h - 12) : h / 2, i]),
          k = P.findIndex(p => p[2] >= cut),
          linie = (l, f) =>
            l.length > 1
              ? `<path d="${pathOf(l)}" fill="none" stroke="${f}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`
              : '';
        s += linie(k < 0 ? P : P.slice(0, k), 'var(--swim)') + (k < 0 ? '' : linie(P.slice(Math.max(0, k - 1)), 'var(--ride)'));
        const e = P[P.length - 1];
        s += `<circle class="ring" cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="4.5" fill="${c(e[2])}"/>`;
      }
      el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${s}</svg>`;
    });
  };

  /* Punktwolke: pts [{x, y, t, rows, c}] */
  T.dotChart = function (el, o) {
    T.draw(el, w => {
      const h = o.h || 220,
        L = 44,
        R = 14,
        TT = o.yn ? 24 : 14,
        B = o.xn ? 40 : 28,
        X = v => L + ((v - o.x0) / (o.x1 - o.x0)) * (w - L - R),
        Y = v => TT + ((o.y1 - v) / (o.y1 - o.y0)) * (h - TT - B);
      let s = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(o.label || '')}">`;
      for (const v of o.yt || nice(o.y0, o.y1, 4))
        s += `<line class="grid" x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${esc(o.yf ? o.yf(v) : T.nf(v))}</text>`;
      for (const v of o.xt || nice(o.x0, o.x1, Math.min(6, w / 80)))
        s += `<text class="ax" x="${X(v)}" y="${h - B + 18}" text-anchor="middle">${esc(o.xf ? o.xf(v) : T.nf(v))}</text>`;
      s += `<text class="ax" x="${w - R}" y="${h - 5}" text-anchor="end">${esc(o.xn || '')}</text>${o.yn ? `<text class="ax" x="0" y="11">${esc(o.yn)}</text>` : ''}`;
      for (const r of o.refs || [])
        s +=
          r.x != null
            ? `<line class="ref" x1="${X(r.x)}" x2="${X(r.x)}" y1="${TT}" y2="${h - B}"/><text class="lb" x="${X(r.x) + (X(r.x) > w * 0.7 ? -6 : 6)}" y="${TT + 10}" text-anchor="${X(r.x) > w * 0.7 ? 'end' : 'start'}">${esc(r.t)}</text>`
            : `<line class="ref" x1="${L}" x2="${w - R}" y1="${Y(r.y)}" y2="${Y(r.y)}"/><text class="lb" x="${w - R}" y="${Y(r.y) - 5}" text-anchor="end">${esc(r.t)}</text>`;
      for (const q of o.lines || [])
        s += `<line x1="${X(q.x0)}" y1="${Y(q.y0)}" x2="${X(q.x1)}" y2="${Y(q.y1)}" stroke="${q.c}" stroke-width="2.6" stroke-linecap="round"${q.dash ? ' stroke-dasharray="6 5"' : ''}/>`;
      o.pts.forEach((p, i) => {
        s += `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${o.r || 5.5}" fill="${p.c || o.c}" class="ring"/><circle class="hit" data-i="${i}" cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="14" fill="transparent"/>`;
        if (p.lab)
          s += `<text class="lb" x="${X(p.x)}" y="${Y(p.y) - 10}" text-anchor="${X(p.x) > w - 70 ? 'end' : 'middle'}">${esc(p.lab)}</text>`;
      });
      el.innerHTML = s + '</svg>';
      el.onpointermove = e => {
        const t = e.target.closest('.hit');
        if (!t) return T.untip();
        const p = o.pts[+t.dataset.i];
        T.tip(e.clientX, e.clientY - 6, p.t, p.rows);
      };
      el.onpointerleave = T.untip;
    });
  };
  T.uhr = (v, dur) =>
    v >= 3600 || dur > 3600
      ? `${Math.floor(v / 3600)}:${String(Math.floor(v / 60) % 60).padStart(2, '0')}`
      : v % 60
        ? T.ms(v)
        : v / 60 + "'";
  T.legend = items =>
    `<ul class="legend">${items.map(([c, n, k]) => `<li><i class="${k || ''}" style="--c:${c}"></i>${esc(n)}</li>`).join('')}</ul>`;
  T.table = (head, rows, cls) =>
    `<div class="scroll"><table${cls ? ` class="${cls}"` : ''}><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td${i ? '' : ' class="name"'}>${c && c.html != null ? c.html : esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  // Erklärung und Tabelle zu einem Diagramm, zugeklappt
  T.mehr = (info, tab) =>
    info || tab
      ? `<details class="tabv"><summary>Details</summary>${info ? `<p class="muted sm">${esc(info)}</p>` : ''}${tab || ''}</details>`
      : '';
  // Diagramm mit Befund als Überschrift (leer, wenn er schon in der Zeile des Themas steht). kurz: höchstens eine Zeile, zum Beispiel
  // die Zahl der Messungen.
  // Alles Weitere gehört in o.info. o: legend, body (statt oder nach dem Diagramm), tab, wide, plot: false ohne Diagramm
  T.fig = (id, titel, kurz, o = {}) =>
    `<figure class="fig${o.wide ? ' wide' : ''}">${titel ? `<h3>${esc(titel)}</h3>` : ''}${kurz ? `<p class="muted sm">${esc(kurz)}</p>` : ''}${o.legend || ''}${o.plot === false ? '' : `<div class="plot" id="${id}"></div>`}${o.body || ''}${T.mehr(o.info, o.tab)}</figure>`;

  /* ---------- Belastungsprofil einer Einheit ---------- */
  const pcache = new Map();
  T.planOf = function (p) {
    // berechnetes Profil aus dem Workout-Text
    if (!p.code) return null;
    const ftp = T.ftpAt(T.S.cfg, p.date, p.in !== 0),
      k = ftp + '|' + p.sport + '|' + p.code;
    if (!pcache.has(k)) pcache.set(k, TM.plan(p.code, ftp, p.sport));
    const r = pcache.get(k);
    if (r) r.ftp = ftp;
    return r;
  };
  T.mini = function (p, w = 120, h = 28) {
    // kleine Form des Workouts
    const q = T.planOf(p);
    if (!q || !q.w.length) return '';
    const n = Math.min(w, 160),
      st = q.w.length / n;
    let d = `M0 ${h}`;
    for (let i = 0; i < n; i++) {
      let m = 0;
      for (let j = Math.floor(i * st); j < Math.floor((i + 1) * st) || j === Math.floor(i * st); j++) m = Math.max(m, q.w[j] || 0);
      d += `L${((i / n) * w).toFixed(1)} ${(h - Math.min(1, m / q.ftp / 1.3) * h).toFixed(1)}L${(((i + 1) / n) * w).toFixed(1)} ${(h - Math.min(1, m / q.ftp / 1.3) * h).toFixed(1)}`;
    }
    return `<svg class="mini" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}L${w} ${h}Z"/></svg>`;
  };
})();
