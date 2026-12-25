/* Daten und Einstellungen: Werte, Tests, Zonen, Sicherung. Die Verbindungen kommen aus host.js */
(function () {
  'use strict';
  const T = window.T,
    D = T.D,
    S = T.S,
    esc = T.esc,
    ic = T.ic,
    nf = T.nf;
  T.viewData = function (el) {
    const c = S.cfg,
      t = D.today(),
      fi = T.ftpAt(c, t, true),
      fo = T.ftpAt(c, t, false),
      is = S.owner !== false;
    el.innerHTML = `<section class="band"><div class="wrap"><h1>Daten und Verbindungen</h1><div class="two"><div class="wrap">
${T.host.html(is)}</div>
  <div class="wrap"><div class="panel"><h2>Deine Werte</h2><form class="form" id="f-cfg" style="margin-top:14px"><div class="f2"><label class="fld">Gewicht (kg)<input type="number" id="v-kg" step="0.1" min="40" max="150" inputmode="decimal" value="${c.kg}"></label><label class="fld">HFmax<input type="number" id="v-hf" min="120" max="230" inputmode="numeric" value="${c.hfMax}"></label><label class="fld">Schwellenpuls<input type="number" id="v-lt" min="100" max="210" inputmode="numeric" value="${c.lthr}"></label></div><button class="btn">Speichern</button></form><p class="muted sm" style="margin-top:12px">Diese Werte gelten nur in der App. In Intervals.icu trägst du sie getrennt ein.</p></div>
  <div class="panel"><h2>Neuer Test</h2><p class="muted" style="margin:4px 0 14px">Aus der besten Minute im Ramp-Test wird die FTP: Faktor ${nf(c.ramp.ftp, 3)}.</p><form class="form" id="f-test"><div class="f2"><label class="fld">Datum<input type="date" id="t-date" value="${t}" required></label><label class="fld">Beste Minute (W)<input type="number" id="t-best" min="100" max="700" inputmode="numeric" placeholder="370"></label><label class="fld">oder CP (W)<input type="number" id="t-cp" min="100" max="500" inputmode="numeric"></label></div><p class="b" id="t-out"></p><button class="btn">Übernehmen</button></form></div>
  <div class="panel"><h2>Zonen</h2><p class="muted" style="margin:4px 0 10px">FTP ${fi} W am Trainer, ${fo} W draußen.</p>${T.table(
    ['Zone', '% FTP', 'Trainer (W)', 'Draußen (W)', 'Puls'],
    (c.zonen || []).map(z => [
      `${z[0]} ${z[1]}`,
      ...[100, fi, fo].map(f =>
        z[3] ? `${z[2] ? Math.round((z[2] * f) / 100) + '–' : '≤ '}${Math.round((z[3] * f) / 100)}` : `ab ${Math.round((z[2] * f) / 100)}`
      ),
      z[4]
    ]),
    'nw'
  )}</div>
  ${T.host.claude()}
  <div class="panel"><h2>Sicherung</h2><p style="margin:4px 0 14px">Alle Pläne, Einheiten und Checks als eine JSON-Datei.</p><button type="button" class="btn" data-a="export">${ic('dl', 's')}Daten herunterladen</button></div></div></div></div></section>`;
  };
  T.testOut = () => {
    const c = S.cfg,
      b = +T.$('#t-best').value,
      cp = +T.$('#t-cp').value,
      f = cp ? Math.round(cp * 0.95) : b ? Math.round(b * c.ramp.ftp) : 0,
      e = T.$('#t-out');
    e.textContent = f ? `FTP ${f} W am Trainer (${nf(f / c.kg, 2)} W/kg), ${Math.round(f * (c.outFactor || 1))} W draußen` : '';
    return f;
  };
  T.saveTest = async function () {
    const c = S.cfg,
      d = T.$('#t-date').value,
      b = +T.$('#t-best').value,
      cp = +T.$('#t-cp').value,
      f = T.testOut();
    if (!f || !D.ok(d)) {
      T.toast('Trag die beste Minute oder die CP ein.');
      return;
    }
    const id = `${d}-${cp ? 'cp' : 'ramp'}`,
      old = c,
      of = c.outFactor || 1;
    await T.put(
      'test',
      id,
      Object.assign(
        { id, date: d, kind: cp ? 'cp' : 'ramp', ftp: f, cp: cp || Math.round(b * c.ramp.cp), note: 'In der App eingetragen' },
        b ? { best: b } : {}
      )
    ).catch(() => {});
    const hist = (c.ftpHist || [])
      .filter(x => x.from !== d)
      .concat({ from: d, in: f, out: Math.round(f * of), note: cp ? 'CP-Test' : 'Ramp' })
      .sort((a, b) => (a.from < b.from ? -1 : 1));
    await T.put('config', 'main', Object.assign({}, c, { ftpHist: hist, cp: cp || Math.round(b * c.ramp.cp) })).catch(() => {});
    T.toast(`FTP ab ${D.short(d)}: ${f} W`, async () => {
      await T.del('test', id).catch(() => {});
      await T.put('config', 'main', old).catch(() => {});
      T.refresh();
    });
    T.refresh();
  };
  T.exportAll = async function () {
    const o = { exportiert: new Date().toISOString(), config: S.cfg };
    for (const k of ['plan', 'block', 'event', 'test', 'insight', 'coach']) o[k] = [...S[k].values()];
    o.act = T.acts();
    o.day = [...T.days().values()];
    await T.host.save(`trainingszentrale-${D.today()}.json`, JSON.stringify(o, null, 1));
  };
})();
