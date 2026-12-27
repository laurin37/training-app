// Kraft außerhalb des laufenden Trainings: nächstes Training, Kalender, Trainingspläne bearbeiten, Tagesansicht, Rückblick
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { K, T } from '../scripts/lib/daten.mjs';
import { warte } from './dom.mjs';
import { HEUTE, welt } from './welt.mjs';

const PLAN = 'gym/zweier-split',
  KAL = 'plan/2027-03-12-gym',
  rueckgaengig = a => a.klick(a.$('#toast').querySelector('button')),
  texte = (a, s) => a.$$(s).map(x => x.textContent.replace(/\s+/g, ' ').trim()),
  kraft = async (w, o) => {
    const a = await w.oeffne(o);
    a.T.go({ view: 'kraft' });
    return a;
  },
  // Plan-Editor mit offenem Fenster zu Übung e in Training i, ohne e zu einer neuen
  uebung = (a, i, e) => {
    a.T.go({ view: 'kraftplan', gp: 'zweier-split' });
    a.klick(`${e == null ? '.btn' : `[data-e="${e}"]`}[data-a="gueb"][data-i="${i}"]`);
  },
  speichern = async a => {
    a.klick('#dlg .pri');
    await a.fertig();
  },
  // Neueste Daten holen, auch bei offenem Fenster
  abgleichen = async a => {
    a.T.ACT.sync();
    await warte(250);
  };
// Eine Krafteinheit: einheit('2027-03-08', 'Oberkörper 1', { Bankdrücken: '60×8 60×8' })
const einheit = (date, name, uebungen, mehr = {}) =>
  T.actGym(
    { date, start: '18:00', sport: 'gym', name, sec: 3600, src: 'ich', ...mehr },
    Object.entries(uebungen).flatMap(([n, s]) => T.leseSaetze(s).map(([weight, reps]) => ({ exercise_name: n, weight, reps })))
  );
// Noch ohne Trainingsplan, mit alten Einheiten aus einer anderen App
const ohnePlan = (einheiten = []) => {
  const w = welt();
  for (const p of Object.keys(w.inhalt())) if (/^gym\/|^act\/g|^plan\/.*-gym$/.test(p)) w.weg(p);
  einheiten.forEach((a, i) => w.lege('act/alt' + i, a));
  return w;
};

test('Rückblick: Bleibt das Gewicht fast gleich, sieht es im Diagramm auch so aus', async () => {
  const a = await ohnePlan(
    [0, 7, 14, 21].map(i => einheit(T.D.add('2027-02-10', i), 'A', { Klimmzüge: i > 14 ? '26×3' : '25×3' }))
  ).oeffne();
  a.T.go({ view: 'fortschritt', sport: 'gym' });
  await warte(50);
  const achse = texte(a, '#c-ex .ax')
    .filter(x => /^[0-9,]+$/.test(x)) // ohne die Monate
    .map(x => +x.replace(',', '.'));
  assert.ok(Math.min(...achse) <= 22 && Math.max(...achse) >= 28, 'Achse: ' + achse.join(' '));
});

/* ---------- Übersicht Kraft ---------- */
test('Das nächste Training steht oben, mit Gewicht für heute, danach die anderen der Reihe nach', async () => {
  const a = await kraft(welt());
  assert.deepEqual(texte(a, '.tag summary .t'), ['Unterkörper 1als Nächstes', 'Oberkörper 2', 'Unterkörper 2', 'Oberkörper 1']);
  assert.match(texte(a, '.tag')[0], /5 Übungen · 15 Sätze · etwa 50 min.*geplant am Fr 12\.3\., zuletzt Fr 26\.2\./);
  assert.match(texte(a, '.tag li')[1], /^Rumänisches Kreuzheben\s?3 × 8–10\s?Heute 80 kg\. Letztes Mal 75 kg × 10, 10, 10$/);
  assert.equal(a.$$('.tag')[0].open, true);
  assert.equal(a.$$('.tag')[1].open, false);
  a.klick('.band [data-a="gplan"]');
  assert.deepEqual([a.T.ui.view, a.T.ui.gp], ['kraftplan', 'zweier-split']);
});

test('Was im Kalender zum Training steht, ist auch unter „Kraft“ zu sehen', async () => {
  const w = welt();
  w.lege(KAL, { ...w.lies(KAL), struct: 'Langsam ablassen,\nletzter Satz leichter', cond: 'Nur mit frischen Beinen' });
  const a = await kraft(w);
  assert.match(texte(a, '.tag')[0], /Nur mit frischen Beinen\s?Im Kalender: Langsam ablassen, ?letzter Satz leichter\s?Kniebeuge/);
  assert.doesNotMatch(texte(a, '.tag')[1], /Im Kalender/);
});

test('Überspringen: Das nächste ist dran, im Kalender steht es auch, Rückgängig stellt beides wieder her', async () => {
  const w = welt(),
    vorher = w.inhalt(),
    a = await kraft(w);
  a.klick('[data-a="gskip"]');
  assert.equal(texte(a, '.tag summary .t')[0], 'Oberkörper 2als Nächstes');
  assert.match(a.text('#toast'), /^Unterkörper 1 übersprungen, auch im Kalender am Fr 12\.3\./);
  await a.fertig();
  const [zeit, id] = w.lies(PLAN).aus.at(-1);
  assert.match(zeit, /^2027-03-10T\d\d:\d\d:\d\d$/);
  assert.equal(id, 'uk1');
  assert.equal(w.lies(KAL).status, 'skipped');
  rueckgaengig(a);
  assert.equal(texte(a, '.tag summary .t')[0], 'Unterkörper 1als Nächstes');
  await a.fertig();
  assert.deepEqual(w.inhalt(), vorher);
});

test('Die Seite „Kraft“ ist nur zum Trainieren da: keine Diagramme, keine Auswertung', async () => {
  const a = await kraft(welt());
  assert.equal(a.$$('#main svg').filter(x => !x.classList.contains('ic')).length, 0);
  assert.doesNotMatch(a.text(), /Bestwert|Sätze pro Woche/);
});

/* ---------- Plan bearbeiten ---------- */
test('Übung ändern: Nur Geändertes zählt, was Claude inzwischen geändert hat, bleibt', async () => {
  const w = welt(),
    a = await w.oeffne({ hash: '#kraftplan-zweier-split' }),
    alt = w.lies(PLAN);
  assert.equal(a.T.ui.view, 'kraftplan');
  uebung(a, 0, 0);
  assert.deepEqual([a.$('#gu-n').value, a.$('#gu-s').value, a.$('#gu-von').value, a.$('#gu-kg').value], ['Bankdrücken', '3', '6', '']);
  const claude = w.lies(PLAN);
  Object.assign(claude.tage[0].ex[0], { s: 4, info: 'Griff schulterbreit' });
  claude.tage[1].name = 'Unterkörper schwer';
  w.lege(PLAN, claude);
  await abgleichen(a);
  assert.equal(a.$('#gu-s').value, '3', 'das offene Fenster bleibt, wie es war');
  a.tippe('#gu-von', '5');
  a.klick('input[name="gu-p"][value=""]');
  assert.equal(a.$('#gu-p-x').hidden, false);
  a.$('#gu-p-x').value = '210';
  await speichern(a);
  const neu = w.lies(PLAN);
  assert.deepEqual(neu.tage[0].ex[0], { ...alt.tage[0].ex[0], s: 4, info: 'Griff schulterbreit', w: [5, 8], p: 210 });
  assert.equal(neu.tage[1].name, 'Unterkörper schwer');
  assert.deepEqual(neu.tage.slice(2), alt.tage.slice(2));
  assert.match(texte(a, '.spalten li')[0], /4 × 5–8 · Pause 3:30 · 62,5 kg · 2 Aufwärmsätze\s?Griff schulterbreit/);
  rueckgaengig(a);
  await a.fertig();
  assert.deepEqual(w.lies(PLAN), claude);
});

test('Übung ändern: Unmögliches wird nicht gespeichert, und der Grund steht am Feld', async () => {
  const w = welt(),
    a = await w.oeffne(),
    alt = w.lies(PLAN);
  uebung(a, 0, 0);
  a.tippe('#gu-s', '0');
  a.klick('#f-gueb .pri');
  assert.match(a.$('#gu-s').nextElementSibling.textContent, /^Nicht gespeichert\..*1 bis 20/);
  a.tippe('#gu-s', '3');
  a.tippe('#gu-von', '9');
  a.klick('#f-gueb .pri');
  assert.match(a.$('#gu-bis').nextElementSibling.textContent, /weniger als „von“/);
  assert.equal(a.$('#dlg').open, true);
  await a.fertig();
  assert.deepEqual(w.lies(PLAN), alt);
  // Ohne Pause und ohne Reserve sind gültige Werte
  a.tippe('#gu-von', '6');
  a.klick('input[name="gu-p"][value=""]');
  a.$('#gu-p-x').value = '0';
  a.$('#gu-rir').value = '0';
  await speichern(a);
  assert.deepEqual(w.lies(PLAN).tage[0].ex[0], { ...alt.tage[0].ex[0], p: 0, rir: 0 });
  assert.match(texte(a, '.spalten li')[0], /3 × 6–8 · ohne Pause/);
});

test('Übung ändern, die es so nicht mehr gibt: nichts wird überschrieben', async () => {
  const w = welt(),
    a = await w.oeffne();
  uebung(a, 0, 0);
  const claude = w.lies(PLAN);
  claude.tage[0].ex.reverse();
  w.lege(PLAN, claude);
  await abgleichen(a);
  a.tippe('#gu-s', '5');
  await speichern(a);
  assert.match(a.text('#toast'), /inzwischen geändert/);
  assert.equal(a.$('#dlg').open, false);
  assert.deepEqual(w.lies(PLAN), claude);
});

test('Übung umbenennen: Der Verlauf kommt mit, bei einer anderen Übung nicht', async () => {
  const w = welt(),
    a = await w.oeffne();
  uebung(a, 0, 0);
  assert.equal(a.$('#gu-altw').hidden, true);
  a.tippe('#gu-n', 'Bankdrücken flach');
  assert.equal(a.$('#gu-altw').hidden, false);
  a.klick('#gu-alt');
  await speichern(a);
  assert.deepEqual(w.lies(PLAN).tage[0].ex[0].alt, ['Bankdrücken']);
  a.T.go({ view: 'kraft' });
  assert.match(a.text(), /Bankdrücken flach\s?3 × 6–8\s?Heute 65 kg\. Letztes Mal 62,5 kg × 8, 8, 8/);
  // Jetzt eine andere Übung an dieser Stelle, mit neuem Startgewicht
  uebung(a, 0, 0);
  a.tippe('#gu-n', 'Dips');
  a.tippe('#gu-kg', '2,5');
  await speichern(a);
  const { ab, ...ex } = w.lies(PLAN).tage[0].ex[0];
  assert.match(ab, /^2027-03-10T/);
  assert.deepEqual(ex, { n: 'Dips', s: 3, w: [6, 8], p: 180, st: 2.5, auf: 2, kg: 2.5 });
  a.T.go({ view: 'kraft' });
  assert.match(a.text(), /Dips\s?3 × 6–8\s?Heute 2,5 kg\. Noch nie gemacht/);
});

test('Neue Übung: Die Pause passt zur Übung, bis man selbst eine wählt. Verschieben, entfernen, rückgängig', async () => {
  const w = welt(),
    a = await w.oeffne(),
    alt = w.lies(PLAN),
    pause = () => a.$$('input[name="gu-p"]').find(x => x.checked).value,
    namen = () => w.lies(PLAN).tage[3].ex.map(e => e.n);
  uebung(a, 3);
  a.tippe('#gu-n', 'Kniebeuge');
  assert.equal(pause(), '180');
  a.tippe('#gu-n', 'Adduktoren');
  assert.equal(pause(), '120');
  a.klick('input[name="gu-p"][value="150"]');
  a.tippe('#gu-n', 'Frontkniebeuge');
  assert.equal(pause(), '150');
  await speichern(a);
  assert.deepEqual(w.lies(PLAN).tage[3].ex, [...alt.tage[3].ex, { n: 'Frontkniebeuge', s: 3, w: [8, 12], p: 150 }]);
  uebung(a, 3, 5);
  assert.match(a.text('#folge'), /6\. von 6/);
  assert.equal(a.$('#folge [data-n="1"]').disabled, true);
  a.klick('#folge [data-n="-1"]');
  a.klick('#folge [data-n="-1"]');
  assert.match(a.text('#folge'), /4\. von 6/);
  a.tippe('#gu-info', 'langsam'); // danach gilt das Fenster weiter für dieselbe Übung
  await speichern(a);
  assert.deepEqual(namen(), [
    'Kreuzheben',
    'Beinpresse',
    'Beinbeuger liegend',
    'Frontkniebeuge',
    'Wadenheben sitzend',
    'Beinheben hängend'
  ]);
  assert.equal(w.lies(PLAN).tage[3].ex[3].info, 'langsam');
  uebung(a, 3, 3);
  a.klick('[data-a="guebweg"]');
  assert.equal(a.text('#toast'), 'Frontkniebeuge entferntRückgängig');
  await a.fertig();
  assert.deepEqual(w.lies(PLAN), alt);
  rueckgaengig(a);
  await a.fertig();
  assert.equal(namen()[3], 'Frontkniebeuge');
});

test('Training im Plan: umbenennen, verschieben, anlegen, löschen. Ein Hinweis von Claude bleibt dabei stehen', async () => {
  const w = welt(),
    a = await w.oeffne(),
    alt = w.lies(PLAN);
  a.T.go({ view: 'kraftplan', gp: 'zweier-split' });
  a.klick('[data-a="gtag"][data-i="1"]');
  const claude = w.lies(PLAN);
  claude.tage[1].info = 'Diese Woche leichter';
  w.lege(PLAN, claude);
  await abgleichen(a);
  a.klick('#folge [data-n="1"]');
  a.tippe('#gt-name', 'Beine A');
  await speichern(a);
  assert.deepEqual(
    w.lies(PLAN).tage.map(t => [t.id, t.name, t.info]),
    [
      ['ok1', 'Oberkörper 1', undefined],
      ['ok2', 'Oberkörper 2', undefined],
      ['uk1', 'Beine A', 'Diese Woche leichter'],
      ['uk2', 'Unterkörper 2', alt.tage[3].info]
    ]
  );
  assert.deepEqual(w.lies(PLAN).tage[2].ex, alt.tage[1].ex);
  a.klick('.spalten > div > [data-a="gtag"]');
  a.tippe('#gt-name', 'Rumpf');
  a.$('#gt-type').value = 'kraft';
  await speichern(a);
  assert.deepEqual(w.lies(PLAN).tage[4], { id: 't1', name: 'Rumpf', type: 'kraft', ex: [] });
  a.klick('[data-a="gtag"][data-i="4"]');
  a.klick('[data-a="gtagweg"]');
  await a.fertig();
  assert.equal(w.lies(PLAN).tage.length, 4);
  // Aus dem alten Namen wird der neue: Die Einheiten von früher gehören weiter dazu, weil die Kennung bleibt
  rueckgaengig(a);
  await a.fertig();
  assert.equal(w.lies(PLAN).tage.length, 5);
});

test('Trainingspläne: kopieren, umbenennen, aktivieren, löschen, immer genau einer aktiv', async () => {
  const w = welt(),
    vorher = w.inhalt(),
    a = await kraft(w),
    aktive = () => texte(a, '.plaene li').filter(x => /aktiv$/.test(x) && !/nicht aktiv/.test(x));
  a.klick('[data-v="plan"]');
  assert.match(aktive()[0], /^Zweier-Split/);
  a.klick('[data-a="gplan"][data-p="zweier-split"]');
  a.klick('[data-a="gkopie"]');
  await a.fertig();
  const kopie = w.lies('gym/zweier-split-kopie');
  assert.deepEqual([kopie.name, kopie.seit, kopie.tage], ['Zweier-Split, Kopie', undefined, vorher[PLAN].tage]);
  assert.equal(a.T.ui.gp, 'zweier-split-kopie');
  a.klick('[data-a="gname"]');
  a.tippe('#gn-name', 'Zweier-Split 2');
  await speichern(a);
  assert.deepEqual(w.lies('gym/zweier-split-kopie'), { ...kopie, name: 'Zweier-Split 2' });
  a.klick('[data-a="gaktiv"]');
  assert.match(a.text(), /aktiver Plan/);
  a.klick('[data-v="plan"]');
  assert.deepEqual(aktive().length, 1);
  assert.match(aktive()[0], /^Zweier-Split 2/);
  a.klick('[data-v="kraft"]');
  assert.equal(texte(a, '.tag summary .t')[0], 'Unterkörper 1als Nächstes', 'erkennt die Trainings am Namen');
  a.klick('[data-v="plan"]');
  a.klick('[data-a="gplan"][data-p="zweier-split-kopie"]');
  a.klick('[data-a="gweg"]');
  assert.match(aktive()[0], /^Zweier-Split\s?4 Trainings/);
  await a.fertig();
  assert.deepEqual(w.inhalt(), vorher);
});

/* ---------- Erster Plan ---------- */
test('Noch kein Plan: aus den eigenen letzten Trainings, auch mit englischen Namen', async () => {
  const w = ohnePlan([
      einheit('2027-03-01', 'Oberkörper 1', { 'Bench Press': '60×8 60×8 60×7', Unknown: '10×10' }),
      einheit('2027-03-02', 'Unterkörper 1', { Squat: '80×5 80×5 80×5', 'Hanging Raise': '0×12 0×10' }),
      einheit('2027-03-04', 'Oberkörper 2', { 'Assisted Chin-Up': '25×8 25×8' }),
      einheit('2027-03-05', 'Unterkörper 2', { Deadlift: '100×5 100×5' }),
      einheit('2027-03-08', 'Oberkörper 1', { 'Bench Press': '62.5×8 62.5×7 62.5×7', 'Lateral Raise': '10×14 10×12' })
    ]),
    a = await kraft(w);
  assert.match(a.text(), /Leg deinen Trainingsplan an/);
  a.klick('[data-a="gneu"]');
  assert.match(a.text('#np-tage'), /Oberkörper 1 2 Übungen, zuletzt Mo 8\.3\..*Unterkörper 1.*Oberkörper 2.*Unterkörper 2/);
  for (const x of a.$$('#np-tage input')) if (!x.checked) a.klick(x);
  await speichern(a);
  assert.equal(a.T.ui.view, 'kraftplan');
  const { seit, ...plan } = w.lies('gym/mein-trainingsplan');
  assert.match(seit, /^2027-03-10T/);
  assert.deepEqual(plan, {
    name: 'Mein Trainingsplan',
    tage: [
      {
        ...{ id: 't1', name: 'Oberkörper 1', type: 'ok' },
        ex: [{ n: 'Bench Press', s: 3, w: [6, 8], p: 180 }, { n: 'Lateral Raise', s: 2, w: [12, 15], p: 120 }] // prettier-ignore
      },
      {
        ...{ id: 't2', name: 'Unterkörper 1', type: 'uk' },
        ex: [{ n: 'Squat', s: 3, w: [3, 5], p: 180 }, { n: 'Hanging Raise', s: 2, w: [10, 12], p: 120 }] // prettier-ignore
      },
      { id: 't3', name: 'Oberkörper 2', type: 'ok', ex: [{ n: 'Assisted Chin-Up', s: 2, w: [6, 8], p: 150 }] },
      { id: 't4', name: 'Unterkörper 2', type: 'uk', ex: [{ n: 'Deadlift', s: 2, w: [3, 5], p: 180 }] }
    ]
  });
  a.T.go({ view: 'kraft' });
  assert.equal(texte(a, '.tag summary .t')[0], 'Unterkörper 1als Nächstes');
});

test('Noch kein Plan und noch nie trainiert: Vorlage nehmen und loslegen', async () => {
  const w = ohnePlan(),
    a = await kraft(w);
  a.T.go({ view: 'fortschritt', sport: 'gym', range: 'all' });
  assert.match(a.text(), /Noch kein Krafttraining in diesem Zeitraum/);
  a.klick('.empty [data-v="kraft"]');
  a.klick('[data-a="gneu"]');
  assert.equal(a.$('#np-tage'), null);
  a.klick('input[name="np"][value="1"]');
  a.tippe('#np-name', 'Größer & stärker!');
  await speichern(a);
  assert.deepEqual(w.lies('gym/groesser-staerker').tage, K.VORLAGEN[1].tage);
  a.T.go({ view: 'kraft' });
  assert.match(texte(a, '.tag li')[0], /^Kniebeuge\s?3 × 6–8\s?Noch nie gemacht$/);
  a.klick('.tag [data-a="gstart"]');
  assert.match(a.text('.ueb-auf'), /Zum ersten Mal\. Nimm ein Gewicht, mit dem du sauber schaffst: 6 bis 8 Wiederholungen\./);
});

/* ---------- Übersicht, Kalender, Nachtragen ---------- */
test('Heute geplant: Übersicht und Einheit zeigen die Übungen und starten das Training', async () => {
  const w = welt();
  w.lege('plan/2027-03-10-gym', { date: HEUTE, sport: 'gym', type: 'ok', title: 'Oberkörper 2, leicht', dur: 3300 });
  const a = await w.oeffne();
  assert.match(a.text('.heute'), /Oberkörper 2, leicht.*Schrägbankdrücken mit Kurzhanteln, Latzug.*Training starten/);
  a.T.go({ view: 'kraft' });
  assert.equal(texte(a, '.tag summary .t')[0], 'Oberkörper 2als Nächstes', 'der Kalender geht vor');
  a.T.go({ view: 'kalender', mode: 'tag', date: HEUTE });
  assert.equal(a.$('.unit'), null, 'der Tag zählt nur auf');
  a.klick('.tagl .gym');
  assert.match(a.text('.unit.gym'), /Sätze10.*Latzug\s?2 × 8–10\s?Heute 52,5 kg/);
  a.klick('.unit.gym [data-a="gstart"]');
  a.klick('[data-a="tsatz"][data-d="0"][data-n="0"]');
  a.klick('[data-a="tende"]');
  a.klick('#f-tende .pri');
  assert.equal(a.text('#toast'), 'Training gespeichertRückgängig');
  await a.fertig();
  const p = w.lies('plan/2027-03-10-gym');
  assert.deepEqual([p.status, p.act.length, p.was], ['done', 1, undefined]);
  assert.equal(w.lies(KAL).status, undefined);
});

test('Im Kalender steht etwas anderes als im Trainingsplan: Es startet als freies Training und wird erledigt', async () => {
  const w = welt();
  w.lege('plan/2027-03-10-gym', { date: HEUTE, sport: 'gym', type: 'kraft', title: 'Rumpf und Hüfte', dur: 1200 });
  const a = await w.oeffne();
  a.klick('.heute [data-a="gstart"]');
  assert.equal(a.text('.trk h1'), 'Rumpf und Hüfte');
  a.klick('[data-a="ttausch"]');
  a.klick('#dlg [data-id="Beinheben hängend"]');
  a.klick('[data-a="tsatz"][data-n="0"]');
  a.klick('[data-a="tende"]');
  a.klick('#f-tende .pri');
  await a.fertig();
  assert.equal(w.lies('plan/2027-03-10-gym').status, 'done');
});

test('Training aus dem Plan ohne Einheit im Kalender: Es gilt nicht als ungeplant', async () => {
  const w = welt();
  w.weg('plan/2027-03-08-gym');
  const a = await w.oeffne();
  a.T.go({ view: 'kalender', mode: 'tag', date: '2027-03-08' });
  a.klick('.tagl .gym');
  assert.match(a.text('.unit.gym'), /Oberkörper 1\s?Oberkörper · 08:00 Uhr/);
  assert.match(a.text('.unit.gym'), /Bankdrücken\s?62,5 kg × 8, 8, 8\s?Bestwert: höchstes geschätztes Maximum/);
  a.T.go({ view: 'kalender', mode: 'woche', date: '2027-03-08' });
  assert.doesNotMatch(a.text(), /ungeplant/);
});

test('Eintrag nachträglich ändern: Zuordnung zum Plan bleibt, die Reserve nur bei denselben Sätzen', async () => {
  const w = welt(),
    p =
      'act/' +
      Object.keys(w.inhalt())
        .find(x => /^act\/g/.test(x) && w.lies(x).date === '2027-03-08')
        .slice(4),
    alt = { ...w.lies(p), rir: ['2 1 0', '–', '–', '–', '–'] };
  w.lege(p, alt);
  const a = await w.oeffne(),
    id = p.slice(4),
    dialog = () => a.T.logDlg({ a: a.T.acts().find(x => x.id === id), d: '2027-03-08' });
  dialog();
  a.tippe('#g-txt', 'Schulter zwickt');
  a.$('#f-log').melde('submit');
  await a.fertig();
  const eins = w.lies(p);
  assert.deepEqual([eins.gp, eins.gt, eins.art, eins.rir, eins.txt], ['zweier-split', 'ok1', 'ok', alt.rir, 'Schulter zwickt']);
  assert.deepEqual(eins.k, alt.k);
  dialog();
  a.tippe(a.$('#f-log [data-u="s"]'), '62,5×8 62,5×8');
  a.$('#f-log').melde('submit');
  await a.fertig();
  const zwei = w.lies(p);
  assert.deepEqual([zwei.gt, zwei.rir, zwei.k[0], zwei.k[1]], ['ok1', undefined, '62.5×8 62.5×8', alt.k[1]]);
});

/* ---------- Rückblick ---------- */
test('Rückblick: Übung wählen, antippen, Sätze je Muskel, alle Übungen mit Bestwert', async () => {
  const w = welt();
  // Vor dem gewählten Zeitraum ging schon einmal mehr
  w.lege('act/frueher', einheit('2026-11-02', 'Oberkörper 1', { Bankdrücken: '70×8' }));
  const a = await kraft(w);
  a.T.go({ view: 'fortschritt', range: '12w' });
  a.klick('[data-a="sport"][data-s="gym"]');
  const bild = () => a.$('#c-ex').closest('figure'),
    titel = () => bild().querySelector('h3').textContent;
  assert.match(titel(), /^Kreuzheben: zuletzt 95 kg × 6$/, 'zuerst eine schwere Übung');
  assert.ok(a.$('#c-ex svg'));
  const wahl = a.$('[data-a-change="ex"]');
  wahl.value = 'Klimmzüge mit Unterstützung';
  wahl.melde('change');
  assert.match(titel(), /^Klimmzüge mit Unterstützung/);
  assert.match(a.text('.fig.gym'), /Entwicklung: 5 kg weniger Hilfe/);
  assert.match(a.text(), /Brust2,8.*Rumpf2,8.*Woche ab\s?Trainings\s?Oberkörper\s?Unterkörper\s?Rumpf/);

  assert.match(a.text('#th-gym-uebungen h2'), /^Alle Übungen\s?\d+ von \d+ Übungen stärker, \d+ gehalten$/);
  a.klick('[data-a="thema"][data-n="gym-uebungen"]');
  const zeile = n => a.text(`.ueb [data-n="${n}"]`);
  // Fünfmal gemacht, eins davon in der Entlastungswoche
  assert.match(zeile('Klimmzüge'), /^Klimmzüge\s?gehalten\s?Bestwert 10 Wdh\. am 25\.1\. · 4 Trainings$/);
  assert.match(zeile('Bankdrücken'), /^Bankdrücken\s?\+\d+\s%\s?Bestwert 70 kg × 8 am 2\. Nov 2026 · 4 Trainings$/);
  assert.match(a.text(), /Bewusst leichte Trainings sind nicht dabei/);
  // Die größten Fortschritte zuerst, zu wenig Daten zuletzt
  const wert = a.$$('.ueb li').map(x => x.textContent.match(/\+(\d+)\s%|gehalten|zu wenig Daten/)),
    zahlen = wert.filter(x => x && x[1]).map(x => +x[1]),
    art = wert.filter(Boolean).map(x => (x[1] ? 0 : x[0] === 'gehalten' ? 1 : 2));
  assert.deepEqual(
    zahlen,
    zahlen.toSorted((x, y) => y - x)
  );
  assert.deepEqual(art, art.toSorted());
  a.klick('.ueb [data-a="guebung"][data-n="Klimmzüge"]');
  assert.match(titel(), /^Klimmzüge: zuletzt 10 Wdh\.$/);
});
