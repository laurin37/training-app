/* Saison auf der Übersicht: Rad-Fitness mit Prognose, Rennen als Fahnen, darunter die Phasen des Trainingsplans */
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
  // b: Phase, die im Verlauf hervorgehoben wird
  T.season = function (el, b) {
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
      const h = Math.round(Math.max(250, Math.min(380, w * 0.3))),
        bot = 28,
        top = Math.max(50, Math.min(small ? 84 : 118, 28 + 18 * ev.filter(e => e.date >= x0 && (!small || e.prio === 'A')).length)), // Platz für die Namen der Rennen
        V = L.filter(p => p.d >= x0),
        mx = Math.max(60, ...V.map(p => p.c)) * 1.02;
      const X = d => (D.diff(x0, d) / span) * w,
        Y = c => h - bot - (c / mx) * (h - bot - top),
        st = Math.max(1, Math.floor(V.length / (w / 2.5)));
      // Bis heute jeder Tag, die Prognose nur einmal je Woche: Das Auf und Ab einzelner Tage kennt sie nicht
      const past = V.filter((p, i) => p.d <= t && ((V.length - 1 - i) % st === 0 || p.d === t)),
        fut = V.filter((p, i) => p.d >= t && (D.diff(t, p.d) % 7 === 0 || i === V.length - 1)),
        P = past.concat(fut),
        base = h - bot;
      const line = a => T.pathOf(a.map(p => [X(p.d), Y(p.c)])),
        area = a => (a.length > 1 ? `${line(a)}L${X(a[a.length - 1].d).toFixed(1)} ${base}L${X(a[0].d).toFixed(1)} ${base}Z` : '');
      let s = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${nur ? 'Rad-Fitness' : 'Fitness'} seit ${esc(D.mid(x0))} und Prognose bis ${esc(D.mid(end))}">`;
      s += `<defs><linearGradient id="s-grad" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--paper)" stop-opacity=".95"/><stop offset="1" stop-color="var(--paper)" stop-opacity=".35"/></linearGradient></defs>`;
      if (b) {
        const a = Math.max(0, X(b.from)),
          e = Math.min(w, X(D.add(b.to, 1)));
        if (e > a) s += `<rect x="${a}" y="${top - 12}" width="${e - a}" height="${base - top + 12}" rx="6" class="phb"/>`;
      }
      const yt = T.nice(0, mx, 3).filter(v => v > 0);
      for (const v of yt) s += `<path d="M0 ${Y(v)}H${w}" class="sgrid"/>`;
      s += `<path d="${area(past)}" fill="url(#s-grad)"/><path d="${area(fut)}" fill="url(#s-grad)" opacity=".5"/>`;
      s += `<path d="${line(fut)}" class="route plan"/><path d="${line(past)}" class="route"/><path d="M0 ${base}H${w}" class="sbase"/>`;
      for (const v of yt) s += `<text x="${small ? 6 : 10}" y="${Y(v) - 5}" class="sax">${T.nf(v)}</text>`;
      // Monate, jeder an seinem Ersten
      const mb = (30.4 / span) * w,
        jeder = Math.max(1, Math.ceil(32 / mb));
      for (let m = D.first(x0), i = 0; m <= end; m = D.addM(m, 1), i++) {
        const x = X(m);
        if (m < x0 || i % jeder || x + 28 > w) continue;
        s += `<path d="M${x} ${base}v6" class="sbase"/><text x="${x + 4}" y="${base + 18}" class="sax">${D.MO[+m.slice(5, 7) - 1]}</text>`;
      }
      const B = T.blocks();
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
      s += `<path d="M${nx} ${ny}V${base}" class="nowl"/><circle cx="${nx}" cy="${ny}" r="7" class="nowd"/><text x="${nx + 7}" y="${base - 9}" class="nowt">Heute</text>`;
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
        const q = T.weekOf(B, p.d),
          x = ev.find(e => e.date <= p.d && (e.to || e.date) >= p.d);
        T.tip(e.clientX, r.top + 60, D.day(p.d) + p.d.slice(0, 4), [
          ['var(--ride)', T.nf(p.c), (nur ? 'Rad-Fitness' : 'Fitness') + (p.fut ? ' (Prognose)' : '')],
          ['', T.nf(p.f), 'Ermüdung'],
          ['', T.nf(T.formPct(p)) + ' %', 'Form'],
          ...(q ? [['', q.b.name, q.w ? q.w.t : '']] : []),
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

  /* ---------- Phasen des Trainingsplans ---------- */
  // Je Phase eine Karte mit den geplanten Radstunden jeder Woche. Antippen zeigt ihr Ziel und hebt sie im Verlauf hervor
  T.phasen = function (el, bild) {
    const B = T.blocks(),
      t = D.today(),
      std = w => Math.max(0, +w.h || 0),
      wo = b => (Array.isArray(b.weeks) ? b.weeks : []).filter(w => w && D.ok(w.from)),
      max = Math.max(1, ...B.flatMap(b => wo(b).map(std))),
      rennen = b => T.events().filter(e => !e.kind && /[AB]/.test(e.prio) && e.date >= b.from && e.date <= b.to),
      jetzt = B.findIndex(b => b.from <= t && t <= b.to);
    if (!B.length) return;
    el.innerHTML = `<h2>Trainingsphasen</h2><ol>${B.map((b, i) => {
      const r = rennen(b);
      return `<li style="flex-grow:${Math.max(2, wo(b).length)}"><button type="button" class="ph${b.to < t ? ' war' : i === jetzt ? ' jetzt' : ''}" data-a="phase" data-i="${i}" aria-expanded="false" aria-controls="phinfo"${i === jetzt ? ' aria-current="step"' : ''}><b>${esc(b.k || b.name)}</b><small>ab ${esc(D.short(b.from))}</small><span class="wo" aria-hidden="true">${wo(
        b
      )
        .map(
          w =>
            `<i${D.add(w.from, 6) < t ? ' class="war"' : w.from <= t ? ' class="jetzt"' : ''} style="height:${((std(w) / max) * 100).toFixed(0)}%"></i>`
        )
        .join(
          ''
        )}</span>${r.length ? `<span class="ziel" title="${esc(r.map(e => e.name).join(', '))}">${T.ic('flag')}</span>` : ''}</button></li>`;
    }).join('')}</ol><div id="phinfo" aria-live="polite"></div>`;
    // Auf schmalen Bildschirmen lassen sich die Karten schieben. Die laufende steht vorn, die davor schaut noch heraus
    const ol = T.$('ol', el),
      k = T.$$('li', el)[jetzt];
    if (k) ol.scrollLeft = k.offsetLeft - ol.offsetLeft - 44;
    T.ACT.phase = z => {
      const an = z.getAttribute('aria-expanded') !== 'true',
        b = B[+z.dataset.i],
        h = wo(b).map(std),
        r = rennen(b);
      for (const x of T.$$('.ph', el)) x.setAttribute('aria-expanded', String(an && x === z));
      T.$('#phinfo', el).innerHTML = an
        ? `<div><h3>${esc(b.name)}</h3><p class="muted sm">${esc(
            [
              `${D.short(b.from)} bis ${D.short(b.to)}`,
              h.some(Boolean) ? `${[Math.min(...h), Math.max(...h)].map(v => T.nf(v, v % 1 ? 1 : 0)).join(' bis ')} h Rad je Woche` : '',
              ...r.map(e => e.name)
            ]
              .filter(Boolean)
              .join(' · ')
          )}</p>${b.goal ? `<p>${esc(b.goal)}</p>` : ''}</div><button type="button" class="btn q" data-a="cal" data-m="woche" data-d="${esc(b.from)}">Zum Kalender</button>`
        : '';
      T.season(bild, an ? b : null);
    };
  };
})();
