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
  // Listen, in denen jeder Eintrag für sich zählt, und das Feld, an dem er zu erkennen ist
  const LISTEN = { ftpHist: 'from', kgHist: 'from' };
  // null: Die Einträge sind nicht eindeutig zuzuordnen, dann gilt die Liste als Ganzes
  const nachFeld = (l, feld) => {
    if (!Array.isArray(l) || l.some(x => !x || typeof x[feld] !== 'string')) return null;
    const m = new Map(l.map(x => [x[feld], x]));
    return m.size === l.length ? m : null;
  };
  const listeVereinen = (basis, meins, dort, feld) => {
    const [b, m, d] = [basis || [], meins, dort].map(l => nachFeld(l, feld));
    if (!b || !m || !d) return meins;
    return [...new Set([...d.keys(), ...m.keys()])]
      .sort()
      .map(k => (gleich(m.get(k), b.get(k)) ? d.get(k) : m.get(k)))
      .filter(Boolean);
  };
  // Drei Stände zusammenführen: Felder, die ich geändert habe, gewinnen; alles andere kommt von dort
  const vereinen = (basis, meins, dort) => {
    if (meins === null) return null;
    if (!dort) return meins;
    const b = basis || {},
      o = {};
    for (const k of new Set([...Object.keys(dort), ...Object.keys(meins)])) {
      const v = gleich(meins[k], b[k]) ? dort[k] : Object.hasOwn(LISTEN, k) ? listeVereinen(b[k], meins[k], dort[k], LISTEN[k]) : meins[k];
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
      // wenn: nur löschen, falls der gespeicherte Wert noch passt
      del: async (k, wenn) => {
        if (!wenn || wenn(m.get(k))) m.delete(k);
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
          frist: 30000, // danach gilt eine Anfrage ohne Antwort als gescheitert
          jeCommit: 300, // große Mengen, etwa aus einer Sicherung, auf mehrere Commits verteilen
          fetch: (...a) => g.fetch(...a),
          cache: speicherLeer(),
          onChange() {},
          onState() {}
        },
        o
      );
      this.baum = new Map(); // Pfad -> Prüfsumme auf GitHub
      this.blobs = new Map(); // Prüfsumme -> Inhalt
      this.kaputt = new Map(); // Pfad -> { sha, alt }: auf GitHub nicht lesbar, alt ist der letzte lesbare Inhalt
      /* Pfad -> Änderung, die noch nicht sicher auf GitHub ist:
         neu    Inhalt oder null (gelöscht)
         basis  Inhalt davor
         von    Prüfsumme von basis auf GitHub, null: gab es dort nicht, '': hier nicht bekannt
         zusatz stammt aus einer Sicherung und gilt nur, solange es die Datei auf GitHub nicht gibt
         weg    Versuche, deren Antwort fehlt: [{ c: Commit, auf: Commit davor, sha, neu }] */
      this.offen = new Map();
      this.fenster = Math.random().toString(36).slice(2, 10); // jedes offene Fenster sichert unter eigenem Namen
      this.commit = null;
      this.tree = null;
      this.stand = { st: 'idle', msg: '' };
      this.lauf = null;
      this.uhr = 0; // läuft, solange noch Änderungen gesammelt werden
      this.seit = 0; // erste Änderung der laufenden Sammlung
      this.eilig = false; // App im Hintergrund: nichts mehr sammeln
    }

    /* ---------- Anfragen ---------- */
    async ruf(methode, pfad, body, roh, frist = this.frist) {
      let r;
      const text = body ? JSON.stringify(body) : undefined,
        kopf = {
          Accept: roh ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
          Authorization: 'Bearer ' + this.token
        },
        // Bleibt die Antwort aus, darf das nicht alles Weitere aufhalten. Große Mengen dürfen länger dauern
        signal = AbortSignal.timeout ? AbortSignal.timeout(Math.round(frist + (text ? text.length / 20 : 0))) : undefined;
      if (body) kopf['Content-Type'] = 'application/json';
      try {
        r = await this.fetch(`${this.api}/repos/${this.repo}${pfad}`, {
          method: methode,
          headers: kopf,
          body: text,
          cache: 'no-store',
          signal
        });
        if (r.ok) return r.status === 204 ? null : await (roh ? r.text() : r.json());
      } catch (e) {
        throw Object.assign(new Error('Keine Verbindung zu GitHub'), { code: 'offline' });
      }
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
        this.kaputt = new Map(s.kaputt || []);
      }
      await this.uebernehmen(m).catch(() => {});
      return !!s;
    }
    // Offene Änderungen vom letzten Mal, auch aus anderen Fenstern. Bei derselben Datei gilt je Feld die spätere
    async uebernehmen(m) {
      const l = [];
      for (const [k, v] of m) if (k.startsWith('o:')) l.push([k, k.slice(k.indexOf(':', 2) + 1), v]);
      for (const [p, v] of m.get('offen') || []) l.push(['offen', p, { von: '', zeit: 0, ...v }]); // älteres Format
      l.sort((a, b) => a[2].zeit - b[2].zeit);
      for (const [, p, v] of l) {
        const w = this.offen.get(p);
        this.offen.set(
          p,
          w
            ? {
                ...v,
                neu: vereinen(v.basis, v.neu, vereinen(w.basis, w.neu, v.basis)),
                weg: [...(w.weg || []), ...(v.weg || [])],
                zusatz: !!(v.zusatz && w.zusatz)
              }
            : v
        );
      }
      await Promise.all([...this.offen.keys()].map(p => this.sichern(p)));
      // Hat das andere Fenster inzwischen weiter geändert, bleibt sein Eintrag stehen
      for (const k of new Set(l.map(x => x[0]))) await this.cache.del(k, v => gleich(v, m.get(k)));
    }
    // Direkt nach einem Commit meldet GitHub manchmal noch kurz den Stand davor
    ueberholt(commit) {
      return !!this.eigen && Date.now() - this.eigen.zeit < 12e4 && this.eigen.alt.has(commit);
    }
    brauch(pfad) {
      const m = pfad.match(PFAD);
      return !!m && (!this.spaeter.includes(m[1]) || this.offen.has(pfad));
    }
    async holen() {
      const b = await this.ruf('GET', '/branches/' + this.branch),
        weiter = b.commit.sha !== this.commit && !this.ueberholt(b.commit.sha),
        commit = weiter ? b.commit.sha : this.commit,
        tree = weiter ? b.commit.commit.tree.sha : this.tree;
      let neu = this.baum;
      if (weiter) {
        const t = await this.ruf('GET', `/git/trees/${tree}?recursive=1`, null, false, this.frist * 4); // viele Dateien, langes Verzeichnis
        neu = new Map(t.tree.filter(x => x.type === 'blob' && PFAD.test(x.path)).map(x => [x.path, x.sha]));
      }
      // Auch ohne neuen Stand kann etwas fehlen, etwa wenn der Browser den Zwischenspeicher nur zum Teil gesichert hat
      const unlesbar = new Set([...this.kaputt.values()].map(x => x.sha)),
        fehlt = [...new Set([...neu].filter(([p, s]) => this.brauch(p) && !this.blobs.has(s) && !unlesbar.has(s)).map(([, s]) => s))];
      let n = 0;
      await viele(fehlt, 12, async s => {
        await this.blob(s).catch(e => {
          if (e.code !== 'unlesbar') throw e;
          unlesbar.add(s);
        });
        if (fehlt.length > 20 && ++n % 10 === 0) this.zustand('busy', `Lade ${n} von ${fehlt.length} Dateien …`);
      });
      const da = await this.angekommen(commit);

      // Ab hier ohne Warten: Die Oberfläche kennt entweder den alten oder den neuen Stand, nie etwas dazwischen
      const alt = this.baum,
        geladen = new Set(fehlt),
        anders = new Set([...new Set([...alt.keys(), ...neu.keys()])].filter(p => alt.get(p) !== neu.get(p) || geladen.has(neu.get(p))));
      this.kaputt = new Map([...neu].filter(x => unlesbar.has(x[1])).map(([p, sha]) => [p, { sha, alt: this.inhalt(p) || null }]));
      this.baum = neu;
      this.commit = commit;
      this.tree = tree;
      const bewegt = [...this.offen.keys()].filter(p => this.angleichen(p, da));
      for (const p of bewegt) anders.add(p);
      if (anders.size) this.onChange(new Set([...anders].map(p => p.split('/')[0])));
      if (!anders.size && !weiter) return;
      // Erst die Änderungen, dann der Stand: Geht die App dazwischen zu, wird beim nächsten Mal noch einmal verglichen
      for (const p of bewegt) await this.sichern(p).catch(() => {});
      await this.merken();
    }
    // Versuche, deren Antwort nie kam: Commit -> steckt er im Stand auf GitHub? Baut er noch auf dem Stand auf, ist das offen
    async angekommen(kopf) {
      const da = new Map();
      for (const v of [...this.offen.values()])
        for (const { c, auf } of v.weg || []) {
          if (da.has(c) || auf === kopf) continue;
          if (c === kopf) da.set(c, true);
          else
            da.set(
              c,
              await this.ruf('GET', `/compare/${c}...${kopf}?per_page=1&page=2`).then(
                r => r.status === 'ahead' || r.status === 'identical',
                e => {
                  if (e.code === 'fehlt') return false;
                  throw e;
                }
              )
            );
        }
      return da;
    }
    // Setzt eine offene Änderung auf den Stand von GitHub auf. false: Es war nichts zu tun
    angleichen(pfad, da) {
      const v = this.offen.get(pfad),
        sha = this.baum.get(pfad) || null,
        weg = (v.weg || []).filter(w => !da.has(w.c)),
        kam = (v.weg || []).filter(w => da.get(w.c)).pop();
      let o = v;
      if (kam) {
        // Ist längst dort, nur die Antwort ging verloren. Noch einmal geschickt, würde es Neueres überschreiben
        if (gleich(v.neu, kam.neu)) return this.offen.delete(pfad);
        o = { ...v, basis: kam.neu, von: kam.sha };
      }
      if (v.zusatz && sha && !kam) return this.offen.delete(pfad);
      if (o.von !== sha && !this.kaputt.has(pfad) && (!sha || this.blobs.has(sha))) {
        const dort = sha ? this.blobs.get(sha) : null;
        o = { ...o, neu: vereinen(o.basis, o.neu, dort), basis: dort, von: sha };
      }
      if (o === v && weg.length === (v.weg || []).length) return false;
      this.offen.set(pfad, { ...o, weg });
      return true;
    }
    // merken = false: nur einmal ansehen, etwa für die Sicherung, die alle Verläufe holt
    async blob(sha, merken = true) {
      if (this.blobs.has(sha)) return this.blobs.get(sha);
      const text = await this.ruf('GET', '/git/blobs/' + sha, null, true);
      let o = null;
      try {
        o = JSON.parse(text);
      } catch (e) {
        /* beschädigt */
      }
      if (!o || typeof o !== 'object' || Array.isArray(o)) throw Object.assign(new Error('Nicht lesbar'), { code: 'unlesbar' });
      if (!merken) return o;
      this.blobs.set(sha, o);
      await this.cache.set('b:' + sha, o).catch(() => {});
      return o;
    }
    async merken() {
      await this.cache
        .set('stand', { commit: this.commit, tree: this.tree, baum: [...this.baum], kaputt: [...this.kaputt] })
        .catch(() => {});
      const gut = new Set(this.baum.values());
      for (const s of [...this.blobs.keys()])
        if (!gut.has(s)) {
          this.blobs.delete(s);
          await this.cache.del('b:' + s).catch(() => {});
        }
    }
    // Eine offene Änderung auf dem Gerät sichern oder, wenn sie erledigt ist, dort löschen
    sichern(pfad) {
      const k = `o:${this.fenster}:${pfad}`,
        v = this.offen.get(pfad);
      return v ? this.cache.set(k, v) : this.cache.del(k);
    }
    // Stand auf GitHub, bei einer beschädigten Datei der letzte lesbare
    inhalt(pfad) {
      const k = this.kaputt.get(pfad);
      return k ? k.alt : this.blobs.get(this.baum.get(pfad));
    }
    // Aktueller Inhalt: eigene offene Änderung vor dem Stand auf GitHub
    async lesen(pfad, merken) {
      if (this.offen.has(pfad)) return this.offen.get(pfad).neu;
      if (this.kaputt.has(pfad)) return this.inhalt(pfad);
      return this.baum.has(pfad) ? this.blob(this.baum.get(pfad), merken) : null;
    }
    // Kennungen eines Ordners, auch wenn er noch nicht geladen ist
    kennungen(name) {
      const l = new Set([...this.baum.keys()].filter(p => p.startsWith(name + '/')));
      for (const [p, v] of this.offen) if (p.startsWith(name + '/')) v.neu === null ? l.delete(p) : l.add(p);
      return [...l].map(p => p.slice(name.length + 1, -5));
    }
    ordner(name) {
      const o = new Map();
      for (const p of this.baum.keys()) if (p.startsWith(name + '/') && this.inhalt(p)) o.set(p.slice(name.length + 1, -5), this.inhalt(p));
      for (const [p, v] of this.offen)
        if (p.startsWith(name + '/')) {
          const id = p.slice(name.length + 1, -5);
          if (v.neu === null) o.delete(id);
          else o.set(id, v.neu);
        }
      return o;
    }

    /* ---------- Schreiben ---------- */
    schreiben(pfad, neu) {
      return this.schreibenAlle([[pfad, neu]]);
    }
    // Bis zum Sichern auf dem Gerät ohne Warten, damit auch die letzte Eingabe vor dem Schließen ankommt.
    // zusatz: nur ergänzen. Was es auf GitHub schon gibt, bleibt, auch wenn dieses Gerät noch nichts davon weiß
    async schreibenAlle(l, zusatz = false) {
      for (const [p] of l) if (!PFAD.test(p)) throw new Error('Unerwarteter Pfad ' + p);
      for (const [p, neu] of l) {
        const inhalt = neu === null ? null : JSON.parse(JSON.stringify(neu)),
          sha = this.baum.get(p) || null,
          bekannt = !this.kaputt.has(p) && (!sha || this.blobs.has(sha));
        if (inhalt) delete inhalt.id; // die Kennung steckt im Dateinamen
        this.offen.set(p, {
          basis: this.inhalt(p) || null,
          von: bekannt ? sha : '',
          weg: [],
          ...this.offen.get(p),
          neu: inhalt,
          zeit: Date.now(),
          zusatz
        });
      }
      // Sichert das Gerät die Änderung nicht, soll sie nur kurz warten
      const sichern = Promise.all(l.map(x => this.sichern(x[0]))).catch(() => this.planen(Math.min(this.pause, 1500)));
      this.zustand('busy', 'Speichert …');
      this.planen(this.pause);
      this.onChange(new Set(l.map(x => x[0].split('/')[0])));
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
        for (let versuch = 0; !this.uhr;) {
          // Was zu einer beschädigten Datei gehört, wartet, bis sie wieder lesbar ist
          const dran = [...this.offen].filter(([p]) => !this.kaputt.has(p));
          if (!dran.length) break;
          // Nur senden, was auf dem Stand von GitHub aufsetzt
          if (dran.some(([p, v]) => v.von !== (this.baum.get(p) || null))) {
            if (versuch++ > 5) throw Object.assign(new Error('veraltet'), { code: 'veraltet' });
            await this.holen();
            continue;
          }
          const eintrag = [],
            teil = new Map(); // Pfad -> { v: Änderung, wie sie jetzt ist, sha: Prüfsumme ihres Inhalts }
          let menge = 0;
          for (const [p, v] of dran) {
            const text = v.neu === null ? null : format(v.neu),
              sha = text === null ? null : await blobSha(text);
            teil.set(p, { v, sha });
            if (sha === (this.baum.get(p) || null)) continue;
            eintrag.push({ path: p, mode: '100644', type: 'blob', ...(sha ? { content: text } : { sha: null }) });
            menge += sha ? text.length : 0;
            if (eintrag.length >= this.jeCommit || menge > 2e6) break;
          }
          if (eintrag.length) {
            const auf = this.commit,
              tree = await this.ruf('POST', '/git/trees', { base_tree: this.tree, tree: eintrag }),
              c = await this.ruf('POST', '/git/commits', { message: this.titel(eintrag), tree: tree.sha, parents: [auf] });
            // Ab jetzt kann der Commit ankommen, ohne dass die App es erfährt. Mit dieser Notiz lässt es sich später klären
            for (const { path: p } of eintrag) {
              const o = this.offen.get(p),
                { v, sha } = teil.get(p);
              this.offen.set(p, { ...o, weg: [...(o.weg || []).slice(-4), { c: c.sha, auf, sha, neu: v.neu }] });
            }
            await Promise.all(eintrag.map(x => this.sichern(x.path))).catch(() => {});
            try {
              await this.ruf('PATCH', '/git/refs/heads/' + this.branch, { sha: c.sha, force: false });
            } catch (e) {
              if (e.code === 'veraltet' && versuch++ < 5) {
                await this.holen();
                continue;
              }
              throw e;
            }
            versuch = 0;
            this.eigen = { alt: (this.eigen ? this.eigen.alt : new Set()).add(auf), zeit: Date.now() };
            this.commit = c.sha;
            this.tree = tree.sha;
            for (const { path: p } of eintrag) {
              const { v, sha } = teil.get(p);
              if (sha) {
                this.baum.set(p, sha);
                if (!this.spaeter.includes(p.split('/')[0])) this.blobs.set(sha, v.neu);
              } else this.baum.delete(p);
            }
          }
          for (const [p, { v, sha }] of teil) {
            const o = this.offen.get(p);
            if (gleich(o.neu, v.neu)) this.offen.delete(p);
            else this.offen.set(p, { ...o, basis: v.neu, von: sha, weg: [] }); // während des Speicherns weiter geändert
          }
          for (const { sha } of teil.values())
            if (sha && this.blobs.has(sha)) await this.cache.set('b:' + sha, this.blobs.get(sha)).catch(() => {});
          await this.merken();
          for (const p of teil.keys()) await this.sichern(p).catch(() => {});
        }
        if (this.uhr && this.offen.size) this.zustand('busy', 'Speichert …');
        else if (this.kaputt.size) this.zustand('err', this.beschaedigt(), 'unlesbar');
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
    beschaedigt() {
      const l = [...this.kaputt.keys()],
        eine = l.length === 1,
        namen = l.slice(0, 3).join(', ') + (l.length > 3 ? ` und ${l.length - 3} weitere` : '');
      return (
        `${eine ? 'Eine Datei' : l.length + ' Dateien'} auf GitHub ${eine ? 'ist' : 'sind'} beschädigt: ${namen}. ` +
        `Die App zeigt davon den letzten lesbaren Stand, alles andere wird normal gespeichert.` +
        (this.offen.size ? ' Deine Änderung daran ist auf diesem Gerät gesichert.' : '') +
        ` Lass Claude ${eine ? 'sie' : 'die Dateien'} reparieren oder hole auf GitHub den Stand davor zurück.`
      );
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
          limit: 'GitHub bittet um eine Pause. Der nächste Versuch läuft von selbst.' + o,
          veraltet: 'Auf GitHub ändert sich gerade viel. Der nächste Versuch läuft von selbst.' + o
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
