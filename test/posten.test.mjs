// Posten auf Strava: das Skript des Workflows gegen ein nachgebautes Strava und Intervals.icu
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { Ordner } from '../scripts/lib/daten.mjs';
import { datei, versatz } from '../scripts/lib/strava.mjs';
import { posten } from '../scripts/strava.mjs';
import { fitDatei } from './fit.mjs';
import { stravaLokal } from './stravalokal.mjs';

const UM = '2027-03-10T18:00:00.000Z',
  SPAETER = '2027-03-10T18:05:00.000Z',
  FIT = n => fitDatei({ messungen: [0, 1, 2], runden: [[0, n, 100]] });
let S,
  dateien = {}, // was Intervals.icu herausgibt: { 'i1/file': Buffer oder Fehlernummer }
  icu,
  dir,
  tresor;
before(async () => {
  icu = createServer((q, a) => {
    const x = dateien[q.url.replace('/activity/', '')] || 404;
    a.writeHead(typeof x === 'number' ? x : 200);
    a.end(typeof x === 'number' ? '{}' : x);
  });
  await new Promise(r => icu.listen(0, '127.0.0.1', r));
});
beforeEach(async () => {
  if (S) S.zu();
  S = await stravaLokal();
  tresor = { token: 'refresh-0', gut: true, voll: false };
  dateien = { 'i1/file': FIT(1), 'i2/file': FIT(2) };
  dir = mkdtempSync(join(tmpdir(), 'posten-'));
  const o = new Ordner(dir);
  o.schreib('config', 'main', { strava: { id: '12345' } });
  o.schreib('meta', 'strava', { seit: '2027-01-01T10:00:00.000Z', um: '2027-01-01T10:00:00.000Z' });
  const rad = { date: '2027-03-10', start: '17:30', sport: 'ride', type: 'VirtualRide', name: 'Sweet Spot', sec: 4500, in: 1, tss: 80 };
  o.schreib('act', 'i1', rad);
  o.schreib('act', 'i2', { ...rad, date: '2027-03-07', type: 'Ride', in: undefined });
  o.schreib('act', 'ich-1', {
    date: '2027-07-01',
    start: '07:05',
    sport: 'run',
    type: 'Run',
    name: 'Lauf',
    sec: 1800,
    km: 5.2,
    src: 'ich'
  });
});
after(() => {
  S.zu();
  icu.close();
});
const auftrag = (id, x = {}) => new Ordner(dir).schreib('post', id, { name: 'Titel', text: 'Zeile 1\nZeile 2', um: UM, ...x }),
  post = id => {
    const { name, text, ...x } = new Ordner(dir).lies('post', id);
    return x;
  },
  meta = () => new Ordner(dir).lies('meta', 'strava'),
  aktiv = () => [...S.akt.values()].map(({ inhalt, ...x }) => x),
  rufe = () => S.rufe.splice(0).map(r => r.replace(/\d{5,}/, 'x')),
  lauf = (o = {}) =>
    posten(dir, {
      secret: 'geheim',
      token: tresor.token,
      key: 'k',
      jetzt: new Date('2027-03-10T18:01:00Z'),
      tresor: {
        pruefen: () => tresor.gut,
        ablegen: t => {
          if (tresor.voll) return false;
          tresor.token = t;
          return true;
        }
      },
      strava: { seite: S.seite, warten: 1, blicke: 5 },
      intervals: { api: `http://127.0.0.1:${icu.address().port}`, warten: 1 },
      ...o
    });

// Schlüssel dürfen in keiner Datei des Daten-Repositorys landen
const keinSchluessel = () => {
  const alles = readdirSync(dir, { recursive: true })
    .map(f => join(dir, String(f)))
    .filter(f => statSync(f).isFile())
    .map(f => readFileSync(f, 'utf8'))
    .join('\n');
  assert.ok(alles.includes('12345'));
  assert.doesNotMatch(alles, /refresh-|zugang-|geheim|code-1|firstname/);
};

/* ---------- Verbinden ---------- */
test('Verbinden: Aus dem Code wird der Zugang, der steht nur im Secret', async () => {
  new Ordner(dir).loesch('meta', 'strava');
  const r = await lauf({ code: 'code-1', token: '' });
  assert.deepEqual(meta(), { seit: '2027-03-10T18:01:00.000Z', um: '2027-03-10T18:01:00.000Z' });
  assert.deepEqual(r.geaendert, ['meta/strava']);
  assert.equal(tresor.token, S.zugang);
  assert.deepEqual(rufe(), ['POST /oauth/token']);
  keinSchluessel();
});
test('Verbinden klappt nicht: Der Grund steht in den Einstellungen, ein alter Zugang und offene Aufträge bleiben', async () => {
  auftrag('i1');
  for (const [o, grund] of [
    [{ code: 'alt' }, /Der Code von Strava ist abgelaufen/],
    [{ code: 'code-1', secret: 'falsch' }, /Client-ID und Client Secret passen nicht zusammen/],
    [{ code: 'code-1', secret: '' }, /fehlt noch das Secret STRAVA_SECRET/]
  ]) {
    await lauf(o);
    assert.match(meta().meldung, grund);
    assert.equal(meta().seit, '2027-01-01T10:00:00.000Z');
    assert.deepEqual(post('i1'), { um: UM });
  }
  S.down['POST /oauth/token'] = 'weg';
  await lauf({ code: 'code-1' });
  assert.match(meta().meldung, /Strava hat nicht geantwortet/);
  S.down = {};
  // Danach geht es, und was wartete, geht gleich mit
  await lauf({ code: 'code-1' });
  assert.equal(meta().meldung, undefined);
  assert.equal(aktiv().length, 1);
  keinSchluessel();
});
test('Lässt sich ein neuer Zugang nicht ablegen, fragt der Ablauf Strava gar nicht erst: Der alte würde sonst ungültig', async () => {
  auftrag('i1');
  tresor.gut = false;
  await lauf();
  assert.deepEqual(rufe(), []);
  assert.match(post('i1').grund, /Schlüssel im Secret SECRETS_KEY nicht an/);
  assert.ok(meta().seit, 'verbunden bleibt es trotzdem');
  tresor.gut = true;
  auftrag('i1', { um: SPAETER });
  await lauf();
  assert.equal(post('i1').grund, undefined);
  assert.equal(meta().meldung, undefined, 'erledigt');
});
test('In Strava getrennt: Der Auftrag nennt den Grund, die App fragt nach einer neuen Verbindung', async () => {
  auftrag('i1');
  await lauf({ token: 'refresh-alt' });
  assert.match(post('i1').grund, /Strava nimmt den Zugang nicht mehr an/);
  assert.deepEqual([meta().seit, meta().meldung], [undefined, post('i1').grund]);
});

/* ---------- Posten ---------- */
test('Fahrt posten: Aufzeichnung vom Gerät mit Titel, Text und Sportart, danach ist Ruhe', async () => {
  assert.deepEqual((await lauf()).geaendert, []);
  assert.deepEqual(rufe(), [], 'ohne Auftrag geht nichts an Strava');
  auftrag('i1');
  auftrag('i2', { wer: 'follower', um: SPAETER });
  auftrag('ich-1', { um: undefined }); // nur ein Entwurf
  const r = await lauf();
  assert.deepEqual(r.geaendert, ['post/i1', 'post/i2']);
  const text = { name: 'Titel', description: 'Zeile 1\nZeile 2', data_type: 'fit', trainer: '1' };
  assert.deepEqual(aktiv(), [
    { visibility: 'everyone', ...text, sport_type: 'VirtualRide', datei: 'i1.fit' },
    { ...text, visibility: 'followers_only', sport_type: 'Ride', datei: 'i2.fit', trainer: undefined }
  ].map(x => JSON.parse(JSON.stringify(x)))); // prettier-ignore
  assert.deepEqual([...S.akt.values()][0].inhalt, FIT(1).toString('latin1'));
  // Lange Kennungen kommen Ziffer für Ziffer an
  assert.deepEqual(post('i1'), { um: UM, fertig: UM, sid: [...S.akt.keys()][0] });
  assert.ok(+post('i1').sid > Number.MAX_SAFE_INTEGER);
  assert.deepEqual(post('ich-1'), {});
  assert.notEqual(tresor.token, 'refresh-0', 'Strava hat den Zugang erneuert');
  rufe();
  assert.deepEqual((await lauf()).geaendert, []);
  assert.deepEqual(rufe(), []);
  keinSchluessel();
});
test('Text ändern: Es bleibt dieselbe Aktivität, wer sie sieht, rührt die App nicht an', async () => {
  auftrag('i1', { wer: 'follower' });
  await lauf();
  const x = new Ordner(dir).lies('post', 'i1');
  S.akt.get(x.sid).visibility = 'everyone'; // in Strava selbst geöffnet
  rufe();
  auftrag('i1', { ...x, name: 'Neuer Titel', text: '', um: SPAETER });
  await lauf();
  assert.deepEqual(rufe(), ['POST /oauth/token', 'PUT /activities/x']);
  assert.deepEqual([aktiv()[0].name, aktiv()[0].description, aktiv()[0].visibility], ['Neuer Titel', '', 'everyone']);
  assert.deepEqual(post('i1'), { wer: 'follower', um: SPAETER, fertig: SPAETER, sid: x.sid });
});
test('Schon auf Strava: Titel und Text werden angepasst, einschränken geht, öffnen nicht', async () => {
  auftrag('i1');
  await lauf();
  const { sid } = post('i1'),
    noch = async (visibility, wer) => {
      S.akt.set(sid, { ...S.akt.get(sid), name: 'Morgenfahrt', visibility });
      new Ordner(dir).loesch('post', 'i1');
      auftrag('i1', { wer });
      await lauf();
      assert.equal(S.akt.size, 1);
      assert.equal(S.akt.get(sid).name, 'Titel');
      return [post('i1').sid === sid, S.akt.get(sid).visibility, post('i1').hinweis];
    };
  const schon = 'War dort schon, Titel und Text sind angepasst.',
    zu = 'Dort siehst bisher nur du sie. Das änderst du in Strava unter „Aktivität bearbeiten“.';
  assert.deepEqual(await noch('everyone'), [true, 'everyone', schon]);
  assert.deepEqual(await noch('everyone', 'ich'), [true, 'only_me', schon]);
  assert.deepEqual(await noch('only_me', 'follower'), [true, 'only_me', `${schon} ${zu}`]);
  assert.deepEqual(await noch('only_me'), [true, 'only_me', `${schon} ${zu}`]);
});
test('Steht in Strava „Nur du“ als Standard, sagt die App es dazu', async () => {
  S.standard = 'only_me';
  auftrag('i1');
  auftrag('i2', { wer: 'ich' });
  await lauf();
  assert.match(post('i1').hinweis, /^Dort siehst bisher nur du sie/);
  assert.equal(post('i2').hinweis, undefined, 'so gewollt');
});
test('Ganz alte Einheiten kamen von Strava: Dort ändert sich nur der Text', async () => {
  const o = new Ordner(dir);
  S.akt.set('777', { name: 'Alt', visibility: 'everyone' });
  for (const id of ['777', '778']) o.schreib('act', id, { ...o.act.get('i1'), date: '2024-05-01' });
  auftrag('777');
  auftrag('778');
  await lauf();
  assert.deepEqual([S.akt.get('777').name, post('777').sid, S.akt.size], ['Titel', '777', 1]);
  assert.match(post('778').grund, /gibt es die Einheit nicht mehr, und eine Aufzeichnung zum Hochladen fehlt/);
});
test('Von Hand eingetragen: Strava bekommt Tag, Uhrzeit, Dauer und Strecke', async () => {
  auftrag('ich-1');
  await lauf();
  assert.deepEqual(aktiv(), [
    {
      ...{ visibility: 'everyone', name: 'Titel', description: 'Zeile 1\nZeile 2', sport_type: 'Run' },
      ...{ start_date_local: '2027-07-01T07:05:00Z', elapsed_time: '1800', distance: '5200' }
    }
  ]);
});

/* ---------- Wenn etwas nicht klappt ---------- */
test('Störungen: Jeder Auftrag nennt seinen Grund, und keiner hält die anderen auf', async () => {
  for (const [stelle, was, grund] of [
    ['POST /uploads', 429, /in einer Viertelstunde noch einmal/],
    ['POST /uploads', 503, /Strava ist gerade nicht erreichbar/],
    ['POST /uploads', 'weg', /Schau dort nach, ob die Einheit angekommen ist/],
    ['POST /uploads', 403, /Strava erlaubt das nicht \(Fehler 403\)/],
    ['POST /uploads', 422, /^Strava meldet: x$/]
  ]) {
    S.down = { [stelle]: was };
    auftrag('i1');
    auftrag('ich-1');
    await lauf();
    assert.match(post('i1').grund, grund);
    assert.deepEqual([post('i1').fertig, post('i1').sid], [UM, undefined]);
    assert.ok(post('ich-1').sid);
    new Ordner(dir).loesch('post', 'ich-1');
  }
  S.down = {};
  S.schlecht = 'Improperly formatted data.';
  auftrag('i1', { um: SPAETER });
  auftrag('weg');
  await lauf();
  assert.equal(post('i1').grund, 'Strava kann die Datei nicht lesen: Improperly formatted data.');
  assert.equal(post('weg').grund, 'Diese Einheit gibt es nicht mehr.');
});
test('Ohne Datei vom Gerät reicht die von Intervals.icu, ohne beide steht der Grund da', async () => {
  for (const [file, fit, grund] of [
    [404, FIT(3), undefined],
    [Buffer.from('kein Format'), gzipSync(FIT(4)), undefined],
    [404, 404, 'Intervals.icu hat zu dieser Einheit keine Datei, die Strava annimmt.'],
    [503, FIT(3), 'Intervals.icu gibt die Aufzeichnung gerade nicht heraus. Versuch es später noch einmal.'],
    [401, FIT(3), 'Intervals.icu nimmt den API-Schlüssel nicht an. Lege das Secret INTERVALS_KEY neu an.']
  ]) {
    dateien = { 'i1/file': file, 'i1/fit-file': fit };
    new Ordner(dir).loesch('post', 'i1');
    auftrag('i1');
    await lauf();
    assert.equal(post('i1').grund, grund);
  }
  assert.equal(S.akt.size, 2);
});
test('Strava braucht lange: Beim nächsten Versuch zählt derselbe Upload, mit dem neuen Text', async () => {
  S.langsam = 7;
  auftrag('i1');
  await lauf();
  const { uid, grund } = post('i1');
  assert.match(grund, /noch nicht fertig/);
  assert.ok(S.uploads.has(uid));
  rufe();
  auftrag('i1', { uid, grund, fertig: UM, um: SPAETER, name: 'Neu' });
  await lauf();
  assert.ok(!rufe().includes('POST /uploads'));
  assert.deepEqual([aktiv().length, aktiv()[0].name], [1, 'Neu']);
  assert.deepEqual(post('i1'), { um: SPAETER, fertig: SPAETER, sid: [...S.akt.keys()][0] });
  // Kennt Strava den Upload nicht mehr, beginnt er von vorn
  S.langsam = 0;
  auftrag('i2', { uid: '1' });
  await lauf();
  assert.equal(S.akt.size, 2);
});
test('In Strava gelöscht: Der nächste Versuch legt die Einheit neu an', async () => {
  auftrag('i1');
  await lauf();
  const { sid } = post('i1');
  S.akt.clear();
  auftrag('i1', { sid, fertig: UM, um: SPAETER });
  await lauf();
  assert.match(post('i1').grund, /gibt es die Einheit nicht mehr\. Poste sie noch einmal/);
  assert.equal(post('i1').sid, undefined);
  auftrag('i1', { um: '2027-03-10T18:09:00.000Z' });
  await lauf();
  assert.equal(S.akt.size, 1);
});
test('Hochgeladen, aber der Text kam nicht an: Die Kennung bleibt, damit nichts doppelt entsteht', async () => {
  auftrag('i1');
  await lauf();
  const { sid } = post('i1');
  new Ordner(dir).loesch('post', 'i1');
  auftrag('i1');
  S.down = { 'PUT /activities/x': 500 };
  await lauf();
  assert.deepEqual(post('i1'), { um: UM, fertig: UM, sid, grund: 'Strava ist gerade nicht erreichbar. Versuch es später noch einmal.' });
});
test('Muss der Workflow das Speichern wiederholen, geht nichts ein zweites Mal hinaus', async () => {
  const merk = join(dir, 'merk.txt');
  auftrag('i1');
  auftrag('i2');
  await lauf({ merk });
  const soll = [post('i1'), post('i2')];
  // „git reset“ holt den Stand von GitHub, dort hat die App inzwischen einen neuen Text für i2 abgelegt
  auftrag('i1');
  auftrag('i2', { name: 'Neuer Titel', um: SPAETER });
  rufe();
  await lauf({ merk });
  assert.deepEqual(rufe(), []);
  assert.deepEqual(post('i1'), soll[0]);
  assert.deepEqual(post('i2'), { ...soll[1], um: SPAETER }, 'bleibt offen für den nächsten Lauf');
  assert.doesNotMatch(readFileSync(merk, 'utf8'), /refresh-|zugang-|geheim/);
});
test('Viele Aufträge auf einmal sind eher ein Versehen: höchstens zehn je Lauf', async () => {
  const o = new Ordner(dir);
  for (let i = 0; i < 12; i++) {
    o.schreib('act', 'ich-v' + i, { ...o.act.get('ich-1'), start: `08:${10 + i}` });
    auftrag('ich-v' + i, { um: `2027-03-10T18:00:${10 + i}.000Z` });
  }
  await lauf();
  assert.equal(S.akt.size, 10);
  assert.deepEqual(post('ich-v11'), { um: '2027-03-10T18:00:21.000Z' });
});
test('Aufruf im Workflow: Ergebnis, Titel für den Commit und keine Schlüssel in der Ausgabe', () => {
  auftrag('i1');
  const merk = join(dir, 'merk.txt'),
    titel = join(dir, 'titel.txt'),
    env = { PATH: process.env.PATH, STRAVA_TOKEN: 'refresh-0', SECRETS_KEY: 'geheim', GITHUB_EVENT_PATH: join(dir, 'anlass.txt') };
  writeFileSync(env.GITHUB_EVENT_PATH, JSON.stringify({ ref: 'refs/heads/main' }));
  const aus = execFileSync('node', ['scripts/strava.mjs', dir, '--merk', merk, '--titel', titel], {
    ...{ cwd: join(import.meta.dirname, '..'), env, encoding: 'utf8' }
  });
  assert.equal(
    aus,
    'Auf GitHub fehlt noch das Secret STRAVA_SECRET.\n0 gepostet, 1 nicht\ni1: Auf GitHub fehlt noch das Secret STRAVA_SECRET.\n'
  );
  assert.equal(readFileSync(titel, 'utf8'), 'Strava: 1 Einheit\n');
  assert.equal(post('i1').fertig, UM);
});

/* ---------- Kleinteile ---------- */
test('Dateiarten: FIT, TCX und GPX, auch gepackt, alles andere nicht', () => {
  const xml = x => Buffer.from(`<?xml version="1.0"?>\n<${x} xmlns="x">`),
    art = b => (datei(b) || {}).art;
  assert.deepEqual([FIT(1), gzipSync(FIT(1)), xml('TrainingCenterDatabase'), xml('gpx')].map(art), ['fit', 'fit', 'tcx', 'gpx']);
  assert.deepEqual(datei(gzipSync(FIT(1))).roh, FIT(1));
  assert.deepEqual([xml('html'), Buffer.from(''), gzipSync(FIT(1)).subarray(0, 20)].map(art), [undefined, undefined, undefined]);
});
test('Uhrzeit: Sommer- und Winterzeit, auch am Tag der Umstellung', () => {
  assert.deepEqual(
    [['2027-01-10', '08:00'], ['2027-07-10', '08:00'], ['2027-03-28', '01:30'], ['2027-03-28', '03:30'], ['2027-10-31', '04:00']].map(x => versatz(...x)),
    [3600, 7200, 3600, 7200, 3600]
  ); // prettier-ignore
});
