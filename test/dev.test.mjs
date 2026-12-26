// Lokaler Server: Er gibt echte Trainingsdaten heraus und schreibt sie, deshalb nur an die App selbst
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { beispiel } from './beispiel.mjs';

let server, port;
before(async () => {
  port = await new Promise(r => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => r(p));
    });
  });
  server = spawn(process.execPath, [join(import.meta.dirname, '../scripts/dev.mjs'), beispiel()], {
    env: { ...process.env, PORT: port },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  await new Promise(r => server.stdout.once('data', r));
});
after(() => server.kill());
const frage = (path, headers = {}, method = 'GET', body) =>
  new Promise((ja, nein) => {
    const q = request({ host: '127.0.0.1', port, path, method, headers: { Host: 'localhost:' + port, ...headers } }, a => {
      let t = '';
      a.on('data', x => (t += x)).on('end', () => ja([a.statusCode, t]));
    });
    q.on('error', nein).end(body);
  });
const DATEN = '/github/repos/lokal/daten/branches/main';

test('Die App bekommt Seite und Daten', async () => {
  assert.match((await frage('/'))[1], /<title>/);
  for (const h of ['localhost', '127.0.0.1', '[::1]']) assert.equal((await frage(DATEN, { Host: `${h}:${port}` }))[0], 200, h);
  assert.equal((await frage(DATEN, { Origin: 'http://localhost:' + port }))[0], 200);
});
test('Andere Seiten bekommen und ändern nichts', async () => {
  for (const [was, h] of [
    ['fremder Name, der auf diesen Rechner zeigt', { Host: 'boese.example:' + port }],
    ['Name mit localhost am Anfang', { Host: 'localhost.boese.example:' + port }],
    ['Anfrage von einer fremden Seite', { Origin: 'https://boese.example' }],
    ['Seite ohne Herkunft', { Origin: 'null' }],
    ['anderer lokaler Server', { Origin: 'http://localhost:' + (port + 1) }]
  ]) {
    assert.equal((await frage(DATEN, h))[0], 403, was);
    assert.equal((await frage('/github/repos/lokal/daten/git/trees', h, 'POST', '{"tree":[]}'))[0], 403, was);
  }
});
test('Dateien außerhalb der App bleiben zu, kaputte Anfragen halten den Server nicht an', async () => {
  for (const p of ['/../package.json', '/..%2fpackage.json', '/%2e%2e/%2e%2e/package.json', '/..%5c..%5cpackage.json'])
    assert.equal((await frage(p))[0], 404, p);
  assert.equal((await frage('/%'))[0], 400);
  assert.equal((await frage('/github/repos/lokal/daten/git/trees', {}, 'POST', '{kaputt'))[0], 400);
  assert.equal((await frage(DATEN))[0], 200);
});
