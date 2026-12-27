// Prüft das Daten-Repository, bevor geänderte Pläne hochgeladen werden: node scripts/pruefen.mjs ../training-daten
// Zeigt Fehler, Hinweise und die kommenden Einheiten mit gerechneter Dauer und Belastung. Vergleicht außerdem mit main,
// damit niemand aus Versehen Einheiten, Tages-Checks oder selbst geprüften Puls löscht.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { D, K, Ordner, T, TM, heute } from './lib/daten.mjs';

const ARTEN = {
  ride: ['ga', 'lang', 'sst', 'dur', 'vo2', 'test', 'rekom', 'race', 'frei', 'ruhe'],
  gym: [...K.ARTEN, 'ruhe'],
  run: ['lauf', 'ga', 'lang', 'test', 'race', 'ruhe'],
  swim: ['schwimm', 'test', 'race', 'ruhe']
};

/* ---------- Vergleich mit main ---------- */
const WENIGE = 3, // so viele Einträge darf ein Zweig löschen, mehr ist eher ein Versehen
  INHALT = {
    act: ['date', 'sec', 'np', 'hrOk', 'ex', 'txt'],
    day: ['legs', 'sleep', 'stomach', 'gh', 'felt', 'note'],
    test: ['date', 'best', 'cp', 'ftp'],
    gym: ['name', 'tage']
  };
// Dateien, die es auf main gibt und die hier fehlen oder anders sind: [[Pfad, Inhalt auf main]].
// Ohne Git oder ohne main (Beispieldaten, Kopie) gibt es nichts zu vergleichen.
function anders(pfad) {
  const git = (...a) =>
      execFileSync('git', ['-C', pfad, ...a], { encoding: 'utf8', maxBuffer: 2 ** 28, stdio: ['ignore', 'pipe', 'ignore'] }),
    liste = (...a) =>
      git(...a)
        .split('\0')
        .filter(Boolean);
  try {
    const basis = git('merge-base', 'HEAD', 'origin/main').trim(),
      ordner = ['act', 'arch', 'day', 'gym', 'post', 'test', 'trace'];
    return {
      alle: new Set(liste('ls-tree', '-r', '-z', '--name-only', basis)),
      dateien: liste('diff', '-z', '--name-only', '--no-renames', '--diff-filter=DM', '--relative', basis, '--', ...ordner).map(f => {
        try {
          return [f, f.startsWith('trace/') ? null : JSON.parse(git('show', `${basis}:./${f}`))];
        } catch {
          return [f, null];
        }
      })
    };
  } catch {
    return { alle: new Set(), dateien: [] };
  }
}
function verluste(pfad, o) {
  const { alle, dateien } = anders(pfad),
    acts = new Map(o.acts().map(a => [a.id, a])),
    tage = o.days(),
    kaputt = new Set(o.fehler.map(f => f[0])),
    fehler = [],
    weg = new Set();
  const leerer = (art, alt, neu) => !neu || INHALT[art].some(k => alt[k] != null && neu[k] == null),
    einheit = (id, alt) => {
      const neu = o.act.get(id) || acts.get(id),
        w = `act/${id}.json`;
      if (alt.hrBy && !neu) fehler.push(`${w}: gelöscht, obwohl der Puls selbst geprüft ist`);
      else if (alt.hrBy && (!neu.hrBy || JSON.stringify(neu.hrOk) !== JSON.stringify(alt.hrOk)))
        fehler.push(`${w}: selbst geprüfte Pulsabschnitte (hrOk) geändert`);
      else if (leerer('act', alt, neu)) weg.add(w);
    },
    tag = (d, alt) => leerer('day', alt, tage.get(d)) && weg.add(`day/${d}.json`),
    // Gepostet wird nur, was in der App ausgewählt ist. Titel und Text vorzuschlagen, ist in Ordnung
    auftrag = (id, alt) => {
      const neu = o.post.get(id) || {};
      if (['um', 'fertig', 'sid'].some(k => neu[k] !== alt[k]))
        fehler.push(`post/${id}.json: um, fertig und sid ändern nur die App und die Automatik, sonst ginge die Einheit an Strava`);
    };
  for (const [f, alt] of dateien) {
    const [art, id] = f.replace(/\.json$/, '').split('/');
    if (kaputt.has(f)) continue; // steht schon bei den Fehlern
    if (art === 'trace') {
      if (!o.lies('trace', id) && (o.act.has(id) || acts.has(id))) weg.add(f);
    } else if (!alt) continue;
    else if (art === 'post') auftrag(id, alt);
    else if (art === 'act') einheit(id, alt);
    else if (art === 'day') tag(alt.date || id, alt);
    else if (art === 'test' || art === 'gym') leerer(art, alt, o[art].get(id)) && weg.add(f);
    // Im Archiv zählt der Inhalt. Gibt es auf main auch eine einzelne Datei, gilt die
    else if (id.startsWith('acts')) for (const x of alt.items || []) alle.has(`act/${x.id}.json`) || einheit(x.id, x);
    else if (id.startsWith('days')) for (const x of alt.items || []) alle.has(`day/${x.date}.json`) || tag(x.date, x);
  }
  // Neue Dateien nennt der Vergleich nicht
  if (alle.size) for (const id of o.post.keys()) if (!alle.has(`post/${id}.json`)) auftrag(id, {});
  const l = [...weg],
    text = l.slice(0, 5).join(', ') + (l.length > 5 ? ` und ${l.length - 5} weitere` : '');
  if (l.length > WENIGE) fehler.push(`${l.length} Einträge fehlen oder sind leerer als auf main: ${text}`);
  if (fehler.length) fehler[fehler.length - 1] += '. Ist das gewollt, führ den Zweig auf GitHub selbst zusammen (Pull Request)';
  return { fehler, hinweise: l.length && l.length <= WENIGE ? [`gegenüber main fehlt oder ist leerer: ${text}`] : [] };
}

/* ---------- Trainingspläne für Kraft ---------- */
// Die App liest auch Unvollständiges und nimmt dann übliche Werte. Hier fällt alles auf, was sie dabei ersetzen würde
const ZEIT = /^\d{4}-\d\d-\d\d(T\d\d:\d\d(:\d\d)?)?$/,
  zeitOk = x => typeof x === 'string' && ZEIT.test(x) && D.ok(x.slice(0, 10)),
  zahl = (z, von, bis) => typeof z === 'number' && z >= von && z <= bis,
  ganz = (z, von, bis) => Number.isInteger(z) && z >= von && z <= bis,
  // Felder einer Übung: wann sie stimmen, und was hineingehört. Nur s und w müssen da sein
  FELDER = {
    s: [z => ganz(z, 1, 20), 'die Zahl der Sätze'],
    w: [z => Array.isArray(z) && z.length === 2 && z.every(x => ganz(x, 1, 600)) && z[0] <= z[1], 'die Wiederholungen von und bis: [6, 8]'],
    p: [z => z === 0 || ganz(z, 20, 1200), 'die Pause in Sekunden, 3 Minuten sind 180'],
    kg: [z => zahl(z, 0, 1000), 'das Gewicht in kg'],
    ab: [zeitOk, 'der Tag, ab dem kg gilt, zum Beispiel 2027-01-31'],
    st: [z => zahl(z, 0.1, 50), 'die Steigerung in kg'],
    auf: [z => ganz(z, 0, 4), 'die Zahl der Aufwärmsätze, höchstens 4'],
    rir: [z => ganz(z, 0, 5), 'die Reserve, höchstens 5']
  };
function trainingsplaene(o, t) {
  const fehler = [],
    hinweise = [],
    plaene = [...o.gym.values()].map(K.plan),
    verlauf = K.verlauf(o.acts(), K.namen(plaene)),
    // Aktiv ist einer, dazu die, die schon für später bereitstehen
    aktiv = tag => K.aktiv(plaene, tag + 'T23:59'),
    gilt = p => p === aktiv(t) || p.seit > t,
    doppelt = l => [...new Set(l.filter((x, i) => l.indexOf(x) !== i))];
  for (const [id, roh] of o.gym) {
    const w = `gym/${id}.json`,
      plan = plaene.find(p => p.id === id);
    if (!roh.name) fehler.push(`${w}: name fehlt`);
    if (roh.seit != null && !zeitOk(roh.seit)) fehler.push(`${w}: seit ist kein Zeitpunkt wie 2027-01-31T18:30`);
    if (!Array.isArray(roh.tage) || roh.tage.length !== plan.tage.length) {
      fehler.push(`${w}: tage muss eine Liste von Trainings sein`);
      continue;
    }
    for (const x of doppelt(roh.tage.map(x => x.id))) fehler.push(`${w}: Die id „${x == null ? 'leer' : x}“ steht bei mehreren Trainings`);
    for (const x of doppelt(plan.tage.map(x => K.key(x.name)))) fehler.push(`${w}: Zwei Trainings heißen „${x}“`);
    for (const { i, ex, name } of plan.tage) {
      const x = roh.tage[i],
        wo = `${w}, ${name}`;
      if (!x.id || !x.name) fehler.push(`${wo}: id und name braucht jedes Training`);
      if (!K.ARTEN.includes(x.type)) fehler.push(`${wo}: type muss ${K.ARTEN.join(', ')} sein`);
      if (!Array.isArray(x.ex) || x.ex.length !== ex.length) {
        fehler.push(`${wo}: ex muss eine Liste von Übungen sein`);
        continue;
      }
      for (const e of ex) {
        const y = x.ex[e.i],
          hier = `${wo}, ${e.n}`;
        if (!y.n) fehler.push(`${wo}: Übung ${e.i + 1} hat keinen Namen (n)`);
        for (const [k, [ok, was]] of Object.entries(FELDER))
          if ((y[k] != null || k === 's' || k === 'w') && !ok(y[k])) fehler.push(`${hier}: ${k} ist ${was}`);
        if (gilt(plan) && y.kg != null && y.ab == null && verlauf.has(K.key(e.n)))
          hinweise.push(`${hier}: kg zählt nur beim ersten Mal. Soll es jetzt gelten, setz ab auf den Tag, ab dem`);
      }
      for (const n of doppelt(ex.map(e => K.key(e.n)))) hinweise.push(`${wo}: „${n}“ steht zweimal darin`);
    }
    if (!gilt(plan)) continue;
    const namen = [...new Set(plan.tage.flatMap(x => x.ex.map(e => e.n)))],
      fremd = namen.filter(n => !K.uebung(n).haupt.length),
      neu = verlauf.size ? namen.filter(n => !verlauf.has(K.key(n))) : [];
    if (fremd.length) hinweise.push(`${w}: Muskeln unbekannt, die Sätze zählen zu keiner Muskelgruppe: ${fremd.join(', ')}`);
    if (neu.length) hinweise.push(`${w}: noch nie gemacht: ${neu.join(', ')}. Hießen sie bisher anders, trag den alten Namen in alt ein`);
  }
  // Kommende Krafttrainings im Kalender erkennt die App am Namen des Trainings
  if (plaene.length)
    for (const p of o.plan.values()) {
      const a = p.sport === 'gym' && p.type !== 'ruhe' && !p.status && D.ok(p.date) && p.date >= t && aktiv(p.date);
      if (a && !a.tage.some(x => K.passt(p, x)))
        hinweise.push(`plan/${p.id}.json: „${p.title}“ steht nicht in „${a.name}“ (${a.tage.map(x => x.name).join(', ')})`);
    }
  const a = aktiv(t),
    n =
      a &&
      K.naechstes(
        a,
        o.acts(),
        o.plaene().filter(p => p.sport === 'gym'),
        t
      );
  return { fehler, hinweise, stand: a ? `Kraft: aktiv ist „${a.name}“${n ? `, als Nächstes ${n.tag.name}` : ''}` : '' };
}

export function pruefen(pfad, t = heute()) {
  const o = new Ordner(pfad),
    fehler = o.fehler.map(([f, m]) => `${f}: kein gültiges JSON (${m})`),
    hinweise = [],
    cfg = o.cfg;
  if (!cfg) return { fehler: fehler.concat('config/main.json fehlt'), hinweise, kommend: [] };
  const v = verluste(pfad, o),
    kraft = trainingsplaene(o, t);
  fehler.push(...v.fehler, ...kraft.fehler);
  hinweise.push(...v.hinweise, ...kraft.hinweise);
  for (const [id, a] of o.act) if (!D.ok(a.date)) fehler.push(`act/${id}.json: date fehlt oder ist kein echter Tag`);
  const acts = new Set(o.acts().map(a => a.id));
  for (const [id, x] of o.post) {
    if (['name', 'text'].some(k => x[k] != null && typeof x[k] !== 'string'))
      fehler.push(`post/${id}.json: name und text müssen Text sein`);
    if (!x.um && !acts.has(id)) hinweise.push(`post/${id}.json: Eine fertige Einheit mit dieser Kennung gibt es nicht`);
  }
  const plaene = o.plaene(),
    by = new Map();
  for (const p of plaene) by.set(p.date, (by.get(p.date) || []).concat(p));
  for (const [id, p] of o.plan) {
    const w = `plan/${id}.json`,
      neu = p.date >= t;
    if (!D.ok(p.date)) {
      fehler.push(`${w}: date fehlt, ist nicht im Format 2027-01-31 oder kein echter Tag`);
      continue;
    }
    if (!ARTEN[p.sport]) fehler.push(`${w}: sport muss ride, run, swim oder gym sein`);
    else if (!ARTEN[p.sport].includes(p.type))
      fehler.push(`${w}: type „${p.type}“ gibt es bei ${p.sport} nicht (${ARTEN[p.sport].join(', ')})`);
    if (!p.title && p.type !== 'ruhe') fehler.push(`${w}: title fehlt`);
    if (!neu || p.type === 'ruhe' || p.status === 'skipped') continue;
    if (!/^\d{4}-\d\d-\d\d-(ride|run|swim|gym)(-[a-z0-9]+)?$/.test(id))
      hinweise.push(`${w}: Name besser nach dem Muster ${p.date}-${p.sport}`);
    if (p.sport === 'gym') {
      if (!p.dur) hinweise.push(`${w}: dur (Sekunden) fehlt`);
      continue;
    }
    const q = p.code ? TM.plan(p.code, T.ftpAt(cfg, p.date, p.in !== 0), p.sport) : null;
    if (!q) {
      (p.sport === 'ride' ? fehler : hinweise).push(`${w}: ohne lesbaren Workout-Text in code${p.dur ? '' : ' und ohne dur'}`);
      continue;
    }
    for (const s of q.steps)
      if (s.lo == null && s.lw == null && !s.zone)
        fehler.push(`${w}: Schritt über ${Math.round(s.dur / 60)} min hat kein Ziel in % oder Watt`);
    for (const z of String(p.code).split('\n'))
      if (/^\s*-/.test(z) && !TM.parse(z).steps.length) fehler.push(`${w}: Zeile „${z.trim()}“ ist nicht lesbar`);
    for (const k of T.konflikte(p, p.date, by)) hinweise.push(`${w}: ${k}`);
  }
  const kommend = plaene.filter(p => p.date >= t && p.status !== 'skipped' && p.type !== 'ruhe'),
    wochen = new Map();
  for (const p of kommend.filter(p => p.sport === 'ride')) wochen.set(D.mon(p.date), (wochen.get(D.mon(p.date)) || 0) + (p.dur || 0));
  for (const [m, s] of wochen)
    if (cfg.maxH && s / 3600 > cfg.maxH) hinweise.push(`Woche ab ${D.short(m)}: ${T.hh(s)} Rad, mehr als dein Limit von ${cfg.maxH} h`);
  return { fehler, hinweise, kommend, kraft: kraft.stand };
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  const { fehler, hinweise, kommend, kraft } = pruefen(process.argv[2] || '.');
  for (const p of kommend)
    console.log(
      [
        D.day(p.date).padEnd(10),
        T.SP[p.sport].padEnd(9),
        T.hm(p.dur).padStart(7),
        (p.sport !== 'gym' && p.tss ? p.tss + ' TSS' : '').padStart(8),
        ' ' + p.title + (p.key ? ' (Schlüsseleinheit)' : '')
      ].join(' ')
    );
  if (kraft) console.log(kraft);
  for (const h of hinweise) console.log('Hinweis: ' + h);
  for (const f of fehler) console.log('FEHLER:  ' + f);
  console.log(fehler.length ? `${fehler.length} Fehler` : 'Alles in Ordnung.');
  process.exit(fehler.length ? 1 : 0);
}
