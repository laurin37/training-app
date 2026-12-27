// Liest und schreibt das Daten-Repository: ein Ordner je Sammlung, eine JSON-Datei je Dokument.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
globalThis.TM = require('../../app/js/metrics.js');
export const TM = globalThis.TM;
export const T = require('../../app/js/model.js');
require('../../app/js/kraft.js');
require('../../app/js/befunde.js');
require('../../app/js/einzel.js');
require('../../app/js/ftp.js');
require('../../app/js/leistung.js');
require('../../app/js/strava.js');
export const GH = require('../../app/js/gh.js');
export const D = T.D;
export const K = T.K;

export const SAMMLUNGEN = ['config', 'plan', 'gym', 'act', 'day', 'block', 'event', 'test', 'insight', 'coach', 'post', 'arch', 'meta'];

export function heute(jetzt = new Date(), zone = 'Europe/Berlin') {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(jetzt);
}

export class Ordner {
  constructor(pfad) {
    this.pfad = pfad;
    this.fehler = []; // unlesbare Dateien: [Pfad, Meldung]
    this.geaendert = new Set();
    for (const s of SAMMLUNGEN) this[s] = this.sammlung(s);
  }
  sammlung(name) {
    const m = new Map(),
      dir = join(this.pfad, name);
    if (!existsSync(dir)) return m;
    for (const f of readdirSync(dir)
      .filter(x => x.endsWith('.json'))
      .sort()) {
      const id = f.slice(0, -5);
      try {
        m.set(id, Object.assign({ id }, JSON.parse(readFileSync(join(dir, f), 'utf8'))));
      } catch (e) {
        this.fehler.push([`${name}/${f}`, String(e.message).split('\n')[0]]);
      }
    }
    return m;
  }
  datei(name, id) {
    return join(this.pfad, name, id + '.json');
  }
  lies(name, id) {
    const f = this.datei(name, id);
    return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null;
  }
  // Schreibt nur, wenn sich der Inhalt wirklich ändert
  schreib(name, id, inhalt) {
    const o = Object.assign({}, inhalt),
      f = this.datei(name, id);
    delete o.id;
    const text = GH.format(o);
    if (this[name] instanceof Map) this[name].set(id, Object.assign({ id }, o));
    if (existsSync(f) && readFileSync(f, 'utf8') === text) return false;
    mkdirSync(join(this.pfad, name), { recursive: true });
    writeFileSync(f, text);
    this.geaendert.add(`${name}/${id}`);
    return true;
  }
  loesch(name, id) {
    if (this[name] instanceof Map) this[name].delete(id);
    if (!existsSync(this.datei(name, id))) return;
    rmSync(this.datei(name, id));
    this.geaendert.add(`${name}/${id}`);
  }

  get cfg() {
    return this.config.get('main') || null;
  }
  // Einheiten: ältere liegen gebündelt in arch/acts-…, einzelne Dateien in act/ gehen vor
  acts() {
    const m = new Map();
    for (const a of this.arch.values()) if (a.id.startsWith('acts')) for (const x of a.items || []) m.set(x.id, x);
    for (const [k, x] of this.act) m.set(k, x);
    return [...m.values()].filter(a => D.ok(a.date)).sort((a, b) => (a.date + a.start < b.date + b.start ? -1 : 1));
  }
  days() {
    const m = new Map();
    for (const a of this.arch.values()) if (a.id.startsWith('days')) for (const x of a.items || []) m.set(x.date, x);
    for (const x of this.day.values()) m.set(x.date || x.id, x);
    return m;
  }
  plaene() {
    return [...this.plan.values()]
      .filter(p => D.ok(p.date))
      .map(p => T.planFull(p, this.cfg))
      .sort((a, b) => (a.date + a.sport < b.date + b.sport ? -1 : 1));
  }
}

// Umgebung für die Auswertungen aus app/js/befunde.js
export function umgebung(o, t = heute()) {
  const alle = [o.acts(), o.plaene()], // Fitness und Form rechnen mit allem
    aus = T.aus(o.cfg), // in der App ausgeblendet
    [acts, plans] = alle.map(l => l.filter(x => !aus.includes(x.sport))),
    by = l => {
      const m = new Map();
      for (const x of l) {
        if (!m.has(x.date)) m.set(x.date, []);
        m.get(x.date).push(x);
      }
      return m;
    };
  const A = by(acts),
    P = by(plans),
    c = new Map(),
    blocks = [...o.block.values()].sort((a, b) => a.n - b.n),
    [L, LR] = ['', 'ride'].map(nur => T.load(...alle, blocks, t, t, nur)),
    am = (l, d) => (l.length ? l[Math.max(0, Math.min(l.length - 1, D.diff(l[0].d, d)))] : null),
    pc = new Map();
  const planOf = p => {
    if (!p.code) return null;
    if (!pc.has(p)) {
      const f = T.ftpAt(o.cfg, p.date, p.in !== 0),
        q = TM.plan(p.code, f, p.sport);
      if (q) q.ftp = f;
      pc.set(p, q);
    }
    return pc.get(p);
  };
  const E = {
    acts,
    plans,
    actsBy: A,
    days: o.days(),
    cfg: o.cfg,
    today: t,
    planOf,
    blocks,
    dayOf: d => {
      if (!c.has(d)) c.set(d, T.matchDay(P.get(d) || [], A.get(d) || []));
      return c.get(d);
    },
    loadAt: d => am(L, d),
    radAt: d => am(LR, d),
    stepAt: (p, i) => {
      const q = planOf(p);
      if (!q) return null;
      let z = 0,
        b = null,
        bd = 0;
      for (const s of q.steps) {
        const d = TM.stepDur(s, p.sport),
          m = z + d / 2;
        if (m > i[0] && m < i[0] + i[1] && d > bd) {
          b = s;
          bd = d;
        }
        z += d;
      }
      return b;
    }
  };
  E.rows = plans
    .filter(p => p.date <= t && p.type !== 'ruhe')
    .map(p => {
      const r = E.dayOf(p.date).rows.find(x => x.p.id === p.id),
        l = r ? r.acts : [];
      return { p, acts: l, st: T.stateOf(p, l, t) };
    });
  E.rides = T.B.rides(E);
  return E;
}
