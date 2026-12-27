// Bildet den Teil der GitHub-API nach, den die App benutzt, auf einem lokalen Ordner.
// Für „npm start“ und die Tests. Änderungen landen direkt als Dateien im Ordner.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// Nur Dateien, wie sie im Daten-Repository vorkommen: ein Ordner, ein Name. Alles andere könnte außerhalb landen
const PFAD = /^[a-z]+\/[^/\\]+\.json$/;
const sha = b => createHash('sha1').update(b).digest('hex');

export function ghLokal({ dir, token = null, automatik = null }) {
  const trees = new Map(),
    commits = new Map(),
    blobs = new Map(), // Prüfsumme -> Inhalt
    summen = new Map(), // Inhalt -> Prüfsumme, damit nicht jede Anfrage alles neu rechnet
    laeufe = [];
  const blob = text => {
    if (!summen.has(text)) {
      const b = Buffer.from(text),
        k = sha(Buffer.concat([Buffer.from(`blob ${b.length}\0`), b]));
      summen.set(text, k);
      blobs.set(k, text);
    }
    return summen.get(text);
  };
  let kopf = null,
    kopfTree = null;
  const lesen = () => {
    const t = new Map();
    for (const o of existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : [])
      if (o.isDirectory() && /^[a-z]+$/.test(o.name))
        for (const f of readdirSync(join(dir, o.name)))
          if (f.endsWith('.json')) t.set(`${o.name}/${f}`, readFileSync(join(dir, o.name, f), 'utf8'));
    return t;
  };
  const kennung = t =>
    sha(
      [...t]
        .sort()
        .map(([p, x]) => p + blob(x))
        .join('\n')
    );
  // Änderungen im Ordner von außen zählen als neuer Commit
  const stand = () => {
    const t = lesen(),
      k = kennung(t);
    if (k !== kopfTree) {
      const c = sha(k + kopf + Math.random());
      trees.set(k, t);
      commits.set(c, { tree: k, parents: kopf ? [kopf] : [], message: 'außerhalb geändert' });
      kopf = c;
      kopfTree = k;
    }
    return { commit: kopf, tree: kopfTree };
  };

  async function antwort(methode, pfad, auth, body) {
    if (token && auth !== 'Bearer ' + token) return [401, { message: 'Bad credentials' }];
    let m;
    if (methode === 'GET' && (m = pfad.match(/^\/git\/blobs\/(\w+)$/)))
      return blobs.has(m[1]) ? [200, blobs.get(m[1])] : [404, { message: 'Not Found' }];
    const s = stand();
    if (methode === 'GET' && pfad === '/branches/main')
      return s.tree && trees.get(s.tree).size
        ? [200, { commit: { sha: s.commit, commit: { tree: { sha: s.tree } } } }]
        : [404, { message: 'Branch not found' }];
    if (methode === 'GET' && (m = pfad.match(/^\/git\/trees\/(\w+)\?recursive=1$/)))
      return trees.has(m[1])
        ? [
            200,
            {
              sha: m[1],
              truncated: false,
              tree: [...trees.get(m[1])].map(([p, x]) => ({ path: p, mode: '100644', type: 'blob', sha: blob(x) }))
            }
          ]
        : [404, { message: 'Not Found' }];
    if (methode === 'GET' && (m = pfad.match(/^\/compare\/(\w+)\.\.\.(\w+)(\?.*)?$/))) {
      if (!commits.has(m[1]) || !commits.has(m[2])) return [404, { message: 'Not Found' }];
      const vor = (von, bis) => {
        for (let l = [bis]; l.length; l = l.flatMap(c => (commits.get(c) || { parents: [] }).parents)) if (l.includes(von)) return true;
        return false;
      };
      return [200, { status: m[1] === m[2] ? 'identical' : vor(m[1], m[2]) ? 'ahead' : vor(m[2], m[1]) ? 'behind' : 'diverged' }];
    }
    if (methode === 'POST' && pfad === '/git/trees') {
      if (!body.tree.every(e => PFAD.test(e.path))) return [422, { message: 'tree.path contains a malformed path component' }];
      const t = new Map(trees.get(body.base_tree));
      for (const e of body.tree) {
        if (e.sha === null) {
          if (!t.delete(e.path)) return [422, { message: 'GitRPC::BadObjectState' }];
        } else t.set(e.path, e.content);
      }
      const k = kennung(t);
      trees.set(k, t);
      return [201, { sha: k }];
    }
    if (methode === 'POST' && pfad === '/git/commits') {
      const c = sha(JSON.stringify(body) + Math.random());
      commits.set(c, body);
      return [201, { sha: c }];
    }
    if (methode === 'PATCH' && pfad === '/git/refs/heads/main') {
      const c = commits.get(body.sha);
      if (!c || c.parents[0] !== kopf) return [422, { message: 'Update is not a fast forward' }];
      const alt = trees.get(kopfTree),
        neu = trees.get(c.tree);
      for (const p of alt.keys()) if (!neu.has(p)) rmSync(join(dir, p));
      for (const [p, x] of neu)
        if (alt.get(p) !== x) {
          mkdirSync(dirname(join(dir, p)), { recursive: true });
          writeFileSync(join(dir, p), x);
        }
      kopf = body.sha;
      kopfTree = c.tree;
      return [200, { object: { sha: kopf } }];
    }
    if ((m = pfad.match(/^\/actions\/workflows\/([\w.-]+)\/(dispatches|runs\?per_page=1)$/))) {
      if (!automatik) return [404, { message: 'Not Found' }];
      if (methode === 'GET') return [200, { workflow_runs: laeufe.filter(l => l.path === m[1]).slice(-1) }];
      const l = {
        id: laeufe.length + 1,
        path: m[1],
        status: 'in_progress',
        conclusion: null,
        run_started_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        html_url: 'https://github.com/'
      };
      laeufe.push(l);
      automatik(body.inputs, m[1])
        .then(
          () => {
            l.conclusion = 'success';
          },
          () => {
            l.conclusion = 'failure';
          }
        )
        .finally(() => {
          l.status = 'completed';
          l.updated_at = new Date().toISOString();
        });
      return [204, null];
    }
    return [404, { message: 'Not Found: ' + methode + ' ' + pfad }];
  }
  return { antwort, commits, laeufe, stand };
}
