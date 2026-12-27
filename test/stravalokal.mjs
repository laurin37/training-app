// Nachgebautes Strava für die Tests: gerade so viel, wie scripts/lib/strava.mjs benutzt. Merkt sich alles, was ankommt
import { createServer } from 'node:http';
import KENNUNGEN from '../scripts/lib/stravaliste.mjs';

// Krafttraining mit Sätzen, geprüft nach der Beschreibung auf developers.strava.com/docs/uploads. '' heißt in Ordnung
function pruefeSaetze(text, sportart) {
  const ganz = x => Number.isInteger(x) && x > 0,
    o = JSON.parse(text),
    satz = x =>
      KENNUNGEN.includes(x.exercise_type) &&
      [x.repetitions, x.duration].every(v => v === undefined || ganz(v)) &&
      (x.weight === undefined || x.weight > 0) &&
      Object.keys(x).every(k => ['exercise_type', 'repetitions', 'weight', 'duration'].includes(k));
  return !['WeightTraining', 'HighIntensityIntervalTraining', 'Workout', 'Crossfit'].includes(sportart)
    ? 'sport_type'
    : Object.keys(o).join() !== 'version,start_time,utc_offset,elapsed_time,sets' || o.version !== '1.0'
      ? 'fields'
      : !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(o.start_time) || !Number.isInteger(o.utc_offset) || !ganz(o.elapsed_time)
        ? 'time'
        : o.sets.length && o.sets.every(satz)
          ? ''
          : 'sets';
}
export async function stravaLokal() {
  const S = {
    n: 9007199254740993n, // länger, als eine Zahl in JavaScript genau sein kann
    zugang: 'refresh-0', // gilt gerade, nach jedem Erneuern ein anderer
    codes: new Set(['code-1']),
    akt: new Map(), // Kennung -> { name, description, visibility, … }
    uploads: new Map(),
    rufe: [], // 'PUT /activities/1'
    down: {}, // 'POST /uploads': 500, 'weg' trennt die Verbindung
    langsam: 0, // so oft heißt es noch „in Arbeit“
    standard: 'everyone', // wer neue Aktivitäten sieht
    knapp: false, // in den Antworten steht nur private, nicht visibility
    stur: false, // wer sie sieht, lässt sich nicht ändern
    schlecht: '' // Fehler beim Verarbeiten der nächsten Datei
  };
  const server = createServer(async (q, a) => {
    const teile = [];
    for await (const x of q) teile.push(x);
    const pfad = q.url.replace('/api/v3', ''),
      ruf = `${q.method} ${pfad}`,
      art = q.headers['content-type'],
      formular = art ? await new Response(Buffer.concat(teile), { headers: { 'content-type': art } }).formData() : [],
      // Mit einer Datei zusammen gehen Zeilenumbrüche als \r\n über die Leitung, so will es der Standard
      felder = Object.fromEntries([...formular].map(([k, v]) => [k, typeof v === 'string' ? v.replace(/\r\n/g, '\n') : v])),
      zurueck = (code, o) => {
        a.writeHead(code, { 'Content-Type': 'application/json' });
        a.end(typeof o === 'string' ? o : JSON.stringify(o, (k, v) => (typeof v === 'bigint' ? `#${v}#` : v)).replace(/"#(\d+)#"/g, '$1'));
      },
      fehler = (code, message, resource, field) => zurueck(code, { message, errors: [{ resource, field, code: 'invalid' }] });
    S.rufe.push(ruf);
    const halt = S.down[ruf] || S.down[ruf.replace(/\d+$/, 'x')];
    if (halt === 'weg') return q.socket.destroy();
    if (halt) return zurueck(halt, { message: 'x', errors: [] });
    if (pfad === '/oauth/token') {
      if (felder.client_id !== '12345' || felder.client_secret !== 'geheim') return fehler(401, 'Authorization Error', 'Application', '');
      if (felder.grant_type === 'authorization_code' ? !S.codes.delete(felder.code) : felder.refresh_token !== S.zugang)
        return felder.code
          ? fehler(400, 'Bad Request', 'AuthorizationCode', 'code')
          : fehler(400, 'Bad Request', 'RefreshToken', 'refresh_token');
      S.zugang = 'refresh-' + S.rufe.length;
      return zurueck(200, { access_token: 'zugang-' + S.zugang, refresh_token: S.zugang, athlete: { id: 1, firstname: 'Beispiel' } });
    }
    if (q.headers.authorization !== 'Bearer zugang-' + S.zugang) return fehler(401, 'Authorization Error', 'Athlete', 'access_token');
    if (S.stur) delete felder.visibility;
    const neu = o => {
      const id = String(S.n++);
      S.akt.set(id, { visibility: S.standard, ...o });
      return id;
    };
    if (ruf === 'POST /uploads') {
      const { file, ...rest } = felder,
        inhalt = Buffer.from(await file.arrayBuffer()).toString('latin1'),
        da = [...S.akt].find(x => x[1].inhalt === inhalt),
        id = String(S.n++),
        schlecht = S.schlecht || (rest.data_type === 'json' && pruefeSaetze(Buffer.from(inhalt, 'latin1').toString(), rest.sport_type));
      S.uploads.set(id, {
        nochmal: S.langsam,
        error: da ? `${file.name} duplicate of <a href='/activities/${da[0]}' target='_blank'>${da[1].name}</a>` : schlecht || null,
        fertig: () => (da || schlecht ? null : neu({ ...rest, datei: file.name, inhalt }))
      });
      return zurueck(201, { id: BigInt(id), error: null, status: 'Your activity is still being processed.', activity_id: null });
    }
    let m = ruf.match(/^GET \/uploads\/(\d+)$/);
    if (m) {
      const u = S.uploads.get(m[1]);
      if (!u) return zurueck(404, { message: 'Record Not Found' });
      if (u.nochmal-- > 0)
        return zurueck(200, { id: BigInt(m[1]), error: null, status: 'Your activity is still being processed.', activity_id: null });
      u.sid = u.sid || u.fertig();
      if (u.sid && !S.akt.has(u.sid))
        return zurueck(200, { id: BigInt(m[1]), error: null, status: 'The created activity has been deleted.', activity_id: null });
      return zurueck(200, { id: BigInt(m[1]), error: u.error, status: 'x', activity_id: u.sid && BigInt(u.sid) });
    }
    if (ruf === 'POST /activities') return zurueck(201, { id: BigInt(neu(felder)) });
    m = ruf.match(/^(GET|PUT) \/activities\/(\d+)$/);
    if (!m || !S.akt.has(m[2])) return zurueck(404, { message: 'Record Not Found' });
    if (m[1] === 'PUT') Object.assign(S.akt.get(m[2]), felder);
    const { visibility, ...rest } = S.akt.get(m[2]);
    return zurueck(200, { id: BigInt(m[2]), ...rest, private: visibility === 'only_me', ...(S.knapp ? {} : { visibility }) });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return Object.assign(S, { seite: `http://127.0.0.1:${server.address().port}`, zu: () => server.close() });
}
