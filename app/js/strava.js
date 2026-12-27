/* Titel, Text und Zustand für Strava. Ohne Oberfläche, läuft auch in Node. Der Knopf dazu steht in posten.js, hochgeladen wird in
   scripts/strava.mjs. Der Vorschlag nennt nur, was zur Einheit gehört. Notizen, Gewicht, Puls und der Tages-Check bleiben draußen */
(function (g) {
  'use strict';
  const T = g.T,
    TM = g.TM,
    D = T.D,
    K = T.K,
    nf = T.nf,
    P = (T.P = {});
  // Abschnitte in der Reihenfolge, in der sie im Text stehen. Der erste ist im Feed von Strava sofort zu sehen
  P.TEILE = {
    was: 'Was du gemacht hast',
    saetze: 'Übungen und Sätze',
    werte: 'Werte',
    best: 'Bestwerte',
    zonen: 'Zonen',
    form: 'Fitness und Form'
  };
  const W = x => `${nf(x)} W`,
    punkte = l => l.filter(Boolean).join(' · '),
    // Blöcke auf halbe Minuten genau, ab zehn Minuten auf ganze: 2:30 min, 15 min, 1:05 h
    lang = s => {
      const r = s < 600 ? Math.round(s / 30) * 30 : Math.round(s / 60) * 60;
      return r % 60 ? `${T.ms(r)} min` : T.hm(r);
    };

  /* ---------- Rad, Laufen, Schwimmen ---------- */
  const bloecke = a => {
    const l = T.Z.gruppe(a.iv).map(i => a.iv[i]),
      sek = T.sum(l, x => x[1]);
    if (!sek || !T.Z.intervalle(a)) return '';
    const w = T.sum(l, x => x[1] * x[2]) / sek;
    return `${l.length > 1 ? `${l.length} × ` : ''}${lang(sek / l.length)} bei ${W(w)}${a.ftp ? ` (${nf((100 * w) / a.ftp)} % der FTP)` : ''}`;
  };
  const locker = a => {
    const s = a.lmh ? T.sum(a.lmh, x => x) : 0;
    return s && a.lmh[0] >= 0.8 * s ? `Grundlage, zu ${nf((100 * a.lmh[0]) / s)} % locker` : '';
  };
  const zonen = a => {
    const s = a.z ? T.sum(a.z, x => x) : 0;
    return s ? punkte(a.z.map((x, i) => x >= 0.03 * s && `${TM.ZN[i]} ${nf((100 * x) / s)} %`)).replace(/^./, 'Zonen: $&') : '';
  };
  // Beste Leistung über verschiedene Dauern, dazu, welche davon es lange nicht gab. Outdoor-Watt zählen dafür umgerechnet.
  // Nach einer lockeren Fahrt sagen sie nichts
  const DAUER = { 60: '1 min', 300: '5 min', 1200: '20 min', 3600: '1 h' },
    VIELE = 10; // so viele Fahrten davor braucht ein Vergleich
  const bestwerte = (a, { acts = [], cfg }) => {
    const f = x => (T.drin(x) ? 1 : T.outF(cfg)),
      l = Object.keys(DAUER).filter(k => a.best && a.best[k] > 0),
      davor = acts.filter(
        x => x.sport === 'ride' && x.best && x.date >= D.add(a.date, -365) && x.date + (x.start || '') < a.date + (a.start || '')
      ),
      monate = davor.length ? Math.min(12, Math.floor(D.diff(davor[0].date, a.date) / 30)) : 0,
      neu = l.filter(k => {
        const alt = davor.filter(x => x.best[k] > 0).map(x => x.best[k] / f(x));
        return monate > 1 && alt.length >= VIELE && a.best[k] / f(a) >= Math.max(...alt) + 0.5;
      });
    return !l.length || (locker(a) && !neu.length)
      ? ''
      : `Beste ${punkte(l.map(k => `${DAUER[k]} ${W(a.best[k])}`))}` +
          (neu.length ? `\nSo hoch wie seit ${monate} Monaten nicht: ${neu.map(k => DAUER[k]).join(', ')}` : '');
  };

  /* ---------- Kraft ---------- */
  // o.namen: frühere Namen von Übungen, o.v: Verlauf je Übung
  const uebungen = (a, o) => [...K.verlauf([a], o.namen, true).values()].map(([x]) => x),
    saetze = (a, o) =>
      uebungen(a, o)
        .map(x => `${x.n}: ${K.saetze(x.s, x.n)}`)
        .join('\n'),
    rekorde = (a, o) => {
      const l = uebungen(a, o)
        .map(x => {
          const davor = ((o.v && o.v.get(K.key(x.n))) || []).filter(y => y.d + (y.a.start || '') < a.date + (a.start || '')),
            r = K.rekordIn(x.n, x.s, K.best(davor));
          return r && `${x.n} ${K.satz(r.kg, r.r, x.n)}`;
        })
        .filter(Boolean);
      return l.length ? `${l.length > 1 ? 'Neue Bestwerte' : 'Neuer Bestwert'}: ${l.join(', ')}` : '';
    };

  /* ---------- Vorschlag ---------- */
  // o: { cfg, acts, namen, v, last }. last: Fitness und Form an dem Tag. Ergebnis: [[Abschnitt, Text]], leere fehlen
  P.abschnitte = (a, o) => {
    const kraft = a.sport === 'gym',
      t = a.vol >= 1000 ? `${nf(a.vol / 1000, 1)} t` : a.vol > 0 ? `${nf(a.vol)} kg` : '';
    return Object.entries({
      was: kraft ? '' : bloecke(a) || locker(a),
      saetze: kraft ? saetze(a, o) : '',
      werte: kraft
        ? punkte([a.sets && `${nf(a.sets)} ${a.sets === 1 ? 'Satz' : 'Sätze'}`, t && `${t} bewegt`])
        : punkte([a.np && `NP ${W(a.np)}`, a.if && `IF ${nf(a.if, 2)}`, a.tss && !a.est && `${nf(a.tss)} TSS`, a.kj && `${nf(a.kj)} kJ`]),
      best: kraft ? rekorde(a, o) : a.sport === 'ride' ? bestwerte(a, o) : '',
      zonen: kraft ? '' : zonen(a),
      form: o.last && !o.last.neu ? punkte([`Fitness ${nf(o.last.c)}`, `Ermüdung ${nf(o.last.f)}`, `Form ${T.formZahl(o.last)}`]) : ''
    })
      .filter(x => x[1])
      .map(([k, x]) => [k, x.replace(/\u00a0/g, ' ')]);
  };
  // Ein Abschnitt je Zeile, um mehrzeilige herum bleibt Platz
  P.text = (l, ohne = []) =>
    l
      .filter(x => !ohne.includes(x[0]))
      .map(x => x[1])
      .reduce((t, x, i, m) => t + (!i ? '' : (x + m[i - 1]).includes('\n') ? '\n\n' : '\n') + x, '');
  P.titel = (a, p) => String((a.sport !== 'gym' && p && p.title) || a.name || T.SP[a.sport]).trim();
  // Haken bei Abschnitt k gesetzt oder entfernt. ohne: was bis dahin fehlte. Von Hand Geändertes bleibt stehen
  P.schalte = (text, l, ohne, k, an) => {
    const neu = ohne.filter(x => x !== k).concat(an ? [] : k),
      sauber = t => t.replace(/\n{3,}/g, '\n\n').trim();
    if (sauber(text) === P.text(l, ohne)) return P.text(l, neu);
    const i = l.findIndex(x => x[0] === k),
      t = l[i][1];
    if (!an) return sauber(text.replace(t, ''));
    if (text.includes(t)) return text;
    const nach = l.slice(i + 1).find(x => text.includes(x[1]));
    return sauber(nach ? text.replace(nach[1], () => `${t}\n${nach[1]}`) : `${text}\n${t}`);
  };

  /* ---------- Einträge in post/ ---------- */
  // um: wann zuletzt auf „Posten“ gedrückt wurde. fertig: welchen Auftrag die Automatik erledigt hat, grund: warum es nicht ging,
  // sid: Kennung auf Strava. Ohne um ist es nur ein Entwurf, zum Beispiel von Claude, den niemand postet
  P.stand = x => (!x || !x.um ? null : x.um !== x.fertig ? 'offen' : x.grund || !x.sid ? 'fehler' : 'da');
  P.link = x => (/^\d+$/.test(String(x.sid)) ? `https://www.strava.com/activities/${x.sid}` : '');

  if (typeof module !== 'undefined') module.exports = P;
})(typeof globalThis !== 'undefined' ? globalThis : this);
