// Die ganze App, geöffnet in einem kleinen Browser-Ersatz (dom.mjs): Eingaben mehrerer Geräte, Tageswechsel, Formulare
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import { D, GH } from '../scripts/lib/daten.mjs';
import { ghLokal } from '../scripts/lib/ghlokal.mjs';
import { beispiel } from './beispiel.mjs';
import { bis, oeffne, warte } from './dom.mjs';

const HEUTE = '2027-03-10', // ein Mittwoch
  VORLAGE = beispiel({ t: HEUTE }),
  auf = [];
afterEach(() => auf.splice(0).forEach(a => a.zu()));

// Ein Daten-Repository, auf das beliebig viele Geräte zugreifen
function welt(vorlage = VORLAGE) {
  const dir = mkdtempSync(join(tmpdir(), 'app-')),
    gh = ghLokal({ dir }),
    pfad = p => join(dir, p + '.json');
  cpSync(vorlage, dir, { recursive: true });
  return {
    dir,
    gh,
    weg: p => rmSync(pfad(p)),
    // Alles, was darin steht: { 'plan/2027-03-10-ride': {…} }
    inhalt: () =>
      Object.fromEntries(
        readdirSync(dir, { withFileTypes: true })
          .filter(x => x.isDirectory() && !x.name.startsWith('.'))
          .flatMap(x => readdirSync(join(dir, x.name)).map(d => `${x.name}/${d.slice(0, -5)}`))
          .map(p => [p, JSON.parse(readFileSync(pfad(p), 'utf8'))])
      ),
    lies: p => (existsSync(pfad(p)) ? JSON.parse(readFileSync(pfad(p), 'utf8')) : null),
    lege: (p, o) => writeFileSync(pfad(p), GH.format(o)),
    oeffne: async (o = {}) => {
      const a = await oeffne({ dir, gh, heute: HEUTE, ...o });
      auf.push(a);
      return a;
    }
  };
}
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
  for (const v of ['start', 'kalender', 'daten']) {
    a.T.go({ view: v });
    assert.equal(a.$$('input[type="number"]').length, 0, v);
  }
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
  a.T.go({ view: 'daten' });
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
  a.T.go({ view: 'daten' });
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
  a.T.go({ view: 'daten' });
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
  a.T.go({ view: 'kalender', mode: 'tag', date: o.date });
  assert.match(a.text(), new RegExp(`„${o.name}“ gibt es in Intervals\\.icu nicht mehr`));
  a.klick(`[data-a="logweg"][data-id="${id}"]`);
  await a.fertig();
  assert.equal(w.lies(p), null);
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
    { view: 'daten' }
  ]) {
    a.T.go(o);
    assert.doesNotMatch(a.text(), /lässt sich gerade nicht zeigen/, JSON.stringify(o));
  }
});
