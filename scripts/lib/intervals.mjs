// Austausch mit Intervals.icu: geplante Einheiten hin, fertige Einheiten und Gewicht zurück.
// Strava-Aktivitäten gibt Intervals.icu nicht weiter; MyWhoosh und Wahoo müssen dort direkt verbunden sein.
import { D, GH, T, TM } from './daten.mjs';
import { fitRunden } from './fit.mjs';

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
      const roh = Buffer.from(await r.arrayBuffer()),
        text = roh.toString();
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
      return { code: r.status, text, json, roh };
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
const minuten = s => +String(s).slice(0, 2) * 60 + +String(s).slice(3, 5);
// Dieselbe Einheit aus einer anderen Quelle, z. B. aus der Zeit mit Strava. Von Hand eingetragen ist der Beginn oft nur geschätzt.
// Krafttraining läuft in der App und nebenbei auf der Uhr: Überschneiden sich die Zeiten, ist es dasselbe, auch bei anderer Dauer.
const zugleich = (a, b) => minuten(a.start) < minuten(b.start) + b.sec / 60 && minuten(b.start) < minuten(a.start) + a.sec / 60;
export const gleich = (a, b) =>
  b.id !== a.id &&
  b.date === a.date &&
  b.sport === a.sport &&
  !(Math.abs(minuten(b.start) - minuten(a.start)) > (b.src === 'ich' && !a.cm ? 180 : 6)) &&
  (Math.abs(b.sec - a.sec) <= Math.max(300, 0.15 * a.sec) || (a.sport === 'gym' && b.src === 'ich' && zugleich(a, b)));
const KANAL = {
  time: 'time',
  watts: 'watts',
  heartrate: 'heart_rate',
  cadence: 'cadence',
  velocity_smooth: 'velocity_smooth',
  distance: 'distance',
  altitude: 'altitude'
};
const RUNDEN_TAGE = 3; // so lange versucht der Abgleich, fehlende Runden nachzuholen
// Verlauf einer Einheit: { s Antwort, st Reihen }
async function stroeme(api, id) {
  const s = await api.ruf('GET', `/activity/${encodeURIComponent(id)}/streams.json?types=${Object.keys(KANAL).join(',')}`),
    st = {};
  for (const k of gut(s) && Array.isArray(s.json) ? s.json : [])
    if (KANAL[k.type] && Array.isArray(k.data) && k.data.some(v => v)) st[KANAL[k.type]] = k.data;
  return { s, st };
}
// Runden stehen nur in der Originaldatei vom Gerät. Was Intervals.icu selbst als Intervalle erkennt, sind keine.
// null: gerade nicht erreichbar, der nächste Lauf versucht es wieder. Leer: Es gibt keine
async function runden(api, id, st) {
  const r = await api.ruf('GET', `/activity/${encodeURIComponent(id)}/file`);
  if (!gut(r) && r.code !== 404 && !dauerhaft(r)) return null;
  return TM.rundenLage(st, gut(r) ? fitRunden(r.roh) : []);
}
const RUECK = 30, // Tage, die jeder Lauf zurückschaut: Manche Fahrt kommt erst Tage später an
  RUECK_VOLL = 90, // bei „voll“ und nach einer langen Pause
  WARTEN = 45; // Minuten, die eine Einheit dort fehlen muss, bevor sie hier verschwindet
// vermisst: was beim letzten Lauf dort fehlte, { id: seit wann }
export async function einheitenHolen(api, ordner, t, { voll = false, jetzt = new Date(), vermisst = {} } = {}) {
  const cfg = ordner.cfg,
    alle = ordner.acts(),
    letzte = alle.filter(a => a.src !== 'ich' && a.date <= t).reduce((m, a) => (a.date > m ? a.date : m), ''),
    zurueck = voll ? RUECK_VOLL : Math.min(RUECK_VOLL, Math.max(RUECK, letzte ? D.diff(letzte, t) + 5 : 0)),
    von = D.add(t, -zurueck),
    frisch = D.add(letzte > von ? letzte : von, -5); // nur so weit zurück gilt, was dort fehlt oder nur über Strava kommt
  // Ohne Archiv sähen ältere Einheiten neu aus und würden darüber gespeichert
  const archiv = ordner.fehler.find(f => f[0].startsWith('arch/'));
  if (archiv) return { ok: false, text: `Neue Einheiten kommen erst wieder, wenn ${archiv[0]} repariert ist.` };
  const r = await api.ruf('GET', `/athlete/0/activities?oldest=${von}&newest=${t}T23:59:59`);
  if (!gut(r) || !Array.isArray(r.json)) return { ok: false, text: gut(r) ? 'Intervals.icu hat unlesbar geantwortet.' : meldung(r) + '.' };
  let neu = 0,
    teil = 0;
  const ids = new Set(),
    strava = [],
    kaputt = new Set(ordner.fehler.map(f => f[0]));
  for (const x of r.json.slice().reverse()) {
    const a = alsAktivitaet(x),
      tag = String(x.start_date_local || '').slice(0, 10);
    ids.add(a.id);
    if (String(x.source || '').toUpperCase() === 'STRAVA' || x._note || !x.type) {
      if (tag >= frisch) strava.push(tag);
      continue;
    } // nur ein Platzhalter ohne Werte
    if (!D.ok(tag) || kaputt.has(`act/${a.id}.json`)) continue; // Unlesbares nicht überschreiben, darin kann geprüfter Puls stehen
    const alt = ordner.act.get(a.id) || alle.find(b => b.id === a.id);
    let o = T.actBase(a, cfg);
    if (!o.sec) continue;
    if (alt && alt.txt) o.txt = alt.txt;
    if (alt && alt.rpe) o.rpe = alt.rpe;
    const umbenannt = () => {
      if (alt.name !== o.name && ordner.act.has(o.id)) ordner.schreib('act', o.id, Object.assign({}, alt, { name: o.name }));
    };
    if (alt && !alt.part && Math.abs(alt.sec - o.sec) <= 2) {
      umbenannt();
      const da = ordner.act.get(a.id);
      if (da && !da.rd && tag >= D.add(t, -RUNDEN_TAGE) && ordner.lies('trace', a.id)) {
        const { st } = await stroeme(api, a.id),
          rd = st.time && st.time.length > 30 ? await runden(api, a.id, st) : null;
        if (rd) ordner.schreib('act', a.id, Object.assign({}, da, { rd }));
      }
      continue;
    }
    const messbar = ['ride', 'run', 'swim'].includes(o.sport) && !o.cm,
      doppelt = alt ? [] : alle.filter(b => (x.strava_id && b.id === String(x.strava_id)) || gleich(o, b)),
      // Von Hand eingetragen und doch noch aufgezeichnet: Die Aufzeichnung ersetzt den Eintrag. Kraft bleibt, nur im Eintrag stehen die Sätze.
      vonHand = messbar && doppelt.length === 1 && doppelt[0].src === 'ich' && ordner.act.has(doppelt[0].id) ? doppelt[0] : null;
    if (doppelt.length && !vonHand) continue;
    let verlauf = null;
    if (messbar) {
      const { s, st } = await stroeme(api, a.id);
      if (st.time && st.time.length > 30) {
        const f = T.actFull(o, st, cfg, alt);
        o = f.act;
        verlauf = f.trace;
        const rd = await runden(api, a.id, st);
        if (rd || (alt && alt.rd)) o.rd = rd || alt.rd;
        if (o.est && o.hr && o.hrq > 70)
          o.tss = Math.round((o.sec / 3600) * 100 * Math.pow(Math.max(0.1, (o.hr - 60) / ((cfg.lthr || 175) - 60)), 1.6));
      } else if (!gut(s) && s.code !== 404) {
        o.part = 1;
        teil++;
        if (vonHand) continue; // erst ersetzen, wenn der Verlauf da ist
      }
    }
    // Kommt weniger zurück, als schon da ist, bleibt der bisherige Stand, vor allem selbst geprüfter Puls
    if (alt && !alt.part && (o.part || (alt.np != null && o.np == null) || (alt.hrOk && !o.hrOk))) {
      umbenannt();
      continue;
    }
    if (vonHand) {
      const notiz = [vonHand.name === o.name ? '' : vonHand.name, vonHand.txt, o.txt].filter(Boolean);
      if (notiz.length) o.txt = notiz.join('\n');
      if (vonHand.rpe) o.rpe = vonHand.rpe;
      ordner.loesch('act', vonHand.id);
      const post = ordner.post.get(vonHand.id); // steht sie schon auf Strava, gilt das weiter
      if (post) {
        ordner.schreib('post', o.id, post);
        ordner.loesch('post', vonHand.id);
      }
      alle.splice(alle.indexOf(vonHand), 1);
      for (const p of [...ordner.plan.values()])
        if (Array.isArray(p.pin) && p.pin.includes(vonHand.id))
          ordner.schreib('plan', p.id, Object.assign({}, p, { pin: p.pin.map(i => (i === vonHand.id ? o.id : i)) }));
    }
    if (verlauf) ordner.schreib('trace', o.id, verlauf);
    ordner.schreib('act', o.id, o);
    alle.push(o);
    if (!alt) neu++;
  }
  // Dort gelöschte Einheiten verschwinden auch hier; von Hand eingetragene und ältere bleiben. Weil die Liste auch einmal unvollständig
  // sein kann, erst nach einer Weile, nie viele auf einmal und nie mit selbst geprüftem Puls: Diese löscht nur er selbst, in der App.
  const fort = r.json.length
      ? [...ordner.act.values()].filter(b => /^i\d+$/.test(b.id) && !ids.has(b.id) && b.date >= von && (b.date > frisch || vermisst[b.id]))
      : [],
    zeit = jetzt.toISOString().slice(0, 16) + 'Z',
    fehlt = r.json.length ? {} : Object.assign({}, vermisst),
    weg = [],
    bleibt = [];
  for (const b of fort) {
    const seit = vermisst[b.id] || zeit;
    if (Date.parse(zeit) - Date.parse(seit) >= WARTEN * 6e4) {
      if (!b.hrBy && fort.length <= 3) {
        ordner.loesch('act', b.id);
        ordner.loesch('trace', b.id);
        weg.push(b);
        continue;
      }
      bleibt.push(b);
    }
    fehlt[b.id] = seit;
  }
  const n = strava.length,
    was = l =>
      l
        .slice(0, 4)
        .map(b => `„${b.name || T.SP[b.sport]}“ vom ${D.day(b.date)}`)
        .join(', ') + (l.length > 4 ? ` und ${l.length - 4} weitere` : '');
  return {
    ok: true,
    neu,
    vermisst: fehlt,
    nurStrava: [...new Set(strava)].filter(D.ok).sort(),
    text: [
      `Aktuell bis ${D.day(t)}`,
      n
        ? `${n} ${n === 1 ? 'Einheit kommt' : 'Einheiten kommen'} nur über Strava und ${n === 1 ? 'fehlt' : 'fehlen'} deshalb hier, denn Strava-Daten gibt Intervals.icu nicht weiter`
        : '',
      teil ? `${teil} ohne Verlauf, der nächste Lauf versucht es wieder` : '',
      weg.length ? `Gelöscht, weil es sie in Intervals.icu nicht mehr gibt: ${was(weg)}` : '',
      bleibt.length ? `Fehlt in Intervals.icu, bleibt aber hier, bis du es im Kalender löschst: ${was(bleibt)}` : ''
    ]
      .filter(Boolean)
      .map(x => (x.endsWith('.') ? x : x + '.'))
      .join(' ')
  };
}

/* ---------- Gewicht und Körperfett holen ---------- */
const WIEGEN_TAGE = 90; // so weit zurück zählt, was dort nachgetragen oder berichtigt wird
const wert = (x, von, bis) => (x >= von && x <= bis ? Math.round(x * 10) / 10 : null);
// Die Waage schreibt über das Handy nach Intervals.icu, Gewicht und Körperfett zusammen. Dort stehen aber auch Gewichte, die niemand gemessen
// hat: an Tagen ohne Messung das von davor (tempWeight), an Trainingstagen oft das aus einem Profil, zum Beispiel bei Strava, als glatte Zahl
// und manchmal anstelle der Messung. Deshalb zählt nur ein Gewicht mit Nachkommastelle und Körperfett am selben Tag. Eine schon geholte
// Messung bleibt, wenn ein Profilgewicht sie ersetzt. Sonst folgt Geholtes (src: 'icu') jeder Änderung dort, von Hand Eingetragenes bleibt.
// Gibt zurück, was in den Einstellungen steht
export async function gewichtHolen(api, ordner, t) {
  const r = await api.ruf('GET', `/athlete/0/wellness?oldest=${D.add(t, -WIEGEN_TAGE)}&newest=${t}`);
  if (!gut(r) || !Array.isArray(r.json)) return gut(r) ? 'Intervals.icu hat unlesbar geantwortet.' : meldung(r) + '.';
  const tage = r.json
    .filter(x => x && D.ok(x.id))
    .map(x => ({
      tag: x.id,
      kg: x.tempWeight ? null : wert(x.weight, 40, 150),
      fett: wert(x.bodyFat, 2, 70),
      profil: Number.isInteger(x.weight)
    }))
    .sort((a, b) => (a.tag < b.tag ? -1 : 1));
  if (!tage.some(x => x.kg)) return ''; // noch keine Waage, oder dort ist alles weg: Dann bleibt hier alles
  const cfg = ordner.cfg,
    alt = (Array.isArray(cfg.kgHist) ? cfg.kgHist : []).filter(Boolean),
    neu = new Map(alt.map(x => [x.from, x]));
  for (const { tag, kg, fett, profil } of tage) {
    const da = neu.get(tag);
    if (da && da.src !== 'icu') neu.set(tag, fett ? { ...da, fett } : da);
    else if (kg && fett && !profil) neu.set(tag, { from: tag, kg, fett, src: 'icu' });
    else if (da && !(kg && fett && da.fett)) neu.delete(tag);
  }
  const kgHist = [...neu.values()].sort((a, b) => (a.from < b.from ? -1 : 1)),
    [vor, nach] = [alt, kgHist].map(l => l[l.length - 1] || {});
  if (!GH.gleich(alt, kgHist))
    ordner.schreib('config', 'main', {
      ...cfg,
      ...(nach.kg && (vor.from !== nach.from || vor.kg !== nach.kg) ? { kg: nach.kg } : {}),
      kgHist
    });
  const letzte = tage.filter(x => x.fett && (neu.get(x.tag) || {}).fett).pop(),
    ohne = tage.filter(x => x.kg && x.fett && !neu.has(x.tag)).pop(); // von der Waage kam nur das Körperfett an
  if (ohne && !(letzte && letzte.tag > ohne.tag))
    return `Das Gewicht vom ${D.day(ohne.tag)} zählt nicht: Eine glatte Zahl kommt meist aus einem Profil.${ohne.tag === t ? ' Stimmt sie, trag sie unter „Fortschritt“ ein.' : ''}`;
  if (letzte) return `Letzte Messung vom ${D.day(letzte.tag)}`;
  return 'Noch keine Messung von der Waage. Es zählen nur Tage, an denen in Intervals.icu Gewicht und Körperfett stehen.';
}
