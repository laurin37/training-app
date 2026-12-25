/* Daten in einem GitHub-Repository: eine JSON-Datei je Dokument, z. B. plan/2026-12-29-ride.json.
   Gelesen wird über Baum und Blobs, geschrieben als ein Commit für alle Änderungen, die kurz nacheinander kommen.
   Bis dahin liegt jede Änderung im Zwischenspeicher des Geräts und geht spätestens beim nächsten Öffnen raus.
   Läuft in der Seite und in Node (Tests). */
(function (g) {
  'use strict';
  const PFAD = /^([a-z]+)\/([^/]+)\.json$/;

  /* ---------- Hilfen ---------- */
  // Jedes Feld in einer Zeile, Listen aus Objekten oder Sätzen untereinander: so bleiben Änderungen in Git lesbar
  const format = o => {
    const wert = v => {
      const unter =
        Array.isArray(v) &&
        v.length > 1 &&
        v.some(x => (x && typeof x === 'object' && !Array.isArray(x)) || (typeof x === 'string' && x.length > 40));
      return unter ? `[\n${v.map(x => '  ' + JSON.stringify(x)).join(',\n')}\n ]` : JSON.stringify(v);
    };
    const felder = Object.keys(o).filter(k => o[k] !== undefined);
    return `{\n${felder.map(k => ` ${JSON.stringify(k)}: ${wert(o[k])}`).join(',\n')}\n}\n`;
  };
  const gleich = (a, b) => JSON.stringify(sortiert(a)) === JSON.stringify(sortiert(b));
  const sortiert = v =>
    Array.isArray(v)
      ? v.map(sortiert)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map(k => [k, sortiert(v[k])])
          )
        : v;
  // Dieselbe Prüfsumme, die Git für eine Datei bildet
  const blobSha = async text => {
    const b = new TextEncoder().encode(text),
      kopf = new TextEncoder().encode(`blob ${b.length}\0`),
      all = new Uint8Array(kopf.length + b.length);
    all.set(kopf);
    all.set(b, kopf.length);
    return [...new Uint8Array(await crypto.subtle.digest('SHA-1', all))].map(x => x.toString(16).padStart(2, '0')).join('');
  };
  // Drei Stände zusammenführen: Felder, die ich geändert habe, gewinnen; alles andere kommt von dort
  const vereinen = (basis, meins, dort) => {
    if (meins === null) return null;
    if (!dort) return meins;
    const b = basis || {},
      o = {};
    for (const k of new Set([...Object.keys(dort), ...Object.keys(meins)])) {
      const v = gleich(meins[k], b[k]) ? dort[k] : meins[k];
      if (v !== undefined) o[k] = v;
    }
    return o;
  };
  const viele = async (liste, n, f) => {
    const l = liste.slice();
    await Promise.all(
      Array.from({ length: Math.min(n, l.length) }, async () => {
        while (l.length) await f(l.shift());
      })
    );
  };
  const speicherLeer = () => {
    const m = new Map();
    return {
      alle: async () => new Map(m),
      set: async (k, v) => {
        m.set(k, v);
      },
      del: async k => {
        m.delete(k);
      }
    };
  };

  /* ---------- Speicher ---------- */
  class Daten {
    // repo: "name/repo", token: Zugangsschlüssel, spaeter: diese Ordner erst bei Bedarf laden
    constructor(o) {
      Object.assign(
        this,
        {
          branch: 'main',
          api: 'https://api.github.com',
          spaeter: ['trace'],
          pause: 10000, // so lange ohne neue Änderung warten, dann ein Commit für alle
          hoechstens: 60000, // aber nie länger als so
          fetch: (...a) => g.fetch(...a),
          cache: speicherLeer(),
          onChange() {},
          onState() {}
        },
        o
      );
      this.baum = new Map(); // Pfad -> Prüfsumme auf GitHub
      this.blobs = new Map(); // Prüfsumme -> Inhalt
      this.offen = new Map(); // Pfad -> { neu: Inhalt oder null, basis: Stand vor der Änderung }
      this.commit = null;
      this.tree = null;
      this.stand = { st: 'idle', msg: '' };
      this.lauf = null;
      this.uhr = 0; // läuft, solange noch Änderungen gesammelt werden
      this.seit = 0; // erste Änderung der laufenden Sammlung
      this.eilig = false; // App im Hintergrund: nichts mehr sammeln
    }

    /* ---------- Anfragen ---------- */
    async ruf(methode, pfad, body, roh) {
      let r;
      const kopf = {
        Accept: roh ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        Authorization: 'Bearer ' + this.token
      };
      if (body) kopf['Content-Type'] = 'application/json';
      try {
        r = await this.fetch(`${this.api}/repos/${this.repo}${pfad}`, {
          method: methode,
          headers: kopf,
          body: body ? JSON.stringify(body) : undefined,
          cache: 'no-store'
        });
      } catch (e) {
        throw Object.assign(new Error('Keine Verbindung zu GitHub'), { code: 'offline' });
      }
      if (r.ok) return r.status === 204 ? null : roh ? r.text() : r.json();
      let t = '';
      try {
        t = (await r.json()).message || '';
      } catch (e) {
        /* ohne Text */
      }
      const code =
        r.status === 401
          ? 'token'
          : r.status === 403 && /rate limit/i.test(t)
            ? 'limit'
            : r.status === 403
              ? 'recht'
              : r.status === 404
                ? 'fehlt'
                : r.status === 409 && /empty/i.test(t)
                  ? 'leer'
                  : r.status === 422 || r.status === 409
                    ? 'veraltet'
                    : 'fehler';
      throw Object.assign(new Error(t || 'Fehler ' + r.status), { code, status: r.status });
    }

    /* ---------- Lesen ---------- */
    zustand(st, msg = '', code = '') {
      this.stand = { st, msg, code };
      this.onState(this.stand);
    }
    // Stand aus dem Zwischenspeicher zeigen, damit die App sofort da ist
    async start() {
      const m = await this.cache.alle().catch(() => new Map()),
        s = m.get('stand');
      for (const [k, v] of m) if (k.startsWith('b:')) this.blobs.set(k.slice(2), v);
      if (s) {
        this.commit = s.commit;
        this.tree = s.tree;
        this.baum = new Map(s.baum);
      }
      for (const [p, v] of m.get('offen') || []) this.offen.set(p, v);
      return !!s;
    }
    // Direkt nach einem Commit meldet GitHub manchmal noch kurz den Stand davor
    ueberholt(commit) {
      return !!this.eigen && Date.now() - this.eigen.zeit < 12e4 && this.eigen.alt.has(commit);
    }
    brauch(pfad) {
      const m = pfad.match(PFAD);
      return !!m && !this.spaeter.includes(m[1]);
    }
    async holen() {
      const b = await this.ruf('GET', '/branches/' + this.branch),
        commit = b.commit.sha;
      if (commit === this.commit || this.ueberholt(commit)) return false;
      const tree = b.commit.commit.tree.sha,
        t = await this.ruf('GET', `/git/trees/${tree}?recursive=1`),
        neu = new Map(t.tree.filter(x => x.type === 'blob' && PFAD.test(x.path)).map(x => [x.path, x.sha]));
      const fehlt = [...new Set([...neu].filter(([p, s]) => this.brauch(p) && !this.blobs.has(s)).map(([, s]) => s))];
      let n = 0;
      await viele(fehlt, 12, async s => {
        await this.blob(s);
        if (fehlt.length > 20 && ++n % 10 === 0) this.zustand('busy', `Lade ${n} von ${fehlt.length} Dateien …`);
      });
      const alt = this.baum,
        anders = new Set([...new Set([...alt.keys(), ...neu.keys()])].filter(p => alt.get(p) !== neu.get(p)));
      for (const [p, v] of this.offen)
        if (anders.has(p)) {
          // inzwischen auch dort geändert
          const dort = neu.has(p) ? await this.blob(neu.get(p)) : null;
          v.neu = vereinen(v.basis, v.neu, dort);
          v.basis = dort;
        }
      this.baum = neu;
      this.commit = commit;
      this.tree = tree;
      await this.merken();
      if (anders.size) this.onChange(new Set([...anders].map(p => p.split('/')[0])));
      return true;
    }
    async blob(sha) {
      if (this.blobs.has(sha)) return this.blobs.get(sha);
      const o = JSON.parse(await this.ruf('GET', '/git/blobs/' + sha, null, true));
      this.blobs.set(sha, o);
      await this.cache.set('b:' + sha, o).catch(() => {});
      return o;
    }
    async merken() {
      await this.cache.set('stand', { commit: this.commit, tree: this.tree, baum: [...this.baum] }).catch(() => {});
      const gut = new Set(this.baum.values());
      for (const s of [...this.blobs.keys()])
        if (!gut.has(s)) {
          this.blobs.delete(s);
          await this.cache.del('b:' + s).catch(() => {});
        }
    }
    // Aktueller Inhalt: eigene offene Änderung vor dem Stand auf GitHub
    async lesen(pfad) {
      if (this.offen.has(pfad)) return this.offen.get(pfad).neu;
      return this.baum.has(pfad) ? this.blob(this.baum.get(pfad)) : null;
    }
    ordner(name) {
      const o = new Map();
      for (const [p, s] of this.baum)
        if (p.startsWith(name + '/') && this.blobs.has(s)) o.set(p.slice(name.length + 1, -5), this.blobs.get(s));
      for (const [p, v] of this.offen)
        if (p.startsWith(name + '/')) {
          const id = p.slice(name.length + 1, -5);
          if (v.neu === null) o.delete(id);
          else o.set(id, v.neu);
        }
      return o;
    }

    /* ---------- Schreiben ---------- */
    // Bis zum Sichern auf dem Gerät ohne Warten, damit auch die letzte Eingabe vor dem Schließen ankommt
    async schreiben(pfad, neu) {
      if (!PFAD.test(pfad)) throw new Error('Unerwarteter Pfad ' + pfad);
      const alt = this.offen.get(pfad),
        inhalt = neu === null ? null : JSON.parse(JSON.stringify(neu));
      if (inhalt) delete inhalt.id; // die Kennung steckt im Dateinamen
      const basis = alt ? alt.basis : this.blobs.get(this.baum.get(pfad)) || null;
      this.offen.set(pfad, { neu: inhalt, basis });
      // Sichert das Gerät die Änderung nicht, soll sie nur kurz warten
      const sichern = this.cache.set('offen', [...this.offen]).catch(() => this.planen(Math.min(this.pause, 1500)));
      this.zustand('busy', 'Speichert …');
      this.planen(this.pause);
      this.onChange(new Set([pfad.split('/')[0]]));
      await sichern;
    }
    planen(pause) {
      if (this.eilig) return void this.abgleich().catch(() => {});
      clearTimeout(this.uhr);
      this.seit = this.seit || Date.now();
      const rest = this.seit + this.hoechstens - Date.now();
      this.uhr = setTimeout(() => this.abgleich().catch(() => {}), Math.max(0, Math.min(pause, rest)));
    }
    // Holt den Stand von GitHub und schreibt die offenen Änderungen als einen Commit.
    // sofort = false: Werden gerade Änderungen gesammelt, nur holen und die Sammlung nicht unterbrechen
    abgleich(sofort = true) {
      if (sofort) {
        clearTimeout(this.uhr);
        this.uhr = this.seit = 0;
      }
      return (this.lauf = (this.lauf || Promise.resolve()).catch(() => {}).then(() => this.runde()));
    }
    async runde() {
      try {
        if (!this.commit) this.zustand('busy', 'Lade deine Daten …');
        await this.holen();
        for (let versuch = 0; this.offen.size && !this.uhr; versuch++) {
          const weg = new Map(this.offen),
            eintrag = [],
            shas = new Map();
          for (const [p, v] of weg) {
            const text = v.neu === null ? null : format(v.neu),
              sha = text === null ? null : await blobSha(text);
            if ((sha || undefined) === this.baum.get(p)) continue;
            shas.set(p, sha);
            eintrag.push(
              sha ? { path: p, mode: '100644', type: 'blob', content: text } : { path: p, mode: '100644', type: 'blob', sha: null }
            );
          }
          if (eintrag.length) {
            const tree = await this.ruf('POST', '/git/trees', { base_tree: this.tree, tree: eintrag }),
              c = await this.ruf('POST', '/git/commits', { message: this.titel(eintrag), tree: tree.sha, parents: [this.commit] });
            try {
              await this.ruf('PATCH', '/git/refs/heads/' + this.branch, { sha: c.sha, force: false });
            } catch (e) {
              if (e.code === 'veraltet' && versuch < 5) {
                await this.holen();
                continue;
              }
              throw e;
            }
            this.eigen = { alt: (this.eigen ? this.eigen.alt : new Set()).add(this.commit), zeit: Date.now() };
            this.commit = c.sha;
            this.tree = tree.sha;
            for (const [p, sha] of shas) {
              if (sha) {
                const v = weg.get(p).neu;
                this.baum.set(p, sha);
                this.blobs.set(sha, v);
                await this.cache.set('b:' + sha, v).catch(() => {});
              } else this.baum.delete(p);
            }
          }
          for (const [p, v] of weg) {
            const jetzt = this.offen.get(p);
            if (jetzt && (jetzt === v || gleich(jetzt.neu, v.neu))) this.offen.delete(p);
            else if (jetzt) jetzt.basis = v.neu;
          } // während des Speicherns weiter geändert
          await this.cache.set('offen', [...this.offen]).catch(() => {});
          await this.merken();
        }
        if (this.offen.size) this.zustand('busy', 'Speichert …');
        else this.zustand('ok', 'Alles gespeichert');
      } catch (e) {
        this.zustand(e.code === 'offline' ? 'off' : 'err', this.meldung(e), e.code);
        throw e;
      }
    }
    titel(l) {
      const n = l.map(x => x.path.replace(/\.json$/, ''));
      return `App: ${n.length === 1 ? n[0] : `${n.length} Änderungen`}${n.length > 1 ? `\n\n${n.map(x => '- ' + x).join('\n')}` : ''}`;
    }
    meldung(e) {
      const o = this.offen.size ? ' Deine Änderungen sind auf diesem Gerät gesichert.' : '';
      return (
        {
          offline: 'Keine Verbindung zu GitHub.' + o,
          token: 'Der Zugangsschlüssel ist abgelaufen oder ungültig.' + o,
          recht: 'Dem Zugangsschlüssel fehlt das Recht dafür (Contents: Read and write).',
          fehlt: `Das Repository ${this.repo} ist mit diesem Schlüssel nicht erreichbar.`,
          leer: `Das Repository ${this.repo} ist noch leer.`,
          limit: 'GitHub bittet um eine Pause. Der nächste Versuch läuft von selbst.' + o
        }[e.code] || `GitHub meldet: ${e.message}.` + o
      );
    }

    /* ---------- Automatik (GitHub Actions) ---------- */
    async anstossen(datei, inputs) {
      await this.ruf('POST', `/actions/workflows/${datei}/dispatches`, { ref: this.branch, inputs: inputs || {} });
    }
    async letzterLauf(datei) {
      const r = await this.ruf('GET', `/actions/workflows/${datei}/runs?per_page=1`),
        x = r.workflow_runs[0];
      return x
        ? { id: x.id, st: x.status, erg: x.conclusion, start: x.run_started_at || x.created_at, ende: x.updated_at, url: x.html_url }
        : null;
    }
  }

  g.GH = { Daten, format, blobSha, vereinen, gleich };
  if (typeof module !== 'undefined') module.exports = g.GH;
})(typeof globalThis !== 'undefined' ? globalThis : this);
