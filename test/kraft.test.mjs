// Krafttraining ohne Oberfläche: Übungen erkennen, Vorschläge, nächstes Training, Bestwerte, Pläne aus dem Verlauf
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { D, K, T } from '../scripts/lib/daten.mjs';

const HEUTE = '2027-03-10';
// Eine Krafteinheit: einheit('2027-03-08', 'Oberkörper 1', { Bankdrücken: '60×8 60×8' })
let nr = 0;
const einheit = (date, name, uebungen, mehr = {}) => ({
    ...{ id: 'g' + ++nr, date, start: '18:00', sport: 'gym', name, sec: 3600 },
    ...T.actGym(
      {},
      Object.entries(uebungen).flatMap(([n, s]) => T.leseSaetze(s).map(([weight, reps]) => ({ exercise_name: n, weight, reps })))
    ),
    ...mehr
  }),
  plan = (tage, mehr = {}) => K.plan({ id: 'p1', name: 'Plan', tage, ...mehr }),
  // Vorschlag für eine Übung nach diesen Einheiten: [[Tag, Sätze], …]
  vorschlag = (ex, verlauf, name = 'Bankdrücken') => {
    const t = plan([{ id: 't1', name: 'A', ex: [{ n: name, s: 3, w: [6, 8], ...ex }] }]).tage[0],
      v = K.verlauf(verlauf.map(([d, s, tr = 'A', mehr]) => einheit(d, tr, { [name]: s }, mehr)));
    return K.vorschlag(t.ex[0], v.get(K.key(name)) || [], t, HEUTE);
  };

/* ---------- Übungen ---------- */
test('Übungen: Muskeln und Pause aus deutschen und englischen Namen', () => {
  const soll = {
    Kniebeuge: ['quad', 180],
    Squat: ['quad', 180],
    Deadlift: ['ham', 180],
    'Romanian Deadlift': ['ham', 150],
    Beinpresse: ['quad', 180],
    'Leg Extension': ['quad', 120],
    'Lying Leg Curl': ['ham', 120],
    'Standing Calf Raise': ['waden', 120],
    Bankdrücken: ['brust', 180],
    'Incline Dumbbell Bench Press': ['brust', 150],
    'Incline Dumbbell Curl': ['bizeps', 120],
    'Cable Crossover': ['brust', 120],
    'Assisted Chin-Up': ['ruecken', 150],
    'Wide Pull-Up': ['ruecken', 180],
    Latzug: ['ruecken', 150],
    'Seated Cable Row': ['ruecken', 150],
    'Lateral Raise': ['schulter', 120],
    Schulterdrücken: ['schulter', 180],
    'Overhead Press': ['schulter', 180],
    'Reverse Butterfly': ['schulter', 120],
    'Butterfly Reverse': ['schulter', 120],
    'Seated Barbell Press': ['schulter', 180],
    'Seated Leg Press': ['quad', 180],
    'Seated Chest Press': ['brust', 150],
    'Hip Stability': ['po', 120],
    'Cable Kickback': ['po', 120],
    'Triceps Kickback': ['trizeps', 120],
    'Triceps Pushdown': ['trizeps', 120],
    'Overhead Triceps Extension': ['trizeps', 120],
    'Hanging Leg Raise': ['rumpf', 120],
    'Cable Crunch': ['rumpf', 120],
    'Face Pull': ['schulter', 120],
    'Hip Thrust': ['po', 150]
  };
  for (const [n, [m, p]] of Object.entries(soll)) {
    const u = K.uebung(n);
    assert.deepEqual([u.haupt[0], K.PAUSE[u.schwer]], [m, p], n);
  }
  for (const n of K.UEBUNGEN) assert.ok(K.uebung(n).haupt.length, n + ' gehört zu einer Muskelgruppe');
  assert.deepEqual(K.uebung('Mondspaziergang').haupt, []);
});
test('Texte: Gewichte mit so vielen Nachkommastellen wie nötig, gleiche Sätze zusammengefasst', () => {
  assert.deepEqual([60, 62.5, 61.25, 1250].map(K.zahl), ['60', '62,5', '61,25', '1.250']);
  assert.equal(K.saetze([[60, 8], [60, 7], [55, 10]]), '60 kg × 8, 7 · 55 kg × 10'); // prettier-ignore
  assert.equal(K.saetze([[0, 12], [0, 10]]), '12, 10 Wdh.'); // prettier-ignore
  assert.equal(K.saetze([[0, 45]], 'Unterarmstütz'), '45 s');
  assert.deepEqual([90, 120, 150].map(K.pause), ['1:30', '2:00', '2:30']);
  assert.deepEqual(['Oberkörper 1', 'Unterkörper 2, leicht', 'Unterkörper 2 (leicht)', 'Ganzkörper A', 'Drücken'].map(K.kurz), [
    'OK 1',
    'UK 2',
    'UK 2',
    'GK A',
    'Drücke'
  ]);
});

/* ---------- Trainingsplan lesen ---------- */
test('Trainingsplan: fehlende und falsche Werte werden zu gültigen, nichts wirft einen Fehler', () => {
  const p = K.plan({
    id: 'x',
    seit: 'gestern',
    tage: [
      null,
      7,
      { ex: [{ n: 'Kniebeuge' }, { n: 'Curls', s: '4', w: 10, p: 'lang', kg: '12.5' }, null, { s: 99, w: [12, 8], p: -3, kg: -1 }] }
    ],
    aus: ['x', ['2027-03-01', 't1'], [1, 2]]
  });
  assert.deepEqual([p.name, p.seit, p.aus.length, p.tage.length], ['Trainingsplan', '', 1, 1]);
  const [t] = p.tage;
  assert.deepEqual([t.id, t.name, t.type, t.i, t.plan], ['t3', 'Training 3', 'kraft', 2, 'x']);
  assert.deepEqual(
    t.ex.map(e => [e.i, e.n, e.s, e.w, e.p, e.kg]),
    [
      [0, 'Kniebeuge', 3, [8, 12], 180, null],
      [1, 'Curls', 4, [10, 10], 120, 12.5],
      [3, 'Übung', 3, [8, 12], 120, null]
    ]
  );
  assert.deepEqual(K.plan({ id: 'leer' }).tage, []);
});
test('Aktiv ist immer genau ein Plan: der zuletzt aktivierte, auch wenn der nächste schon bereitsteht', () => {
  const l = [{ id: 'a', seit: '2027-01-04' }, { id: 'b', seit: '2027-03-01T18:30' }, { id: 'c', seit: '2027-04-01' }, { id: 'd' }].map(
      K.plan
    ),
    aktiv = jetzt => K.aktiv(l, jetzt).id;
  assert.equal(aktiv('2027-03-10T08:00'), 'b');
  assert.equal(aktiv('2027-03-01T18:00'), 'a');
  assert.equal(aktiv('2027-04-01T00:10'), 'c');
  assert.equal(aktiv('2026-01-01T00:00'), 'd');
  assert.equal(K.aktiv([], '2027-03-10T08:00'), null);
});

/* ---------- Vorschlag ---------- */
test('Vorschlag: erst mehr Wiederholungen, dann mehr Gewicht', () => {
  const v = vorschlag({}, [['2027-03-03', '60×8 60×7 60×6']]);
  assert.deepEqual([v.art, v.s, v.t], ['wdh', [[60, 8], [60, 8], [60, 6]], 'Eine Wiederholung mehr als letztes Mal.']); // prettier-ignore
  const w = vorschlag({}, [['2027-03-03', '60×8 60×8 60×8']]);
  assert.deepEqual([w.art, w.s, w.t], ['mehr', [[62.5, 6], [62.5, 6], [62.5, 6]], 'Letztes Mal alle Sätze mit 8: 2,5 kg mehr.']); // prettier-ignore
  // Ein Satz weniger als geplant: noch nicht steigern
  assert.deepEqual(vorschlag({}, [['2027-03-03', '60×8 60×8']]).s, [[60, 8], [60, 8], [60, 8]]); // prettier-ignore
  // Eigene Steigerung aus dem Plan
  assert.deepEqual(vorschlag({ st: 1.25 }, [['2027-03-03', '60×8 60×8 60×8']]).s[0], [61.25, 6]);
});
test('Vorschlag: die Steigerung kommt aus den bisherigen Gewichten', () => {
  const l = [40, 42, 44, 46].map((kg, i) => [D.add('2027-02-10', 7 * i), `${kg}×8 ${kg}×8 ${kg}×8`]);
  assert.deepEqual(vorschlag({}, l).s[0], [48, 6]);
  assert.equal(K.schritt('Kniebeuge'), 5);
  assert.equal(K.schritt('Bankdrücken'), 2.5);
  assert.equal(K.schritt('Seitheben'), 1);
});
test('Vorschlag: Wurde es noch nie schwerer, passt die Steigerung zu den Gewichten, die es dort gibt', () => {
  const schritt = (n, ...l) => K.schritt(n, reihe(n, ...l));
  assert.equal(schritt('Seitheben an der Maschine', '50×12 45×12 40×12', '50×12 45×11 40×12'), 5);
  assert.equal(schritt('Beinstrecker', '80×10 80×9'), 5, '81 kg gibt es an der Maschine nicht');
  assert.equal(schritt('Rudern an der Maschine', '40×12 35×12 30×12'), 5);
  assert.equal(schritt('Bizepscurls', '14×8 12×8'), 2);
  assert.equal(schritt('Bizepscurls', '15×11 12.5×11'), 2.5);
  assert.equal(schritt('Schulterdrücken mit Kurzhanteln', '22×8 22×7'), 2, 'gerade Kurzhanteln');
  assert.equal(schritt('Seitheben', '10×12 10×11'), 1, '5 kg wären bei kleinen Gewichten zu viel');
  assert.equal(schritt('Bankdrücken', '60×8 60×8'), 2.5, 'ein einziges Gewicht sagt an der Langhantel nichts');
  assert.equal(schritt('Klimmzüge', '0×8 0×7'), 2.5);
  // Einmal viel schwerer war etwas anderes, es zählt das Gewicht vom letzten Mal
  assert.equal(schritt('Klimmzüge', '70×12', '12.5×4 7.5×7'), 2.5);
  // Auch leichter geht es nur auf ein Gewicht, das es gibt: 90 % von 80 kg wären 72
  const t = K.leicht(plan([{ id: 't1', name: 'A', ex: [{ n: 'Beinstrecker', s: 3, w: [8, 10] }] }]).tage[0]),
    l = K.verlauf([einheit('2027-03-03', 'A', { Beinstrecker: '80×10 80×10 80×9' })]).get('beinstrecker');
  assert.deepEqual(K.vorschlag(t.ex[0], l, t, HEUTE).s, [[70, 8], [70, 8]]); // prettier-ignore
});
test('Vorschlag: Ging der erste Satz über das Ziel hinaus, steht da, warum es heute weniger sind', () => {
  const v = vorschlag({}, [['2027-03-03', '60×9 60×7 60×6']]);
  assert.deepEqual([v.s, v.t], [[[60, 8], [60, 8], [60, 6]], 'Höchstens 8 je Satz, dafür in einem anderen eine mehr.']); // prettier-ignore
  assert.equal(vorschlag({}, [['2027-03-03', '60×10 60×8 60×8']]).art, 'mehr');
});
test('Vorschlag: zum ersten Mal, Startgewicht und ein neues Gewicht im Plan', () => {
  const neu = vorschlag({}, []);
  assert.deepEqual([neu.art, neu.s], ['neu', [[null, 6], [null, 6], [null, 6]]]); // prettier-ignore
  assert.deepEqual(vorschlag({}, [], 'Klimmzüge').s[0], [0, 6], 'ohne Zusatzgewicht üblich');
  assert.deepEqual(vorschlag({ kg: 50 }, []).s[0], [50, 6]);
  const l = [['2027-03-03', '60×8 60×8 60×8']];
  assert.deepEqual(vorschlag({ kg: 50 }, l).s[0], [62.5, 6], 'Startgewicht gilt nur ohne Verlauf');
  const ab = vorschlag({ kg: 50, ab: '2027-03-08' }, l);
  assert.deepEqual([ab.s[0], ab.t], [[50, 6], 'Im Plan auf 50 kg gesetzt.']);
  assert.deepEqual(vorschlag({ kg: 50, ab: '2027-03-01' }, l).s[0], [62.5, 6], 'seitdem schon trainiert');
  assert.deepEqual(vorschlag({ kg: 50, ab: '2027-03-15' }, l).s[0], [62.5, 6], 'gilt erst später');
  // Am selben Tag nach dem Training geändert: Es zählt die Uhrzeit, trainiert wurde um 18 Uhr
  assert.deepEqual(vorschlag({ kg: 50, ab: '2027-03-03T19:30' }, l).s[0], [50, 6]);
  assert.deepEqual(vorschlag({ kg: 50, ab: '2027-03-03T17:00' }, l).s[0], [62.5, 6]);
});
test('Vorschlag: nach langer Pause und nach zwei zu schweren Malen leichter', () => {
  const pause = vorschlag({}, [['2027-01-27', '60×8 60×8 60×8']]);
  assert.deepEqual([pause.art, pause.s[0]], ['weniger', [55, 8]]);
  assert.match(pause.t, /^6 Wochen Pause/);
  const schwer = vorschlag({}, [['2027-02-24', '70×5 70×5 70×4'], ['2027-03-03', '70×5 70×4 70×4']]); // prettier-ignore
  assert.deepEqual([schwer.art, schwer.s[0]], ['weniger', [67.5, 6]]);
  assert.equal(vorschlag({}, [['2027-03-03', '70×5 70×5 70×4']]).art, 'wdh', 'einmal reicht nicht');
});
test('Vorschlag: anderer Wiederholungsbereich wird umgerechnet', () => {
  const v = vorschlag({ w: [6, 8] }, [['2027-03-03', '50×15 50×14 50×12']]);
  assert.deepEqual([v.art, v.s[0]], ['start', [57.5, 6]]);
  assert.match(v.t, /^Aus 50 kg × 15 umgerechnet auf 6 bis 8 Wiederholungen/);
});
test('Vorschlag: bei Unterstützung ist weniger Gewicht mehr, ohne Gewicht zählen Wiederholungen', () => {
  const hilfe = vorschlag({ st: 5 }, [['2027-03-03', '20×8 20×8 20×8']], 'Assisted Chin-Up');
  assert.deepEqual([hilfe.s[0], hilfe.t], [[15, 6], 'Letztes Mal alle Sätze mit 8: 5 kg weniger Hilfe.']);
  assert.deepEqual(vorschlag({ st: 5 }, [['2027-03-03', '3×8 3×8 3×8']], 'Assisted Chin-Up').s[0], [0, 6]);
  // Ein Satz geht schon ohne Hilfe oder ohne Zusatzgewicht: Dort zählen die Wiederholungen weiter
  assert.deepEqual(vorschlag({ st: 5 }, [['2027-03-03', '0×8 10×8 10×8']], 'Assisted Chin-Up').s, [[0, 9], [5, 6], [5, 6]]); // prettier-ignore
  assert.deepEqual(vorschlag({ st: 2.5 }, [['2027-03-03', '0×8 5×8 0×8']], 'Klimmzüge').s, [[0, 9], [7.5, 6], [0, 9]]); // prettier-ignore
  const frei = vorschlag({}, [['2027-03-03', '0×8 0×8 0×8']], 'Klimmzüge');
  assert.deepEqual(frei.s, [[0, 9], [0, 8], [0, 8]]); // prettier-ignore
  assert.match(frei.t, /Zusatzgewicht/);
  assert.deepEqual(vorschlag({ w: [40, 60] }, [['2027-03-03', '0×45 0×45 0×40']], 'Unterarmstütz').s, [[0, 50], [0, 45], [0, 40]]); // prettier-ignore
});
test('Vorschlag: viel Luft in Reserve heißt mehr Gewicht', () => {
  const l = rir => [['2027-03-03', '60×6 60×6 60×6', 'A', { rir: [rir] }]];
  assert.equal(vorschlag({ rir: 2 }, l('4 4 4')).art, 'mehr');
  assert.equal(vorschlag({ rir: 2 }, l('4 4 3')).art, 'wdh');
  assert.equal(vorschlag({ rir: 2 }, l('4 – 4')).art, 'wdh');
});
test('Vorschlag: dieselbe Übung in einem anderen Training zählt nur, wenn es keine eigene gibt', () => {
  const l = [['2027-03-03', '70×8 70×8 70×8', 'A'], ['2027-03-08', '50×8 50×8 50×8', 'B']]; // prettier-ignore
  assert.deepEqual(vorschlag({}, l).s[0], [72.5, 6]);
  assert.deepEqual(vorschlag({}, l.slice(1)).s[0], [52.5, 6]);
  assert.equal(vorschlag({}, [['2026-12-01', '70×8 70×8 70×8', 'A'], l[1]]).x.d, '2027-03-08', 'die eigene ist zu lange her');
});
test('Leichtes Training: ein Satz und gut 10 % Gewicht weniger, ohne Gewicht weniger Wiederholungen', () => {
  const leicht = (ex, verlauf, name = 'Bankdrücken') => {
    const t = K.leicht(plan([{ id: 't1', name: 'A', ex: [{ n: name, s: 3, w: [6, 8], ...ex }] }]).tage[0]),
      v = K.verlauf(verlauf.map(s => einheit('2027-03-03', 'A', { [name]: s })));
    return K.vorschlag(t.ex[0], v.get(K.key(name)) || [], t, HEUTE);
  };
  const v = leicht({}, ['60×8 60×8 60×8']);
  assert.deepEqual([v.art, v.s, v.t, v.x.d], ['leicht', [[55, 6], [55, 6]], 'Leicht: weniger Gewicht als sonst.', '2027-03-03']); // prettier-ignore
  assert.deepEqual(leicht({ st: 5 }, ['50×6 50×6 50×6'], 'Assisted Chin-Up').s, [[55, 6], [55, 6]]); // prettier-ignore
  assert.equal(leicht({ st: 5 }, ['50×6 50×6 50×6'], 'Assisted Chin-Up').t, 'Leicht: mehr Hilfe als sonst.');
  assert.deepEqual(leicht({}, ['0×10 0×9 0×8'], 'Klimmzüge').s, [[0, 6], [0, 6]]); // prettier-ignore
  assert.deepEqual(leicht({ w: [40, 60] }, ['0×45 0×45 0×40'], 'Unterarmstütz').s, [[0, 35], [0, 30]]); // prettier-ignore
  assert.deepEqual(leicht({ st: 2.5 }, ['2.5×8 2.5×8 2.5×8'], 'Seitheben').s, [[2.5, 6], [2.5, 6]], 'nie auf 0 kg'); // prettier-ignore
  assert.deepEqual(leicht({ s: 1 }, []).s, [[null, 6]], 'ein Satz bleibt immer, zum ersten Mal ohne Gewicht');
});
test('Nach einem leichten Training geht es vom letzten normalen aus weiter', () => {
  const l = (d, ...mehr) => [[d, '60×8 60×8 60×8'], ...mehr, ['2027-03-03', '55×6 55×6', 'A', { leicht: 1 }]];
  const v = vorschlag({}, l('2027-02-24'));
  assert.deepEqual([v.s, v.x.d], [[[62.5, 6], [62.5, 6], [62.5, 6]], '2027-02-24']); // prettier-ignore
  assert.equal(vorschlag({}, l('2027-01-27')).art, 'mehr', 'keine lange Pause: Leicht trainiert ist auch trainiert');
  assert.equal(vorschlag({}, l('2027-01-27').slice(1)).x.d, '2027-03-03', 'gibt es nur leichte, dann die');
  const V = K.verlauf(
    [40, 42.5, 45, 47.5, 40].map((kg, i) =>
      einheit(D.add('2027-02-03', 7 * i), 'A', { Bankdrücken: `${kg}×8` }, i > 3 ? { leicht: 1 } : {})
    )
  );
  const [r] = K.reihen(V);
  assert.deepEqual([r.l.length, K.trend(r.l).t], [4, '+12 %'], 'im Rückblick fehlt es');
  assert.equal(K.schritt('Bankdrücken', V.get('bankdrücken')), 2.5);
  // In den ersten Plan aus den eigenen Trainings kommt es auch nicht
  assert.deepEqual(
    K.ausVerlauf([einheit('2027-02-24', 'A', { Dips: '0×8 0×8 0×8' }), einheit('2027-03-03', 'A', { Dips: '0×5 0×5' }, { leicht: 1 })])[0]
      .ex[0],
    { n: 'Dips', s: 3, w: [6, 8], p: 150 }
  );
});
test('Leicht geplant ist ein Training, wenn es neben seinem Namen im Titel steht', () => {
  const soll = (title, name) => K.sollLeicht({ title }, { name });
  assert.deepEqual(
    ['Oberkörper 1, leicht', 'Oberkörper 1 (Entlastung)', 'Deload: Oberkörper 1', 'Oberkörper 1', 'Vielleicht Oberkörper 1'].map(x =>
      soll(x, 'Oberkörper 1')
    ),
    [true, true, true, false, false]
  );
  assert.equal(soll('Oberkörper leicht', 'Oberkörper leicht'), false, 'so heißt es immer');
  assert.equal(soll('Oberkörper leicht, Entlastung', 'Oberkörper leicht'), true);
});

/* ---------- Reihenfolge ---------- */
const vier = mehr =>
    plan(
      ['Oberkörper 1', 'Unterkörper 1', 'Oberkörper 2', 'Unterkörper 2'].map((name, i) => ({ id: 't' + (i + 1), name })),
      mehr
    ),
  kal = (date, title, mehr = {}) => ({ id: date + '-gym', date, sport: 'gym', type: 'ok', title, ...mehr }),
  naechstes = (p, acts, k = []) => K.naechstes(p, acts, k, HEUTE).tag.name;
test('Nächstes Training: der Reihe nach, übersprungene zählen mit, am Ende geht es von vorn los', () => {
  assert.equal(naechstes(vier(), []), 'Oberkörper 1');
  const a = einheit('2027-03-08', 'Oberkörper 1', { Rudern: '50×8' });
  assert.equal(naechstes(vier(), [a]), 'Unterkörper 1');
  assert.equal(naechstes(vier({ aus: [['2027-03-09T18:00', 't2']] }), [a]), 'Oberkörper 2');
  assert.equal(naechstes(vier({ aus: [['2027-03-07T18:00', 't4']] }), [a]), 'Unterkörper 1', 'älter als die Einheit');
  assert.equal(naechstes(vier(), [einheit('2027-03-09', 'Umbenannt', { Rudern: '50×8' }, { gp: 'p1', gt: 't4' })]), 'Oberkörper 1');
  assert.equal(naechstes(vier(), [a, einheit('2027-03-09', 'Schwimmbad', { Rudern: '50×8' })]), 'Unterkörper 1', 'gehört nicht zum Plan');
  assert.equal(K.naechstes(plan([]), [], [], HEUTE), null);
});
test('Nächstes Training: Der Kalender geht vor, solange die Einheit von heute offen ist', () => {
  const a = einheit('2027-03-08', 'Oberkörper 1', { Rudern: '50×8' }),
    k = [kal(HEUTE, 'Oberkörper 2, leicht')];
  assert.equal(naechstes(vier(), [a], k), 'Oberkörper 2');
  assert.equal(K.naechstes(vier(), [a], k, HEUTE).p.id, HEUTE + '-gym');
  assert.equal(naechstes(vier(), [a, einheit(HEUTE, 'Oberkörper 2', { Rudern: '50×8' })], k), 'Unterkörper 2', 'schon gemacht');
  assert.equal(naechstes(vier(), [a], [kal(HEUTE, 'Unterkörper 1', { status: 'skipped' })]), 'Oberkörper 2');
  assert.equal(naechstes(vier(), [a], [kal(HEUTE, 'Yoga')]), 'Unterkörper 1');
});
test('Einheit im Kalender zu einem Training: heute, dann die nächste, dann die verpasste dieser Woche', () => {
  const t = vier().tage[1],
    finde = (...l) => (K.imKalender(t, l, HEUTE) || {}).date;
  assert.equal(finde(kal('2027-03-09', 'Unterkörper 1'), kal('2027-03-12', 'Unterkörper 1')), '2027-03-12');
  assert.equal(finde(kal('2027-03-09', 'Unterkörper 1')), '2027-03-09');
  assert.equal(finde(kal('2027-03-07', 'Unterkörper 1'), kal('2027-03-15', 'Unterkörper 1')), undefined, 'andere Wochen');
  assert.equal(finde(kal(HEUTE, 'Unterkörper 1', { status: 'done' }), kal(HEUTE, 'Unterkörper 2')), undefined);
});

/* ---------- Laufendes Training ---------- */
const MS = new Date(2027, 2, 10, 18, 0).getTime();
test('Training beginnen und beenden: nur abgehakte Arbeitssätze zählen, das Format passt zu den alten Einheiten', () => {
  const p = plan([
      {
        id: 't1',
        name: 'Oberkörper 1',
        type: 'ok',
        ex: [
          { n: 'Bankdrücken', s: 2, w: [6, 8], p: 180, kg: 60, auf: 2, rir: 2 },
          { n: 'Rudern', s: 2, w: [8, 10], p: 150, kg: 50 },
          { n: 'Seitheben', s: 1, w: [12, 15], p: 120, kg: 10 }
        ]
      }
    ]),
    L = K.beginne({ id: 'ich-1', t: p.tage[0], v: new Map(), heute: HEUTE, ms: MS, p: kal(HEUTE, 'Oberkörper 1') });
  assert.deepEqual([L.d, L.gp, L.gt, L.p, L.art, L.ex.length], [HEUTE, 'p1', 't1', HEUTE + '-gym', 'ok', 3]);
  assert.deepEqual(
    L.ex[0].s.map(s => [s.kg, s.r, s.w]),
    [[30, 8, 1], [45, 4, 1], [60, 6, undefined], [60, 6, undefined]] // prettier-ignore
  );
  assert.equal(K.fertig(L, 3600), null, 'noch nichts gemacht');
  L.ex[0].s.forEach((s, i) => (s.ok = MS + 6e4 * i));
  Object.assign(L.ex[0].s[2], { r: 8, q: 1 });
  Object.assign(L.ex[1].s[0], { kg: 52.5, r: 9, ok: MS + 20 * 6e4 });
  assert.equal(K.sekunden(L, MS + 25 * 6e4), 1500);
  assert.equal(K.sekunden(L, MS + 5 * 36e5), 1200, 'Beenden vergessen: bis zum letzten Satz');
  const a = K.fertig(L, 1500, 'Gut');
  assert.deepEqual(a, {
    ...{ id: 'ich-1', date: HEUTE, start: '18:00', sport: 'gym', type: 'WeightTraining', name: 'Oberkörper 1', sec: 1500, src: 'ich' },
    ...{ art: 'ok', gp: 'p1', gt: 't1', txt: 'Gut', sets: 3, vol: 1313, mus: {} },
    ex: [['Bankdrücken', 2, 60, 8, 76], ['Rudern', 1, 52.5, 9, 68]], // prettier-ignore
    k: ['60×8 60×6', '52.5×9'],
    rir: ['1 –', '–']
  });
  const v = K.verlauf([a]);
  assert.deepEqual([v.get('bankdrücken')[0].s, v.get('bankdrücken')[0].rir], [[[60, 8], [60, 6]], [1, null]]); // prettier-ignore
});
test('Freies Training: ohne Plan, dieselbe Übung zweimal wird zusammengefasst', () => {
  const L = K.beginne({ id: 'ich-2', v: new Map(), heute: HEUTE, ms: MS });
  assert.deepEqual([L.name, L.ex, L.gp], ['Krafttraining', [], undefined]);
  const s = (kg, r) => ({ kg, r, ok: MS });
  L.ex = [
    { n: 'Dips', w: [8, 12], p: 150, s: [s(0, 12)] },
    { n: 'Rudern', w: [8, 12], p: 150, s: [s(50, 10)] },
    { n: 'Dips', w: [8, 12], p: 150, s: [s(0, 10)] }
  ];
  assert.deepEqual(K.fertig(L, 1800).k, ['0×12 0×10', '50×10']);
});
test('Unterschiede zum Plan: Text und neuer Stand, unbekannte Felder und eigene Hinweise bleiben', () => {
  const ex = [
      { n: 'Bankdrücken', s: 3, w: [6, 8], p: 180, kg: 60, extra: 'von Claude' },
      { n: 'Rudern', s: 3, w: [8, 10], p: 150, info: 'Sitz 4' },
      { n: 'Seitheben', s: 3, w: [12, 15] }
    ],
    t = plan([{ id: 't1', name: 'A', ex }]).tage[0],
    neu = () => K.beginne({ id: 'x', t, v: new Map(), heute: HEUTE, ms: MS });
  assert.deepEqual(K.anders(ex, neu()), { t: [], ex });
  const L = neu();
  L.ex[0].s.push({ kg: 60, r: 6 });
  L.ex[0].p = 200;
  L.ex[1].n = 'Rudern am Kabel';
  L.ex.splice(2, 1);
  L.ex.push({ n: 'Dips', w: [8, 12], p: 150, s: [{ kg: 0, r: 8 }] });
  const a = K.anders(ex, L);
  assert.deepEqual(a.t, [
    'Bankdrücken mit 3:20 statt 3:00 Pause',
    'Bankdrücken mit 4 statt 3 Sätzen',
    'Rudern am Kabel statt Rudern',
    'Dips ist neu dabei',
    'Seitheben fällt weg'
  ]);
  assert.deepEqual(a.ex, [
    { n: 'Bankdrücken', s: 4, w: [6, 8], p: 200, kg: 60, extra: 'von Claude' },
    { n: 'Rudern am Kabel', s: 3, w: [8, 10], p: 150 },
    { n: 'Dips', s: 1, w: [8, 12], p: 150 }
  ]);
});

/* ---------- Verlauf und Bestwerte ---------- */
test('Verlauf: umbenannte Übungen behalten ihre alten Einheiten, „Unknown“ zählt nicht', () => {
  const p = plan([{ name: 'A', ex: [{ n: 'Kreuzheben', alt: ['Deadlift'] }] }]),
    v = K.verlauf(
      [
        einheit('2027-03-01', 'A', { Deadlift: '100×5', Unknown: '10×10' }),
        einheit('2027-03-08', 'A', { kreuzheben: '105×5' }),
        { ...einheit('2027-03-09', 'A', { Rudern: '50×8' }), k: undefined }
      ],
      K.namen([p])
    );
  assert.deepEqual([...v.keys()], ['kreuzheben', 'rudern']);
  assert.deepEqual(
    v.get('kreuzheben').map(x => x.s[0][0]),
    [100, 105]
  );
  assert.deepEqual(v.get('rudern')[0].s, [[50, 8]], 'ältere Einträge kennen nur den besten Satz');
});
test('Bestwerte: schwerer, höheres Maximum, mehr Wiederholungen, weniger Hilfe', () => {
  const v = K.verlauf([
    einheit('2027-02-01', 'A', { Bankdrücken: '60×8 60×8', Klimmzüge: '0×8', 'Assisted Chin-Up': '30×8' }),
    einheit('2027-02-08', 'A', { Bankdrücken: '60×9 60×8', Klimmzüge: '0×8', 'Assisted Chin-Up': '25×8' }),
    einheit('2027-02-15', 'A', { Bankdrücken: '65×5 60×9', Klimmzüge: '0×10', 'Assisted Chin-Up': '25×9' }),
    einheit('2027-02-22', 'A', { Bankdrücken: '65×5', Klimmzüge: '5×6' })
  ]);
  assert.deepEqual(
    K.rekorde(v).map(r => [r.d.slice(5), r.n, r.kg, r.r, r.t]),
    [
      ['02-22', 'Klimmzüge', 5, 6, 'so schwer wie noch nie'],
      ['02-15', 'Bankdrücken', 65, 5, 'so schwer wie noch nie'],
      ['02-15', 'Klimmzüge', 0, 10, 'so viele Wiederholungen wie noch nie'],
      ['02-08', 'Bankdrücken', 60, 9, 'höchstes geschätztes Maximum'],
      ['02-08', 'Assisted Chin-Up', 25, 8, 'so wenig Hilfe wie noch nie']
    ]
  );
  assert.equal(K.rekord('Dips', 0, 20, K.best([])), '', 'beim ersten Mal gibt es nichts zu übertreffen');
});
// Verlauf einer Übung aus lauter gleichen Wochen: reihe('Bankdrücken', '60×8', '62.5×8', …)
const reihe = (n, ...l) => K.verlauf(l.map((s, i) => einheit(D.add('2026-12-07', 7 * i), 'Training', { [n]: s }))).get(K.key(n));
test('Rückblick: ein einzelner Tippfehler verfälscht nichts, das letzte Mal zählt immer', () => {
  const kg = l => K.sauber(l).map(x => x.s[0][0]);
  assert.deepEqual(kg(reihe('Bankdrücken', '60×8', '600×8', '62.5×8', '62.5×8')), [60, 62.5, 62.5]);
  assert.deepEqual(kg(reihe('Bankdrücken', '20×8', '60×8', '62.5×8')), [20, 60, 62.5], 'leichter Anfang ist kein Fehler');
  assert.deepEqual(kg(reihe('Bankdrücken', '60×8', '62.5×8', '620×8')), [60, 62.5, 620]);
});
test('Rückblick: Entwicklung je nach Übung in Prozent, Kilogramm, Wiederholungen oder Hilfe', () => {
  const t = (...x) => K.trend(reihe(...x));
  assert.equal(t('Bankdrücken', '60×8', '60×8', '60×8'), null, 'unter vier Malen kein Ergebnis');
  const { m, t: text, gut } = t('Bankdrücken', '60×8', '60×8', '60×8', '66×8', '66×8', '66×8');
  assert.deepEqual([m, text, gut], ['kg', '+10 %', 1]);
  const kurz = (...x) => [t(...x).m, t(...x).t, t(...x).gut];
  assert.deepEqual(kurz('Bankdrücken', '60×8', '60×8', '60×8', '61×8'), ['kg', 'gehalten', 0]);
  assert.deepEqual(kurz('Bankdrücken', '60×8', '60×8', '50×8', '50×8'), ['kg', '−17 %', -1]);
  assert.deepEqual(kurz('Klimmzüge', '0×6', '0×6', '0×9', '0×9'), ['wdh', '+3 Wdh.', 1]);
  assert.deepEqual(kurz('Klimmzüge', '0×6', '0×6', '2.5×5', '5×5'), ['plus', '+3,8 kg', 1]);
  assert.deepEqual(kurz('Assisted Chin-Up', '30×8', '30×8', '25×8', '20×8'), ['hilfe', '7,5 kg weniger Hilfe', 1]);
  assert.deepEqual(kurz('Assisted Chin-Up', '20×8', '20×8', '25×8', '25×8'), ['hilfe', '5 kg mehr Hilfe', -1]);
  assert.deepEqual(kurz('Unterarmstütz', '0×40', '0×40', '0×60', '0×60'), ['wdh', '+20 s', 1]);
  assert.deepEqual(kurz('Unterarmstütz', '0×40', '0×40', '0×42', '0×42'), ['wdh', 'gehalten', 0]);
});
test('Rückblick: bester Satz und bestes Training', () => {
  const l = reihe('Bankdrücken', '60×8 65×3', '62.5×8', '65×4'),
    h = reihe('Assisted Chin-Up', '20×6', '15×5 20×8', '15×6');
  assert.deepEqual(l.map(x => K.top(x, 'kg')), [[60, 8], [62.5, 8], [65, 4]]); // prettier-ignore
  assert.equal(K.spitze(l, 'kg').s[0][0], 62.5, 'höchstes geschätztes Maximum');
  assert.equal(K.spitze(h, 'hilfe'), h[2], 'gleich wenig Hilfe, mehr Wiederholungen');
});
test('Rückblick: gleiche Übung, aber in Einheit 1 und 2 klar anders schwer, das sind zwei Reihen', () => {
  const l = (a, b) => [
      einheit('2027-02-01', 'Oberkörper 1', { Rudern: a, Dips: '0×8' }),
      einheit('2027-02-04', 'Oberkörper 2', { Rudern: b, Dips: '0×8' }),
      einheit('2027-02-08', 'Oberkörper 1', { Rudern: a, Dips: '0×8' }),
      einheit('2027-02-11', 'Oberkörper 2', { Rudern: b })
    ],
    namen = x => K.reihen(K.verlauf(x)).map(r => `${r.n} ${r.l.length}`);
  assert.deepEqual(namen(l('70×6', '50×12')), ['Dips 3', 'Rudern, Einheit 1 2', 'Rudern, Einheit 2 2']);
  assert.deepEqual(namen(l('52×8', '50×8')), ['Rudern 4', 'Dips 3']);
});
test('Rückblick: Wochen auch ohne Training, Sätze nach Körperbereich', () => {
  const w = K.wochen(
    [
      einheit('2027-02-15', 'A', { Bankdrücken: '60×8 60×8', Kniebeuge: '80×5', Crunches: '0×15' }),
      einheit('2027-03-03', 'A', { Bankdrücken: '60×8', Irgendwas: '5×5' })
    ],
    '2027-02-17',
    '2027-03-04'
  );
  assert.deepEqual(w, [
    { x: '2027-02-15', n: 1, v: [2, 1, 1, 0] },
    { x: '2027-02-22', n: 0, v: [0, 0, 0, 0] },
    { x: '2027-03-01', n: 1, v: [1, 0, 0, 1] }
  ]);
});
test('Sätze je Muskelgruppe: Hilfsmuskeln zählen halb', () => {
  const { je, fremd } = K.muskeln([einheit('2027-03-01', 'A', { Bankdrücken: '60×8 60×8', Bizepscurls: '12×10', Irgendwas: '5×5' })]);
  assert.deepEqual([je.brust, je.trizeps, je.schulter, je.bizeps, je.quad, fremd], [2, 1, 1, 1, 0, 1]);
});

/* ---------- Plan anlegen ---------- */
test('Plan aus dem Verlauf: die letzten Trainings mit Übungen, Sätzen, Bereich und Pause, in ihrer Reihenfolge', () => {
  const l = [
    einheit('2026-10-05', 'Zu alt', { Rudern: '50×8' }),
    einheit('2027-03-01', 'Oberkörper 1', { 'Bench Press': '60×8 60×8 60×7', Unknown: '5×5' }),
    einheit('2027-03-02', 'Unterkörper 1', { Squat: '80×5 80×5', 'Leg Extension': '40×12' }),
    einheit('2027-03-04', 'Oberkörper 2', { 'Wide Pull-Up': '0×6' }),
    einheit('2027-03-08', 'Oberkörper 1', { 'Bench Press': '62.5×8 62.5×7 62.5×7', 'Lateral Raise': '10×14 10×12' })
  ];
  assert.deepEqual(K.ausVerlauf(l), [
    {
      ...{ name: 'Oberkörper 1', d: '2027-03-08', n: 2, type: 'ok' },
      ex: [
        { n: 'Bench Press', s: 3, w: [6, 8], p: 180 },
        { n: 'Lateral Raise', s: 2, w: [12, 15], p: 120 }
      ]
    },
    {
      ...{ name: 'Unterkörper 1', d: '2027-03-02', n: 1, type: 'uk' },
      ex: [
        { n: 'Squat', s: 2, w: [3, 5], p: 180 },
        { n: 'Leg Extension', s: 1, w: [10, 12], p: 120 }
      ]
    },
    { ...{ name: 'Oberkörper 2', d: '2027-03-04', n: 1, type: 'ok' }, ex: [{ n: 'Wide Pull-Up', s: 1, w: [4, 6], p: 180 }] }
  ]);
  assert.deepEqual(K.ausVerlauf([]), []);
});
test('Plan aus dem Verlauf: Reihenfolge bei zwei Trainings pro Woche, nach ausgefallenen und mit einmaligen dazwischen', () => {
  const folge = (...l) =>
    K.ausVerlauf(l.map(([d, name]) => einheit(d, name, { Rudern: '50×8' })))
      .map(t => t.name)
      .join(' ');
  // Montag und Freitag, vier Trainings im Wechsel
  const zwei = ['OK1', 'UK1', 'OK2', 'UK2', 'OK1', 'UK1', 'OK2', 'UK2', 'OK1'].map((n, i) => [
    D.add('2027-02-01', 7 * (i >> 1) + (i % 2) * 4),
    n
  ]);
  for (let k = 5; k <= zwei.length; k++) assert.equal(folge(...zwei.slice(0, k)), 'OK1 UK1 OK2 UK2', `nach ${k}`);
  // Vier Tage pro Woche, eins ist ausgefallen, dazu ein einmaliges
  const vier = [0, 1, 3, 4, 7, 8, 10, 11, 14, 17].map((t, i) => [
    D.add('2027-02-01', t),
    i === 9 ? 'OK2' : ['OK1', 'UK1', 'OK2', 'UK2'][i % 4]
  ]);
  assert.equal(folge(...vier), 'OK1 UK1 OK2 UK2');
  assert.equal(folge(['2027-01-04', 'Arme'], ...vier.slice(0, 8)), 'OK1 UK1 OK2 UK2 Arme');
});
test('Plan aus dem Verlauf: Die Art steht im Namen, sonst entscheiden die Übungen', () => {
  const art = (name, ...l) => K.ausVerlauf([einheit('2027-03-08', name, Object.fromEntries(l.map(n => [n, '20×8'])))])[0].type;
  assert.equal(art('Unterkörper 1', 'Bizepscurls', 'Trizepsdrücken', 'Beinstrecker'), 'uk');
  assert.equal(art('UK2', 'Bizepscurls', 'Beinstrecker'), 'uk');
  assert.equal(art('Upper A', 'Crunches', 'Beinstrecker'), 'ok');
  assert.equal(art('Arme und Beine', 'Bizepscurls', 'Beinstrecker'), 'kraft', 'beides im Namen');
  assert.equal(art('Dienstag', 'Beinstrecker', 'Beinpresse'), 'uk');
  assert.equal(art('Dienstag', 'Bankdrücken', 'Rudern'), 'ok');
});
test('Plan aus dem Verlauf: Bereich, in dem die meisten Sätze liegen', () => {
  const w = (n, ...l) => K.wieZuletzt(reihe(n, ...l)).w;
  assert.deepEqual(w('Kniebeuge', '80×8 80×8 80×8', '85×6 85×5 85×5', '85×7 85×6 85×6'), [6, 8]);
  assert.deepEqual(w('Latzug', '50×10 50×10 50×10', '55×8 55×7 55×7', '55×9 55×8 55×8'), [8, 10]);
  assert.deepEqual(w('Seitheben', '8×15 8×15', '9×12 9×11', '9×13 9×12'), [12, 15]);
  assert.deepEqual(w('Rudern', '50×8 50×8 50×8'), [6, 8]);
  assert.deepEqual(w('Rudern', '100×3', ...Array(6).fill('50×10 50×9')), [8, 10], 'nur die letzten sechs Male');
  assert.deepEqual(w('Unterarmstütz', '0×40 0×45', '0×60 0×50'), [40, 60]);
  // Der erste Satz vom letzten Mal gehört dazu, sonst wäre der nächste Vorschlag ein Rückschritt
  assert.deepEqual(w('Seitheben', '10×10 10×9 10×8', '10×10 10×9 10×8', '10×12 10×10 10×8'), [10, 12]);
  assert.deepEqual(w('Rudern', '50×11 50×11', '50×13 50×11'), [10, 12], 'eine mehr ist noch kein anderer Bereich');
  assert.deepEqual(w('Rudern', '50×8 50×8 50×8', '50×8 50×8 50×7', '50×14 50×8 50×7'), [6, 8], 'ein Ausreißer auch nicht');
});
test('Wie oft: nur volle Wochen, höchstens seit dem ersten Training', () => {
  const l = ['2027-02-16', '2027-02-23', '2027-02-25', '2027-03-07', '2027-03-09'].map(d => einheit(d, 'A', { Rudern: '50×8' }));
  assert.deepEqual(K.haeufig(l, HEUTE), { w: 3, n: 4 });
  assert.deepEqual(K.haeufig(l, HEUTE, 2), { w: 2, n: 3 });
  assert.deepEqual(K.haeufig(l.slice(-1), HEUTE), { w: 0, n: 0 }, 'erst diese Woche angefangen');
  assert.deepEqual(K.haeufig([], HEUTE), { w: 0, n: 0 });
});
test('Vorlagen sind vollständig, Pausen liegen zwischen 2 und 3 Minuten', () => {
  for (const v of K.VORLAGEN)
    for (const t of v.tage) {
      assert.ok(t.id && t.name && K.ARTEN.includes(t.type) && t.ex.length >= 4, `${v.name}, ${t.name}`);
      for (const e of t.ex) {
        assert.ok([120, 150, 180].includes(e.p) && e.w[0] <= e.w[1] && e.s > 0, e.n);
        assert.ok(K.uebung(e.n).haupt.length, e.n);
      }
    }
});
test('Auswahl zum Tauschen: eigene Übungen zuerst, nur für denselben Muskel, keine doppelt', () => {
  const v = K.verlauf([
      einheit('2027-03-01', 'A', { 'Bench Press': '60×8', Dips: '0×8', Squat: '80×5' }),
      einheit('2027-03-02', 'A', { Dips: '0×8' })
    ]),
    l = K.auswahl(v, 'Bankdrücken');
  assert.deepEqual(l.slice(0, 2), ['Dips', 'Bench Press']);
  assert.ok(l.includes('Butterfly') && !l.includes('Bankdrücken') && !l.includes('Squat'));
  assert.equal(new Set(l.map(K.key)).size, l.length);
  assert.ok(K.auswahl(v).length > 50);
});
