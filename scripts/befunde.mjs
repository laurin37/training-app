// Gibt die Auswertungen der App als Text aus, damit Claude mit denselben Zahlen arbeitet wie der Bereich „Analyse“:
//   node scripts/befunde.mjs ../training-daten [--wochen 6] [--nur-geprueft] [--tag 2027-01-31, statt heute]
import { D, K, Ordner, T, heute, umgebung } from './lib/daten.mjs';

const arg = process.argv.slice(2),
  wert = k => (arg.includes(k) ? arg[arg.indexOf(k) + 1] : null),
  pfad = arg.find((a, i) => !a.startsWith('--') && !['--wochen', '--tag'].includes(arg[i - 1])) || '.',
  wochen = +wert('--wochen') || 6,
  t = wert('--tag') || heute(),
  o = new Ordner(pfad),
  B = T.B,
  nf = T.nf;
if (arg.includes('--nur-geprueft')) {
  // Pulswerte nur aus Einheiten, die von Hand geprüft sind
  const echt = o.acts.bind(o);
  o.acts = () =>
    echt().map(a => {
      if (a.hrq == null || a.hrBy) return a;
      const b = Object.assign({}, a, { iv: (a.iv || []).map(i => i.slice(0, 3).concat(null, i.slice(4))) });
      for (const k of T.HRK) delete b[k];
      return b;
    });
}
const E = umgebung(o, t),
  jetzt = [D.add(t, -7 * wochen + 1), t],
  davor = [D.add(t, -14 * wochen + 1), D.add(t, -7 * wochen)],
  zeile = (...x) => console.log(...x),
  kopf = x => zeile(`\n## ${x}`);
const URTEIL = {
    besser: 'besser',
    schlechter: 'schlechter',
    gleich: 'unverändert',
    offen: 'noch unklar',
    duenn: 'zu wenig Daten',
    mehr: 'mehr',
    weniger: 'weniger',
    kein: 'kein neuer Bestwert'
  },
  v = (w, x) => (x == null ? '–' : `${nf(x, w.d)}${w.u ? ' ' + w.u : ''}`);

const L = E.loadAt(t),
  R = E.radAt(t),
  wk = T.weekOf(E.blocks, t);
zeile(`# Stand ${D.long(t)}`);
if (L)
  zeile(
    `Fitness ${nf(L.c)}, Ermüdung ${nf(L.f)}, Form ${T.formZahl(L)} (alle Sportarten, Kraft geschätzt).${R ? ` Nur Rad: Fitness ${nf(R.c)}, Ermüdung ${nf(R.f)}, Form ${T.formZahl(R)}.` : ''} FTP ${T.ftpAt(o.cfg, t, true)} W indoor, ${T.ftpAt(o.cfg, t, false)} W outdoor.${wk ? ` ${wk.b.name}, Woche ${wk.i + 1} von ${wk.n}.` : ''}`
  );
if (T.aus(o.cfg).length)
  zeile(
    `In der App ausgeblendet und unten nicht dabei: ${T.aus(o.cfg)
      .map(s => T.SP[s])
      .join(', ')}. In Fitness und Form zählen sie mit.`
  );

kopf(`Letzte ${wochen} Wochen gegen die ${wochen} Wochen davor`);
for (const c of B.changes(E, jetzt, davor))
  zeile(`- ${c.n}: ${v(c.w, c.a)} → ${v(c.w, c.b)} (${URTEIL[c.u]}${c.p != null ? `, p ${nf(c.p, 2)}` : ''}; Messungen ${c.na}/${c.nb})`);
for (const [n, r] of [
  ['davor', davor],
  ['jetzt', jetzt]
]) {
  const l = E.acts.filter(a => a.sport === 'ride' && !a.cm && a.date >= r[0] && a.date <= r[1]),
    f = d => (x => `${T.hh(T.sum(x, a => a.sec))} in ${x.length} Fahrten`)(l.filter(a => T.drin(a) === d));
  if (l.length) zeile(`- Rad ${n}: indoor ${f(1)}, outdoor ${f(0)}`);
}
const q = B.pulsLeistung(E, jetzt, davor);
if (q.ok)
  zeile(
    `- Puls bei gleicher Leistung: ${T.nf(q.d, 1)} Schläge, das entspricht ${nf(q.w)} W (p ${nf(q.p, 3)}; Fahrten ${q.A.length}/${q.C.length})`
  );

// Dieselbe Prognose wie auf der Übersicht
const F = T.F.modell({
  ...{ acts: o.acts(), plans: o.plaene(), blocks: E.blocks, tests: [...o.test.values()].filter(x => D.ok(x.date)), cfg: o.cfg, today: t },
  end: [...o.event.values()].filter(e => !e.done && D.ok(e.date)).reduce((m, e) => (e.date > m ? e.date : m), D.add(t, 60))
});
if (F && !T.aus(o.cfg).includes('ride')) {
  const w = d => (x => `${nf(x.w)} W (${nf(x.lo)} bis ${nf(x.hi)})`)(F.at(d)),
    ziele = ((o.cfg.prognose || {}).realistisch || []).filter(z => z[0] > t && z[0] <= F.bis),
    rueck = F.rueck();
  kopf('FTP-Prognose (indoor, Spanne: 8 von 10 Fällen)');
  zeile(
    `Heute geschätzt ${w(t)}, aus ${F.tests.length} ${F.tests.length === 1 ? 'Test' : 'Tests'}${F.fahrten.length ? ` und ${F.fahrten.length} ${F.fahrten.length === 1 ? 'starken Fahrt' : 'starken Fahrten'}` : ''}. Angenommen: ${nf(F.quote * 100)} % des Plans werden geschafft.`
  );
  for (const e of [...o.event.values()]
    .filter(e => !e.done && !e.kind && e.date > t && e.date <= F.bis)
    .sort((a, b) => (a.date < b.date ? -1 : 1)))
    zeile(`- ${D.mid(e.date)} ${e.name}: ${w(e.date)}`);
  for (const [d, z] of ziele) zeile(`- Ziel ${z} W am ${D.mid(d)}: Chance etwa ${nf(Math.round(F.chance(d, z) * 20) * 5)} %`);
  if (rueck.length)
    zeile(`- Rückblick: ${rueck.filter(x => x.drin).length} von ${rueck.length} Tests lagen in der Spanne, die vorher zu erwarten war.`);
}

// Was gerade geht, wie unter „Fortschritt“, Rad, und die Rennzeiten von der Seite „Plan“
if (!T.aus(o.cfg).includes('ride')) {
  const tests = [...o.test.values()].filter(x => D.ok(x.date)),
    s = T.L.stand(E.acts, o.cfg, tests, t),
    r = { modell: T.L.strecke(E.acts, o.cfg, t), ftp: F, cfg: o.cfg, heute: t, plans: E.plans },
    ort = a => `${D.short(a.date)}, ${T.ort(a).toLowerCase()}`;
  if (s.halten || s.vo2) kopf('Was gerade geht (letzte 12 Wochen)');
  if (s.halten)
    zeile(
      `- FTP gehalten: mindestens ${T.hm(s.halten.s)} am Stück mit ${nf(s.halten.w)} W (${ort(s.halten.a)}), aus ${s.n} Fahrten mit Leistung`
    );
  if (s.vo2)
    zeile(
      `- VO2max grob geschätzt: ${s.vo2.voll ? `${nf(s.vo2.lo)} bis ${nf(s.vo2.hi)}` : `mindestens ${nf(s.vo2.lo)}, die 5 Minuten waren kein voller Test`} (beste 5 Minuten ${nf(s.vo2.w)} W, ${nf(s.vo2.x, 2)} W/kg, ${ort(s.vo2.a)})`
    );
  const zeiten = [...o.event.values()]
    .filter(e => D.ok(e.date) && !e.done && e.date >= t)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map(e => [e, T.L.rennen(e, r)])
    .filter(x => x[1]);
  if (zeiten.length) kopf('Rennzeiten (Spanne: 8 von 10 Fällen)');
  for (const [e, x] of zeiten) {
    const y = T.L.text(x, T.L.kg(o.cfg, t));
    zeile(`- ${e.name}, ${e.dist}: ${[y.zeit + '.', y.ziel].filter(Boolean).join(' ')}`);
  }
}

kopf('Auffällige Zusammenhänge (keine Ursachen)');
for (const [n, art] of [
  ['Je Fahrt', B.FAHRT],
  ['Je Tag, alle Sportarten', B.TAG]
]) {
  const P = B.pairs(E, null, art);
  zeile(`${n}: ${P.all} Paare geprüft, etwa ${P.zufall} Zufallstreffer zu erwarten.`);
  for (const x of P.top) zeile(`- ${B.say(x)} (r ${nf(x.r, 2)}, p ${nf(x.p, 3)}, ${x.n} Tage)`);
}

kopf('Letzte Schlüsseleinheiten');
for (const k of B.key(E).slice(-10))
  zeile(
    `- ${k.p.date} ${k.p.title}: ${k.u}${[...k.s, ...k.g].length ? ` (${[...k.s, ...k.g].join(', ')})` : ''}; Form ${k.x.form != null ? nf(k.x.form) + ' %' : '–'}, Beine ${k.x.legs ?? '–'}`
  );

// Krafttraining: wie viel, was sich verändert hat, und je Übung des aktiven Plans der Vorschlag der App fürs nächste Mal
function kraft() {
  const alle = E.acts.filter(a => a.sport === 'gym' && a.date <= t),
    plaene = [...o.gym.values()].map(K.plan),
    plan = K.aktiv(plaene, t + 'T23:59');
  if (!alle.length && !plan) return;
  const V = K.verlauf(alle, K.namen(plaene)),
    kal = E.plans.filter(p => p.sport === 'gym' && p.type !== 'ruhe'),
    drin = d => d >= jetzt[0] && d <= t,
    l = alle.filter(a => drin(a.date)),
    w = alle.length ? Math.min(wochen, Math.max(1, (D.diff(alle[0].date, t) + 1) / 7)) : wochen,
    je = x => nf(x / w, 1),
    bereich = K.BEREICH.map((n, i) => [n, T.sum(K.wochen(l, jetzt[0], t), x => x.v[i])]).filter(x => x[1]),
    M = K.muskeln(l),
    leicht = l.filter(a => a.leicht),
    seit = D.add(t, -14 * wochen + 1), // Kraft wächst langsam, die Entwicklung zählt deshalb über den doppelten Zeitraum
    zuletzt = x => {
      const r = x.rir.some(y => y != null) ? `, Reserve ${x.rir.map(y => y ?? '–').join(', ')}` : '';
      return `${K.saetze(x.s, x.n)}${r} (${D.short(x.d)})`;
    },
    entwicklung = x => {
      const y = K.sauber(x.filter(z => z.d >= seit)),
        g = K.trend(y);
      return `${g ? g.t : 'zu wenig Daten'} (${y.length} ${y.length === 1 ? 'Training' : 'Trainings'})`;
    };
  kopf('Krafttraining');
  if (plan) {
    const n = K.naechstes(plan, alle, kal, t),
      p = n && (n.p || kal.find(x => x.date >= t && !x.status && K.passt(x, n.tag)));
    zeile(
      `Aktiv ist „${plan.name}“ (gym/${plan.id}.json)${plan.seit ? ` seit ${D.mid(plan.seit.slice(0, 10))}` : ''}.${n ? ` Als Nächstes ${n.tag.name}${p ? ` (${D.day(p.date)}${K.sollLeicht(p, n.tag) ? ', leicht' : ''})` : ''}.` : ''}`
    );
  } else zeile('Noch kein Trainingsplan in gym/.');
  zeile(
    `Letzte ${wochen} Wochen: ${l.length} Trainings (${je(l.length)} pro Woche, geplant ${je(kal.filter(p => drin(p.date)).length)}), ${je(T.sum(l, a => a.sets || 0))} Arbeitssätze pro Woche${bereich.length ? `: ${bereich.map(([n, x]) => `${n} ${je(x)}`).join(', ')}` : ''}.${leicht.length ? ` Bewusst leicht: ${leicht.map(a => `${D.short(a.date)} ${a.name}`).join(', ')}. Sie zählen nicht für Vorschlag und Entwicklung.` : ''}`
  );
  if (l.length)
    zeile(
      `Sätze pro Woche je Muskelgruppe (Hilfsmuskeln halb): ${Object.entries(M.je)
        .map(([k, x]) => `${K.GRUPPEN[k]} ${je(x)}`)
        .join(', ')}${M.fremd ? `. Ohne Muskelgruppe: ${je(M.fremd)}` : ''}.`
    );
  const aus = plan
      ? plan.aus.map(([z, id]) => ({ d: z.slice(0, 10), tag: plan.tage.find(x => x.id === id) })).filter(x => x.tag && drin(x.d))
      : [],
    // Im Kalender steht dasselbe Überspringen oft noch einmal, dort mit Grund
    fort = kal.filter(
      p => p.status === 'skipped' && drin(p.date) && !aus.some(x => K.passt(p, x.tag) && Math.abs(D.diff(x.d, p.date)) < 7)
    );
  if (aus.length + fort.length)
    zeile(
      `Übersprungen: ${[...aus.map(x => `${D.short(x.d)} ${x.tag.name}`), ...fort.map(p => `${D.short(p.date)} ${p.title}${p.why ? ` (${p.why})` : ''}`)].join(', ')}.`
    );
  const rekorde = K.rekorde(new Map([...V].map(([k, x]) => [k, K.sauber(x)]))).filter(x => drin(x.d));
  if (rekorde.length)
    zeile(
      `Bestwerte (${rekorde.length}): ${rekorde
        .slice(0, 8)
        .map(x => `${D.short(x.d)} ${x.n} ${K.satz(x.kg, x.r, x.n)}, ${x.t}`)
        .join(' · ')}${rekorde.length > 8 ? ' · …' : ''}`
    );
  const imPlan = new Set();
  zeile(`Entwicklung unten: die ersten gegen die letzten Trainings der vergangenen ${2 * wochen} Wochen.`);
  for (const x of plan ? plan.tage : []) {
    const a = alle.filter(y => K.vonTraining(y, x)).pop();
    zeile(`\n### ${x.name} (${x.id}${a ? `, zuletzt am ${D.short(a.date)}` : ', noch nie gemacht'})`);
    for (const e of x.ex) {
      const v = V.get(K.key(e.n)) || [],
        s = K.vorschlag(e, v, x, t),
        hier = v.filter(y => K.vonTraining(y.a, x));
      imPlan.add(K.key(e.n));
      zeile(
        `- ${e.n} ${K.ziel(e)}, Pause ${K.pause(e.p)}${e.rir != null ? `, Ziel Reserve ${e.rir}` : ''}: ${
          s.x ? `zuletzt ${zuletzt(s.x)}. ` : ''
        }Vorschlag ${s.s[0][0] == null ? 'noch offen' : K.saetze(s.s, e.n)} (${s.t}) Entwicklung: ${entwicklung(hier.length > 3 ? hier : v)}`
      );
    }
  }
  const rest = [...V.values()].filter(x => !imPlan.has(K.key(x[0].n)) && x[x.length - 1].d >= seit).sort((a, b) => b.length - a.length);
  if (rest.length) {
    zeile(`\n### ${plan ? 'Nicht im Plan, aber gemacht' : 'Übungen'}`);
    for (const x of rest.slice(0, 20)) zeile(`- ${x[x.length - 1].n}: zuletzt ${zuletzt(x[x.length - 1])}. Entwicklung: ${entwicklung(x)}`);
    if (rest.length > 20) zeile(`- und ${rest.length - 20} weitere`);
  }
}
kraft();

kopf('Letzte 14 Tage');
for (let i = 13; i >= 0; i--) {
  const d = D.add(t, -i),
    x = E.dayOf(d),
    c = E.days.get(d) || {},
    a = l =>
      l
        .map(
          y =>
            `${y.name}${y.sport === 'ride' ? ` (${T.ort(y).toLowerCase()})` : ''} ${T.hm(y.sec)}${y.np ? ` NP ${y.np} W` : ''}${y.tss ? ` ${y.tss} TSS` : ''}${y.hr ? ` Puls ${y.hr} (${y.hrq} % gewertet)` : ''}${y.dec != null ? ` Entkopplung ${nf(y.dec, 1)} %` : ''}${y.sport === 'gym' && y.sets ? ` ${y.sets} Sätze${y.leicht ? ', leicht' : ''}${y.rpe ? `, Anstrengung ${y.rpe}/10` : ''}` : ''}${y.sport === 'gym' && y.txt ? ` „${y.txt.replace(/\s+/g, ' ')}“` : ''}`
        )
        .join(' + '),
    l = [];
  for (const r of x.rows)
    l.push(
      `geplant „${r.p.title}“${r.p.sport === 'ride' ? ` (${T.ort(r.p).toLowerCase()})` : ''}: ${r.acts.length ? a(r.acts) : { done: 'erledigt', skipped: 'fällt aus', missed: 'nicht gemacht', planned: 'steht an' }[T.stateOf(r.p, r.acts, t)]}`
    );
  for (const y of x.extra) if (!y.cm) l.push('ungeplant: ' + a([y]));
  const ck = [
    c.legs != null ? `Beine ${c.legs}` : '',
    c.sleep != null ? `Schlaf ${nf(c.sleep, 1)} h` : '',
    c.stomach != null ? `Magen ${c.stomach}` : '',
    c.krank ? 'krank' : '',
    c.weh != null ? `Schmerzen ${T.WEH[c.weh] || c.weh}${c.wo ? ` (${c.wo})` : ''}` : '',
    c.gh ? `${c.gh} g KH/h` : '',
    c.felt === 1 ? 'schwerer als geplant' : c.felt === -1 ? 'leichter als geplant' : '',
    c.note || ''
  ]
    .filter(Boolean)
    .join(', ');
  if (l.length || ck) zeile(`- ${D.day(d)}: ${[...l, ck].filter(Boolean).join(' | ')}`);
}
