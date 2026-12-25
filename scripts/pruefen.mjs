// Prüft das Daten-Repository, bevor geänderte Pläne hochgeladen werden: node scripts/pruefen.mjs ../training-daten
// Zeigt Fehler, Hinweise und die kommenden Einheiten mit gerechneter Dauer und Belastung. Vergleicht außerdem mit main,
// damit niemand aus Versehen Einheiten, Tages-Checks oder selbst geprüften Puls löscht.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { D, Ordner, T, TM, heute } from './lib/daten.mjs';

const ARTEN = {
  ride: ['ga', 'lang', 'sst', 'dur', 'vo2', 'test', 'rekom', 'race', 'frei', 'ruhe'],
  gym: ['ok', 'uk', 'kraft', 'ruhe'],
  run: ['lauf', 'ga', 'lang', 'test', 'race', 'ruhe'],
  swim: ['schwimm', 'test', 'race', 'ruhe']
};

/* ---------- Vergleich mit main ---------- */
const WENIGE = 3, // so viele Einträge darf ein Zweig löschen, mehr ist eher ein Versehen
  INHALT = {
    act: ['date', 'sec', 'np', 'hrOk', 'ex', 'txt'],
    day: ['legs', 'sleep', 'stomach', 'gh', 'felt', 'note'],
    test: ['date', 'best', 'cp', 'ftp']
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
      ordner = ['act', 'arch', 'day', 'test', 'trace'];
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
    tag = (d, alt) => leerer('day', alt, tage.get(d)) && weg.add(`day/${d}.json`);
  for (const [f, alt] of dateien) {
    const [art, id] = f.replace(/\.json$/, '').split('/');
    if (kaputt.has(f)) continue; // steht schon bei den Fehlern
    if (art === 'trace') {
      if (!o.lies('trace', id) && (o.act.has(id) || acts.has(id))) weg.add(f);
    } else if (!alt) continue;
    else if (art === 'act') einheit(id, alt);
    else if (art === 'day') tag(alt.date || id, alt);
    else if (art === 'test') leerer('test', alt, o.test.get(id)) && weg.add(f);
    // Im Archiv zählt der Inhalt. Gibt es auf main auch eine einzelne Datei, gilt die
    else if (id.startsWith('acts')) for (const x of alt.items || []) alle.has(`act/${x.id}.json`) || einheit(x.id, x);
    else if (id.startsWith('days')) for (const x of alt.items || []) alle.has(`day/${x.date}.json`) || tag(x.date, x);
  }
  const l = [...weg],
    text = l.slice(0, 5).join(', ') + (l.length > 5 ? ` und ${l.length - 5} weitere` : '');
  if (l.length > WENIGE) fehler.push(`${l.length} Einträge fehlen oder sind leerer als auf main: ${text}`);
  if (fehler.length) fehler[fehler.length - 1] += '. Ist das gewollt, führ den Zweig auf GitHub selbst zusammen (Pull Request)';
  return { fehler, hinweise: l.length && l.length <= WENIGE ? [`gegenüber main fehlt oder ist leerer: ${text}`] : [] };
}

export function pruefen(pfad, t = heute()) {
  const o = new Ordner(pfad),
    fehler = o.fehler.map(([f, m]) => `${f}: kein gültiges JSON (${m})`),
    hinweise = [],
    cfg = o.cfg;
  if (!cfg) return { fehler: fehler.concat('config/main.json fehlt'), hinweise, kommend: [] };
  const v = verluste(pfad, o);
  fehler.push(...v.fehler);
  hinweise.push(...v.hinweise);
  for (const [id, a] of o.act) if (!D.ok(a.date)) fehler.push(`act/${id}.json: date fehlt oder ist kein echter Tag`);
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
  return { fehler, hinweise, kommend };
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  const { fehler, hinweise, kommend } = pruefen(process.argv[2] || '.');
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
  for (const h of hinweise) console.log('Hinweis: ' + h);
  for (const f of fehler) console.log('FEHLER:  ' + f);
  console.log(fehler.length ? `${fehler.length} Fehler` : 'Alles in Ordnung.');
  process.exit(fehler.length ? 1 : 0);
}
