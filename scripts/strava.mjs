// Postet auf Strava, was in der App ausgewählt wurde, und nur das. Läuft in GitHub Actions (siehe vorlage/.github/workflows/strava.yml).
// Jeder Auftrag ist eine Datei post/<Kennung der Einheit>.json, die Felder beschreibt P.stand in app/js/strava.js.
// Schreibt nur Dateien; Commit und Push macht der Workflow. Schlüssel erscheinen in keiner Ausgabe.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { K, Ordner, T } from './lib/daten.mjs';
import { Intervals } from './lib/intervals.mjs';
import { Halt, Strava, datei } from './lib/strava.mjs';
import { kraftdatei } from './lib/stravakraft.mjs';

const P = T.P,
  VIELE = 10, // mehr auf einmal ist eher ein Versehen, der Rest wartet auf den nächsten Lauf
  DAUER = 8 * 6e4, // danach beginnt kein neuer Auftrag, sonst bricht GitHub mitten darin ab
  SICHT = { follower: 'followers_only', ich: 'only_me' },
  // offen: Strava sagt nur, dass die Einheit nicht privat ist. Das können alle sein oder die Follower
  ENGER = ['everyone', 'offen', 'followers_only', 'only_me'],
  zuWeit = (soll, sieht) => !!sieht && ENGER.indexOf(soll) - ENGER.indexOf(sieht) > (sieht === 'offen' ? 1 : 0),
  // Sportarten, die Strava kennt (sport_type). Bei allen anderen entscheidet die Datei
  ARTEN = new Set(
    (
      'AlpineSki BackcountrySki Badminton Basketball Canoeing Cricket Crossfit Dance EBikeRide Elliptical EMountainBikeRide Golf GravelRide ' +
      'Handcycle HighIntensityIntervalTraining Hike HybridRacing IceSkate InlineSkate Kayaking Kitesurf MountainBikeRide NordicSki Padel ' +
      'PhysicalTherapy Pickleball Pilates Racquetball Ride RockClimbing RollerSki Rowing Run Sail Skateboard Snowboard Snowshoe Soccer Squash ' +
      'StairStepper StandUpPaddling Surfing Swim TableTennis Tennis TrailRun Velomobile VirtualRide VirtualRow VirtualRun Volleyball Walk ' +
      'WeightTraining Wheelchair Windsurf Workout Yoga'
    ).split(' ')
  ),
  SONST = { ride: 'Ride', run: 'Run', swim: 'Swim', gym: 'WeightTraining' };

/* ---------- Ein Auftrag ---------- */
async function aufzeichnung(icu, a) {
  // Erst die Datei vom Gerät, sonst die, die Intervals.icu daraus gemacht hat
  for (const was of ['file', 'fit-file']) {
    const r = await icu.ruf('GET', `/activity/${encodeURIComponent(a.id)}/${was}`),
      d = r.code === 200 && r.roh.length ? datei(r.roh) : null;
    if (d) return d;
    if (r.code === 401 || r.code === 403)
      throw new Halt('Intervals.icu nimmt den API-Schlüssel nicht an. Lege das Secret INTERVALS_KEY neu an.');
    if (r.code === 0 || r.code === 429 || r.code >= 500)
      throw new Halt('Intervals.icu gibt die Aufzeichnung gerade nicht heraus. Versuch es später noch einmal.');
  }
  throw new Halt('Intervals.icu hat zu dieser Einheit keine Datei, die Strava annimmt.');
}
async function neu(a, felder, s, icu, namen) {
  const art = ARTEN.has(a.type) ? a.type : null,
    name = String(a.id).replace(/[^\w-]/g, '');
  if (a.src !== 'ich') return s.hochladen(await aufzeichnung(icu, a), name, { ...felder, sport_type: art, trainer: a.in ? 1 : null });
  const sport_type = art || SONST[a.sport] || 'Workout',
    kraft = a.sport === 'gym' ? kraftdatei(a, namen) : { ohne: [] };
  let hinweis = kraft.ohne.length ? `Diese Übungen kennt Strava nicht, ihre Sätze fehlen dort: ${kraft.ohne.join(', ')}.` : '';
  if (kraft.roh)
    try {
      return { ...(await s.hochladen(kraft, name, { ...felder, sport_type })), hinweis };
    } catch (e) {
      if (!e.datei) throw e;
      hinweis = `Die einzelnen Sätze fehlen dort. ${e.message}`; // dann wenigstens Titel, Text und Dauer
    }
  return {
    ...(await s.eintragen({
      ...{ ...felder, sport_type, start_date_local: `${a.date}T${a.start}:00Z`, elapsed_time: a.el || a.sec },
      ...{ distance: a.km ? Math.round(a.km * 1000) : null, trainer: a.in ? 1 : null }
    })),
    hinweis
  };
}
// Ergebnis: { sid, hinweis }, sonst wirft es Halt
async function erledigen(x, a, s, icu, namen) {
  const text = { name: String(x.name || P.titel(a)), description: String(x.text || '') },
    uralt = /^\d+$/.test(a.id), // kam früher einmal von Strava und trägt noch die Kennung von dort
    soll = SICHT[x.wer];
  let r = x.sid || uralt ? { sid: x.sid || a.id } : null;
  if (!r && x.uid)
    r = await s.nachsehen(x.uid).catch(e => {
      if (e.uid || e.getrennt) throw e;
      return null; // dann eben noch einmal hochladen
    });
  const frisch = !r;
  if (frisch) r = await neu(a, { ...text, visibility: soll }, s, icu, namen);
  try {
    const mit = frisch && !r.doppelt; // Titel, Text und wer es sieht gingen schon beim Hochladen mit
    let sieht = mit ? await s.ansehen(r.sid) : await s.aendern(r.sid, text),
      unklar = false;
    // Weiter öffnen lässt Strava keine App, einschränken schon. Beim Ändern des Textes bleibt, was in Strava eingestellt ist
    if (soll && !x.sid && (mit ? zuWeit(soll, sieht) : ENGER.indexOf(soll) > ENGER.indexOf(sieht)))
      unklar = await s.aendern(r.sid, { visibility: soll }).then(
        v => zuWeit(soll, (sieht = v)),
        () => true
      );
    return {
      sid: r.sid,
      hinweis: [
        r.doppelt ? 'War dort schon, Titel und Text sind angepasst.' : r.hinweis,
        sieht === 'only_me' && x.wer !== 'ich'
          ? 'Dort siehst bisher nur du sie. Das änderst du in Strava unter „Aktivität bearbeiten“.'
          : '',
        unklar ? 'Strava hat nicht bestätigt, wer sie sieht. Sieh dort unter „Aktivität bearbeiten“ nach.' : ''
      ]
        .filter(Boolean)
        .join(' ')
    };
  } catch (e) {
    if (e.weg && uralt) e.message = 'Auf Strava gibt es die Einheit nicht mehr, und eine Aufzeichnung zum Hochladen fehlt.';
    e.sid = e.weg ? null : r.sid;
    throw e;
  }
}

/* ---------- Ein Lauf ---------- */
// tresor: { pruefen, ablegen } für das Secret STRAVA_TOKEN. Ergebnis: was in die Dateien gehört
async function arbeiten(o, { code, secret, token, key, tresor, jetzt, strava, intervals }) {
  const zeit = jetzt.toISOString(),
    alt = o.meta.get('strava') || {},
    offen = [...o.post.values()].filter(x => P.stand(x) === 'offen').sort((a, b) => (a.um < b.um ? -1 : 1)),
    posts = [];
  if (!code && !offen.length) return { posts, meta: null };
  const s = new Strava({ id: ((o.cfg || {}).strava || {}).id, secret, ...strava });
  let meta = null;
  try {
    if (!s.id) throw new Halt('In den Einstellungen der App fehlt noch die Client-ID aus Strava.');
    if (!secret) throw new Halt('Auf GitHub fehlt noch das Secret STRAVA_SECRET.');
    if (!code && !token) throw new Halt('Die App ist noch nicht mit Strava verbunden.', { getrennt: true });
    // Erst nachsehen, ob sich ein neuer Zugang ablegen lässt: Strava macht den alten beim Erneuern ungültig
    if (!(await tresor.pruefen())) throw new Halt('GitHub nimmt den Schlüssel im Secret SECRETS_KEY nicht an. Leg ihn neu an.');
    const frisch = await s.anmelden(code ? { code } : { refresh_token: token });
    if (frisch !== token && !(await tresor.ablegen(frisch)))
      throw new Halt('GitHub hat den neuen Zugang zu Strava nicht angenommen. Verbinde die App in den Einstellungen neu.', {
        getrennt: true
      });
    if (code || alt.meldung) meta = { seit: code ? zeit : alt.seit || zeit, um: zeit };
  } catch (e) {
    if (!(e instanceof Halt)) throw e;
    // Klappt das neue Verbinden nicht, gilt der alte Zugang weiter
    return {
      posts: code ? [] : offen.map(x => ({ id: x.id, fertig: x.um, grund: e.message })),
      meta: { ...(alt.seit && !e.getrennt ? { seit: alt.seit } : {}), um: zeit, meldung: e.message }
    };
  }
  const acts = new Map(o.acts().map(a => [a.id, a])),
    icu = new Intervals(key, intervals),
    namen = K.namen([...o.gym.values()].map(K.plan)),
    ende = Date.now() + DAUER;
  for (const x of offen.slice(0, VIELE)) {
    if (Date.now() > ende) break;
    const e = { id: x.id, fertig: x.um },
      a = acts.get(x.id);
    try {
      if (!a) throw new Halt('Diese Einheit gibt es nicht mehr.');
      Object.assign(e, await erledigen(x, a, s, icu, namen));
    } catch (f) {
      e.grund = f instanceof Halt ? f.message : `Unerwarteter Fehler: ${f.message}`;
      if (f.uid) e.uid = f.uid;
      if (f.sid !== undefined) e.sid = f.sid;
      if (f.getrennt) meta = { um: zeit, meldung: f.message };
    }
    posts.push(e);
  }
  return { posts, meta };
}
// Trägt die Ergebnisse ein, auf dem Stand, den die Dateien jetzt haben. Wurde inzwischen noch einmal auf „Posten“ gedrückt,
// bleibt der neue Auftrag offen
function eintragen(o, { posts, meta }) {
  for (const e of posts) {
    const x = o.post.get(e.id);
    if (!x) continue;
    const n = { ...x, ...e };
    for (const k of ['grund', 'hinweis', 'uid']) if (!e[k]) delete n[k];
    if (e.sid === null) delete n.sid;
    o.schreib('post', e.id, n);
  }
  if (meta) o.schreib('meta', 'strava', meta);
}
// merk: Datei, in der die Ergebnisse stehen. Muss der Workflow das Speichern wiederholen, postet er so nichts zweimal
export async function posten(pfad, { merk, jetzt = new Date(), ...mehr }) {
  const o = new Ordner(pfad),
    r = merk && existsSync(merk) ? JSON.parse(readFileSync(merk, 'utf8')) : await arbeiten(o, { jetzt, ...mehr });
  if (merk) writeFileSync(merk, JSON.stringify(r));
  eintragen(o, r);
  return { ...r, geaendert: [...o.geaendert] };
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  const { STRAVA_SECRET, STRAVA_TOKEN, SECRETS_KEY, INTERVALS_KEY, GITHUB_REPOSITORY, GITHUB_EVENT_PATH } = process.env,
    arg = process.argv.slice(2),
    wert = k => (arg.includes(k) ? arg[arg.indexOf(k) + 1] : undefined),
    gh = (input, ...a) => {
      try {
        execFileSync('gh', a, { input, env: { ...process.env, GH_TOKEN: SECRETS_KEY }, stdio: ['pipe', 'ignore', 'ignore'] });
        return true;
      } catch (e) {
        return false; // die Ausgabe von gh bleibt außen vor, darin könnte der Schlüssel stehen
      }
    },
    // Der Code vom Verbinden steht nur in der Datei zum Ereignis, nicht in der Ausgabe des Laufs
    anlass = GITHUB_EVENT_PATH ? JSON.parse(readFileSync(GITHUB_EVENT_PATH, 'utf8')) : {},
    r = await posten(arg.find(a => !a.startsWith('--')) || '.', {
      code: (anlass.inputs || {}).code,
      merk: wert('--merk'),
      secret: STRAVA_SECRET,
      token: STRAVA_TOKEN,
      key: INTERVALS_KEY,
      tresor: {
        pruefen: () => !!SECRETS_KEY && gh('', 'api', `repos/${GITHUB_REPOSITORY}/actions/secrets/public-key`),
        ablegen: t => {
          console.log('::add-mask::' + t);
          return gh(t, 'secret', 'set', 'STRAVA_TOKEN', '--repo', GITHUB_REPOSITORY);
        }
      }
    }),
    schlecht = r.posts.filter(x => x.grund);
  if (r.meta) console.log(r.meta.meldung || 'Mit Strava verbunden.');
  console.log(`${r.posts.length - schlecht.length} gepostet, ${schlecht.length} nicht`);
  for (const x of schlecht) console.log(`${x.id}: ${x.grund}`);
  if (wert('--titel'))
    writeFileSync(
      wert('--titel'),
      `Strava: ${r.posts.length ? `${r.posts.length} ${r.posts.length === 1 ? 'Einheit' : 'Einheiten'}` : 'Verbindung'}\n`
    );
}
