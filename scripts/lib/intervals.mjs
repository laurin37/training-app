// Austausch mit Intervals.icu: geplante Einheiten hin, fertige Einheiten zurück.
// Strava-Aktivitäten gibt Intervals.icu nicht weiter; MyWhoosh und Wahoo müssen dort direkt verbunden sein.
import { D, T } from './daten.mjs';

const ART = { ride: 'Ride', run: 'Run', swim: 'Swim', gym: 'WeightTraining' };
const PASST = { ride: /ride|cycl/i, run: /run/i, swim: /swim/i, gym: /weight|strength/i };
const EIGEN = '@trainingszentrale'; // an der uid erkennt die Automatik ihre eigenen Einträge
export const VORAUS = 28; // Tage, die übertragen werden

/* ---------- Anfragen ---------- */
export class Intervals {
  constructor(key, { api = 'https://intervals.icu/api/v1', warten = 2000 } = {}) {
    Object.assign(this, { key, api, warten });
  }
  async ruf(methode, pfad, daten) {
    const kopf = { Accept: 'application/json', Authorization: 'Basic ' + Buffer.from('API_KEY:' + this.key).toString('base64') };
    if (daten) kopf['Content-Type'] = 'application/json';
    for (let i = 0; ; i++) {
      let r;
      try {
        r = await fetch(this.api + pfad, {
          method: methode,
          headers: kopf,
          body: daten ? JSON.stringify(daten) : undefined,
          signal: AbortSignal.timeout(30000)
        });
      } catch (e) {
        if (i < 2 && methode === 'GET') {
          await new Promise(x => setTimeout(x, this.warten));
          continue;
        }
        return { code: 0, text: String(e.message || e) };
      }
      const text = await r.text();
      if ((r.status === 429 || r.status >= 500) && i < 2 && methode === 'GET') {
        await new Promise(x => setTimeout(x, this.warten * (i + 1)));
        continue;
      }
      let json = null;
      try {
        json = JSON.parse(text);
      } catch (e) {
        /* bleibt Text */
      }
      return { code: r.status, text, json };
    }
  }
}
const gut = r => r.code >= 200 && r.code < 300;
// Liegt an der einzelnen Einheit; alles andere betrifft die Verbindung und wird beim nächsten Lauf wiederholt
const dauerhaft = r => [400, 409, 413, 422].includes(r.code);
const kurz = r =>
  `${r.code ? `Code ${r.code}, ` : ''}${String((r.json && (r.json.error || r.json.message)) || r.text || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)}`;
export function meldung(r) {
  if (r.code === 401 || r.code === 403) return 'Intervals.icu nimmt den API-Schlüssel nicht an. Lege das Secret INTERVALS_KEY neu an';
  if (r.code === 429) return 'Intervals.icu bittet um eine Pause. Der nächste Lauf versucht es wieder';
  if (r.code === 0 || r.code >= 500) return 'Intervals.icu ist gerade nicht erreichbar. Der nächste Lauf versucht es wieder';
  return 'Intervals.icu meldet: ' + kurz(r);
}

/* ---------- Plan übertragen ---------- */
const glatt = t =>
  String(t || '')
    .toLowerCase()
    .split('\n')
    .map(x => x.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
function koerper(p) {
  const text = T.icuText(p),
    o = {
      category: 'WORKOUT',
      type: ART[p.sport],
      name: p.title,
      start_date_local: p.date + 'T00:00:00',
      description: text,
      uid: p.id + EIGEN
    };
  if (p.sport === 'ride') o.indoor = p.in !== 0;
  if (!/^\s*-\s/m.test(text)) {
    if (p.dur) o.moving_time = p.dur;
    if (p.tss && p.sport !== 'gym') o.icu_training_load = p.tss;
  } // ohne Schritte rechnet Intervals.icu nichts selbst
  return o;
}
// merk: Stand des letzten Laufs { id: { datum, titel, stand, hinweis, icu, hash } }. voll: auch Fehler und dort Gelöschtes noch einmal versuchen
export async function planUebertragen(api, plaene, cfg, merkAlt, t, voll) {
  const merk = JSON.parse(JSON.stringify(merkAlt || {})),
    bis = D.add(t, VORAUS),
    z = { neu: 0, geaendert: 0, geloescht: 0, fehler: 0 },
    hash = p => T.rowHash(T.row(p));
  const will = p => ART[p.sport] && p.type !== 'ruhe' && p.status !== 'skipped' && !!(cfg.icu || {})[p.sport] && !!T.icuText(p);
  const soll = plaene.filter(p => p.date >= t && p.status !== 'done' && will(p) && (p.date <= bis || (merk[p.id] && merk[p.id].icu))),
    da = new Map(plaene.map(p => [p.id, p]));
  // Weg müssen eigene Einträge ab heute, deren Einheit gelöscht wurde, ausfällt oder nicht mehr übertragen werden soll
  const kommend = Object.keys(merk).filter(id => merk[id].datum >= t && merk[id].icu),
    weg = kommend.filter(id => {
      const p = da.get(id);
      return !p || (p.status !== 'done' && !will(p)) || (p.date < t && p.status !== 'done');
    }),
    fehlen = weg.filter(id => !da.has(id));
  if (fehlen.length > 5 && fehlen.length > kommend.length * 0.6)
    return {
      merk,
      ok: false,
      text: `Zur Sicherheit angehalten: ${fehlen.length} geplante Einheiten sind auf einmal verschwunden. Fehlt der Ordner plan?`
    };
  const ende = soll.reduce((m, p) => (p.date > m ? p.date : m), bis),
    r0 = await api.ruf('GET', `/athlete/0/events?oldest=${t}&newest=${ende}&category=WORKOUT`);
  if (!gut(r0) || !Array.isArray(r0.json))
    return {
      merk,
      ok: false,
      text: gut(r0) ? 'Intervals.icu hat unlesbar geantwortet.' : meldung(r0) + '.',
      schluessel: r0.code === 401 || r0.code === 403
    };
  const liste = r0.json,
    eigene = new Set(
      Object.values(merk)
        .map(m => m.icu)
        .filter(Boolean)
    );
  let halt = '';
  const setz = (p, stand, icu, hinweis = '') => {
    merk[p.id] = { datum: p.date, titel: p.title, stand, hinweis, icu, hash: hash(p) };
  };
  for (const p of soll) {
    if (halt) break;
    const m = merk[p.id],
      offen = !m || m.hash !== hash(p) || m.stand === 'steht schon dort' || (voll && m.stand !== 'übertragen'),
      da2 = m && m.icu && liste.some(e => String(e.id) === m.icu);
    const fort = !!(m && m.icu && !da2); // Eintrag gibt es dort nicht mehr
    if (!offen && fort && !voll) {
      if (m.stand === 'übertragen') {
        m.stand = 'dort gelöscht';
        m.hinweis = 'In Intervals.icu gelöscht. Soll die Einheit wieder hinein, wähle in der App „Jetzt abgleichen“.';
      }
      continue;
    }
    if (!offen && !fort) {
      // Meldungen von Wahoo oder MyWhoosh, die Intervals.icu am Eintrag vermerkt
      const e = da2 && liste.find(x => String(x.id) === m.icu),
        f = (e && Array.isArray(e.push_errors) ? e.push_errors : [])
          .map(x => `${x.service || 'Gerät'}: ${x.message || 'Fehler'}`)
          .join('; ')
          .slice(0, 300);
      if (e && (f || /^\S+: /.test(m.hinweis))) m.hinweis = f;
      continue;
    }
    let icu = m && m.icu && (da2 || m.hash !== hash(p)) ? m.icu : '';
    if (!icu) {
      const e = liste.find(x => x.uid === p.id + EIGEN);
      if (e) icu = String(e.id);
    }
    if (!icu) {
      const fremd = liste.filter(
          e =>
            String(e.start_date_local || '').slice(0, 10) === p.date &&
            PASST[p.sport].test(String(e.type || '')) &&
            !eigene.has(String(e.id)) &&
            !String(e.uid || '').includes(EIGEN)
        ),
        gleich = fremd.find(e => glatt(e.description) === glatt(T.icuText(p)));
      if (gleich) {
        setz(p, 'übertragen', String(gleich.id), 'war schon eingetragen');
        eigene.add(String(gleich.id));
        continue;
      }
      if (fremd.length) {
        setz(
          p,
          'steht schon dort',
          '',
          `„${fremd[0].name || 'Workout'}“ steht an diesem Tag schon in Intervals.icu. Lösche es dort, wenn die Einheit aus dem Plan gelten soll.`
        );
        continue;
      }
    }
    let r = icu ? await api.ruf('PUT', '/athlete/0/events/' + encodeURIComponent(icu), koerper(p)) : null;
    if (r && r.code === 404) {
      r = null;
      icu = '';
    }
    if (!r) r = await api.ruf('POST', '/athlete/0/events?upsertOnUid=true', koerper(p));
    if (!icu && dauerhaft(r)) {
      const k = koerper(p);
      delete k.uid;
      r = await api.ruf('POST', '/athlete/0/events?upsertOnUid=false', k);
    } // falls die eigene Kennung nicht angenommen wird
    if (gut(r)) {
      const id = r.json && r.json.id != null ? String(r.json.id) : icu;
      if (icu) z.geaendert++;
      else z.neu++;
      setz(p, 'übertragen', id);
      eigene.add(id);
    } else if (dauerhaft(r)) {
      setz(p, 'Fehler', icu, meldung(r));
      z.fehler++;
    } else halt = meldung(r);
  }
  for (const id of weg) {
    if (halt) break;
    const r = await api.ruf('DELETE', '/athlete/0/events/' + encodeURIComponent(merk[id].icu));
    if (gut(r) || r.code === 404) {
      delete merk[id];
      z.geloescht++;
    } else if (dauerhaft(r)) {
      merk[id].hinweis = 'Löschen hat nicht geklappt: ' + meldung(r);
      z.fehler++;
    } else halt = meldung(r);
  }
  for (const id of Object.keys(merk)) if (merk[id].datum < D.add(t, -14) || (!merk[id].icu && !da.has(id))) delete merk[id];
  const drin = soll.filter(p => merk[p.id] && merk[p.id].stand === 'übertragen' && merk[p.id].hash === hash(p)).length;
  return {
    merk,
    ok: !halt,
    z,
    text:
      [
        halt,
        `${drin} von ${soll.length} ${soll.length === 1 ? 'Einheit' : 'Einheiten'} der nächsten ${VORAUS} Tage in Intervals.icu`,
        soll.some(p => merk[p.id] && merk[p.id].stand === 'steht schon dort') ? 'An manchen Tagen steht dort schon ein anderes Workout' : ''
      ]
        .filter(Boolean)
        .join('. ') + '.'
  };
}

// Verbundene Geräte und die FTP, mit der Intervals.icu rechnet
export async function konto(api) {
  const o = {},
    v = await api.ruf('GET', '/athlete/0/connections'),
    s = await api.ruf('GET', '/athlete/0/sport-settings/Ride');
  if (gut(v) && v.json)
    o.geraete = `MyWhoosh ${v.json.mywhoosh_connected ? 'verbunden' : 'nicht verbunden'}, Wahoo ${v.json.wahoo_connected ? 'verbunden' : 'nicht verbunden'}`;
  if (gut(s) && s.json && s.json.ftp) o.ftp = [s.json.indoor_ftp || s.json.ftp, s.json.ftp];
  return o;
}

/* ---------- Fertige Einheiten holen ---------- */
// Aktivität von Intervals.icu in die Form bringen, die T.actBase erwartet
export const alsAktivitaet = x => ({
  id: String(x.id),
  name: x.name || '',
  description: x.description || '',
  sport_type: x.type || 'Workout',
  start_local: x.start_date_local,
  is_trainer: !!x.trainer,
  summary: {
    moving_time: x.moving_time || x.elapsed_time || 0,
    elapsed_time: x.elapsed_time || 0,
    distance: x.distance || 0,
    elevation_gain: x.total_elevation_gain || 0,
    total_calories: x.calories || 0,
    avg_cadence: x.average_cadence || 0
  },
  weather: x.average_weather_temp != null ? { temperature: x.average_weather_temp } : null
});
const minuten = s => +s.slice(0, 2) * 60 + +s.slice(3, 5);
// Dieselbe Einheit aus einer anderen Quelle, z. B. aus der Zeit mit Strava
export const doppelt = (a, acts) =>
  acts.find(
    b =>
      b.id !== a.id &&
      b.date === a.date &&
      b.sport === a.sport &&
      Math.abs(minuten(b.start) - minuten(a.start)) <= 6 &&
      Math.abs(b.sec - a.sec) <= Math.max(300, 0.15 * a.sec)
  );
const KANAL = {
  time: 'time',
  watts: 'watts',
  heartrate: 'heart_rate',
  cadence: 'cadence',
  velocity_smooth: 'velocity_smooth',
  distance: 'distance'
};
export async function einheitenHolen(api, ordner, t) {
  const cfg = ordner.cfg,
    alle = ordner.acts(),
    letzte = alle.filter(a => a.src !== 'ich').reduce((m, a) => (a.date > m ? a.date : m), D.add(t, -30)),
    von = D.add(letzte < D.add(t, -90) ? D.add(t, -90) : letzte, -5);
  const r = await api.ruf('GET', `/athlete/0/activities?oldest=${von}&newest=${t}T23:59:59`);
  if (!gut(r) || !Array.isArray(r.json)) return { ok: false, text: gut(r) ? 'Intervals.icu hat unlesbar geantwortet.' : meldung(r) + '.' };
  let neu = 0,
    teil = 0;
  const ids = new Set(),
    strava = [];
  for (const x of r.json.slice().reverse()) {
    if (String(x.source || '').toUpperCase() === 'STRAVA' || x._note || !x.type) {
      strava.push(String(x.start_date_local || '').slice(0, 10));
      continue;
    } // nur ein Platzhalter ohne Werte
    const a = alsAktivitaet(x),
      alt = alle.find(b => b.id === a.id);
    ids.add(a.id);
    let o = T.actBase(a, cfg);
    if (!o.sec) continue;
    if (alt && !alt.part && Math.abs(alt.sec - o.sec) <= 2) {
      if (alt.name !== o.name && ordner.act.has(o.id)) ordner.schreib('act', o.id, Object.assign({}, alt, { name: o.name }));
      continue;
    }
    if (!alt && (alle.some(b => x.strava_id && b.id === String(x.strava_id)) || doppelt(o, alle))) continue;
    let verlauf = null;
    if (['ride', 'run', 'swim'].includes(o.sport) && !o.cm) {
      const s = await api.ruf('GET', `/activity/${encodeURIComponent(a.id)}/streams.json?types=${Object.keys(KANAL).join(',')}`),
        st = {};
      for (const k of gut(s) && Array.isArray(s.json) ? s.json : [])
        if (KANAL[k.type] && Array.isArray(k.data) && k.data.some(v => v)) st[KANAL[k.type]] = k.data;
      if (st.time && st.time.length > 30) {
        const f = T.actFull(o, st, cfg, alt);
        o = f.act;
        verlauf = f.trace;
        if (o.est && o.hr && o.hrq > 70)
          o.tss = Math.round((o.sec / 3600) * 100 * Math.pow(Math.max(0.1, (o.hr - 60) / ((cfg.lthr || 175) - 60)), 1.6));
      } else if (!gut(s) && s.code !== 404) {
        o.part = 1;
        teil++;
      }
    }
    if (verlauf) ordner.schreib('trace', o.id, verlauf);
    ordner.schreib('act', o.id, o);
    alle.push(o);
    if (!alt) neu++;
  }
  // Dort gelöschte Einheiten verschwinden auch hier; von Hand eingetragene und ältere bleiben
  const fort = [...ordner.act.values()].filter(b => /^i\d+$/.test(b.id) && b.date > von && !ids.has(b.id));
  if (fort.length <= 3)
    for (const b of fort) {
      ordner.loesch('act', b.id);
      ordner.loesch('trace', b.id);
    } // mehr auf einmal ist eher eine Störung
  const n = strava.length;
  return {
    ok: true,
    neu,
    nurStrava: [...new Set(strava)].filter(D.ok).sort(),
    text: [
      `Aktuell bis ${D.day(t)}`,
      n
        ? `${n} ${n === 1 ? 'Einheit kommt' : 'Einheiten kommen'} nur über Strava und ${n === 1 ? 'fehlt' : 'fehlen'} deshalb hier, denn Strava-Daten gibt Intervals.icu nicht weiter`
        : '',
      teil ? `${teil} ohne Verlauf, der nächste Lauf versucht es wieder` : ''
    ]
      .filter(Boolean)
      .map(x => (x.endsWith('.') ? x : x + '.'))
      .join(' ')
  };
}
