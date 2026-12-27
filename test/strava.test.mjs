// Auf Strava posten, alles in der App: Text aus der Einheit, Knopf, Fenster und Verbinden.
// Was danach im Workflow passiert, prüft posten.test.mjs. Der erste Test der Oberfläche geht den ganzen Weg
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { D, K, Ordner, T } from '../scripts/lib/daten.mjs';
import { ghLokal } from '../scripts/lib/ghlokal.mjs';
import { posten } from '../scripts/strava.mjs';
import { bis, warte } from './dom.mjs';
import { stravaLokal } from './stravalokal.mjs';
import { HEUTE, welt } from './welt.mjs';

const P = T.P;

/* ---------- Text aus der Einheit ---------- */
const cfg = { kg: 72, outFactor: 1.05, ftpHist: [{ from: '2026-01-01', in: 200, out: 210 }] },
  block = (s, w) => [600, s, w, null, 90, 90, 90, 0],
  fahrt = (tag, o) => ({
    ...{ id: 'f' + tag, sport: 'ride', date: D.add(HEUTE, -tag), start: '17:00', sec: 5400, in: 1, ftp: 200, name: 'Fahrt' },
    ...o
  }),
  teile = (a, o = {}) => P.abschnitte(a, { cfg, acts: [], ...o }),
  zeilen = (a, o) => P.text(teile(a, o)).split('\n');
test('Text einer Fahrt: Blöcke, Werte, Bestwerte, Zonen und Form, jede Zeile für sich', () => {
  const a = fahrt(1, {
    iv: [block(900, 181), block(905, 180), block(890, 179)],
    ...{ np: 165.4, if: 0.827, tss: 102.3, kj: 1812, z: [1620, 540, 60, 2700, 0, 480], lmh: [2220, 2700, 480] },
    best: { 60: 240, 300: 200.6, 1200: 181, 3600: 166 }
  });
  assert.deepEqual(zeilen(a, { last: { c: 50.2, f: 61.7, p: -23, t: -11.5 } }), [
    '3 × 15 min bei 180 W (90 % der FTP)',
    'NP 165 W · IF 0,83 · 102 TSS · 1.812 kJ',
    'Beste 1 min 240 W · 5 min 201 W · 20 min 181 W · 1 h 166 W',
    'Zonen: Z1 30 % · Z2 10 % · SST 50 % · Z5 9 %', // Z3 nur eine Minute
    'Fitness 50 · Ermüdung 62 · Form −23 %'
  ]);
  assert.equal(zeilen(fahrt(1, { iv: [block(150, 260), block(150, 250), block(145, 255), block(155, 255)], sec: 2700 }))[0], '4 × 2:30 min bei 255 W (128 % der FTP)'); // prettier-ignore
  assert.equal(zeilen(fahrt(1, { iv: [block(3900, 170)] }))[0], '1:05 h bei 170 W (85 % der FTP)');
  // Geschätzte Belastung steht nicht da, als wäre sie gemessen, und in den ersten Wochen gibt es keine Form
  assert.deepEqual(teile(fahrt(1, { tss: 60, est: 1, km: 40 }), { last: { c: 3, f: 4, neu: 1 } }), []);
});
test('Lockere Fahrt: Bestwerte sagen dann nichts und fehlen', () => {
  const a = fahrt(1, { lmh: [5000, 300, 100], best: { 300: 150, 1200: 145 }, np: 140 });
  assert.deepEqual(zeilen(a), ['Grundlage, zu 93 % locker', 'NP 140 W']);
});
test('Neue Bestwerte brauchen genug Fahrten davor, draußen zählen die Watt umgerechnet', () => {
  const alt = Array.from({ length: 12 }, (_, i) => fahrt(120 - i * 7, { best: { 300: 240, 1200: 200 } })),
    letzte = (o, davor = alt) => zeilen(fahrt(1, o), { acts: davor }).at(-1);
  assert.equal(letzte({ best: { 300: 250, 1200: 199 } }), 'So hoch wie seit 3 Monaten nicht: 5 min');
  assert.equal(letzte({ in: 0, best: { 300: 250, 1200: 199 } }), 'Beste 5 min 250 W · 20 min 199 W', '250 W draußen sind 238 W am Trainer');
  assert.equal(letzte({ in: 0, best: { 300: 255, 1200: 199 } }), 'So hoch wie seit 3 Monaten nicht: 5 min');
  assert.match(letzte({ best: { 300: 250 } }, alt.slice(0, 9)), /^Beste 5 min/, 'neun Fahrten sind zu wenig');
  // Spätere Fahrten zählen nicht mit: Der Text sagt, was an dem Tag galt
  assert.match(letzte({ best: { 300: 250 } }, alt.concat(fahrt(0, { best: { 300: 300 } }))), /So hoch wie seit/);
});
test('Text vom Krafttraining: jede Übung mit ihren Sätzen, Umfang und neue Bestwerte', () => {
  const kraft = (tag, kg) =>
      T.actGym({ id: 'g' + tag, date: D.add(HEUTE, -tag), start: '08:00', sport: 'gym', name: 'Unterkörper 1', sec: 3300 }, [
        ...[8, 8, 7].map(reps => ({ exercise_name: 'Kniebeuge', weight: kg, reps })),
        { exercise_name: 'Klimmzüge', reps: 10 },
        { exercise_name: 'Plank', reps: 60 }
      ]),
    acts = [30, 20, 10].map(t => kraft(t, 80)).concat(kraft(1, 82.5)),
    v = K.verlauf(acts);
  assert.deepEqual(zeilen(acts.at(-1), { acts, v }), [
    'Kniebeuge: 82,5 kg × 8, 8, 7',
    'Klimmzüge: 10 Wdh.',
    'Plank: 60 s',
    '',
    '5 Sätze · 1,9 t bewegt',
    'Neuer Bestwert: Kniebeuge 82,5 kg × 8'
  ]);
  // Umbenannte Übungen heißen wie im Plan, ein Bestwert von früher bleibt keiner
  const um = zeilen(acts[1], { acts, v, namen: new Map([[K.key('Plank'), 'Unterarmstütz']]) });
  assert.ok(um.includes('Unterarmstütz: 60 s'));
  assert.ok(!um.some(z => /Bestwert/.test(z)));
});
test('Persönliches kommt nie in den Vorschlag: keine Notiz, kein Puls, kein Gewicht', () => {
  const a = {
      ...fahrt(1, { iv: [block(1200, 190), block(1200, 190)], np: 170, best: { 300: 200 }, lmh: [1000, 3000, 0], z: [1000, 3000] }),
      ...{ txt: 'Knie zwickt', hr: 151, hrMax: 178, dec: 4.2, ef: 1.23, note: 'Knie', rpe: 9, temp: 31, hrOk: [[0, 5400]] }
    },
    t = P.text(teile(a, { last: { c: 50, f: 61, p: -20 } }));
  assert.doesNotMatch(t, /Knie|151|178|4,2|1,23|72|31|Puls|kg/);
  assert.equal(P.titel(a, { title: 'Sweet Spot 2 × 20 min' }), 'Sweet Spot 2 × 20 min');
  assert.deepEqual([P.titel(a), P.titel({ sport: 'swim' })], ['Fahrt', T.SP.swim]);
});
test('Abschnitte an- und abschalten: Der Vorschlag passt sich an, von Hand Geändertes bleibt', () => {
  const l = [
      ['was', 'Bank: 60 kg × 8\nRudern: 50 kg × 10'],
      ['werte', '6 Sätze'],
      ['form', 'Form −5 %']
    ],
    alles = 'Bank: 60 kg × 8\nRudern: 50 kg × 10\n\n6 Sätze\nForm −5 %';
  assert.equal(P.text(l), alles);
  assert.equal(P.schalte(alles, l, [], 'werte', false), 'Bank: 60 kg × 8\nRudern: 50 kg × 10\n\nForm −5 %');
  assert.equal(P.schalte('6 Sätze\nForm −5 %', l, ['was'], 'was', true), alles);
  assert.equal(P.schalte('Stark!\n' + alles, l, [], 'was', false), 'Stark!\n\n6 Sätze\nForm −5 %');
  assert.equal(P.schalte('Stark!\nForm −5 %', l, ['was', 'werte'], 'werte', true), 'Stark!\n6 Sätze\nForm −5 %');
  assert.equal(P.schalte('Stark!', l, ['was', 'werte', 'form'], 'form', true), 'Stark!\nForm −5 %');
  assert.equal(P.schalte('Stark!\nForm −5 %', l, ['was', 'werte'], 'form', true), 'Stark!\nForm −5 %', 'steht schon da');
});
test('Zustand eines Auftrags: Nur wer auf „Posten“ gedrückt hat, postet', () => {
  const um = '2027-03-10T18:00:00.000Z';
  for (const [x, soll] of [
    [undefined, null],
    [{ name: 'Entwurf', text: 'von Claude' }, null],
    [{ um }, 'offen'],
    [{ um, fertig: um, sid: '1' }, 'da'],
    [{ um: um.replace('18', '19'), fertig: um, sid: '1' }, 'offen'],
    [{ um, fertig: um, grund: 'x' }, 'fehler'],
    [{ um, fertig: um }, 'fehler']
  ])
    assert.equal(P.stand(x), soll);
  assert.equal(P.link({ sid: '9007199254740993' }), 'https://www.strava.com/activities/9007199254740993');
  assert.equal(P.link({ sid: '1"><b>' }), '');
});

/* ---------- In der App ---------- */
const VERBUNDEN = { seit: '2027-01-02T10:00:00.000Z', um: '2027-01-02T10:00:00.000Z' };
// Daten-Repository mit Verbindung zu Strava. fahrt und kraft: die letzte Einheit davon
function mitStrava(an = true) {
  const w = welt(),
    acts = new Ordner(w.dir).acts(),
    letzte = s => acts.findLast(a => a.sport === s);
  if (an) {
    w.lege('config/main', { ...w.lies('config/main'), strava: { id: '12345' } });
    w.lege('meta/strava', VERBUNDEN);
  }
  const zeig = (a, id) => a.T.go({ view: 'kalender', mode: 'tag', einheit: id });
  return Object.assign(w, {
    ...{ fahrt: letzte('ride').id, kraft: letzte('gym').id, zeig },
    knopf: a => a.$('[data-a="post"]'),
    auf: (a, id) => {
      zeig(a, id);
      a.klick('[data-a="post"]');
    }
  });
}
const felder = a => [a.$('#p-name').value, a.$('#p-text').value];

test('Vom Knopf bis Strava und zurück: erst ansehen, dann geht genau diese Einheit hinaus', async () => {
  const w = mitStrava(),
    a = await w.oeffne(),
    S = await stravaLokal();
  S.zugang = 'alt';
  w.auf(a, w.kraft);
  assert.equal(a.text('#dlgt'), 'Auf Strava posten');
  const [name, text] = felder(a),
    training = w.lies('act/' + w.kraft);
  assert.equal(name, training.name);
  assert.match(text, /^[^\n]+: [\d,]+ kg × \d+/);
  assert.match(a.text('#dlg'), /Dazu bekommt Strava jeden Satz/);
  a.T.$('#dlg').close();
  await a.fertig();
  assert.equal(w.lies('post/' + w.kraft), null, 'Ansehen allein postet nichts');

  w.auf(a, w.kraft);
  a.tippe('#p-name', 'Beine am Abend');
  a.klick('#f-post .pri');
  assert.equal(a.$('#dlg').open, false);
  await a.fertig();
  const auftrag = w.lies('post/' + w.kraft);
  assert.deepEqual([auftrag.name, auftrag.text, auftrag.fertig], ['Beine am Abend', text, undefined]);
  assert.ok(!w.knopf(a), 'während es läuft, gibt es keinen zweiten Auftrag');
  assert.match(a.text(), /Geht an Strava, das dauert etwa eine Minute\./);
  assert.equal(Object.keys(w.inhalt()).filter(p => p.startsWith('post/')).length, 1);
  assert.equal(w.lies('config/main').strava.ohne, undefined, 'nichts umgestellt, nichts gemerkt');

  // Der Workflow im Daten-Repository
  await posten(w.dir, {
    ...{ secret: 'geheim', token: 'alt', key: 'k', tresor: { pruefen: () => true, ablegen: () => true } },
    strava: { seite: S.seite, warten: 1 }
  });
  S.zu();
  await a.fertig();
  const [[sid, x]] = [...S.akt],
    { sets, elapsed_time } = JSON.parse(x.inhalt);
  assert.deepEqual([S.akt.size, x.name, x.description], [1, 'Beine am Abend', text]);
  assert.deepEqual([sets.length, elapsed_time], [training.sets, training.sec], 'kein Satz fehlt');
  assert.equal(Math.round(T.sum(sets, s => (s.weight || 0) * (s.repetitions || 0))), training.vol);
  assert.equal(a.$('.ziele a').href, 'https://www.strava.com/activities/' + sid);
  assert.equal(w.knopf(a).textContent, 'Text auf Strava ändern');

  // Text ändern: Es bleibt dieselbe Aktivität, und ohne Änderung passiert nichts
  w.auf(a, w.kraft);
  assert.equal(a.text('#dlgt'), 'Text auf Strava ändern');
  assert.ok(!a.$('#p-wer'), 'wer es sieht, stellst du dann in Strava ein');
  assert.doesNotMatch(a.text('#dlg'), /jeden Satz/, 'die Sätze dort bleiben, wie sie sind');
  a.klick('#f-post .pri');
  assert.match(a.text('#toast'), /Nichts geändert/);
  w.auf(a, w.kraft);
  a.tippe('#p-text', 'Kurz und gut');
  a.klick('#f-post .pri');
  await a.fertig();
  const neu = w.lies('post/' + w.kraft);
  assert.deepEqual([neu.sid, neu.text, P.stand(neu)], [sid, 'Kurz und gut', 'offen']);
});
test('Ohne Verbindung: Der Text lässt sich kopieren, posten geht nicht', async () => {
  const w = mitStrava(false),
    a = await w.oeffne();
  w.zeig(a, w.fahrt);
  assert.equal(w.knopf(a).textContent, 'Text für Strava');
  a.klick(w.knopf(a));
  assert.ok(!a.$('#p-wer'));
  assert.deepEqual(a.$$('#f-post button').map(b => b.textContent.trim()), ['Text kopieren', 'Einrichten']); // prettier-ignore
  a.$('#f-post').melde('submit');
  await a.fertig();
  assert.equal(w.lies('post/' + w.fahrt), null);
  a.klick('[data-a="stravaein"]');
  assert.equal(a.S.db && a.T.ui.view, 'einstellungen');
  assert.equal(a.$('#strava details').open, true);
  assert.ok(a.$('[data-a="stravahin"]').disabled, 'erst mit Client-ID');
});
test('Was im Text steht, merkt sich die App, und zwar nur, was du umstellst', async () => {
  const w = mitStrava(),
    a = await w.oeffne(),
    haken = k => a.$(`#f-post [data-teil="${k}"]`),
    zonen = /Zonen: /;
  w.auf(a, w.fahrt);
  assert.match(felder(a)[1], zonen);
  assert.doesNotMatch(a.text('#dlg'), /jeden Satz/);
  a.klick(haken('zonen'));
  assert.doesNotMatch(felder(a)[1], zonen);
  // Inzwischen kam von einem anderen Gerät ein neues Gewicht und ein anderer abgewählter Teil
  const c = w.lies('config/main');
  w.lege('config/main', { ...c, kg: 71, strava: { ...c.strava, ohne: ['form'] } });
  await a.fertig();
  a.$('#p-wer').value = 'follower';
  a.klick('#f-post .pri');
  await a.fertig();
  const n = w.lies('config/main');
  assert.deepEqual([n.kg, n.strava], [71, { id: '12345', ohne: ['form', 'zonen'], wer: 'follower' }]);
  assert.equal(w.lies('post/' + w.fahrt).wer, 'follower');
  // Beim nächsten Mal schon so vorgeschlagen
  w.auf(a, w.kraft);
  assert.equal(a.$('#p-wer').value, 'follower');
  assert.doesNotMatch(felder(a)[1], /Fitness/);
  a.klick(haken('form'));
  assert.match(felder(a)[1], /\nFitness/);
  a.klick(haken('saetze'));
  assert.match(felder(a)[1], /^\d+ Sätze/);
  a.klick('#f-post .pri');
  await a.fertig();
  assert.deepEqual(w.lies('config/main').strava.ohne, ['zonen', 'saetze']);
  // Ohne die Sätze im Text steht bei einer Fahrt trotzdem, was du gemacht hast
  w.auf(
    a,
    a.T.acts()
      .filter(x => x.sport === 'ride')
      .at(-2).id
  );
  assert.ok(haken('was').checked);
  // Krafttraining ohne eingetragene Sätze: Dann gibt es auch keine zu schicken
  const { ex, k, sets, vol, mus, rir, ...leer } = w.lies('act/' + w.kraft);
  w.lege('act/leer', { ...leer, start: '21:00' });
  await a.fertig();
  w.auf(a, 'leer');
  assert.doesNotMatch(a.text('#dlg'), /jeden Satz/);
});
test('Entwurf von Claude: Er steht im Fenster, hinaus geht er erst mit deinem Knopf', async () => {
  const w = mitStrava();
  w.lege('post/' + w.fahrt, { name: 'Drei Blöcke, dritter am besten', text: 'Endlich gleichmäßig.' });
  const a = await w.oeffne();
  w.zeig(a, w.fahrt);
  assert.ok(!a.$('.ziele'));
  assert.equal(w.knopf(a).textContent, 'Auf Strava posten');
  a.klick(w.knopf(a));
  assert.deepEqual(felder(a), ['Drei Blöcke, dritter am besten', 'Endlich gleichmäßig.']);
  assert.ok(
    a.$$('[data-teil]').every(x => !x.checked),
    'davon steht nichts im Text'
  );
  a.klick('#f-post .pri');
  await a.fertig();
  assert.equal(P.stand(w.lies('post/' + w.fahrt)), 'offen');
});
test('Es klappt nicht: Der Grund steht an der Einheit, ein hängender Auftrag lässt sich wiederholen', async () => {
  const w = mitStrava(),
    um = new Date().toISOString();
  w.lege('post/' + w.fahrt, { name: 'Fahrt', text: 'x', um, fertig: um, grund: 'Strava ist gerade nicht erreichbar.' });
  const a = await w.oeffne();
  w.zeig(a, w.fahrt);
  assert.match(a.text(), /Nicht auf Strava: Strava ist gerade nicht erreichbar\./);
  assert.equal(w.knopf(a).textContent, 'Noch einmal posten');
  a.klick(w.knopf(a));
  assert.deepEqual(felder(a), ['Fahrt', 'x'], 'dein Text ist noch da');
  a.klick('#f-post .pri');
  await bis(() => !w.knopf(a), 'Auftrag läuft');
  a.vorstellen(11 * 6e4);
  a.S.v++;
  a.T.refresh();
  await bis(() => w.knopf(a), 'Knopf nach zehn Minuten');
  assert.match(a.text(), /Noch nicht auf Strava angekommen\./);
  // Ohne Netz sagt die App, dass der Auftrag noch wartet
  const b = await w.oeffne();
  w.auf(b, w.kraft);
  b.welt.netz = false;
  b.klick('#f-post .pri');
  await bis(() => /Geht an Strava, sobald du wieder Netz hast\./.test(b.text()), 'Hinweis ohne Netz');
  b.welt.netz = true;
  await b.fertig();
  assert.match(b.text(), /Geht an Strava, das dauert etwa eine Minute\./);
  assert.ok(w.lies('post/' + w.kraft).um);
});
test('Zwei Aufzeichnungen zu einer Einheit: ein Knopf je Aufzeichnung, mit ihrer Dauer', async () => {
  const w = mitStrava(),
    a1 = w.lies('act/' + w.fahrt),
    plan = `plan/${a1.date}-ride`;
  w.lege('act/zwei', { ...a1, start: '19:00', sec: 900, name: 'Ausfahren' });
  w.lege(plan, { ...w.lies(plan), pin: [w.fahrt, 'zwei'], act: [w.fahrt, 'zwei'], status: 'done' });
  w.lege('post/zwei', { name: 'x', text: '', um: '2027-03-01T10:00:00Z', fertig: '2027-03-01T10:00:00Z', sid: '77' });
  const a = await w.oeffne();
  w.zeig(a, w.fahrt);
  assert.deepEqual(
    a.$$('[data-a="post"]').map(b => b.textContent),
    [`Auf Strava posten (${T.hm(a1.sec)})`, 'Text auf Strava ändern (15 min)']
  );
  assert.equal(a.text('.ziele'), 'Auf Strava ansehen (15 min)');
});
test('Sicherung einspielen postet nichts: Ein offener Auftrag wird wieder zum Entwurf', async () => {
  const w = mitStrava(),
    a = await w.oeffne(),
    um = '2027-03-10T18:00:00.000Z',
    sicherung = { plan: [], act: [], post: [
      { id: 'offen', name: 'A', text: 'a', um },
      { id: 'text', name: 'B', text: 'b', um: '2027-03-10T19:00:00.000Z', fertig: um, sid: '5' },
      { id: 'fertig', name: 'C', text: 'c', um, fertig: um, sid: '6' }
    ] }; // prettier-ignore
  a.T.einspielDlg(JSON.stringify(sicherung));
  assert.match(a.text('#dlg'), /3 Einträge für Strava/);
  a.$('#f-sich').melde('submit');
  await a.fertig();
  const o = new Ordner(w.dir);
  assert.deepEqual(
    ['offen', 'text', 'fertig'].map(k => P.stand(o.post.get(k))),
    [null, 'da', 'da']
  );
  assert.deepEqual(w.lies('post/offen'), { name: 'A', text: 'a' });
  assert.deepEqual(w.lies('post/text'), { name: 'B', text: 'b', um, fertig: um, sid: '5' });
});

/* ---------- Verbinden ---------- */
// Die App unter ihrer echten Adresse. ablauf: was der Workflow im Daten-Repository tut
const NETZ = 'https://beispiel.github.io/training-app/',
  online = (w, speicher, ablauf, suche = '') => {
    speicher.set('training.zugang', JSON.stringify({ repo: 'beispiel/training-daten', token: 't' }));
    return w.oeffne({
      ...{ gh: ghLokal({ dir: w.dir, automatik: ablauf }), speicher, adresse: NETZ + suche },
      vorher: T => (T.host.takt = 5)
    });
  };
test('Verbinden: Client-ID eintragen, zu Strava und mit der Antwort zurück, der Code geht an den Workflow', async () => {
  const w = mitStrava(false),
    speicher = new Map(),
    laeufe = [],
    ablauf = async (eingaben, datei) => void laeufe.push([datei, eingaben]);
  let a = await online(w, speicher, ablauf),
    ziel = '';
  a.T.host.hin = u => (ziel = u);
  a.T.go({ view: 'einstellungen' });
  assert.match(a.text('#strava'), /„Authorization Callback Domain“ gehört beispiel\.github\.io hinein/);
  for (const [text, fehler] of [
    ['abc', 'Die Client-ID ist eine Zahl.'],
    ['12345', null]
  ]) {
    a.tippe('#v-stravaid', text);
    a.klick('#f-strava button');
    if (fehler) assert.match(a.text('#f-strava'), new RegExp(fehler));
  }
  await a.fertig();
  assert.deepEqual(w.lies('config/main').strava, { id: '12345' });
  a.klick('[data-a="stravahin"]');
  const u = new URL(ziel),
    q = Object.fromEntries(u.searchParams);
  assert.equal(u.origin + u.pathname, 'https://www.strava.com/oauth/authorize');
  assert.deepEqual([q.client_id, q.redirect_uri, q.response_type, q.scope], ['12345', NETZ, 'code', 'activity:write,activity:read_all']);
  assert.match(q.state, /^[0-9a-f]{32}$/);
  a.zu();

  // Strava schickt zurück zur App
  laeufe.length = 0;
  a = await online(
    w,
    speicher,
    async (eingaben, datei) => {
      laeufe.push([datei, eingaben]);
      if (datei === 'strava.yml') w.lege('meta/strava', VERBUNDEN);
    },
    `?state=${q.state}&code=abc123&scope=read,activity:write,activity:read_all`
  );
  assert.deepEqual([a.T.ui.view, a.T.host.adresse()], ['einstellungen', NETZ]);
  await bis(() => /verbunden/.test(a.text('#strava .head')), 'verbunden');
  assert.deepEqual(
    laeufe.filter(l => l[0] === 'strava.yml'),
    [['strava.yml', { code: 'abc123' }]]
  );
  assert.ok(![...speicher.values()].some(v => /abc123/.test(v)), 'der Code bleibt nirgends liegen');
  assert.equal(speicher.has('training.strava'), false);
  w.zeig(a, w.fahrt);
  assert.equal(w.knopf(a).textContent, 'Auf Strava posten');
});
test('Verbinden klappt nicht: Jeder Fall sagt, was zu tun ist, und nichts Fremdes kommt durch', async () => {
  const w = mitStrava(false);
  w.lege('config/main', { ...w.lies('config/main'), strava: { id: '12345' } });
  const alle = 'activity:write,activity:read_all',
    laeufe = [];
  for (const [suche, ablauf, soll] of [
    [`?state=s&error=access_denied`, null, /Du hast die Freigabe bei Strava abgebrochen/],
    [`?state=fremd&code=x&scope=${alle}`, null, /hat nicht auf diesem Gerät begonnen/],
    ['?state=s&code=x&scope=read,activity:write', null, /fehlte ein Häkchen/],
    [`?state=s&code=x&scope=${alle}`, null, /fehlt der Ablauf \.github\/workflows\/strava\.yml/],
    [
      `?state=s&code=x&scope=${alle}`,
      async (e, d) => d === 'strava.yml' && w.lege('meta/strava', { um: '2027-03-10T18:00:00Z', meldung: 'Der Code ist abgelaufen.' }),
      /Der Code ist abgelaufen\./
    ]
  ]) {
    const a = await online(w, new Map([['training.strava', 's']]), ablauf && (async (...x) => (laeufe.push(x), ablauf(...x))), suche);
    await bis(() => a.$('#strava') && soll.test(a.text('#strava')), String(soll));
    assert.doesNotMatch(a.text('#strava .head'), /verbunden/);
    a.zu();
  }
  assert.equal(laeufe.filter(x => x[1] === 'strava.yml').length, 1);
});
