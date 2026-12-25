// Prüft das Daten-Repository, bevor geänderte Pläne hochgeladen werden: node scripts/pruefen.mjs ../training-daten
// Zeigt Fehler, Hinweise und die kommenden Einheiten mit gerechneter Dauer und Belastung.
import { realpathSync } from 'node:fs';
import { D, Ordner, T, TM, heute } from './lib/daten.mjs';

const ARTEN = {
  ride: ['ga', 'lang', 'sst', 'dur', 'vo2', 'test', 'rekom', 'race', 'frei', 'ruhe'],
  gym: ['ok', 'uk', 'kraft', 'ruhe'],
  run: ['lauf', 'ga', 'lang', 'test', 'race', 'ruhe'],
  swim: ['schwimm', 'test', 'race', 'ruhe']
};

export function pruefen(pfad, t = heute()) {
  const o = new Ordner(pfad),
    fehler = o.fehler.map(([f, m]) => `${f}: kein gültiges JSON (${m})`),
    hinweise = [],
    cfg = o.cfg;
  if (!cfg) return { fehler: fehler.concat('config/main.json fehlt'), hinweise, kommend: [] };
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
