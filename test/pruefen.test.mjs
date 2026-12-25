import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { Ordner } from '../scripts/lib/daten.mjs';
import { pruefen } from '../scripts/pruefen.mjs';
import { beispiel } from './beispiel.mjs';

const T0 = '2026-12-25';
test('Beispieldaten sind fehlerfrei', () => {
  const r = pruefen(beispiel({ t: T0 }), T0);
  assert.deepEqual(r.fehler, []);
  assert.ok(r.kommend.length > 8);
  assert.ok(r.kommend.every(p => p.sport === 'gym' || p.tss > 0));
});
test('Fehler und Regelverstöße werden gemeldet', () => {
  const dir = beispiel({ t: T0 }),
    o = new Ordner(dir);
  o.schreib('plan', '2026-12-28-ride', { date: '2026-12-28', sport: 'ride', type: 'vo2', title: 'VO2', code: '- 10m\n- 5m 110%\n- murks' });
  o.schreib('plan', '2026-12-30-ride', { date: '2026-12-30', sport: 'ride', type: 'xyz', title: 'x', code: '- 10m 50%' });
  o.schreib('plan', '2026-12-31-run', { date: '31.12.2026', sport: 'run', type: 'lauf', title: 'Lauf' });
  o.schreib('plan', '2027-02-30-ride', { date: '2027-02-30', sport: 'ride', type: 'ga', title: 'GA', code: '- 60m 65%' });
  writeFileSync(join(dir, 'plan', 'kaputt.json'), '{');
  const f = pruefen(dir, T0),
    t = f.fehler.join('\n'),
    h = f.hinweise.join('\n');
  assert.match(t, /Schritt über 10 min hat kein Ziel/);
  assert.match(t, /„- murks“ ist nicht lesbar/);
  assert.match(t, /type „xyz“/);
  assert.match(t, /2026-12-31-run\.json: date/);
  assert.match(t, /2027-02-30-ride\.json: date/);
  assert.match(t, /kaputt\.json: kein gültiges JSON/);
  assert.match(h, /2026-12-28-ride\.json: Am Tag danach folgt eine harte Einheit/);
});
test('Befunde als Text', () => {
  const t = execFileSync('node', ['scripts/befunde.mjs', beispiel()], { cwd: join(import.meta.dirname, '..') }).toString();
  for (const x of ['# Stand', '## Letzte 6 Wochen', 'Puls bei 150 W', '## Auffällige Zusammenhänge', '## Letzte 14 Tage'])
    assert.ok(t.includes(x), x);
  assert.ok(!/undefined|NaN/.test(t), t.match(/.*(undefined|NaN).*/));
});
