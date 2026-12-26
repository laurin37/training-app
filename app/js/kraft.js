/* Krafttraining ohne Oberfläche: Übungen, Verlauf, Vorschläge, Bestwerte, Trainingspläne. Läuft in der Seite und in Node.
   Trainingsplan (gym/<id>.json): { name, seit, info, tage: [{ id, name, type, info, ex: [Übung] }], aus: [[Zeit, Training]] }
   Übung: n Name, s Sätze, w [von, bis] Wiederholungen, p Pause in s, kg Gewicht, ab Tag oder Zeit, ab der dieses Gewicht gilt,
   st Steigerung in kg, auf Aufwärmsätze, rir Wiederholungen in Reserve, info Hinweis, alt frühere Namen */
(function (g) {
  'use strict';
  const T = g.T || (g.T = {}),
    D = T.D,
    K = (T.K = {});

  // Vergleicht Namen ohne Groß- und Kleinschreibung und Satzzeichen: „Lat-Zug“ ist „lat zug“
  K.key = n =>
    String(n == null ? '' : n)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();

  /* ---------- Zahlen und Sätze als Text ---------- */
  // Gewichte mit so vielen Nachkommastellen wie nötig: 60 · 62,5 · 61,25
  K.zahl = x => T.nf(x, Math.min(2, (String(+(+x).toFixed(2)).split('.')[1] || '').length));
  // n: Name der Übung, bei Unterarmstütz und Ähnlichem zählen Sekunden statt Wiederholungen
  K.zeit = n => /plank|unterarmstütz|\bhold\b|\bhalten\b|wandsitz|wall.?sit/.test(K.key(n));
  K.satz = (kg, r, n) => (kg > 0 ? `${K.zahl(kg)} kg × ${r}${K.zeit(n) ? ' s' : ''}` : `${r} ${K.zeit(n) ? 's' : 'Wdh.'}`);
  // Gleiche Gewichte zusammengefasst: „60 kg × 8, 8, 7“
  K.saetze = (l, n) => {
    const o = [];
    for (const [kg, r] of l) {
      const z = o[o.length - 1];
      if (z && z[0] === kg) z[1].push(r);
      else o.push([kg, [r]]);
    }
    return o.map(([kg, r]) => K.satz(kg, r.join(', '), n)).join(' · ');
  };
  K.pause = s => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
  // Zielbereich: „3 × 6–8“
  K.ziel = e => `${e.s} × ${e.w[0] === e.w[1] ? e.w[0] : e.w.join('–')}${K.zeit(e.n) ? ' s' : ''}`;
  // Kurzform für den Kalender: „OK 1“
  K.kurz = n =>
    String(n)
      .replace(/^(.+?)[,(].*$/, '$1')
      .replace(/oberkörper/i, 'OK')
      .replace(/unterkörper/i, 'UK')
      .replace(/ganzkörper/i, 'GK')
      .replace(/krafttraining/i, 'Kraft')
      .trim()
      .slice(0, 6)
      .trim();

  /* ---------- Übungen ---------- */
  K.GRUPPEN = {
    brust: 'Brust',
    ruecken: 'Rücken',
    schulter: 'Schultern',
    bizeps: 'Bizeps',
    trizeps: 'Trizeps',
    quad: 'Oberschenkel vorn',
    ham: 'Oberschenkel hinten',
    po: 'Gesäß und Hüfte',
    waden: 'Waden',
    rumpf: 'Rumpf'
  };
  const UNTEN = ['quad', 'ham', 'po', 'waden'];
  // [Muster, Hauptmuskeln, Hilfsmuskeln, Schwere von 1 leicht bis 3 schwer]. Die erste passende Zeile gilt
  const REGELN = [
    [/rumän|romanian|\brdl\b|stiff|straight.?leg/, 'ham', 'po ruecken', 2],
    [/hip.?(thrust|ext)|glute|hüft(heb|streck)|beckenheb|swing|pull.?through/, 'po', 'ham', 2],
    [/kreuzheb|deadlift|rack.?pull/, 'ham po', 'ruecken quad', 3],
    [/waden|calf|calves/, 'waden', '', 1],
    [/bulgar|split.?(squat|kniebeug)|lunge|ausfallschritt|step.?up/, 'quad po', 'ham', 2],
    [/hack|kniebeug|squat|beinpress|leg.?press/, 'quad', 'po ham', 3],
    [/beinstreck|(leg|knee).?ext/, 'quad', '', 1],
    [/beinbeug|leg.?curl|hamstring|nordic/, 'ham', '', 1],
    [/adduk|abduk|\b(ad|ab)duct|hip.?stab|cable.?kickback/, 'po', '', 1],
    [/face.?pull|reverse.?(fl|butterfl|pec)|butterfly.?reverse|rear.?delt|hintere schulter|vorgebeugt\S* seith/, 'schulter', 'ruecken', 1],
    [/seith|frontheb|(lateral|side|front).?raise/, 'schulter', '', 1],
    [/shrug|schulterheb|nackenheb/, 'ruecken', '', 1],
    [/aufrecht\S* ruder|upright.?row/, 'schulter', 'bizeps', 2],
    [
      /schulter(drück|press)|(overhead|shoulder|military|arnold|push|landmine|(seated|standing)( barbell| dumbbell)?).?press|\bohp\b|überkopfdrück/,
      'schulter',
      'trizeps',
      3
    ],
    [
      /crunch|sit.?up|plank|unterarmstütz|bauch|\babs?\b|beinheb|(leg|knee).?raise|twist|rumpf|\bcore\b|pallof|dead.?bug|wood.?chop|roll.?out/,
      'rumpf',
      '',
      1
    ],
    [/trizeps|tricep|push.?down|skull|french|stirndrück|overhead.?ext/, 'trizeps', '', 1],
    [/curl|bizeps|bicep/, 'bizeps', '', 1],
    [/\beng\S* bank|close.?grip.*(bench|press)/, 'trizeps', 'brust schulter', 2],
    [/\bdips?\b|beugestütz/, 'brust trizeps', 'schulter', 2],
    [/fliegend|\bfl(y|ies|ye)|butterfl|pec.?deck|cross.?over/, 'brust', '', 1],
    [/schräg|incline|brustpress|chest.?press|liegestütz|push.?up/, 'brust', 'trizeps schulter', 2],
    [/bankdrück|bench|floor.?press/, 'brust', 'trizeps schulter', 3],
    [/überz(ug|üg)|pullover|straight.?arm/, 'ruecken', '', 1],
    [/klimmz|(chin|pull).?up/, 'ruecken', 'bizeps', 3],
    [/lat.?(zug|zieh|pull)|pull.?down/, 'ruecken', 'bizeps', 2],
    [/ruder|\brow/, 'ruecken', 'bizeps schulter', 2],
    [/hyperext|rückenstreck|back.?ext|good.?morning/, 'ruecken', 'po ham', 1]
  ];
  const GERAET = /kurzhantel|\bkh\b|dumbbell|\bdb\b|maschine|machine|kabel|cable|assist|unterstütz/;
  const merk = new Map();
  // Muskeln und Schwere aus dem Namen, deutsch oder englisch. Unbekannte Übungen zählen zu keiner Gruppe
  K.uebung = n => {
    const k = K.key(n);
    if (!merk.has(k)) {
      const [, a, b, c] = REGELN.find(r => r[0].test(k)) || [0, '', '', 1],
        l = s => s.split(' ').filter(Boolean);
      merk.set(k, { haupt: l(a), hilf: l(b), schwer: c === 3 && GERAET.test(k) ? 2 : c });
    }
    return merk.get(k);
  };
  // Bei Übungen mit Unterstützung ist das Gewicht die Hilfe: weniger ist besser
  K.hilfe = n => /assist|unterstütz|gravitron|mit hilfe/.test(K.key(n));
  // Ohne Gewicht üblich: Hier darf das Feld leer bleiben
  K.eigen = n =>
    !K.hilfe(n) &&
    /klimmz|(chin|pull|push|sit).?up|\bdips?\b|liegestütz|crunch|plank|unterarmstütz|beinheb|(leg|knee).?raise|dead.?bug|rückenstreck|hyperext|step.?up/.test(
      K.key(n)
    );
  K.oben = n => K.uebung(n).haupt.some(m => !UNTEN.includes(m) && m !== 'rumpf');
  K.unten = n => K.uebung(n).haupt.some(m => UNTEN.includes(m));
  // Pause in Sekunden: leicht 2:00, mittel 2:30, schwer 3:00
  K.PAUSE = { 1: 120, 2: 150, 3: 180 };
  K.UEBUNGEN = (
    'Kniebeuge,Frontkniebeuge,Beinpresse,Hackenschmidt,Bulgarische Kniebeuge,Ausfallschritte,Step-ups,Beinstrecker,' +
    'Kreuzheben,Rumänisches Kreuzheben,Beinbeuger liegend,Beinbeuger sitzend,Hip Thrust,Wadenheben stehend,Wadenheben sitzend,' +
    'Adduktoren,Abduktoren,Bankdrücken,Bankdrücken mit Kurzhanteln,Schrägbankdrücken,Schrägbankdrücken mit Kurzhanteln,Brustpresse,' +
    'Butterfly,Fliegende am Kabel,Liegestütz,Dips,Klimmzüge,Klimmzüge mit Unterstützung,Latzug,Latzug eng,Rudern mit Langhantel,' +
    'Rudern mit Kurzhantel,Rudern am Kabel,Rudern an der Maschine,Überzüge am Kabel,Face Pulls,Schulterdrücken,' +
    'Schulterdrücken mit Kurzhanteln,Seitheben,Seitheben am Kabel,Reverse Butterfly,Shrugs,Bizepscurls,Bizepscurls am Kabel,' +
    'Hammercurls,Trizepsdrücken am Kabel,Trizepsdrücken über Kopf,Stirndrücken,Crunches,Beinheben hängend,Unterarmstütz,Pallof Press,' +
    'Rückenstrecker'
  ).split(',');

  /* ---------- Trainingspläne lesen ---------- */
  // Claude und die App schreiben diese Dateien. Danach ist jedes Feld da und gültig, egal was in der Datei fehlt oder falsch ist
  const text = x => (x == null || typeof x === 'object' ? '' : String(x).trim()),
    zahl = (x, von, bis, sonst) => (x != null && x !== '' && +x >= von && +x <= bis ? +x : sonst),
    zeit = x => (D.ok(text(x).slice(0, 10)) ? text(x).slice(0, 19) : ''), // Tag oder Tag mit Uhrzeit
    liste = x => (Array.isArray(x) ? x : []);
  K.ARTEN = ['ok', 'uk', 'kraft'];
  K.ex = (e, i) => {
    const n = text(e.n) || 'Übung',
      w = Array.isArray(e.w) ? e.w : [e.w],
      a = Math.round(zahl(w[0], 1, 600, 8)),
      b = Math.round(zahl(w.length > 1 ? w[1] : w[0], 1, 600, Math.max(a, 12)));
    return {
      i,
      n,
      s: Math.round(zahl(e.s, 1, 20, 3)),
      w: [Math.min(a, b), Math.max(a, b)],
      p: Math.round(zahl(e.p, 0, 1200, K.PAUSE[K.uebung(n).schwer])),
      kg: zahl(e.kg, 0, 1000, null),
      ab: zeit(e.ab),
      st: zahl(e.st, 0.1, 50, null),
      auf: Math.round(zahl(e.auf, 0, 4, 0)),
      rir: zahl(e.rir, 0, 5, null),
      info: text(e.info),
      alt: liste(e.alt).map(text).filter(Boolean)
    };
  };
  K.plan = o => {
    const tage = liste(o.tage)
      .map((t, i) => t && typeof t === 'object' && { t, i })
      .filter(Boolean)
      .map(({ t, i }) => ({
        i, // Stelle in der Datei, auch bei den Übungen
        plan: o.id,
        id: text(t.id) || 't' + (i + 1),
        name: text(t.name) || 'Training ' + (i + 1),
        type: K.ARTEN.includes(t.type) ? t.type : 'kraft',
        info: text(t.info),
        ex: liste(t.ex)
          .map((e, k) => e && typeof e === 'object' && K.ex(e, k))
          .filter(Boolean)
      }));
    return {
      id: o.id,
      name: text(o.name) || 'Trainingsplan',
      seit: zeit(o.seit),
      info: text(o.info),
      tage,
      aus: liste(o.aus).filter(x => Array.isArray(x) && zeit(x[0]))
    };
  };
  // Immer genau ein Plan ist aktiv: der, dessen „seit“ als Letztes erreicht ist. jetzt: 2027-01-31T18:30
  K.aktiv = (l, jetzt) =>
    l.filter(p => p.seit && p.seit <= jetzt).sort((a, b) => (a.seit < b.seit ? 1 : -1))[0] || l.find(p => !p.seit) || l[0] || null;
  // Geschätzte Dauer in s: 45 s je Satz, seine Pause und eine Minute Umbau je Übung
  K.dauer = t => t.ex.reduce((s, e) => s + e.s * (45 + e.p) + 60, 0);

  /* ---------- Verlauf je Übung ---------- */
  const saetzeVon = (a, i) => {
    const l = T.leseSaetze(liste(a.k)[i] || '');
    if (l.length) return l;
    const [, n, kg, r] = a.ex[i]; // ältere Einträge kennen nur den besten Satz
    return +r > 0 ? Array.from({ length: Math.min(20, Math.round(+n) || 1) }, () => [+kg || 0, +r]) : [];
  };
  // Frühere Namen aus den Plänen, damit eine umbenannte Übung ihren Verlauf behält
  K.namen = plaene => {
    const m = new Map();
    for (const p of plaene) for (const t of p.tage) for (const e of t.ex) for (const a of e.alt) m.set(K.key(a), e.n);
    return m;
  };
  // Map: Schlüssel der Übung → [{ n Name, d Tag, a Einheit, s [[kg, Wdh.]], rir [] }], aufsteigend nach Datum. acts muss sortiert sein.
  // „Unknown“ aus alten Importen ist mal diese, mal jene Übung und hat deshalb keinen Verlauf, mit alle steht es trotzdem dabei
  K.verlauf = (acts, namen = new Map(), alle) => {
    const m = new Map();
    for (const a of acts) {
      if (a.sport !== 'gym' || !Array.isArray(a.ex)) continue;
      const hier = new Map();
      a.ex.forEach((e, i) => {
        const n = namen.get(K.key(e[0])) || String(e[0]),
          k = K.key(n),
          s = saetzeVon(a, i),
          rir = String(liste(a.rir)[i] || '')
            .split(' ')
            .map(x => (/^\d$/.test(x) ? +x : null));
        if (!s.length || !k || (k === 'unknown' && !alle)) return;
        const x = hier.get(k);
        if (x) {
          while (x.rir.length < x.s.length) x.rir.push(null);
          x.s.push(...s);
          x.rir.push(...rir);
        } else hier.set(k, { n, d: a.date, a, s, rir });
      });
      for (const [k, x] of hier) {
        if (!m.has(k)) m.set(k, []);
        m.get(k).push(x);
      }
    }
    return m;
  };
  // Gehört die Einheit a zu diesem Training? Über die Kennung, sonst über den Namen
  K.vonTraining = (a, t) => !!t && ((!!a.gt && a.gt === t.id && a.gp === t.plan) || K.key(a.name) === K.key(t.name));
  // Gehört die geplante Einheit im Kalender zu diesem Training? Der Name genügt, auch mit Zusatz: „Oberkörper 1, leicht“
  K.passt = (p, t) => p.sport === 'gym' && (p.gt ? p.gt === t.id : ` ${K.key(p.title)} `.includes(` ${K.key(t.name)} `));
  // Bewusst leichter, etwa in der Entlastungswoche. Geplant ist es so, wenn das neben dem Namen im Titel steht
  K.sollLeicht = (p, t) => /\b(leicht|locker|entlast|deload)/.test(K.key(p.title).replace(K.key(t.name), ''));
  // Dasselbe Training mit einem Satz weniger je Übung, voll: so viele sind es sonst. Leichtere Gewichte dafür nimmt K.vorschlag
  K.leicht = t => ({ ...t, leicht: 1, ex: t.ex.map(e => ({ ...e, s: Math.max(1, e.s - 1), voll: e.s })) });
  // Ein Verlauf ohne die leichten Trainings: An ihnen misst sich nichts. Gibt es nur solche, dann eben die
  const normale = l => {
    const o = l.filter(x => !x.a.leicht);
    return o.length ? o : l;
  };

  /* ---------- Welches Training ist dran? ---------- */
  const offen = p => p.status !== 'skipped' && p.status !== 'done';
  // Steht heute eins im Kalender, dann das. Sonst geht es nach dem zuletzt gemachten oder übersprungenen der Reihe nach weiter
  K.naechstes = function (plan, acts, kal, heute) {
    const n = plan.tage.length;
    if (!n) return null;
    let bis = '',
      letztes = -1;
    const nimm = (z, i) => {
      if (i >= 0 && z >= bis) {
        bis = z;
        letztes = i;
      }
    };
    for (const a of acts)
      if (a.sport === 'gym' && a.date <= heute)
        nimm(
          `${a.date}T${a.start || ''}`,
          plan.tage.findIndex(t => K.vonTraining(a, t))
        );
    for (const p of kal) {
      if (p.sport !== 'gym' || p.date > heute) continue;
      const i = plan.tage.findIndex(t => K.passt(p, t));
      if (p.status === 'skipped') nimm(p.date, i);
      else if (p.date === heute && offen(p) && i >= 0 && !acts.some(a => a.date === heute && K.vonTraining(a, plan.tage[i])))
        return { tag: plan.tage[i], p };
    }
    for (const [z, id] of plan.aus)
      nimm(
        text(z),
        plan.tage.findIndex(t => t.id === id)
      );
    return { tag: plan.tage[(letztes + 1) % n], p: null };
  };
  // Die offene Einheit im Kalender zu einem Training: heute, sonst die nächste oder verpasste derselben Woche
  K.imKalender = (t, kal, heute) => {
    const m = D.mon(heute),
      l = kal.filter(p => p.date >= m && p.date <= D.add(m, 6) && offen(p) && K.passt(p, t));
    return l.find(p => p.date === heute) || l.find(p => p.date > heute) || l[l.length - 1] || null;
  };

  /* ---------- Vorschlag für heute ---------- */
  const median = l => l.slice().sort((a, b) => a - b)[(l.length - 1) >> 1],
    rund = x => +x.toFixed(2);
  K.rm = (kg, r) => kg * (1 + r / 30); // geschätztes Maximum für eine Wiederholung nach Epley
  // Um wie viel es schwerer wird: der häufigste Abstand zwischen den bisherigen Trainings. Wurde es noch nie schwerer, ein üblicher
  // Schritt, der zu allen Gewichten passt: Wo es 30, 35 und 45 kg gibt, gibt es keine 46
  K.schritt = (n, l = []) => {
    const sorten = w => [...new Set(w)].filter(x => x > 0).sort((a, b) => a - b),
      je = normale(l)
        .slice(-30)
        .map(x => x.s.map(y => y[0])),
      oben = je.map(w => Math.max(...w)),
      g = sorten(oben),
      z = new Map();
    g.slice(1).forEach((x, i) => {
      const d = rund(x - g[i]);
      if (d >= 0.5 && d <= 5) z.set(d, (z.get(d) || 0) + 1);
    });
    const [h] = [...z].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    if (h) return h[0];
    const { schwer } = K.uebung(n),
      st = schwer === 3 && K.unten(n) ? 5 : schwer === 1 ? 1 : 2.5,
      alle = sorten(je.flat()),
      passt = s => alle.every(x => Number.isInteger(rund(x / s)));
    if (!passt(st)) return [5, 2.5, 2, 1.25, 1].find(passt) || st;
    // Größer als üblich nur, wenn vieles dafür spricht und es höchstens ein Siebtel mehr ist
    return ((schwer === 1 || alle.length > 2) && [5, 2.5, 2].find(s => s > st && 7 * s <= oben[oben.length - 1] && passt(s))) || st;
  };
  // Zuerst wachsen die Wiederholungen bis zur oberen Grenze, dann das Gewicht. wochen: so lange ist die Übung her
  const steigern = function (e, l, t, heute, wochen) {
    const [von, bis] = e.w,
      je = f => Array.from({ length: e.s }, (_, i) => f(i)),
      hier = l.filter(x => K.vonTraining(x.a, t)), // gleiche Übung in einem anderen Training ist oft anders schwer
      nah = hier.length && D.diff(hier[hier.length - 1].d, heute) <= 56 ? hier : l,
      x = nah[nah.length - 1],
      y = nah[nah.length - 2];
    if (e.kg != null && (!x || (e.ab && e.ab.slice(0, 10) <= heute && `${x.d}T${x.a.start || ''}` < e.ab)))
      return { x, art: 'start', s: je(() => [e.kg, von]), t: x ? `Im Plan auf ${K.zahl(e.kg)} kg gesetzt.` : 'Startgewicht aus dem Plan.' };
    const eins = K.zeit(e.n) ? 5 : 1,
      was = K.zeit(e.n) ? 'Sekunden' : 'Wiederholungen';
    if (!x)
      return {
        art: 'neu',
        s: je(() => [K.eigen(e.n) ? 0 : null, von]),
        t: `Zum ersten Mal. ${K.eigen(e.n) ? 'Ziel: ' : 'Nimm ein Gewicht, mit dem du sauber schaffst: '}${von === bis ? von : `${von} bis ${bis}`} ${was}.`
      };
    const mehr = K.hilfe(e.n) ? -1 : 1,
      st = e.st || K.schritt(e.n, l),
      s = x.s.slice(0, e.s),
      wie = i => s[Math.min(i, s.length - 1)],
      ohne = s.every(q => !q[0]),
      alle = s.length >= e.s,
      stufe = q => Math.max(0, rund(Math.round(q / st) * st)),
      mitte = median(s.map(q => q[1]));
    if (wochen > 4)
      return {
        x,
        art: 'weniger',
        s: je(i => [
          stufe(wie(i)[0] * (1 - 0.1 * mehr)),
          ohne ? Math.max(1, Math.round(wie(i)[1] * 0.9)) : Math.min(bis, Math.max(von, wie(i)[1]))
        ]),
        t: `${wochen} Wochen Pause: zum Einstieg etwas leichter.`
      };
    if (!ohne && mehr > 0 && (mitte < von - 2 || mitte > bis + 2)) {
      const b = K.bester(s),
        kg = Math.floor(K.rm(...b) / (1 + bis / 30) / st) * st;
      return {
        x,
        art: 'start',
        s: je(() => [Math.max(0, rund(kg)), von]),
        t: `Aus ${K.satz(...b)} umgerechnet auf ${von} bis ${bis} ${was}.`
      };
    }
    const locker = alle && s.every((q, i) => x.rir[i] >= (e.rir == null ? 2 : e.rir) + 2 && q[1] >= von),
      voll = `alle Sätze mit ${bis}${s.some(q => q[1] > bis) ? ' oder mehr' : ''}`;
    if (alle && (locker || s.every(q => q[1] >= bis))) {
      if (ohne)
        return {
          x,
          art: 'wdh',
          s: je(i => [0, wie(i)[1] + (i ? 0 : eins)]),
          t: `Letztes Mal ${voll}. Nimm Zusatzgewicht oder mach ${eins} mehr.`
        };
      return {
        x,
        art: 'mehr',
        // Ein Satz ganz ohne Gewicht oder ohne Hilfe wird nicht schwerer, dort kommt eine Wiederholung dazu
        s: je(i => {
          const [kg, r] = wie(i);
          return kg ? [Math.max(0, rund(kg + mehr * st)), von] : [0, r + eins];
        }),
        t: `Letztes Mal ${locker ? 'war noch viel Luft' : voll}: ${K.zahl(st)} kg ${mehr > 0 ? 'mehr' : 'weniger Hilfe'}.`
      };
    }
    const zuWenig = z => !!z && z.s[0][0] === x.s[0][0] && z.s[0][1] < von;
    if (!ohne && zuWenig(x) && zuWenig(y))
      return {
        x,
        art: 'weniger',
        s: je(i => [stufe(wie(i)[0] - mehr * Math.max(st, wie(i)[0] * 0.05)), von]),
        t: `Zweimal unter ${von} ${was}: etwas leichter, dafür sauber.`
      };
    let plus = false;
    const neu = je(i => {
      const [kg, r] = wie(i);
      if (plus || r >= bis) return [kg, Math.min(r, bis)];
      plus = true;
      return [kg, Math.min(bis, r + eins)];
    });
    return {
      x,
      art: 'wdh',
      s: neu,
      t: !plus
        ? `Diesmal alle ${e.s} Sätze mit ${bis}.`
        : s.some(q => q[1] > bis)
          ? `Höchstens ${bis} je Satz, dafür in einem anderen ${eins > 1 ? '5 Sekunden' : 'eine'} mehr.`
          : `${eins > 1 ? '5 Sekunden' : 'Eine Wiederholung'} mehr als letztes Mal.`
    };
  };
  // e Übung im Plan, l ihr Verlauf, t das Training. Liefert s [[kg, Wdh.]], t den Grund als Text, x die Einheit, auf die sich der
  // Vorschlag bezieht, und art: mehr, wdh, weniger, start, neu, leicht
  K.vorschlag = function (e, l, t, heute) {
    // Auch vor einem leichten zählt, was in einem normalen Training dran wäre, mit allen Sätzen
    const v = steigern({ ...e, s: e.voll || e.s }, normale(l), t, heute, l.length ? Math.round(D.diff(l[l.length - 1].d, heute) / 7) : 0);
    v.s = v.s.slice(0, e.s);
    if (!t || !t.leicht || v.art === 'neu' || v.art === 'weniger') return v;
    const st = e.st || K.schritt(e.n, l),
      eins = K.zeit(e.n) ? 5 : 1,
      hilfe = K.hilfe(e.n),
      // Gut 10 % weniger, bei Übungen mit Unterstützung so viel mehr Hilfe
      sacht = kg =>
        rund(hilfe ? Math.ceil((kg * 1.1) / st - 1e-9) * st : Math.max(Math.min(kg, st), Math.floor((kg * 0.9) / st + 1e-9) * st));
    return {
      ...v,
      art: 'leicht',
      s: v.s.map(([kg, r]) => [kg && sacht(kg), Math.min(e.w[0], kg ? r : Math.max(eins, Math.round((r * 0.7) / eins) * eins))]),
      t: `Leicht: ${v.s[0][0] ? (hilfe ? 'mehr Hilfe' : 'weniger Gewicht') : K.zeit(e.n) ? 'kürzer' : 'weniger Wiederholungen'} als sonst.`
    };
  };

  /* ---------- Bestwerte ---------- */
  // Bester Satz: höchstes geschätztes Maximum, ohne Gewicht die meisten Wiederholungen
  K.bester = l => l.reduce((b, x) => ((K.rm(...x) - K.rm(...b) || x[1] - b[1]) > 0 ? x : b), l[0]);
  // Was bis hierher erreicht ist. l: Verlauf einer Übung
  K.best = l => {
    const o = { n: l.length, kg: 0, rm: 0, r: 0, min: Infinity };
    for (const x of l)
      for (const [kg, r] of x.s) {
        if (!(r > 0)) continue;
        o.kg = Math.max(o.kg, kg);
        o.rm = Math.max(o.rm, K.rm(kg, r));
        o.min = Math.min(o.min, kg);
        if (!kg) o.r = Math.max(o.r, r);
      }
    return o;
  };
  // Ist dieser Satz ein Bestwert gegenüber b = K.best(…)? Beim allerersten Mal gibt es nichts zu übertreffen
  K.rekord = (n, kg, r, b) =>
    !b.n || !(r > 0)
      ? ''
      : K.hilfe(n)
        ? kg < b.min
          ? 'so wenig Hilfe wie noch nie'
          : ''
        : !kg
          ? !b.kg && r > b.r
            ? 'so viele Wiederholungen wie noch nie'
            : ''
          : kg > b.kg
            ? 'so schwer wie noch nie'
            : K.rm(kg, r) > b.rm + 0.01
              ? 'höchstes geschätztes Maximum'
              : '';
  // Der beste Bestwert unter den Sätzen s [[kg, Wdh.]]: { kg, r, t } oder null
  K.rekordIn = (n, s, b) =>
    s
      .map(([kg, r]) => ({ kg, r, t: K.rekord(n, kg, r, b) }))
      .filter(x => x.t)
      .sort((p, q) => (q.kg - p.kg) * (K.hilfe(n) ? -1 : 1) || q.r - p.r)[0] || null;
  // Alle Bestwerte im Verlauf, der neueste zuerst: [{ n, d, kg, r, t }], je Übung und Tag höchstens einer
  K.rekorde = v =>
    [...v.values()]
      .flatMap(l => l.map((x, i) => ({ n: x.n, d: x.d, ...K.rekordIn(x.n, x.s, K.best(l.slice(0, i))) })))
      .filter(x => x.t)
      .sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));

  /* ---------- Rückblick ---------- */
  // Leichte Trainings und Tippfehler weglassen: ein einzelnes Mal, mehr als 2,5-mal so schwer wie jedes der beiden Male davor und danach
  K.sauber = alle => {
    const l = normale(alle),
      kg = l.map(x => Math.max(...x.s.map(y => y[0])));
    return l.filter((x, i) => {
      const nah = [...kg.slice(Math.max(0, i - 2), i), ...kg.slice(i + 1, i + 3)].filter(y => y > 0);
      return i === l.length - 1 || nah.length < 2 || kg[i] <= 2.5 * Math.max(...nah);
    });
  };
  // Je Übung eine Reihe { n Name, l Verlauf }, die häufigste zuerst. Gleicher Name in Einheit 1 und 2 oder A und B, aber
  // klar anders schwer: Das ist eine andere Ausführung und bekommt eine eigene Reihe
  K.reihen = v => {
    const teil = x => (String(x.a.name).match(/(?:^| )(\d|[A-D])(?=$|[^\p{L}\p{N}])/u) || [])[1] || '';
    return [...v.values()]
      .flatMap(alle => {
        const l = K.sauber(alle),
          n = alle[alle.length - 1].n,
          g = [...new Set(l.map(teil))].sort().map(k => ({ k, l: l.filter(x => teil(x) === k) })),
          m = g.filter(x => x.k && x.l.length > 1).map(x => median(x.l.map(y => K.bester(y.s)[0])));
        return m.length > 1 && Math.min(...m) > 0 && Math.max(...m) > 1.15 * Math.min(...m)
          ? g.map(x => ({ n: x.k ? `${n}, Einheit ${x.k}` : n, l: x.l }))
          : [{ n, l }];
      })
      .sort((a, b) => b.l.length - a.l.length);
  };
  // Woran sich eine Übung messen lässt: kg geschätztes Maximum, plus Zusatzgewicht, hilfe Hilfsgewicht, wdh Wiederholungen
  K.mass = l => {
    const n = l[l.length - 1].n;
    return K.hilfe(n) ? 'hilfe' : !l.some(x => x.s.some(y => y[0] > 0)) ? 'wdh' : K.eigen(n) ? 'plus' : 'kg';
  };
  // Der Satz eines Trainings, der dabei zählt, als [kg, Wdh.], und sein Wert
  K.top = (x, m) => {
    const w = y => (m === 'kg' ? K.rm(...y) : m === 'wdh' ? y[1] : m === 'plus' ? y[0] : -y[0]);
    return x.s.reduce((b, y) => ((w(y) - w(b) || y[1] - b[1]) > 0 ? y : b));
  };
  K.wert = (x, m) => {
    const [kg, r] = K.top(x, m);
    return m === 'kg' ? K.rm(kg, r) : m === 'wdh' ? r : kg;
  };
  // Das beste Training einer Reihe, bei gleichem Gewicht das mit mehr Wiederholungen
  K.spitze = (l, m) =>
    l.reduce((b, x) => (((K.wert(x, m) - K.wert(b, m)) * (m === 'hilfe' ? -1 : 1) || K.top(x, m)[1] - K.top(b, m)[1]) > 0 ? x : b));
  // Vergleicht den Schnitt der ersten mit dem der letzten Male, höchstens je drei. Unter vier Malen gibt es kein Ergebnis
  K.trend = l => {
    if (l.length < 4) return null;
    const k = Math.min(3, l.length >> 1),
      m = K.mass(l),
      s = x => x.reduce((a, y) => a + K.wert(y, m), 0) / x.length,
      a = s(l.slice(0, k)),
      b = s(l.slice(-k)),
      d = b - a,
      p = a > 0 ? (d / a) * 100 : null,
      gleich = m === 'kg' ? Math.abs(p) < 3 : Math.abs(d) < (m === 'wdh' && K.zeit(l[0].n) ? 3 : 1),
      z = `${d > 0 ? '+' : '−'}${T.nf(Math.abs(m === 'kg' ? p : d), m === 'kg' ? 0 : 1).replace(/,0$/, '')}`;
    return {
      ...{ m, a, b, d, p, gut: gleich ? 0 : (d > 0 ? 1 : -1) * (m === 'hilfe' ? -1 : 1) },
      t: gleich
        ? 'gehalten'
        : m === 'kg'
          ? `${z} %`
          : m === 'wdh'
            ? `${z} ${K.zeit(l[0].n) ? 's' : 'Wdh.'}`
            : m === 'plus'
              ? `${z} kg`
              : `${z.slice(1)} kg ${d < 0 ? 'weniger' : 'mehr'} Hilfe`
    };
  };
  // Wochen von der des Tages von bis zu der von bis: [{ x Montag, n Trainings, v Sätze [Oberkörper, Unterkörper, Rumpf, andere] }]
  K.BEREICH = ['Oberkörper', 'Unterkörper', 'Rumpf', 'andere Übungen'];
  K.wochen = (acts, von, bis) => {
    const o = [];
    for (let m = D.mon(von); m <= bis; m = D.add(m, 7)) o.push({ x: m, n: 0, v: [0, 0, 0, 0] });
    for (const a of acts) {
      const w = a.sport === 'gym' && o.find(x => x.x === D.mon(a.date));
      if (!w) continue;
      w.n++;
      for (const e of liste(a.ex)) w.v[K.oben(e[0]) ? 0 : K.unten(e[0]) ? 1 : K.uebung(e[0]).haupt.length ? 2 : 3] += +e[1] || 0;
    }
    return o;
  };

  /* ---------- Sätze je Muskelgruppe ---------- */
  // Hauptmuskeln zählen ganz, Hilfsmuskeln halb. fremd: Sätze von Übungen, die keiner Gruppe zugeordnet sind
  K.muskeln = acts => {
    const o = Object.fromEntries(Object.keys(K.GRUPPEN).map(k => [k, 0]));
    let fremd = 0;
    for (const a of acts)
      if (a.sport === 'gym')
        for (const e of liste(a.ex)) {
          const u = K.uebung(e[0]),
            n = +e[1] || 0;
          for (const m of u.haupt) o[m] += n;
          for (const m of u.hilf) o[m] += n / 2;
          if (!u.haupt.length) fremd += n;
        }
    return { je: o, fremd };
  };

  /* ---------- Laufendes Training ---------- */
  // Aufwärmsätze als Anteil des Arbeitsgewichts: [[Anteil, Wdh.]]
  // prettier-ignore
  const AUF = [[], [[0.6, 6]], [[0.5, 8], [0.75, 4]], [[0.4, 8], [0.6, 5], [0.8, 3]], [[0.3, 10], [0.5, 6], [0.7, 4], [0.85, 2]]];
  // Eine Übung des Plans mit den Sätzen für heute: s [{ kg, r, w: Aufwärmsatz, ok: Zeitpunkt, q: Reserve }], vor: das letzte Mal
  K.laufend = (e, l, t, heute) => {
    const v = K.vorschlag(e, l, t, heute),
      st = e.st || K.schritt(e.n, l),
      kg = v.s.length && v.s[0][0],
      auf =
        kg > 0 && !K.hilfe(e.n) && !K.eigen(e.n)
          ? AUF[e.auf].map(([f, r]) => ({ kg: Math.max(st, rund(Math.round((kg * f) / st) * st)), r, w: 1 }))
          : [];
    return {
      ...{ n: e.n, von: e.n, w: e.w, p: e.p, st, rir: e.rir, info: e.info, t: v.t, art: v.art },
      ...(v.x ? { vor: { d: v.x.d, t: K.saetze(v.x.s, v.x.n) } } : {}),
      s: [...auf, ...v.s.map(([kg, r]) => ({ kg, r }))]
    };
  };
  // t: Training des Plans, ohne ist es ein freies. v: K.verlauf, ms: Beginn, p: Einheit im Kalender
  K.beginne = ({ id, t, v, heute, ms, p }) => ({
    ...{ id, d: heute, t0: ms, name: t ? t.name : (p && p.title) || 'Krafttraining', art: (t || p || {}).type || 'kraft' },
    ...(t ? { gp: t.plan, gt: t.id } : {}),
    ...(t && t.leicht ? { leicht: 1 } : {}),
    ...(p ? { p: p.id } : {}),
    ex: t ? t.ex.map(e => K.laufend(e, v.get(K.key(e.n)) || [], t, heute)) : []
  });
  // Dauer bis jetzt. Wer das Beenden vergisst, bekommt die Zeit bis zum letzten Satz
  K.sekunden = (L, ms) => {
    const z = Math.max(0, ...L.ex.flatMap(e => e.s.map(x => x.ok || 0)));
    return Math.max(60, Math.round(((z && ms - z > 9e5 ? z : ms) - L.t0) / 1000));
  };
  // Fertige Einheit für act/. Aufwärmsätze und offene Sätze zählen nicht. Ohne einen einzigen Satz: null
  K.fertig = (L, sec, txt) => {
    const m = new Map();
    for (const e of L.ex) {
      const s = e.s.filter(x => x.ok && !x.w);
      if (s.length) m.set(e.n, (m.get(e.n) || []).concat(s));
    }
    if (!m.size) return null;
    const o = T.actGym(
      {
        ...{
          id: L.id,
          date: L.d,
          start: D.clock(new Date(L.t0)),
          sport: 'gym',
          type: 'WeightTraining',
          name: L.name,
          sec,
          src: 'ich',
          art: L.art
        },
        ...(L.gt ? { gp: L.gp, gt: L.gt } : {}),
        ...(L.leicht ? { leicht: 1 } : {}),
        ...(txt ? { txt } : {})
      },
      [...m].flatMap(([n, l]) => l.map(x => ({ exercise_name: n, weight: x.kg || 0, reps: x.r })))
    );
    if ([...m.values()].flat().some(x => x.q != null)) o.rir = [...m.values()].map(l => l.map(x => (x.q == null ? '–' : x.q)).join(' '));
    return o;
  };
  // Was am Training anders war als im Plan: t die Unterschiede als Text, ex die Übungen, wie sie dann im Plan stünden.
  // ex: Übungen, wie sie jetzt in der Datei stehen
  K.anders = (ex, L) => {
    const alt = liste(ex).filter(e => e && typeof e === 'object'),
      t = [],
      neu = [],
      da = [];
    for (const x of L.ex) {
      const n = x.s.filter(y => !y.w).length,
        a = x.von != null && alt.find(e => K.key(e.n) === K.key(x.von) && !da.includes(e));
      if (!n) continue; // alle Sätze weggenommen: fällt unten als weg auf
      if (!a) {
        t.push(`${x.n} ist neu dabei`);
        neu.push({ n: x.n, s: n, w: x.w, p: x.p });
        continue;
      }
      const o = Object.assign({}, a),
        q = K.ex(a);
      da.push(a);
      if (K.key(x.n) !== K.key(a.n)) {
        t.push(`${x.n} statt ${q.n}`);
        for (const k of ['kg', 'ab', 'st', 'alt', 'info']) delete o[k]; // gehörte zur alten Übung
        Object.assign(o, { n: x.n, w: x.w, p: x.p }); // Wiederholungen und Pause bringt die neue mit
      } else if (x.p !== q.p) {
        t.push(`${x.n} mit ${K.pause(x.p)} statt ${K.pause(q.p)} Pause`);
        o.p = x.p;
      }
      if (n !== q.s) {
        t.push(`${x.n} mit ${n} statt ${q.s} Sätzen`);
        o.s = n;
      }
      neu.push(o);
    }
    for (const a of alt) if (!da.includes(a)) t.push(`${K.ex(a).n} fällt weg`);
    return { t, ex: neu };
  };

  /* ---------- Plan anlegen ---------- */
  // „Bankdrücken 3×6-8“ in eine Übung
  const lies = z => {
    const [, n, s, a, b] = z.match(/^(.+) (\d+)×(\d+)(?:-(\d+))?$/);
    return { n, s: +s, w: [+a, +(b || a)], p: K.PAUSE[K.uebung(n).schwer] };
  };
  K.VORLAGEN = [
    {
      name: 'Zweier-Split',
      info: 'Oberkörper und Unterkörper im Wechsel, 4 Trainings pro Woche',
      tage: [
        ['Oberkörper 1', 'ok', 'Bankdrücken 3×6-8,Rudern mit Langhantel 3×6-8,Schulterdrücken 3×8-10,Latzug 3×8-10,Seitheben 3×12-15'],
        [
          'Unterkörper 1',
          'uk',
          'Kniebeuge 3×6-8,Rumänisches Kreuzheben 3×8-10,Beinstrecker 3×10-12,Wadenheben stehend 3×10-12,Crunches 3×10-15'
        ],
        [
          'Oberkörper 2',
          'ok',
          'Klimmzüge 3×6-8,Schrägbankdrücken mit Kurzhanteln 3×8-10,Rudern am Kabel 3×8-10,Bizepscurls 3×10-12,Trizepsdrücken am Kabel 3×10-12'
        ],
        [
          'Unterkörper 2',
          'uk',
          'Kreuzheben 3×4-6,Beinpresse 3×8-10,Beinbeuger liegend 3×10-12,Wadenheben sitzend 3×12-15,Beinheben hängend 3×8-12'
        ]
      ]
    },
    {
      name: 'Ganzkörper',
      info: '2 bis 3 Trainings pro Woche, gut neben viel Ausdauer',
      tage: [
        ['Ganzkörper A', 'kraft', 'Kniebeuge 3×6-8,Bankdrücken 3×6-8,Rudern am Kabel 3×8-10,Unterarmstütz 3×40-60'],
        ['Ganzkörper B', 'kraft', 'Kreuzheben 3×4-6,Schulterdrücken 3×6-8,Klimmzüge 3×6-8,Ausfallschritte 2×10-12']
      ]
    },
    {
      name: 'Drücken, Ziehen, Beine',
      info: '3 Trainings pro Woche, jede Muskelgruppe einmal',
      tage: [
        [
          'Drücken',
          'ok',
          'Bankdrücken 4×6-8,Schulterdrücken 3×8-10,Schrägbankdrücken mit Kurzhanteln 3×8-10,Seitheben 3×12-15,Trizepsdrücken am Kabel 3×10-12'
        ],
        ['Ziehen', 'ok', 'Klimmzüge 4×6-8,Rudern mit Langhantel 3×8-10,Latzug 3×10-12,Face Pulls 3×12-15,Bizepscurls 3×10-12'],
        [
          'Beine',
          'uk',
          'Kniebeuge 4×6-8,Rumänisches Kreuzheben 3×8-10,Beinpresse 3×10-12,Beinbeuger liegend 3×10-12,Wadenheben stehend 4×10-12'
        ]
      ]
    }
  ].map(v => ({ ...v, tage: v.tage.map(([name, type, ex], i) => ({ id: 't' + (i + 1), name, type, ex: ex.split(',').map(lies) })) }));
  // prettier-ignore
  const BEREICHE = [[1, 3], [3, 5], [4, 6], [6, 8], [8, 10], [10, 12], [12, 15], [15, 20], [20, 30]];
  // Eine Übung für den Plan, wie sie zuletzt war. Es gilt der Bereich, in dem die meisten Sätze der letzten sechs Male liegen. Lag der
  // erste Satz vom letzten Mal klar darüber, gilt der höhere, sonst wäre der nächste Vorschlag ein Rückschritt. Ein Ausreißer zählt nicht
  K.wieZuletzt = l => {
    const x = l[l.length - 1],
      r = l.slice(-6).flatMap(y => y.s.map(z => z[1])),
      drin = ([a, b]) => r.filter(z => z >= a && z <= b).length,
      voll = l => l.reduce((m, b) => (drin(b) > drin(m) ? b : m), [0, 0]),
      alle = voll(BEREICHE),
      hoch = voll(BEREICHE.filter(b => b[1] >= x.s[0][1] - 1)),
      w = 2 * drin(hoch) >= drin(alle) ? hoch : alle;
    return { n: x.n, s: x.s.length, w: drin(w) ? w : [Math.min(...r), Math.max(...r)], p: K.PAUSE[K.uebung(x.n).schwer] };
  };
  const UK = /unterkörper|\buk ?\d?\b|\bbeine?\b|\blower\b|\blegs?\b/,
    OK = /oberkörper|\bok ?\d?\b|\barme?\b|\bupper\b|\bpush\b|\bpull\b/;
  // Die eigenen Trainings der letzten zwölf Wochen als Vorlage: jedes mit den Übungen und Sätzen vom letzten Mal.
  // Das erste ist das, das am frühesten in der Woche lag, danach folgt immer das, das bisher am häufigsten danach kam.
  // n: wie oft es in der Zeit vorkam
  K.ausVerlauf = acts => {
    const alle = acts.filter(a => a.sport === 'gym' && Array.isArray(a.ex) && a.ex.length && !a.leicht),
      ende = alle.length && alle[alle.length - 1].date,
      l = alle.filter(a => a.date > D.add(ende, -84)),
      m = new Map();
    for (const a of l) {
      const k = K.key(a.name);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(a);
    }
    const rest = [...m.values()]
        .map(l => {
          const a = l[l.length - 1],
            v = K.verlauf(l),
            ex = [...K.verlauf([a]).values()].map(([x]) => K.wieZuletzt(v.get(K.key(x.n)))),
            // Sagt der Name nicht, was trainiert wird, entscheiden die Übungen
            [oben, unten] =
              OK.test(K.key(a.name)) !== UK.test(K.key(a.name))
                ? [OK, UK].map(x => +x.test(K.key(a.name)))
                : [K.oben, K.unten].map(f => ex.filter(e => f(e.n)).length);
          return {
            name: a.name || 'Training',
            d: a.date,
            n: l.length,
            type: oben > 2 * unten ? 'ok' : unten > 2 * oben ? 'uk' : 'kraft',
            ex
          };
        })
        .filter(t => t.ex.length)
        .sort((a, b) => (b.n > 1) - (a.n > 1) || D.dow(a.d) - D.dow(b.d) || (a.name < b.name ? -1 : 1)),
      folge = l.map(a => K.key(a.name)),
      danach = (x, y) => folge.filter((k, i) => i && k === K.key(y.name) && folge[i - 1] === K.key(x.name)).length,
      o = rest.splice(0, 1);
    while (rest.length) {
      const x = o[o.length - 1],
        y = rest.reduce((p, q) => (danach(x, q) > danach(x, p) ? q : p));
      o.push(...rest.splice(rest.indexOf(y), 1));
    }
    return o;
  };
  // Wie oft: Trainings der letzten n vollen Wochen, höchstens seit dem ersten. w: so viele Wochen sind es
  K.haeufig = (acts, heute, n = 12) => {
    const l = acts.filter(a => a.sport === 'gym'),
      bis = D.mon(heute),
      w = l.length ? Math.min(n, Math.floor(D.diff(D.mon(l[0].date), bis) / 7)) : 0;
    return { w, n: l.filter(a => a.date >= D.add(bis, -7 * w) && a.date < bis).length };
  };
  // Alle bekannten Übungen: erst die eigenen, die häufigste zuerst, dann die übrigen. Mit n nur die für denselben Muskel
  K.auswahl = (v, n) => {
    const [m] = n ? K.uebung(n).haupt : [],
      da = new Set([K.key(n)]);
    return [...[...v.values()].sort((a, b) => b.length - a.length).map(l => l[l.length - 1].n), ...K.UEBUNGEN].filter(
      x => (!n || (m && K.uebung(x).haupt[0] === m)) && !da.has(K.key(x)) && da.add(K.key(x))
    );
  };

  if (typeof module !== 'undefined') module.exports = K;
})(typeof globalThis !== 'undefined' ? globalThis : this);
