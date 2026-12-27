// Strava: Zugang erneuern, hochladen, Titel und Text ändern. Gelesen wird dort nur, was aus dem eigenen Auftrag geworden ist.
// Trainings von dort zu holen, verbieten die Regeln von Strava. Schlüssel erscheinen in keiner Meldung.
import { gunzipSync } from 'node:zlib';

// Etwas ging nicht. Der Text ist der Satz, der in der App steht. Dazu, was der Aufrufer wissen muss:
// getrennt (ohne neue Verbindung geht nichts mehr), weg (gibt es dort nicht mehr), uid (Upload noch in Arbeit),
// datei (nur die Datei passt Strava nicht)
export class Halt extends Error {
  constructor(text, mehr) {
    super(text);
    Object.assign(this, mehr);
  }
}
const gut = r => r.code >= 200 && r.code < 300,
  klar = x =>
    String(x || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160),
  // „… duplicate of <a href='/activities/123'>Name</a>“ oder „… duplicate of activity 123“
  doppeltVon = x => (String(x || '').match(/duplicate of\D*(\d+)/i) || [])[1];
const gescheitert = r => {
  const felder = ((r.json && r.json.errors) || []).map(e => [e.resource, e.field, e.code].filter(Boolean).join(' ')).join(', ');
  if (r.code === 401)
    return new Halt('Strava nimmt den Zugang nicht mehr an. Verbinde die App in den Einstellungen neu.', { getrennt: true });
  if (r.code === 402 || r.code === 403)
    return new Halt(`Strava erlaubt das nicht (Fehler ${r.code}). Dafür braucht es ein Abo und beim Verbinden alle Häkchen.`);
  if (r.code === 429) return new Halt('Strava nimmt gerade nichts mehr an. Versuch es in einer Viertelstunde noch einmal.');
  if (r.code >= 500) return new Halt('Strava ist gerade nicht erreichbar. Versuch es später noch einmal.');
  return new Halt(
    `Strava meldet: ${[klar((r.json && (r.json.error || r.json.message)) || r.text) || `Fehler ${r.code}`, klar(felder)].filter(Boolean).join(', ')}`
  );
};

export class Strava {
  // id und secret gehören zur eigenen Anwendung in Strava
  constructor({ id, secret, seite = 'https://www.strava.com', warten = 3000, blicke = 40 }) {
    Object.assign(this, { id, secret, seite, warten, blicke, schluessel: '' });
  }
  async senden(methode, url, felder, kopf) {
    try {
      const r = await fetch(url, { method: methode, headers: kopf, body: felder, signal: AbortSignal.timeout(60000) }),
        text = await r.text();
      let json = null;
      try {
        json = JSON.parse(text.replace(/"((?:\w+_)?id)"\s*:\s*(\d+)/g, '"$1":"$2"')); // Kennungen können zu lang für eine Zahl sein
      } catch (e) {
        /* bleibt Text */
      }
      return { code: r.status, text, json };
    } catch (e) {
      return { code: 0, text: '', json: null };
    }
  }
  // Ab dem 4. Januar 2027 gibt es zusätzlich https://api-v3.strava.com. Wann diese Adresse hier endet, steht noch nicht fest,
  // siehe developers.strava.com/docs/changelog
  ruf(methode, pfad, felder) {
    return this.senden(methode, `${this.seite}/api/v3${pfad}`, felder, { Authorization: 'Bearer ' + this.schluessel });
  }

  // was: { code } beim ersten Verbinden, danach { refresh_token }. Ergebnis: das neue refresh_token, das alte gilt dann nicht mehr
  async anmelden(was) {
    const r = await this.senden(
        'POST',
        this.seite + '/oauth/token',
        new URLSearchParams({
          ...{ client_id: this.id, client_secret: this.secret, grant_type: was.code ? 'authorization_code' : 'refresh_token' },
          ...was
        })
      ),
      { access_token, refresh_token, errors } = r.json || {};
    if (gut(r) && access_token && refresh_token) {
      this.schluessel = access_token;
      return refresh_token;
    }
    if (r.code === 0 || r.code === 429 || r.code >= 500)
      throw r.code ? gescheitert(r) : new Halt('Strava hat nicht geantwortet. Versuch es später noch einmal.');
    const an = (errors || []).map(e => `${e.resource} ${e.field}`).join(' ');
    if (/AuthorizationCode|\bcode\b/.test(an))
      throw new Halt('Der Code von Strava ist abgelaufen. Tippe noch einmal auf „Mit Strava verbinden“.');
    if (/RefreshToken|refresh_token/.test(an))
      throw new Halt('Strava nimmt den Zugang nicht mehr an. Verbinde die App in den Einstellungen neu.', { getrennt: true });
    throw new Halt('Client-ID und Client Secret passen nicht zusammen. Vergleich beide mit der Seite deiner Anwendung in Strava.');
  }

  // Ergebnis: { sid } oder { sid, doppelt: true }, wenn die Einheit schon dort war
  async hochladen({ roh, art }, name, felder) {
    const f = new FormData();
    f.set('data_type', art);
    for (const [k, v] of Object.entries(felder)) if (v != null) f.set(k, String(v));
    f.set('file', new Blob([roh]), `${name}.${art}`);
    const r = await this.ruf('POST', '/uploads', f),
      da = doppeltVon(r.json && r.json.error);
    if (da) return { sid: da, doppelt: true };
    if (r.code === 0) throw new Halt(UNKLAR);
    if (!gut(r) || !r.json) throw Object.assign(gescheitert(r), { datei: r.code === 400 || r.code === 422 });
    return this.nachsehen(r.json.id, r);
  }
  // Strava verarbeitet Dateien nach dem Hochladen, meist in wenigen Sekunden. r: die erste Antwort, wenn sie schon da ist
  async nachsehen(uid, r) {
    for (let i = 0; i < this.blicke; i++) {
      r = r || (await this.ruf('GET', `/uploads/${uid}`));
      if ([401, 402, 403, 404].includes(r.code)) throw gescheitert(r);
      const { activity_id, error, status } = (gut(r) && r.json) || {},
        da = doppeltVon(error);
      if (activity_id) return { sid: activity_id };
      if (da) return { sid: da, doppelt: true };
      if (error) throw new Halt(`Strava kann die Datei nicht lesen: ${klar(error)}`, { datei: true });
      if (/has been deleted/.test(status)) throw new Halt(WEG, { weg: true });
      r = null;
      await new Promise(x => setTimeout(x, this.warten));
    }
    throw new Halt('Strava ist mit der Einheit noch nicht fertig. Tippe in ein paar Minuten auf „Noch einmal posten“.', { uid });
  }
  // Von Hand eingetragen, ohne Aufzeichnung
  async eintragen(felder) {
    const r = await this.ruf('POST', '/activities', new URLSearchParams(Object.entries(felder).filter(x => x[1] != null)));
    if (r.code === 0) throw new Halt(UNKLAR);
    if (!gut(r) || !(r.json && r.json.id)) throw gescheitert(r);
    return { sid: r.json.id };
  }
  // Ergebnis: wer die Einheit dort sieht, everyone, followers_only, only_me, offen (nicht privat) oder '' (unbekannt)
  async aendern(sid, felder) {
    const r = await this.ruf('PUT', `/activities/${sid}`, new URLSearchParams(felder));
    if (r.code === 0) throw new Halt('Strava hat nicht geantwortet. Versuch es später noch einmal.');
    if (r.code === 404) throw new Halt(WEG, { weg: true });
    if (!gut(r)) throw gescheitert(r);
    return sicht(r.json);
  }
  async ansehen(sid) {
    const r = await this.ruf('GET', `/activities/${sid}`);
    return gut(r) ? sicht(r.json) : '';
  }
}
const UNKLAR = 'Strava hat nicht geantwortet. Schau dort nach, ob die Einheit angekommen ist, bevor du es noch einmal versuchst.',
  WEG = 'Auf Strava gibt es die Einheit nicht mehr. Poste sie noch einmal, dann legt die App sie neu an.',
  // Beschrieben ist nur private. Ohne visibility bleibt offen, ob alle oder die Follower sie sehen
  sicht = o => (!o ? '' : o.visibility || (o.private ? 'only_me' : o.private === false ? 'offen' : ''));

// Aufzeichnung vom Gerät, wie Strava sie nimmt: { roh, art }. null bei allem anderen
export function datei(b) {
  try {
    if (b[0] === 0x1f && b[1] === 0x8b) b = gunzipSync(b);
  } catch (e) {
    return null; // abgeschnitten
  }
  const text = b.toString('latin1', 0, 2000);
  if (text.slice(8, 12) === '.FIT') return { roh: b, art: 'fit' };
  if (/<TrainingCenterDatabase/.test(text)) return { roh: b, art: 'tcx' };
  return /<gpx/.test(text) ? { roh: b, art: 'gpx' } : null;
}
// Abstand zur Weltzeit in Sekunden an diesem Tag zu dieser Uhrzeit
export function versatz(tag, uhr, zone = 'Europe/Berlin') {
  const t = Date.parse(`${tag}T${uhr}:00Z`),
    ab = z => (Date.parse(new Date(z).toLocaleString('sv-SE', { timeZone: zone }).replace(' ', 'T') + 'Z') - z) / 1000;
  return ab(t - ab(t) * 1000);
}
