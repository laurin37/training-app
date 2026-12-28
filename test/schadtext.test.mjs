// Kein Feld der Daten darf als HTML in der Oberfläche landen. Namen und Notizen kommen zum Teil von außen (Intervals.icu, Geräte),
// und mit eingeschleustem HTML wäre der Zugangsschlüssel in Gefahr. Der Test setzt der Reihe nach in jedes Feld einen Schadtext ein
// und öffnet alles, was dieses Feld zeigen könnte.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { D, Ordner } from '../scripts/lib/daten.mjs';
import { beispiel } from './beispiel.mjs';
import { oeffne, warte } from './dom.mjs';

const HEUTE = '2027-03-10',
  GIFT = '"\'><b data-gift="1">x</b>';
let app, plan, fahrt, kraft;
before(async () => {
  const dir = beispiel({ t: HEUTE }),
    o = new Ordner(dir),
    letzte = s => o.acts().findLast(a => a.sport === s),
    neu = (s, id, x) => o.schreib(s, id, { ...(o[s].get(id) || {}), ...x });
  plan = o.plaene().find(p => p.sport === 'ride' && p.date > HEUTE);
  fahrt = letzte('ride');
  kraft = letzte('gym');
  // Beispieldaten um alles ergänzen, was die App sonst noch anzeigen kann
  neu('plan', plan.id, { alt: [{ t: 'Ersatz', code: plan.code, in: 1 }], cond: 'Bedingung', feel: 'Gefühl', was: HEUTE });
  neu('plan', HEUTE + '-ride', { cond: 'Bedingung' });
  neu('plan', HEUTE + '-gym', { date: HEUTE, sport: 'gym', type: 'uk', title: 'Unterkörper 2', dur: 3300 });
  neu('plan', HEUTE + '-swim', { date: HEUTE, sport: 'swim', type: 'schwimm', title: 'Technik', status: 'skipped' });
  neu('plan', '2027-03-09-swim', {
    date: '2027-03-09',
    sport: 'swim',
    type: 'schwimm',
    title: 'Technik',
    status: 'skipped',
    why: 'Erkältung'
  });
  for (let i = 0; i < 6; i++)
    neu('act', 'l' + i, {
      ...{ date: D.add(HEUTE, -5 * i - 2), start: '09:00', sport: i % 2 ? 'run' : 'swim', type: 'Run', name: 'Lauf', sec: 2400, km: 5 },
      ...{ txt: 'ohne Schmerzen, 5,5 km', hr: 140, hrMax: 160, tss: 30, est: 1, cad: 84, hm: 20, temp: 11, src: 'ich' }
    });
  neu('act', 'l6', { ...o.act.get('l1'), date: HEUTE }); // heute und ungeplant
  neu('insight', 'n1', { art: 'gut', titel: 'Titel', text: 'Text', folge: 'Folge', sicher: 'sicher', beleg: 'Beleg', pos: 1 });
  neu('coach', HEUTE + '-stand', { art: 'stand', date: HEUTE, titel: 'Stand', text: 'Hinweis' });
  neu('coach', '2027-02-01-stand', { art: 'stand', date: '2027-02-01', titel: 'Alt', text: 'Alt' });
  neu('block', 'b1', { sum: 'Rückblick' });
  neu('event', 'alt', { name: 'Rennen', date: '2027-02-20', prio: 'B', dist: '50 km', goal: 'x', res: 'Dritter', info: 'Info', done: 1 });
  neu('event', 'lauf', { name: 'Lauf', bis: 'zum Lauf', date: '2027-04-20', prio: 'A', dist: '10 km', goal: 'x', info: 'Info', tent: 1 });
  neu('event', 'termin', { name: 'Termin', date: HEUTE, kind: 'termin', dist: 'Ort', info: 'Info' });
  neu('day', HEUTE, { date: HEUTE, legs: 2, sleep: 7.5, stomach: 1, gh: 50, felt: 1, note: 'Notiz', krank: 1, weh: 1, wo: 'Knöchel' });
  neu('config', 'main', { kgHist: [{ from: '2027-02-01', kg: 73, fett: 18, src: 'icu' }, { from: '2027-03-01', kg: 72, fett: 17, src: 'icu' }] }); // prettier-ignore
  neu('event', 'marke', { name: 'Entscheidung', date: '2027-05-31', kind: 'marke', bereich: 'run', info: 'Info', lauf: [4, 3, 30] });
  // Für Strava: eine Einheit ist dort, bei der anderen hat es nicht geklappt. Der Hinweis steht nur einen Tag lang da
  const um = new Date().toISOString();
  neu('config', 'main', { strava: { id: '12345', ohne: ['form'], wer: 'follower' } });
  neu('meta', 'strava', { seit: um, um, meldung: 'Meldung' });
  neu('post', fahrt.id, { name: 'Titel', text: 'Text', wer: 'ich', um, fertig: um, sid: '123', hinweis: 'Hinweis' });
  neu('post', kraft.id, { name: 'Titel', text: 'Text', wer: '', um, fertig: um, uid: '5', grund: 'Grund' });
  neu('meta', 'status', {
    ...{ verbunden: true, meldung: 'Meldung', einheitenMsg: 'Einheiten', gewichtMsg: 'Gewicht', geraete: 'MyWhoosh', ftp: [231, 241] },
    nurStrava: ['2027-03-09'],
    vermisst: { [fahrt.id]: '2026-01-01T10:00Z' },
    einheiten: { [plan.id]: { icu: '1', hash: 'x', stand: 'Fehler', hinweis: 'WAHOO: Hinweis', datum: plan.date } }
  });
  app = await oeffne({ dir, heute: HEUTE });
});
after(() => app.zu());

/* ---------- Felder ---------- */
const FREI = ['einheiten', 'vermisst', 'best']; // Objekte, deren Schlüssel selbst Daten sind
// Alle Wege zu Einzelwerten, Listen von Objekten zusammengefasst: iv.*.3, weeks.*.t
function wege(x, bisher = [], alle = new Map()) {
  for (const [k, v] of Object.entries(x)) {
    const sammeln = Array.isArray(x) ? typeof x[0] === 'object' || x.length > 12 : FREI.includes(bisher.at(-1)),
      weg = [...bisher, sammeln ? '*' : k];
    if (v && typeof v === 'object') wege(v, weg, alle);
    else alle.set(weg.join('.'), weg);
  }
  return alle;
}
function vergifte(x, [k, ...rest]) {
  for (const n of k === '*' ? Object.keys(x || {}) : [k]) {
    if (!x || typeof x !== 'object' || !(n in x)) continue;
    if (rest.length) vergifte(x[n], rest);
    else x[n] = (typeof x[n] === 'string' ? x[n] : '') + GIFT;
  }
}
const felder = s => {
  const m = new Map();
  for (const x of s === 'config' ? [app.S.cfg] : app.S[s].values()) for (const [k, w] of wege(x)) if (k !== 'id') m.set(k, w);
  return [...m.values()];
};

/* ---------- Ansichten ---------- */
const tag = date => app.T.go({ view: 'kalender', mode: 'tag', date }),
  einheit = (id, puls = null) => app.T.go({ view: 'kalender', mode: 'tag', einheit: id, puls }),
  kalender = mode => app.T.go({ view: 'kalender', mode, date: HEUTE }),
  fortschritt = sport => app.T.go({ view: 'fortschritt', sport, range: 'all', auf: {} }),
  // mit allen Themen aufgeklappt
  analyse = sport => app.T.go({ view: 'fortschritt', sport, range: '12w', auf: new Proxy({}, { get: () => true }) });
const ZEIGE = {
  start: () => app.T.go({ view: 'start', saison: 'fit' }),
  startftp: () => app.T.go({ view: 'start', saison: 'ftp' }),
  woche: () => kalender('woche'),
  monat: () => kalender('monat'),
  heute: () => tag(HEUTE),
  fahrt: () => einheit(fahrt.id),
  puls: async () => {
    einheit(fahrt.id, fahrt.id);
    await warte(1); // der Verlauf lädt nach
  },
  kraft: () => einheit(kraft.id),
  krafttag: () => tag(kraft.date),
  lauf: () => tag('2027-03-08'),
  geplant: () => einheit(plan.id),
  ausgefallen: () => tag('2027-03-09'),
  alle: () => fortschritt('alle'),
  gewicht: () => app.T.go({ view: 'fortschritt', sport: 'alle', range: 'all', auf: { 'alle-gewicht': true } }),
  rad: () => fortschritt('ride'),
  gym: () => fortschritt('gym'),
  laufen: () => fortschritt('run'),
  schwimmen: () => fortschritt('swim'),
  analyse: () => analyse('alle'),
  anaRad: () => analyse('ride'),
  anaKraft: () => analyse('gym'),
  anaLauf: () => analyse('run'),
  anaSchwimm: () => analyse('swim'),
  daten: () => app.T.go({ view: 'einstellungen' }),
  bearbeiten: () => app.T.editDlg(plan.id),
  eintrag: () => app.T.logDlg({ a: app.T.acts().find(a => a.id === kraft.id), d: HEUTE }),
  gemacht: () => app.T.logDlg({ p: app.T.plans().find(p => p.sport === 'gym' && p.date > HEUTE), d: HEUTE }),
  verschieben: () => app.T.moveDlg(plan.id),
  termin: () => app.T.terminDlg('alt'),
  ftptest: () => app.T.testDlg(app.T.acts().find(a => a.best)),
  posten: () => app.T.postDlg(fahrt.id),
  postenKraft: () => app.T.postDlg(kraft.id),
  // Krafttraining: Übersicht, Plan mit seinen Fenstern und ein laufendes Training
  plan: () => app.T.go({ view: 'plan' }),
  trainings: () => app.T.go({ view: 'kraft' }),
  trainingsplan: () => app.T.go({ view: 'kraftplan', gp: GP }),
  planname: () => app.T.ACT.gname(knopf({ p: GP })),
  planneu: () => app.T.ACT.gneu(knopf({})),
  planTraining: () => app.T.ACT.gtag(knopf({ i: 1 })),
  planUebung: () => app.T.ACT.gueb(knopf({ i: 1, e: 1 })),
  laeuft: () => training(),
  laeuftLeiste: () => training(() => app.T.go({ view: 'einstellungen' })),
  laeuftMehr: () => training(() => app.T.ACT.tmehr(knopf({ d: 0 }))),
  laeuftTausch: () => training(() => app.T.ACT.ttausch(knopf({ d: 0 }))),
  laeuftEnde: () => training(() => app.T.ACT.tende()),
  laeuftFrei: () => training(null, { id: '2027-03-12-gym' })
};
const GP = 'zweier-split',
  knopf = dataset => ({ dataset }),
  // Beginnt ein Training, hakt den ersten Satz ab und öffnet, was f aufmacht. Geprüft wird, solange es läuft
  training = (f, wahl = { p: GP, t: app.T.gymPlans().find(p => p.id === GP).tage[1].id }) => {
    app.T.ACT.gstart(knopf(wahl));
    if (wahl.p) app.klick('[data-a="tsatz"]');
    if (f) f();
    const gift = !!app.$('[data-gift]');
    app.T.ACT.tweg();
    return gift;
  };
const TAGE = ['heute', 'fahrt', 'kraft', 'krafttag', 'lauf', 'geplant', 'ausgefallen'],
  LAEUFT = ['laeuft', 'laeuftLeiste', 'laeuftMehr', 'laeuftTausch', 'laeuftEnde'],
  WO = {
    act: [
      'start',
      'plan',
      'woche',
      'monat',
      ...TAGE,
      'puls',
      'alle',
      'rad',
      'gym',
      'laufen',
      'schwimmen',
      'eintrag',
      'gemacht',
      'ftptest',
      'trainings',
      'posten',
      'postenKraft'
    ],
    plan: [
      'start',
      'plan',
      'woche',
      'monat',
      ...TAGE,
      'alle',
      'rad',
      'bearbeiten',
      'eintrag',
      'gemacht',
      'verschieben',
      'trainings',
      'laeuftFrei',
      'posten'
    ],
    gym: [
      ...['start', 'plan', 'heute', 'kraft', 'gym', 'trainings', 'trainingsplan', 'planname', 'planTraining', 'planUebung', 'postenKraft'],
      ...LAEUFT
    ],
    config: ['start', 'startftp', 'plan', 'geplant', 'fahrt', 'alle', 'gewicht', 'rad', 'daten', 'ftptest', 'posten'],
    day: ['start', 'heute', 'krafttag', 'fahrt', 'alle', 'rad'],
    block: ['start', 'plan', 'woche', 'monat', 'geplant'],
    event: ['start', 'startftp', 'plan', 'termin', 'woche', 'monat', 'alle', 'rad', 'laufen'],
    test: ['start', 'startftp', 'alle', 'rad', 'daten'],
    insight: ['analyse'],
    coach: ['start', 'plan', 'heute'],
    post: ['fahrt', 'kraft', 'posten', 'postenKraft'],
    meta: ['start', 'geplant', 'fahrt', 'daten']
  };

// Vergiftet diese Felder in allen Einträgen einer Sammlung, öffnet die Ansichten und liefert, wo der Schadtext zu HTML wurde
async function suche(sammlung, liste, wo) {
  const { S } = app,
    funde = [],
    k = sammlung === 'config' ? 'cfg' : sammlung,
    alt = S[k],
    gift = x => {
      const y = structuredClone(x);
      for (const w of liste) vergifte(y, w);
      return y;
    };
  S[k] = k === 'cfg' ? gift(alt) : new Map([...alt].map(([id, x]) => [id, gift(x)]));
  S.v++;
  for (const v of wo) {
    const gift = await ZEIGE[v]();
    if (gift === true || app.$('[data-gift]')) funde.push(`${sammlung}: ${liste.map(w => w.join('.')).join(', ')} in „${v}“`);
  }
  S[k] = alt;
  S.v++;
  return funde;
}

test('Der Schadtext würde auffallen', async () => {
  const haupt = app.$('#main');
  haupt.innerHTML = `<p title="${GIFT}">`;
  assert.ok(app.$('[data-gift]'));
  haupt.innerHTML = `<p title="${app.T.esc(GIFT)}">${app.T.esc(GIFT)}</p>`;
  assert.equal(app.$('[data-gift]'), null);
  assert.ok(felder('act').length > 40 && felder('config').length > 20, 'es gibt genug Felder zu prüfen');
});
for (const s of Object.keys(WO))
  test(`Kein Feld aus ${s}/ wird zu HTML`, async () => {
    const funde = [];
    // Alle Themen aufgeklappt rechnet lange, dafür reicht ein Durchgang mit allen Feldern zugleich
    for (const l of s === 'insight' ? [felder(s)] : felder(s).map(w => [w])) funde.push(...(await suche(s, l, WO[s])));
    assert.deepEqual(funde, []);
  });
test('Auch im Trainingsplan und im laufenden Training steht der Verlauf nur als Text', async () => {
  const kraftfelder = felder('act').filter(w =>
      ['name', 'date', 'start', 'ex', 'k', 'rir', 'gt', 'gp', 'art', 'sets', 'vol'].includes(w[0])
    ),
    funde = [];
  assert.ok(kraftfelder.length > 10);
  for (const w of kraftfelder) funde.push(...(await suche('act', [w], ['trainingsplan', 'planneu', 'planUebung', ...LAEUFT])));
  assert.deepEqual(funde, []);
});
test('Auch die aufgeklappten Themen zeigen Texte nur als Text', async () => {
  const texte = ['name', 'title', 'txt', 'note', 'goal', 'sum', 'titel', 'text', 'start', 'type'],
    funde = [];
  for (const s of ['act', 'plan', 'day', 'block'])
    funde.push(
      ...(await suche(
        s,
        felder(s).filter(w => texte.includes(w.at(-1))),
        ['analyse', 'anaRad', 'anaKraft', 'anaLauf', 'anaSchwimm']
      ))
    );
  const uebungen = felder('act').filter(w => w[0] === 'ex');
  assert.ok(uebungen.length);
  for (const w of uebungen) funde.push(...(await suche('act', [w], ['anaKraft'])));
  funde.push(...(await suche('meta', felder('meta'), ['analyse']))); // steht dort unter „Das fällt auf“
  assert.deepEqual(funde, []);
});
