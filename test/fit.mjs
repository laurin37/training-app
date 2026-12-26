// Schreibt kleine FIT-Dateien für die Tests, so knapp wie möglich und ohne Prüfsumme.
// runden: [[Beginn, Dauer, Meter]] und messungen in Sekunden ab t0
const kopf = n => {
  const b = Buffer.alloc(14);
  b[0] = 14;
  b[1] = 0x20;
  b.writeUInt32LE(n, 4);
  b.write('.FIT', 8, 'latin1');
  return b;
};
export function fitDatei({ messungen = [0], runden = [], gross = false, t0 = 1100000000 }) {
  const u32 = l => {
      const b = Buffer.alloc(4 * l.length);
      l.forEach((x, i) => (gross ? b.writeUInt32BE(x >>> 0, 4 * i) : b.writeUInt32LE(x >>> 0, 4 * i)));
      return b;
    },
    // Nummer der Nachricht, Felder [[Nummer, Länge]] und dazu Felder eines Zusatzgeräts
    art = (nr, art, felder, zusatz = []) => {
      const n = Buffer.alloc(2);
      if (gross) n.writeUInt16BE(art);
      else n.writeUInt16LE(art);
      return Buffer.concat([
        Buffer.from([0x40 | (zusatz.length ? 0x20 : 0) | nr, 0, +gross]),
        n,
        Buffer.from([felder.length, ...felder.flatMap(([f, l]) => [f, l, l === 4 ? 0x86 : 2])]),
        ...(zusatz.length ? [Buffer.from([zusatz.length, ...zusatz.flatMap(l => [0, l, 0])])] : [])
      ]);
    },
    teile = [
      art(0, 20, [[253, 4], [3, 1]], [2]), // prettier-ignore
      art(1, 19, [[253, 4], [2, 4], [7, 4], [9, 4]]), // prettier-ignore
      ...messungen.map(s => Buffer.concat([Buffer.from([0]), u32([t0 + s]), Buffer.from([140, 1, 2])])),
      ...runden.map(([a, d, m]) => Buffer.concat([Buffer.from([1]), u32([t0 + a + d, t0 + a, d * 1000, m == null ? 0xffffffff : m * 100])]))
    ],
    b = Buffer.concat(teile);
  return Buffer.concat([kopf(b.length), b, Buffer.alloc(2)]);
}
