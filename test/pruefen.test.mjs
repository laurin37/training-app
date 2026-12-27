import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { D, Ordner, T } from '../scripts/lib/daten.mjs';
import { pruefen } from '../scripts/pruefen.mjs';
import { beispiel } from './beispiel.mjs';

const T0 = '2026-12-25';
test('Beispieldaten sind fehlerfrei', () => {
  const r = pruefen(beispiel({ t: T0 }), T0);
  assert.deepEqual(r.fehler, []);
  assert.ok(r.kommend.length > 8);
  assert.ok(r.kommend.every(p => p.sport === 'gym' || p.tss > 0));
});
test('Fehler und Regelverstöße werden gemeldet', () => {
  const dir = beispiel({ t: T0 }),
    o = new Ordner(dir);
  o.schreib('plan', '2026-12-28-ride', { date: '2026-12-28', sport: 'ride', type: 'vo2', title: 'VO2', code: '- 10m\n- 5m 110%\n- murks' });
  o.schreib('plan', '2026-12-30-ride', { date: '2026-12-30', sport: 'ride', type: 'xyz', title: 'x', code: '- 10m 50%' });
  o.schreib('plan', '2026-12-31-run', { date: '31.12.2026', sport: 'run', type: 'lauf', title: 'Lauf' });
  o.schreib('plan', '2027-02-30-ride', { date: '2027-02-30', sport: 'ride', type: 'ga', title: 'GA', code: '- 60m 65%' });
  writeFileSync(join(dir, 'plan', 'kaputt.json'), '{');
  const f = pruefen(dir, T0),
    t = f.fehler.join('\n'),
    h = f.hinweise.join('\n');
  assert.match(t, /Schritt über 10 min hat kein Ziel/);
  assert.match(t, /„- murks“ ist nicht lesbar/);
  assert.match(t, /type „xyz“/);
  assert.match(t, /2026-12-31-run\.json: date/);
  assert.match(t, /2027-02-30-ride\.json: date/);
  assert.match(t, /kaputt\.json: kein gültiges JSON/);
  assert.match(h, /2026-12-28-ride\.json: Am Tag danach folgt eine harte Einheit/);
});

test('Trainingspläne für Kraft: Fehler mit Ort, Hinweise zu Übungen und Kalender', () => {
  const dir = beispiel({ t: T0 }),
    o = new Ordner(dir),
    alt = o.gym.get('zweier-split'),
    mit = tun => {
      const p = structuredClone(alt);
      tun(p);
      o.schreib('gym', 'zweier-split', p);
      const r = pruefen(dir, T0);
      return [r.fehler.join('\n'), r.hinweise.join('\n'), r.kraft];
    },
    fehler = tun => mit(tun)[0];
  assert.equal(mit(() => {})[2], 'Kraft: aktiv ist „Zweier-Split“, als Nächstes Unterkörper 1');
  // Was die App stillschweigend durch übliche Werte ersetzen würde
  const e = p => p.tage[1].ex[0];
  for (const [tun, muster] of [
    [p => (e(p).p = 3), /^gym\/zweier-split\.json, Unterkörper 1, Kniebeuge: p ist die Pause in Sekunden, 3 Minuten sind 180$/],
    [p => (e(p).w = [8, 6]), /Kniebeuge: w ist die Wiederholungen von und bis/],
    [p => delete e(p).w, /Kniebeuge: w ist/],
    [p => (e(p).w = '6-8'), /Kniebeuge: w ist/],
    [p => (e(p).s = '3'), /Kniebeuge: s ist die Zahl der Sätze/],
    [p => (e(p).kg = '80 kg'), /Kniebeuge: kg ist das Gewicht/],
    [p => (e(p).ab = '31.12.2026'), /Kniebeuge: ab ist der Tag/],
    [p => delete e(p).n, /Übung 1 hat keinen Namen/],
    [p => (p.tage[1].ex = 'Kniebeuge'), /ex muss eine Liste/],
    [p => (p.tage[1].type = 'beine'), /type muss ok, uk, kraft sein/],
    [p => (p.tage[1].id = 'ok1'), /Die id „ok1“ steht bei mehreren Trainings/],
    [p => delete p.tage[1].id, /id und name braucht jedes Training/],
    [p => (p.tage[1].name = 'oberkörper-1'), /Zwei Trainings heißen „oberkörper 1“/],
    [p => (p.tage = { ok1: [] }), /tage muss eine Liste/],
    [p => (p.seit = 'morgen'), /seit ist kein Zeitpunkt/],
    [p => delete p.name, /name fehlt/]
  ])
    assert.match(fehler(tun), muster);
  assert.equal(
    fehler(p => Object.assign(e(p), { p: 0, rir: 0, auf: 0, kg: 82.5, ab: '2026-12-28', info: 'tief' })),
    '',
    'alles gültig'
  );
  // Hinweise nur zum aktiven Plan und zu denen, die bereitstehen
  const [f, h] = mit(p => {
    p.tage[1].name = 'Beine';
    e(p).n = 'Mondspaziergang';
    delete p.tage[0].ex[0].ab;
    p.tage[0].ex.push(p.tage[0].ex[1]);
  });
  assert.equal(f, '');
  assert.match(h, /Muskeln unbekannt, die Sätze zählen zu keiner Muskelgruppe: Mondspaziergang\n/);
  assert.match(h, /noch nie gemacht: Mondspaziergang\. Hießen sie bisher anders, trag den alten Namen in alt ein/);
  assert.match(h, /Oberkörper 1, Bankdrücken: kg zählt nur beim ersten Mal/);
  assert.match(h, /„rudern am kabel“ steht zweimal darin/);
  assert.match(h, /plan\/2026-12-25-gym\.json: „Unterkörper 1“ steht nicht in „Zweier-Split“ \(Oberkörper 1, Beine, /);
  assert.doesNotMatch(h, /ganzkoerper/);
});

/* ---------- Vergleich mit main ---------- */
// Daten-Repository mit einem Stand auf origin/main, so wie es der Workflow „Übernehmen“ vorfindet
function repo() {
  const dir = beispiel({ t: T0 }),
    git = (...a) =>
      execFileSync('git', ['-C', dir, '-c', 'user.name=Test', '-c', 'user.email=test@example.org', '-c', 'commit.gpgsign=false', ...a]),
    o = new Ordner(dir),
    mitPuls = o.acts().filter(a => a.hrOk),
    [a, alt] = mitPuls;
  o.schreib('act', a.id, T.actPuls(a, o.lies('trace', a.id), [[0, 1200]], o.cfg, 1));
  // Eine Einheit und ein Tages-Check liegen im Archiv, beide gibt es nur dort
  const tag = [...o.day.values()][0];
  o.schreib('arch', 'acts-2026', { items: [{ ...alt, hrBy: 1 }] });
  o.schreib('arch', 'days-2026', { items: [tag] });
  for (let i = 0; i < 4; i++) o.schreib('gym', 'alt-' + i, { ...o.gym.get('ganzkoerper'), name: 'Alt ' + i });
  o.loesch('act', alt.id);
  o.loesch('day', tag.id);
  git('init', '-q');
  git('add', '-A');
  git('commit', '-qm', 'Stand auf main');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  return {
    dir,
    git,
    geprueft: a.id,
    archiv: alt.id,
    o: () => new Ordner(dir),
    fehler: () => pruefen(dir, T0).fehler.join('\n'),
    hinweise: () => pruefen(dir, T0).hinweise.join('\n'),
    zurueck: () => {
      git('checkout', '-q', '-B', 'main', 'origin/main');
      git('reset', '-q', '--hard');
      git('clean', '-qfd');
    }
  };
}
test('Neue Pläne und einzelne Löschungen gehen durch', () => {
  const r = repo(),
    o = r.o(),
    frei = o.acts().filter(a => !a.hrBy);
  o.schreib('plan', '2026-12-28-swim', { date: '2026-12-28', sport: 'swim', type: 'schwimm', title: 'Technik', dur: 2400 });
  o.schreib('act', frei[0].id, { ...frei[0], name: 'Umbenannt' });
  assert.equal(r.fehler(), '');
  o.loesch('act', frei[1].id);
  o.loesch('trace', frei[1].id);
  assert.equal(r.fehler(), '');
  assert.match(r.hinweise(), new RegExp(`fehlt oder ist leerer: act/${frei[1].id}\\.json`));
  // Einheiten ins Archiv zu verschieben, löscht nichts
  r.zurueck();
  const p = r.o(),
    alte = p
      .acts()
      .filter(a => p.act.has(a.id))
      .slice(0, 20);
  p.schreib('arch', 'acts-2025', { items: alte });
  for (const a of alte) p.loesch('act', a.id);
  assert.equal(r.fehler(), '');
});
test('Verschwinden viele Einträge, wird nicht übernommen', () => {
  const r = repo(),
    faelle = {
      'Tages-Checks gelöscht': o => [...o.day.keys()].forEach(d => o.loesch('day', d)),
      'Tages-Checks geleert': o => [...o.day.keys()].forEach(d => o.schreib('day', d, { date: d })),
      'Einheiten gelöscht': o =>
        o
          .acts()
          .filter(a => o.act.has(a.id) && !a.hrBy)
          .slice(0, 40)
          .forEach(a => o.loesch('act', a.id)),
      'Trainingspläne gelöscht': o => [...o.gym.keys()].forEach(k => o.loesch('gym', k)),
      'Verläufe gelöscht': () => rmSync(join(r.dir, 'trace'), { recursive: true })
    };
  for (const [was, tun] of Object.entries(faelle)) {
    tun(r.o());
    assert.match(r.fehler(), /Einträge fehlen oder sind leerer als auf main: .* weitere/, was);
    assert.match(r.fehler(), /Ist das gewollt/, was);
    r.git('add', '-A');
    r.git('commit', '-qm', was); // auf einem eigenen Zweig festgeschrieben zählt es genauso
    assert.match(r.fehler(), /Einträge fehlen/, was);
    r.zurueck();
    assert.equal(r.fehler(), '');
  }
});
test('Selbst geprüfter Puls darf weder verschwinden noch sich ändern', () => {
  const r = repo();
  for (const [was, tun, muster] of [
    ['gelöscht', o => o.loesch('act', r.geprueft), /gelöscht, obwohl der Puls selbst geprüft ist/],
    ['Abschnitte geändert', o => o.schreib('act', r.geprueft, { ...o.act.get(r.geprueft), hrOk: [[0, 9999]] }), /\(hrOk\) geändert/],
    [
      'Kennzeichen entfernt',
      o => {
        const a = { ...o.act.get(r.geprueft) };
        delete a.hrBy;
        o.schreib('act', r.geprueft, a);
      },
      /\(hrOk\) geändert/
    ],
    ['aus dem Archiv gelöscht', o => o.schreib('arch', 'acts-2026', { items: [] }), /gelöscht, obwohl/],
    [
      'im Archiv geändert',
      o => o.schreib('arch', 'acts-2026', { items: o.arch.get('acts-2026').items.map(x => ({ ...x, hrOk: [] })) }),
      /\(hrOk\) geändert/
    ]
  ]) {
    tun(r.o());
    assert.match(r.fehler(), muster, was);
    r.zurueck();
  }
  const o = r.o();
  o.schreib('act', r.geprueft, { ...o.act.get(r.geprueft), name: 'Neuer Name' });
  assert.equal(r.fehler(), '', 'anderes darf sich ändern');
});
test('Einträge für Strava: Titel und Text vorschlagen geht, posten kann nur die App', () => {
  const r = repo(),
    [a, b, c] = [...r.o().act.keys()],
    um = '2026-12-20T18:00:00.000Z';
  let o = r.o();
  o.schreib('post', a, { name: 'Alt', text: 'Alt', um, fertig: um, sid: '1' });
  o.schreib('post', b, { name: 'Entwurf', text: '' });
  r.git('add', '-A');
  r.git('commit', '-qm', 'Zwei Einträge');
  r.git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  // Vorschläge sind in Ordnung, neu oder geändert
  o = r.o();
  o.schreib('post', b, { name: 'Neuer Titel', text: 'Neuer Text' });
  o.schreib('post', c, { name: 'Titel', text: 'Text' });
  o.schreib('post', a, { ...o.post.get(a), text: 'Neu' });
  assert.equal(r.fehler(), '');
  r.zurueck();
  for (const [was, tun] of Object.entries({
    'neuer Auftrag': o => o.schreib('post', c, { name: 'Titel', text: 'Text', um }),
    'Auftrag aus einem Entwurf': o => o.schreib('post', b, { ...o.post.get(b), um }),
    'noch einmal posten': o => o.schreib('post', a, { ...o.post.get(a), um: '2026-12-21T18:00:00.000Z' }),
    'andere Kennung': o => o.schreib('post', a, { ...o.post.get(a), sid: '2' }),
    gelöscht: o => o.loesch('post', a)
  })) {
    tun(r.o());
    assert.match(r.fehler(), /um, fertig und sid ändern nur die App und die Automatik/, was);
    r.zurueck();
  }
  assert.equal(r.fehler(), '');
  // Auch ohne Vergleich mit main: Text ist Text, und die Einheit gibt es
  o = new Ordner(beispiel({ t: T0 }));
  o.schreib('post', 'gibtsnicht', { name: 'Titel', text: ['Zeile'] });
  const p = pruefen(o.pfad, T0);
  assert.match(p.fehler.join(), /post\/gibtsnicht\.json: name und text müssen Text sein/);
  assert.match(p.hinweise.join(), /post\/gibtsnicht\.json: Eine fertige Einheit mit dieser Kennung gibt es nicht/);
});
test('Einheit ohne Tag fällt auf', () => {
  const dir = beispiel({ t: T0 }),
    o = new Ordner(dir),
    a = o.acts()[0];
  o.schreib('act', a.id, { ...a, date: '2026-02-30' });
  assert.match(pruefen(dir, T0).fehler.join(), /date fehlt oder ist kein echter Tag/);
});

const befunde = (dir, ...mehr) => {
  const t = execFileSync('node', ['scripts/befunde.mjs', dir, ...mehr], { cwd: join(import.meta.dirname, '..') }).toString();
  assert.ok(!/undefined|NaN|null|Infinity/.test(t), t.match(/.*(undefined|NaN|null|Infinity).*/));
  return t;
};
test('Befunde als Text', () => {
  const t = befunde(beispiel());
  for (const x of ['# Stand', '## Letzte 6 Wochen', 'Puls bei 150 W', '## Auffällige Zusammenhänge', '## Letzte 14 Tage'])
    assert.ok(t.includes(x), x);
});
test('Befunde zum Krafttraining: Plan mit Vorschlägen, Umfang, Übersprungenes, und ohne Plan die Übungen', () => {
  const t = '2026-12-26', // ein Samstag, das letzte Training war gestern
    dir = beispiel({ t }),
    text = () => befunde(dir, '--tag', t),
    o = new Ordner(dir),
    plan = o.gym.get('zweier-split'),
    l = o.acts().filter(a => a.sport === 'gym');
  o.schreib('gym', 'zweier-split', { ...plan, aus: [[D.add(t, -20) + 'T18:00:00', 'uk2']] });
  o.schreib('plan', 'x-gym', { date: D.add(t, -12), sport: 'gym', type: 'ok', title: 'Oberkörper 1', status: 'skipped', why: 'Erkältung' });
  const mit = text(),
    zeile = x => mit.split('\n').find(z => z.startsWith(x)) || '';
  assert.match(mit, /Aktiv ist „Zweier-Split“ \(gym\/zweier-split\.json\) seit .+\. Als Nächstes (Ober|Unter)körper [12] \(/);
  assert.match(mit, /Letzte 6 Wochen: \d+ Trainings \([\d,]+ pro Woche, geplant [\d,]+\), [\d,]+ Arbeitssätze pro Woche: Oberkörper/);
  assert.match(mit, /Sätze pro Woche je Muskelgruppe \(Hilfsmuskeln halb\): Brust [\d,]+, Rücken/);
  assert.match(
    mit,
    new RegExp(`Übersprungen: ${D.short(D.add(t, -20))} Unterkörper 2, ${D.short(D.add(t, -12))} Oberkörper 1 \\(Erkältung\\)`)
  );
  assert.match(mit, /### Unterkörper 1 \(uk1, zuletzt am /);
  assert.match(
    zeile('- Kniebeuge'),
    /^- Kniebeuge 3 × 6–8, Pause 3:00, Ziel Reserve 2: zuletzt 85 kg × 8, 8, 8, Reserve 3, 2, 2 \(25\.12\.\)\. Vorschlag 90 kg × .+ Entwicklung: \+\d+ % \(4 Trainings\)$/
  );
  assert.ok(mit.includes('Kraftsätze pro Woche: 28 → 28 (unverändert; Messungen 12/12)'), zeile('- Kraftsätze'));
  assert.match(mit, /Unterkörper 1 \d+ min 15 Sätze „Tief genug, Knie ruhig“/);
  // Entlastungswoche: steht dabei, verfälscht aber weder Vorschlag noch Entwicklung
  assert.match(mit, /Bewusst leicht: 23\.11\. Oberkörper 1, 27\.11\. Unterkörper 1\. Sie zählen nicht für Vorschlag und Entwicklung/);
  // Ohne Trainingsplan stehen die Übungen da, wie sie eingetragen sind. Daraus lässt sich der erste Plan bauen
  rmSync(join(dir, 'gym'), { recursive: true });
  const ohne = text();
  assert.match(ohne, /Noch kein Trainingsplan in gym\/\./);
  assert.match(ohne, /### Übungen\n- .+: zuletzt /);
  assert.match(ohne, /\n- Bankdrücken: zuletzt [\d,]+ kg × [\d, ]+ \([\d.]+\)\. Entwicklung: \+\d+ % \(4 Trainings\)\n/);
  // Ganz ohne Krafttraining fehlt der Abschnitt
  for (const x of l) o.loesch('act', x.id);
  assert.doesNotMatch(text(), /## Krafttraining/);
});
