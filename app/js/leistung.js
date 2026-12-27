/* Was du gerade kannst, geschätzt aus gefahrenen Einheiten: wie lange du deine FTP hältst, VO2max und Zeiten auf Strecken.
   Ohne Oberfläche, läuft auch in Node.

   Alles hier ist eine Schätzung, deshalb steht immer eine Spanne oder ein „mindestens“ dabei: Im Training fährt man selten
   bis zum Anschlag, und eine Fahrt zeigt nur, was mindestens geht. */
(function (g) {
  'use strict';
  const T = g.T,
    D = T.D,
    L = (T.L = {});
  L.A = {
    nah: 0.97, // ab diesem Anteil gilt ein Stück als „an der FTP“, denn ein FTP-Test ist nur auf etwa 3 % genau
    ab: 600, // kürzere Stücke sagen nichts darüber, wie lange die FTP zu halten ist
    // VO2max aus den besten 5 Minuten: 16,6 + 8,87 · W/kg (Sitko 2022, 46 Radfahrer). Eine Nachprüfung im Labor maß im Mittel
    // 6,7 mehr (Borszcz 2024), deshalb reicht die Schätzung vom einen bis zum anderen
    vo2: [16.6, 8.87, 6.7],
    voll: 1.2, // so viel mal FTP zeigen volle 5 Minuten üblicherweise. Darunter war es eher ein Trainingsblock
    // Strecke: Gleichgewicht aus Luft, Rollen und Steigung (Martin 1998)
    rad: 9, // kg für Rad, Kleidung und Flaschen
    rollen: 0.005,
    luft: 1.2, // kg/m³
    antrieb: 0.97, // was von den Watt am Pedal am Hinterrad ankommt
    steil: 0.04, // so steil geht es im Schnitt bergauf und bergab
    runter: 0.5, // Watt bergab, gemessen an den Watt bergauf und in der Ebene
    vmax: 15, // m/s, schneller geht es bergab im Schnitt nicht
    gruppe: 0.7, // Luftwiderstand im Windschatten
    // Bevor es eigene Fahrten gibt: Luftwiderstand allein (m²) und typischer Fehler der Zeit. Zählt so viel wie so viele Fahrten
    cda: 0.38,
    fehler: 0.07,
    vor: 3,
    // Schnitt in % der FTP, wenn man voll fährt: 50 min die ganze, 2 h 89 %, 3 h 85 %, 5 h 79 %, dazu die Unsicherheit
    voll50: [3000, 0.13, 0.06],
    ftpFehler: 0.05 // ohne FTP-Modell
  };
  const A = L.A,
    Z80 = 1.2816, // 80 % der Normalverteilung liegen innerhalb von ± 1,28
    med = l => {
      const s = l.slice().sort((a, b) => a - b),
        m = s.length >> 1;
      return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
    },
    // Nullstelle von f zwischen u und o (Regula falsi mit der Verbesserung nach Illinois). Liegt keine dazwischen, der nähere Rand
    nullstelle = (f, u, o) => {
      let a = f(u),
        b = f(o);
      if (a * b > 0) return Math.abs(a) < Math.abs(b) ? u : o;
      for (let i = 0; i < 30 && Math.abs(b) > 1e-6; i++) {
        const x = (u * b - o * a) / (b - a),
          y = f(x);
        if (y * b < 0) [u, a] = [o, b];
        else a /= 2;
        [o, b] = [x, y];
      }
      return o;
    };
  // Gewicht an einem Tag: letzte Messung davor, sonst die erste, sonst das eingestellte
  L.kg = (cfg, tag) => {
    const l = (Array.isArray(cfg.kgHist) ? cfg.kgHist : []).filter(x => x && D.ok(x.from) && x.kg > 0);
    return +(l.filter(x => x.from <= tag).pop() || l[0] || cfg).kg || 0;
  };
  const gefahren = acts => acts.filter(a => a.sport === 'ride' && !a.cm);

  /* ---------- FTP halten ---------- */
  // Längstes Stück einer Fahrt an der FTP, die an dem Tag und an diesem Ort galt: { s, w, p }. null, wenn es keins gab
  L.halten = (a, cfg) => {
    const f = T.ftpAt(cfg, a.date, !!a.in),
      l = (a.iv || [])
        .map(i => [i[1], i[2]])
        .concat(Object.entries(a.best || {}).map(([s, w]) => [+s, w]))
        .filter(([s, w]) => s >= A.ab && w >= A.nah * f);
    if (!l.length) return null;
    const [s, w] = l.reduce((m, x) => (x[0] > m[0] ? x : m));
    return { s, w, p: w / f };
  };
  // Alle Fahrten mit so einem Stück, dazu n: wie viele Fahrten Leistungswerte haben
  L.gehalten = (acts, cfg) => {
    const F = gefahren(acts).filter(a => a.best);
    return {
      n: F.length,
      l: F.map(a => {
        const x = L.halten(a, cfg);
        return x && { a, ...x };
      }).filter(Boolean)
    };
  };
  const laengstes = l => l.reduce((m, x) => (!m || x.s > m.s ? x : m), null);

  /* ---------- VO2max ---------- */
  L.vo2 = (w, kg) => {
    const lo = A.vo2[0] + (A.vo2[1] * w) / kg;
    return { lo, hi: lo + A.vo2[2] };
  };
  // Beste 5 Minuten je Fahrt, draußen auf den Trainer umgerechnet. voll: Test oder klar über dem, was im Training üblich ist
  L.fuenf = (acts, cfg, tests = []) => {
    const test = new Set(tests.filter(x => x.kind !== 'ref').map(x => x.date));
    return gefahren(acts)
      .filter(a => a.best && a.best[300] > 0 && L.kg(cfg, a.date))
      .map(a => {
        const w = a.best[300] / (a.in ? 1 : T.outF(cfg)),
          kg = L.kg(cfg, a.date);
        return { a, w, kg, x: w / kg, voll: test.has(a.date) || a.best[300] >= A.voll * T.ftpAt(cfg, a.date, !!a.in), ...L.vo2(w, kg) };
      });
  };
  const staerkste = l => l.reduce((m, x) => (!m || x.x > m.x ? x : m), null);
  // Je vier Wochen der beste Wert, die letzten vier enden heute
  L.vo2Verlauf = (l, von, bis) => {
    const o = [];
    for (let b = bis; b >= von; b = D.add(b, -28)) {
      const x = staerkste(l.filter(y => y.a.date <= b && y.a.date > D.add(b, -28) && y.a.date >= von));
      if (x) o.unshift(x);
    }
    return o;
  };
  // Stand heute aus den letzten 12 Wochen: { halten, n, vo2 }, jeweils null ohne Daten
  L.stand = (acts, cfg, tests, heute) => {
    const l = acts.filter(a => a.date <= heute && a.date > D.add(heute, -84)),
      h = L.gehalten(l, cfg);
    return { n: h.n, halten: laengstes(h.l), vo2: staerkste(L.fuenf(l, cfg, tests)) };
  };

  /* ---------- Zeit auf einer Strecke ---------- */
  // Tempo in m/s, bei dem sich Antrieb und Widerstand die Waage halten. Das Näherungsverfahren (Newton) beginnt sicher über dem Ergebnis
  const tempo = (w, kg, cda, steigung) => {
    const a = 0.5 * A.luft * cda,
      b = 9.81 * kg * (A.rollen + steigung),
      p = w * A.antrieb;
    let v = Math.cbrt(p / a) + Math.sqrt(Math.max(0, -b / a));
    for (let i = 0, d = 1; i < 20 && d > 1e-6; i++) {
      d = (a * v ** 3 + b * v - p) / (3 * a * v * v + b);
      v -= d;
    }
    return Math.min(v, A.vmax);
  };
  // o: { km, hm, kg (mit Rad), cda }, w: Watt im Schnitt. Die Strecke zerfällt in bergauf, eben und bergab
  L.zeit = (o, w) => {
    const m = o.km * 1000,
      steil = Math.max(A.steil, (2 * (o.hm || 0)) / m),
      berg = (o.hm || 0) / steil,
      lauf = p => {
        const t = (berg ? berg / tempo(p, o.kg, o.cda, steil) : 0) + (m - 2 * berg) / tempo(p, o.kg, o.cda, 0),
          ab = berg ? berg / tempo(p * A.runter, o.kg, o.cda, -steil) : 0;
        return { s: t + ab, w: (p * t + p * A.runter * ab) / (t + ab) };
      };
    return berg ? lauf(nullstelle(p => lauf(p).w / w - 1, w, w / A.runter)).s : lauf(w).s;
  };
  // Wie viele Watt im Schnitt es für diese Zeit braucht, und welcher Luftwiderstand zu einer gefahrenen Zeit passt
  L.watt = (o, sek) => Math.exp(nullstelle(x => Math.log(L.zeit(o, Math.exp(x)) / sek), Math.log(20), Math.log(900)));
  const cdaAus = (o, w, sek) =>
    Math.exp(nullstelle(x => Math.log(L.zeit({ ...o, cda: Math.exp(x) }, w) / sek), Math.log(0.1), Math.log(1.2)));
  // Schnitt in Teilen der FTP, der sich über diese Dauer halten lässt
  L.anteil = sek => (Math.max(300, sek) / A.voll50[0]) ** -A.voll50[1];

  // Lange Fahrten draußen, an denen sich ablesen lässt, wie schnell du mit deinen Watt bist
  const eigene = (acts, heute) =>
    gefahren(acts).filter(a => {
      const v = a.km / (a.sec / 3600);
      return !a.in && a.date <= heute && a.date > D.add(heute, -365) && a.w > 60 && a.sec >= 3600 && a.km >= 20 && a.hm > 0 && v > 12 && v < 50; // prettier-ignore
    });
  // Modell aus deinen Fahrten: cda Luftwiderstand (darin steckt auch Wind und Verkehr), sd Fehler der Zeit, n Zahl der Fahrten,
  // hoch: Faktor, wenn du auf einer langen Fahrt schon mehr gehalten hast, als L.anteil annimmt
  L.strecke = (acts, cfg, heute) => {
    const F = eigene(acts, heute).map(a => {
        const o = { km: a.km, hm: a.hm, kg: L.kg(cfg, a.date) + A.rad };
        return { a, o, cda: cdaAus(o, a.w, a.sec) };
      }),
      n = F.length,
      cda = Math.exp(((n ? n * med(F.map(x => Math.log(x.cda))) : 0) + A.vor * Math.log(A.cda)) / (n + A.vor));
    for (const x of F) x.e = Math.log(L.zeit({ ...x.o, cda }, x.a.w) / x.a.sec);
    const hoch = gefahren(acts)
      .filter(a => a.w > 0 && a.sec >= 4500 && a.date <= heute && a.date > D.add(heute, -180))
      .map(a => a.w / T.ftpAt(cfg, a.date, !!a.in) / L.anteil(a.sec));
    return {
      n,
      cda,
      sd: Math.sqrt((T.sum(F, x => x.e ** 2) + A.vor * A.fehler ** 2) / (n + A.vor)),
      hoch: Math.min(1.1, Math.max(1, ...hoch)),
      fahrten: F
    };
  };
  // M: Modell aus L.strecke, o: { km, hm, kg (ohne Rad), ftp (draußen, am Tag des Rennens), sf (deren Unsicherheit) }.
  // In 8 von 10 Fällen liegt die Zeit zwischen lo und hi. w: Watt im Schnitt, p: Anteil an der FTP
  L.prognose = (M, o, gruppe) => {
    const q = { km: o.km, hm: o.hm, kg: o.kg + A.rad, cda: M.cda * (gruppe ? A.gruppe : 1) };
    let s = 10800,
      w = 0;
    // Wie viel du hältst, hängt von der Dauer ab, und die Dauer davon, wie viel du hältst
    for (let i = 0; i < 12; i++) {
      w = o.ftp * L.anteil(s) * M.hoch;
      s = L.zeit(q, w);
    }
    const k = Math.log(s / L.zeit(q, w * 1.05)) / Math.log(1.05),
      sd = Math.hypot(M.sd, k * Math.hypot(o.sf ?? A.ftpFehler, A.voll50[2]));
    return { s, lo: s * Math.exp(-Z80 * sd), hi: s * Math.exp(Z80 * sd), w, p: w / o.ftp, q };
  };

  /* ---------- Rennen lesen ---------- */
  // „1.000“ sind tausend, „42,2“ und „42.2“ gut zweiundvierzig
  const zahl = s => parseFloat(s.replace(/\.(?=\d{3}(?!\d))/g, '').replace(',', '.'));
  // „100 km, 1.000 hm“ in { km, hm }. hm ist null, wenn keine dabeistehen
  L.lies = text => {
    const f = einheit => (String(text || '').match(new RegExp(`(\\d[\\d.,]*)\\s*(?:${einheit})(?![a-zäöü])`, 'i')) || [])[1],
      km = f('km|kilometer'),
      hm = f('hm|höhenmeter');
    return km && zahl(km) > 0 ? { km: zahl(km), hm: hm ? zahl(hm) : null } : null;
  };
  // Zielzeit in Sekunden: „unter 3:10 h“, „4 Stunden“, „58 min“. Sonst null
  L.ziel = text => {
    const t = String(text || ''),
      a = t.match(/(\d{1,2}):(\d\d)(?::(\d\d))?/),
      h = t.match(/(\d+(?:[.,]\d+)?)\s*(?:h|std|stunden?)(?![a-zäöü])/i),
      m = t.match(/(\d+)\s*(?:min|minuten?)(?![a-zäöü])/i);
    if (a) return +a[1] * 3600 + +a[2] * 60 + +(a[3] || 0);
    return (h ? zahl(h[1]) * 3600 : 0) + (m ? +m[1] * 60 : 0) || null;
  };
  // Eine Strecke fürs Rad? Laufrennen haben oft auch nur eine Zahl mit „km“. Was im Kalender steht, geht vor
  L.istRad = (e, plans = []) => {
    const p = plans.find(x => x.date === e.date && x.type === 'race');
    if (e.kind || e.bereich) return false;
    if (p) return p.sport === 'ride';
    return !/lauf\b|\b(halb)?marathon\b|\brun\b|triathlon|ironman|schwimm/i.test([e.name, e.dist].join(' ')); // „Radmarathon“ bleibt
  };
  // Alles zu einem Rennen: Zeit allein und in der Gruppe, dazu die Watt fürs Ziel. null ohne Strecke fürs Rad.
  // o: { modell: L.strecke(…), ftp: FTP-Modell oder null, cfg, heute, plans }
  L.rennen = (e, o) => {
    const x = L.istRad(e, o.plans) && L.lies(e.dist);
    if (!x || x.km < 10 || x.km > 1000 || (x.hm || 0) > x.km * 60) return null;
    return L.rechne({ ...x, tag: e.date, ziel: L.ziel(e.goal) }, o);
  };
  L.rechne = ({ km, hm, tag, ziel }, { modell, ftp, cfg, heute }) => {
    const kg = L.kg(cfg, heute),
      r = ftp && tag >= heute && tag <= ftp.bis ? ftp.at(tag) : null,
      aussen = T.ftpAt(cfg, heute, false) / T.ftpAt(cfg, heute, true),
      f = r ? r.w * aussen : T.ftpAt(cfg, tag, false),
      q = { km, hm: hm || 0, kg, ftp: f, sf: r ? Math.log(r.hi / r.lo) / (2 * Z80) : A.ftpFehler };
    if (!kg) return null;
    const [allein, gruppe] = [0, 1].map(k => {
      const x = L.prognose(modell, q, k),
        w = ziel ? L.watt(x.q, ziel) : null;
      return { ...x, ...(w ? { braucht: w, teil: w / f } : {}) };
    });
    // Mehr als das hält über diese Dauer kaum jemand
    return { km, hm, ziel, ftp: f, allein, gruppe, voll: ziel ? L.anteil(ziel) * modell.hoch : null, n: modell.n };
  };

  // Dasselbe in Worten: { zeit, ziel, wie }. ziel fehlt ohne Zielzeit und wenn sie mit keiner Leistung der Welt zu schaffen wäre
  L.text = (r, kg) => {
    const W = x => `${T.nf(x)}\u00a0W`,
      rund = s => T.hm(s < 5400 ? s : Math.round(s / 300) * 300),
      spanne = x => {
        const [a, b] = [rund(x.lo), rund(x.hi)];
        return `${a.slice(-1) === b.slice(-1) ? a.replace(/ \D+$/, '') : a} bis ${b}`;
      },
      { allein: a, gruppe: g } = r;
    return {
      zeit: `Allein ${spanne(a)}, in einer Gruppe ${spanne(g)}${r.hm == null ? ', ohne Höhenmeter gerechnet' : ''}`,
      ziel:
        r.ziel && a.braucht < 890 && g.braucht > 30
          ? `Für ${T.hm(r.ziel)} brauchst du allein ${W(a.braucht)}, in einer Gruppe ${W(g.braucht)}. So lange hältst du etwa ${W(r.voll * r.ftp)}.`
          : '',
      wie: `${r.hm == null ? 'Mit Höhenmetern dauert es länger. Trag sie mit ein, bei einem Rennen zum Beispiel als „100 km, 1.000 hm“. ' : ''}Angenommen: Du fährst voll, im Schnitt ${T.nf(a.p * 100)}\u00a0% deiner FTP draußen an dem Tag (${W(r.ftp)}), wiegst ${T.nf(kg, kg % 1 ? 1 : 0)} kg, dazu ${A.rad} kg für Rad und Flaschen, und es weht kaum Wind. In der Gruppe ist der Luftwiderstand ${T.nf((1 - A.gruppe) * 100)}\u00a0% kleiner. ${
        r.n
          ? `Wie schnell du mit deinen Watt bist, zeigen ${r.n === 1 ? 'eine Fahrt' : `${T.nf(r.n)} Fahrten`} ab einer Stunde draußen.${r.n < 5 ? ' Mit jeder weiteren wird es genauer.' : ''}`
          : 'Bisher gelten übliche Werte. Mit eigenen Fahrten draußen ab einer Stunde, mit Watt und Höhenmetern, wird es genauer.'
      } In 8 von 10 Fällen sollte deine Zeit in der Spanne liegen.`
    };
  };

  if (typeof module !== 'undefined') module.exports = L;
})(typeof globalThis !== 'undefined' ? globalThis : this);
