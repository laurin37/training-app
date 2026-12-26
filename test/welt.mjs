// Ein Daten-Repository mit den erfundenen Daten aus beispiel.mjs, auf das beliebig viele Geräte zugreifen
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach } from 'node:test';
import { GH } from '../scripts/lib/daten.mjs';
import { ghLokal } from '../scripts/lib/ghlokal.mjs';
import { beispiel } from './beispiel.mjs';
import { oeffne } from './dom.mjs';

export const HEUTE = '2027-03-10', // ein Mittwoch
  VORLAGE = beispiel({ t: HEUTE });
const auf = [];
afterEach(() => auf.splice(0).forEach(a => a.zu()));

export function welt(vorlage = VORLAGE) {
  const dir = mkdtempSync(join(tmpdir(), 'app-')),
    gh = ghLokal({ dir }),
    pfad = p => join(dir, p + '.json');
  cpSync(vorlage, dir, { recursive: true });
  return {
    dir,
    gh,
    weg: p => rmSync(pfad(p)),
    // Alles, was darin steht: { 'plan/2027-03-10-ride': {…} }
    inhalt: () =>
      Object.fromEntries(
        readdirSync(dir, { withFileTypes: true })
          .filter(x => x.isDirectory() && !x.name.startsWith('.'))
          .flatMap(x => readdirSync(join(dir, x.name)).map(d => `${x.name}/${d.slice(0, -5)}`))
          .map(p => [p, JSON.parse(readFileSync(pfad(p), 'utf8'))])
      ),
    lies: p => (existsSync(pfad(p)) ? JSON.parse(readFileSync(pfad(p), 'utf8')) : null),
    lege: (p, o) => {
      mkdirSync(dirname(pfad(p)), { recursive: true });
      writeFileSync(pfad(p), GH.format(o));
    },
    oeffne: async (o = {}) => {
      const a = await oeffne({ dir, gh, heute: HEUTE, ...o });
      auf.push(a);
      return a;
    }
  };
}
