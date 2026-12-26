// Lokaler Server: node scripts/dev.mjs [Daten-Ordner]   (npm start)
// Ohne Angabe nimmt er ../training-daten, sonst die Beispieldaten aus test/beispiel.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { ghLokal } from './lib/ghlokal.mjs';
import { beispiel } from '../test/beispiel.mjs';

const wurzel = join(import.meta.dirname, '..'),
  wahl = process.argv[2] || (existsSync(join(wurzel, '../training-daten/config')) ? join(wurzel, '../training-daten') : null);
const dir = wahl ? resolve(wahl) : beispiel(),
  port = +process.env.PORT || 4173,
  gh = ghLokal({ dir });
const TYP = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain'
};

// Hier liegen echte Trainingsdaten: Nur die App selbst darf zugreifen, keine andere Seite im Browser,
// auch nicht über einen fremden Namen, der auf diesen Rechner zeigt
const eigen = ({ host, origin }) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) && (!origin || origin === 'http://' + host);
async function antworten(q, a) {
  if (!eigen(q.headers)) {
    a.writeHead(403);
    return a.end('Nur für die App auf diesem Rechner');
  }
  const u = new URL(q.url, 'http://x');
  if (u.pathname.startsWith('/github/')) {
    let b = '';
    for await (const x of q) b += x;
    const [code, o] = await gh.antwort(
      q.method,
      u.pathname.replace(/^\/github\/repos\/[^/]+\/[^/]+/, '') + u.search,
      q.headers.authorization,
      b ? JSON.parse(b) : null
    );
    a.writeHead(code, {
      'Content-Type': typeof o === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    return a.end(o == null ? undefined : typeof o === 'string' ? o : JSON.stringify(o));
  }
  const f = join(wurzel, 'app', normalize(decodeURIComponent(u.pathname)).replace(/^(\.\.[/\\])+/, '') || '');
  const datei = existsSync(f) && statSync(f).isDirectory() ? join(f, 'index.html') : f;
  if (!existsSync(datei)) {
    a.writeHead(404);
    return a.end('Nicht gefunden');
  }
  a.writeHead(200, {
    'Content-Type': (TYP[extname(datei)] || 'application/octet-stream') + '; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  a.end(readFileSync(datei));
}
createServer((q, a) =>
  antworten(q, a).catch(() => {
    if (!a.headersSent) a.writeHead(400);
    a.end('Unlesbare Anfrage');
  })
).listen(port, '127.0.0.1', () => console.log(`App: http://localhost:${port}/   Daten: ${dir}`));
