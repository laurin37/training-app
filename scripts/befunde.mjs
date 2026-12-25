// Gibt die Auswertungen der App als Text aus, damit Claude mit denselben Zahlen arbeitet wie der Bereich „Analyse“:
//   node scripts/befunde.mjs ../training-daten [--wochen 6] [--nur-geprueft]
import { D, Ordner, T, heute, umgebung } from './lib/daten.mjs';

const arg = process.argv.slice(2),
  pfad = arg.find((a, i) => !a.startsWith('--') && arg[i - 1] !== '--wochen') || '.',
  wochen = +arg[arg.indexOf('--wochen') + 1] || 6,
  t = heute(),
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
  wk = T.weekOf(E.blocks, t);
zeile(`# Stand ${D.long(t)}`);
if (L)
  zeile(
    `Fitness ${nf(L.c)}, Ermüdung ${nf(L.f)}, Form ${nf(T.formPct(L))} %. FTP ${T.ftpAt(o.cfg, t, true)} W am Trainer, ${T.ftpAt(o.cfg, t, false)} W draußen.${wk ? ` ${wk.b.name}, Woche ${wk.i + 1} von ${wk.n}.` : ''}`
  );

kopf(`Letzte ${wochen} Wochen gegen die ${wochen} Wochen davor`);
for (const c of B.changes(E, jetzt, davor))
  zeile(`- ${c.w.n}: ${v(c.w, c.a)} → ${v(c.w, c.b)} (${URTEIL[c.u]}${c.p != null ? `, p ${nf(c.p, 2)}` : ''}; Messungen ${c.na}/${c.nb})`);
const q = B.pulsLeistung(E, jetzt, davor);
if (q.ok)
  zeile(
    `- Puls bei gleicher Leistung: ${T.nf(q.d, 1)} Schläge, das entspricht ${nf(q.w)} W (p ${nf(q.p, 3)}; Fahrten ${q.A.length}/${q.C.length})`
  );

kopf('Auffällige Zusammenhänge (keine Ursachen)');
const P = B.pairs(E);
zeile(`${P.all} Paare geprüft, etwa ${P.zufall} Zufallstreffer zu erwarten.`);
for (const x of P.top) zeile(`- ${B.say(x)} (r ${nf(x.r, 2)}, p ${nf(x.p, 3)}, ${x.n} Tage)`);

kopf('Letzte Schlüsseleinheiten');
for (const k of B.key(E).slice(-10))
  zeile(
    `- ${k.p.date} ${k.p.title}: ${k.u}${[...k.s, ...k.g].length ? ` (${[...k.s, ...k.g].join(', ')})` : ''}; Form ${k.x.form != null ? nf(k.x.form) + ' %' : '–'}, Beine ${k.x.legs ?? '–'}`
  );

kopf('Letzte 14 Tage');
for (let i = 13; i >= 0; i--) {
  const d = D.add(t, -i),
    x = E.dayOf(d),
    c = E.days.get(d) || {},
    a = l =>
      l
        .map(
          y =>
            `${y.name} ${T.hm(y.sec)}${y.np ? ` NP ${y.np} W` : ''}${y.tss ? ` ${y.tss} TSS` : ''}${y.hr ? ` Puls ${y.hr} (${y.hrq} % gewertet)` : ''}`
        )
        .join(' + '),
    l = [];
  for (const r of x.rows)
    l.push(
      `geplant „${r.p.title}“: ${r.acts.length ? a(r.acts) : { done: 'erledigt', skipped: 'fällt aus', missed: 'nicht gemacht', planned: 'steht an' }[T.stateOf(r.p, r.acts, t)]}`
    );
  for (const y of x.extra) if (!y.cm) l.push('ungeplant: ' + a([y]));
  const ck = [
    c.legs != null ? `Beine ${c.legs}` : '',
    c.sleep != null ? `Schlaf ${nf(c.sleep, 1)} h` : '',
    c.stomach != null ? `Magen ${c.stomach}` : '',
    c.gh ? `${c.gh} g KH/h` : '',
    c.felt === 1 ? 'schwerer als geplant' : c.felt === -1 ? 'leichter als geplant' : '',
    c.note || ''
  ]
    .filter(Boolean)
    .join(', ');
  if (l.length || ck) zeile(`- ${D.day(d)}: ${[...l, ck].filter(Boolean).join(' | ')}`);
}
