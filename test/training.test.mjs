// Ein Krafttraining in der App: starten, Sätze abhaken, Pause, wacher Bildschirm, tauschen, beenden, rückgängig
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { warte } from './dom.mjs';
import { HEUTE, welt } from './welt.mjs';

const KAL = 'plan/2027-03-12-gym', // Unterkörper 1 steht für Freitag im Kalender, heute ist Mittwoch
  starte = async (w, o) => {
    const a = await w.oeffne(o);
    a.T.go({ view: 'kraft' });
    a.klick('.tag [data-a="gstart"]');
    return a;
  },
  haken = (a, d, n) => a.klick(`[data-a="tsatz"][data-d="${d}"][data-n="${n}"]`),
  // Sätze der Übung d: [kg, Wdh.], abgehakt mit Haken
  saetze = (a, d) => Array.from(a.T.laeuft().ex[d].s, x => `${x.w ? 'A ' : ''}${x.kg}×${x.r}${x.ok ? ' ✓' : ''}`),
  namen = a => Array.from(a.T.laeuft().ex, e => e.n),
  rueckgaengig = a => a.klick(a.$('#toast').querySelector('button')),
  beende = async a => {
    a.klick('[data-a="tende"]');
    a.klick('#f-tende .pri');
    await a.fertig();
  },
  // Das gespeicherte Training
  neu = w =>
    Object.entries(w.inhalt())
      .filter(([p]) => p.startsWith('act/ich-'))
      .map(([p, o]) => ({ id: p.slice(4), ...o }))[0];

test('Ganzes Training: Aufwärmen, neues Gewicht, Reserve, Speichern, Kalender, Rückgängig', async () => {
  const w = welt(),
    vorher = w.inhalt(),
    a = await starte(w);
  assert.deepEqual([a.T.ui.view, a.doc.body.className], ['training', 'imtraining']);
  assert.match(a.text('.trk'), /^Unterkörper 1\s?0:00 · 0 von 15 Sätzen\s?Beenden/);
  assert.match(
    a.text('.ueb-auf'),
    /Kniebeuge\s?3 × 6–8 · Pause 3:00.*Eine Wiederholung mehr als letztes Mal\.\s?Letztes Mal am Fr 26\.2\.: 85 kg × 7, 6, 6/
  );
  assert.deepEqual(saetze(a, 0), ['A 35×8', 'A 50×5', 'A 70×3', '85×8', '85×6', '85×6']);

  haken(a, 0, 0);
  assert.equal(a.text('#laeuft [data-rest]'), '1:00', 'kurze Pause nach dem Aufwärmsatz');
  assert.equal(a.$('#laeuft .rir'), null);
  haken(a, 0, 1);
  haken(a, 0, 2);
  // Schwerer als vorgeschlagen: gilt auch für die nächsten Sätze, aber nicht für das Aufwärmen
  a.tippe('#kg-0-3', '87,5');
  haken(a, 0, 3);
  assert.deepEqual(saetze(a, 0), ['A 35×8 ✓', 'A 50×5 ✓', 'A 70×3 ✓', '87.5×8 ✓', '87.5×6', '87.5×6']);
  assert.equal(a.$('#kg-0-5').value, '87,5');
  assert.equal(a.text('#laeuft [data-rest]'), '3:00');
  assert.match(a.text('#laeuft'), /Pause\s?Kniebeuge, Satz 2: 87,5 kg × 6\s?Wie viele wären noch gegangen\? Ziel 2/);
  a.klick('[data-a="trir"][data-n="1"]');
  assert.match(a.text('.best'), /Bestwert: 87,5 kg × 8, so schwer wie noch nie/);
  // Feiner verstellen über die Knöpfe. Der letzte Satz zieht beim Gewicht mit
  a.klick('[data-a="tplus"][data-n="4"][data-k="kg"][data-v="-1"]');
  a.klick('[data-a="tplus"][data-n="4"][data-k="r"][data-v="1"]');
  assert.deepEqual(saetze(a, 0).slice(4), ['82.5×7', '82.5×6']);
  haken(a, 0, 4);
  haken(a, 0, 5);
  assert.match(a.text('#laeuft'), /Rumänisches Kreuzheben, Satz 1: 80 kg × 8/, 'nach dem letzten Satz ist die nächste Übung dran');
  assert.equal(a.$('.ueb-auf h2').textContent, 'Rumänisches Kreuzheben');
  a.vorstellen(12 * 6e4);
  haken(a, 1, 0);
  a.vorstellen(3 * 6e4);

  a.klick('[data-a="tende"]');
  assert.match(a.text('#dlg'), /Dauer15 min.*Sätze4\s?letztes Mal 15.*11 Sätze sind nicht abgehakt und zählen nicht/);
  a.tippe('#te-txt', 'Knie gut');
  a.klick('input[name="te-rpe"][value="8"]');
  a.klick('#f-tende .pri');
  assert.deepEqual([a.T.ui.view, a.T.ui.mode, a.T.ui.date], ['kalender', 'tag', HEUTE]);
  assert.match(a.text('#toast'), /^Training gespeichert, im Kalender vom Fr 12\.3\. hierher verschoben/);
  assert.match(a.text(), /Kniebeuge\s?87,5 kg × 8 · 82,5 kg × 7, 6\s?Reserve 1, –, –\s?Bestwert: so schwer wie noch nie/);
  assert.match(a.text(), /Anstrengung.*8 von 10\s?Belastung \(TSS\).*16 geschätzt/);
  await a.fertig();
  const { id, start, sec, ...act } = neu(w);
  assert.match(id + ' ' + start, /^ich-2027-03-10-\w{5} \d\d:\d\d$/);
  assert.ok(Math.abs(sec - 900) < 5);
  assert.deepEqual(act, {
    ...{ date: HEUTE, sport: 'gym', type: 'WeightTraining', name: 'Unterkörper 1', src: 'ich', txt: 'Knie gut', rpe: 8 },
    ...{ art: 'uk', gp: 'zweier-split', gt: 'uk1', sets: 4, vol: 2413, mus: {} },
    ex: [['Kniebeuge', 3, 87.5, 8, 111], ['Rumänisches Kreuzheben', 1, 80, 8, 101]], // prettier-ignore
    k: ['87.5×8 82.5×7 82.5×6', '80×8'],
    rir: ['1 – –', '–']
  });
  const { upd, ...kal } = w.lies(KAL);
  assert.ok(upd);
  assert.deepEqual(kal, { ...vorher[KAL], date: HEUTE, was: '2027-03-12', status: 'done', act: [id] });

  rueckgaengig(a);
  await a.fertig();
  assert.deepEqual(w.inhalt(), vorher);
  assert.equal(a.T.ui.view, 'training');
  assert.equal(saetze(a, 0)[3], '87.5×8 ✓', 'das Training läuft weiter');
});

test('Leicht trainieren: weniger Sätze und Gewicht, der Plan bleibt, und danach geht es normal weiter', async () => {
  const w = welt(),
    a = await w.oeffne(),
    heute = () => {
      a.T.go({ view: 'kraft' });
      return a.text('.tag li');
    };
  assert.match(heute(), /^Kniebeuge\s?3 × 6–8\s?Heute 85 kg\./);
  a.klick('.tag [data-leicht="1"]');
  assert.match(a.text('.trk'), /^Unterkörper 1\s?leicht · 0:00 · 0 von 10\s?Beenden/);
  assert.match(a.text('.ueb-auf'), /Kniebeuge\s?2 × 6–8.*Leicht: weniger Gewicht als sonst\./);
  assert.deepEqual(saetze(a, 0), ['A 30×8', 'A 45×5', 'A 60×3', '75×6', '75×6']);
  haken(a, 0, 3);
  // Auch eine getauschte Übung wird leichter
  a.klick('[data-a="tauf"][data-d="1"]');
  a.klick('[data-a="tmehr"][data-d="1"]');
  a.klick('#dlg [data-a="ttausch"]');
  a.klick('#dlg [data-id="Kreuzheben"]');
  assert.deepEqual(saetze(a, 1), ['A 45×8', 'A 70×4', '90×4', '90×4']);
  a.klick('[data-a="tende"]');
  assert.match(a.text('#dlg'), /Sätze1\s?letztes Mal 15/);
  assert.equal(a.$('#te-plan'), null, 'ein leichtes Training ändert den Plan nicht');
  a.klick('#f-tende .pri');
  assert.match(a.text('.unit.gym'), /Unterkörper · leicht · verschoben vom/);
  await a.fertig();
  assert.deepEqual([neu(w).leicht, neu(w).k], [1, ['75×6']]);
  // Beim nächsten Mal zählt wieder das letzte normale
  a.T.fakeToday = '2027-03-17';
  a.T.refresh();
  assert.equal(a.T.gymHeute(...(([t]) => [t.ex[0], t])(a.T.gymAktiv().tage.filter(t => t.id === 'uk1'))).s[0][0], 85);
});

test('Im Kalender leicht geplant: Es startet leicht, auf Wunsch doch normal', async () => {
  const w = welt();
  w.lege(KAL, { ...w.lies(KAL), title: 'Unterkörper 1, leicht' });
  const a = await w.oeffne();
  a.T.go({ view: 'kraft' });
  assert.match(a.text('.tag'), /5 Übungen · 10 Sätze.*leicht geplant am Fr 12\.3\..*Kniebeuge\s?2 × 6–8\s?Heute 75 kg/);
  a.klick('.tag [data-a="gstart"]');
  assert.equal(a.T.laeuft().leicht, 1);
  a.klick('[data-a="tende"]');
  a.klick('[data-a="tweg"]');
  assert.match(a.text('.tag .row'), /Training starten\s?Normal starten/);
  a.klick('.tag [data-leicht="0"]');
  assert.deepEqual([a.T.laeuft().leicht, a.T.laeuft().p, saetze(a, 0)[3]], [undefined, KAL.slice(5), '85×8']);
  haken(a, 0, 3);
  await beende(a);
  assert.match(a.text('.unit.gym'), /^Unterkörper 1, leicht\s?Unterkörper · verschoben vom Fr 12\.3\. · \d\d:\d\d Uhr\s?erledigt/);
});

test('Was im Kalender zum Training steht, ist während des Trainings zu sehen, auch bei einem freien', async () => {
  const w = welt();
  w.lege(KAL, { ...w.lies(KAL), struct: 'Langsam ablassen', cond: 'Nur mit frischen Beinen' });
  const a = await starte(w);
  assert.match(a.text(), /Nur mit frischen Beinen\s?Im Kalender: Langsam ablassen\s?Kniebeuge/);
  a.klick('[data-a="tende"]');
  a.klick('[data-a="tweg"]');
  // Ohne Einheit im Kalender steht dort nichts
  a.klick('.list > .row [data-a="gstart"]');
  assert.doesNotMatch(a.text(), /Im Kalender|frischen Beinen/);
  a.klick('[data-a="tende"]');
  a.klick('[data-a="tweg"]');
  w.lege('plan/' + HEUTE + '-gym', { date: HEUTE, sport: 'gym', type: 'kraft', title: 'Zirkel', dur: 1800, struct: '3 Runden' });
  const b = await w.oeffne();
  b.klick('[data-a="gstart"]');
  assert.match(b.text(), /Zirkel.*Im Kalender: 3 Runden/);
});

test('Pausentimer: läuft je Übung, lässt sich verstellen, piept am Ende und zählt danach weiter', async () => {
  const a = await starte(welt()),
    rest = () => a.text('#laeuft [data-rest]');
  assert.equal(a.$('#laeuft').hidden, true);
  haken(a, 0, 3);
  assert.equal(rest(), '3:00');
  const toene = () => a.welt.toene.map(o => Math.abs(+(o.um - a.T.laeuft().pause.bis / 1000).toFixed(1)));
  assert.deepEqual(toene(), [0, 0.3, 0.6]);
  a.klick('[data-a="tpause"][data-n="15"]');
  assert.equal(rest(), '3:15');
  assert.deepEqual(toene(), [0, 0.3, 0.6], 'der Ton zieht mit um');
  a.vorstellen(6e4);
  await warte(300);
  assert.equal(rest(), '2:15');
  a.T.go({ view: 'kalender' });
  assert.match(a.text('#laeuft'), /^Unterkörper 1 läuft\s?Pause 2:15\s?Weiter/);
  a.vorstellen(14e4);
  await warte(300);
  assert.match(a.text('#laeuft'), /Pause vorbei/);
  a.klick('#laeuft button');
  assert.equal(a.T.ui.view, 'training');
  assert.match(a.text('#laeuft'), /^\+0:0\d\s?Weiter geht’s/);
  assert.ok(a.$('#laeuft').classList.contains('um'));
  a.klick('[data-a="tpause"][data-n="15"]');
  assert.equal(rest(), '0:15', 'doch noch etwas länger');
  assert.equal(a.$('#laeuft').classList.contains('um'), false);
  a.klick('[data-a="tweiter"]');
  assert.deepEqual([a.$('#laeuft').hidden, a.welt.toene.length], [true, 0]);
  // Leichtere Übung, kürzere Pause. Ohne Ton wird nichts vorgemerkt
  a.klick('[data-a="tton"]');
  a.welt.toene.splice(0);
  a.klick('[data-a="tauf"][data-d="2"]');
  haken(a, 2, 0);
  assert.equal(rest(), '2:00');
  assert.equal(a.welt.toene.length, 0);
  // Noch nicht wieder angefangen: Nach einer Viertelstunde verschwindet die Pause
  a.vorstellen(18 * 6e4);
  await warte(300);
  await warte(300);
  assert.equal(a.$('#laeuft').hidden, true);
});

test('Haken wieder wegnehmen, aber nicht durch doppeltes Tippen', async () => {
  const a = await starte(welt());
  haken(a, 0, 3);
  haken(a, 0, 3);
  assert.equal(saetze(a, 0)[3], '85×8 ✓');
  a.vorstellen(1000);
  haken(a, 0, 3);
  assert.equal(saetze(a, 0)[3], '85×8');
  assert.equal(a.$('#laeuft').hidden, true, 'die Pause gehörte zu diesem Satz');
});

test('Neustart der App mitten im Training: Stand und Pause sind noch da', async () => {
  const w = welt(),
    speicher = new Map(),
    a = await starte(w, { speicher });
  haken(a, 0, 3);
  a.klick('[data-a="tton"]');
  a.tippe('#r-0-4', '7');
  a.zu();
  const b = await w.oeffne({ speicher });
  assert.equal(b.T.ui.view, 'training');
  assert.deepEqual(saetze(b, 0).slice(3), ['85×8 ✓', '85×7', '85×6']);
  assert.match(b.text('#laeuft [data-rest]'), /^(3:00|2:5\d)$/);
  assert.match(b.text('[data-a="tton"]'), /Ton aus/);
  b.zu();
  // Stunden später: normale Startseite, das Training wartet unten in der Leiste
  const l = JSON.parse(speicher.get('training.laeuft'));
  l.t0 -= 3 * 36e5;
  for (const e of l.ex) for (const x of e.s) if (x.ok) x.ok -= 3 * 36e5;
  speicher.set('training.laeuft', JSON.stringify(l));
  const c = await w.oeffne({ speicher });
  assert.equal(c.T.ui.view, 'start');
  assert.match(c.text('#laeuft'), /Unterkörper 1 läuft/);
  assert.match(c.text('.heute'), /Sweet Spot|Heute/);
  c.T.go({ view: 'kraft' });
  assert.equal(c.$('[data-a="gstart"]'), null, 'es läuft höchstens ein Training');
  c.klick('.tag [data-v="training"]');
  c.klick('[data-a="tende"]');
  assert.match(c.text('#dlg'), /Dauer1 min/, 'Beenden vergessen: Es zählt die Zeit bis zum letzten Satz');
  c.zu();
  // Unlesbarer Stand auf dem Gerät: Die App startet trotzdem
  speicher.set('training.laeuft', '{"d":"2027-03-10","t0":1,"ex":[{"n":"x"}]}');
  assert.equal((await w.oeffne({ speicher })).T.laeuft(), null);
});

test('Bildschirm: bleibt im Training an, auch nach einer Unterbrechung, und danach nicht mehr', async () => {
  const a = await starte(welt()),
    an = async () => (await warte(5), a.welt.sperren.size);
  assert.equal(await an(), 1);
  assert.match(a.text('#wach'), /Bildschirm bleibt an/);
  await a.hintergrund(true);
  assert.equal(await an(), 0, 'der Browser gibt ihn im Hintergrund frei');
  await a.hintergrund(false);
  assert.equal(await an(), 1);
  haken(a, 0, 3);
  assert.equal(await an(), 1, 'nicht bei jeder Berührung eine neue Sperre');
  // Handy vergessen: nach einer halben Stunde ohne Berührung darf er ausgehen
  a.vorstellen(31 * 6e4);
  await warte(300);
  assert.equal(await an(), 0);
  a.klick('[data-a="tauf"]');
  assert.equal(await an(), 1);
  a.T.go({ view: 'start' });
  assert.equal(await an(), 1, 'auch in anderen Ansichten');
  a.T.go({ view: 'training' });
  await beende(a);
  assert.equal(await an(), 0);
});
test('Bildschirm: Lässt das Handy es nicht zu, steht da, was hilft', async () => {
  const w = welt(),
    a = await w.oeffne();
  a.welt.wachVerboten = true;
  a.T.go({ view: 'kraft' });
  a.klick('.tag [data-a="gstart"]');
  await warte(5);
  assert.match(a.text('#wach'), /Bildschirm kann ausgehen.*Energiesparmodus/);
  a.welt.wachVerboten = false;
  haken(a, 0, 3);
  await warte(5);
  assert.match(a.text('#wach'), /Bildschirm bleibt an/);
});

test('Bildschirm: Ältere iPhones sagen auf dem Home-Bildschirm nur, dass er anbleibt', async () => {
  const wach = async (ios, standalone) => {
    const a = await welt().oeffne({ geraet: { userAgent: `Mozilla/5.0 (iPhone; CPU iPhone OS ${ios} like Mac OS X)`, standalone } });
    a.T.go({ view: 'kraft' });
    a.klick('.tag [data-a="gstart"]');
    await warte(5);
    return a.text('#wach');
  };
  for (const v of ['17_6_1', '18_3']) assert.match(await wach(v, true), /Bildschirm kann ausgehen.*ab iOS 18\.4.*Automatische Sperre/, v);
  for (const v of ['18_4', '18_6', '26_1']) assert.match(await wach(v, true), /Bildschirm bleibt an/, v);
  assert.match(await wach('17_6_1', false), /Bildschirm bleibt an/, 'im Browser geht es schon länger');
});

test('Falsche und fehlende Zahlen: Der Satz bleibt offen, und der Grund steht darunter', async () => {
  const a = await starte(welt());
  a.tippe('#kg-0-3', '8o');
  haken(a, 0, 3);
  assert.equal(saetze(a, 0)[3], '85×8');
  assert.match(a.$('#kg-0-3').nextElementSibling.textContent, /^Nicht gespeichert\./);
  a.tippe('#kg-0-3', '80');
  assert.equal(a.$('#kg-0-3').nextElementSibling.textContent, '');
  a.tippe('#r-0-3', '');
  haken(a, 0, 3);
  assert.equal(a.$('#r-0-3').nextElementSibling.textContent, 'Wie viele waren es?');
  a.tippe('#r-0-3', '8');
  haken(a, 0, 3);
  assert.deepEqual(saetze(a, 0).slice(3), ['80×8 ✓', '80×6', '80×6']);
});

test('Während des Trainings: Übung tauschen, weglassen, dazunehmen, Sätze und Pause ändern, auf Wunsch auch im Plan', async () => {
  const w = welt(),
    p = 'gym/zweier-split',
    a = await starte(w),
    alt = w.lies(p);
  // Kniebeuge: ein Satz weniger
  a.klick('[data-a="tsatzweg"][data-d="0"]');
  assert.equal(saetze(a, 0).length, 5);
  for (const n of [3, 4]) haken(a, 0, n);
  // Beinstrecker frei, der Kreuzheben-Platz besetzt: tauschen gegen einen Vorschlag für dieselben Muskeln
  a.klick('[data-a="tmehr"][data-d="1"]');
  assert.match(a.text('#dlg'), /Die letzten Male.*Fr 26\.2\.\s?75 kg × 10, 10, 10/);
  a.klick('#dlg [data-a="ttausch"]');
  assert.match(a.text('#dlg'), /Statt Rumänisches Kreuzheben.*Für dieselben Muskeln/);
  assert.equal(a.$('#dlg [data-id="Beinstrecker"]'), null);
  a.klick('#dlg [data-a="twahl"][data-id="Beinbeuger liegend"]');
  assert.deepEqual(namen(a).slice(0, 3), ['Kniebeuge', 'Beinbeuger liegend', 'Beinstrecker']);
  assert.equal(saetze(a, 1)[0], '40×12', 'mit dem Verlauf aus Unterkörper 2');
  // Beinstrecker: andere Pause und ein Hinweis, der gleich im Plan steht
  a.klick('[data-a="tauf"][data-d="2"]');
  a.klick('[data-a="tmehr"][data-d="2"]');
  a.klick('input[name="tu-p"][value="150"]');
  a.tippe('#tu-info', 'Sitz 6');
  a.klick('#f-tueb .pri');
  haken(a, 2, 0);
  assert.equal(a.text('#laeuft [data-rest]'), '2:30');
  // Waden heute weglassen, rückgängig und noch einmal
  const weg = () => (a.klick('[data-a="tmehr"][data-d="3"]'), a.klick('[data-a="tlass"]'));
  a.klick('[data-a="tauf"][data-d="3"]');
  weg();
  assert.equal(namen(a).includes('Wadenheben stehend'), false);
  rueckgaengig(a);
  assert.equal(namen(a)[3], 'Wadenheben stehend');
  weg();
  // Eine eigene Übung dazu, die die App nicht kennt: Sie fragt nach dem Gewicht
  a.klick('.tri > .row [data-a="ttausch"]');
  a.tippe('#tw-n', 'Schlitten schieben');
  a.klick('#f-twahl .pri');
  assert.equal(namen(a).at(-1), 'Schlitten schieben');
  haken(a, 4, 0);
  assert.equal(a.$('#kg-4-0').nextElementSibling.textContent, 'Trag das Gewicht ein. Ohne Gewicht: 0.');
  a.tippe('#kg-4-0', '40');
  haken(a, 4, 0);
  await a.fertig();
  assert.equal(w.lies(p).tage[1].ex[2].info, 'Sitz 6');

  // Inzwischen hat Claude den Plan an anderer Stelle geändert. Das bleibt
  const claude = w.lies(p);
  claude.info = 'von Claude';
  claude.tage[1].ex[0].w = [5, 7];
  w.lege(p, claude);
  a.klick('[data-a="tende"]');
  assert.match(
    a.text('#dlg'),
    /Kniebeuge mit 2 statt 3 Sätzen, Beinbeuger liegend statt Rumänisches Kreuzheben, Beinstrecker mit 2:30 statt 2:00 Pause, Schlitten schieben ist neu dabei, Wadenheben stehend fällt weg/
  );
  assert.equal(a.$('#te-plan').checked, false, 'der Plan ändert sich nur auf Wunsch');
  a.T.$('#dlg').close();
  await a.fertig();
  a.klick('[data-a="tende"]');
  a.klick('#te-plan');
  a.klick('#f-tende .pri');
  await a.fertig();
  const neuerPlan = w.lies(p);
  assert.equal(neuerPlan.info, 'von Claude');
  assert.deepEqual(neuerPlan.tage[1].ex, [
    { ...alt.tage[1].ex[0], s: 2, w: [5, 7] },
    { n: 'Beinbeuger liegend', s: 3, w: [10, 12], p: 120 },
    { n: 'Beinstrecker', s: 3, w: [10, 12], p: 150, st: 2.5, info: 'Sitz 6' },
    alt.tage[1].ex[4],
    { n: 'Schlitten schieben', s: 3, w: [8, 12], p: 120 }
  ]);
  assert.deepEqual([neuerPlan.tage[0], neuerPlan.tage[2]], [alt.tage[0], alt.tage[2]]);
  assert.deepEqual(neu(w).k, ['85×8 85×6', '50×11', '40×8']);
});

test('Mitten in einer Übung tauschen: Gemachte Sätze zählen, die offenen übernimmt die neue', async () => {
  const w = welt(),
    a = await starte(w);
  for (const n of [0, 1, 2, 3]) haken(a, 0, n);
  a.klick('[data-a="tmehr"][data-d="0"]');
  a.klick('#dlg [data-a="ttausch"]');
  a.klick('#dlg [data-a="twahl"][data-id="Beinpresse"]');
  assert.deepEqual(namen(a).slice(0, 2), ['Kniebeuge', 'Beinpresse']);
  assert.deepEqual([saetze(a, 0).length, saetze(a, 1).length], [4, 2]);
  assert.match(a.text('#laeuft'), /Beinpresse, Satz 1/, 'die Pause läuft weiter');
  a.klick('[data-a="trir"][data-n="2"]');
  await beende(a);
  assert.deepEqual([neu(w).k, neu(w).rir], [['85×8'], ['2']]);
});

test('Freies Training ohne Plan: eigener Name, der Kalender bleibt, wie er ist', async () => {
  const w = welt(),
    kal = w.lies(KAL),
    a = await w.oeffne();
  a.T.go({ view: 'kraft' });
  a.klick('.list > .row [data-a="gstart"]');
  assert.match(a.text(), /Krafttraining\s?0:00 · 0 von 0 Sätzen.*Noch keine Übung/);
  a.klick('[data-a="tende"]');
  assert.match(a.text('#dlg'), /Noch ist kein Satz abgehakt/);
  a.klick('#dlg [data-a="close"]');
  a.klick('[data-a="ttausch"]');
  a.klick('#dlg [data-a="twahl"][data-id="Klimmzüge"]');
  haken(a, 0, 0);
  a.klick('[data-a="tende"]');
  a.tippe('#te-name', 'Im Park');
  a.tippe('#te-min', '25');
  a.klick('#f-tende .pri');
  await a.fertig();
  const o = neu(w);
  assert.deepEqual([o.name, o.sec, o.art, o.gp, o.gt], ['Im Park', 1500, 'kraft', undefined, undefined]);
  assert.deepEqual(w.lies(KAL), kal);
});

test('Verwerfen speichert nichts und lässt sich rückgängig machen', async () => {
  const w = welt(),
    vorher = w.inhalt(),
    a = await starte(w);
  haken(a, 0, 3);
  a.klick('[data-a="tende"]');
  a.klick('#dlg [data-a="tweg"]');
  assert.deepEqual([a.T.ui.view, a.T.laeuft()], ['kraft', null]);
  rueckgaengig(a);
  assert.deepEqual([a.T.ui.view, saetze(a, 0)[3]], ['training', '85×8 ✓']);
  a.klick('[data-a="tende"]');
  a.klick('#dlg [data-a="tweg"]');
  await a.fertig();
  assert.deepEqual(w.inhalt(), vorher);
});

test('Ohne Netz trainieren: Gespeichert wird, sobald es wieder da ist', async () => {
  const w = welt(),
    a = await starte(w);
  a.welt.netz = false;
  haken(a, 0, 3);
  a.klick('[data-a="tende"]');
  a.klick('#f-tende .pri');
  await a.fertig();
  assert.equal(neu(w), undefined);
  assert.match(a.text(), /Unterkörper 1/);
  a.welt.netz = true;
  await a.fertig();
  assert.equal(neu(w).name, 'Unterkörper 1');
  assert.equal(w.lies(KAL).status, 'done');
});

test('Neue Daten von anderen Geräten stören ein laufendes Training nicht', async () => {
  const w = welt(),
    a = await starte(w),
    feld = a.$('#kg-0-3');
  a.klick(feld);
  w.lege('day/' + HEUTE, { date: HEUTE, legs: 2 });
  a.T.ACT.sync();
  await warte(300);
  assert.ok(a.S.day.get(HEUTE), 'ist angekommen');
  assert.ok(feld.isConnected && a.doc.activeElement === feld);
  // Derselbe Browser in einem zweiten Fenster: Dort beendet, dann ist es hier auch zu Ende
  a.doc.activeElement.blur();
  a.welt.fenster.melde('storage', { key: 'training.laeuft' });
  assert.ok(a.T.laeuft());
});
