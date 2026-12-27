/* Saisonprofil: Rad-Fitness als Höhenprofil, Rennen als Fahnen, Blöcke als Maßstabsleiste */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    esc = T.esc;
  // Einzeilige Beschriftungen so setzen, dass sich weder Texte noch Masten noch Kurve berühren
  function place(F, w, top) {
    const N = F.length,
      out = [],
      box = [],
      hit = (a, b, p) => a[0] < b[1] + p && a[1] > b[0] - p && a[2] < b[3] + 2 && a[3] > b[2] - 2;
    let n = 0;
    const C = F.map(f =>
      (f.px + f.tw + 18 < w ? [1, -1] : [-1])
        .map(r => {
          const x0 = r > 0 ? f.px + 14 : f.px - 14 - f.tw;
          return { r, x0, m: top(x0 - 6, x0 + f.tw + 6) };
        })
        .filter(c => c.x0 >= 4)
    );
    const dfs = i => {
      if (i === N) return true;
      const f = F[i];
      for (let off = 24; f.py - off > 14; off += 4)
        for (const c of C[i]) {
          if (++n > 40000) return false;
          const y = f.py - off,
            b = [c.x0, c.x0 + f.tw, y - 13, y + 5],
            p = [f.px - 1, f.px + 1, y - 13, f.py];
          if (b[3] > c.m - 6 || box.some(q => hit(b, q, 7) || hit(p, q, 3))) continue;
          box.push(b, p);
          out[i] = [y, c.r];
          if (dfs(i + 1)) return true;
          box.length -= 2;
          out.length = i;
        }
      return false;
    };
    return dfs(0) ? out : F.map(() => null);
  }
  T.season = function (el) {
    T.draw(el, w => {
      const nur = T.an('ride') && T.loadAll('ride').length ? 'ride' : '', // Rennen und Blockziele gelten dem Rad, also auch das Profil
        L = T.loadAll(nur),
        t = D.today(),
        small = w < 700;
      if (!L.length) {
        el.innerHTML = '';
        return;
      }
      const ev = T.events().filter(e => !e.kind),
        end = D.add(L[L.length - 1].d, small ? 4 : 10),
        i0 = L.findIndex(p => p.c > 3),
        x0 = small ? (T.blocks()[0] ? T.blocks()[0].from : L[0].d) : L[Math.max(0, i0 - 12)].d,
        span = D.diff(x0, end);
      const h = Math.round(Math.max(270, Math.min(410, w * 0.32))),
        bot = 44,
        top = small ? 84 : 118,
        V = L.filter(p => p.d >= x0),
        mx = Math.max(60, ...V.map(p => p.c)) * 1.02;
      const X = d => (D.diff(x0, d) / span) * w,
        Y = c => h - bot - (c / mx) * (h - bot - top),
        st = Math.max(1, Math.floor(V.length / (w / 2.5)));
      const P = V.filter((p, i) => i % st === 0 || p.d === t || i === V.length - 1),
        past = P.filter(p => p.d <= t),
        fut = P.filter(p => p.d >= t),
        base = h - bot;
      const line = (a, k = 1) => T.pathOf(a.map(p => [X(p.d), Y(p.c * k)])),
        area = (a, k) => (a.length ? `${line(a, k)}L${X(a[a.length - 1].d).toFixed(1)} ${base}L${X(a[0].d).toFixed(1)} ${base}Z` : '');
      const K = [1, 0.8, 0.61, 0.43, 0.26];
      let s = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Saisonprofil: Fitness seit ${esc(D.mid(x0))} und Prognose bis ${esc(D.mid(end))}">`;
      s += `<g>${K.map((k, i) => `<path d="${area(past, k)}" fill="var(--h${i + 1})"/>`).join('')}</g><g opacity=".36">${K.map((k, i) => `<path d="${area(fut, k)}" fill="var(--h${i + 1})"/>`).join('')}</g>`;
      s += `<g fill="none" stroke="var(--contour)" stroke-width="1">${K.slice(1)
        .map((k, i) => `<path d="${line(past, k)}" opacity="${0.35 + i * 0.1}"/><path d="${line(fut, k)}" opacity="${0.22 + i * 0.06}"/>`)
        .join('')}</g>`;
      s += `<path d="${line(fut)}" class="route plan"/><path d="${line(past)}" class="route"/>`;
      // Maßstabsleiste aus den Blöcken
      const B = T.blocks();
      s += `<rect x="0" y="${base}" width="${w}" height="${bot}" fill="var(--land)"/>`;
      B.forEach((b, i) => {
        const a = Math.max(0, X(b.from)),
          e = Math.min(w, X(D.add(b.to, 1)));
        s += `<rect x="${a}" y="${base}" width="${Math.max(0, e - a)}" height="9" fill="${i % 2 ? 'var(--land)' : 'var(--ink)'}" stroke="var(--ink)" stroke-width="1.2"/>`;
        const nm = [b.name, b.k, String(b.n)].find(x => x && x.length * 7.4 < e - a - 4);
        if (nm)
          s += `<text x="${(a + e) / 2}" y="${base + 28}" text-anchor="middle" class="sb${t >= b.from && t <= b.to ? ' cur' : ''}">${esc(nm)}</text>`;
      });
      if (!small && B[0]) {
        const a = X(B[0].from);
        if (a > 200) s += `<text x="${a - 12}" y="${base + 28}" text-anchor="end" class="sb">${esc(T.S.cfg.vorher || '')}</text>`;
      }
      // FTP-Messpunkte, die neuesten zuerst beschriften
      let lx = 1e9;
      for (const x of T.tests()
        .filter(x => x.ftp && x.date >= x0)
        .reverse()) {
        const px = X(x.date),
          py = Y(T.loadAt(x.date, nur).c);
        s += `<path d="M${px} ${py - 6}l6.5 11h-13z" class="trig"/>`;
        if (lx - px > 54 && px > 26) {
          s += `<text x="${px}" y="${py + 22}" text-anchor="middle" class="tl">${T.nf(x.ftp)} W</text>`;
          lx = px;
        }
      }
      // Rennen als Fahnen
      const nmOf = e => (small ? (e.kurz || e.name).replace(/ 20\d\d$/, '') : e.name),
        F = ev
          .filter(e => e.date >= x0)
          .map(e => {
            const nm = nmOf(e),
              l = T.loadAt(e.date, nur),
              dt = `${e.tent ? 'vsl. ' : ''}${D.short(e.date)}`;
            return { e, nm, dt, px: X(e.date), py: Y(l ? l.c : 0), tw: nm.length * 7.9 + dt.length * 7 + 6, A: e.prio === 'A' || e.done };
          });
      const big = small ? F.filter(f => f.e.prio === 'A') : F,
        pos = place(big, w, (a, b) => {
          let m = base;
          for (const p of P) {
            const q = X(p.d);
            if (q >= a && q <= b) m = Math.min(m, Y(p.c));
          }
          return m;
        });
      F.forEach(f => {
        const i = big.indexOf(f),
          q = i >= 0 ? pos[i] : null;
        if (!q) {
          s += `<path d="M${f.px} ${f.py}V${f.py - 18}" class="pole"/><path d="M${f.px} ${f.py - 18}l9 4-9 4z" class="pen${f.A ? ' a' : ''}"/>`;
          return;
        }
        const [y, r] = q,
          tx = f.px + 14 * r,
          an = r > 0 ? 'start' : 'end';
        s += `<path d="M${f.px} ${f.py}V${y - 12}" class="pole"/><path d="M${f.px} ${y - 12}l${11 * r} 4.5 ${-11 * r} 4.5z" class="pen${f.A ? ' a' : ''}"/><text x="${tx}" y="${y - 2}" text-anchor="${an}" class="fl">${esc(f.nm)} <tspan class="fd">${esc(f.dt)}</tspan></text>`;
      });
      const now = T.loadAt(t, nur),
        nx = X(t),
        ny = Y(now.c);
      s += `<path d="M${nx} ${ny}V${base + 9}" class="nowl"/><circle cx="${nx}" cy="${ny}" r="7" class="nowd"/><text x="${nx + 7}" y="${base - 9}" class="nowt">Heute</text>`;
      s += `<line class="cross" x1="0" x2="0" y1="20" y2="${base}" visibility="hidden"/><rect class="hit" x="0" y="0" width="${w}" height="${h}" fill="transparent"/></svg>`;
      el.innerHTML = s;
      const cr = T.$('.cross', el),
        hit = T.$('.hit', el);
      hit.onpointermove = e => {
        const r = el.getBoundingClientRect(),
          i = Math.round(((e.clientX - r.left) / w) * span),
          p = V[Math.max(0, Math.min(V.length - 1, i))];
        if (!p) return;
        cr.setAttribute('x1', X(p.d));
        cr.setAttribute('x2', X(p.d));
        cr.setAttribute('visibility', 'visible');
        const b = T.weekOf(B, p.d),
          x = ev.find(q => q.date <= p.d && (q.to || q.date) >= p.d);
        T.tip(e.clientX, r.top + 60, D.day(p.d) + p.d.slice(0, 4), [
          ['var(--ride)', T.nf(p.c), (nur ? 'Rad-Fitness' : 'Fitness') + (p.fut ? ' (Prognose)' : '')],
          ['', T.nf(p.f), 'Ermüdung'],
          ['', T.nf(T.formPct(p)) + ' %', 'Form'],
          ...(b ? [['', b.b.name, b.w ? b.w.t : '']] : []),
          ...(x ? [['', x.name, x.goal || x.res || '']] : [])
        ]);
      };
      hit.onpointerleave = () => {
        cr.setAttribute('visibility', 'hidden');
        T.untip();
      };
      hit.onclick = e => {
        const r = el.getBoundingClientRect(),
          d = D.add(x0, Math.round(((e.clientX - r.left) / w) * span));
        T.openWeek(d);
      };
    });
  };
})();
