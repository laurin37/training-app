// Posten auf Strava: das Skript des Workflows gegen ein nachgebautes Strava und Intervals.icu
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { K, Ordner, T } from '../scripts/lib/daten.mjs';
import { datei, versatz } from '../scripts/lib/strava.mjs';
import { kennung } from '../scripts/lib/stravakraft.mjs';
import KENNUNGEN from '../scripts/lib/stravaliste.mjs';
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
test('Wer es sehen soll, gilt auch, wenn Strava nur sagt, ob die Einheit privat ist', async () => {
  S.knapp = true;
  const noch = async (id, wer) => {
    new Ordner(dir).loesch('post', id);
    auftrag(id, { wer });
    await lauf();
    return [post(id).grund, post(id).hinweis];
  };
  assert.deepEqual(await noch('i1', 'ich'), [undefined, undefined]);
  assert.deepEqual(await noch('i2', 'follower'), [undefined, undefined]);
  // Was schon dort ist, wird eingeschränkt, ohne falschen Alarm
  dateien['i1/file'] = FIT(9);
  const da = 'War dort schon, Titel und Text sind angepasst.';
  await noch('i1');
  assert.deepEqual(await noch('i1', 'follower'), [undefined, da]);
  dateien['i1/file'] = FIT(10);
  await noch('i1');
  assert.deepEqual(await noch('i1', 'ich'), [undefined, da]);
  assert.deepEqual(
    aktiv().map(x => x.visibility),
    ['only_me', 'followers_only', 'followers_only', 'only_me']
  );
});
test('Lässt Strava sich nicht einschränken, steht das in der App', async () => {
  const unklar = 'Strava hat nicht bestätigt, wer sie sieht. Sieh dort unter „Aktivität bearbeiten“ nach.';
  S.stur = true;
  auftrag('i1', { wer: 'follower' });
  await lauf();
  assert.deepEqual([aktiv()[0].visibility, post('i1').hinweis, post('i1').grund], ['everyone', unklar, undefined]);
  S.down = { 'PUT /activities/x': 500 };
  auftrag('i2', { wer: 'ich' });
  await lauf();
  assert.deepEqual([S.akt.size, !!post('i2').sid, post('i2').hinweis, post('i2').grund], [2, true, unklar, undefined]);
  // Nur das Ansehen fällt aus: Beim Hochladen ging es schon mit
  S.stur = false;
  S.down = { 'GET /activities/x': 500 };
  dateien['i1/file'] = FIT(9);
  new Ordner(dir).loesch('post', 'i1');
  auftrag('i1', { wer: 'follower' });
  await lauf();
  assert.deepEqual([aktiv()[2].visibility, post('i1').hinweis, post('i1').grund], ['followers_only', undefined, undefined]);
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

/* ---------- Krafttraining ---------- */
// uebungen: { Bankdrücken: '60×8 60×8' }
const kraft = (id, uebungen, x = {}) => {
    const l = Object.entries(uebungen).flatMap(([n, s]) => T.leseSaetze(s).map(([weight, reps]) => ({ exercise_name: n, weight, reps })));
    new Ordner(dir).schreib('act', id, {
      ...{ date: '2027-03-09', start: '18:05', sport: 'gym', type: 'WeightTraining', name: 'Ganzkörper A', sec: 3300, src: 'ich' },
      ...{ ...T.actGym({}, l), ...x }
    });
    auftrag(id);
  },
  datei1 = sid => JSON.parse(Buffer.from(S.akt.get(sid).inhalt, 'latin1').toString());
test('Krafttraining posten: jeder Satz mit Übung, Wiederholungen und Gewicht', async () => {
  new Ordner(dir).schreib('gym', 'p', { name: 'Plan', tage: [{ ex: [{ n: 'Bankdrücken', alt: ['Banktruecken'] }] }] });
  kraft('g1', {
    ...{ Banktruecken: '62,5×8 62,5×7', Klimmzüge: '0×10 5×6', 'Klimmzüge mit Unterstützung': '20×8' },
    ...{ 'Schulterdrücken mit Kurzhanteln': '18×10 18×0', Unterarmstütz: '0×60 10×45' }
  });
  kraft('g2', { Kniebeuge: '100×5' }, { date: '2027-07-06', start: '07:30', el: 2400.4 });
  await lauf();
  const [{ sid }, sommer] = [post('g1'), post('g2')],
    { inhalt, ...a } = S.akt.get(sid);
  assert.deepEqual(a, {
    ...{ visibility: 'everyone', name: 'Titel', description: 'Zeile 1\nZeile 2' },
    ...{ data_type: 'json', sport_type: 'WeightTraining', datei: 'g1.json' }
  });
  assert.deepEqual(datei1(sid), {
    ...{ version: '1.0', start_time: '2027-03-09T17:05:00Z', utc_offset: 3600, elapsed_time: 3300 },
    sets: [
      { exercise_type: 'BENCH_PRESS_GENERIC', repetitions: 8, weight: 62.5 },
      { exercise_type: 'BENCH_PRESS_GENERIC', repetitions: 7, weight: 62.5 },
      { exercise_type: 'PULL_UP_GENERIC', repetitions: 10 },
      { exercise_type: 'PULL_UP_GENERIC', repetitions: 6, weight: 5 },
      { exercise_type: 'MACHINE_ASSISTED_PULL_UP', repetitions: 8 }, // 20 kg Hilfe sind kein Gewicht
      { exercise_type: 'OVERHEAD_DUMBBELL_PRESS', repetitions: 10, weight: 18 },
      { exercise_type: 'PLANK_GENERIC', duration: 60 },
      { exercise_type: 'PLANK_GENERIC', duration: 45, weight: 10 }
    ]
  });
  const { start_time, utc_offset, elapsed_time } = datei1(sommer.sid);
  assert.deepEqual([start_time, utc_offset, elapsed_time], ['2027-07-06T05:30:00Z', 7200, 2400]);
  assert.deepEqual([post('g1').hinweis, post('g2').hinweis], [undefined, undefined]);
  // Text ändern lässt die Sätze, wie sie sind
  rufe();
  auftrag('g1', { sid, fertig: UM, um: SPAETER, name: 'Neu' });
  await lauf();
  assert.deepEqual(rufe(), ['POST /oauth/token', 'PUT /activities/x']);
});
test('Übungen, die Strava nicht kennt: Ihre Sätze fehlen dort, und die App sagt welche', async () => {
  kraft('g1', { Mondspaziergang: '0×10', Kniebeuge: '80×5', Unknown: '20×10' });
  kraft('g2', { Mondspaziergang: '0×10' });
  await lauf();
  const fehlt = l => `Diese Übungen kennt Strava nicht, ihre Sätze fehlen dort: ${l}.`;
  assert.deepEqual(datei1(post('g1').sid).sets, [{ exercise_type: 'SQUAT_GENERIC', repetitions: 5, weight: 80 }]);
  assert.equal(post('g1').hinweis, fehlt('Mondspaziergang, Unknown'));
  // Ohne eine einzige bekannte Übung kommt das Training als Eintrag von Hand
  assert.equal(post('g2').hinweis, fehlt('Mondspaziergang'));
  assert.deepEqual(S.akt.get(post('g2').sid), {
    ...{ visibility: 'everyone', name: 'Titel', description: 'Zeile 1\nZeile 2', sport_type: 'WeightTraining' },
    ...{ start_date_local: '2027-03-09T18:05:00Z', elapsed_time: '3300' }
  });
});
test('Strava nimmt die Sätze nicht an: Das Training kommt trotzdem an, aber nur, wenn es wirklich an der Datei lag', async () => {
  kraft('g1', { Kniebeuge: '80×5' });
  S.schlecht = 'Improperly formatted data.';
  await lauf();
  assert.equal(post('g1').hinweis, 'Die einzelnen Sätze fehlen dort. Strava kann die Datei nicht lesen: Improperly formatted data.');
  assert.deepEqual([S.akt.size, S.akt.get(post('g1').sid).elapsed_time], [1, '3300']);
  S.schlecht = '';
  S.down = { 'POST /uploads': 400 };
  kraft('g2', { Kniebeuge: '80×5' });
  await lauf();
  assert.equal(post('g2').hinweis, 'Die einzelnen Sätze fehlen dort. Strava meldet: x');
  // Bei einer Störung wartet es auf den nächsten Versuch, sonst stünde es dort für immer ohne Sätze
  for (const was of [401, 403, 429, 503, 'weg']) {
    S.down = { 'POST /uploads': was };
    kraft('g3', { Kniebeuge: '80×5' });
    await lauf();
    assert.ok(post('g3').grund, was);
    assert.equal(S.akt.size, 2);
  }
});
test('Übungen zuordnen: alle aus der App und den Vorlagen, dazu übliche Namen mit Gerät, Griff und Haltung', () => {
  for (const n of [...K.UEBUNGEN, ...K.VORLAGEN.flatMap(v => v.tage.flatMap(t => t.ex.map(e => e.n)))]) assert.ok(kennung(n), n);
  const soll = {
    ...{ Bankdrücken: 'BENCH_PRESS_GENERIC', 'Bankdrücken (Langhantel)': 'BARBELL_BENCH_PRESS' },
    ...{ 'Enges Bankdrücken': 'CLOSE_GRIP_BARBELL_BENCH_PRESS', 'Schrägbankdrücken mit Kurzhanteln': 'INCLINE_DUMBBELL_BENCH_PRESS' },
    ...{ 'Bench Press (Dumbbell)': 'DUMBBELL_BENCH_PRESS', 'Butterfly Reverse': 'MACHINE_REAR_DELT_REVERSE_FLY' },
    ...{ 'Rudern am Kabel': 'SEATED_CABLE_ROW', 'Aufrechtes Rudern': 'BARBELL_UPRIGHT_ROW', Rudergerät: 'ROWING_MACHINE' },
    ...{ 'Latzug Untergriff': 'UNDERHAND_LAT_PULLDOWN', 'Lat Pulldown (Cable)': 'LAT_PULLDOWN', 'Klimmzüge breit': 'WIDE_PULL_UP' },
    ...{ 'Seitheben vorgebeugt': 'DUMBBELL_REAR_DELT_FLY', 'Seitheben am Kabel': 'CABLE_LATERAL_RAISE' },
    ...{ Kniebeugen: 'SQUAT_GENERIC', 'Bulgarische Kniebeuge mit Langhantel': 'BARBELL_BULGARIAN_SPLIT_SQUAT' },
    ...{ 'Einbeiniges Kreuzheben': 'SINGLE_LEG_ROMANIAN_DEADLIFTS', 'Romanian Deadlift (Barbell)': 'BARBELL_ROMANIAN_DEADLIFT' },
    ...{ Beinstrecker: 'MACHINE_LEG_EXTENSION', 'Leg Extension': 'MACHINE_LEG_EXTENSION', Hackenschmidt: 'MACHINE_HACK_SQUAT' },
    ...{ 'Waden an der Beinpresse': 'MACHINE_CALF_PRESS', 'Seated Calf Raise': 'SEATED_CALF_RAISE', Holzhacker: 'CABLE_WOODCHOP' },
    ...{ 'Trizeps-Dips': 'TRICEP_DIP', 'Trizepsdrücken über Kopf am Kabel': 'CABLE_OVERHEAD_TRICEPS_EXTENSION' },
    ...{ Seitstütz: 'SIDE_PLANK', 'Hängendes Beinheben': 'HANGING_LEG_RAISE', 'Crunches an der Maschine': 'AB_CRUNCH_MACHINE' },
    // Ein Wort zu viel oder zu wenig, und es wäre eine andere Übung
    ...{ Beincurls: 'LEG_CURL_GENERIC', Trizepsdips: 'TRICEP_DIP', 'Jefferson Curl': '', 'Hüfte Innenrotation': '' },
    ...{
      'Ausfallschritte (je Seite)': 'LUNGE_GENERIC',
      'Ausfallschritte einseitig': 'LUNGE_GENERIC',
      'Seitliche Ausfallschritte': 'SIDE_LUNGE'
    },
    ...{ 'Wadenheben an der Multipresse': 'CALF_RAISE_GENERIC', 'Schrägbankdrücken negativ': 'BENCH_PRESS_GENERIC' },
    ...{ 'Bench Press (Smith Machine)': 'BENCH_PRESS_GENERIC', 'Bankdrücken an der Maschine': 'MACHINE_CHEST_PRESS' },
    ...{ 'Cable Rowing': 'SEATED_CABLE_ROW', 'Reverse Grip Row': 'REVERSE_GRIP_BARBELL_ROW', 'Umgekehrtes Rudern': 'INVERTED_ROW' },
    ...{ 'Schlitten ziehen': 'SLED_PULL', 'Trizeps am Seil': 'CABLE_TRICEPS_PUSHDOWN', 'Straight Arm Pushdown': 'STRAIGHT_ARM_PULLDOWN' },
    // Namen, wie Strava sie selbst zeigt
    ...{ Squat: 'SQUAT_GENERIC', 'Wide Pull-Up': 'WIDE_PULL_UP', 'Hip Stability': 'HIP_STABILITY_GENERIC', Rowing: 'ROWING_MACHINE' },
    ...{ 'Seated Barbell Press': 'SEATED_BARBELL_PRESS', 'Farmer’s Walk': 'FARMERS_WALK', Mondspaziergang: '', Unknown: '' }
  };
  assert.deepEqual(Object.fromEntries(Object.keys(soll).map(n => [n, kennung(n)])), soll);
  // Eine Kennung mit Tippfehler würde erst Strava bemerken
  const da = new Set(KENNUNGEN),
    text = readFileSync(new URL('../scripts/lib/stravakraft.mjs', import.meta.url), 'utf8');
  assert.deepEqual(
    [...text.matchAll(/'([A-Z][A-Z0-9_]{3,})'/g)].map(x => x[1]).filter(x => !da.has(x)),
    []
  );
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
  // Kennt Strava den Upload nicht mehr oder ist die Einheit dort gelöscht, beginnt er von vorn
  S.langsam = 0;
  auftrag('i2', { uid: '1' });
  await lauf();
  assert.equal(S.akt.size, 2);
  S.akt.clear();
  auftrag('i1', { uid, um: SPAETER });
  await lauf();
  assert.deepEqual([S.akt.size, !!post('i1').sid, post('i1').grund], [1, true, undefined]);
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
