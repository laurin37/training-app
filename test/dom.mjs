// Kleiner Ersatz für den Browser: gerade genug, um die ganze App in Node zu öffnen und zu bedienen, ohne fremde Pakete.
// Das Daten-Repository ist ein Ordner, GitHub bildet scripts/lib/ghlokal.mjs nach.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { ghLokal } from '../scripts/lib/ghlokal.mjs';

const APP = join(import.meta.dirname, '../app'),
  SEITE = readFileSync(join(APP, 'index.html'), 'utf8'),
  SKRIPTE = [...SEITE.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]),
  LEER = new Set(['br', 'hr', 'img', 'input', 'link', 'meta']),
  ZEICHEN = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00a0', shy: '\u00ad' };
const klartext = s => s.replace(/&(?:#(\d+)|([a-z]+));/g, (g, n, w) => (n ? String.fromCodePoint(+n) : w in ZEICHEN ? ZEICHEN[w] : g)),
  strich = s => s.replace(/[A-Z]/g, c => '-' + c.toLowerCase());

/* ---------- Elemente ---------- */
class Element {
  constructor(tag, welt) {
    Object.assign(this, { tagName: tag.toUpperCase(), attr: new Map(), kinder: [], parentElement: null, welt, hoerer: [], style: {} });
    this.dataset = new Proxy(
      {},
      {
        get: (_, k) => (typeof k === 'string' ? (this.attr.get('data-' + strich(k)) ?? undefined) : undefined),
        set: (_, k, v) => (this.attr.set('data-' + strich(k), String(v)), true)
      }
    );
    this.classList = {
      contains: c => this.klassen().includes(c),
      add: c => void (this.className = [...new Set([...this.klassen(), c])].join(' ')),
      remove: c =>
        void (this.className = this.klassen()
          .filter(x => x !== c)
          .join(' '))
    };
  }
  // Kurz in Fehlermeldungen, sonst gibt Node das ganze Dokument aus
  [Symbol.for('nodejs.util.inspect.custom')]() {
    return `<${this.tagName.toLowerCase()} id="${this.id}" class="${this.className}">`;
  }
  klassen() {
    return (this.attr.get('class') || '').split(/\s+/).filter(Boolean);
  }
  getAttribute(k) {
    return this.attr.has(k) ? this.attr.get(k) : null;
  }
  setAttribute(k, v) {
    this.attr.set(k, String(v));
  }
  get innerHTML() {
    return this.html || '';
  }
  set innerHTML(h) {
    for (const k of this.kinder) if (k instanceof Element) k.parentElement = null;
    this.kinder = [];
    this.html = h;
    lies(h, this);
  }
  insertAdjacentHTML(_, h) {
    lies(h, this);
  }
  get textContent() {
    return this.kinder.map(k => (typeof k === 'string' ? k : k.textContent)).join('');
  }
  set textContent(t) {
    this.kinder = t === '' ? [] : [String(t)];
  }
  append(...l) {
    for (const e of l) {
      e.remove();
      e.parentElement = this;
      this.kinder.push(e);
    }
  }
  after(e) {
    const l = this.parentElement.kinder;
    e.parentElement = this.parentElement;
    l.splice(l.indexOf(this) + 1, 0, e);
  }
  remove() {
    const l = this.parentElement && this.parentElement.kinder;
    if (l) l.splice(l.indexOf(this), 1);
    this.parentElement = null;
  }
  get nextElementSibling() {
    const l = this.parentElement.kinder;
    return l.slice(l.indexOf(this) + 1).find(k => k instanceof Element) || null;
  }
  get alle() {
    return this.kinder.filter(k => k instanceof Element).flatMap(k => [k, ...k.alle]);
  }
  get isConnected() {
    return this.welt.document.contains(this);
  }
  contains(e) {
    for (; e; e = e.parentElement) if (e === this) return true;
    return false;
  }
  matches(s) {
    return s.split(',').some(x => passt(this, x.trim()));
  }
  closest(s) {
    for (let e = this; e; e = e.parentElement) if (e.matches(s)) return e;
    return null;
  }
  querySelectorAll(s) {
    return this.alle.filter(e => e.matches(s));
  }
  querySelector(s) {
    return this.querySelectorAll(s)[0] || null;
  }

  /* ---------- Formularfelder ---------- */
  get type() {
    return this.attr.get('type') || { INPUT: 'text', TEXTAREA: 'textarea', BUTTON: 'submit' }[this.tagName] || '';
  }
  set type(t) {
    this.attr.set('type', t);
  }
  get defaultValue() {
    return this.tagName === 'TEXTAREA' ? this.textContent : this.attr.get('value') || '';
  }
  get value() {
    if (this.wert != null) return this.wert;
    if (this.tagName !== 'SELECT') return this.defaultValue;
    const l = this.querySelectorAll('option'),
      o = l.find(x => x.attr.has('selected')) || l[0];
    return o ? o.value : '';
  }
  set value(v) {
    this.wert = String(v);
  }
  get checked() {
    return this.an != null ? this.an : this.attr.has('checked');
  }
  set checked(v) {
    this.an = v;
  }
  get defaultChecked() {
    return this.attr.has('checked');
  }

  /* ---------- Fokus, Größe, Dialog ---------- */
  focus() {
    const d = this.welt.document;
    if (d.activeElement === this) return;
    d.activeElement.blur();
    d.activeElement = this;
    this.beimFokus = this.value;
    this.melde('focusin');
  }
  select() {}
  blur() {
    const d = this.welt.document;
    if (d.activeElement !== this || this === d.body) return;
    if (this.isConnected && this.beimFokus !== this.value && /^(INPUT|TEXTAREA)$/.test(this.tagName)) this.melde('change');
    d.activeElement = d.body;
    if (this.isConnected) this.melde('focusout');
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, right: 600, bottom: 200, width: 600, height: 200 };
  }
  scrollIntoView() {}
  showModal() {
    this.open = true;
  }
  close() {
    this.open = false;
  }

  /* ---------- Ereignisse ---------- */
  addEventListener(art, f, fang) {
    this.hoerer.push([art, f, !!fang]);
  }
  melde(art, mehr = {}) {
    const weg = [];
    for (let e = this; e; e = e.parentElement) weg.push(e);
    if (this !== this.welt.fenster) weg.push(this.welt.fenster);
    const ev = { type: art, target: this, preventDefault: () => (ev.verhindert = true), ...mehr };
    for (const e of [...weg].reverse()) for (const [a, f, fang] of [...e.hoerer]) if (a === art && fang) f(ev);
    if (this['on' + art]) this['on' + art](ev);
    for (const e of weg) for (const [a, f, fang] of [...e.hoerer]) if (a === art && !fang) f(ev);
    return ev;
  }
}
for (const k of ['id', 'name', 'href', 'title', 'download']) Object.defineProperty(Element.prototype, k, spiegel(k));
Object.defineProperty(Element.prototype, 'className', spiegel('class'));
for (const k of ['hidden', 'disabled', 'open'])
  Object.defineProperty(Element.prototype, k, {
    get() {
      return this.attr.has(k);
    },
    set(v) {
      if (v) this.attr.set(k, '');
      else this.attr.delete(k);
    }
  });
for (const k of ['clientWidth', 'offsetWidth', 'offsetHeight']) Object.defineProperty(Element.prototype, k, { get: () => 600 });
function spiegel(k) {
  return {
    get() {
      return this.attr.get(k) || '';
    },
    set(v) {
      this.attr.set(k, String(v));
    }
  };
}

/* ---------- HTML lesen ---------- */
function lies(html, ziel) {
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-z][\w-]*)\s*>|<([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|[^<]+|</gi;
  let jetzt = ziel,
    m;
  while ((m = re.exec(html))) {
    const [ganz, ende, tag, attr] = m;
    if (ende) {
      let e = jetzt;
      while (e !== ziel && e.tagName !== ende.toUpperCase()) e = e.parentElement;
      if (e !== ziel) jetzt = e.parentElement;
    } else if (tag) {
      const e = new Element(tag, ziel.welt);
      for (const [, k, a, b, c] of attr.matchAll(/([^\s=/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g))
        e.attr.set(k.toLowerCase(), klartext(a ?? b ?? c ?? ''));
      e.parentElement = jetzt;
      jetzt.kinder.push(e);
      if (/^(textarea|script|style|title)$/i.test(tag)) {
        const bis = html.toLowerCase().indexOf('</' + tag.toLowerCase(), re.lastIndex);
        if (bis > re.lastIndex) e.kinder.push(klartext(html.slice(re.lastIndex, bis)));
        re.lastIndex = html.indexOf('>', bis) + 1;
      } else if (!LEER.has(tag.toLowerCase()) && !attr.endsWith('/')) jetzt = e;
    } else if (!ganz.startsWith('<!')) jetzt.kinder.push(klartext(ganz));
  }
}
// Auswahl wie #id, .klasse, [data-x="1"], Name, verschachtelt mit Leerzeichen oder >
function passt(e, s) {
  const teile = s.match(/>|(?:[^\s>[]|\[[^\]]*\])+/g),
    letzter = teile.pop();
  for (const [t] of letzter.matchAll(/\[[^\]]*\]|[#.]?[\w-]+/g)) {
    const a = t.match(/^\[([\w-]+)(?:="?([^"\]]*)"?)?\]$/);
    if (a ? !e.attr.has(a[1]) || (a[2] != null && e.attr.get(a[1]) !== a[2]) : 0) return false;
    if (t[0] === '#' && e.id !== t.slice(1)) return false;
    if (t[0] === '.' && !e.classList.contains(t.slice(1))) return false;
    if (/^\w/.test(t) && e.tagName !== t.toUpperCase()) return false;
  }
  if (!teile.length) return true;
  if (teile[teile.length - 1] === '>') return !!e.parentElement && passt(e.parentElement, teile.slice(0, -1).join(' '));
  for (let p = e.parentElement; p; p = p.parentElement) if (passt(p, teile.join(' '))) return true;
  return false;
}

/* ---------- App öffnen ---------- */
export const warte = ms => new Promise(r => setTimeout(r, ms));
export async function bis(f, was = f) {
  for (let i = 0; i < 400; i++) {
    const x = await f();
    if (x) return x;
    await warte(10);
  }
  throw new Error('Zeit abgelaufen: ' + was);
}

// dir: Datenordner, heute: „heute“ in der App, gh: gemeinsam mit einem zweiten Gerät genutztes GitHub,
// speicher: was das Gerät behält, wenn die App neu startet (localStorage), geraet: Angaben des Browsers wie { userAgent, standalone },
// adresse: wo die App liegt, ohne Angabe läuft sie im lokalen Modus, vorher(T): stellt etwas um, bevor die Daten laden
export async function oeffne({
  dir,
  heute,
  gh = ghLokal({ dir }),
  hash = '',
  speicher = new Map(),
  geraet = {},
  adresse = 'http://localhost/',
  vorher = () => {}
}) {
  const uhren = new Set(),
    welt = { netz: true, sperren: new Set(), wachVerboten: false, toene: [] },
    dauernd =
      setzen =>
      (f, ms, ...x) => {
        const u = setzen(f, ms, ...x);
        uhren.add(u);
        return u;
      };
  const doc = (welt.document = new Element('html', welt)),
    fenster = (welt.fenster = new Element('window', welt));
  Object.assign(doc, {
    documentElement: doc,
    hidden: false,
    createElement: t => new Element(t, welt),
    body: null,
    activeElement: null
  });
  lies(SEITE, doc);
  doc.body = doc.activeElement = doc.querySelector('body');
  const { hostname, protocol, origin, pathname, search } = new URL(adresse);
  // Adresszeile: 'x', '?x', '#x' oder '/pfad?x#x'
  const gehe = (a, b, h) => {
    const u = new URL(h, origin + ctx.location.pathname + ctx.location.search);
    Object.assign(ctx.location, { hash: u.hash, search: u.search, pathname: u.pathname });
  };
  const ctx = vm.createContext({
    document: doc,
    addEventListener: (...a) => fenster.addEventListener(...a),
    location: { hostname, protocol, origin, pathname, search, hash, reload() {} },
    history: { pushState: gehe, replaceState: gehe },
    navigator: {
      userAgent: 'Test',
      ...geraet,
      // Bildschirm wach halten: welt.sperren sind die, die gerade gelten
      wakeLock: {
        async request() {
          if (welt.wachVerboten) throw new Error('NotAllowedError');
          const s = new Element('sperre', welt);
          s.release = async () => void (welt.sperren.delete(s) && s.melde('release'));
          welt.sperren.add(s);
          return s;
        }
      }
    },
    localStorage: {
      getItem: k => speicher.get(k) ?? null,
      setItem: (k, v) => void speicher.set(k, String(v)),
      removeItem: k => void speicher.delete(k)
    },
    matchMedia: () => ({ matches: true }),
    // Merkt sich, wann welcher Ton kommen soll: welt.toene
    AudioContext: class {
      state = 'running';
      get currentTime() {
        return (Date.now() + vor) / 1000;
      }
      createOscillator() {
        const o = {
          ...{ frequency: {}, connect() {} },
          start: t => welt.toene.push(o) && (o.um = t),
          stop: t => t == null && welt.toene.splice(welt.toene.indexOf(o), 1)
        };
        return o;
      }
      createGain() {
        return { connect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } };
      }
    },
    scrollY: 0,
    scrollTo() {},
    confirm: () => true,
    CSS: { escape: s => String(s).replace(/["\\\]]/g, '\\$&') },
    ResizeObserver: class {
      observe() {}
      unobserve() {}
    },
    setTimeout: dauernd(setTimeout),
    setInterval: dauernd(setInterval),
    clearTimeout,
    clearInterval,
    fetch: async (url, o) => {
      if (!welt.netz) throw new TypeError('offline');
      const [code, r] = await gh.antwort(
        o.method,
        url.replace(/^(\/github|https:\/\/api\.github\.com)\/repos\/[^/]+\/[^/]+/, ''),
        '',
        o.body ? JSON.parse(o.body) : null
      );
      return { ok: code < 300, status: code, json: async () => r, text: async () => r };
    },
    ...{ console, crypto, TextEncoder, AbortSignal, URL, URLSearchParams, Blob, Uint8Array, structuredClone }
  });
  vm.runInContext('var window = globalThis', ctx);
  for (const s of SKRIPTE) {
    vm.runInContext(readFileSync(join(APP, s), 'utf8'), ctx, { filename: s });
    if (s === 'js/model.js') ctx.T.fakeToday = heute;
  }
  vorher(ctx.T);
  let vor = 0;
  vm.runInContext('(f => { const alt = Date.now; Date.now = () => alt() + f(); })', ctx)(() => vor);
  const T = ctx.T,
    app = {
      T,
      S: T.S,
      welt,
      gh,
      doc,
      $: s => doc.querySelector(s),
      $$: s => doc.querySelectorAll(s),
      text: s => (s ? doc.querySelector(s) : doc.querySelector('#main')).textContent.replace(/\s+/g, ' '),
      // Klick wie im Browser: Verschwindet das Element beim Drücken, kommt kein Klick an
      klick(e) {
        if (typeof e === 'string') e = doc.querySelector(e);
        e.melde('pointerdown');
        if (!e.isConnected) return false;
        if (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.tagName)) e.focus();
        else doc.activeElement.blur();
        e.melde('pointerup');
        if (!e.isConnected) return false;
        if (e.type === 'radio') for (const x of doc.querySelectorAll('input')) if (x.name && x.name === e.name) x.checked = false;
        if (e.type === 'radio' || e.type === 'checkbox') e.checked = e.type === 'radio' || !e.checked;
        const ev = e.melde('click');
        if (e.type === 'radio' || e.type === 'checkbox') {
          e.melde('input');
          e.melde('change');
        } else if (e.tagName === 'BUTTON' && e.type === 'submit' && e.closest('form') && !ev.verhindert)
          e.closest('form').melde('submit', { submitter: e });
        return true;
      },
      // Tippt Zeichen für Zeichen. statt: Inhalt vorher markiert, wird also ersetzt
      tippe(s, text, statt = true) {
        const e = typeof s === 'string' ? doc.querySelector(s) : s;
        e.focus();
        if (statt) e.value = '';
        for (const c of text) {
          e.melde('keydown', { key: c });
          if (doc.activeElement !== e) return false;
          e.value += c;
          e.melde('input');
        }
        if (statt && !text) e.melde('input');
        return true;
      },
      // Uhr der App vorstellen, das Datum setzt T.fakeToday
      vorstellen: ms => void (vor += ms),
      // App in den Hintergrund und zurück: Der Browser gibt dabei die Sperre frei
      async hintergrund(ja) {
        doc.hidden = ja;
        if (ja) for (const s of [...welt.sperren]) await s.release();
        doc.melde('visibilitychange');
        await warte(1);
      },
      // Sofort speichern statt nach zehn Sekunden
      async fertig() {
        const toast = T.toast;
        doc.activeElement.blur();
        T.toast = () => {}; // sonst ersetzt „läuft lokal nicht“ die Meldung, die der Test ansieht
        T.ACT.sync();
        T.toast = toast;
        await warte(5);
        await bis(() => !['busy', 'idle'].includes(T.S.sync.st), 'gespeichert');
        await warte(100); // die Oberfläche fasst Änderungen kurz zusammen
      },
      zu() {
        welt.netz = false;
        for (const u of uhren) clearTimeout(u);
      }
    };
  await bis(() => T.S.state !== 'load' && !['busy', 'idle'].includes(T.S.sync.st), 'App geöffnet');
  await warte(120);
  return app;
}
