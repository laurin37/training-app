// Liest die Runden aus einer FIT-Datei, wie Wahoo, Garmin und andere sie schreiben. Alles andere in der Datei wird übersprungen.
import { gunzipSync } from 'node:zlib';

const RUNDE = 19,
  MESSUNG = 20,
  ZEIT = 253,
  LEER = 0xffffffff;

// Ergebnis: [[Beginn, Ende, Meter oder null]], Zeiten in Sekunden seit der ersten Messung. null, wenn es keine lesbare FIT-Datei ist
export function fitRunden(datei) {
  try {
    const b = datei[0] === 0x1f && datei[1] === 0x8b ? gunzipSync(datei) : datei;
    if (b.length < 14 || b.toString('latin1', 8, 12) !== '.FIT') return null;
    return lies(b);
  } catch (e) {
    return null; // abgeschnitten oder beschädigt
  }
}

function lies(b) {
  const ende = Math.min(b.length, b[0] + b.readUInt32LE(4)),
    arten = new Map(), // Aufbau der Nachrichten, je Nummer zuletzt festgelegt
    runden = [];
  let i = b[0],
    zeit = 0,
    start = null;
  while (i < ende) {
    const kopf = b[i++],
      knapp = kopf & 0x80; // Kurzform: Die Zeit steckt als Abstand im Kopf
    if (!knapp && kopf & 0x40) {
      const gross = b[i + 1] === 1,
        a = { gross, nr: gross ? b.readUInt16BE(i + 2) : b.readUInt16LE(i + 2), felder: [], laenge: 0 },
        n = b[i + 4];
      i += 5;
      for (let k = 0; k < n; k++, i += 3) {
        a.felder.push([b[i], a.laenge, b[i + 1]]);
        a.laenge += b[i + 1];
      }
      if (kopf & 0x20) for (let k = b[i++]; k > 0; k--, i += 3) a.laenge += b[i + 1]; // Felder von Zusatzgeräten
      arten.set(kopf & 0x0f, a);
      continue;
    }
    const a = arten.get(knapp ? (kopf >> 5) & 3 : kopf & 0x0f);
    if (!a) return null;
    if (i + a.laenge > ende) break;
    const wert = nr => {
      const f = a.felder.find(x => x[0] === nr);
      if (!f || f[2] !== 4) return null;
      const x = a.gross ? b.readUInt32BE(i + f[1]) : b.readUInt32LE(i + f[1]);
      return x === LEER ? null : x;
    };
    if (knapp) zeit += ((kopf & 31) - (zeit & 31) + 32) & 31;
    else zeit = wert(ZEIT) ?? zeit;
    if (a.nr === MESSUNG && start == null && zeit) start = zeit;
    if (a.nr === RUNDE) {
      const von = wert(2),
        dauer = wert(7) ?? wert(8),
        weg = wert(9);
      if (von != null && dauer != null) runden.push([von, von + dauer / 1000, weg == null ? null : weg / 100]);
    }
    i += a.laenge;
  }
  return start == null ? [] : runden.sort((x, y) => x[0] - y[0]).map(([x, y, m]) => [Math.max(0, x - start), y - start, m]);
}
