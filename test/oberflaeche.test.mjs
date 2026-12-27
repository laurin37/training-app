// Die ganze App, geöffnet in einem kleinen Browser-Ersatz (dom.mjs): Eingaben mehrerer Geräte, Tageswechsel, Formulare
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { D } from '../scripts/lib/daten.mjs';
import { bis, warte } from './dom.mjs';
import { HEUTE, welt } from './welt.mjs';

const ohneZeit = o => {
  delete o.at;
  return o;
};

/* ---------- Tages-Check ---------- */
test('Tages-Check auf zwei Geräten: ein veraltetes Formular löscht nichts', async () => {
  const w = welt(),
    pc = await w.oeffne();
  pc.$('#nt-' + HEUTE).focus(); // am Rechner offen, Cursor in der Notiz: Das Formular bleibt auf dem alten Stand stehen
  const handy = await w.oeffne();
  handy.tippe('#sl-' + HEUTE, '7,5');
  handy.tippe('#gh-' + HEUTE, '60');
  handy.klick(`input[name="legs-${HEUTE}"][value="2"]`);
  await handy.fertig();
  assert.equal(pc.$('#sl-' + HEUTE).value, '');
  pc.tippe('#nt-' + HEUTE, 'müde');
  pc.klick(`input[name="stomach-${HEUTE}"][value="0"]`);
  await pc.fertig();
  assert.deepEqual(ohneZeit(w.lies('day/' + HEUTE)), { date: HEUTE, sleep: 7.5, gh: 60, legs: 2, note: 'müde', stomach: 0 });
  assert.equal(pc.$('#sl-' + HEUTE).value, '7,5', 'danach steht auch am Rechner alles');
});

test('Tages-Check: Feld leeren löscht genau dieses Feld', async () => {
  const w = welt(),
    a = await w.oeffne();
  a.tippe('#sl-' + HEUTE, '7');
  a.tippe('#nt-' + HEUTE, 'gut');
  a.tippe('#nt-' + HEUTE, '');
  await a.fertig();
  assert.deepEqual(ohneZeit(w.lies('day/' + HEUTE)), { date: HEUTE, sleep: 7 });
});

test('Zahlen mit Komma oder Punkt, Unmögliches wird nicht gespeichert und erklärt', async () => {
  const w = welt(),
    a = await w.oeffne(),
    feld = () => a.$('#sl-' + HEUTE),
    hinweis = () => feld().nextElementSibling.textContent;
  for (const [text, wert] of [
    ['7,5', 7.5],
    ['7.5', 7.5],
    ['8', 8],
    ['0', 0]
  ]) {
    a.tippe(feld(), text);
    assert.equal(a.S.day.get(HEUTE).sleep, wert, text);
  }
  for (const text of ['75', '7:30', 'acht', '7,5h', '-3']) {
    a.tippe(feld(), text);
    assert.equal(a.S.day.get(HEUTE).sleep, undefined, text);
    assert.match(hinweis(), /Nicht gespeichert\. Hier passt eine Zahl von 0 bis 14\./, text);
    assert.equal(feld().getAttribute('aria-invalid'), 'true');
  }
  a.tippe(feld(), '7,5');
  assert.equal(hinweis(), '');
  assert.equal(feld().getAttribute('aria-invalid'), 'false');
  // type="number" verschluckt in englisch eingestellten Browsern das Komma: aus 7,5 wird 75
  for (const v of ['start', 'kalender', 'einstellungen']) {
    a.T.go({ view: v });
    assert.equal(a.$$('input[type="number"]').length, 0, v);
  }
});

/* ---------- Übersicht ---------- */
const HEUTIG = `plan/${HEUTE}-ride`, // die Einheit, die in den Beispieldaten heute ansteht
  GANZ = ['legs', 'sleep', 'gh', 'stomach', 'felt', 'krank', 'weh', 'wo', 'note'],
  KURZ = ['legs', 'sleep'],
  gefragt = a => [...new Set(a.$$('.heute [data-k]').map(x => x.dataset.k))],
  ansicht = a => [a.T.ui.view, a.T.ui.mode, a.T.ui.date];

test('Symbol und Name oben links führen zur Übersicht, nur bei der Anmeldung nicht', async () => {
  const a = await welt().oeffne();
  for (const ziel of ['.brand img', '.brand span']) {
    a.T.go({ view: 'kalender', mode: 'tag', date: '2027-03-08' });
    assert.equal(a.$('.heute'), null);
    a.klick(ziel);
    assert.equal(a.T.ui.view, 'start', ziel);
    assert.ok(a.$('.heute'), ziel);
  }
  assert.equal(a.$('.brand').disabled, false);
  a.S.state = 'login';
  a.T.go({});
  assert.equal(a.$('.brand').disabled, true, 'sonst wäre ein halb eingegebener Zugangsschlüssel weg');
});

test('Übersicht am Trainingstag: Einheit und ganzer Tages-Check in einem Block', async () => {
  const w = welt();
  w.lege(HEUTIG, { ...w.lies(HEUTIG), cond: 'Nur mit frischen Beinen' });
  const a = await w.oeffne();
  assert.match(a.text('.heute'), /Heute.*Mittwoch, 10\. März.*Grundlage 1:15.*Nur mit frischen Beinen.*Verpflegung.*Tages-Check/);
  assert.deepEqual(gefragt(a), GANZ);
  assert.equal(a.$$('[data-check]').length, 1);
  a.klick('.heute .zu');
  assert.equal(a.T.ui.einheit, HEUTIG.slice(5));
  a.T.go({ view: 'start' });
  a.klick('.heute [data-a="day"]');
  assert.deepEqual(ansicht(a), ['kalender', 'tag', HEUTE]);
});

test('Übersicht ohne Einheit: kleiner Block, nur Beine und Schlaf, alles andere im Check bleibt', async () => {
  const w = welt();
  w.weg(HEUTIG);
  w.lege('day/' + HEUTE, { date: HEUTE, note: 'müde', gh: 60, felt: 0 });
  const a = await w.oeffne();
  assert.match(a.text('.heute'), /Frei, nichts geplant\./);
  assert.deepEqual(gefragt(a), KURZ);
  a.klick(`input[name="legs-${HEUTE}"][value="2"]`);
  a.tippe('#sl-' + HEUTE, '7,5');
  await a.fertig();
  assert.deepEqual(ohneZeit(w.lies('day/' + HEUTE)), { date: HEUTE, note: 'müde', gh: 60, felt: 0, legs: 2, sleep: 7.5 });
});

const LAUF = { date: HEUTE, start: '07:00', sport: 'run', type: 'Run', name: 'Lauf am Morgen', sec: 1800, km: 5.5, tss: 30 };
for (const [name, plan, mehr, text, felder] of [
  ['Ruhetag', { type: 'ruhe', title: 'Ruhetag', struct: 'Spaziergang' }, {}, /Ruhetag: Spaziergang/, KURZ],
  ['Ruhetag ohne Titel', { type: 'ruhe', title: undefined, struct: undefined }, {}, /Zum TagRuhetag\s?Beine/, KURZ],
  ['ausgefallene Einheit', { status: 'skipped' }, {}, /Fällt aus: Grundlage 1:15/, KURZ],
  ['nur eine Alltagsfahrt', null, { 'act/w1': { ...LAUF, sport: 'ride', cm: 1 } }, /Frei, nichts geplant\./, KURZ],
  ['Termin', null, { 'event/t1': { date: HEUTE, name: 'Radservice', kind: 'termin' } }, /Radservice/, KURZ],
  ['Rennen', null, { 'event/r1': { date: HEUTE, name: 'Stadtrennen', prio: 'B' } }, /Stadtrennen/, GANZ],
  ['ungeplante Einheit', null, { 'act/l1': LAUF }, /Lauf am Morgen\s?ungeplant · 30 min · 30 TSS · 5,5 km/, GANZ]
])
  test(`Übersicht, heute ${name}: ${felder === KURZ ? 'kurzer' : 'ganzer'} Tages-Check`, async () => {
    const w = welt();
    if (plan) w.lege(HEUTIG, { ...w.lies(HEUTIG), ...plan });
    else w.weg(HEUTIG);
    for (const [p, o] of Object.entries(mehr)) w.lege(p, o);
    const a = await w.oeffne();
    assert.match(a.text('.heute'), text);
    assert.deepEqual(gefragt(a), felder);
    assert.equal(a.$('.heute').classList.contains('klein'), felder === KURZ);
  });

test('Übersicht: die letzten drei und die nächsten drei Einheiten', async () => {
  const w = welt(),
    // „Wann: Titel“ je Karte, i = 0 Zuletzt, 1 Als Nächstes
    karten = (a, i) =>
      a
        .$$('.paar > div')
        [i].querySelectorAll('.ses')
        .map(x => `${x.querySelector('.w').textContent}: ${x.querySelector('.t').textContent}`),
    a = await w.oeffne();
  assert.deepEqual(karten(a, 0), ['Gestern: VO2max 5 × 4 min', 'Mo 8.3.: Oberkörper 1', 'So 7.3.: Grundlage 1:15']);
  assert.deepEqual(karten(a, 1), ['Morgen: Sweet Spot 3 × 15 min', 'Fr 12.3.: Unterkörper 1', 'Sa 13.3.: Lange Fahrt 2:30']);
  // Ungeplantes zählt mit. Alltagsfahrten, Verpasstes, Ruhetage und Ausgefallenes nicht
  const gestern = { ...LAUF, date: '2027-03-09' };
  w.lege('act/l1', { ...gestern, start: '19:00', name: 'Lauf am Abend' });
  w.lege('act/w1', { ...gestern, start: '20:00', name: 'Zum Bahnhof', sport: 'ride', cm: 1 });
  w.lege('plan/2027-03-09-swim', { date: '2027-03-09', sport: 'swim', type: 'schwimm', title: 'Verpasst', dur: 1800 });
  w.lege('plan/2027-03-11-ride', { ...w.lies('plan/2027-03-11-ride'), type: 'ruhe' });
  w.lege('plan/2027-03-12-gym', { ...w.lies('plan/2027-03-12-gym'), status: 'skipped' });
  const b = await w.oeffne();
  assert.deepEqual(karten(b, 0), ['Gestern: Lauf am Abend', 'Gestern: VO2max 5 × 4 min', 'Mo 8.3.: Oberkörper 1']);
  assert.deepEqual(karten(b, 1), ['Sa 13.3.: Lange Fahrt 2:30', 'So 14.3.: Grundlage 1:15', 'Mo 15.3.: Oberkörper 2']);
  b.klick('.paar .ses');
  assert.deepEqual(ansicht(b), ['kalender', 'tag', '2027-03-09']);
});

test('Übersicht ganz am Anfang: ohne Einheiten und ohne Plan', async () => {
  const w = welt();
  for (const p of Object.keys(w.inhalt())) if (/^(act|plan|trace|day)\//.test(p)) w.weg(p);
  const a = await w.oeffne();
  assert.match(a.text('.paar'), /Zuletzt\s?Noch keine Einheit\..*Als Nächstes\s?Nichts geplant\./);
});

test('Übersicht: Kennzahl führt zum Diagramm, die Woche zum Tag', async () => {
  const a = await welt().oeffne();
  assert.equal(a.$$('.wbar button').length, 7);
  assert.match(a.$('.wbar .heut').getAttribute('aria-label'), /^Mi 10\.3\.: .*geplant$/);
  // Heute in der Mitte, drei Tage davor und danach
  assert.deepEqual(
    a.$$('.wbar button').map(b => b.dataset.d),
    ['07', '08', '09', '10', '11', '12', '13'].map(d => '2027-03-' + d)
  );
  assert.equal(a.$$('.kz svg').length, 4);
  for (const [z, sport] of [
    ['c-fit', 'alle'],
    ['c-form', 'alle'],
    ['c-ftp', 'ride'],
    ['c-vol', 'ride']
  ]) {
    a.T.go({ view: 'start' });
    a.klick(`.kz[data-z="${z}"]`);
    assert.deepEqual([a.T.ui.view, a.T.ui.sport], ['fortschritt', sport]);
    assert.ok(a.$('#' + z), z);
  }
});

/* ---------- Trainingsplan ---------- */
test('Plan: Phasen, Wochen mit Einheiten, Termine, Kraftplan, Zonen und Regeln auf einer Seite', async () => {
  const w = welt();
  w.lege('coach/stand', { art: 'stand', date: HEUTE, titel: 'Ruhig anfangen', text: 'Erst locker.' });
  const a = await w.oeffne(),
    B = a.T.blocks(),
    jetzt = B.findIndex(b => b.from <= HEUTE && HEUTE <= b.to),
    karten = () => a.$$('.ph'),
    gewaehlt = () => karten().findIndex(k => k.getAttribute('aria-pressed') === 'true');
  assert.equal(karten().length, 0, 'auf der Übersicht stehen sie nicht mehr');
  a.klick('.band [data-v="plan"]');
  assert.equal(a.T.ui.view, 'plan');
  assert.equal(karten().length, B.length);
  assert.equal(gewaehlt(), jetzt);
  assert.equal(karten()[jetzt].getAttribute('aria-current'), 'step');
  assert.ok(a.text('#phinfo').includes(B[jetzt].goal));
  assert.match(
    a.text(),
    /Ruhig anfangen.*Rennen und Termine.*Frühjahrsrennen.*Kraftplan.*Zweier-Split.*Unterkörper 1.*Zonen.*Grundlage.*Regeln.*Ampel vor/
  );
  // Offen ist nur die laufende Woche
  const auf = a.$$('details.pwo').filter(x => x.open);
  assert.equal(auf.length, 1);
  assert.match(auf[0].textContent, /8\.3\. – 14\.3\.diese Woche.*Rad .* von .*2 von 7 Einheiten/);
  assert.equal(auf[0].querySelectorAll('.ses').length, 7);
  // Andere Phase ohne Einheiten: dort steht nur ihr Ziel
  w.lege('block/spaet', { n: 98, name: 'Später', from: '2027-08-02', to: '2027-08-15', weeks: [{ from: '2027-08-02', h: 9, t: 'Berge' }] });
  // Eine Woche ohne Datum und ein Tippfehler im Jahr halten die Seite nicht auf
  w.lege('block/kaputt', { n: 99, name: 'Kaputt', from: '2028-01-03', to: '9999-01-09', weeks: [{ h: 5 }] });
  const b = await w.oeffne();
  b.T.go({ view: 'plan' });
  b.klick('[data-a="phase"][data-id="spaet"]');
  assert.match(b.text('.wochen'), /2\.8\. – 8\.8\.\s?Berge\s?etwa 9 h Rad\s?noch offen/);
  assert.equal(b.$$('details.pwo').length, 0);
  b.klick('[data-a="phase"][data-id="kaputt"]');
  assert.match(b.text('#phinfo'), /^Kaputt/);
  b.klick('nav.tabs [data-v="plan"]');
  assert.match(b.text('#phinfo'), new RegExp('^' + B[jetzt].name), 'die Leiste führt wieder zur laufenden Phase');
});

test('Plan am Sonntag nach der letzten Einheit: die nächste Woche ist offen', async () => {
  const w = welt();
  w.lege('plan/2027-03-14-ride', { ...w.lies('plan/2027-03-14-ride'), status: 'skipped' });
  const a = await w.oeffne({ heute: '2027-03-14' });
  a.T.go({ view: 'plan' });
  const auf = a.$$('details.pwo').filter(x => x.open);
  assert.equal(auf.length, 1);
  assert.match(auf[0].textContent, /^15\.3\. – 21\.3\./);
});

test('Plan ohne Phasen und ohne geplante Einheiten', async () => {
  const w = welt(),
    a = await w.oeffne(),
    leer = x => {
      x.S.v++;
      x.T.go({ view: 'plan' });
    };
  a.S.block = new Map();
  leer(a);
  assert.match(a.text(), /Nächste Wochen.*8\.3\. – 14\.3\./);
  assert.equal(a.$$('.ph').length, 0);
  a.S.plan = new Map();
  a.S.gym = new Map();
  a.S.event = new Map();
  leer(a);
  assert.match(a.text(), /Nichts geplant\..*Noch keiner angelegt/);
});

test('Tag und Einheit sind getrennt: der Tag zählt auf, die Einheit zeigt alles und führt zurück', async () => {
  const w = welt(),
    id = HEUTIG.slice(5);
  w.lege('act/l1', LAUF);
  const a = await w.oeffne();
  a.T.go({ view: 'kalender', mode: 'monat', date: HEUTE });
  a.klick(a.$$('.mc').find(z => z.dataset.drop === HEUTE));
  assert.equal(a.$('.unit'), null);
  assert.equal(a.$$('.tagl .ses').length, 2);
  assert.equal(a.$$('[data-check]').length, 1);
  a.klick('.tagl .run');
  assert.equal(a.T.ui.einheit, 'l1');
  assert.equal(a.$$('.unit').length, 1);
  assert.equal(a.$('[data-check]'), null);
  assert.match(a.text('.unit'), /^Lauf am Morgen/);
  a.klick('.band [data-a="day"]');
  assert.deepEqual([...ansicht(a), a.T.ui.einheit], ['kalender', 'tag', HEUTE, null]);
  a.klick('.tagl .ride');
  // Verschoben: dieselbe Einheit bleibt offen, zurück geht es zum neuen Tag
  a.T.moveTo(id, '2027-03-11');
  await a.fertig();
  assert.equal(a.T.ui.einheit, id);
  a.klick('.band [data-a="day"]');
  assert.deepEqual(ansicht(a), ['kalender', 'tag', '2027-03-11']);
  a.T.go({ view: 'kalender', mode: 'tag', einheit: 'gibt-es-nicht' });
  assert.deepEqual([...ansicht(a), a.T.ui.einheit], ['kalender', 'tag', '2027-03-11', null]);
});

test('Kalender: ein Klick irgendwo auf den Tag öffnet ihn, die Einheit darin sich selbst', async () => {
  const a = await welt().oeffne();
  for (const [mode, feld] of [
    ['woche', '.dayc'],
    ['monat', '.mc']
  ]) {
    const auf = () => a.T.go({ view: 'kalender', mode, date: HEUTE });
    auf();
    const n = a.$$(feld).length;
    assert.ok(n >= 7);
    for (let i = 0; i < n; i++) {
      auf();
      const z = a.$$(feld)[i],
        d = z.dataset.drop;
      a.klick(z);
      assert.deepEqual(ansicht(a), ['kalender', 'tag', d]);
    }
    auf();
    const e = a.$$('[data-drop] button').find(x => x.dataset.id),
      { id, d } = e.dataset,
      tag = a.T.ACT.day;
    let gewaehlt;
    a.T.ACT.day = b => {
      gewaehlt = b.dataset.id;
      tag(b);
    };
    a.klick(e);
    a.T.ACT.day = tag;
    assert.deepEqual([...ansicht(a), gewaehlt], ['kalender', 'tag', d, id]);
    assert.equal(a.T.ui.back, mode, 'zurück geht es in dieselbe Ansicht');
  }
});

// Alle Themen unter „Fortschritt“ aufgeklappt
const ALLE = new Proxy({}, { get: () => true });
test('Fortschritt: zuerst alle Sportarten, dann jede für sich, Vertiefung in Themen zum Aufklappen', async () => {
  const w = welt();
  for (const [i, txt] of [
    'ohne Schmerzen',
    'tut weh',
    'schmerzfrei',
    'Schmerzen',
    'ohne Schmerzen',
    'mit Schmerzen',
    'schmerzfrei'
  ].entries()) {
    const date = `2027-0${i < 3 ? 2 : 3}-0${i + 1}`;
    w.lege('act/lauf' + i, { ...LAUF, date, km: 4 + i / 2, txt });
    w.lege('act/schw' + i, { ...LAUF, date, sport: 'swim', type: 'Swim', name: 'Bahnen', km: 1 + i / 5 });
  }
  const a = await w.oeffne(),
    gewaehlt = () => a.$('[data-a="sport"][aria-pressed="true"]').textContent,
    sport = s => a.klick(`[data-a="sport"][data-s="${s}"]`),
    thema = id => a.klick(`[data-a="thema"][data-n="${id}"]`);
  a.T.go({ view: 'fortschritt' });
  assert.equal(gewaehlt(), 'Alle');
  for (const id of ['c-fit', 'c-form', 'c-std']) assert.ok(a.$(`#${id} svg`), id);
  assert.match(a.text(), /Rad \d+\s%, Kraft \d+\s%/);
  assert.equal(a.$('#c-tage'), null, 'zugeklappt steht nur die Überschrift da');
  for (const t of ['tage', 'koerper', 'einfluss']) thema('alle-' + t);
  for (const id of ['c-tage', 'c-beine', 'c-schlaf', 'a-zz']) assert.ok(a.$(`#${id} svg`), id);
  assert.match(a.text(), /geplanten Einheiten gemacht.*Trainingstage pro Woche.*Was hängt womit zusammen\?/);
  thema('alle-tage');
  assert.equal(a.$('#c-tage'), null);
  assert.ok(a.$('#c-beine'), 'die anderen bleiben offen');
  sport('ride');
  assert.equal(gewaehlt(), 'Rad');
  assert.ok(a.$('#c-vol svg') && a.$('#c-ftp svg') && a.$('#c-fitr svg'));
  assert.equal(a.$('#c-fit'), null, 'die Fitness aus allen Sportarten steht nur unter „Alle“');
  assert.match(a.text(), /Rad-Fitness \d+, Form .*Nur Radeinheiten/);
  sport('gym');
  assert.match(a.text(), /Bewegtes Gewicht pro Woche.*Übungen stärker geworden.*Sätze pro Woche je Muskelgruppe/);
  a.klick('.muskeln [data-a="guebung"]');
  assert.ok(a.$('.fig.wide h3').textContent.startsWith(a.T.ui.ex));
  thema('gym-wdh');
  assert.match(a.text(), /deiner Sätze mit .* Wiederholungen/);
  sport('run');
  assert.ok(a.$('#c-run svg') && a.$('#a-lp svg'));
  assert.match(a.text(), /Läufe ohne Schmerzen nach \d+ Tagen Pause, mit Schmerzen nach \d+.*Sicherheit/);
  thema('run-laeufe');
  assert.ok(a.$$('.themen td .lnk').length > 6);
  sport('swim');
  thema('swim-tempo');
  assert.ok(a.$('#c-sw svg') && a.$('#a-st svg'));
});

test('Fortschritt: ein Zeitraum für Verläufe und Vergleiche, nie länger als die Daten', async () => {
  const w = welt(),
    frueh = { sport: 'ride', name: 'Runde', start: '10:00', sec: 3600, tss: 40 };
  for (let i = 0; i < 12; i++) w.lege('act/alt' + i, { ...frueh, date: D.add(HEUTE, -238 + 7 * i) });
  const a = await w.oeffne(),
    wochen = r => {
      a.klick(`[data-a="range"][data-r="${r}"]`);
      return a.text('.legend').match(/(\d+) Wochen davor.*letzte \1 Wochen/)?.[1];
    };
  a.T.go({ view: 'fortschritt' });
  assert.deepEqual(['12w', '6m', 'all'].map(wochen), ['6', '13', '18']);
  assert.ok(a.$$('.kacheln li').length <= 4);
  for (let i = 0; i < 12; i++) w.weg('act/alt' + i);
  const b = await w.oeffne();
  b.T.go({ view: 'fortschritt', range: '6m' });
  assert.match(b.text('.legend'), /Wochen davor/, 'mit kurzem Verlauf bleiben die Kacheln');
});

test('Die alte Adresse der Analyse führt zum Fortschritt', async () => {
  const a = await welt().oeffne({ hash: '#analyse' });
  assert.equal(a.T.ui.view, 'fortschritt');
});

test('Fortschritt ohne Daten: jede Sportart sagt, was fehlt', async () => {
  const w = welt();
  for (const p of Object.keys(w.inhalt())) if (/^(act|plan|trace|day)\//.test(p)) w.weg(p);
  const a = await w.oeffne();
  for (const sport of ['alle', 'ride', 'gym', 'run', 'swim'])
    for (const auf of [{}, ALLE]) {
      a.T.go({ view: 'fortschritt', sport, auf });
      assert.ok(a.text().length > 60, sport);
      assert.doesNotMatch(a.text(), /undefined|NaN|Infinity|null|lässt sich gerade nicht/, sport);
    }
});

test('Fortschritt Rad: Themen, Diagramme gezeichnet, Farbtafel zeigt das gewählte Paar', async () => {
  const a = await welt().oeffne();
  a.T.go({ view: 'fortschritt', sport: 'ride' });
  assert.ok(a.$$('.kacheln li').length === 4);
  for (const k of a.$$('.kacheln li')) assert.ok(a.T.$('div svg', k), k.textContent);
  for (const [teil, sel] of [
    ['puls', '#a-pl svg'],
    ['einheiten', '#c-long svg'],
    ['block', '#a-block svg'],
    ['einfluss', '#a-zz svg']
  ]) {
    a.klick(`[data-a="thema"][data-n="ride-${teil}"]`);
    assert.ok(a.$(sel), teil);
  }
  a.klick('[data-a="paar"][data-x="t3"][data-y="legs"]');
  assert.deepEqual([a.T.ui.xk, a.T.ui.yk], ['t3', 'legs']);
  assert.equal(a.$('[data-a="paar"][aria-pressed="true"]').dataset.y, 'legs');
});

test('„Das fällt auf“ steht unter „Fortschritt“, nicht auf der Übersicht', async () => {
  const a = await welt().oeffne();
  assert.doesNotMatch(a.text(), /Das fällt auf/);
  a.T.go({ view: 'fortschritt' });
  assert.match(a.text(), /Das fällt auf.*fehlen Beine und Schlaf/);
});

/* ---------- Tageswechsel ---------- */
const MORGEN = D.add(HEUTE, 1);
for (const [name, handeln] of [
  ['Antippen im alten Formular', a => assert.equal(a.klick(`input[name="legs-${HEUTE}"][value="4"]`), false)],
  ['Tippen im alten Formular', a => assert.equal(a.tippe('#sl-' + HEUTE, '6', false), false)],
  [
    'Rückkehr zur App',
    a => {
      a.doc.melde('visibilitychange');
    }
  ]
])
  test(`Über Nacht offen, Cursor im Feld, dann ${name}: gestern bleibt, das Formular gehört zu heute`, async () => {
    const w = welt(),
      a = await w.oeffne();
    a.klick(`input[name="legs-${HEUTE}"][value="2"]`);
    a.tippe('#sl-' + HEUTE, '7,5');
    a.T.fakeToday = MORGEN;
    a.vorstellen(8 * 36e5); // acht Stunden später
    handeln(a);
    assert.ok(!a.$(`[data-check="${HEUTE}"]`), 'altes Formular ist weg');
    assert.ok(a.$(`[data-check="${MORGEN}"]`), 'neu gezeichnet');
    assert.equal(a.$('#sl-' + MORGEN).value, '');
    a.klick(`input[name="legs-${MORGEN}"][value="4"]`);
    a.tippe('#sl-' + MORGEN, '6');
    await a.fertig();
    assert.deepEqual(ohneZeit(w.lies('day/' + HEUTE)), { date: HEUTE, legs: 2, sleep: 7.5 });
    assert.deepEqual(ohneZeit(w.lies('day/' + MORGEN)), { date: MORGEN, legs: 4, sleep: 6 });
  });

test('Wer um Mitternacht gerade tippt, schreibt zu Ende', async () => {
  const w = welt(),
    a = await w.oeffne();
  a.tippe('#nt-' + HEUTE, 'müde');
  a.T.fakeToday = MORGEN;
  a.vorstellen(5000);
  assert.equal(a.tippe('#nt-' + HEUTE, ', aber zufrieden', false), true);
  await a.fertig();
  assert.equal(w.lies('day/' + HEUTE).note, 'müde, aber zufrieden');
  assert.equal(w.lies('day/' + MORGEN), null);
});

/* ---------- Einheit bearbeiten ---------- */
const PLAN = 'plan/2027-03-11-ride',
  bearbeiten = a => {
    a.T.editDlg('2027-03-11-ride');
    return a.$('#f-edit');
  };
test('Einheit bearbeiten: nur Geändertes zählt, was Claude inzwischen geändert hat, bleibt', async () => {
  const w = welt(),
    a = await w.oeffne(),
    alt = w.lies(PLAN),
    f = bearbeiten(a);
  const neu = { ...alt, title: 'Von Claude gekürzt', code: '- 30m 60% 90rpm', struct: 'Nur locker', status: 'offen', alt: [{ t: 'x' }] };
  w.lege(PLAN, neu);
  await a.fertig();
  a.$('#e-fuel').value = 'nur Wasser';
  f.melde('submit');
  await a.fertig();
  const jetzt = w.lies(PLAN);
  assert.equal(jetzt.fuel, 'nur Wasser');
  for (const k of ['title', 'code', 'struct', 'status', 'type', 'date']) assert.equal(jetzt[k], neu[k], k);
  assert.deepEqual(jetzt.alt, neu.alt);
  assert.equal(jetzt.dur, 1800, 'Dauer passt zum neuen Workout');
});

test('Einheit bearbeiten: eigene Änderungen kommen vollständig an, Rückgängig stellt alles wieder her', async () => {
  const w = welt(),
    a = await w.oeffne(),
    alt = w.lies(PLAN),
    f = bearbeiten(a),
    setze = (k, v) => (a.$('#e-' + k).value = v);
  setze('title', 'Neuer Titel');
  setze('date', '2027-03-12');
  setze('struct', '');
  setze('code', '- 45m 65% 88rpm');
  a.$('#e-key').checked = false;
  a.$('#e-in').checked = false;
  f.melde('submit');
  await a.fertig();
  const o = w.lies(PLAN);
  assert.deepEqual(
    {
      title: o.title,
      date: o.date,
      was: o.was,
      struct: o.struct,
      code: o.code,
      key: o.key,
      in: o.in,
      dur: o.dur,
      fuel: o.fuel,
      goal: o.goal
    },
    {
      title: 'Neuer Titel',
      date: '2027-03-12',
      was: '2027-03-11',
      struct: undefined,
      code: '- 45m 65% 88rpm',
      key: undefined,
      in: 0,
      dur: 2700,
      fuel: alt.fuel,
      goal: alt.goal
    }
  );
  a.klick(a.$('#toast').querySelector('button'));
  await a.fertig();
  assert.deepEqual(w.lies(PLAN), alt);
});

test('Einheit bearbeiten: Kraft ohne Workout-Text behält Dauer und Belastung, neue Dauer rechnet neu', async () => {
  const w = welt(),
    p = 'plan/2027-03-12-gym';
  w.lege(p, { ...w.lies(p), tss: 33, title: 'Beine' });
  const a = await w.oeffne();
  a.T.editDlg('2027-03-12-gym');
  a.$('#e-title').value = 'Beine schwer';
  a.$('#f-edit').melde('submit');
  await a.fertig();
  assert.deepEqual([w.lies(p).title, w.lies(p).dur, w.lies(p).tss, w.lies(p).type], ['Beine schwer', 3300, 33, 'uk']);
  a.T.editDlg('2027-03-12-gym');
  for (const x of ['1h30', '999999', '0', 'lang']) {
    a.$('#e-dur').value = x;
    a.$('#f-edit').melde('submit');
    await a.fertig();
    assert.equal(w.lies(p).dur, 3300, x);
    assert.match(a.text('#f-edit .falsch'), /^Nicht gespeichert\. Schreib die Dauer als h:mm/, x);
  }
  a.$('#e-dur').value = '1:10';
  a.$('#f-edit').melde('submit');
  await a.fertig();
  assert.deepEqual([w.lies(p).dur, w.lies(p).tss], [4200, undefined]);
});

test('Einheit bearbeiten: neu anlegen, und eine inzwischen gelöschte bleibt beim Speichern vollständig', async () => {
  const w = welt(),
    a = await w.oeffne();
  a.T.editDlg(null, '2027-03-13');
  a.$('#e-title').value = 'Ausfahrt';
  a.$('#e-dur').value = '2:00';
  a.$('#f-edit').melde('submit');
  await a.fertig();
  const neu = [...a.S.plan.values()].find(p => p.title === 'Ausfahrt');
  assert.deepEqual([neu.date, neu.sport, neu.type, neu.dur, neu.tss, neu.src, neu.in], ['2027-03-13', 'ride', 'ga', 7200, 100, 'ich', 1]);
  const alt = w.lies(PLAN),
    f = bearbeiten(a);
  a.S.plan.delete('2027-03-11-ride'); // Claude hat neu geplant
  a.$('#e-cond').value = 'nur bei trockener Straße';
  f.melde('submit');
  await a.fertig();
  const o = w.lies(PLAN);
  for (const k of ['title', 'code', 'fuel', 'goal', 'date', 'key']) assert.deepEqual(o[k], alt[k], k);
  assert.equal(o.cond, 'nur bei trockener Straße');
});

/* ---------- Eigene Werte und Tests ---------- */
test('Deine Werte: nur das geänderte Feld wird gespeichert, Unmögliches nicht', async () => {
  const w = welt(),
    a = await w.oeffne();
  a.T.go({ view: 'einstellungen' });
  a.$('#v-kg').focus(); // hält das Formular auf dem alten Stand
  w.lege('config/main', { ...w.lies('config/main'), lthr: 168 });
  a.T.ACT.sync();
  await warte(200);
  assert.equal(a.$('#v-lt').value, '172');
  a.tippe('#v-kg', '71,4');
  a.$('#f-cfg').melde('submit');
  await a.fertig();
  assert.deepEqual([w.lies('config/main').kg, w.lies('config/main').lthr], [71.4, 168]);
  a.tippe('#v-kg', '714');
  a.$('#f-cfg').melde('submit');
  assert.match(a.$('#v-kg').nextElementSibling.textContent, /von 40 bis 150/);
  await a.fertig();
  assert.equal(w.lies('config/main').kg, 71.4);
});

test('Zweiter Test am selben Tag: Rückgängig bringt den ersten zurück', async () => {
  const w = welt(),
    p = `test/${HEUTE}-ramp`,
    erster = { date: HEUTE, kind: 'ramp', best: 370, ftp: 235, cp: 247, note: 'Beine schwer' };
  w.lege(p, erster);
  const cfg = w.lies('config/main'),
    a = await w.oeffne();
  a.T.go({ view: 'einstellungen' });
  a.tippe('#t-best', '380');
  a.$('#f-test').melde('submit');
  await a.fertig();
  assert.deepEqual([w.lies(p).best, w.lies(p).ftp, w.lies(p).note], [380, 241, 'Beine schwer']);
  assert.equal(w.lies('config/main').ftpHist.at(-1).in, 241);
  a.klick(a.$('#toast').querySelector('button'));
  await warte(20); // schreibt Test und FTP nacheinander zurück
  await a.fertig();
  assert.deepEqual(w.lies(p), erster);
  assert.deepEqual(w.lies('config/main'), cfg);
});

const testEintragen = async (a, tag, watt) => {
  a.T.go({ view: 'einstellungen' });
  a.$('#t-date').value = tag;
  a.tippe('#t-best', watt);
  a.$('#f-test').melde('submit');
  await warte(20); // schreibt Test und FTP nacheinander
};
test('FTP-Tests auf zwei Geräten gleichzeitig: beide bleiben, Rückgängig nimmt nur den eigenen zurück', async () => {
  const w = welt(),
    vorher = w.lies('config/main'),
    a = await w.oeffne(),
    b = await w.oeffne(),
    [frueher, spaeter] = [D.add(HEUTE, -2), HEUTE],
    tage = () => w.lies('config/main').ftpHist.map(x => x.from),
    alt = vorher.ftpHist.map(x => x.from);
  await testEintragen(a, spaeter, '380');
  await testEintragen(b, frueher, '370');
  await a.fertig();
  await b.fertig();
  assert.deepEqual(tage(), [...alt, frueher, spaeter]);
  assert.ok(w.lies(`test/${frueher}-ramp`) && w.lies(`test/${spaeter}-ramp`));

  await a.fertig(); // kennt jetzt auch den Test vom anderen Gerät
  const cp = w.lies('config/main').cp;
  a.klick(a.$('#toast').querySelector('button'));
  await warte(20);
  await a.fertig();
  assert.deepEqual(tage(), [...alt, frueher]);
  assert.equal(w.lies('config/main').cp, cp); // stammt vom anderen Gerät
  assert.equal(w.lies(`test/${spaeter}-ramp`), null);

  await b.fertig();
  b.klick(b.$('#toast').querySelector('button'));
  await warte(20);
  await b.fertig();
  assert.deepEqual(w.lies('config/main').ftpHist, vorher.ftpHist);
  assert.equal(w.lies(`test/${frueher}-ramp`), null);
});

test('Einheit eintragen: Strecke mit Komma', async () => {
  const w = welt(),
    a = await w.oeffne(),
    setze = (k, v) => (a.$('#g-' + k).value = v);
  a.T.logDlg({ d: HEUTE });
  setze('sport', 'ride');
  setze('name', 'Ausfahrt');
  setze('dauer', '1:10');
  setze('km', '32,5 km');
  a.$('#f-log').melde('submit');
  assert.match(a.$('#g-out').textContent, /Strecke/);
  setze('km', '32,5');
  a.$('#f-log').melde('submit');
  await a.fertig();
  const o = [...a.S.act.values()].find(x => x.name === 'Ausfahrt');
  assert.deepEqual([o.km, o.sec, o.src], [32.5, 4200, 'ich']);
});

/* ---------- Sicherung ---------- */
const sichern = async a => {
  let text = '';
  a.T.host.save = async (name, t) => {
    assert.match(name, /^trainingszentrale-\d{4}-\d\d-\d\d\.json$/);
    text = t;
  };
  a.T.go({ view: 'einstellungen' });
  a.klick('[data-a="export"]');
  await bis(() => text, 'Sicherung');
  await warte(100);
  return text;
};
test('Sicherung: alles herunterladen und in ein leeres Repository einspielen', async () => {
  const w = welt(),
    alt = w.inhalt(),
    // Eine Einheit und ein Tages-Check liegen im Archiv
    [act] = Object.keys(alt).filter(p => p.startsWith('act/bsp')),
    [day] = Object.keys(alt).filter(p => p.startsWith('day/'));
  mkdirSync(join(w.dir, 'arch'));
  w.lege('arch/acts-2026', { items: [{ id: act.slice(4), ...alt[act] }] });
  w.lege('arch/days-2026', { items: [alt[day]] });
  w.weg(act);
  w.weg(day);
  const a = await w.oeffne(),
    text = await sichern(a);
  assert.match(
    a.text('#sich-out'),
    /^Heruntergeladen: \d+ geplante Einheiten, \d+ fertige Einheiten, \d+ Tages-Checks und alle Verläufe\.$/
  );
  assert.equal(JSON.parse(text).trace.length, Object.keys(alt).filter(p => p.startsWith('trace/')).length);

  // Ganz leer: Die Startseite bietet das Einspielen an
  const leer = mkdtempSync(join(tmpdir(), 'leer-'));
  mkdirSync(join(leer, 'plan'));
  writeFileSync(join(leer, 'plan', '2020-01-01-ruhe.json'), '{}\n');
  const n = welt(leer),
    b = await n.oeffne();
  assert.match(b.text(), /Hier ist noch kein Training/);
  assert.ok(b.$('[data-a="einspielen"]'));
  b.T.einspielDlg(text);
  b.$('#f-sich').melde('submit');
  await b.fertig();
  assert.equal(b.S.state, 'ok');
  const neu = n.inhalt();
  delete neu['plan/2020-01-01-ruhe'];
  assert.deepEqual(neu, alt);

  // Aus der Vorlage angelegt: Die eigenen Werte ersetzen die Beispielwerte
  const v = welt(join(import.meta.dirname, '../vorlage')),
    c = await v.oeffne();
  c.T.einspielDlg(text);
  assert.equal(c.$('input[name="config"]').checked, true);
  c.$('#f-sich').melde('submit');
  await c.fertig();
  assert.deepEqual(v.inhalt(), alt);
});
test('Sicherung einspielen ergänzt nur, was fehlt, und lässt alles andere in Ruhe', async () => {
  const w = welt(),
    a = await w.oeffne(),
    text = await sichern(a),
    alle = Object.keys(w.inhalt()),
    [act, act2] = alle.filter(p => p.startsWith('act/bsp')),
    [day, day2] = alle.filter(p => p.startsWith('day/')),
    [plan] = alle.filter(p => p.startsWith('plan/')),
    vorher = w.inhalt();
  a.T.einspielDlg(text);
  assert.match(a.text('#dlg'), /Hier fehlt nichts daraus/);
  assert.equal(a.$('#f-sich button'), null);
  a.T.$('#dlg').close();
  for (const p of [act, 'trace/' + act.slice(4), day, plan]) w.weg(p);
  w.lege(act2, { ...vorher[act2], name: 'Seitdem umbenannt' });
  w.lege(day2, { date: day2.slice(4), legs: 5 });
  w.lege('config/main', { ...vorher['config/main'], kg: 70 });
  await a.fertig();
  a.T.einspielDlg(text);
  assert.match(a.text('#dlg'), /1 geplante Einheit1 fertige Einheit1 Verlauf1 Tages-Check/);
  assert.equal(a.$('input[name="config"]').checked, false, 'eigene Werte nur auf Wunsch');
  a.$('input[name="plan"]').checked = false; // abgewählt
  a.$('#f-sich').melde('submit');
  await a.fertig();
  assert.match(a.text('#sich-out'), /^Eingespielt: 3 Einträge\./);
  const jetzt = w.inhalt(),
    soll = { ...vorher, [act2]: { ...vorher[act2], name: 'Seitdem umbenannt' }, [day2]: { date: day2.slice(4), legs: 5 } };
  delete soll[plan];
  soll['config/main'] = { ...vorher['config/main'], kg: 70 };
  assert.deepEqual(jetzt, soll);
});
test('Sicherung: fehlt etwas, steht es dabei, und Fremdes wird nicht eingespielt', async () => {
  const w = welt(),
    a = await w.oeffne(),
    n = readdirSync(join(w.dir, 'trace')).length;
  let i = 0;
  const holen = a.S.db.doc;
  a.S.db.doc = p => ({
    ...holen(p),
    get: async merken => {
      if (++i > 20) throw Object.assign(new Error('weg'), { code: 'offline' });
      return holen(p).get(merken);
    }
  });
  const text = await sichern(a),
    o = JSON.parse(text);
  assert.equal(o.trace.length, 20);
  assert.equal(o.fehlt.length, n - 20);
  assert.match(a.text('#sich-out'), new RegExp(`^Nicht vollständig: Es fehlt ${n - 20} Dateien, .*\\(trace/`));
  a.T.einspielDlg(text);
  assert.match(a.text('#dlg'), new RegExp(`Diese Sicherung war beim Herunterladen nicht vollständig, es fehlt ${n - 20} Dateien`));
  for (const t of ['kein JSON', '[]', '{"plan": 1}', 'null']) assert.equal(a.T.fehlend(t), null, t);
  a.T.einspielDlg('{"name": "etwas anderes"}');
  assert.match(a.text('#toast'), /keine Sicherung aus dieser App/);
  const boese = {
    plan: [{ id: '../config/main', date: HEUTE }, { id: '.github', date: HEUTE }, null, 'x'],
    act: [{ id: 'a/b' }, { id: 'neu' }]
  };
  a.T.einspielDlg(JSON.stringify(boese));
  assert.match(a.text('#dlg'), /3 Einträge haben einen unbrauchbaren Namen und bleiben draußen\.\s*1 fertige Einheit/);
  a.$('#f-sich').melde('submit');
  await a.fertig();
  assert.deepEqual(w.lies('act/neu'), {});
});
test('Sicherung einspielen auf einem Gerät, das Neueres noch nicht kennt: Neueres bleibt', async () => {
  const w = welt(),
    a = await w.oeffne(),
    o = JSON.parse(await sichern(a)),
    kaputt = o.act[0].id;
  o.day.push({ id: HEUTE, date: HEUTE, legs: 1, note: 'aus der Sicherung' }, { id: '2027-03-11', date: '2027-03-11', legs: 2 });
  a.welt.netz = false;
  w.lege('day/' + HEUTE, { date: HEUTE, legs: 4 }); // auf dem Handy eingetragen, hier noch unbekannt
  a.T.einspielDlg(JSON.stringify(o));
  assert.match(a.text('#dlg'), /2 Tages-Checks/);
  a.$('#f-sich').melde('submit');
  await warte(50);
  assert.equal(a.T.days().get(HEUTE).legs, 1);
  // Wer den Eintrag danach selbst ändert, meint es so
  a.T.put('day', '2027-03-11', { date: '2027-03-11', legs: 5 });
  w.lege('day/2027-03-11', { date: '2027-03-11', legs: 3, sleep: 8 });
  a.welt.netz = true;
  await a.fertig();
  assert.deepEqual(w.lies('day/' + HEUTE), { date: HEUTE, legs: 4 });
  assert.equal(a.T.days().get(HEUTE).legs, 4);
  assert.deepEqual(w.lies('day/2027-03-11'), { date: '2027-03-11', legs: 5, sleep: 8 });

  // Eine beschädigte Datei fehlt nicht, sie ist nur gerade nicht lesbar
  writeFileSync(join(w.dir, 'act', kaputt + '.json'), '{"date": ');
  const b = await w.oeffne();
  assert.equal(b.T.fehlend(JSON.stringify(o)).l.length, 0);
  const neu = JSON.parse(await sichern(b));
  assert.equal(neu.fehlt.join(), 'act/' + kaputt);
  assert.match(b.text('#sich-out'), /^Nicht vollständig: Es fehlt eine Datei, weil sie nicht zu laden war \(act\//);
});
test('Beschädigte Einstellungen: Die App sagt, was los ist, statt „noch kein Training“', async () => {
  const w = welt();
  writeFileSync(join(w.dir, 'config', 'main.json'), '{"kg": 72,,}');
  const a = await w.oeffne();
  assert.match(a.text(), /Deine Einstellungen sind beschädigt.*config\/main\.json/);
  assert.equal(a.$('[data-a="einspielen"]'), null);
});

/* ---------- Eintragen ---------- */
test('Lange Notizen bleiben vollständig', async () => {
  const w = welt(),
    a = await w.oeffne(),
    notiz = 'Erste Zeile\n' + 'Sehr lange Notiz. '.repeat(40).trim();
  a.T.logDlg({ d: HEUTE });
  a.$('#g-name').value = 'Kraft';
  a.$('#g-dauer').value = '50';
  a.$('#g-txt').value = notiz;
  a.$('#f-log').melde('submit');
  await a.fertig();
  const o = [...a.S.act.values()].find(x => x.name === 'Kraft');
  assert.equal(o.txt, notiz);
  assert.equal(w.lies('act/' + o.id).txt, notiz);
});
test('Dort gelöschte Einheit mit geprüftem Puls: Hinweis am Tag, von Hand löschbar', async () => {
  const w = welt(),
    p = Object.keys(w.inhalt()).findLast(x => x.startsWith('act/bsp')),
    o = w.lies(p),
    id = p.slice(4);
  mkdirSync(join(w.dir, 'meta'));
  w.lege('meta/status', { verbunden: true, meldung: '', einheiten: {}, vermisst: { [id]: '2026-01-01T10:00Z' } });
  const a = await w.oeffne();
  a.T.go({ view: 'kalender', mode: 'tag', einheit: id });
  assert.match(a.text(), new RegExp(`„${o.name}“ gibt es in Intervals\\.icu nicht mehr`));
  a.klick(`[data-a="logweg"][data-id="${id}"]`);
  await a.fertig();
  assert.equal(w.lies(p), null);
  if (!a.$('.unit')) assert.deepEqual([...ansicht(a), a.T.ui.einheit], ['kalender', 'tag', o.date, null], 'weiter mit dem Tag');
  a.klick(a.$('#toast').querySelector('button'));
  await a.fertig();
  assert.deepEqual(w.lies(p), o);
});
test('Ein Eintrag mit falschem Datum hält die Ansichten nicht auf', async () => {
  const w = welt();
  for (const [p, o] of Object.entries({
    'act/x1': { date: '2027-02-30', sport: 'ride', name: 'x', sec: 600 },
    'act/x2': { sport: 'unbekannt', name: 'x', sec: 600, date: HEUTE },
    'plan/x3': { date: 'morgen', sport: 'ride', title: 'x' },
    'event/x4': { date: '2027', name: 'x' },
    'test/x5': { kind: 'ramp', ftp: 230 },
    'block/x6': { n: 9, from: HEUTE, to: 'später', name: 'x' }
  }))
    w.lege(p, o);
  const a = await w.oeffne();
  for (const o of [
    { view: 'start' },
    { view: 'kalender', mode: 'tag', date: HEUTE },
    { view: 'kalender', mode: 'monat' },
    { view: 'fortschritt' },
    { view: 'einstellungen' }
  ]) {
    a.T.go(o);
    assert.doesNotMatch(a.text(), /lässt sich gerade nicht zeigen/, JSON.stringify(o));
  }
});

test('Abgelehnte Übertragung: der Grund steht ohne Adresse da', async () => {
  const w = welt(),
    id = HEUTE + '-ride',
    hinweis = 'Zwift: Athlete i1 POST https://zwift.example/api?x=1&y=2 failed: 429:';
  w.lege('meta/status', { verbunden: true, einheiten: { [id]: { hinweis } } });
  const a = await w.oeffne();
  assert.equal(a.T.icuNote({ id }), 'Zwift: zu viele Anfragen (429)');
});

/* ---------- Ampel, Schmerzen, Gewicht ---------- */
test('Ampel steht über der Schlüsseleinheit und folgt dem Tages-Check sofort', async () => {
  const w = welt();
  w.lege(HEUTIG, { ...w.lies(HEUTIG), key: 1 });
  const a = await w.oeffne();
  assert.match(a.text('.ampel'), /Ampel: Trag Beine und Schlaf ein/);
  a.tippe('#sl-' + HEUTE, '8');
  a.klick(`input[name="legs-${HEUTE}"][value="2"]`);
  assert.match(a.text('.ampel'), /^Grün: Wie geplant/);
  a.klick('input[data-k="krank"]');
  assert.match(a.text('.ampel'), /^Rot: Du bist krank/);
  a.klick('input[data-k="krank"]');
  await a.fertig();
  assert.deepEqual(ohneZeit(w.lies('day/' + HEUTE)), { date: HEUTE, sleep: 8, legs: 2 });
});

test('Schmerzen: am Tag nach dem Lauf fragt die App nach, die Stelle vom letzten Mal ist gewählt', async () => {
  const w = welt();
  w.weg(HEUTIG);
  w.lege('act/l1', { ...LAUF, date: '2027-03-09' });
  w.lege('day/2027-03-05', { date: '2027-03-05', weh: 2, wo: 'Knöchel' });
  const a = await w.oeffne();
  assert.match(a.text('.heute'), /Schmerzen\s?am Tag nach dem Lauf/);
  a.klick(`input[name="weh-${HEUTE}"][value="1"]`);
  await a.fertig();
  assert.deepEqual(ohneZeit(w.lies('day/' + HEUTE)), { date: HEUTE, weh: 1, wo: 'Knöchel' });
  a.klick(`input[name="weh-${HEUTE}"][value="0"]`);
  await a.fertig();
  assert.deepEqual(ohneZeit(w.lies('day/' + HEUTE)), { date: HEUTE, weh: 0 });
});

test('Gewicht eintragen: gilt sofort, steht im Verlauf und lässt sich zurücknehmen', async () => {
  const w = welt(),
    vorher = w.lies('config/main');
  w.lege('config/main', { ...vorher, kgHist: [{ from: '2027-03-01', kg: 73 }] });
  const a = await w.oeffne();
  a.T.go({ view: 'fortschritt', sport: 'alle', range: '12w', auf: { 'alle-koerper': true } });
  assert.ok(a.$('#c-beides svg'));
  a.tippe('#kg-neu', '71,5');
  a.klick('#f-kg .btn');
  await a.fertig();
  const c = w.lies('config/main');
  assert.equal(c.kg, 71.5);
  assert.deepEqual(c.kgHist, [{ from: '2027-03-01', kg: 73 }, { from: HEUTE, kg: 71.5 }]); // prettier-ignore
  a.klick(a.$('#toast').querySelector('button'));
  await a.fertig();
  assert.equal(w.lies('config/main').kg, vorher.kg);
});

test('Eintrag von Hand mit Anstrengung: Beim Laufen ersetzt sie die Schätzung nach Dauer', async () => {
  const w = welt(),
    a = await w.oeffne();
  a.T.logDlg({ d: HEUTE });
  a.$('#g-sport').value = 'run';
  a.tippe('#g-name', 'Lauf');
  a.tippe('#g-dauer', '60');
  a.klick('input[name="g-rpe"][value="5"]');
  a.klick('#f-log .pri');
  await a.fertig();
  const [, o] = Object.entries(w.inhalt()).find(([p]) => p.startsWith('act/ich-'));
  assert.deepEqual([o.sport, o.rpe, o.tss, o.est], ['run', 5, 25, 1]);
});

/* ---------- Einstellungen: Sportarten ausblenden ---------- */
const schalter = (a, s, an) => {
  const x = a.$('#sp-' + s);
  x.checked = an;
  x.melde('change');
};
test('Ausgeblendete Sportart verschwindet überall, die Daten und die Fitness bleiben', async () => {
  const w = welt();
  w.lege(`plan/${HEUTE}-swim`, { date: HEUTE, sport: 'swim', type: 'schwimm', title: 'Techniktraining', dur: 2400 });
  w.lege('act/s1', { date: D.add(HEUTE, -1), start: '07:00', sport: 'swim', name: 'Bahnen', sec: 2400, km: 1.5, tss: 40 });
  const a = await w.oeffne(),
    fit = a.T.loadAt(HEUTE).c,
    vorher = w.lies('config/main'),
    ansichten = [
      { view: 'start' },
      { view: 'kalender', mode: 'tag', date: HEUTE },
      { view: 'kalender', mode: 'woche', date: HEUTE },
      { view: 'kalender', mode: 'monat', date: HEUTE },
      { view: 'fortschritt', sport: 'swim', auf: ALLE }
    ],
    zeigt = () =>
      ansichten.map(o => {
        a.T.go(o);
        return /Schwimm|Techniktraining|Bahnen/.test(a.text());
      });
  assert.deepEqual(
    zeigt(),
    ansichten.map(() => true)
  );
  a.T.go({ view: 'einstellungen' });
  schalter(a, 'swim', false);
  await a.fertig();
  assert.deepEqual(w.lies('config/main'), { ...vorher, aus: ['swim'] });
  assert.deepEqual(
    zeigt(),
    ansichten.map(() => false)
  );
  assert.equal(a.T.sport(), 'alle', 'die gewählte Sportart ist ausgeblendet');
  assert.equal(a.T.loadAt(HEUTE).c, fit);
  a.T.editDlg(null, HEUTE);
  assert.doesNotMatch(a.$('#e-sport').innerHTML, /swim/);
  a.T.logDlg({ d: HEUTE });
  assert.doesNotMatch(a.$('#g-sport').innerHTML, /swim/);
  assert.ok(w.lies('act/s1') && w.lies(`plan/${HEUTE}-swim`));

  a.T.go({ view: 'einstellungen' });
  assert.match(a.text('#sportarten'), /Schwimmen\s*1 Einheit, 1 geplant/);
  schalter(a, 'swim', true);
  await a.fertig();
  assert.deepEqual(w.lies('config/main'), vorher);
  assert.ok(zeigt().every(Boolean));
});
test('Rückgängig blendet wieder ein, eine Sportart bleibt immer', async () => {
  const w = welt(),
    a = await w.oeffne();
  a.T.go({ view: 'einstellungen' });
  schalter(a, 'run', false);
  a.klick(a.$('#toast').querySelector('button'));
  assert.equal(a.T.an('run'), true);
  for (const s of ['swim', 'run', 'gym']) schalter(a, s, false);
  assert.ok(a.$('#sp-ride').disabled);
  w.lege('config/main', { ...w.lies('config/main'), aus: ['ride', 'gym', 'run', 'swim'] }); // von Hand geschrieben
  const b = await w.oeffne();
  assert.ok(['ride', 'gym', 'run', 'swim'].every(b.T.an));
});
test('Jede Sportart lässt sich ausblenden, ohne dass eine Ansicht ausfällt', async () => {
  for (const aus of [['ride'], ['gym'], ['ride', 'run', 'swim'], ['gym', 'run', 'swim']]) {
    const w = welt();
    w.lege('config/main', { ...w.lies('config/main'), aus });
    const a = await w.oeffne();
    assert.equal(!!a.$('nav.tabs [data-v="kraft"]'), !aus.includes('gym'));
    for (const o of [
      { view: 'start' },
      { view: 'kalender', mode: 'tag', date: HEUTE },
      { view: 'kalender', mode: 'woche' },
      { view: 'kalender', mode: 'monat' },
      { view: 'plan' },
      { view: 'kraft' },
      ...['alle', ...['ride', 'gym', 'run', 'swim'].filter(s => !aus.includes(s))].flatMap(sport => [
        { view: 'fortschritt', sport, auf: ALLE }
      ]),
      { view: 'einstellungen' }
    ]) {
      a.T.go(o);
      assert.doesNotMatch(a.text(), /lässt sich gerade nicht zeigen/, JSON.stringify([aus, o]));
      if (o.view === 'kraft') assert.equal(a.T.ui.view, aus.includes('gym') ? 'start' : 'kraft');
    }
    a.T.editDlg(null, HEUTE);
    a.T.logDlg({ d: HEUTE });
  }
});
