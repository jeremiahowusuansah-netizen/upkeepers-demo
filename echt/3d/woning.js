// UPKeepers, proef 3D-woning (05-12-2026).
// Een tussenwoning in een rij van drie, volledig in code: texturen uit canvas, licht uit three.js zelf.
// Geen externe beelden of HDRI's. three.js r170 via jsDelivr (importmap in index.html).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const RUSTIG = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MOBIEL = matchMedia('(pointer: coarse)').matches || innerWidth < 820;

// ---------- Vaste maten (meters) ----------
const W = 5.4;          // breedte per woning
const H = 5.6;          // gootlijn
const D = 4.5;          // halve diepte: voorgevel op z = +4.5, achtergevel op z = -4.5
const T = 0.3;          // muurdikte
const NOK = H + D;      // dak 45 graden
const RIJ = 3 * W / 2;  // halve rijbreedte (8.1)

// ---------- Toeval met vaste zaadwaarde ----------
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const R = mulberry32(20261205);
const rnd = (a = 0, b = 1) => a + (b - a) * R();
const kies = (arr) => arr[Math.floor(R() * arr.length)];

// ---------- Renderer ----------
const canvas = document.getElementById('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  geenWebGL();
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, MOBIEL ? 1.75 : 2));
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.72;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(innerWidth < innerHeight ? 46 : 38, innerWidth / innerHeight, 0.2, 6000);

// ---------- Canvas-hulpjes ----------
function doek(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, { srgb = true, herhaal = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (herhaal) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = ANISO;
  return t;
}
// Hoogtekaart (grijs) naar normal map.
function normaalUit(hc, sterkte) {
  const w = hc.width, h = hc.height;
  const src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const out = doek(w, h), og = out.getContext('2d'), img = og.createImageData(w, h), d = img.data;
  const Hh = (x, y) => src[((((y + h) % h) * w) + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let nx = -(Hh(x + 1, y) - Hh(x - 1, y)) * sterkte;
    let ny = (Hh(x, y + 1) - Hh(x, y - 1)) * sterkte;
    let nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * w + x) * 4; d[i] = (nx * .5 + .5) * 255; d[i + 1] = (ny * .5 + .5) * 255; d[i + 2] = (nz * .5 + .5) * 255; d[i + 3] = 255;
  }
  og.putImageData(img, 0, 0);
  return tex(out, { srgb: false });
}
const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
function spikkels(g, x, y, w, h, n, basis, spreiding, alfa) {
  for (let i = 0; i < n; i++) {
    const k = rnd(-spreiding, spreiding);
    g.fillStyle = `rgba(${basis[0] + k | 0},${basis[1] + k | 0},${basis[2] + k | 0},${alfa})`;
    const s = rnd(1, 2.6); g.fillRect(x + rnd(0, w), y + rnd(0, h), s, s);
  }
}

// Metselwerk in halfsteensverband. Geeft kleur, normal map en de wereldmaat van één tegel.
function verband({ bw, bh, j, kol, rij, pxm, palet, voeg, verspring = 0.5, ruw = 26, rand = 0.22 }) {
  const Wt = kol * (bw + j), Ht = rij * (bh + j);
  const c = doek(Wt, Ht), g = c.getContext('2d');
  const hc = doek(Wt, Ht), hg = hc.getContext('2d');
  g.fillStyle = rgb(voeg); g.fillRect(0, 0, Wt, Ht);
  spikkels(g, 0, 0, Wt, Ht, Wt * Ht / 30, voeg, 18, 0.5);
  hg.fillStyle = '#2a2a2a'; hg.fillRect(0, 0, Wt, Ht);
  for (let r = 0; r < rij; r++) {
    const off = (r % 2) * (bw + j) * verspring;
    const y = r * (bh + j) + j / 2;
    for (let k = -1; k <= kol; k++) {
      const x = k * (bw + j) + off + j / 2;
      const p = kies(palet), helder = rnd(-14, 14);
      const kleur = [p[0] + helder, p[1] + helder * .8, p[2] + helder * .7];
      for (const dx of [0, -Wt, Wt]) {
        const bx = x + dx; if (bx > Wt || bx + bw < 0) continue;
        const gr = g.createLinearGradient(0, y, 0, y + bh);
        gr.addColorStop(0, rgb(kleur.map(v => v + 8))); gr.addColorStop(1, rgb(kleur.map(v => v - 10)));
        g.fillStyle = gr; g.fillRect(bx, y, bw, bh);
        spikkels(g, bx, y, bw - 2, bh - 2, bw * bh / ruw, kleur, 30, 0.35);
        g.strokeStyle = `rgba(30,15,10,${rand})`; g.lineWidth = 1.2; g.strokeRect(bx + .6, y + .6, bw - 1.2, bh - 1.2);
        hg.fillStyle = '#9a9a9a'; hg.fillRect(bx, y, bw, bh);
        hg.fillStyle = '#d6d6d6'; hg.fillRect(bx + 2, y + 2, bw - 4, bh - 4);
        spikkels(hg, bx, y, bw, bh, bw * bh / 40, [210, 210, 210], 40, 0.5);
      }
    }
  }
  return { map: tex(c), normal: normaalUit(hc, 2.2), maat: [Wt / pxm, Ht / pxm] };
}

// ---------- Materialen ----------
// Rood-bruine Nederlandse waalformaat baksteen (21 x 5 cm, voeg 1,25 cm), lichtgrijze voeg.
const steen = verband({ bw: 84, bh: 20, j: 5, kol: 12, rij: 24, pxm: 400, voeg: [158, 152, 142],
  palet: [[142, 62, 42], [128, 54, 38], [156, 72, 48], [112, 50, 40], [96, 44, 38], [150, 82, 56], [122, 60, 44], [104, 40, 32]] });
// Rollaag boven de ramen: stenen op hun kant.
const rollaag = verband({ bw: 20, bh: 40, j: 5, kol: 24, rij: 1, pxm: 400, voeg: [150, 144, 134], verspring: 0,
  palet: [[96, 42, 34], [108, 48, 36], [88, 40, 34], [118, 54, 40]] });
// Klinkers in de straat (rood-bruin), trottoirtegels 30 x 30, terrastegels 60 x 60.
const klinker = verband({ bw: 80, bh: 40, j: 3, kol: 8, rij: 16, pxm: 400, voeg: [70, 66, 60], ruw: 18,
  palet: [[120, 66, 52], [104, 58, 48], [132, 76, 58], [96, 52, 46], [116, 72, 60]] });
const stoeptegel = verband({ bw: 116, bh: 116, j: 4, kol: 4, rij: 4, pxm: 400, voeg: [96, 94, 90], verspring: 0, ruw: 12, rand: 0.08,
  palet: [[168, 164, 156], [160, 157, 150], [174, 170, 162], [154, 150, 144]] });
const terrastegel = verband({ bw: 236, bh: 236, j: 4, kol: 2, rij: 2, pxm: 400, voeg: [110, 106, 100], verspring: 0, ruw: 10, rand: 0.06,
  palet: [[188, 182, 172], [178, 173, 164], [194, 188, 178]] });

function matUit(set, kleur = 0xffffff, ruwheid = 0.92, nschaal = 1) {
  const m = new THREE.MeshStandardMaterial({ map: set.map, normalMap: set.normal, color: kleur, roughness: ruwheid, metalness: 0 });
  m.normalScale.set(nschaal, nschaal);
  return m;
}
const mSteen = matUit(steen, 0xffffff, 0.9, 1.1);
const mRollaag = matUit(rollaag, 0xffffff, 0.9, 1);
const mKlinker = matUit(klinker, 0xffffff, 0.95, 0.8);
const mStoep = matUit(stoeptegel, 0xffffff, 0.95, 0.6);
const mTerras = matUit(terrastegel, 0xffffff, 0.9, 0.5);

// Dakpannen: antraciet, OVH-golf, schaduwrand onder elke pan.
const dakpan = (() => {
  const tw = 120, th = 128, kol = 4, rij = 4, Wt = tw * kol, Ht = th * rij;
  const c = doek(Wt, Ht), g = c.getContext('2d'), hc = doek(Wt, Ht), hg = hc.getContext('2d');
  for (let r = 0; r < rij; r++) for (let k = 0; k < kol; k++) {
    const x = k * tw, y = r * th, b = rnd(40, 62), kl = [b, b + 2, b + 6];
    const gr = g.createLinearGradient(x, 0, x + tw, 0);
    gr.addColorStop(0, rgb(kl.map(v => v - 6))); gr.addColorStop(.3, rgb(kl.map(v => v + 16))); gr.addColorStop(.7, rgb(kl.map(v => v - 8))); gr.addColorStop(1, rgb(kl.map(v => v - 16)));
    g.fillStyle = gr; g.fillRect(x, y, tw, th);
    const v = g.createLinearGradient(0, y, 0, y + th); v.addColorStop(0, 'rgba(0,0,0,.35)'); v.addColorStop(.25, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(255,255,255,.05)');
    g.fillStyle = v; g.fillRect(x, y, tw, th);
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y + th - 5, tw, 5);
    spikkels(g, x, y, tw, th, 260, kl, 20, .4);
    if (R() < .25) { g.fillStyle = 'rgba(70,90,50,.18)'; g.fillRect(x + rnd(0, tw * .6), y + th * .6, rnd(10, 40), th * .35); } // wat mos
    for (let yy = 0; yy < th; yy++) for (let xx = 0; xx < tw; xx += 2) {
      const golf = Math.sin((xx / tw) * Math.PI * 2) * .25 + .5, ramp = yy / th;
      const hval = yy > th - 6 ? 0 : (golf * .55 + ramp * .45);
      hg.fillStyle = `rgb(${hval * 255 | 0},0,0)`; hg.fillRect(x + xx, y + yy, 2, 1);
    }
  }
  return { map: tex(c), normal: normaalUit(hc, 3.5), maat: [Wt / 400, Ht / 400] };
})();
const mDak = matUit(dakpan, 0xc8c4c4, 0.55, 1.2); mDak.color.multiplyScalar(1.3);

const mGras = (() => {
  const s = 512, c = doek(s, s), g = c.getContext('2d');
  g.fillStyle = 'rgb(70,86,40)'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) {
    const x = rnd(0, s), y = rnd(0, s), l = rnd(4, 12), a = rnd(-0.5, 0.5);
    const tint = R() < .15 ? [rnd(120, 150), rnd(115, 135), rnd(50, 70)] : [rnd(45, 95), rnd(70, 115), rnd(25, 50)];
    g.strokeStyle = rgb(tint); g.lineWidth = rnd(1, 2);
    for (const dx of [0, -s]) for (const dy of [0, -s]) { g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx + Math.sin(a) * l, y + dy - Math.cos(a) * l); g.stroke(); }
  }
  const t = tex(c); return new THREE.MeshStandardMaterial({ map: t, roughness: 1, color: 0xd8dcc8 });
})();

const mKozijn = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.45 });
const mDorpel = new THREE.MeshStandardMaterial({ color: 0x8c8a86, roughness: 0.6 });
const mZink = new THREE.MeshStandardMaterial({ color: 0x8d9297, roughness: 0.38, metalness: 0.85 });
const mDonker = new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.7 });
const mBeton = new THREE.MeshStandardMaterial({ color: 0xb4afa6, roughness: 0.85 });
const mMessing = new THREE.MeshStandardMaterial({ color: 0xc8a050, roughness: 0.3, metalness: 1 });

// Hout voor schutting en schuur: donkere, verticaal/horizontaal geschaafde planken.
const plank = (() => {
  const w = 256, h = 256, c = doek(w, h), g = c.getContext('2d'), hc = doek(w, h), hg = hc.getContext('2d');
  const n = 8, ph = h / n;
  for (let i = 0; i < n; i++) {
    const b = rnd(58, 78), kl = [b, b * .82, b * .66];
    g.fillStyle = rgb(kl); g.fillRect(0, i * ph, w, ph);
    for (let k = 0; k < 60; k++) { g.strokeStyle = `rgba(20,14,10,${rnd(.05, .2)})`; g.beginPath(); const yy = i * ph + rnd(0, ph); g.moveTo(0, yy); g.bezierCurveTo(w * .3, yy + rnd(-3, 3), w * .6, yy + rnd(-3, 3), w, yy); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, i * ph + ph - 3, w, 3);
    hg.fillStyle = '#bbb'; hg.fillRect(0, i * ph, w, ph); hg.fillStyle = '#000'; hg.fillRect(0, i * ph + ph - 3, w, 3);
  }
  return { map: tex(c), normal: normaalUit(hc, 2), maat: [1.2, 1.2] };
})();
const mHout = matUit(plank, 0xffffff, 0.85, 1);

// Interieur achter het glas: warm licht, plafond lichter, gordijnen aan de zijkant.
function interieur(sfeer) {
  const s = 256, c = doek(s, s), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, s);
  if (sfeer === 'warm') { gr.addColorStop(0, '#ffc480'); gr.addColorStop(.45, '#dc8638'); gr.addColorStop(.75, '#84441c'); gr.addColorStop(1, '#3a1d0e'); }
  else if (sfeer === 'zacht') { gr.addColorStop(0, '#d8a46a'); gr.addColorStop(.5, '#a8683a'); gr.addColorStop(1, '#3a2014'); }
  else { gr.addColorStop(0, '#2a2a30'); gr.addColorStop(1, '#111114'); }
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
  if (sfeer !== 'uit') {
    const lamp = g.createRadialGradient(s * .55, s * .22, 2, s * .55, s * .22, s * .45);
    lamp.addColorStop(0, 'rgba(255,240,210,.95)'); lamp.addColorStop(.25, 'rgba(255,200,130,.45)'); lamp.addColorStop(1, 'rgba(255,180,100,0)');
    g.fillStyle = lamp; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(60,30,15,.55)'; g.fillRect(s * .1, s * .62, s * .5, s * .22);  // bank
    g.fillStyle = 'rgba(40,20,10,.5)'; g.fillRect(s * .72, s * .35, s * .12, s * .5);  // kast
    g.fillStyle = 'rgba(255,250,235,.9)'; g.beginPath(); g.arc(s * .55, s * .2, 6, 0, Math.PI * 2); g.fill();
  }
  for (const [x0, x1] of [[0, s * .16], [s * .84, s]]) {   // gordijnen
    for (let x = x0; x < x1; x += 4) { const k = Math.sin(x * .7) * .5 + .5; g.fillStyle = sfeer === 'uit' ? `rgba(60,55,55,${.5 + k * .3})` : `rgba(${200 + k * 40},${150 + k * 40},${100 + k * 30},${.75})`; g.fillRect(x, 0, 4, s); }
  }
  return tex(c, { herhaal: false });
}
const texWarm = interieur('warm'), texZacht = interieur('zacht'), texUit = interieur('uit');
function glas(t, sterkte) {
  return new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.05, metalness: 0.1, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: sterkte, envMapIntensity: 1.2 });
}
const mGlasWarm = glas(texWarm, 1.9), mGlasZacht = glas(texZacht, 1.2), mGlasUit = glas(texUit, 0.25);
const mGlasMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.55, emissive: 0xffc488, emissiveIntensity: 1.6 }); // badkamer, matglas

// ---------- Geometrie-hulpjes ----------
// UV's uit de wereldmaat, zodat steen en pannen overal even groot zijn.
function boxUV(geo, su, sv, oy = 0) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); } else if (ay >= az) { u = p.getX(i); v = p.getZ(i); } else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / su; uv[i * 2 + 1] = (v - (ay >= az && ay > ax ? 0 : oy)) / sv;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
function blok(sx, sy, sz, mat, x, y, z, set) {
  const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y, z);
  if (set) boxUV(g, set.maat[0], set.maat[1]);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
}
const zonder = (o) => { o.raycast = () => {}; return o; };

// ---------- De rij woningen ----------
const rijGroep = new THREE.Group(); scene.add(rijGroep);
const doelen = [];   // alles wat je kunt aantikken

// Gevel met gaten voor ramen en deur, geëxtrudeerd zodat de neggen echte diepte hebben.
function gevel(x0, gaten, voor) {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(W, 0); s.lineTo(W, H); s.lineTo(0, H); s.lineTo(0, 0);
  for (const [a, b, c, d] of gaten) { const h = new THREE.Path(); h.moveTo(a, b); h.lineTo(a, d); h.lineTo(c, d); h.lineTo(c, b); h.lineTo(a, b); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false });
  if (voor) g.translate(x0, 0, D - T); else { g.rotateY(Math.PI); g.translate(x0 + W, 0, -D + T); }
  boxUV(g, steen.maat[0], steen.maat[1]);
  const m = new THREE.Mesh(g, mSteen); m.castShadow = true; m.receiveShadow = true; return m;
}

// Raam in een gat: wit kozijn, roeden, glas iets naar binnen, dorpel en rollaag.
function raam(groep, x0, y0, x1, y1, z, richting, glasMat, { vakken = 2, bovenlicht = true, dorpel = true, rol = true } = {}) {
  const f = 0.07, diep = 0.09, zi = z - richting * 0.11;
  const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const deel = new THREE.Group();
  deel.add(blok(w, f, diep, mKozijn, cx, y0 + f / 2, zi));
  deel.add(blok(w, f, diep, mKozijn, cx, y1 - f / 2, zi));
  deel.add(blok(f, h, diep, mKozijn, x0 + f / 2, cy, zi));
  deel.add(blok(f, h, diep, mKozijn, x1 - f / 2, cy, zi));
  const yb = bovenlicht ? y1 - Math.min(0.42, h * .28) : null;
  if (yb) deel.add(blok(w, f * .8, diep, mKozijn, cx, yb, zi));
  for (let i = 1; i < vakken; i++) { const xv = x0 + w * i / vakken; deel.add(blok(f * .8, (yb ?? y1) - y0, diep, mKozijn, xv, ((yb ?? y1) + y0) / 2, zi)); }
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(w - f, h - f), glasMat);
  gl.position.set(cx, cy, zi - richting * 0.02); if (richting < 0) gl.rotation.y = Math.PI;
  deel.add(gl);
  if (dorpel) deel.add(blok(w + 0.1, 0.05, 0.34, mDorpel, cx, y0 - 0.025, z - richting * 0.06));
  if (rol) { const r = blok(w + 0.12, 0.11, 0.06, mRollaag, cx, y1 + 0.055, z + richting * 0.005); boxUV(r.geometry, rollaag.maat[0], rollaag.maat[1], y1); deel.add(r); }
  groep.add(deel);
  return deel;
}

const deurKleuren = [0x1f2b44, 0x0A341E, 0x5a1d1a];
const woningen = [];
for (let i = 0; i < 3; i++) {
  const x0 = -RIJ + i * W, cx = x0 + W / 2, jouw = i === 1;
  const huis = new THREE.Group(); rijGroep.add(huis);
  if (!jouw) huis.userData.buur = true;

  // Voorgevel (lokaal x van links naar rechts)
  const deurGat = [0.55, 0, 1.55, 2.85];
  const kamerGat = [2.3, 0.75, 5.0, 2.55];
  const boven1 = [0.6, 3.4, 2.1, 4.9], boven2 = [2.85, 3.4, 4.75, 4.9];
  const voor = gevel(x0, [deurGat, kamerGat, boven1, boven2], true); huis.add(voor);
  // Achtergevel (in wereldcoördinaten vanaf de linkerkant, gezien van voren)
  const keukenGat = [0.45, 1.05, 1.7, 2.3], schuifGat = [2.1, 0, 5.0, 2.4], badGat = [0.75, 3.95, 1.55, 4.8], achterGat = [2.6, 3.4, 4.7, 4.9];
  // De achtergevel is 180 graden gedraaid: spiegel de gaten.
  const sp = ([a, b, c, d]) => [W - c, b, W - a, d];
  const achter = gevel(x0, [keukenGat, schuifGat, badGat, achterGat].map(sp), false); huis.add(achter);

  const zf = D, zb = -D;
  const warm = jouw || i === 0;
  // Voor: woonkamerraam groot, drie vakken met bovenlichten (typisch rijtjeshuis).
  const woon = raam(huis, x0 + kamerGat[0], kamerGat[1], x0 + kamerGat[2], kamerGat[3], zf, 1, warm ? mGlasWarm : mGlasZacht, { vakken: 3 });
  const sl1 = raam(huis, x0 + boven1[0], boven1[1], x0 + boven1[2], boven1[3], zf, 1, jouw ? mGlasZacht : mGlasUit, { vakken: 1 });
  const sl2 = raam(huis, x0 + boven2[0], boven2[1], x0 + boven2[2], boven2[3], zf, 1, jouw ? mGlasWarm : (i === 2 ? mGlasZacht : mGlasUit), { vakken: 2 });
  // Achter
  const keuken = raam(huis, x0 + keukenGat[0], keukenGat[1], x0 + keukenGat[2], keukenGat[3], zb, -1, warm ? mGlasWarm : mGlasUit, { vakken: 1, bovenlicht: false });
  const schuif = raam(huis, x0 + schuifGat[0], schuifGat[1], x0 + schuifGat[2], schuifGat[3], zb, -1, jouw ? mGlasWarm : mGlasZacht, { vakken: 3, bovenlicht: false, dorpel: false });
  const bad = raam(huis, x0 + badGat[0], badGat[1], x0 + badGat[2], badGat[3], zb, -1, jouw ? mGlasMat : mGlasUit, { vakken: 1, bovenlicht: false });
  const sl3 = raam(huis, x0 + achterGat[0], achterGat[1], x0 + achterGat[2], achterGat[3], zb, -1, i === 2 ? mGlasWarm : mGlasUit, { vakken: 2 });

  // Voordeur met bovenlicht, luifel, stoep en buitenlamp.
  const deur = new THREE.Group(); huis.add(deur);
  const dx = x0 + (deurGat[0] + deurGat[2]) / 2, dzi = zf - 0.14;
  const mDeur = new THREE.MeshStandardMaterial({ color: deurKleuren[i], roughness: 0.35 });
  deur.add(blok(0.92, 2.25, 0.06, mDeur, dx, 0.15 + 2.25 / 2, dzi));
  for (const [py, ph] of [[0.55, 0.7], [1.6, 0.9]]) deur.add(blok(0.6, ph, 0.02, mDeur, dx, py, dzi + 0.035)); // panelen
  const deurGlas = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.5), mGlasWarm); deurGlas.position.set(dx, 1.75, dzi + 0.05); deur.add(deurGlas);
  deur.add(blok(0.05, 0.05, 0.08, mMessing, dx + 0.32, 1.05, dzi + 0.06));
  deur.add(blok(1.0, 0.07, 0.09, mKozijn, dx, 2.43, dzi));
  const bl = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.36), warm ? mGlasWarm : mGlasZacht); bl.position.set(dx, 2.64, dzi - 0.02); deur.add(bl);
  deur.add(blok(0.06, 2.85, 0.09, mKozijn, x0 + deurGat[0] + 0.03, 1.425, dzi));
  deur.add(blok(0.06, 2.85, 0.09, mKozijn, x0 + deurGat[2] - 0.03, 1.425, dzi));
  deur.add(blok(1.0, 0.07, 0.09, mKozijn, dx, 2.82, dzi));
  const rd = blok(1.12, 0.11, 0.06, mRollaag, dx, 2.905, zf + 0.005); boxUV(rd.geometry, rollaag.maat[0], rollaag.maat[1], 2.85); deur.add(rd);
  deur.add(blok(1.0, 0.15, T, mBeton, dx, 0.075, zf - T / 2));         // drempel
  deur.add(blok(1.5, 0.1, 0.75, mBeton, dx, 3.05, zf + 0.37));          // luifel
  deur.add(blok(1.25, 0.15, 0.45, mBeton, dx, 0.075, zf + 0.22));       // stoep
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.12), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffc070, emissiveIntensity: 6 }));
  lamp.position.set(x0 + deurGat[2] + 0.22, 2.25, zf + 0.08); deur.add(lamp);

  // Dakgoot, regenpijp (tussen de woningen)
  if (i < 2) huis.add(blok(0.08, H - 0.2, 0.08, mZink, x0 + W, (H - 0.2) / 2, zf + 0.12));
  if (i < 2) huis.add(blok(0.08, H - 0.2, 0.08, mZink, x0 + W, (H - 0.2) / 2, zb - 0.12));

  woningen.push({ huis, voor, achter, deur, woon, sl1, sl2, keuken, schuif, bad, sl3, jouw });

  if (jouw) {
    voor.userData.zone = (p) => p.y > 3.05 ? 'slaapkamer' : 'woonkamer';
    achter.userData.zone = (p) => p.y > 3.05 ? (p.x < -0.9 ? 'badkamer' : 'slaapkamer') : (p.x < -0.85 ? 'keuken' : 'woonkamer');
    deur.userData.zone = 'woonkamer'; woon.userData.zone = 'woonkamer';
    sl1.userData.zone = 'slaapkamer'; sl2.userData.zone = 'slaapkamer'; sl3.userData.zone = 'slaapkamer';
    keuken.userData.zone = 'keuken'; schuif.userData.zone = 'woonkamer'; bad.userData.zone = 'badkamer';
    doelen.push(huis);
  } else doelen.push(huis);
}

// Kopgevels aan de uiteinden (met punt).
for (const kant of [-1, 1]) {
  const s = new THREE.Shape(); s.moveTo(-D, 0); s.lineTo(D, 0); s.lineTo(D, H); s.lineTo(0, NOK); s.lineTo(-D, H); s.lineTo(-D, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false });
  g.rotateY(kant > 0 ? Math.PI / 2 : -Math.PI / 2);
  g.translate(kant * (RIJ - T), 0, 0);
  boxUV(g, steen.maat[0], steen.maat[1]);
  const m = new THREE.Mesh(g, mSteen); m.castShadow = m.receiveShadow = true; m.userData.buur = true; rijGroep.add(m);
}

// Dak: twee schilden van 45 graden, overstek, nokvorst, windveren, goten.
const dakGroep = new THREE.Group(); rijGroep.add(dakGroep);
dakGroep.userData.zone = (p) => Math.abs(p.x) <= W / 2 + 0.05 ? 'dak' : 'buur';
const helling = Math.SQRT2 * D, overstek = 0.45, lengte = helling + overstek, dik = 0.16, breed = 2 * RIJ + 0.6;
for (const kant of [1, -1]) {
  const g = new THREE.BoxGeometry(breed, lengte, dik);
  boxUV(g, dakpan.maat[0], dakpan.maat[1]);
  const m = new THREE.Mesh(g, mDak); m.castShadow = m.receiveShadow = true;
  m.rotation.x = -kant * Math.PI / 4;
  const e = overstek / Math.SQRT2;
  const ez = kant * (D + e), ey = H - e;            // onderkant overstek
  const mz = (ez + 0) / 2, my = (ey + NOK) / 2;      // midden van de schuine lijn
  m.position.set(0, my + dik / 2 * Math.SQRT1_2, mz + kant * dik / 2 * Math.SQRT1_2);
  dakGroep.add(m);
  // boeiboord, goot
  dakGroep.add(blok(breed, 0.24, 0.04, mKozijn, 0, ey - 0.05, kant * (D + e + 0.03)));
  const goot = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, breed, 12, 1, false, 0, Math.PI), mZink);
  goot.rotation.z = Math.PI / 2; goot.rotation.y = kant > 0 ? 0 : Math.PI; goot.position.set(0, ey - 0.12, kant * (D + e + 0.11)); goot.castShadow = true;
  dakGroep.add(goot);
}
{ // nokvorst
  const n = new THREE.Mesh(new THREE.BoxGeometry(breed, 0.26, 0.26), mDonker); n.rotation.x = Math.PI / 4; n.position.set(0, NOK + 0.2, 0); n.castShadow = true; dakGroep.add(n);
}
for (const kant of [-1, 1]) for (const zk of [-1, 1]) { // windveren
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, lengte + 0.1), mKozijn);
  b.rotation.x = zk * Math.PI / 4; b.position.set(kant * (RIJ + 0.3), (H + NOK) / 2 - 0.05, zk * D / 2 + zk * 0.15); b.castShadow = true; dakGroep.add(b);
}
// Schoorsteen op jouw woning
dakGroep.add(blok(0.62, 1.6, 0.62, mSteen, 1.4, NOK - 0.3, -1.3, steen));
dakGroep.add(blok(0.76, 0.08, 0.76, mBeton, 1.4, NOK + 0.54, -1.3));
doelen.push(dakGroep);

// ---------- Omgeving ----------
const grond = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), mGras);
grond.rotation.x = -Math.PI / 2; grond.receiveShadow = true;
{ const uv = grond.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 300, uv.getY(i) * 300); }
grond.userData.zone = (p) => (p.z < -D && p.z > -14.2 && Math.abs(p.x) < W / 2) ? 'tuin' : null;
scene.add(grond); doelen.push(grond);

const omgeving = new THREE.Group(); scene.add(omgeving);
const vlak = (x0, x1, z0, z1, y, mat, set) => { const m = blok(x1 - x0, y, z1 - z0, mat, (x0 + x1) / 2, y / 2, (z0 + z1) / 2, set); m.castShadow = false; omgeving.add(m); return m; };
// Voortuinen betegeld, trottoir met band, klinkerstraat, overkant trottoir.
vlak(-RIJ, RIJ, D, 7, 0.04, mStoep, stoeptegel);
vlak(-60, 60, 7, 9.2, 0.12, mStoep, stoeptegel);
vlak(-60, 60, 9.1, 9.25, 0.14, mBeton);
vlak(-60, 60, 9.2, 15.2, 0.03, mKlinker, klinker);
vlak(-60, 60, 15.2, 16.8, 0.12, mStoep, stoeptegel);
// Achter: terras per tuin, achterpad.
const terras = vlak(-RIJ, RIJ, -7, -D, 0.05, mTerras, terrastegel);
terras.userData.zone = (p) => Math.abs(p.x) < W / 2 ? 'tuin' : 'buur'; doelen.push(terras);
vlak(-40, 40, -16.4, -14.4, 0.04, mStoep, stoeptegel);
// Schuttingen
const schutting = new THREE.Group(); omgeving.add(schutting);
schutting.userData.zone = (p) => (p.x > -W / 2 - 0.1 && p.x < W / 2 + 0.1) ? 'tuin' : 'buur'; doelen.push(schutting);
for (const x of [-RIJ, -W / 2, W / 2, RIJ]) schutting.add(blok(0.05, 1.8, 9.4, mHout, x, 0.9, -D - 4.75, plank));
schutting.add(blok(2 * RIJ, 1.8, 0.05, mHout, 0, 0.9, -14.2, plank));
for (const x of [-RIJ, -W / 2, W / 2, RIJ]) for (let z = -D - 0.2; z > -14.3; z -= 1.8) schutting.add(blok(0.09, 1.86, 0.09, mDonker, x, 0.93, z));
// Schuur in jouw tuin
const schuur = new THREE.Group(); omgeving.add(schuur); schuur.userData.zone = 'tuin'; doelen.push(schuur);
schuur.add(blok(1.8, 2.1, 1.7, mHout, 1.5, 1.05, -12.9, plank));
schuur.add(blok(2.1, 0.1, 2.0, mDonker, 1.5, 2.15, -12.9));

// Lantaarnpaal aan de overkant
const paal = new THREE.Group(); omgeving.add(paal);
paal.add(blok(0.1, 5, 0.1, mDonker, -5.5, 2.5, 15.8));
paal.add(blok(0.5, 0.12, 0.3, mDonker, -5.5, 5.05, 15.8));
const kap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.22), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffb860, emissiveIntensity: 12 }));
kap.position.set(-5.5, 4.97, 15.8); paal.add(kap);

// ---------- Planten: blaadjes en grassprieten als kaartjes ----------
function bladTex() {
  const s = 256, c = doek(s, s), g = c.getContext('2d');
  for (let i = 0; i < 320; i++) {
    const a = rnd(0, Math.PI * 2), r = Math.sqrt(R()) * 108, x = s / 2 + Math.cos(a) * r, y = s / 2 + Math.sin(a) * r;
    const t = rnd(0, 1), kl = [50 + t * 60, 70 + t * 60, 25 + t * 25];
    g.save(); g.translate(x, y); g.rotate(rnd(0, Math.PI * 2)); g.fillStyle = rgb(kl);
    g.beginPath(); g.ellipse(0, 0, rnd(7, 13), rnd(3.5, 6), 0, 0, Math.PI * 2); g.fill(); g.restore();
  }
  const t = tex(c, { herhaal: false }); return t;
}
function sprietTex() {
  const w = 128, h = 128, c = doek(w, h), g = c.getContext('2d');
  for (let i = 0; i < 46; i++) {
    const x = w / 2 + rnd(-30, 30), top = rnd(10, 60), buig = rnd(-30, 30), droog = R() < .25;
    g.strokeStyle = droog ? rgb([rnd(150, 180), rnd(140, 160), rnd(80, 100)]) : rgb([rnd(60, 100), rnd(95, 135), rnd(30, 55)]);
    g.lineWidth = rnd(1.5, 3); g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + buig * .3, (h + top) / 2, x + buig, top); g.stroke();
  }
  return tex(c, { herhaal: false });
}
const mBlad = new THREE.MeshStandardMaterial({ map: bladTex(), alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85 });
const mSpriet = new THREE.MeshStandardMaterial({ map: sprietTex(), alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 1 });

// Bouwt één samengevoegde geometrie uit kaartjes; normalen wijzen van het midden weg (zachte, ronde belichting).
function kaartjes(lijst) {
  const n = lijst.length, pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), uv = new Float32Array(n * 8), col = new Float32Array(n * 12), idx = new Uint32Array(n * 6);
  const hoek = [[-.5, 0], [.5, 0], [.5, 1], [-.5, 1]], v = new THREE.Vector3(), nn = new THREE.Vector3();
  lijst.forEach((k, i) => {
    for (let c = 0; c < 4; c++) {
      v.set(hoek[c][0] * k.sx, (hoek[c][1] - k.anker) * k.sy, 0).applyQuaternion(k.q).add(k.p);
      pos.set([v.x, v.y, v.z], (i * 4 + c) * 3);
      if (k.midden) { nn.copy(v).sub(k.midden).divide(k.straal).normalize(); nn.y += 0.35; nn.normalize(); } else nn.set(0, 1, 0);
      nor.set([nn.x, nn.y, nn.z], (i * 4 + c) * 3);
      uv.set([hoek[c][0] + .5, hoek[c][1]], (i * 4 + c) * 2);
      const f = k.onderDonker && hoek[c][1] === 0 ? 0.4 : 1;
      col.set([k.kleur.r * f, k.kleur.g * f, k.kleur.b * f], (i * 4 + c) * 3);
    }
    idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
const willekeurigQ = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3)));
function kruin(lijst, midden, straal, aantal, maat, tint = 1) {
  for (let i = 0; i < aantal; i++) {
    const d = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); if (d.lengthSq() > 1) { i--; continue; }
    const r = Math.pow(d.length(), 0.5); d.normalize().multiplyScalar(r);
    const p = d.clone().multiply(straal).add(midden);
    const schaduw = 0.45 + 0.55 * r * (0.75 + 0.25 * (d.y * .5 + .5));
    const c = new THREE.Color(1, 1, 1).multiplyScalar(schaduw * tint * rnd(.85, 1.1));
    const s = maat * rnd(.7, 1.3);
    lijst.push({ p, q: willekeurigQ(), sx: s, sy: s, anker: 0.5, midden, straal, kleur: c });
  }
}
function heg(lijst, x0, x1, z0, z1, h) {
  const midden = V((x0 + x1) / 2, h / 2, (z0 + z1) / 2), straal = V((x1 - x0) / 2, h / 2, (z1 - z0) / 2);
  const n = Math.round((x1 - x0) * (z1 - z0) * h * 180);
  for (let i = 0; i < n; i++) {
    const p = V(rnd(x0, x1), rnd(0.05, h), rnd(z0, z1));
    const rel = p.clone().sub(midden).divide(straal), r = Math.max(Math.abs(rel.x), Math.abs(rel.y), Math.abs(rel.z));
    const c = new THREE.Color(1, 1, 1).multiplyScalar((0.4 + 0.6 * r) * rnd(.8, 1));
    lijst.push({ p, q: willekeurigQ(), sx: .32, sy: .32, anker: .5, midden, straal, kleur: c });
  }
}
const stammen = new THREE.Group(); omgeving.add(stammen);
const mStam = new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.95 });
function boom(lijst, x, z, hoogte, kroon) {
  const st = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * kroon, 0.2 * kroon, hoogte, 8), mStam); st.position.set(x, hoogte / 2, z); st.castShadow = true; stammen.add(st);
  for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * kroon, 0.08 * kroon, kroon * 1.6, 6), mStam); const a = i * 1.6 + rnd(0, 1); t.position.set(x + Math.cos(a) * .5 * kroon, hoogte + .2, z + Math.sin(a) * .5 * kroon); t.rotation.set(Math.sin(a) * .7, 0, -Math.cos(a) * .7); t.castShadow = true; stammen.add(t); }
  kruin(lijst, V(x, hoogte + kroon * 1.1, z), V(kroon * 1.25, kroon * 1.1, kroon * 1.25), Math.round(140 * kroon * kroon / 3), 0.55 + kroon * 0.12);
}
const blad = [], verBlad = [], gras = [];
// Hagen in de voortuinen, met een opening bij het pad naar de deur.
for (let i = 0; i < 3; i++) { const x0 = -RIJ + i * W; heg(blad, x0 + 1.75, x0 + W - 0.1, 6.35, 6.85, 0.95); heg(blad, x0 + 0.05, x0 + 0.35, 6.35, 6.85, 0.95); }
// Bomen: overkant (parkje), achter de tuinen, klein boompje in jouw tuin.
// Grote bomen buiten de cirkel waarin de camera draait (straal > 34), zodat je er nooit middenin staat.
for (const [a, r, h, k] of [[0.35, 38, 3.8, 2.8], [1.0, 42, 4.2, 3.1], [1.6, 37, 3.6, 2.6], [2.2, 40, 4, 3], [2.75, 36, 3.6, 2.7], [3.4, 39, 4.4, 3.2], [4.0, 36, 4.6, 3.3], [4.6, 41, 4.8, 3.4], [5.2, 37, 4.2, 3], [5.8, 43, 4, 2.9]]) boom(blad, Math.cos(a) * r, Math.sin(a) * r, h, k);
boom(blad, -2.0, -13.0, 1.8, 1.0); // in de hoek van de tuin, zodat hij het zicht op keuken en badkamer niet blokkeert (versie 3)
// Bomenrij aan de horizon (geen schaduw).
for (let i = 0; i < 70; i++) {
  const a = rnd(0, Math.PI * 2), r = rnd(70, 150), x = Math.cos(a) * r, z = Math.sin(a) * r;
  kruin(verBlad, V(x, rnd(6, 10), z), V(rnd(5, 9), rnd(5, 8), rnd(5, 9)), 26, rnd(4, 6), 0.7);
}
// Gras-sprieten: in de tuinen en het parkje.
function sprieten(x0, x1, z0, z1, n) {
  for (let i = 0; i < n; i++) {
    const p = V(rnd(x0, x1), 0, rnd(z0, z1)), h = rnd(.25, .6), q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rnd(0, Math.PI));
    const kl = new THREE.Color(1, 1, 1).multiplyScalar(rnd(.75, 1.05));
    gras.push({ p, q, sx: h * 1.1, sy: h, anker: 0, kleur: kl, onderDonker: true });
    gras.push({ p, q: q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2)), sx: h * 1.1, sy: h, anker: 0, kleur: kl, onderDonker: true });
  }
}
sprieten(-RIJ + 0.1, RIJ - 0.1, -14, -7.1, 1400);
sprieten(-40, -9, 16.9, 34, 900); sprieten(9, 40, 16.9, 34, 900); sprieten(-9, 9, 31, 40, 500);
sprieten(-40, 40, -30, -16.5, 1400);
const mBladMesh = new THREE.Mesh(kaartjes(blad), mBlad); mBladMesh.castShadow = true; mBladMesh.receiveShadow = true; omgeving.add(mBladMesh);
const mVerBlad = mBlad.clone(); mVerBlad.fog = false; mVerBlad.color.setScalar(0.42); // bomenrij aan de horizon: donker silhouet, niet in de nevel
const mVerMesh = zonder(new THREE.Mesh(kaartjes(verBlad), mVerBlad)); omgeving.add(mVerMesh);
const mGrasMesh = zonder(new THREE.Mesh(kaartjes(gras), mSpriet)); mGrasMesh.receiveShadow = true; omgeving.add(mGrasMesh);

// ---------- Licht: lage, warme zon, lucht, omgevingsreflecties ----------
const zonHoogte = THREE.MathUtils.degToRad(5);
const zonRichting = V(-0.8, 0, -0.6).normalize().multiplyScalar(Math.cos(zonHoogte)); zonRichting.y = Math.sin(zonHoogte);
// Eigen avondlucht: perzik-goud aan de horizon, zacht blauwgrijs erboven, gloed rond de zon.
function lucht(straal) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { zon: { value: zonRichting.clone() } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `varying vec3 vDir; uniform vec3 zon;
      void main(){
        vec3 d = normalize(vDir); float h = d.y; float sd = max(dot(d, zon), 0.0);
        vec3 horizon = vec3(1.00, 0.62, 0.36), midden = vec3(0.92, 0.70, 0.58), zenit = vec3(0.30, 0.40, 0.56);
        vec3 c = mix(horizon, midden, smoothstep(0.0, 0.3, h));
        c = mix(c, zenit, smoothstep(0.3, 0.95, h));
        c += vec3(1.0, 0.55, 0.25) * pow(sd, 6.0) * 0.9 * (1.0 - smoothstep(0.0, 0.5, h));
        c += vec3(1.0, 0.80, 0.55) * pow(sd, 64.0) * 2.5;
        c += vec3(1.0, 0.92, 0.80) * pow(sd, 900.0) * 30.0;
        c = mix(c, vec3(0.55, 0.45, 0.38), smoothstep(0.0, -0.1, h));
        gl_FragColor = vec4(c * 1.15, 1.0);
      }`
  });
  return zonder(new THREE.Mesh(new THREE.SphereGeometry(straal, 48, 24), m));
}
const sky = lucht(2800); scene.add(sky);

// Wolkenlaag: platte koepel met in code gemaakte wolken, warmer aan de kant van de zon.
{
  const w = 1024, h = 256, c = doek(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
  const lagen = [];
  for (let o = 0; o < 5; o++) { const gw = 10 * 2 ** o, gh = 3 * 2 ** o; lagen.push({ gw, gh, v: Float32Array.from({ length: gw * (gh + 1) }, () => R()) }); }
  const ruis = (u, v) => {
    let s = 0, a = .5, tot = 0;
    for (const L of lagen) {
      const x = u * L.gw, y = v * L.gh, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const at = (xi, yi) => L.v[(Math.min(yi, L.gh)) * L.gw + ((xi % L.gw) + L.gw) % L.gw];
      const val = (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
      s += val * a; tot += a; a *= .5;
    }
    return s / tot;
  };
  const zonAz = Math.atan2(zonRichting.z, -zonRichting.x);
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / h; // v: 0 = top (zenit), 1 = horizon
    const n = ruis(u, v * 1.0);
    const az = u * Math.PI * 2, naZon = Math.max(0, Math.cos(az - zonAz));
    const dek = ss(0.46, 0.7, n) * ss(0.98, 0.7, v) * ss(0.02, 0.25, v);
    const warm = Math.pow(naZon, 2.5) * 0.9 + v * 0.25;
    const koel = [214, 190, 188], goud = [255, 200, 150];
    const licht = 0.75 + (n - 0.5) * 0.6;
    const i = (y * w + x) * 4;
    for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, (koel[k] * (1 - warm) + goud[k] * warm) * licht);
    d[i + 3] = dek * 225;
  }
  g.putImageData(img, 0, 0);
  const t = tex(c); t.wrapT = THREE.ClampToEdgeWrapping;
  const koepel = new THREE.Mesh(new THREE.SphereGeometry(1300, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide, color: 0xe8ddd4 }));
  koepel.name = 'wolken'; koepel.scale.y = 0.28; koepel.position.y = -20; zonder(koepel); scene.add(koepel);
}

const zon = new THREE.DirectionalLight(0xffb070, 3.4);
zon.position.copy(zonRichting).multiplyScalar(80); zon.target.position.set(0, 2, -2);
zon.castShadow = true;
zon.shadow.mapSize.set(MOBIEL ? 1024 : 2048, MOBIEL ? 1024 : 2048);
Object.assign(zon.shadow.camera, { left: -26, right: 26, top: 22, bottom: -22, near: 20, far: 180 });
zon.shadow.bias = -0.0004; zon.shadow.normalBias = 0.035;
scene.add(zon, zon.target);
const hemi = new THREE.HemisphereLight(0xb8b4c8, 0x4a4430, 0.7); scene.add(hemi);
const vul = new THREE.DirectionalLight(0xffc89a, 1.3); vul.position.set(-30, 18, 60); scene.add(vul); // zacht teruggekaatst avondlicht op de voorgevel

// Omgevingskaart uit dezelfde lucht, voor zachte reflecties op glas en zink.
{
  const pm = new THREE.PMREMGenerator(renderer);
  const luchtScene = new THREE.Scene(); luchtScene.add(lucht(500));
  scene.environment = pm.fromScene(luchtScene, 0.02, 0.1, 1000).texture;
  scene.environmentIntensity = 0.55;
  pm.dispose();
}
scene.fog = new THREE.Fog(0xd8a882, 50, 230);

// ---------- Echte texturen en lucht van Poly Haven (CC0, zie assets/BRONNEN.md) ----------
// Versie 3: de woning staat er meteen met de getekende texturen; de echte texturen en daarna de lucht
// laden op de achtergrond en vloeien zacht in. Telefoon krijgt lichtere bestanden (512 px WebP, lucht 512),
// gemaakt met ImageMagick uit de originelen in assets/. Lukt een bestand niet, dan blijft het getekende staan.
const ASSETS = './assets/';
const ZON_DRAAI_TEKEN = 1;
const KLEIN = MOBIEL && !new URLSearchParams(location.search).has('groot'); // ?groot=1: telefoon toch 1k (om te vergelijken)
const BESTANDEN = KLEIN ? {
  steen: ['klein/brick_wall_001_diffuse_512.webp', 'klein/brick_wall_001_nor_gl_512.webp', 'klein/brick_wall_001_rough_512.webp'],
  dak: ['klein/grey_roof_tiles_diff_512.webp', 'klein/grey_roof_tiles_nor_gl_512.webp', 'klein/grey_roof_tiles_rough_512.webp'],
  klinker: ['klein/floor_klinkers_01_diff_512.webp', 'klein/floor_klinkers_01_nor_gl_512.webp', 'klein/floor_klinkers_01_rough_512.webp'],
  lucht: 'klein/belfast_sunset_puresky_512.hdr', label: '512 px WebP', luchtLabel: '512 × 256',
} : {
  steen: ['klein/brick_wall_001_diffuse_1k.webp', 'brick_wall_001_nor_gl_1k.jpg', 'klein/brick_wall_001_rough_1k.webp'],
  dak: ['klein/grey_roof_tiles_diff_1k.webp', 'klein/grey_roof_tiles_nor_gl_1k.webp', 'klein/grey_roof_tiles_rough_1k.webp'],
  klinker: ['klein/floor_klinkers_01_diff_1k.webp', 'klein/floor_klinkers_01_nor_gl_1k.webp', 'klein/floor_klinkers_01_rough_1k.webp'],
  lucht: 'belfast_sunset_puresky_1k.hdr', label: '1k WebP en JPG', luchtLabel: '1024 × 512',
};
const status = { texturen: 'getekend (canvas)', lucht: 'eigen verloop', gpu: '' };
const tl = new THREE.TextureLoader();
const laadTex = (naam, srgb, herhaal) => new Promise((ok, nee) => tl.load(ASSETS + naam, (t) => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = ANISO; t.repeat.set(herhaal[0], herhaal[1]); ok(t);
}, undefined, nee));
// Laadt de drie kaarten en geeft een functie terug die ze op het materiaal zet (pas bij het overvloeien).
// set.maat is de wereldmaat waarin de UV's staan; wereld is hoeveel meter één echte textuur beslaat (gemeten aan de stenen).
async function echt(mat, [d, n, r], set, wereld, kleur, nschaal) {
  const h = [set.maat[0] / wereld, set.maat[1] / wereld];
  const [td, tn, tr] = await Promise.all([laadTex(d, true, h), laadTex(n, false, h), laadTex(r, false, h)]);
  return () => {
    Object.assign(mat, { map: td, normalMap: tn, roughnessMap: tr, roughness: 1 });
    if (kleur.isColor) mat.color.copy(kleur); else mat.color.set(kleur);
    mat.normalScale.set(nschaal, nschaal); mat.needsUpdate = true;
  };
}
async function laadLucht() {
  const hdr = await new RGBELoader().setDataType(THREE.FloatType).loadAsync(ASSETS + BESTANDEN.lucht);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const { data, width: w, height: h } = hdr.image;
  // De zon zoeken: de helderste pixel in de bovenste helft.
  let best = 0, bx = 0, by = 0;
  for (let y = 0; y < h / 2; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, l = data[i] * .2126 + data[i + 1] * .7152 + data[i + 2] * .0722;
    if (l > best) { best = l; bx = x; by = y; }
  }
  const u = (bx + .5) / w, v = 1 - (by + .5) / h, phi = (u - .5) * 2 * Math.PI, lat = (v - .5) * Math.PI;
  const zonHdr = V(Math.cos(lat) * Math.cos(phi), Math.sin(lat), Math.cos(lat) * Math.sin(phi));
  // Lucht draaien zodat de zon links achter de woning staat (ongeveer 32 graden links van recht erachter): vanaf de voorkant zie je de gloed boven het dak.
  const gewenst = Math.atan2(-0.85, -0.53), heeft = Math.atan2(zonHdr.z, zonHdr.x), draai = (gewenst - heeft) * ZON_DRAAI_TEKEN;
  // Nevel in de kleur van de horizon, zodat de grond naadloos in de lucht overgaat.
  let r = 0, g = 0, b = 0, k = 0; const yh = Math.floor(h / 2) - Math.max(2, Math.round(h / 128));
  for (let x = 0; x < w; x++) { const i = (yh * w + x) * 4; r += data[i]; g += data[i + 1]; b += data[i + 2]; k++; }
  const LI = 0.38;
  status.zonHdr = { u: +u.toFixed(3), v: +v.toFixed(3), hoogteGraden: +(lat * 180 / Math.PI).toFixed(1) };
  return () => {
    scene.backgroundRotation.set(0, draai, 0); scene.environmentRotation.set(0, draai, 0);
    scene.background = hdr; scene.backgroundIntensity = LI;
    scene.fog.color.setRGB(r / k * LI * 0.8, g / k * LI * 0.8, b / k * LI * 0.8, THREE.LinearSRGBColorSpace); scene.fog.near = 70; scene.fog.far = 260;
    bloei.threshold = 1.3; bloei.strength = 0.32;
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromEquirectangular(hdr).texture; pm.dispose();
    scene.environmentIntensity = 0.32;
    sky.visible = false; const wolken = scene.getObjectByName('wolken'); if (wolken) wolken.visible = false;
    hemi.intensity = 0.35;
    const el = Math.max(zonHdr.y, Math.sin(THREE.MathUtils.degToRad(6)));
    zonRichting.set(Math.cos(gewenst), 0, Math.sin(gewenst)).multiplyScalar(Math.sqrt(1 - el * el)); zonRichting.y = el;
    zon.position.copy(zonRichting).multiplyScalar(80);
  };
}
// Wissels worden in de tekenlus toegepast, met een korte overvloei van het oude naar het nieuwe beeld.
const wissels = [];
const ALLEEN_GETEKEND = new URLSearchParams(location.search).has('getekend');
const texturenKlaar = ALLEEN_GETEKEND ? Promise.resolve() : Promise.allSettled([
  echt(mSteen, BESTANDEN.steen, steen, 1.1, new THREE.Color(1.45, 1.32, 1.22), 1),
  echt(mDak, BESTANDEN.dak, dakpan, 2.4, 0xa8a8a8, 1),
  echt(mKlinker, BESTANDEN.klinker, klinker, 1.8, 0xffffff, 1),
]).then((uit) => {
  const ok = uit.filter((x) => x.status === 'fulfilled');
  status.texturen = ok.length === 3 ? `Poly Haven (${BESTANDEN.label})` : ok.length ? 'deels Poly Haven, deels getekend' : 'getekend (canvas), laden mislukt';
  uit.forEach((x) => { if (x.status === 'rejected') console.warn('Niet geladen, terugval gebruikt:', x.reason); });
  meting.texturenBinnen = performance.now();
  if (ok.length) wissels.push({ soort: 'texturen', doe: () => ok.forEach((x) => x.value()) });
});
// De lucht pas laden als de texturen binnen zijn: zo komt het belangrijkste (de gevel) het eerst.
const assetsKlaar = ALLEEN_GETEKEND ? Promise.resolve() : texturenKlaar.then(laadLucht).then((doe) => {
  status.lucht = `HDRI belfast_sunset_puresky (${BESTANDEN.luchtLabel})`;
  meting.luchtBinnen = performance.now();
  wissels.push({ soort: 'lucht', doe });
}, (e) => { status.lucht = 'eigen verloop (HDRI laden mislukt)'; console.warn('Niet geladen, terugval gebruikt:', e); meting.alles = performance.now(); });

// Warm licht dat uit de ramen naar buiten valt (alleen jouw woning en buren links), plus lichtvlekken op de grond.
function puntlicht(x, y, z, kracht, afstand) { const l = new THREE.PointLight(0xffa850, kracht, afstand, 2); l.position.set(x, y, z); scene.add(l); return l; }
puntlicht(1.0, 1.7, D + 0.9, 9, 7);
puntlicht(0.9, 1.4, -D - 0.9, 9, 7);
puntlicht(-0.93, 2.25, D + 0.35, 2.4, 4);
puntlicht(-5.5, 4.8, 15.8, 14, 12);
puntlicht(-4.45, 1.7, D + 0.9, 5, 6);
function vlek(x, z, sx, sz, sterkte) {
  const s = 128, c = doek(s, s), g = c.getContext('2d'), gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, `rgba(255,170,80,${sterkte})`); gr.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
  const m = zonder(new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), new THREE.MeshBasicMaterial({ map: tex(c, { herhaal: false }), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.07, z); scene.add(m);
}
vlek(1.0, D + 1.4, 3.6, 2.6, 0.35);
vlek(0.9, -D - 1.6, 3.8, 3, 0.4);
vlek(-5.5, 13.5, 6, 6, 0.25);

// ---------- Nabewerking: zachte gloed rond licht ----------
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloei = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.38, 0.55, 0.92);
composer.addPass(bloei);
composer.addPass(new OutputPass());

// ---------- Camera en draaien ----------
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = !RUSTIG; controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minDistance = 4; controls.maxDistance = 30;
controls.minPolarAngle = 0.3; controls.maxPolarAngle = 1.68;
controls.rotateSpeed = 0.7; controls.zoomSpeed = 0.8;

const THUIS_DOEL = V(0, 4.9, 0);
function thuisPositie() {
  const halfV = THREE.MathUtils.degToRad(camera.fov / 2), halfH = Math.atan(Math.tan(halfV) * camera.aspect);
  const breedte = camera.aspect < 1 ? 11 : 23, hoogte = 17;
  const d = Math.max(breedte / 2 / Math.tan(halfH), hoogte / 2 / Math.tan(halfV), 15);
  return V(0, 1.75, Math.sqrt(Math.max(1, d * d - 3.15 ** 2)));
}
camera.position.copy(thuisPositie()); controls.target.copy(THUIS_DOEL); controls.update();

const AANZICHT = {
  voor: { doel: V(-0.2, 1.7, D), van: V(1.6, 1.9, D + 9) },
  slaapkamer: { doel: V(0.9, 4.1, D), van: V(0.6, 3.6, D + 9) },
  // Versie 3: elk standpunt gecontroleerd op vrij zicht (geen boom, heg, schutting of schuur ertussen), zie proef.zicht().
  dak: { doel: V(0.4, 9.0, 1.2), van: V(-7, 11.5, 15.5) },
  tuin: { doel: V(0, 1.2, -9.5), van: V(1.0, 7.5, -22) },
  keuken: { doel: V(-1.6, 1.6, -D), van: V(1.4, 3.2, -11.2) },
  badkamer: { doel: V(-1.55, 4.3, -D), van: V(1.2, 4.6, -11.5) },
  achterboven: { doel: V(0.95, 4.1, -D), van: V(-1.0, 4.6, -11.5) },
};

let vlucht = null;
function vliegNaar(van, doel, duur = 500) {
  if (RUSTIG) { camera.position.copy(van); controls.target.copy(doel); controls.update(); return; }
  const s0 = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
  const s1 = new THREE.Spherical().setFromVector3(van.clone().sub(doel));
  let dt = s1.theta - s0.theta; while (dt > Math.PI) dt -= 2 * Math.PI; while (dt < -Math.PI) dt += 2 * Math.PI;
  vlucht = { s0, s1, dt, d0: controls.target.clone(), d1: doel.clone(), start: performance.now(), duur };
  controls.enabled = false;
}
function stapVlucht(nu) {
  if (!vlucht) return;
  const k = Math.min(1, (nu - vlucht.start) / vlucht.duur), e = 1 - Math.pow(1 - k, 3);
  controls.target.lerpVectors(vlucht.d0, vlucht.d1, e);
  const s = new THREE.Spherical(
    THREE.MathUtils.lerp(vlucht.s0.radius, vlucht.s1.radius, e),
    THREE.MathUtils.lerp(vlucht.s0.phi, vlucht.s1.phi, e),
    vlucht.s0.theta + vlucht.dt * e);
  camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(s));
  if (k >= 1) { vlucht = null; controls.enabled = true; }
}

// Beeld opschuiven als het onderblad open is, zodat het aangetikte deel zichtbaar blijft.
let verschuiving = { x: 0, y: 0 }, doelVerschuiving = { x: 0, y: 0 };
function zetVerschuiving() {
  const open = document.body.classList.contains('open');
  if (!open) doelVerschuiving = { x: 0, y: 0 };
  else if (innerWidth >= 820) doelVerschuiving = { x: 210, y: 0 };
  else doelVerschuiving = { x: 0, y: Math.round(document.getElementById('blad').offsetHeight * 0.5) };
}
function pasVerschuivingToe() {
  const k = RUSTIG ? 1 : 0.18;
  verschuiving.x += (doelVerschuiving.x - verschuiving.x) * k; verschuiving.y += (doelVerschuiving.y - verschuiving.y) * k;
  if (Math.abs(verschuiving.x) < 0.5 && Math.abs(verschuiving.y) < 0.5 && !doelVerschuiving.x && !doelVerschuiving.y) camera.clearViewOffset();
  else camera.setViewOffset(innerWidth, innerHeight, verschuiving.x, verschuiving.y, innerWidth, innerHeight);
}

// ---------- Ruimtes en onderdelen (uit Klus melden, elementenVoor) ----------
function elementenVoor(r) {
  const per = {
    1: ['Kraan', 'Douche', 'Toilet', 'Afvoer', 'Tegels en kit', 'Ventilatie', 'Bad', 'Weet ik niet'],
    2: ['Kraan', 'Afvoer', 'Kookplaat', 'Afzuigkap', 'Kastjes', 'Weet ik niet'],
    3: ['Toilet', 'Kraan', 'Afvoer', 'Tegels en kit', 'Ventilatie', 'Weet ik niet'],
    9: ['Dak', 'Dakgoot', 'Raam of kozijn', 'Gevel', 'Schoorsteen', 'Weet ik niet'],
    8: ['Buitenkraan', 'Schutting', 'Bestrating', 'Afvoer', 'Buitenlamp', 'Weet ik niet']
  };
  return per[r] || ['Muur', 'Vloer', 'Raam of kozijn', 'Deur', 'Verwarming', 'Stopcontact of licht', 'Plafond', 'Rookmelder', 'Weet ik niet'];
}
const ZONES = {
  woonkamer: { naam: 'Woonkamer', laag: 'Begane grond', r: 0, zicht: 'voor', binnen: true },
  badkamer: { naam: 'Badkamer', laag: 'Eerste verdieping', r: 1, zicht: 'badkamer', binnen: true },
  keuken: { naam: 'Keuken', laag: 'Begane grond', r: 2, zicht: 'keuken', binnen: true },
  wc: { naam: 'WC', laag: 'Begane grond', r: 3, zicht: 'voor', binnen: true },
  slaapkamer: { naam: 'Slaapkamer', laag: 'Eerste verdieping', r: 4, zicht: 'slaapkamer', binnen: true },
  kinderkamer: { naam: 'Kinderkamer', laag: 'Eerste verdieping', r: 5, zicht: 'achterboven', binnen: true },
  gang: { naam: 'Gang en trap', laag: 'Begane grond', r: 6, zicht: 'voor', binnen: true },
  zolder: { naam: 'Zolder', laag: 'Onder het dak', r: 7, zicht: 'dak', binnen: true },
  tuin: { naam: 'Tuin', laag: 'Achtertuin', r: 8, zicht: 'tuin' },
  dak: { naam: 'Dak en goot', laag: 'Buitenkant', r: 9, zicht: 'dak' },
  garage: { naam: 'Garage', laag: 'Jouw woning', r: 10, zicht: null },
  weetniet: { naam: 'Weet ik niet', laag: 'Jouw woning', r: 11, zicht: null },
};
const LIJST = ['woonkamer', 'badkamer', 'keuken', 'wc', 'slaapkamer', 'kinderkamer', 'gang', 'zolder', 'tuin', 'dak', 'garage', 'weetniet'];
const SNEL_NAAR = ['woonkamer', 'keuken', 'badkamer', 'slaapkamer', 'wc'];

// ---------- Interface ----------
const $ = (id) => document.getElementById(id);
const blad_ = $('blad'), tegels = $('tegels'), chips = $('chips'), verder = $('verder');
let huidig = null, gekozen = null, verplaatst = false, doorTimer = 0;
controls.addEventListener('start', () => { verplaatst = true; });

function openZone(sleutel, { vlieg = true } = {}) {
  const z = ZONES[sleutel]; if (!z) return;
  huidig = sleutel; gekozen = null; verplaatst = true;
  $('bladtitel').textContent = z.naam;
  $('bladlaag').textContent = 'Jouw woning · ' + z.laag;
  tegels.replaceChildren(...elementenVoor(z.r).map((naam) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tegel'; b.textContent = naam; b.setAttribute('aria-pressed', 'false');
    // Ronde 3, punt 2 (06-12-2026, "Ik heb al buitenkraan geklikt en dat is dus wat ik wil hebben"): één tik is genoeg. De tegel kleurt even groen en je gaat door.
    b.onclick = () => { gekozen = naam; tegels.querySelectorAll('.tegel').forEach((t) => t.setAttribute('aria-pressed', String(t === b))); verder.hidden = true; clearTimeout(doorTimer); doorTimer = setTimeout(gaDoor, RUSTIG ? 0 : 180); };
    return b;
  }), (() => {
    // Altijd een uitweg als het onderdeel er niet tussen staat (versie 3).
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tegel tegel-anders'; b.textContent = 'Iets anders'; b.setAttribute('aria-pressed', 'false');
    b.onclick = () => {
      gekozen = ANDERS; tegels.querySelectorAll('.tegel').forEach((t) => t.setAttribute('aria-pressed', String(t === b)));
      $('anders').hidden = false; verder.hidden = false; verder.textContent = 'Verder'; verder.disabled = $('anderstekst').value.trim().length < 2;
      $('anderstekst').focus({ preventScroll: true }); blad_.scrollTo({ top: blad_.scrollHeight, behavior: RUSTIG ? 'auto' : 'smooth' });
    };
    return b;
  })());
  tegels.querySelectorAll('.tegel:not(.tegel-anders)').forEach((t) => t.addEventListener('click', () => { $('anders').hidden = true; }));
  $('anders').hidden = true; $('anderstekst').value = '';
  verder.disabled = true; verder.hidden = true; verder.textContent = 'Verder'; clearTimeout(doorTimer);
  $('andere').hidden = !z.binnen;
  chips.replaceChildren(...SNEL_NAAR.filter((k) => k !== sleutel).map((k) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = ZONES[k].naam; b.onclick = () => openZone(k); return b;
  }));
  document.body.classList.add('open'); blad_.setAttribute('aria-hidden', 'false');
  blad_.scrollTop = 0;
  requestAnimationFrame(zetVerschuiving);
  if (vlieg && z.zicht) { const a = AANZICHT[z.zicht]; vliegNaar(a.van, a.doel); }
}
function sluitBlad() {
  document.body.classList.remove('open'); blad_.setAttribute('aria-hidden', 'true'); huidig = null;
  zetVerschuiving();
  // Blijf bij het deel dat je bekeek, een stukje uitgezoomd (versie 3; Jeremiah: niet terug naar de voorkant).
  if (vlucht) stapVlucht(vlucht.start + vlucht.duur);
  const doel = controls.target.clone(), af = camera.position.clone().sub(doel);
  vliegNaar(doel.clone().add(af.setLength(Math.min(controls.maxDistance, af.length() * 1.3))), doel, 400);
}
$('sluit').onclick = sluitBlad;
// Ronde 3, punt 1 (06-12-2026, "dat je het ook weg kan sliden"): het blad volgt je vinger naar beneden en sluit bij een flinke veeg
// (verder dan een kwart van het blad, of snel). Anders veert het terug. Alleen op een telefoon (op desktop staat het blad rechts).
(function () {
  let start = null, dy = 0, t0 = 0, laatst = 0, vy = 0;
  const magBeginnen = (e) => innerWidth < 820 && document.body.classList.contains('open') && !e.target.closest('input') &&
    (e.target.closest('.greep, .bladkop') || blad_.scrollTop <= 0);
  function begin(y, e) { if (!magBeginnen(e)) return; start = y; dy = 0; t0 = laatst = performance.now(); vy = 0; }
  function beweeg(y, e) {
    if (start === null) return;
    const d = y - start;
    if (!document.body.classList.contains('vegen')) { if (d < 8) { if (d < -4) start = null; return; } document.body.classList.add('vegen'); }
    if (e.cancelable) e.preventDefault();
    const nu = performance.now(); vy = (d - dy) / Math.max(1, nu - laatst); laatst = nu; dy = Math.max(0, d);
    blad_.style.transform = 'translateY(' + dy + 'px)';
  }
  function eind() {
    if (start === null) return;
    start = null;
    if (!document.body.classList.contains('vegen')) return;
    document.body.classList.remove('vegen');
    blad_.style.transform = '';
    if (dy > blad_.offsetHeight * 0.25 || vy > 0.6) { sluitBlad(); geenKlik = performance.now(); }
  }
  let geenKlik = 0;
  blad_.addEventListener('click', (e) => { if (performance.now() - geenKlik < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
  blad_.addEventListener('touchstart', (e) => begin(e.touches[0].clientY, e), { passive: true });
  blad_.addEventListener('touchmove', (e) => beweeg(e.touches[0].clientY, e), { passive: false });
  blad_.addEventListener('touchend', eind); blad_.addEventListener('touchcancel', eind);
  blad_.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') begin(e.clientY, e); });
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') beweeg(e.clientY, e); });
  addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') eind(); });
})();
addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (document.body.classList.contains('lijst-open')) sluitLijst(); else if (huidig) sluitBlad(); } });
const ANDERS = 'iets anders';
$('anderstekst').addEventListener('input', () => { if (gekozen === ANDERS) verder.disabled = $('anderstekst').value.trim().length < 2; });
// Vanuit de app (?app=1&terug=CStart, fix 3 van 05-12-2026): Verder start Klus melden in de app met de plek ingevuld,
// Terug gaat naar het scherm waar je vandaan kwam. Zonder ?app=1 werkt de proef zoals eerst (de zin onderin).
const APP = new URLSearchParams(location.search).has('app');
const VAN = (new URLSearchParams(location.search).get('terug') || 'CStart').replace(/[^A-Za-z]/g, '') || 'CStart';
const APP_RUIMTE = { 'Gang en trap': 'Gang', 'Dak en goot': 'Gevel en dak' }; // de rest heet in Klus melden hetzelfde
function naarMelden(ruimte, onderdeel, tekst) {
  const q = new URLSearchParams();
  if (ruimte) q.set('ruimte', APP_RUIMTE[ruimte] || ruimte);
  if (onderdeel) { q.set('element', onderdeel); q.set('naam', onderdeel); } // naam: anders neemt Klus melden de naam van het lid
  if (tekst) q.set('omschrijving', tekst);
  location.href = '../app.html#/CMelden?' + q.toString();
}
if (APP) {
  document.body.classList.add('app');
  $('apterug').hidden = false;
  $('apterug').onclick = () => {
    let uitApp = false;
    try { uitApp = new URL(document.referrer).pathname.endsWith('/app.html') && history.length > 1; } catch (e) {}
    if (uitApp) history.back(); else location.replace('../app.html#/' + VAN);
  };
}
function gaDoor() {
  if (!huidig || !gekozen) return;
  if (APP) { naarMelden(ZONES[huidig].naam, gekozen, ''); return; }
  meld(`Proef: in de app ga je nu verder met je melding over ${gekozen.toLowerCase()} in ${ZONES[huidig].naam.toLowerCase()}.`);
}
verder.onclick = () => APP ? (gekozen === ANDERS ? naarMelden(ZONES[huidig].naam, '', $('anderstekst').value.trim()) : naarMelden(ZONES[huidig].naam, gekozen, ''))
  : meld(gekozen === ANDERS
  ? `Proef: in de app ga je nu verder met je melding: "${$('anderstekst').value.trim()}" (${ZONES[huidig].naam.toLowerCase()}).`
  : `Proef: in de app ga je nu verder met je melding over ${gekozen.toLowerCase()} in ${ZONES[huidig].naam.toLowerCase()}.`);

// Lijst
$('ruimtes').replaceChildren(...LIJST.map((k) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'tegel'; b.textContent = ZONES[k].naam;
  b.onclick = () => { sluitLijst(); openZone(k); }; return b;
}));
$('lijsttekst').addEventListener('input', () => { $('lijstverder').disabled = $('lijsttekst').value.trim().length < 2; });
$('lijstverder').onclick = () => APP ? naarMelden('', '', $('lijsttekst').value.trim()) : meld(`Proef: in de app ga je nu verder met je melding: "${$('lijsttekst').value.trim()}".`);
function openLijst() { document.body.classList.add('lijst-open'); $('lijst').setAttribute('aria-hidden', 'false'); $('lijstterug').focus({ preventScroll: true }); }
function sluitLijst() { document.body.classList.remove('lijst-open'); $('lijst').setAttribute('aria-hidden', 'true'); }
$('lijstknop').onclick = openLijst; $('lijstterug').onclick = sluitLijst;

let meldTimer;
function meld(tekst) { const m = $('melding'); m.textContent = tekst; m.classList.add('aan'); clearTimeout(meldTimer); meldTimer = setTimeout(() => m.classList.remove('aan'), 3200); }

// Markeringen op de woning
const MARKERS = [
  { zone: 'woonkamer', label: 'Voordeur', p: V(-1.65, 1.5, D + 0.1), n: V(0, 0, 1) },
  { zone: 'slaapkamer', label: 'Slaapkamer', p: V(1.1, 4.15, D + 0.1), n: V(0, 0, 1) },
  { zone: 'dak', label: 'Dak en goot', p: V(-0.6, 8.2, 2.1), n: V(0, .7, .7) },
  { zone: 'tuin', label: 'Tuin', p: V(-0.2, 0.6, -10), n: V(0, .6, -.8) },
  { zone: 'keuken', label: 'Keuken', p: V(-1.6, 1.7, -D - 0.1), n: V(0, 0, -1) },
  { zone: 'badkamer', label: 'Badkamer', p: V(-1.55, 4.4, -D - 0.1), n: V(0, 0, -1) },
];
const markerLaag = $('markeringen');
for (const m of MARKERS) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'markering verborgen';
  b.innerHTML = '<span class="stip"></span>' + m.label; b.setAttribute('aria-label', m.label + ': ' + ZONES[m.zone].naam + ' melden');
  b.onclick = () => openZone(m.zone); markerLaag.appendChild(b); m.el = b;
}
const jouwEl = document.createElement('div'); jouwEl.className = 'markering jouw verborgen'; jouwEl.innerHTML = '<span class="stip"></span>Jouw woning'; markerLaag.appendChild(jouwEl);
const JOUW_P = V(0, NOK + 1.1, 0);
const tmp = new THREE.Vector3(), naarCam = new THREE.Vector3();
function plaatsMarkers() {
  const open = document.body.classList.contains('open') || document.body.classList.contains('lijst-open') || !!vlucht;
  for (const m of MARKERS) {
    naarCam.copy(camera.position).sub(m.p).normalize();
    const zicht = !open && naarCam.dot(m.n) > 0.2;
    tmp.copy(m.p).project(camera);
    const x = (tmp.x * .5 + .5) * innerWidth, y = (-tmp.y * .5 + .5) * innerHeight;
    const binnen = tmp.z < 1 && x > 10 && x < innerWidth - 10 && y > 120 && y < innerHeight - 90;
    m.el.classList.toggle('verborgen', !(zicht && binnen));
    m.el.style.transform = `translate(${x - 13}px, ${y - 15}px)`;
  }
  tmp.copy(JOUW_P).project(camera);
  const jx = (tmp.x * .5 + .5) * innerWidth, jy = (-tmp.y * .5 + .5) * innerHeight;
  jouwEl.classList.toggle('verborgen', open || jy < 24);
  jouwEl.style.transform = `translate(calc(${jx}px - 50%), ${jy - 16}px)`;
}

// Aantikken: korte tik zonder slepen.
const ray = new THREE.Raycaster(), wijzer = new THREE.Vector2();
let neer = null;
canvas.addEventListener('pointerdown', (e) => { neer = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', (e) => {
  if (!neer) return; const d = Math.hypot(e.clientX - neer.x, e.clientY - neer.y), dt = performance.now() - neer.t; neer = null;
  if (d > 8 || dt > 450) return;
  const z = zoneOp(e.clientX, e.clientY);
  if (z === 'buur') meld('Dat is de woning van je buren. Tik op je eigen woning, in het midden.');
  else if (z) openZone(z);
});
canvas.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || e.buttons) return; const z = zoneOp(e.clientX, e.clientY); canvas.style.cursor = z && z !== 'buur' ? 'pointer' : ''; });
function zoneOp(cx, cy) {
  wijzer.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1);
  ray.setFromCamera(wijzer, camera);
  const hits = ray.intersectObjects([...doelen, mBladMesh], true);
  for (const h of hits) {
    let o = h.object, z = null;
    while (o) { if (o.userData.zone !== undefined) { z = o.userData.zone; break; } if (o.userData.buur) { z = 'buur'; break; } o = o.parent; }
    if (typeof z === 'function') z = z(h.point);
    return z || null;
  }
  return null;
}

// ---------- Lus ----------
function formaat() {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight);
  bloei.resolution.set(innerWidth / 2, innerHeight / 2);
  zetVerschuiving();
  if (!verplaatst && !huidig && !vlucht) { camera.position.copy(thuisPositie()); controls.target.copy(THUIS_DOEL); controls.update(); }
}
addEventListener('resize', formaat);

// ---------- Samenvoegen voor snelheid ----------
// Honderden losse blokjes (kozijnen, stenen randen, schuttingpalen) worden per materiaal één mesh: veel minder draw calls.
// De losse onderdelen blijven onzichtbaar bestaan, zodat tikken nog steeds weet welke ruimte je raakt.
function voegSamen(wortels) {
  const perMat = new Map();
  for (const w of wortels) {
    w.updateMatrixWorld(true);
    w.traverse((o) => {
      if (!o.isMesh || !o.visible || o.material.transparent || o.material.isShaderMaterial || o.material.vertexColors) return;
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
      for (const naam of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(naam)) g.deleteAttribute(naam);
      if (!g.attributes.uv) return;
      const sleutel = o.material.uuid + (o.castShadow ? 's' : '');
      if (!perMat.has(sleutel)) perMat.set(sleutel, { mat: o.material, schaduw: o.castShadow, geos: [] });
      perMat.get(sleutel).geos.push(g);
      o.visible = false;
    });
  }
  let n = 0;
  for (const { mat, schaduw, geos } of perMat.values()) {
    const m = zonder(new THREE.Mesh(mergeGeometries(geos, false), mat));
    m.castShadow = schaduw; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); n++;
  }
  return n;
}
status.samengevoegd = voegSamen([rijGroep, omgeving]);

// ---------- Snelheidsmeter (alleen zichtbaar met ?meter=1) ----------
const METER = new URLSearchParams(location.search).has('meter');
const meting = { eersteFrame: null, zichtbaar: null, assets: null, tijden: [], vorige: 0, verzamel: null, werk: null };
renderer.info.autoReset = false;
{
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  status.gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
}
let meterEl = null;
if (METER) { meterEl = document.createElement('pre'); meterEl.className = 'meter'; meterEl.setAttribute('aria-hidden', 'true'); document.body.appendChild(meterEl); }
function samenvatting(dts) {
  if (!dts.length) return null;
  const gs = dts.slice().sort((a, b) => a - b), gem = dts.reduce((a, b) => a + b, 0) / dts.length;
  const p99 = gs[Math.min(gs.length - 1, Math.floor(gs.length * 0.99))];
  // Laagste 1%: het gemiddelde van de 1% traagste frames, als fps.
  const traag = gs.slice(Math.floor(gs.length * 0.99)); const traagGem = traag.reduce((a, b) => a + b, 0) / traag.length;
  return { frames: dts.length, fpsGem: +(1000 / gem).toFixed(1), fpsLaag1: +(1000 / traagGem).toFixed(1), msGem: +gem.toFixed(2), msP99: +p99.toFixed(2), msMax: +gs[gs.length - 1].toFixed(2) };
}
function meterTekst() {
  const s = samenvatting(meting.tijden.slice(-240)) || {};
  const i = renderer.info.render;
  return [
    `fps gem  ${s.fpsGem ?? '–'}   laagste 1%  ${s.fpsLaag1 ?? '–'}`,
    `frametijd ${s.msGem ?? '–'} ms (p99 ${s.msP99 ?? '–'})`,
    `draw calls ${i.calls}   driehoeken ${i.triangles.toLocaleString('nl-NL')}`,
    `eerste beeld ${meting.zichtbaar ? Math.round(meting.zichtbaar) + ' ms' : '…'}  texturen ${meting.texturen ? Math.round(meting.texturen) + ' ms' : '…'}  alles ${meting.alles ? Math.round(meting.alles) + ' ms' : '…'}`,
    `pixelratio ${renderer.getPixelRatio()}  ${innerWidth}×${innerHeight}`,
    `texturen ${status.texturen}`, `lucht ${status.lucht}`, `samengevoegd tot ${status.samengevoegd} meshes`, `gpu ${status.gpu}`,
  ].join('\n');
}
// Meet een periode: window.meet(3000) geeft gemiddelde fps, laagste 1%, frametijd, draw calls en driehoeken.
window.meet = (ms = 3000) => new Promise((klaar) => {
  meting.verzamel = []; meting.werk = []; let calls = 0, tris = 0, n = 0;
  const t0 = performance.now();
  const k = () => {
    calls += renderer.info.render.calls; tris += renderer.info.render.triangles; n++;
    if (performance.now() - t0 < ms) requestAnimationFrame(k);
    else { const s = samenvatting(meting.verzamel), w = meting.werk.slice().sort((a, b) => a - b); meting.verzamel = null; meting.werk = null; klaar(Object.assign(s || {}, { werkMsGem: +(w.reduce((a, b) => a + b, 0) / w.length).toFixed(2), werkMsP99: +w[Math.floor(w.length * 0.99)].toFixed(2), callsGem: Math.round(calls / n), driehoekenGem: Math.round(tris / n), pixelratio: renderer.getPixelRatio(), eersteBeeldMs: Math.round(meting.zichtbaar), texturenMs: Math.round(meting.texturen), allesMs: Math.round(meting.alles), texturen: status.texturen, lucht: status.lucht, gpu: status.gpu })); }
  };
  requestAnimationFrame(k);
});
window.meetDraai = async (ms = 3000) => { controls.autoRotate = true; controls.autoRotateSpeed = 12; const s = await window.meet(ms); controls.autoRotate = false; return s; };
window.meetTik = async (ms = 3000) => { const p = window.meet(ms); openZone('woonkamer'); return p; };

let eerste = true, laatsteMeter = 0;
function lus(nu) {
  if (meting.vorige) { const dt = nu - meting.vorige; meting.tijden.push(dt); if (meting.tijden.length > 2000) meting.tijden.shift(); if (meting.verzamel) meting.verzamel.push(dt); }
  meting.vorige = nu;
  renderer.info.reset();
  stapVlucht(nu);
  controls.update();
  if (camera.position.y < 0.4) camera.position.y = 0.4;
  pasVerschuivingToe();
  if (meting.werk) { const t = performance.now(); composer.render(); renderer.getContext().finish(); meting.werk.push(performance.now() - t); } else composer.render();
  plaatsMarkers();
  if (eerste) { eerste = false; meting.eersteFrame = meting.zichtbaar = performance.now(); $('laden').classList.add('weg'); }
  if (wissels.length && !vloeit) pasWisselsToe();
  if (meterEl && nu - laatsteMeter > 500) { laatsteMeter = nu; meterEl.textContent = meterTekst(); }
}
// Overvloeien: het huidige beeld wordt vastgezet op een tweede doek, de wissel gebeurt eronder, en het oude beeld vervaagt in 0,7 s.
let vloeit = false;
function pasWisselsToe() {
  const ov = $('overvloei');
  if (!RUSTIG) {
    ov.width = canvas.width; ov.height = canvas.height;
    ov.getContext('2d').drawImage(canvas, 0, 0);
    ov.style.transition = 'none'; ov.style.opacity = '1'; vloeit = true;
  }
  for (const w of wissels.splice(0)) { w.doe(); if (w.soort === 'lucht') meting.alles = performance.now(); else meting.texturen = performance.now(); }
  if (!RUSTIG) requestAnimationFrame(() => requestAnimationFrame(() => {
    ov.style.transition = 'opacity 700ms ease'; ov.style.opacity = '0';
    setTimeout(() => { vloeit = false; }, 760);
  }));
}
renderer.setAnimationLoop(lus);
document.addEventListener('visibilitychange', () => renderer.setAnimationLoop(document.hidden ? null : lus));

// Voor tests: zet de camera in een vaste stand.
// Vrij zicht: staat er iets (boom, heg, schutting, schuur, dak) tussen een standpunt en het doel?
function vrijZicht(van, doel) {
  const r = new THREE.Raycaster(van, doel.clone().sub(van).normalize(), 0.3, van.distanceTo(doel) - 0.6);
  const hits = r.intersectObjects([...doelen, mBladMesh, stammen], true);
  return hits.length ? { vrij: false, op: +hits[0].distance.toFixed(2), wat: hits[0].object === mBladMesh ? 'blad (boom of heg)' : (hits[0].object.parent?.userData?.zone || hits[0].object.userData?.zone ? 'woning, tuin of schutting' : 'iets anders') } : { vrij: true };
}
window.proef = { openZone, sluitBlad, openLijst, sluitLijst, vrijZicht,
  zicht: () => Object.fromEntries(Object.entries(AANZICHT).map(([k, a]) => [k, vrijZicht(a.van, a.doel)])),
  zet(van, doel) { camera.position.set(...van); controls.target.set(...doel); controls.update(); } };

function geenWebGL() {
  document.getElementById('laden').textContent = 'Je toestel kan de 3D-woning niet tonen. Kies je ruimte in de lijst.';
}

// Teststanden via het adres (voor schermafbeeldingen): ?zicht=achter, ?open=woonkamer, ?lijst=1
{
  const q = new URLSearchParams(location.search);
  if (q.get('zicht') === 'zon') { camera.position.set(12, 2.5, 9); controls.target.set(-8, 4, -6); controls.update(); }
  if (q.get('zicht') === 'achter') { camera.position.set(-8, 8.5, -24); controls.target.set(0, 2.4, -6); controls.update(); }
  if (q.get('open')) openZone(q.get('open'));
  if (q.get('lijst')) openLijst();
  if (q.get('kaal')) document.body.classList.add('kaal');
}
