// dcplayer: speelt de schermbestanden van het canvas (*.dc.html) af als werkende app.
// Adres: app.html#/Scherm?sleutel=waarde. De waarden in het adres overschrijven de beginstand van het scherm.
(function () {
  const app = document.getElementById('app');
  const helmet = document.getElementById('helmet');
  const viewport = document.querySelector('meta[name=viewport]');
  const cache = {};
  let current = null;
  // Hoe diep we in de app zitten (0 = het eerste scherm van dit bezoek). Staat in history.state, zodat terug het weet.
  let diepte = -1;
  // Schermen die dit bezoek al te zien waren: daar speelt de intro-animatie niet opnieuw (fix 7, 05-12-2026).
  // Ronde 3 (06-12-2026): bewaard in sessionStorage, zodat ook terug uit de 3D-woning (een nieuwe pagina) Start meteen staat.
  const gezien = new Set();
  try { JSON.parse(sessionStorage.getItem('upk-gezien') || '[]').forEach((n) => gezien.add(n)); } catch (e) {}
  const letters = new Set();

  class DCLogic {
    constructor(p) { this.props = p || {}; this.state = {}; }
    setState(o) {
      Object.assign(this.state, typeof o === 'function' ? o(this.state) : o);
      schedule();
    }
    forceUpdate() { schedule(); }
  }
  window.DCLogic = DCLogic;

  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; if (current) paint(); });
  }

  // ---------- sjabloon ----------
  function look(path, ctx) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    let v = ctx;
    for (const k of path.split('.')) { if (v == null) return undefined; v = v[k]; }
    return v;
  }
  function findClose(s, from, tag) {
    let depth = 1;
    const o = new RegExp('<' + tag + '[\\s>]|</' + tag + '>', 'g');
    o.lastIndex = from;
    let m;
    while ((m = o.exec(s))) {
      if (m[0].startsWith('</')) { depth--; if (!depth) return m.index; } else depth++;
    }
    return -1;
  }
  function render(s, ctx, reg) {
    let out = '', i = 0;
    const re = /<sc-(for|if)\b([^>]*)>/g;
    let m;
    while ((m = re.exec(s))) {
      out += subst(s.slice(i, m.index), ctx, reg);
      const tag = 'sc-' + m[1], attrs = m[2], start = m.index + m[0].length;
      const end = findClose(s, start, tag);
      const inner = s.slice(start, end);
      if (m[1] === 'for') {
        const list = look(attrs.match(/list="\{\{([^}]*)\}\}"/)[1], ctx) || [];
        const as = attrs.match(/as="([^"]*)"/)[1];
        list.forEach((it, idx) => { out += render(inner, Object.assign(Object.create(ctx), { [as]: it, $index: idx }), reg); });
      } else {
        const v = look(attrs.match(/value="\{\{([^}]*)\}\}"/)[1], ctx);
        if (v) out += render(inner, ctx, reg);
      }
      i = end + tag.length + 3;
      re.lastIndex = i;
    }
    out += subst(s.slice(i), ctx, reg);
    return out;
  }
  function esc(v) { return String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  function subst(s, ctx, reg) {
    return s.replace(/\{\{([^}]*)\}\}/g, (_, p) => {
      const v = look(p, ctx);
      if (typeof v === 'function') { reg.push(v); return '__h' + (reg.length - 1); }
      return v == null ? '' : esc(v);
    });
  }

  // ---------- scherm laden ----------
  async function load(name) {
    if (cache[name]) return cache[name];
    let src = window.UPK_SRC && window.UPK_SRC[name];
    if (!src) {
      const res = await fetch('bron/' + name + '.dc.html', { cache: 'no-cache' });
      if (!res.ok) throw new Error(name + ' niet gevonden');
      src = await res.text();
    }
    const xdc = src.match(/<x-dc>([\s\S]*?)<\/x-dc>/)[1];
    const hm = xdc.match(/<helmet>([\s\S]*?)<\/helmet>/);
    const body = xdc.replace(/<helmet>[\s\S]*?<\/helmet>/, '');
    const scr = (src.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/) || [, 'class Component extends DCLogic { renderVals() { return {}; } }'])[1];
    const Component = new Function('DCLogic', scr + '\nreturn Component;')(DCLogic);
    return (cache[name] = { name, helmet: hm ? hm[1] : '', body, Component });
  }

  function parseQuery(q) {
    const o = {};
    new URLSearchParams(q || '').forEach((v, k) => {
      try { o[k] = JSON.parse(v); } catch (e) { o[k] = v; }
    });
    return o;
  }

  async function go() {
    const h = location.hash.replace(/^#\/?/, '') || (window.UPK_START || 'GInlog');
    const [name, q] = h.split('?');
    let def;
    try { def = await load(name); } catch (e) { app.innerHTML = '<p style="padding:24px;font-family:system-ui">Scherm ' + esc(name) + ' bestaat niet.</p>'; return; }
    if (current && current.inst.componentWillUnmount) current.inst.componentWillUnmount();
    // Fix 6 (05-12-2026): onthoud per stap in de geschiedenis hoe diep die zit; terug gaat dan echt terug.
    const hs = history.state;
    if (hs && typeof hs.upkDiepte === 'number') diepte = hs.upkDiepte;
    else { diepte += 1; try { history.replaceState(Object.assign({}, hs || {}, { upkDiepte: diepte }), ''); } catch (e) {} }
    const query = parseQuery(q);
    const props = Object.assign({}, window.UPK || {}, query);
    const inst = new def.Component(props);
    Object.assign(inst.state, query);
    current = { def, inst };
    helmet.innerHTML = lettersCss(def.helmet);
    // Fix 7: de letters (Google Fonts) blijven staan tussen schermen. Elke keer opnieuw invoegen liet de letters op iOS even
    // terugvallen naar de systeemletter. Een stijlblad dat er al is, wordt niet nog eens geladen.
    for (const l of Array.from(helmet.querySelectorAll('link[rel=stylesheet][href]'))) {
      if (letters.has(l.href)) l.remove(); else { letters.add(l.href); document.head.appendChild(l); }
    }
    app.innerHTML = '';
    paint(true);
    // Fix 7 (05-12-2026): terug op een scherm dat al te zien was, staat het er meteen, zoals bij wisselen van tab in iOS.
    // Eerder speelde elke keer de intro (letters en woning schoven 0,9 tot 1,4 s in beeld over de foto).
    if (gezien.has(name)) klaarMetIntro();
    gezien.add(name);
    try { sessionStorage.setItem('upk-gezien', JSON.stringify(Array.from(gezien))); } catch (e) {}
    if (inst.componentDidMount) inst.componentDidMount();
    window.scrollTo(0, 0);
  }

  // Zet de intro-animaties (eindig, CSS) van het huidige scherm meteen op hun eindstand; doorlopende animaties blijven lopen.
  function klaarMetIntro() {
    if (!document.getAnimations || typeof CSSAnimation === 'undefined') return;
    for (const a of document.getAnimations()) {
      const doel = a.effect && a.effect.target;
      if (!(a instanceof CSSAnimation) || !doel || !app.contains(doel)) continue;
      try { if (a.effect.getComputedTiming().iterations !== Infinity) a.finish(); } catch (e) {}
    }
  }

  // Fix 4 (05-12-2026): tik je op de tab van het scherm waar je al bent, dan schuift de pagina soepel naar boven (zoals iOS).
  function naarBoven() {
    const soepel = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    for (const el of app.querySelectorAll('*')) if (el.scrollTop > 0) el.scrollTo({ top: 0, behavior: soepel ? 'smooth' : 'auto' });
    if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: soepel ? 'smooth' : 'auto' });
  }

  function paint(fresh) {
    const { def, inst } = current;
    const reg = [];
    let html = render(def.body, inst.renderVals(), reg);
    html = html
      .replace(/\son(Click|Change|Input|Blur|PointerDown|PointerUp|PointerLeave|KeyDown)="__h(\d+)"/g, (_, ev, id) => ' data-on-' + ev.toLowerCase() + '="' + id + '"')
      .replace(/\son[A-Z][a-zA-Z]*=""/g, '')
      .replace(/\s(disabled|checked)="(false|)"/g, '');
    current.reg = reg;
    html = letters2(html);
    const tpl = document.createElement('div');
    tpl.innerHTML = html;
    if (fresh) {
      app.replaceChildren(...tpl.childNodes);
      fit();
    } else {
      morphChildren(app, tpl);
      fit();
    }
  }

  // Telefoonschermen vullen het scherm; desktopschermen schalen als geheel.
  function fit() {
    const root = app.firstElementChild;
    if (!root) return;
    const phone = /width:\s*390px/.test(root.getAttribute('style') || '');
    root.classList.add(phone ? 'dc-tel' : 'dc-desk');
    root.classList.toggle('groter', phone && (window.UPK || {}).tekst === 'groter');
    kleurBoven();
    const want = phone ? 'width=device-width, initial-scale=1, viewport-fit=cover' : 'width=1280';
    if (viewport.getAttribute('content') !== want) viewport.setAttribute('content', want);
  }

  // ---------- leesbaarheid (ronde 3, 06-12-2026) ----------
  // "ik merk ook dat ik gewoon iets beter mijn best moet doen om dingen te kunnen lezen ten opzichte van andere apps op mijn telefoon":
  // op de telefoon gaat de tekst tot en met 17 px een stap omhoog (hoofdtekst 16 -> 17 px, secundair 14 -> 15 px, zoals iOS); koppen
  // vanaf 18 px blijven bij Normaal staan. Groter: tekst nog eens 2 px (17 -> 19 px), kleine labels 1 px, koppen 2 px.
  // Licht (300) wordt gewoon (400). Desktopschermen (beheer) houden hun maten.
  // Eerder deed Groter een zoom van 110 % op het hele scherm; die schoof de opmaak op de iPhone op.
  function normaal(px) { return px <= 10 ? px : px <= 17 ? px + 1 : px; }
  function groter(px) { return normaal(px) + (px <= 10 ? 1 : px <= 13 ? 1 : 2); }
  (function () {
    let n = '', g = '';
    for (let px = 8; px <= 72; px++) { n += '--fs' + px + ':' + normaal(px) + 'px;'; g += '--fs' + px + ':' + groter(px) + 'px;'; }
    const st = document.createElement('style');
    st.textContent = '.dc-tel{' + n + '--fw300:400}.dc-tel.groter{' + g + '}' +
      // Ronde 3, punt 5: bovenaan op een groene kop loopt het groen door als je verder trekt dan de bovenkant (terugveren op iOS).
      '[data-boven="groen"]::before{content:"";position:absolute;left:0;right:0;bottom:100%;height:100vh;background:var(--boven-kleur,#0B3520);pointer-events:none}' +
      'html,body{overscroll-behavior-y:none}';
    document.head.appendChild(st);
  })();
  const FS = /font-size:\s*(\d+)px/g, FW = /font-weight:\s*300\b/g;
  function letters2(t) { return t.replace(FS, (_, px) => 'font-size: var(--fs' + px + ', ' + px + 'px)').replace(FW, 'font-weight: var(--fw300, 300)'); }
  // In de stijlbladen van een scherm: niet in de menubalk (de labels onder de iconen blijven zoals in iOS).
  function lettersCss(h) {
    return h.replace(/<style>([\s\S]*?)<\/style>/g, (_, css) => '<style>' + css.split('}').map((r) => /tabbalk/.test(r) ? r : letters2(r)).join('}') + '</style>');
  }

  // ---------- groen tot de bovenrand (ronde 3, punt 5; statusbalk 06-12-2026) ----------
  // Een scherm met een groene kop (data-boven="groen" op het scrollvak: Start, Welkom, Lidmaatschap) loopt groen door tot de bovenrand:
  // de band onder de statusbalk van iOS (app.html, --band) is dan helemaal groen. Scrol je, dan gaat de onderkant van die band
  // geleidelijk naar het wit van de pagina (12-12-2026, was zand), en een vaste kop (Lidmaatschap) wordt doorzichtig (--groen, 1 -> 0), zodat er nooit hard
  // groen over tekst ligt. Op een licht scherm loopt de band van groen (achter de klok) zacht over in wit.
  // theme-color blijft het groen #0A341E (06-12-2026), behalve in de stand zonder eigen balk: zie zetKlok.
  const GROEN = [10, 52, 30], WIT = [255, 255, 255];
  let bovenVak = null;
  function kleurBoven() {
    const root = app.firstElementChild;
    const vak = root && root.classList.contains('dc-tel') ? root.querySelector('[data-boven="groen"]') : null;
    if (vak !== bovenVak) {
      if (bovenVak) bovenVak.removeEventListener('scroll', zetBoven);
      bovenVak = vak;
      if (vak) vak.addEventListener('scroll', zetBoven, { passive: true });
    }
    zetBoven();
  }
  function zetBoven() {
    const root = app.firstElementChild;
    let onder = '#FFFFFF';
    if (bovenVak && root) {
      const tot = +bovenVak.getAttribute('data-boven-tot') || 300;
      // data-band="van tot": vanaf waar de band onder de klok overloopt naar wit (Start: pas na het groen en de woning).
      const band = (bovenVak.getAttribute('data-band') || '0 ' + tot).split(' ').map(Number);
      const t = Math.max(0, Math.min(1, (bovenVak.scrollTop - band[0]) / (band[1] - band[0])));
      onder = 'rgb(' + GROEN.map((c, i) => Math.round(c + (WIT[i] - c) * t)).join(',') + ')';
      root.style.setProperty('--groen', String(Math.max(0, 1 - bovenVak.scrollTop / Math.min(tot, 160)).toFixed(3)));
    }
    if (document.documentElement.style.getPropertyValue('--band-onder') !== onder) document.documentElement.style.setProperty('--band-onder', onder);
    zetKlok(root);
  }
  // Kleur achter de klok (16-12-2026, zoals het dashboard): alleen in de app op het beginscherm van een iPhone zonder eigen band (status-bar-style default).
  // Groene bovenkant: precies de kleur van die bovenkant, en met scrollen mee naar wit. Licht scherm: de strook is wit; zonder strook legt iOS 27 er een grijze waas over.
  // theme-color gaat mee voor iPhones met iOS vóór 26, die daar de kleur achter de klok uit halen.
  function zetKlok(root) {
    const klok = document.getElementById('klok');
    if (!klok) return;
    const aan = navigator.standalone === true && innerWidth < 600 && parseFloat(getComputedStyle(document.body).paddingTop) === 0;
    let kleur = 'rgb(255,255,255)';
    if (aan && bovenVak && root) {
      const van = [11, 53, 32]; // #0B3520, de bovenste rij van Home, inloggen en Lidmaatschap
      const [a, b] = (bovenVak.getAttribute('data-band') || '0 ' + (+bovenVak.getAttribute('data-boven-tot') || 300)).split(' ').map(Number);
      const t = Math.max(0, Math.min(1, (bovenVak.scrollTop - a) / (b - a)));
      if (t < 1) kleur = 'rgb(' + van.map((c, i) => Math.round(c + (WIT[i] - c) * t)).join(',') + ')';
    }
    klok.hidden = !aan;
    if (!aan) return;
    klok.style.backgroundColor = kleur;
    document.querySelector('meta[name="theme-color"]').content = kleur;
  }

  // ---------- kleine DOM-morph, zodat animaties, scroll en focus blijven staan ----------
  function morphChildren(a, b) {
    const an = Array.from(a.childNodes), bn = Array.from(b.childNodes);
    for (let i = 0; i < bn.length; i++) {
      if (i >= an.length) { a.appendChild(bn[i]); continue; }
      morph(an[i], bn[i]);
    }
    for (let i = an.length - 1; i >= bn.length; i--) a.removeChild(an[i]);
  }
  function morph(x, y) {
    if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) { x.replaceWith(y); return; }
    if (x.nodeType === 3 || x.nodeType === 8) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; return; }
    if (x.nodeType !== 1) return;
    // De klassen van het buitenste element (dc-tel, groter) zet fit(); van elk ander element verdwijnt een klasse die het nieuwe
    // scherm niet heeft (fix 7: zo bleef 'scene' hangen op het scrollvak van Welkom na betalen).
    for (const at of Array.from(x.attributes)) if (!y.hasAttribute(at.name) && !(at.name === 'class' && x.parentNode === app)) x.removeAttribute(at.name);
    for (const at of Array.from(y.attributes)) {
      if (at.name === 'class' && x.classList.contains('dc-tel')) continue;
      if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
    }
    if (x.nodeName === 'INPUT' || x.nodeName === 'TEXTAREA') {
      if (document.activeElement !== x && y.hasAttribute('value')) x.value = y.getAttribute('value');
      x.checked = y.hasAttribute('checked');
      return;
    }
    morphChildren(x, y);
  }

  // ---------- gebeurtenissen ----------
  function fire(type, e) {
    if (!current) return;
    const el = e.target.closest('[data-on-' + type + ']');
    if (!el || !app.contains(el)) return false;
    const fn = current.reg[+el.getAttribute('data-on-' + type)];
    if (fn) fn(e);
    return true;
  }
  app.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (fire('click', e)) { if (a) e.preventDefault(); return; }
    if (!a) return;
    const href = a.getAttribute('href');
    const m = href.match(/^([A-Za-z0-9]+)\.dc\.html(\?[^#]*)?$/);
    if (m) {
      e.preventDefault();
      const doel = m[1] + (m[2] || '');
      if (doel === (location.hash.replace(/^#\/?/, '') || (window.UPK_START || 'GInlog'))) { naarBoven(); return; }
      // Fix 6: de terugknop in een scherm gaat terug in de geschiedenis als je binnen de app hierheen kwam; anders naar zijn vaste scherm.
      if (a.getAttribute('aria-label') === 'Terug' && diepte > 0) { history.back(); return; }
      location.hash = '#/' + doel;
      return;
    }
    if (href === '#' || href === '') { e.preventDefault(); }
  });
  app.addEventListener('input', (e) => { fire('change', e) || fire('input', e); });
  app.addEventListener('change', (e) => { if (e.target.type === 'checkbox' || e.target.nodeName === 'SELECT') fire('change', e); });
  app.addEventListener('focusout', (e) => fire('blur', e));
  app.addEventListener('keydown', (e) => fire('keydown', e)); // ronde 4: Enter op het toetsenbord
  app.addEventListener('pointerdown', (e) => fire('pointerdown', e));
  app.addEventListener('pointerup', (e) => fire('pointerup', e));
  app.addEventListener('pointerleave', (e) => fire('pointerleave', e), true);

  // Ronde 3, punt 4 ("dat die woning dan [...] inlaat"): de vier woningbeelden worden één keer gedecodeerd en blijven in een
  // verborgen houder staan. Zo hoeft de telefoon het beeld bij terug naar Start niet opnieuw te laden of te decoderen.
  (function () {
    const houder = document.createElement('div');
    houder.setAttribute('aria-hidden', 'true');
    houder.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1';
    for (const f of ['woning-voor.webp', 'woning-dossier.webp', 'woning-breed.webp', 'woning-pas.webp']) {
      const i = new Image(); i.decoding = 'sync'; i.loading = 'eager'; i.alt = ''; i.src = f; i.style.cssText = 'width:1px;height:1px';
      houder.appendChild(i);
      if (i.decode) i.decode().catch(() => {});
    }
    document.body.appendChild(houder);
  })();

  window.addEventListener('hashchange', go);
  window.UPKnaar = (to) => { location.hash = '#/' + to; };
  window.UPKfit = fit;
  go();
})();
