// Abgleich zwischen Daten-Repository und Intervals.icu. Läuft in GitHub Actions (siehe vorlage/.github/workflows/abgleich.yml) oder von Hand:
//   INTERVALS_KEY=… node scripts/abgleich.mjs ../training-daten [--voll]
// Schreibt nur Dateien; Commit und Push macht der Workflow. Der Schlüssel erscheint in keiner Ausgabe.
import { realpathSync, writeFileSync } from 'node:fs';
import { Ordner, T, heute } from './lib/daten.mjs';
import { Intervals, einheitenHolen, gewichtHolen, konto, planUebertragen } from './lib/intervals.mjs';

export async function abgleich(pfad, { key, voll = false, jetzt = new Date(), api } = {}) {
  const o = new Ordner(pfad),
    t = heute(jetzt),
    alt = o.meta.get('status') || {},
    s = {
      verbunden: false,
      meldung: '',
      einheitenMsg: alt.einheitenMsg || '',
      geraete: alt.geraete,
      ftp: alt.ftp,
      einheiten: alt.einheiten || {}
    };
  if (!o.cfg) throw new Error('config/main.json fehlt oder ist unlesbar');
  if (!key) s.meldung = 'Es fehlt noch der API-Schlüssel von Intervals.icu (Secret INTERVALS_KEY).';
  else {
    const a = new Intervals(key, api),
      e = await einheitenHolen(a, o, t, { voll, jetzt, vermisst: alt.vermisst });
    s.einheitenMsg = e.text;
    const { nurStrava, vermisst } = e.ok ? e : alt;
    if (nurStrava) s.nurStrava = nurStrava;
    if (vermisst && Object.keys(vermisst).length) s.vermisst = vermisst;
    // Erledigte Einheiten festhalten, damit sie nicht noch einmal übertragen werden
    for (const [p, ids] of T.settleList(o.plaene(), o.acts(), t))
      o.schreib('plan', p.id, Object.assign({}, o.plan.get(p.id), { status: 'done', act: ids }));
    const r = await planUebertragen(a, o.plaene(), o.cfg, s.einheiten, t, voll);
    s.einheiten = r.merk;
    s.meldung = r.text;
    s.verbunden = !r.schluessel && (r.ok || !!alt.verbunden);
    if (r.ok) Object.assign(s, await konto(a));
    const gewicht = await gewichtHolen(a, o, t);
    if (gewicht) s.gewichtMsg = gewicht;
  }
  if (o.fehler.length) s.meldung = [s.meldung, `Unlesbar: ${o.fehler.map(f => f[0]).join(', ')}.`].filter(Boolean).join(' ');
  o.schreib('meta', 'status', s);
  return { geaendert: [...o.geaendert], status: s, fehler: o.fehler };
}

const titel = l => {
  const n = k => l.filter(x => x.startsWith(k + '/')).length,
    t = [
      n('act') ? `${n('act')} ${n('act') === 1 ? 'Einheit' : 'Einheiten'}` : '',
      n('plan') ? `${n('plan')} ${n('plan') === 1 ? 'Plan' : 'Pläne'}` : '',
      n('config') ? 'Gewicht' : '',
      n('meta') ? 'Stand' : ''
    ].filter(Boolean);
  return `Abgleich: ${t.join(', ') || 'Dateien'}`;
};

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  const arg = process.argv.slice(2),
    pfad = arg.find(a => !a.startsWith('--')) || '.',
    r = await abgleich(pfad, { key: process.env.INTERVALS_KEY, voll: arg.includes('--voll') });
  for (const [f, m] of r.fehler) console.log(`::warning file=${f}::${f} ist kein gültiges JSON: ${m}`);
  console.log(r.status.einheitenMsg, r.status.meldung);
  if (r.status.gewichtMsg) console.log('Gewicht:', r.status.gewichtMsg);
  console.log(r.geaendert.length ? `Geändert: ${r.geaendert.join(', ')}` : 'Nichts geändert.');
  const i = arg.indexOf('--titel');
  if (i >= 0) writeFileSync(arg[i + 1], titel(r.geaendert) + '\n');
}
