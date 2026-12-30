import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/* =========================================================
   Réglages et données
   ========================================================= */
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Aperçu (tous les tiroirs ouverts, mémoire à part) : seulement avec la clé, ?preview=lutin-7319
const PREVIEW = new URLSearchParams(location.search).get('preview') === 'lutin-7319';
const TEX = '../assets/textures/';
const CAN_HOVER = matchMedia('(hover: hover)').matches;
// Téléphone : pas d'occlusion ambiante et une broderie un peu moins définie, pour rester fluide
const HQ = !matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) >= 700;

// Façade de 960 × 880 mm : grille de 4 × 6 cases de 240 × 146,7 mm.
// 19 tiroirs (du 14 décembre au 2 janvier) ; le 25 est la grande case sous le toit.
const CW = 240, RH = 880 / 6, FW = 960, FH = 880, GAP = 2;
const LAYOUT = [
  { n: 17, c: 0, r: 0, w: 1, h: 1 }, { n: 2, c: 1, r: 0, w: 2, h: 1 }, { n: 29, c: 3, r: 0, w: 1, h: 1 },
  { n: 22, c: 0, r: 1, w: 1, h: 1 }, { n: 27, c: 1, r: 1, w: 1, h: 1 }, { n: 14, c: 2, r: 1, w: 1, h: 1 }, { n: 19, c: 3, r: 1, w: 1, h: 1 },
  { n: 30, c: 0, r: 2, w: 1, h: 1 }, { n: 24, c: 1, r: 2, w: 2, h: 1, special: true }, { n: 15, c: 3, r: 2, w: 1, h: 1 },
  { n: 26, c: 0, r: 3, w: 1, h: 1 }, { n: 20, c: 1, r: 3, w: 1, h: 2 }, { n: 31, c: 2, r: 3, w: 2, h: 1, special: true },
  { n: 21, c: 0, r: 4, w: 1, h: 1 }, { n: 18, c: 2, r: 4, w: 1, h: 1 }, { n: 23, c: 3, r: 4, w: 1, h: 1 },
  { n: 1, c: 0, r: 5, w: 2, h: 1 }, { n: 28, c: 2, r: 5, w: 1, h: 1 }, { n: 16, c: 3, r: 5, w: 1, h: 1 },
];

// Le chalet (en mètres, la façade est centrée sur l'origine)
const PITCH = 37 * Math.PI / 180, TP = Math.tan(PITCH), CP = Math.cos(PITCH), SP = Math.sin(PITCH);
const LOG_R = .0485, LOG_STEP = .097, LOG_Y0 = .44 + LOG_R;   // rondins empilés
const COL_X = .545, STUB_X = .665;                             // coin à rondins croisés
const WALL_TOP = LOG_Y0 + LOG_R;
const ROOF_U = .54 + .70 * TP;                                 // dessous du toit au faîtage
const EAVE_X = .86, BT = .075;                                 // débord du toit, épaisseur des planches de rive
const GABLE = { n: 25, special: true, base: WALL_TOP + .016 };   // la grande case sous la pente du toit
GABLE.H = ROOF_U - .098 - GABLE.base;
GABLE.hb = GABLE.H / TP;
// cadrage serré : du pied du chalet à l'étoile ; en portrait, le corps du chalet remplit la largeur
const CENTER_Y = .4, VIEW_H = 1.9, VIEW_W = 1.42;
// Le contenu des tiroirs : la photo va dans photos/<jour>.jpg (sans photo, la carte garde son cadre « ta photo »)
const CONTENT = {
  14: { photo: 'photos/14.jpg', focus: [.5, .46], message: "Notre dernier jour blottis, avant vingt jours sans toi… On va y arriver, mon cœur : je compte les jours, et toi tu ouvres les tiroirs." },
  15: { photo: 'photos/15.jpg', message: "Premier jour séparés… j'espère que tu t'en remets." },
  16: { photo: 'photos/16.jpg', message: "Du Chili jusqu'à tes bras, la Missou est revenue : j'espère qu'elle va bien, et que vous rattrapez le temps perdu." },
  17: { photo: 'photos/17.jpg', focus: [.5, .3], message: "Ce soir, c'est sortie : lève ton verre bien haut, amuse-toi comme une folle… et garde la grimace pour la photo." },
  18: { photo: 'photos/18.jpg', focus: [.5, .45], message: "Une journée de fruits sculptés chez Grolet… j'espère que tu n'es pas trop épuisée : ce soir, dors comme ça, bien lovée." },
  19: { photo: 'photos/19.jpg', focus: [.5, .36], message: "Ce câlin-là, on aurait pu le refaire en vrai : il suffisait de venir à Lyon… je dis ça, je tire la langue, et je me tais." },
  20: { photo: 'photos/20.jpg', fit: 'contain', zoom: 1.35, focus: [.5, .42], message: "La messe au matin, la moto avec Cri-Cri : quel dimanche béni ! Profite bien de ta famille… et glisse une prière pour moi aussi 😉" },
  21: { photo: 'photos/21.jpg', fit: 'contain', zoom: 1.3, focus: [.5, .56], message: "Le grand bleu, le soleil, le bateau qui se balance… et toi endormie sur moi : le meilleur oreiller de France, avoue-le, quelle chance !" },
  22: { photo: 'photos/22.jpg', focus: [.5, .6], message: "Dernier dodo blottis l'un contre l'autre… demain, la vraie séparation commence : serre-moi fort, fais le plein de câlins d'avance." },
  23: { photo: 'photos/23.jpg', focus: [.5, .45], message: "On range cette moue boudeuse, même sous un ciel en feu ! Je sais, sans moi ta vie est fade… mais tu vas y arriver : courage, encore un peu." },
  24: { photo: 'photos/24.jpg', focus: [.5, .33], message: "Au lit pas trop tard, mon bébé, même si c'est le réveillon : demain c'est Noël, sois bien réveillée… pour les cadeaux et les chansons !" },
  25: { photo: 'photos/25.jpg', focus: [.5, .45], message: "Joyeux Noël, mon cœur ! Voilà ton cadeau : un dossier de moi, en marinière dans la neige… classé top secret, et rien qu'à toi." },
  26: { photo: 'photos/26.jpg', focus: [.5, .38], message: "Casque rose, bottes de pluie et ton fidèle destrier… Profite bien de tes gros cadeaux, et déballe-les au galop, sans t'arrêter !" },
  27: { photo: 'photos/27.jpg', focus: [.5, .6], message: "Ventre bien rond, sourire au soleil : j'espère que tu as bien profité des fêtes… mais pas trop, garde de la place pour la galette !" },
  28: { photo: 'photos/28.jpg', focus: [.5, .45], message: "Les cheveux mouillés, ce petit sourire coquin… Quelle bouille d'amour, déjà toute petite : j'en ***que." },
  29: { photo: 'photos/29.jpg', zoom: 1.06, focus: [.53, .4], message: "La moitié de cette photo est parfaite… Le seul souci, c'est le garçon : tu t'es trompée de bonhomme !" },
  30: { photo: 'photos/30.jpg', fit: 'contain', zoom: 1.2, focus: [.5, .47], message: "Du rose du casque jusqu'aux gants… et après, c'est ma tenue de ski qu'on juge ! Trop hâte de voir la tienne, même en luge." },
  31: { photo: 'photos/31.jpg', fit: 'contain', zoom: 1.2, focus: [.5, .52], message: "Dernier soir de l'année : j'espère une tenue un peu plus stylée… Le sweat à capuche, c'est non, surtout pour le réveillon !" },
  1: { photo: 'photos/1.jpg', focus: [.5, .52], message: "Premier jour de l'année, on reprend les mauvaises habitudes : aujourd'hui, c'est pâtes instantanées ! Bonne année, mon cœur." },
  2: { photo: 'photos/2.jpg', focus: [.5, .45], message: "Jour J : aujourd'hui, c'est le ski ! J'espère juste que tu auras un peu plus de dents… pour me sourire en descendant." },
};

// Mot de passe : on ne garde que son empreinte SHA-256 (en minuscules, sans accents).
// Pour en changer : printf '%s' 'nouveau' | shasum -a 256
const PASS_HASH = '44c91676b2c1d84f18a2d1a0c4cee6ce74c8f6532017efae87a351c8f1d3f319';

// Compte à rebours gravé sur la plaque, jusqu'au retour : J−n, puis « Jour J » le 2 janvier
const RETURN_ISO = '2027-01-02';
const countdownText = days => (days > 0 ? `J−${days}` : 'Jour J');

// Ce que l'appareil retient : l'armoire déjà déverrouillée, les cases déjà ouvertes.
// L'aperçu a sa propre mémoire ; ?reset=1 l'efface.
// Remise à zéro générale : changer REMISE efface une fois, sur chaque appareil, ce qui a été ouvert pendant les essais.
const REMISE = '2026-12-15';
try {
  if (localStorage.getItem('avent-remise') !== REMISE) {
    Object.keys(localStorage).filter(k => k.startsWith('avent-')).forEach(k => localStorage.removeItem(k));
    localStorage.setItem('avent-remise', REMISE);
  }
} catch (e) {}
const STORE = PREVIEW ? 'avent-essai-' : 'avent-';
if (new URLSearchParams(location.search).get('reset') === '1') try { ['deverrouille', 'ouvertes'].forEach(k => localStorage.removeItem(STORE + k)); } catch (e) {}
const store = {
  get(k, d) { try { const v = localStorage.getItem(STORE + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(STORE + k, JSON.stringify(v)); } catch (e) {} },
};
const seen = new Set(store.get('ouvertes', []));

const isoOf = n => (n >= 14 ? `2026-12-${String(n).padStart(2, '0')}` : `2027-01-${String(n).padStart(2, '0')}`);
const fmt = (iso, o) => new Intl.DateTimeFormat('fr-FR', { ...o, timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
const today = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const openable = iso => PREVIEW || iso <= today;

// Battants : ils ferment l'ouverture entre les rondins, charnières contre les angles
const DOOR_X = .487, DOOR_Y0 = -.433, DOOR_Y1 = .44, DOOR_Z = .058;     // DOOR_Z : dos des battants
const DOOR_CY = (DOOR_Y0 + DOOR_Y1) / 2;
const DW = Math.round(DOOR_X * 2000), DH = Math.round((DOOR_Y1 - DOOR_Y0) * 1000); // en mm
const DT = .024, SWING = THREE.MathUtils.degToRad(104);
const PANELS = [[58, 66, DW / 2 - 34, DH - 66], [DW / 2 + 34, 66, DW - 58, DH - 66]]; // panneaux de velours, en mm

/* =========================================================
   Rendu
   ========================================================= */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const PR = Math.min(devicePixelRatio, HQ ? 2 : 1.6);
renderer.setPixelRatio(PR);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const NIGHT = 0x0a1531;
const scene = new THREE.Scene();
scene.background = new THREE.Color(NIGHT);
scene.fog = new THREE.FogExp2(NIGHT, .14);
const camera = new THREE.PerspectiveCamera(30, 1, 0.02, 60);
const ANISO = renderer.capabilities.getMaxAnisotropy();

const tl = new THREE.TextureLoader();
const loadTex = (url, srgb) => new Promise((res, rej) => tl.load(url, t => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  res(t);
}, undefined, rej));
const loadHDR = url => new Promise((res, rej) => new HDRLoader().load(url, res, undefined, rej));

const ease = t => t < 0 ? 0 : t > 1 ? 1 : t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOut = t => t < 0 ? 0 : t > 1 ? 1 : 1 - Math.pow(1 - t, 4);
const clamp01 = t => Math.max(0, Math.min(1, t));
const lerp = (a, b, t) => a + (b - a) * t;

/* =========================================================
   Dorure : le dessin et les liserés, peints sur un canevas
   ========================================================= */
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

/* =========================================================
   Bruit : tout ce qui rend la matière irrégulière
   ========================================================= */
function valueNoise(seed, period = 256) {
  const g = new Float32Array(period * period), r = rng(seed), m = period - 1;
  for (let i = 0; i < g.length; i++) g[i] = r();
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const i0 = xi & m, j0 = yi & m, i1 = (i0 + 1) & m, j1 = (j0 + 1) & m;
    const a = g[j0 * period + i0], b = g[j0 * period + i1], c = g[j1 * period + i0], d = g[j1 * period + i1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
// octaves de rapport 2 et décalages entiers : les motifs se répètent sans couture
const fbm = (n, x, y, oct = 4) => {
  let s = 0, a = .5, f = 1, t = 0;
  for (let i = 0; i < oct; i++) { s += n(x * f + i * 31, y * f + i * 17) * a; t += a; a *= .5; f *= 2; }
  return s / t;
};
// champ calculé sur une grille grossière puis lu en bilinéaire (beaucoup plus rapide)
function field(w, h, step, fn) {
  const cw = Math.ceil(w / step) + 2, ch = Math.ceil(h / step) + 2, f = new Float32Array(cw * ch);
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) f[j * cw + i] = fn(i * step, j * step);
  return (x, y) => {
    const fx = x / step, fy = y / step, i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * cw + i;
    return f[k] * (1 - u) * (1 - v) + f[k + 1] * u * (1 - v) + f[k + cw] * (1 - u) * v + f[k + cw + 1] * u * v;
  };
}
function blur(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), k = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    const o = y * w; let s = 0;
    for (let x = -r; x <= r; x++) s += src[o + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) { tmp[o + x] = s * k; s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = s * k; s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
  }
  return out;
}
function dataTex(data, w, h, srgb) {
  const t = new THREE.DataTexture(data, w, h);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true;
  return t;
}

const LW = 1.85; // épaisseur du fil d'or

function drawFoil(ctx) {
  ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const P = (d, w = 2) => { ctx.lineWidth = w * LW; ctx.stroke(new Path2D(d)); };
  const F = d => ctx.fill(new Path2D(d));
  const erase = d => { ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fill(new Path2D(d)); ctx.restore(); };
  const alpha = (a, fn) => { ctx.save(); ctx.globalAlpha = a; fn(); ctx.restore(); };

  // rayons Art déco depuis le sommet de la tour
  alpha(.5, () => {
    for (let a = 188; a <= 352; a += 6.5) {
      const r = a * Math.PI / 180, L = (Math.round(a / 6.5) % 2) ? 150 : 240;
      P(`M${600 + Math.cos(r) * 44} ${100 + Math.sin(r) * 44}L${600 + Math.cos(r) * L} ${100 + Math.sin(r) * L}`, .9);
    }
  });
  // lune et étoiles
  P('M846 76a44 44 0 1 0 44 64a36 36 0 1 1 -44 -64z', 2);
  [[90, 92, 7], [250, 168, 5], [420, 60, 6], [760, 250, 6], [905, 300, 5], [140, 330, 5], [730, 40, 4], [930, 178, 4], [60, 210, 4]].forEach(([x, y, s]) =>
    F(`M${x} ${y - s}Q${x + s * .15} ${y - s * .15} ${x + s} ${y}Q${x + s * .15} ${y + s * .15} ${x} ${y + s}Q${x - s * .15} ${y + s * .15} ${x - s} ${y}Q${x - s * .15} ${y - s * .15} ${x} ${y - s}Z`));

  // Tour Eiffel
  P('M600 74V112', 2); P('M593 112H607', 2.4); P('M596 112L597 128M604 112L603 128', 1.6);
  P('M597 128C593 250 572 400 518 520', 2.6); P('M603 128C607 250 628 400 682 520', 2.6);
  P('M599 236C597 330 588 420 562 520M601 236C603 330 612 420 638 520', 1.1);
  P('M585 230H615M583 237H617', 1.9); P('M571 352H629M568 360H632', 1.9); P('M546 440H654M543 449H657', 2.1);
  for (let x = 549; x <= 651; x += 6) P(`M${x} 441V448`, .8);
  P('M597 140L603 165L597 190L603 215L598 230', .9);
  P('M588 240L612 280L588 320L611 352M612 240L588 280L612 320L589 352', .9);
  P('M572 362L628 401L558 438M628 362L572 401L642 438', .9);
  P('M545 520Q600 450 655 520', 2.1); P('M557 520Q600 466 643 520', 1);
  P('M506 520H540M660 520H694', 2.2);

  // Dôme
  P('M118 520V470H262V520', 1.8);
  for (let x = 130; x <= 250; x += 13) P(`M${x} 476V516`, .8);
  P('M114 470H266', 2); P('M150 470V430H230V470', 1.8);
  for (let x = 158; x <= 222; x += 9) P(`M${x} 436V466`, .8);
  P('M144 430H236', 1.8); P('M147 430C151 368 229 368 233 430', 2.2);
  P('M190 371C181 391 173 411 169 430M190 371C199 391 207 411 211 430M190 371V430', .9);
  P('M183 372V352H197V372', 1.6); P('M190 352V322', 1.5); ctx.beginPath(); ctx.arc(190, 318, 3.4, 0, 7); ctx.fill();

  // Immeubles haussmanniens
  [[18, 112, 444], [268, 366, 456], [366, 468, 438], [468, 540, 462], [660, 758, 448], [758, 852, 432], [852, 946, 456]].forEach(([a, b, top], k) => {
    P(`M${a} 520V${top}H${b}V520`, 1.8);
    P(`M${a - 4} ${top}H${b + 4}`, 2.2);
    P(`M${a - 2} ${top}L${a + 10} ${top - 34}H${b - 10}L${b + 2} ${top}`, 1.8);
    alpha(.55, () => { for (let x = a + 14; x < b - 12; x += 7) P(`M${x} ${top - 33}V${top - 3}`, .6); });
    for (let dx = a + 14; dx < b - 22; dx += 26) {
      erase(`M${dx} ${top - 4}V${top - 18}Q${dx + 6} ${top - 27} ${dx + 12} ${top - 18}V${top - 4}Z`);
      P(`M${dx} ${top - 4}V${top - 18}Q${dx + 6} ${top - 27} ${dx + 12} ${top - 18}V${top - 4}`, 1.1);
    }
    const cx = a + 18 + ((k * 37) % Math.max(10, b - a - 40));
    P(`M${cx} ${top - 34}V${top - 54}H${cx + 16}V${top - 34}`, 1.6); P(`M${cx + 3} ${top - 54}V${top - 60}M${cx + 9} ${top - 54}V${top - 60}`, 1.4);
    let row = 0;
    for (let y = top + 10; y < 506; y += 21, row++) {
      for (let x = a + 7; x < b - 10; x += 15) { ctx.lineWidth = 1.25 * LW * .8; ctx.strokeRect(x, y, 7, 13); }
      if (row === 1 || row === 3) P(`M${a + 2} ${y + 15}H${b - 2}`, .9);
    }
  });

  // Seine et reflets
  P('M6 532H954', 1.4);
  alpha(.6, () => {
    let s = 7; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    for (let y = 542; y < 580; y += 7) for (let x = 10 + rnd() * 30; x < 950; x += 40 + rnd() * 60) P(`M${x} ${y}H${x + 12 + rnd() * 26}`, .8);
    for (let y = 540; y < 584; y += 5) P(`M${592 - (y - 540) * .2} ${y}H${608 + (y - 540) * .2}`, .8);
  });

  // Balustrade
  P('M0 588H960M0 596H960', 2); P('M0 656H960M0 662H960', 1.6);
  for (let x = 12; x < 960; x += 24)
    P(`M${x - 4} 598C${x - 8} 612 ${x - 1} 617 ${x - 3} 627C${x - 7} 642 ${x - 5} 650 ${x - 5} 656M${x + 4} 598C${x + 8} 612 ${x + 1} 617 ${x + 3} 627C${x + 7} 642 ${x + 5} 650 ${x + 5} 656`, 1);

  // Nous deux, de dos, d'après nos photos
  ctx.save(); ctx.translate(14, 0); // centrés sur le banc
  const clip = (d, fn) => { ctx.save(); ctx.clip(new Path2D(d)); fn(); ctx.restore(); };

  // Lui : cheveux bruns en bataille qui rebiquent sur la nuque, marinière, larges épaules
  const HIM_BODY = 'M304 772C304 704 320 666 348 650Q373 646 398 650C426 666 442 704 442 772Z';
  const HIM_HAIR = 'M342 612C335 600 337 586 342 577C344 569 351 563 358 562C362 557 369 555 375 558C381 554 389 556 393 561C400 563 405 571 406 580C410 592 408 604 403 613C407 619 410 625 409 632C404 628 399 627 396 628C392 634 386 637 381 635C377 639 368 639 363 635C358 637 352 633 350 628C346 628 340 629 336 633C336 625 338 618 342 612Z';
  erase(HIM_BODY); erase('M358 626H388V652H358Z'); erase(HIM_HAIR);
  P('M362 630L361 650M384 630L385 650', 1.7);                     // le cou
  clip(HIM_BODY, () => alpha(.85, () => {                         // les rayures de la marinière
    for (let y = 664; y < 772; y += 11) P(`M300 ${y}Q373 ${y - 4} 446 ${y}`, 1.5);
  }));
  P('M304 772C304 704 320 666 348 650M398 650C426 666 442 704 442 772', 2.3);
  P('M348 650Q373 658 398 650', 1.8);                             // l'encolure bateau
  P(HIM_HAIR, 2);
  // mèches : un épi au sommet, des ondulations qui descendent vers la nuque
  P('M373 566C367 570 362 576 360 583M375 566C381 568 386 574 389 582M366 561C368 565 370 567 373 567', 1.1);
  P('M368 576C360 584 352 596 348 612M372 578C368 592 366 606 365 628M377 578C382 592 386 604 388 626M382 574C392 582 398 596 401 610', 1.05);
  P('M356 566C350 576 346 588 345 600M394 566C400 574 404 586 405 598M359 604C355 614 352 622 351 628M393 606C396 616 400 624 404 630', .95);

  // Elle : plus petite, blottie contre lui ; de dos on voit surtout ses longs cheveux ondulés
  ctx.save(); ctx.translate(-6, 0);
  const HER_BODY = 'M450 772C450 722 456 690 472 676Q508 664 542 672C558 684 568 720 568 772Z';
  erase(HER_BODY);
  P('M450 772C450 722 456 690 472 676M542 672C558 684 568 720 568 772', 2.3);
  // une seule silhouette : le haut de la tête, penché vers lui, puis la chevelure qui s'évase en vagues dans le dos
  const HER_HAIR = 'M446 628C436 612 436 590 446 580C454 571 467 568 479 572C494 577 501 592 499 607C498 619 506 628 509 640C512 653 503 663 507 676C511 689 520 696 522 708L520 716H440C442 704 450 696 446 684C442 671 438 661 442 648C445 638 452 636 446 628Z';
  erase(HER_HAIR); P(HER_HAIR, 2.2);
  // les mèches partent du sommet de la tête et ondulent jusqu'en bas
  P('M464 574C455 588 449 606 451 622C453 638 446 650 450 664C454 678 446 692 450 712', 1);
  P('M469 573C465 591 460 610 463 628C466 644 457 658 462 674C467 688 460 700 464 712', 1);
  P('M474 573C475 593 474 612 478 630C482 646 472 660 478 676C484 690 476 702 480 712', 1);
  P('M480 574C487 593 489 612 493 630C497 646 488 660 494 676C500 690 494 702 498 712', 1);
  P('M487 578C495 592 498 610 501 626C504 640 497 654 500 668C503 684 510 696 512 708', 1);
  P('M457 579C449 593 445 611 447 629', 1);
  erase('M487 584L499 590L496 595L484 589Z'); P('M487 584L499 590L496 595L484 589Z', 1.3);  // la petite barrette
  ctx.restore();

  // Son bras à lui autour de ses épaules à elle ; la main posée sur son épaule
  const ARM = 'M418 670C452 662 500 661 530 667C544 670 552 677 553 686C553 692 547 694 543 690C536 683 502 678 466 680C448 681 436 686 426 694Z';
  erase(ARM);
  P('M418 670C452 662 500 661 530 667C544 670 552 677 553 686', 2.1);
  P('M426 694C436 686 448 681 466 680C502 678 536 683 543 690C547 694 553 692 553 686', 2.1);
  alpha(.75, () => P('M512 664C516 671 516 678 513 683', 1.4));                 // le poignet de la marinière
  P('M539 674C543 679 544 684 542 689M532 670C535 675 536 680 535 684', 1.1);  // les doigts
  ctx.restore();

  // Banc parisien
  const slat = y => `M282 ${y}H642Q648 ${y} 648 ${y + 6}V${y + 12}Q648 ${y + 18} 642 ${y + 18}H282Q276 ${y + 18} 276 ${y + 12}V${y + 6}Q276 ${y} 282 ${y}Z`;
  [700, 726].forEach(y => { erase(slat(y)); P(slat(y), 2); alpha(.6, () => P(`M296 ${y + 7}H420M440 ${y + 11}H620`, .7)); });
  P('M300 744V790M624 744V790', 2.2);
  P('M270 788H654', 2.3); P('M274 796H650', 1);
  P('M292 796C288 814 296 832 282 852M282 852H302', 2);
  P('M297 803C308 809 308 822 297 822C290 822 290 813 297 813', 1.4);
  P('M632 796C636 814 628 832 642 852M642 852H622', 2);
  P('M627 803C616 809 616 822 627 822C634 822 634 813 627 813', 1.4);
  P('M276 764C262 764 257 750 267 743C276 738 283 747 276 751', 1.8);
  P('M648 764C662 764 667 750 657 743C648 738 641 747 648 751', 1.8);
  P('M120 856H800', 1.2);
  alpha(.5, () => { for (let x = 140; x < 790; x += 34) P(`M${x} 864L${x - 6} 876`, .8); });

  drawLiseres(ctx);
}
// Liserés de chaque tiroir (dessinés en dernier, ils passent devant tout ; ils restent visibles avant l'ouverture)
function drawLiseres(ctx) {
  ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const F = d => ctx.fill(new Path2D(d));
  LAYOUT.forEach(L => {
    const x = L.c * CW + GAP, y = L.r * RH + GAP, w = L.w * CW - 2 * GAP, h = L.h * RH - 2 * GAP;
    const rr = (i, lw) => { ctx.lineWidth = lw * LW; ctx.beginPath(); ctx.roundRect(x + i, y + i, w - 2 * i, h - 2 * i, 3); ctx.stroke(); };
    rr(15, 1.7);
    if (L.special) {
      rr(23, 1);
      [[x + 23, y + 23], [x + w - 23, y + 23], [x + 23, y + h - 23], [x + w - 23, y + h - 23]].forEach(([cx, cy]) => F(`M${cx} ${cy - 6}L${cx + 6} ${cy}L${cx} ${cy + 6}L${cx - 6} ${cy}Z`));
    }
  });
}

function drawGableBorder(ctx, W, H) {
  ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const c = W / 2;
  const tri = d => { const yb = H - d, hw = yb / TP - d / SP; return [[c - hw, yb], [c + hw, yb], [c, d / CP]]; };
  const triPath = d => { const p = tri(d); return `M${p[0][0]} ${p[0][1]}L${p[1][0]} ${p[1][1]}L${p[2][0]} ${p[2][1]}Z`; };
  ctx.lineWidth = 1.7 * LW; ctx.stroke(new Path2D(triPath(15)));
  ctx.lineWidth = LW; ctx.stroke(new Path2D(triPath(23)));
  tri(23).forEach(([x, y]) => ctx.fill(new Path2D(`M${x} ${y - 6}L${x + 6} ${y}L${x} ${y + 6}L${x - 6} ${y}Z`)));
}

// Dorure de la grande case du pignon : montagnes, sapins, traces de ski et étoiles
function drawGableFoil(ctx, W, H) {
  ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const P = (d, w = 2) => { ctx.lineWidth = w * LW; ctx.stroke(new Path2D(d)); };
  const F = d => ctx.fill(new Path2D(d));
  const alpha = (a, fn) => { ctx.save(); ctx.globalAlpha = a; fn(); ctx.restore(); };
  const c = W / 2;
  // liserés qui suivent le triangle (y mesuré depuis la pointe)
  const tri = d => { const yb = H - d, hw = yb / TP - d / SP; return [[c - hw, yb], [c + hw, yb], [c, d / CP]]; };
  const triPath = d => { const p = tri(d); return `M${p[0][0]} ${p[0][1]}L${p[1][0]} ${p[1][1]}L${p[2][0]} ${p[2][1]}Z`; };
  drawGableBorder(ctx, W, H);

  // étoiles
  [[c - 200, 250, 6], [c + 190, 232, 5], [c - 330, 330, 4.5], [c + 345, 318, 5], [c - 95, 208, 4], [c + 92, 196, 4.5], [c - 262, 300, 3.5], [c + 270, 282, 3.5]].forEach(([x, y, s]) =>
    F(`M${x} ${y - s}Q${x + s * .15} ${y - s * .15} ${x + s} ${y}Q${x + s * .15} ${y + s * .15} ${x} ${y + s}Q${x - s * .15} ${y + s * .15} ${x - s} ${y}Q${x - s * .15} ${y - s * .15} ${x} ${y - s}Z`));

  // massif
  const G = H - 40;
  P(`M${c - 400} ${G}L${c - 330} ${G - 57}L${c - 262} ${G - 37}L${c - 150} ${G - 129}L${c - 60} ${G - 57}L${c + 10} ${G - 87}L${c + 130} ${G - 147}L${c + 250} ${G - 57}L${c + 330} ${G - 72}L${c + 400} ${G}`, 2.2);
  // neige sur les sommets
  P(`M${c - 190} ${G - 96}L${c - 174} ${G - 88}L${c - 162} ${G - 99}L${c - 148} ${G - 86}L${c - 134} ${G - 98}L${c - 120} ${G - 89}L${c - 108} ${G - 96}`, 1.3);
  P(`M${c + 62} ${G - 113}L${c + 80} ${G - 103}L${c + 96} ${G - 116}L${c + 114} ${G - 101}L${c + 132} ${G - 115}L${c + 150} ${G - 102}L${c + 166} ${G - 114}L${c + 178} ${G - 109}`, 1.3);
  // arêtes
  alpha(.7, () => {
    P(`M${c - 150} ${G - 129}L${c - 158} ${G - 100}L${c - 146} ${G - 72}L${c - 154} ${G - 40}`, .8);
    P(`M${c + 130} ${G - 147}L${c + 120} ${G - 117}L${c + 132} ${G - 87}L${c + 118} ${G - 50}`, .8);
    P(`M${c - 330} ${G - 57}L${c - 322} ${G - 30}`, .7); P(`M${c + 330} ${G - 72}L${c + 338} ${G - 40}`, .7);
  });
  // deux traces de ski dans la pente
  alpha(.85, () => {
    [0, 7].forEach(o => P(`M${c + 152 + o} ${G - 104}C${c + 196 + o} ${G - 88} ${c + 150 + o} ${G - 66} ${c + 196 + o} ${G - 48}S${c + 214 + o} ${G - 20} ${c + 240 + o} ${G - 12}`, .8));
  });
  // sapins
  [[c - 378, 38], [c - 350, 28], [c - 236, 26], [c + 292, 34], [c + 345, 42], [c + 376, 28]].forEach(([x, h]) => {
    const b = G - 2;
    P(`M${x} ${b - h}L${x - h * .26} ${b - h * .52}H${x - h * .13}L${x - h * .36} ${b - h * .1}H${x + h * .36}L${x + h * .13} ${b - h * .52}H${x + h * .26}Z`, 1.1);
    P(`M${x} ${b - h * .1}V${b + 2}`, 1.1);
  });
  // sol enneigé
  P(`M${c - 405} ${G}H${c + 405}`, 1.5);
  alpha(.5, () => { for (let x = c - 385; x < c + 370; x += 46) P(`M${x} ${G + 9}H${x + 18}`, .8); });
}

/* Imprimé de la grande case, avant qu'elle soit ouverte : encre bleu nuit sur le velours, à la manière
   d'un papier découpé alpin. Deux grands sapins et deux petits encadrent le « 25 », flocons, neige au sol.
   À l'ouverture, il s'efface sous la broderie d'or qui se révèle. */
function drawGablePrint(ctx, W, H) {
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const c = W / 2, G = 382;
  const erase = fn => { ctx.save(); ctx.globalCompositeOperation = 'destination-out'; fn(); ctx.restore(); };
  const dot = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
  const star = (x, y, s) => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * .42 : s; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); };
  // sapin découpé : étages aux pointes relevées, boules ajourées, étoile au sommet
  const tree = (x, h, tiers) => {
    const base = G - 2, trunkH = h * .09, cb = base - trunkH, ct = base - h, th = (cb - ct) / (tiers * .72 + .28);
    ctx.fillRect(x - h * .035, cb - 2, h * .07, trunkH + 2);
    const holes = [];
    for (let i = 0; i < tiers; i++) {
      const yb = cb - i * th * .72, yt = yb - th, w = h * .3 * (1 - i / (tiers + .6)), lift = th * .16;
      ctx.beginPath(); ctx.moveTo(x, yt);
      ctx.quadraticCurveTo(x - w * .32, yb - th * .45, x - w, yb - lift);
      ctx.quadraticCurveTo(x - w * .78, yb + th * .02, x - w * .52, yb - th * .04);
      ctx.quadraticCurveTo(x - w * .26, yb + th * .06, x, yb - th * .02);
      ctx.quadraticCurveTo(x + w * .26, yb + th * .06, x + w * .52, yb - th * .04);
      ctx.quadraticCurveTo(x + w * .78, yb + th * .02, x + w, yb - lift);
      ctx.quadraticCurveTo(x + w * .32, yb - th * .45, x, yt);
      ctx.fill();
      if (i < tiers - 1) holes.push([x - w * .5, yb - th * .22, h * .016], [x + w * .5, yb - th * .22, h * .016], [x, yb - th * .38, h * .02]);
    }
    erase(() => holes.forEach(([hx, hy, r]) => { ctx.beginPath(); ctx.arc(hx, hy, r, 0, 7); ctx.fill(); }));
    star(x, ct - h * .02, h * .065);
  };
  const flake = (x, y, s) => {
    ctx.lineWidth = s * .14;
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + ca * s, y + sa * s); ctx.stroke();
      [.5, .74].forEach((t, j) => { const bx = x + ca * s * t, by = y + sa * s * t, l = s * (j ? .2 : .28);
        [-1, 1].forEach(sg => { const b = a + sg * Math.PI / 4; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(b) * l, by + Math.sin(b) * l); ctx.stroke(); }); });
    }
    dot(x, y, s * .16);
  };
  // neige au sol, en petites congères
  ctx.beginPath(); ctx.moveTo(c - 520, H);
  for (let x = -520; x <= 520; x += 40) ctx.quadraticCurveTo(c + x + 20, G - 9 - Math.cos(x * .013) * 4, c + x + 40, G);
  ctx.lineTo(c + 520, H); ctx.closePath(); ctx.fill();
  tree(c - 158, 196, 5); tree(c + 158, 196, 5);
  tree(c - 292, 122, 4); tree(c + 292, 122, 4);
  // le 25
  ctx.font = '122px "Abril Fatface"'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('25', c, G - 6);
  [[c - 66, 238, 12], [c + 66, 238, 12], [c - 222, 236, 10], [c + 222, 236, 10], [c - 368, 334, 9], [c + 368, 334, 9]].forEach(([x, y, s]) => flake(x, y, s));
  // flocons ronds semés au hasard, à l'écart des motifs
  const r = rng(29);
  for (let k = 0; k < 140; k++) {
    const y = 60 + r() * 300, x = c + (r() * 2 - 1) * (y / TP - 52);
    const nearTree = [[-158, 196], [158, 196], [-292, 122], [292, 122]].some(([tx, th]) => Math.abs(x - c - tx) < th * .34 && y > G - th - 10);
    if (nearTree || (Math.abs(x - c) < 95 && y > 280) || (Math.abs(x - c) < 40 && y < 200)) continue;
    dot(x, y, 1.4 + r() * 1.8);
  }
  // guirlande de points qui suit les pentes du toit, à l'intérieur des liserés
  const hw = d => (H - d) / TP - d / SP;
  for (let t = .06; t < .97; t += .028) [-1, 1].forEach(sg => {
    const d = 40, x0 = c, y0 = d / CP, x1 = c + sg * hw(d), y1 = H - d;
    dot(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 2.1);
  });
}
function makePrintTex(Wmm, Hmm, K = HQ ? 2.2 : 1.6) {
  const W = Math.round(Wmm * K), H = Math.round(Hmm * K), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.scale(K, K); drawGablePrint(ctx, Wmm, Hmm);
  // encre un peu inégale, comme passée au cadre sur un tissu épais
  const im = ctx.getImageData(0, 0, W, H), d = im.data, nz = valueNoise(61), mm = 1 / K;
  const ink = field(W, H, 6, (x, y) => fbm(nz, x * mm / 5, y * mm / 5, 3));
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
    const a = d[i + 3] / 255 * (.72 + ink(x, y) * .4);
    d[i] = 0; d[i + 1] = Math.min(255, a * 255); d[i + 2] = 0; d[i + 3] = 255;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.anisotropy = ANISO; return t;
}

/* Broderie des battants : cadres à angles rentrants et un soleil centré sur la serrure,
   qui passe d'un battant à l'autre et se coupe en deux à l'ouverture */
function drawDoorFoil(ctx) {
  ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const star = (x, y, s) => ctx.fill(new Path2D(`M${x} ${y - s}Q${x + s * .15} ${y - s * .15} ${x + s} ${y}Q${x + s * .15} ${y + s * .15} ${x} ${y + s}Q${x - s * .15} ${y + s * .15} ${x - s} ${y}Q${x - s * .15} ${y - s * .15} ${x} ${y - s}Z`));
  const frame = ([x0, y0, x1, y1], i, r, lw) => {
    ctx.lineWidth = lw * LW; ctx.beginPath();
    ctx.moveTo(x0 + i + r, y0 + i); ctx.lineTo(x1 - i - r, y0 + i); ctx.arc(x1 - i, y0 + i, r, Math.PI, Math.PI / 2, true);
    ctx.lineTo(x1 - i, y1 - i - r); ctx.arc(x1 - i, y1 - i, r, Math.PI * 1.5, Math.PI, true);
    ctx.lineTo(x0 + i + r, y1 - i); ctx.arc(x0 + i, y1 - i, r, 0, -Math.PI / 2, true);
    ctx.lineTo(x0 + i, y0 + i + r); ctx.arc(x0 + i, y0 + i, r, Math.PI / 2, 0, true);
    ctx.closePath(); ctx.stroke();
  };
  PANELS.forEach(p => {
    frame(p, 16, 30, 2); frame(p, 25, 21, 1);
    const [x0, y0, x1, y1] = p;
    [[x0 + 14, y0 + 14], [x1 - 14, y0 + 14], [x0 + 14, y1 - 14], [x1 - 14, y1 - 14]].forEach(([x, y]) => star(x, y, 7));
  });
  const C = [DW / 2, DH / 2];
  ctx.save();
  ctx.beginPath(); PANELS.forEach(([x0, y0, x1, y1]) => ctx.rect(x0 + 36, y0 + 36, x1 - x0 - 72, y1 - y0 - 72)); ctx.clip();
  ctx.save(); ctx.globalAlpha = .6;
  for (let k = 0; k < 72; k++) {
    const a = k / 72 * Math.PI * 2, L = k % 2 ? 240 : 380, r0 = k % 2 ? 112 : 104;
    ctx.lineWidth = (k % 2 ? .8 : 1.1) * LW; ctx.beginPath();
    ctx.moveTo(C[0] + Math.cos(a) * r0, C[1] + Math.sin(a) * r0); ctx.lineTo(C[0] + Math.cos(a) * L, C[1] + Math.sin(a) * L); ctx.stroke();
    if (k % 2) { ctx.beginPath(); ctx.arc(C[0] + Math.cos(a) * (L + 9), C[1] + Math.sin(a) * (L + 9), 2.4, 0, 7); ctx.fill(); }
  }
  ctx.restore();
  ctx.lineWidth = 2.2 * LW; ctx.beginPath(); ctx.arc(C[0], C[1], 78, 0, 7); ctx.stroke();
  ctx.lineWidth = 1 * LW; ctx.beginPath(); ctx.arc(C[0], C[1], 88, 0, 7); ctx.stroke();
  for (let k = 0; k < 48; k++) { const a = k / 48 * Math.PI * 2; ctx.beginPath(); ctx.arc(C[0] + Math.cos(a) * 98, C[1] + Math.sin(a) * 98, 2, 0, 7); ctx.fill(); }
  [[-170, -300, 9], [180, -260, 7], [-120, 320, 7], [150, 290, 9], [-310, -120, 6], [300, 140, 6], [-290, 230, 5], [290, -190, 5]].forEach(([dx, dy, s]) => star(C[0] + dx, C[1] + dy, s));
  ctx.restore();
}

/* Le dessin vectoriel devient une broderie : tracé qui ondule, épaisseur
   irrégulière, fil torsadé en relief, or plus ou moins terni, velours tassé autour. */
function makeFoil(Wmm = FW, Hmm = FH, draw = drawFoil, K = HQ ? 2.4 : 1.9, border = null) { // K : pixels par millimètre
  const W = Math.round(Wmm * K), H = Math.round(Hmm * K), n = W * H;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.scale(K, K); draw(ctx, Wmm, Hmm);
  const img = ctx.getImageData(0, 0, W, H).data;
  const A = new Float32Array(n);
  for (let i = 0; i < n; i++) A[i] = img[i * 4 + 3] / 255;

  const mm = 1 / K;
  const n1 = valueNoise(11), n2 = valueNoise(23), n3 = valueNoise(37), n4 = valueNoise(51);
  // 1. le tracé ondule légèrement, comme un fil posé à la main
  const wx = field(W, H, 6, (x, y) => fbm(n1, x * mm / 7, y * mm / 7, 3) - .5);
  const wy = field(W, H, 6, (x, y) => fbm(n2, x * mm / 7, y * mm / 7, 3) - .5);
  const amp = 1.5 * K;
  const Wp = new Float32Array(n);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const sx = Math.round(x + wx(x, y) * amp), sy = Math.round(y + wy(x, y) * amp);
    Wp[i] = (sx >= 0 && sx < W && sy >= 0 && sy < H) ? A[sy * W + sx] : 0;
  }
  // les liserés seuls, déformés de la même façon : ce qui reste brodé avant l'ouverture
  let Bd = null, Bh = null;
  if (border) {
    const c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
    const x2 = c2.getContext('2d', { willReadFrequently: true }); x2.scale(K, K); border(x2, Wmm, Hmm);
    const im2 = x2.getImageData(0, 0, W, H).data, Bw = new Float32Array(n);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      const sx = Math.round(x + wx(x, y) * amp), sy = Math.round(y + wy(x, y) * amp);
      Bw[i] = (sx >= 0 && sx < W && sy >= 0 && sy < H) ? im2[(sy * W + sx) * 4 + 3] / 255 : 0;
    }
    Bd = blur(Bw, W, H, Math.max(1, Math.round(K * .8)));
    Bh = blur(blur(Bw, W, H, Math.round(K * 2)), W, H, Math.round(K * 2));
  }
  // 2. épaisseur irrégulière : seuil variable sur le tracé adouci
  const B1 = blur(blur(Wp, W, H, 1), W, H, 1);
  const tf = field(W, H, 8, (x, y) => fbm(n3, x * mm / 4, y * mm / 4, 3));
  const al = new Float32Array(n);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const t = .34 + (tf(x, y) - .5) * .55;
    const v = (B1[i] - (t - .17)) / .34;
    al[i] = v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v);
  }
  // 3. relief du fil (bombé + torsade), teinte, brillance et tassement du velours
  const hgt = blur(al, W, H, Math.max(1, Math.round(K * .6)));
  const halo = blur(blur(al, W, H, Math.round(K * 1.6)), W, H, Math.round(K * 1.6));
  const rf = field(W, H, 8, (x, y) => fbm(n4, x * mm / 16, y * mm / 16, 4));
  const tw = 2 * Math.PI / (1.4 * K);
  const tBump = new Uint8Array(n * 4), tCol = new Uint8Array(n * 4), tRough = new Uint8Array(n * 4), tHalo = new Uint8Array(n * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, o = ((H - 1 - y) * W + x) * 4; // la texture se lit du bas vers le haut
    const a = al[i], twist = .5 + .5 * Math.sin((x + y) * tw);
    tBump[o] = Math.min(255, (hgt[i] * .65 + a * twist * .35) * 255);
    tBump[o + 1] = a * 255; tBump[o + 2] = Bd ? Math.min(255, Bd[i] * 5 * 255) : 255; tBump[o + 3] = 255;
    let m = (rf(x, y) - .5) * 3.2 + .55; m = m < 0 ? 0 : m > 1 ? 1 : m;
    const shade = .62 + .38 * a; // le fil s'assombrit sur ses bords
    tCol[o] = (150 + 62 * m) * shade; tCol[o + 1] = (104 + 60 * m) * shade; tCol[o + 2] = (44 + 46 * m) * shade; tCol[o + 3] = 255;
    tRough[o + 1] = Math.min(255, (.36 + .36 * (1 - m) + (1 - a) * .2) * 255); tRough[o + 3] = 255;
    tHalo[o + 1] = Math.min(255, halo[i] * 1.6 * 255); tHalo[o + 2] = Bh ? Math.min(255, Bh[i] * 6 * 255) : 255; tHalo[o + 3] = 255;
  }
  return { bump: dataTex(tBump, W, H), color: dataTex(tCol, W, H, true), rough: dataTex(tRough, W, H), halo: dataTex(tHalo, W, H) };
}

/* Le dessin de la façade se révèle case par case : tant qu'un tiroir n'a pas été ouvert,
   seul son liseré est brodé ; à la fermeture, le reste se brode depuis le ruban. */
const REVEAL_DECL = `
uniform vec4 uBox; uniform vec2 uSize, uOrigin; uniform float uReveal;
float rvH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rvN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(rvH(i), rvH(i + vec2(1, 0)), f.x), mix(rvH(i + vec2(0, 1)), rvH(i + vec2(1, 1)), f.x), f.y); }`;
const REVEAL_MAIN = `
{
  vec2 rl = (vAlphaMapUv - uBox.xy) / (uBox.zw - uBox.xy), rm = rl * uSize;
  float keep = clamp(texture2D(alphaMap, vAlphaMapUv).b, 0., 1.); // les liserés, brodés dès le départ
  float dist = length((rl - uOrigin) * uSize) / length(uSize);
  float nz = rvN(rm / 22.) * .6 + rvN(rm / 7.) * .4;
  float R = uReveal * 1.45;
  float shown = uReveal >= 1. ? 1. : 1. - smoothstep(R - .12, R, dist + nz * .3);
  diffuseColor.a *= max(keep, shown);
}`;
function revealable(mat, { box, size, origin, reveal, invert = false }) {
  const m = mat.clone();
  const u = { uBox: { value: new THREE.Vector4(...box) }, uSize: { value: new THREE.Vector2(...size) }, uOrigin: { value: new THREE.Vector2(...origin) }, uReveal: reveal };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    // invert : ce qui disparaît à mesure que le dessin se révèle (l'imprimé de la grande case)
    const main = invert ? REVEAL_MAIN.replace('diffuseColor.a *= max(keep, shown);', 'diffuseColor.a *= 1. - shown;') : REVEAL_MAIN;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + REVEAL_DECL).replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\n' + main);
  };
  m.customProgramCacheKey = () => 'reveal-' + mat.type + (invert ? '-inv' : '');
  return m;
}

/* Velours : le poil n'est jamais égal, il se tasse par endroits (motif sans couture) */
function makeCrush() {
  const S = 512, d = new Uint8Array(S * S * 4), n = valueNoise(77, 64), n2 = valueNoise(91, 64);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S * 8, v = y / S * 8;
    let c = fbm(n, u, v * 2, 4) * .65 + fbm(n2, u * 2, v * 2, 3) * .35;
    c = Math.min(1, Math.max(0, (c - .5) * 2.6 + .5));
    const o = (y * S + x) * 4, g = (.8 + .2 * c) * 255;
    d[o] = d[o + 1] = d[o + 2] = g; d[o + 3] = (.55 + .45 * (1 - c)) * 255;
  }
  return dataTex(d, S, S);
}

function textTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.anisotropy = ANISO; return t;
}
// Reflet doré qui passe sur le ruban d'un tiroir oublié
const glintTex = textTex(4, 128, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#000'); g.addColorStop(.38, '#000'); g.addColorStop(.5, '#fff'); g.addColorStop(.62, '#000'); g.addColorStop(1, '#000');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
});
glintTex.wrapS = glintTex.wrapT = THREE.ClampToEdgeWrapping;

const numberTex = n => textTex(256, 256, (x, w, h) => {
  x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `${n > 9 ? 150 : 170}px "Abril Fatface"`; x.fillText(String(n), w / 2, h / 2 + 10);
});
const stitchTex = () => textTex(256, 256, (x, w, h) => {
  x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
  x.strokeStyle = '#fff'; x.lineWidth = 5; x.setLineDash([13, 9]); x.lineCap = 'round';
  x.beginPath(); x.moveTo(22, 0); x.lineTo(22, h); x.moveTo(w - 22, 0); x.lineTo(w - 22, h); x.stroke();
});
// La carte du tiroir : c'est elle qu'on lit, en gros plan (photo, date et petit mot)
function cardTex(L) {
  // Définition de la carte : plus fine sur ordinateur quand elle porte une photo (sur téléphone, 1,6 suffit à l'écran et ménage la mémoire)
  const iso = isoOf(L.n), c = CONTENT[L.n] || {}, K = c.photo && HQ ? 2.2 : 1.6, w = 720, h = 800, ph = (w - 60) * .72;
  let photo = null;
  const paint = x => {
    x.setTransform(K, 0, 0, K, 0, 0); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.fillStyle = '#f6eedd'; x.fillRect(0, 0, w, h);
    if (photo) {
      // Cadrage : la photo remplit son cadre ; focus [x, y] (0 à 1) est le point de la photo mis au centre.
      // fit: 'contain' montre la photo entière (zoom pour la rogner un peu), sur un fond flou tiré d'elle-même.
      const fw = w - 60, [fx, fy] = c.focus || [.5, .5];
      const along = (fsz, psz, f) => (psz > fsz ? Math.min(0, Math.max(fsz - psz, fsz / 2 - f * psz)) : (fsz - psz) / 2);
      const draw = s => { const pw = photo.width * s, phh = photo.height * s; x.drawImage(photo, 30 + along(fw, pw, fx), 30 + along(ph, phh, fy), pw, phh); };
      const cover = Math.max(fw / photo.width, ph / photo.height);
      x.save(); x.beginPath(); x.rect(30, 30, fw, ph); x.clip();
      if (c.fit === 'contain') {
        const tiny = document.createElement('canvas'); // flou sans filtre (Safari) : réduite à 24 px puis agrandie
        tiny.width = 24; tiny.height = Math.max(1, Math.round(24 * photo.height / photo.width));
        tiny.getContext('2d').drawImage(photo, 0, 0, tiny.width, tiny.height);
        const bs = Math.max(fw / tiny.width, ph / tiny.height), bw = tiny.width * bs, bh = tiny.height * bs;
        x.drawImage(tiny, 30 + (fw - bw) / 2, 30 + (ph - bh) / 2, bw, bh);
        x.fillStyle = 'rgba(19,40,94,.22)'; x.fillRect(30, 30, fw, ph);
        x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = 22;
        draw(Math.min(fw / photo.width, ph / photo.height) * (c.zoom || 1));
      } else draw(cover * (c.zoom || 1));
      x.restore();
    } else {
      const g = x.createLinearGradient(30, 30, w - 30, 560); g.addColorStop(0, '#c9d4ea'); g.addColorStop(.55, '#e9dccf'); g.addColorStop(1, '#b9c8de');
      x.fillStyle = g; x.fillRect(30, 30, w - 60, ph);
      x.fillStyle = '#13285e'; x.textAlign = 'center'; x.font = 'italic 500 34px "Cormorant Garamond"'; x.fillText('ta photo', w / 2, 30 + ph / 2 + 10);
    }
    x.textAlign = 'left'; x.fillStyle = '#13285e'; x.font = '84px "Abril Fatface"'; x.fillText(String(L.n), 40, 610);
    const nw = x.measureText(String(L.n)).width;
    x.fillStyle = '#8a6a2c'; x.font = '600 28px "Cormorant Garamond"';
    x.fillText(fmt(iso, { weekday: 'long' }).toUpperCase() + ' · ' + fmt(iso, { month: 'long' }).toUpperCase(), 40 + nw + 18, 600);
    // le petit mot, sur deux ou trois lignes
    const msg = c.message || 'Ton petit mot ici.';
    for (const size of [44, 38, 32, 27]) {
      x.font = `600 ${size}px "Dancing Script"`;
      const lines = []; let line = '';
      for (const word of msg.split(/\s+/)) { const t = line ? line + ' ' + word : word; if (x.measureText(t).width > w - 80 && line) { lines.push(line); line = word; } else line = t; }
      lines.push(line);
      const lh = size * 1.18;
      if (lines.length * lh <= h - 650 || size === 27) { x.fillStyle = '#13285e'; lines.forEach((l, i) => x.fillText(l, 40, 668 + i * lh)); break; }
    }
  };
  const t = textTex(w * K, h * K, paint);
  t.colorSpace = THREE.SRGBColorSpace;
  if (c.photo) { const img = new Image(); img.onload = () => { photo = img; paint(t.image.getContext('2d')); t.needsUpdate = true; }; img.src = c.photo; }
  return t;
}

// Bois de bout des rondins : cernes irréguliers, bois de printemps creusé par les intempéries,
// cœur plus foncé, fentes de séchage, traits de scie et liseré d'écorce
function makeEndGrain(seed) {
  const S = HQ ? 512 : 384, n = S * S, r = rng(seed), nA = valueNoise(seed + 1), nB = valueNoise(seed + 2), nC = valueNoise(seed + 3);
  const cx = .5 + (r() - .5) * .14, cy = .5 + (r() - .5) * .14, rings = 8 + r() * 5;
  const cracks = Array.from({ length: 1 + Math.floor(r() * 3) }, () => ({ a: r() * Math.PI * 2, w: .012 + r() * .02, r0: .05 + r() * .25 }));
  const saw = r() * Math.PI, gray = .38 + r() * .22;
  const col = new Uint8Array(n * 4), bump = new Uint8Array(n * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, dx = u - cx, dy = v - cy, rr = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const rim = Math.hypot(u - .5, v - .5) * 2;                      // 1 au bord du disque
    const warp = (fbm(nA, Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 9, 3) - .5) * .9 + (fbm(nB, u * 20, v * 20, 2) - .5) * .25;
    const q = rr * 2 * rings + warp, ring = q - Math.floor(q);
    const late = ring > .72 ? Math.min(1, (ring - .72) / .16) * (ring > .93 ? (1 - ring) / .07 : 1) : 0;
    const heart = Math.max(0, 1 - rr / .3);
    let R0 = 150 - 26 * heart, G0 = 108 - 26 * heart, B0 = 70 - 20 * heart;
    R0 -= late * 38; G0 -= late * 32; B0 -= late * 24;
    let h = .55 + late * .35;
    // traits de scie, très fins et parallèles
    const sv = Math.sin((u * Math.cos(saw) + v * Math.sin(saw)) * 340 + fbm(nC, u * 6, v * 6, 2) * 8);
    h += sv * .05; R0 += sv * 5; G0 += sv * 5; B0 += sv * 4;
    // salissures et grisaillement du bois resté dehors
    const dirt = fbm(nC, u * 9 + 4, v * 9 + 4, 4);
    const k = gray * (.5 + dirt), L = (R0 * .3 + G0 * .59 + B0 * .11);
    R0 = R0 * (1 - k) + L * .92 * k; G0 = G0 * (1 - k) + L * .92 * k; B0 = B0 * (1 - k) + L * .95 * k;
    const dk = (.6 + dirt * .45) * (1 - .25 * Math.min(1, rim * rim)); R0 *= dk; G0 *= dk; B0 *= dk;
    // fentes de séchage : du cœur vers l'écorce, plus larges au bord
    for (const c of cracks) {
      let da = a - c.a; da = Math.atan2(Math.sin(da), Math.cos(da));
      const wob = (fbm(nB, rr * 30 + c.a, c.a * 7, 2) - .5) * .05;
      const w = c.w * Math.max(0, (rr - c.r0) / (.45 - c.r0));
      if (rr > c.r0 && Math.abs(da + wob / Math.max(rr, .05)) * rr < w * .5) { R0 *= .25; G0 *= .22; B0 *= .2; h = 0; }
    }
    // cambium clair puis écorce sombre et rugueuse
    const barkIn = .86 + (fbm(nA, Math.cos(a) * 6 + 3, Math.sin(a) * 6 + 3, 3) - .5) * .1;
    if (rim > barkIn - .025 && rim <= barkIn) { R0 = R0 * .6 + 150 * .4; G0 = G0 * .6 + 112 * .4; B0 = B0 * .6 + 70 * .4; }
    if (rim > barkIn) {
      const bn = fbm(nB, u * 60, v * 60, 3);
      R0 = 52 + bn * 40; G0 = 36 + bn * 28; B0 = 26 + bn * 20; h = .3 + bn * .6;
    }
    const o = ((S - 1 - y) * S + x) * 4;
    col[o] = Math.max(0, Math.min(255, R0)); col[o + 1] = Math.max(0, Math.min(255, G0)); col[o + 2] = Math.max(0, Math.min(255, B0)); col[o + 3] = 255;
    bump[o] = bump[o + 1] = bump[o + 2] = Math.max(0, Math.min(255, h * 255)); bump[o + 3] = 255;
  }
  return { map: dataTex(col, S, S, true), bump: dataTex(bump, S, S) };
}

/* Planche de sapin restée dehors : fil du bois qui ondule, cernes plus durs en relief (le bois tendre
   s'use au vent), nœuds autour desquels le fil se courbe, fentes de séchage, taches et grisaillement.
   Motif sans couture dans les deux sens ; il représente PLANK_L × PLANK_W mètres, le fil suit la longueur. */
const PLANK_L = 1.6, PLANK_W = .4;
function pNoise(seed, px, py) { // bruit périodique (px cellules en x, py en y)
  const g = new Float32Array(px * py), r = rng(seed);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const wrap = (a, p) => ((a % p) + p) % p;
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const i0 = wrap(xi, px), j0 = wrap(yi, py), i1 = (i0 + 1) % px, j1 = (j0 + 1) % py;
    const a = g[j0 * px + i0], b = g[j0 * px + i1], c = g[j1 * px + i0], d = g[j1 * px + i1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
function makePlank(seed) {
  const TW = HQ ? 2048 : 1024, TH = TW / 4, n = TW * TH, r = rng(seed);
  const nW = pNoise(seed + 1, 3, 6), nF = pNoise(seed + 2, 6, 384), nG = pNoise(seed + 3, 24, 1024), nC = pNoise(seed + 4, 8, 4), nR = pNoise(seed + 5, 12, 6), nS = pNoise(seed + 6, 4, 96);
  const warp = field(TW, TH, 8, (x, y) => fbm(nW, x / TW * 3, y / TH * 6, 3) - .5);
  const blot = field(TW, TH, 8, (x, y) => fbm(nC, x / TW * 8, y / TH * 4, 3));
  const wide = field(TW, TH, 8, (x, y) => fbm(nR, x / TW * 12, y / TH * 6, 2));
  const RINGS = 34;
  // nœuds (en mètres) : le fil s'enroule autour, cœur sombre et fendu
  const knots = Array.from({ length: 3 }, () => ({ u: r(), v: .1 + r() * .8, rad: .006 + r() * .009, s: 3 + r() * 4 }));
  // fentes de séchage le long du fil
  const checks = Array.from({ length: 5 }, () => ({ u: r(), v: r(), len: .08 + r() * .3, w: .00035 + r() * .0005, ph: r() * 9 }));
  const col = new Uint8Array(n * 4), bump = new Uint8Array(n * 4), rough = new Uint8Array(n * 4);
  const wrapD = d => d - Math.round(d);
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const u = x / TW, v = y / TH;
    let q = v * RINGS + warp(x, y) * 7 + Math.sin(u * Math.PI * 4 + v * Math.PI * 2) * .6;
    let knot = 9;
    for (const k of knots) {
      const du = wrapD(u - k.u) * PLANK_L, dv = wrapD(v - k.v) * PLANK_W;
      const d = Math.hypot(du / 1.7, dv) / k.rad;
      q += k.s * Math.exp(-d * d * .18);
      knot = Math.min(knot, d);
    }
    const ring = q - Math.floor(q), w = .52 + wide(x, y) * .26;
    const late = ring > w ? Math.min(1, (ring - w) / .1) * (ring > .96 ? (1 - ring) / .04 : 1) : 0;
    const fib = fbm(nF, u * 6, v * 384, 2), grain = nG(u * 24, v * 1024);
    const b = blot(x, y);
    let R0 = 158 - late * 66, G0 = 116 - late * 50, B0 = 80 - late * 34;
    // traits de scie en travers, longues traînées sombres le long du fil
    const saw = .5 + .5 * Math.sin((u * 56 + warp(x, y) * .6) * Math.PI * 2);
    const streak = Math.max(0, nS(u * 4, v * 96) - .62) * 1.6;
    const f = (.76 + fib * .36 + (grain - .5) * .2) * (1 - streak * .5) * (.97 + saw * .05);
    R0 *= f; G0 *= f; B0 *= f;
    // taches et grisaillement par plaques
    const dk = .78 + b * .38; R0 *= dk; G0 *= dk; B0 *= dk;
    const gr = .18 + Math.max(0, (b - .5) * 1.1), L = R0 * .3 + G0 * .59 + B0 * .11;
    R0 += (L * .95 - R0) * gr; G0 += (L * .93 - G0) * gr; B0 += (L * .92 - B0) * gr;
    let h = .45 + late * .34 + (fib - .5) * .22 + (grain - .5) * .12 + (saw - .5) * .07 - streak * .08;
    let ro = .8 + (1 - late) * .12 + (b - .5) * .1;
    // nœud
    if (knot < 1.15) {
      const t = Math.max(0, 1 - knot), edge = knot > .82 ? 1 : 0;
      const kr = Math.sin(knot * 26) * .5 + .5;
      R0 = R0 * (1 - t * .9) + (86 - kr * 22) * t * .9 - edge * 30; G0 = G0 * (1 - t * .9) + (50 - kr * 14) * t * .9 - edge * 20; B0 = B0 * (1 - t * .9) + (28 - kr * 8) * t * .9 - edge * 12;
      h = h * (1 - t) + (.62 + kr * .1) * t; ro -= t * .15;
    }
    // fentes
    for (const c of checks) {
      const du = wrapD(u - c.u) * PLANK_L;
      if (du < 0 || du > c.len) continue;
      const taper = Math.sin(du / c.len * Math.PI);
      const dv = Math.abs(wrapD(v - c.v) * PLANK_W + Math.sin(du * 40 + c.ph) * .0008);
      if (dv < c.w * taper) { R0 *= .2; G0 *= .18; B0 *= .16; h = .05; }
      else if (dv < c.w * taper * 3) { const e = 1 - (dv - c.w * taper) / (c.w * taper * 2); R0 *= 1 - e * .35; G0 *= 1 - e * .35; B0 *= 1 - e * .35; }
    }
    const o = (y * TW + x) * 4;
    col[o] = Math.max(0, Math.min(255, R0)); col[o + 1] = Math.max(0, Math.min(255, G0)); col[o + 2] = Math.max(0, Math.min(255, B0)); col[o + 3] = 255;
    bump[o] = bump[o + 1] = bump[o + 2] = Math.max(0, Math.min(255, h * 255)); bump[o + 3] = 255;
    rough[o + 1] = Math.max(0, Math.min(255, ro * 255)); rough[o + 3] = 255;
  }
  return { map: dataTex(col, TW, TH, true), bump: dataTex(bump, TW, TH), rough: dataTex(rough, TW, TH) };
}
// Échange u et v : le fil du bois suit alors la hauteur (planches verticales)
function swapUV(g) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i)); return g; }

/* Neige posée : une boîte arrondie très subdivisée, puis modelée. Épaisseur inégale (vent, petites bosses),
   corniche qui déborde à l'avant et retombe, bord qui s'enroule à l'égout. x suit la pente, z la profondeur. */
function snowPillow(L, T, D, seed, { curl = true, bend = 0 } = {}) {
  const st = HQ ? .008 : .014;
  const g = new THREE.BoxGeometry(L, T, D, Math.max(8, Math.round(L / st)), 6, Math.max(8, Math.round(D / (st * 1.5))));
  const P = g.attributes.position, n0 = valueNoise(seed), n1 = valueNoise(seed + 7), rr = T * .48;
  const hx = L / 2 - rr, hy = T / 2 - rr, hz = D / 2 - rr, v = new THREE.Vector3(), c = new THREE.Vector3();
  const cl = (a, m) => Math.max(-m, Math.min(m, a)), sm = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    c.set(cl(v.x, hx), cl(v.y, hy), cl(v.z, hz));
    v.sub(c); if (v.lengthSq() > 1e-14) v.setLength(rr); v.add(c);
    const top = sm((v.y + T / 2) / T), u = (v.x + L / 2) / L;
    const k = .72 + .34 * sm(u * 4) + (fbm(n0, v.x * 8 + 20, v.z * 8 + 20, 4) - .5) * .75;
    v.y = -T / 2 + (v.y + T / 2) * k + (fbm(n1, v.x * 50 + 5, v.z * 50 + 5, 3) - .5) * .004 * top;
    const f = sm((v.z - (D / 2 - .06)) / .06); // corniche à l'avant
    v.z += f * .016 * top * (.5 + fbm(n1, v.x * 7 + 3, 3, 2));
    v.y -= f * f * .016 * (.4 + fbm(n0, v.x * 11 + 9, 5, 2));
    if (curl) { const e = sm((u - .9) / .1); v.y -= e * e * .045 * (.6 + fbm(n1, 2, v.z * 6 + 4, 2) * .8); v.x += e * .008; }
    v.y -= Math.abs(v.x) * bend; // plié en deux pour chevaucher le faîtage
    P.setXYZ(i, v.x, v.y, v.z);
  }
  // normales lissées par-dessus les arêtes de la boîte ; texture projetée par-dessus
  g.computeVertexNormals();
  const N = g.attributes.normal, acc = new Map();
  const key = i => `${Math.round(P.getX(i) * 1e5)},${Math.round(P.getY(i) * 1e5)},${Math.round(P.getZ(i) * 1e5)}`;
  for (let i = 0; i < P.count; i++) { const kk = key(i), a = acc.get(kk) || [0, 0, 0]; a[0] += N.getX(i); a[1] += N.getY(i); a[2] += N.getZ(i); acc.set(kk, a); }
  for (let i = 0; i < P.count; i++) { const a = acc.get(key(i)), l = Math.hypot(a[0], a[1], a[2]) || 1; N.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); }
  // texture projetée selon l'orientation : de face pour la tranche, de dessus pour le reste
  const UV = g.attributes.uv; for (let i = 0; i < P.count; i++) UV.setXY(i, P.getX(i) * 5, (Math.abs(N.getZ(i)) > Math.abs(N.getY(i)) ? P.getY(i) : P.getZ(i)) * 5);
  return g;
}

// Polygone aux coins arrondis (Shape ou Path)
function roundedShape(pts, r, shape = new THREE.Shape()) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const da = Math.hypot(a[0] - p[0], a[1] - p[1]), db = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ra = Math.min(r, da / 2), rb = Math.min(r, db / 2);
    const p1 = [p[0] + (a[0] - p[0]) / da * ra, p[1] + (a[1] - p[1]) / da * ra];
    const p2 = [p[0] + (b[0] - p[0]) / db * rb, p[1] + (b[1] - p[1]) / db * rb];
    i ? shape.lineTo(p1[0], p1[1]) : shape.moveTo(p1[0], p1[1]);
    shape.quadraticCurveTo(p[0], p[1], p2[0], p2[1]);
  }
  shape.closePath();
  return shape;
}
// Triangle de la grande case, rentré de d, base à l'ordonnée oy
const gableTri = (d, oy = 0) => { const hw = (GABLE.H - d) / TP - d / SP; return [[-hw, oy + d], [hw, oy + d], [0, oy + GABLE.H - d / CP]]; };

// Lambrequin : planche découpée à la scie à chantourner qui pend sous la rive du toit.
// Languettes longues et courtes en alternance, pointe en accolade ; un cœur ajouré dans les longues,
// une goutte dans les courtes. Rien n'est tout à fait régulier : chaque languette a été coupée à la main.
function lambrequinShape(L, seed = 1) {
  const s = new THREE.Shape(), r = rng(seed), lw = .052, g = .0055, n = Math.floor(L / lw), off = (L - n * lw) / 2, top = -.015;
  s.moveTo(0, 0); s.lineTo(L, 0); s.lineTo(L, top); s.lineTo(off + n * lw - g / 2, top);
  for (let i = n - 1; i >= 0; i--) {
    const x0 = off + i * lw, long = i % 2 === 0, j = () => (r() - .5) * .0012;
    const m = x0 + lw / 2 + j(), hw = (lw - g) / 2, D = (long ? .06 : .042) * (1 + (r() - .5) * .05);
    // flanc droit, épaule, accolade jusqu'à la pointe, puis le flanc gauche en miroir
    s.lineTo(m + hw, -D * .4 + j());
    s.bezierCurveTo(m + hw * 1.04, -D * .56, m + hw * .9, -D * .66, m + hw * .5, -D * .72);
    s.bezierCurveTo(m + hw * .16, -D * .78, m + hw * .1, -D * .9, m, -D);
    s.bezierCurveTo(m - hw * .1, -D * .9, m - hw * .16, -D * .78, m - hw * .5, -D * .72);
    s.bezierCurveTo(m - hw * .9, -D * .66, m - hw * 1.04, -D * .56, m - hw, -D * .4 + j());
    s.lineTo(m - hw, top);
    // fente arrondie entre deux languettes
    if (i > 0) s.absarc(x0, top, g / 2, 0, Math.PI, false);
    const h = new THREE.Path();
    if (long) { // cœur
      const cy = -D * .44, z = .0128 * (1 + (r() - .5) * .08);
      h.moveTo(m, cy - z * .55);
      h.bezierCurveTo(m - z * .12, cy - z * .32, m - z * .56, cy - z * .06, m - z * .5, cy + z * .22);
      h.bezierCurveTo(m - z * .44, cy + z * .52, m - z * .06, cy + z * .56, m, cy + z * .26);
      h.bezierCurveTo(m + z * .06, cy + z * .56, m + z * .44, cy + z * .52, m + z * .5, cy + z * .22);
      h.bezierCurveTo(m + z * .56, cy - z * .06, m + z * .12, cy - z * .32, m, cy - z * .55);
    } else { // goutte
      const cy = -D * .46, z = .0048;
      h.moveTo(m, cy + z * 1.5);
      h.bezierCurveTo(m + z * .4, cy + z * .6, m + z, cy + z * .2, m + z, cy - z * .35);
      h.bezierCurveTo(m + z, cy - z * .95, m - z, cy - z * .95, m - z, cy - z * .35);
      h.bezierCurveTo(m - z, cy + z * .2, m - z * .4, cy + z * .6, m, cy + z * 1.5);
    }
    s.holes.push(h);
  }
  s.lineTo(0, top); s.closePath();
  return s;
}

// Le chalet : rondins croisés aux angles, pignon, toit enneigé, lambrequins et étoile de faîtage
function buildChalet(face, { plank, goldSolid, rep, barkD, barkN, barkR, barkH, dark, snowMat }) {
  const add = (m, parent = face) => { m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  let seed = 11; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;

  // rondins : écorce de pin en relief, bouts sciés
  const endMats = [3, 17, 29, 41].map(k => { const e = makeEndGrain(k); return new THREE.MeshStandardMaterial({ map: e.map, bumpMap: e.bump, bumpScale: 2.2, roughness: .9 }); });
  const logMat = (len, r) => {
    const u = 2, v = Math.max(1, len / (Math.PI * r)), ox = rnd(), oy = rnd(); // deux tours de texture par rondin : pas de couture
    const m = new THREE.MeshStandardMaterial({
      map: rep(barkD, u, v, 0, ox, oy), color: new THREE.Color(0xcbb7a6).offsetHSL((rnd() - .5) * .02, (rnd() - .5) * .1, (rnd() - .5) * .06),
      normalMap: rep(barkN, u, v, 0, ox, oy), normalScale: new THREE.Vector2(1.5, 1.5), roughnessMap: rep(barkR, u, v, 0, ox, oy), roughness: 1,
    });
    if (HQ) { m.displacementMap = rep(barkH, u, v, 0, ox, oy); m.displacementScale = .0075; m.displacementBias = -.0058; }
    return m;
  };
  const log = (axis, len, r, x, y, z) => {
    const g = new THREE.CylinderGeometry(r, r, len, HQ ? 112 : 48, HQ ? Math.max(2, Math.round(len * 110)) : 1);
    g.rotateY(rnd() * Math.PI * 2);
    if (axis === 'x') g.rotateZ(Math.PI / 2); else g.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(g, [logMat(len, r), endMats[Math.floor(rnd() * 4)], endMats[Math.floor(rnd() * 4)]]);
    m.position.set(x, y, z); return add(m);
  };
  const N = 10;
  for (let k = 0; k <= N; k++) {
    const y = LOG_Y0 - k * LOG_STEP;
    if (k === 0 || k === N) log('x', 2 * STUB_X + (rnd() - .5) * .03, LOG_R * (.98 + rnd() * .04), (rnd() - .5) * .012, y, 0);
    else for (const sg of [-1, 1]) {
      const x1 = .486, x2 = STUB_X + (rnd() - .5) * .04;
      log('x', x2 - x1, LOG_R * (.95 + rnd() * .06), sg * (x1 + x2) / 2, y, 0);
    }
    if (k < N) for (const sg of [-1, 1]) log('z', .42 + rnd() * .025, .044 + rnd() * .0045, sg * COL_X, y - LOG_STEP / 2, -.13);
  }
  const back = new THREE.MeshStandardMaterial({ color: 0x1a0f08, roughness: .9 });
  [-1, 1].forEach(sg => { const m = add(new THREE.Mesh(new THREE.BoxGeometry(.13, 1.07, .3), back)); m.position.set(sg * .545, 0, -.19); });

  // pignon en planches, percé pour la grande case
  const ws = new THREE.Shape();
  ws.moveTo(-STUB_X, WALL_TOP - .012); ws.lineTo(STUB_X, WALL_TOP - .012); ws.lineTo(STUB_X, ROOF_U - STUB_X * TP + .02);
  ws.lineTo(0, ROOF_U + .02); ws.lineTo(-STUB_X, ROOF_U - STUB_X * TP + .02); ws.closePath();
  ws.holes.push(roundedShape(gableTri(-.004, GABLE.base), .014, new THREE.Path()));
  const wg = new THREE.ExtrudeGeometry(ws, { depth: .03, bevelEnabled: false }); wg.translate(0, 0, -.034);
  add(new THREE.Mesh(swapUV(wg), plank(1, 1, .72)));
  // couvre-joints verticaux
  for (let x = -.6; x <= .601; x += .1) {
    const ytop = ROOF_U - Math.abs(x) * TP + .01, ybot = WALL_TOP - .012;
    const caseTop = GABLE.base + GABLE.H - Math.abs(x) * TP + .01;
    const segs = Math.abs(x) < GABLE.hb + .01 ? [[Math.max(ybot, caseTop), ytop]] : [[ybot, ytop]];
    segs.forEach(([a, b]) => { if (b - a > .02) { const m = add(new THREE.Mesh(swapUV(new RoundedBoxGeometry(.018, b - a, .008, 2, .003)), plank(b - a, .018, .8))); m.position.set(x, (a + b) / 2, 0); } });
  }
  const gc = new THREE.Mesh(new THREE.ShapeGeometry(roundedShape(gableTri(-.004, GABLE.base), .014)), dark); gc.position.z = -.31; face.add(gc);

  // toit : planche de rive, rang de bardeaux, épaisse couche de neige qui déborde, glaçons à l'égout.
  // Chaque versant a sa propre neige et ses propres glaçons : pas de symétrie parfaite.
  const at = (s, h) => [CP * s + SP * h, ROOF_U - SP * s + CP * h];
  const Lr = EAVE_X / CP, EXT = .2, SH = .011, SN = .085; // SH : bardeaux, SN : neige
  const shingleMat = plank(.07, .5);
  const iceMat = new THREE.MeshPhysicalMaterial({ color: 0xdce9f7, roughness: .05, clearcoat: 1, clearcoatRoughness: .04, transparent: true, opacity: .62, ior: 1.31, side: THREE.DoubleSide, depthWrite: false });
  const buildSide = (sg, seed) => {
    const side = new THREE.Group(), r = rng(seed);
    const bl = Lr + EXT, [bx, by] = at((Lr - EXT) / 2, BT / 2);
    // planche de rive épaisse, arêtes à peine adoucies, et une baguette posée sur son chant qui fait goutte d'eau
    const board = add(new THREE.Mesh(new RoundedBoxGeometry(bl, BT, .05, 2, .003), plank(bl, BT)), side);
    board.position.set(bx, by, .06); board.rotation.z = -PITCH;
    const [tx, ty] = at((Lr - EXT) / 2, BT - .007);
    const trim = add(new THREE.Mesh(new RoundedBoxGeometry(bl + .004, .022, .022, 2, .004), plank(bl, .022, .9)), side);
    trim.position.set(tx, ty, .085); trim.rotation.z = -PITCH;
    // chevilles de bois qui tiennent la planche
    const pegMat = new THREE.MeshStandardMaterial({ color: 0x2e1c10, roughness: .85 }), pegGeo = new THREE.CylinderGeometry(.0034, .0036, .004, 14);
    for (let s = .07; s < Lr - .02; s += .2 + r() * .03) {
      const [px, py] = at(s, BT * .4);
      const pg = new THREE.Mesh(pegGeo, pegMat); pg.rotation.x = Math.PI / 2; pg.position.set(px, py, .0855); side.add(pg);
    }
    const [sx, sy] = at((Lr - .06) / 2, BT * .45);
    const slab = add(new THREE.Mesh(new THREE.BoxGeometry(Lr + .06, BT * .8, .5), plank(Lr, .5, .7)), side); slab.position.set(sx, sy, -.215); slab.rotation.z = -PITCH;

    // bardeaux de bois : chaque rang recouvre le suivant, leurs bouts dessinent des dents sous la neige
    const nS = Math.ceil((Lr + .01) / .026);
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(.07, .0045, 1), shingleMat, nS);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), col = new THREE.Color();
    for (let i = 0; i < nS; i++) {
      const sp = .03 + i * .026, dz = .5 + (r() - .5) * .02;
      const [x, y] = at(sp, BT + .0032 + r() * .0012);
      q.setFromEuler(new THREE.Euler(0, 0, -PITCH + .07 + (r() - .5) * .03));
      pos.set(x, y, .09 + (r() - .5) * .006 - dz / 2); scl.set(1 + (r() - .5) * .2, 1, dz);
      inst.setMatrixAt(i, m4.compose(pos, q, scl));
      inst.setColorAt(i, col.setHSL(.07 + (r() - .5) * .025, .18 + r() * .1, .5 + r() * .18));
    }
    inst.castShadow = inst.receiveShadow = true; side.add(inst);

    // la neige : du faîtage jusqu'un peu au-delà de l'égout, où elle s'enroule
    const SL = Lr + .07, s0 = .004;
    const snow = add(new THREE.Mesh(snowPillow(SL, SN, .6, seed), snowMat), side);
    const [nx, ny] = at(s0 + SL / 2, BT + SH + SN / 2 - .003); snow.position.set(nx, ny, .098 - .3); snow.rotation.z = -PITCH;

    // glaçons pendus au bord de l'égout
    const [ex, ey] = at(Lr - .006, .002);
    for (let z = .078; z > -.4; z -= .016 + r() * .03) {
      if (r() < .3) continue;
      const len = .01 + Math.pow(r(), 1.7) * .075, r0 = .003 + r() * .0028, ph = r() * 9, pts = [];
      for (let k = 14; k >= 0; k--) { const t = k / 14; pts.push(new THREE.Vector2(Math.max(.00015, r0 * Math.pow(1 - t, 1.3) * (1 + .16 * Math.sin(t * len * 480 + ph))), -t * len)); }
      const ic = new THREE.Mesh(new THREE.LatheGeometry(pts, 10), iceMat);
      ic.position.set(ex + (r() - .5) * .006, ey + .003, z); ic.rotation.z = (r() - .5) * .08; ic.castShadow = true; side.add(ic);
    }

    const l0 = .05 / CP, l1 = (EAVE_X - .03) / CP;
    const lg = new THREE.ExtrudeGeometry(lambrequinShape(l1 - l0, seed), { depth: .011, bevelEnabled: true, bevelThickness: .0008, bevelSize: .0007, bevelSegments: 1, curveSegments: 12 });
    const lam = add(new THREE.Mesh(lg, plank(1, 1)), side);
    const [lx, ly] = at(l0, .004); lam.position.set(lx, ly, .062); lam.rotation.z = -PITCH;
    if (sg < 0) { side.scale.x = -1; side.position.z = -.004; }
    face.add(side);
  };
  buildSide(1, 501); buildSide(-1, 733);
  // bourrelet de neige sur le faîtage, là où les deux versants se rejoignent
  const ridge = add(new THREE.Mesh(snowPillow(.3, .066, .61, 917, { curl: false, bend: TP }), snowMat));
  ridge.position.set(0, ROOF_U + (BT + SH) / CP + .033 - .004, .1 - .305);

  // étoile dorée au faîtage
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .02 : .05; i ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  star.closePath();
  const sgeo = new THREE.ExtrudeGeometry(star, { depth: .008, bevelEnabled: true, bevelThickness: .005, bevelSize: .004, bevelSegments: 3 }); sgeo.center();
  const st = add(new THREE.Mesh(sgeo, goldSolid)); st.position.set(0, ROOF_U + (BT + SH + SN * .9) / CP + .065, .03);

  // neige au sol
  // congères au pied du chalet, plus hautes contre les angles
  const gy = LOG_Y0 - N * LOG_STEP - LOG_R + .004, sph = new THREE.SphereGeometry(1, 48, 24);
  [[-.76, .13, .024, .2], [-.62, .17, .05, .24], [-.4, .2, .03, .22], [-.13, .22, .022, .22], [.15, .2, .026, .22], [.42, .19, .032, .22], [.63, .17, .055, .25], [.77, .12, .026, .2]].forEach(([x, sx, sy, sz]) => {
    const m = add(new THREE.Mesh(sph, snowMat)); m.scale.set(sx, sy, sz); m.position.set(x, gy, .04);
  });
  const base = add(new THREE.Mesh(new RoundedBoxGeometry(1.74, .02, .6, 4, .009), snowMat)); base.position.set(0, gy - .006, -.04);
}

/* =========================================================
   Construction
   ========================================================= */
const drawers = [];
const pickables = [];
let foil;

async function build() {
  await Promise.all([document.fonts.load('80px "Abril Fatface"'), document.fonts.load('40px "Dancing Script"'), document.fonts.load('30px "Cormorant Garamond"')]).catch(() => {});
  const BK = HQ ? '2k' : '1k';
  const [hdr, velN, velR, snN, snR, walD, walN, walR, barkD, barkN, barkR, barkH] = await Promise.all([
    loadHDR(TEX + 'brown_photostudio_02_1k.hdr'),
    loadTex(TEX + 'velour_velvet_nor_gl_1k.jpg'), loadTex(TEX + 'velour_velvet_rough_1k.jpg'),
    loadTex(TEX + 'snow_02_nor_gl_1k.jpg'), loadTex(TEX + 'snow_02_rough_1k.jpg'),
    loadTex(TEX + 'american_walnut_veneer_diff_1k.jpg', true), loadTex(TEX + 'american_walnut_veneer_nor_gl_1k.jpg'), loadTex(TEX + 'american_walnut_veneer_rough_1k.jpg'),
    loadTex(TEX + `pine_bark_diff_${BK}.jpg`, true), loadTex(TEX + `pine_bark_nor_gl_${BK}.jpg`), loadTex(TEX + 'pine_bark_rough_1k.jpg'), loadTex(TEX + 'pine_bark_disp_1k.jpg'),
  ]);

  const R = rng(4242);

  // Lumière : nuit d'hiver, une lanterne chaude à gauche, la lune derrière
  const pmrem = new THREE.PMREMGenerator(renderer);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = .16;
  hdr.dispose(); pmrem.dispose();
  const lamp = new THREE.SpotLight(0xffc68a, 75, 0, .36, 1, 2);
  lamp.position.set(-1.7, 2.35, 2.6);
  lamp.target.position.set(-.05, .5, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(HQ ? 3072 : 2048, HQ ? 3072 : 2048);
  lamp.shadow.camera.near = 1.5; lamp.shadow.camera.far = 7;
  lamp.shadow.bias = -.00015; lamp.shadow.normalBias = .0025; lamp.shadow.radius = 3;
  scene.add(lamp, lamp.target);
  lamp.layers.enable(2);
  const moon = new THREE.DirectionalLight(0x9fb6ee, .6); moon.position.set(2.2, 3.2, -2.2); scene.add(moon);
  const fill = new THREE.DirectionalLight(0x6f86c4, .14); fill.position.set(1.6, .8, 2.6); scene.add(fill);
  moon.layers.enable(2); fill.layers.enable(2);

  // Matières
  const rep = (t, x, y, rot = 0, ox = 0, oy = 0) => { const c = t.clone(); c.repeat.set(x, y); c.rotation = rot; c.offset.set(ox, oy); c.needsUpdate = true; return c; };
  const crush = makeCrush();
  const VELVET_SHEEN = 0x4468c4;
  const VELVET = () => new THREE.Color(0x12306f).offsetHSL((R() - .5) * .012, 0, (R() - .5) * .02); // chaque pièce de velours a sa nuance
  const velvet = (w, h, color, sheen) => {
    const ox = R(), oy = R(), rot = (R() - .5) * .3, cm = rep(crush, w * 1.4, h * 1.4, rot, ox, oy);
    return new THREE.MeshPhysicalMaterial({
      color, map: cm, roughness: 1, roughnessMap: rep(velR, w * 5, h * 5, rot, ox, oy),
      normalMap: rep(velN, w * 5, h * 5, rot, ox, oy), normalScale: new THREE.Vector2(.55, .55),
      sheen: 1, sheenColor: new THREE.Color(sheen), sheenColorMap: cm, sheenRoughness: .42, sheenRoughnessMap: cm,
    });
  };
  // bois huilé, mat : un chalet n'est pas verni
  const wood = (w, h) => {
    const ox = R(), oy = R();
    return new THREE.MeshPhysicalMaterial({
      map: rep(walD, w * 1.6, h * 1.6, 0, ox, oy), color: 0x8f5a38,
      normalMap: rep(walN, w * 1.6, h * 1.6, 0, ox, oy), normalScale: new THREE.Vector2(.8, .8),
      roughnessMap: rep(walR, w * 1.6, h * 1.6, 0, ox, oy), roughness: .85, clearcoat: .12, clearcoatRoughness: .55,
    });
  };
  // planches du toit et du pignon : sapin brut, patiné, sans vernis. w × h : taille de la face en mètres
  // (pour une géométrie extrudée, dont les UV sont déjà en mètres, w = h = 1) ; k : plus ou moins foncé
  const PK = makePlank(613);
  const plank = (w, h, k = 1) => {
    const ox = R(), oy = R(), sx = w / PLANK_L, sy = h / PLANK_W;
    return new THREE.MeshStandardMaterial({
      map: rep(PK.map, sx, sy, 0, ox, oy), color: new THREE.Color(.66 * k, .58 * k, .52 * k),
      bumpMap: rep(PK.bump, sx, sy, 0, ox, oy), bumpScale: 3,
      roughnessMap: rep(PK.rough, sx, sy, 0, ox, oy), roughness: 1,
    });
  };
  const goldSolid = new THREE.MeshPhysicalMaterial({ color: 0xd2a253, metalness: 1, roughness: .45, roughnessMap: rep(crush, 2, 2) });
  const brass = new THREE.MeshPhysicalMaterial({ color: 0xc99a4e, metalness: 1, roughness: .55, roughnessMap: rep(crush, 3, 3) });
  foil = makeFoil(FW, FH, drawFoil, undefined, drawLiseres);
  const foilMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, map: foil.color, metalness: 1, roughness: 1, roughnessMap: foil.rough,
    alphaMap: foil.bump, bumpMap: foil.bump, bumpScale: 4.5,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  });
  const haloMat = new THREE.MeshBasicMaterial({ color: 0x01030c, alphaMap: foil.halo, transparent: true, opacity: .42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const ribbonMat = new THREE.MeshPhysicalMaterial({
    color: 0x8a1f33, map: rep(crush, 1, 3), roughness: 1, roughnessMap: rep(velR, .5, 1.5), normalMap: rep(velN, .5, 1.5), normalScale: new THREE.Vector2(.4, .4),
    sheen: 1, sheenColor: new THREE.Color(0xf08a9c), sheenRoughness: .35, side: THREE.DoubleSide,
  });
  const snowMat = new THREE.MeshPhysicalMaterial({
    color: 0xd3dae6, roughness: 1, roughnessMap: rep(snR, 3, 3), normalMap: rep(snN, 3, 3), normalScale: new THREE.Vector2(.7, .7),
    sheen: .35, sheenColor: new THREE.Color(0xcfe0ff), sheenRoughness: .7,
  });

  const face = new THREE.Group(); scene.add(face);

  // Fond sombre derrière les tiroirs, puis le chalet autour
  const dark = new THREE.MeshStandardMaterial({ color: 0x020409, roughness: 1 });
  const cavity = new THREE.Mesh(new THREE.PlaneGeometry(.98, .9), dark);
  cavity.position.z = -.34; face.add(cavity);
  buildChalet(face, { plank, goldSolid, rep, barkD, barkN, barkR, barkH, dark, snowMat });

  // ——— Dehors : sol enneigé qui ondule doucement, ciel de nuit et lumières lointaines
  const GROUND = LOG_Y0 - 10 * LOG_STEP - LOG_R + .007;
  const gg = new THREE.PlaneGeometry(80, 80, 240, 240); gg.rotateX(-Math.PI / 2);
  const gn = valueNoise(303), gp = gg.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), z = gp.getZ(i), r = Math.hypot(x, (z + .1) * 1.3);
    const k = Math.min(1, Math.max(0, (r - 1.2) / 1.8));
    gp.setY(i, (fbm(gn, x * .5 + 50, z * .5 + 50, 4) - .5) * .5 * k * k);
  }
  gg.computeVertexNormals();
  const groundMat = snowMat.clone();
  groundMat.normalMap = rep(snN, 26, 26); groundMat.roughnessMap = rep(snR, 26, 26);
  const ground = new THREE.Mesh(gg, groundMat); ground.position.y = GROUND; ground.receiveShadow = true; scene.add(ground);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uHorizon: { value: scene.fog.color.clone() } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uHorizon; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); gl_FragColor = vec4(mix(uHorizon, uHorizon * .45, smoothstep(0., .5, d.y)), 1.); }`,
  }));
  sky.renderOrder = -1; scene.add(sky);


  // Tiroirs
  // Ruban : boucle de velours qui sort d'une petite platine en laiton vissée
  const ribbonCurve = new THREE.CatmullRomCurve3([
    [.006, .0012], [-.02, .0016], [-.056, .0032], [-.07, .0075], [-.073, .0125], [-.066, .016], [-.04, .0135], [-.014, .0085], [.004, .0042],
  ].map(([y, z]) => new THREE.Vector3(0, y, z)), false, 'catmullrom', .5);
  const RW = .03;
  const ribbonGeo = seed => {
    const r = rng(seed), sway = (r() - .5) * .004, tilt = (r() - .5) * .08;
    const segs = 72, across = 10, pos = [], uv = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, p = ribbonCurve.getPointAt(t), hang = Math.sin(t * Math.PI);
      for (let j = 0; j <= across; j++) {
        const u = j / across, k = 2 * u - 1;
        const x = k * RW / 2 * (1 - .05 * hang) + sway * hang;
        pos.push(x, p.y + x * tilt * hang, p.z + (1 - k * k) * .0012 * hang);
        uv.push(u, t * 2.4);
      }
    }
    const row = across + 1;
    for (let i = 0; i < segs; i++) for (let j = 0; j < across; j++) {
      const a = i * row + j, b = a + 1, c2 = a + row, d = c2 + 1;
      idx.push(a, c2, b, b, c2, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const plateGeo = new RoundedBoxGeometry(.044, .015, .0035, 2, .0013);
  const screwGeo = new THREE.CylinderGeometry(.0019, .0021, .0012, 18);
  const slotGeo = new THREE.BoxGeometry(.0034, .0005, .0006);
  const slotMat = new THREE.MeshStandardMaterial({ color: 0x1a1208, roughness: .8 });
  let pullSeed = 100;
  const addPull = (inner, rib, T, n) => {
    const px = rib.position.x, py = rib.position.y + .006;
    const plate = new THREE.Mesh(plateGeo, brass); plate.castShadow = plate.receiveShadow = true;
    plate.position.set(px, py, T / 2 + .00175); inner.add(plate);
    [-.0155, .0155].forEach(sx => {
      const sc = new THREE.Mesh(screwGeo, brass); sc.rotation.x = Math.PI / 2; sc.position.set(px + sx, py, T / 2 + .0038); inner.add(sc);
      const sl = new THREE.Mesh(slotGeo, slotMat); sl.rotation.z = R() * Math.PI; sl.position.set(px + sx, py, T / 2 + .0042); inner.add(sl);
    });
    const ribMat = ribbonMat.clone(); ribMat.emissive.set(0xffcf7a); ribMat.emissiveIntensity = 0;
    const ribbon = new THREE.Mesh(ribbonGeo(pullSeed++), ribMat); ribbon.castShadow = ribbon.receiveShadow = true; rib.add(ribbon);
    const numMat = new THREE.MeshStandardMaterial({ color: 0xe0b462, metalness: 1, roughness: .35, alphaMap: numberTex(n), transparent: true, opacity: 0, depthWrite: false });
    const num = new THREE.Mesh(new THREE.PlaneGeometry(.027, .027), numMat); num.position.set(0, -.04, .0147); num.rotation.x = -.13; rib.add(num);
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(.065, .1), new THREE.MeshBasicMaterial()); hit.position.set(0, -.033, .03); hit.layers.set(1); rib.add(hit);
    return { ribbon, numMat, hit, ribMat };
  };

  LAYOUT.forEach(L => {
    const x0 = L.c * CW + GAP, y0 = L.r * RH + GAP, w = L.w * CW - 2 * GAP, h = L.h * RH - 2 * GAP;
    const fw = w / 1000, fh = h / 1000, T = .022;
    const g = new THREE.Group(); g.position.set((x0 + w / 2) / 1000 - .48, .44 - (y0 + h / 2) / 1000, 0); face.add(g);
    g.position.z = (R() - .5) * .0014; g.rotation.z = (R() - .5) * .0016; // aucun tiroir n'est parfaitement d'aplomb
    const inner = new THREE.Group(); g.add(inner);

    const front = new THREE.Mesh(new RoundedBoxGeometry(fw, fh, T, 4, .008), velvet(fw, fh, VELVET(), VELVET_SHEEN));
    front.castShadow = front.receiveShadow = true; inner.add(front);

    const pg = new THREE.PlaneGeometry(fw, fh), uv = pg.attributes.uv;
    const u0 = x0 / FW, u1 = (x0 + w) / FW, v0 = 1 - (y0 + h) / FH, v1 = 1 - y0 / FH;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    const reveal = { value: seen.has(L.n) ? 1 : 0 };
    const rv = { box: [u0, v0, u1, v1], size: [w, h], origin: [.5, 1 - 26 / h], reveal, band: L.special ? 26.5 : 18.5 };
    const haloMesh = new THREE.Mesh(pg, revealable(haloMat, rv)); haloMesh.position.z = T / 2 + .0002; inner.add(haloMesh);
    const foilMesh = new THREE.Mesh(pg, revealable(foilMat, rv)); foilMesh.position.z = T / 2 + .0005; foilMesh.receiveShadow = true; inner.add(foilMesh);

    // ruban
    const rib = new THREE.Group(); rib.position.set(0, fh / 2 - .026, T / 2); inner.add(rib);
    const { ribbon, numMat, hit, ribMat } = addPull(inner, rib, T, L.n);

    // caisson du tiroir (visible à l'ouverture)
    const Dp = .27, t = .008, bw = fw - .026, bh = fh - .032, by = -.004, zb = -T / 2 - Dp / 2;
    const bm = wood(bw, Dp);
    [[-bw / 2 + t / 2, by, zb, t, bh, Dp], [bw / 2 - t / 2, by, zb, t, bh, Dp], [0, by, -T / 2 - Dp + t / 2, bw, bh, t], [0, by - bh / 2 + t / 2, zb, bw, t, Dp]].forEach(([x, y, z, a, b, c]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), bm); m.position.set(x, y, z); m.receiveShadow = m.castShadow = true; inner.add(m);
    });
    const lining = new THREE.Mesh(new THREE.PlaneGeometry(bw - 2 * t, Dp - t), velvet(bw, Dp, 0x4a0d1a, 0xe07f8f));
    lining.rotation.x = -Math.PI / 2; lining.position.set(0, by - bh / 2 + t + .0005, zb + t / 2); lining.receiveShadow = true; inner.add(lining);
    const cw = Math.min(.17, bw * .78), chh = cw * 800 / 720;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(cw, chh), new THREE.MeshStandardMaterial({ map: cardTex(L), roughness: .85 }));
    const cardBack = new THREE.Mesh(new THREE.PlaneGeometry(cw, chh), new THREE.MeshStandardMaterial({ color: 0xf2e8d4, roughness: .9 }));
    cardBack.rotation.y = Math.PI; card.add(cardBack);
    const cardHome = { pos: new THREE.Vector3(0, by - bh / 2 + t + .003, zb + .01), rot: new THREE.Euler(-Math.PI / 2, 0, 0) };
    card.position.copy(cardHome.pos); card.rotation.copy(cardHome.rot); card.castShadow = true; card.receiveShadow = true;
    inner.add(card);

    const d = { L, g, inner, front, rib, numMat, ribMat, reveal, card, cardHome, iso: isoOf(L.n), hover: 0, hoverT: 0, wiggle: -1, slide: 0 };
    markForgotten(d);
    [front, ribbon, hit].forEach(m => { m.userData.d = d; pickables.push(m); });
    drawers.push(d);
  });

  // La grande case triangulaire, sous la pente du toit
  {
    const L = GABLE, T = .022, H = GABLE.H, yo = -H * .38, bev = .005;
    const g = new THREE.Group(); g.position.set(0, GABLE.base - yo, 0); face.add(g);
    const inner = new THREE.Group(); g.add(inner);
    const fg = new THREE.ExtrudeGeometry(roundedShape(gableTri(bev, yo), .014), { depth: T - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 8 });
    fg.translate(0, 0, -(T - 2 * bev) / 2);
    const front = new THREE.Mesh(fg, velvet(1, 1, VELVET(), VELVET_SHEEN)); front.castShadow = front.receiveShadow = true; inner.add(front);

    const gf = makeFoil(GABLE.hb * 2000, H * 1000, drawGableFoil, undefined, drawGableBorder);
    const gFoilMat = foilMat.clone(); gFoilMat.map = gf.color; gFoilMat.roughnessMap = gf.rough; gFoilMat.alphaMap = gf.bump; gFoilMat.bumpMap = gf.bump;
    const gHaloMat = haloMat.clone(); gHaloMat.alphaMap = gf.halo;
    const pg = new THREE.ShapeGeometry(roundedShape(gableTri(.002, yo), .012), 6), uv = pg.attributes.uv, pos = pg.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + GABLE.hb) / (2 * GABLE.hb), (pos.getY(i) - yo) / H);
    const reveal = { value: seen.has(L.n) ? 1 : 0 };
    const rv = { box: [0, 0, 1, 1], size: [GABLE.hb * 2000, H * 1000], origin: [.5, 1 - .11 / H], reveal, tri: true, band: 26.5 };
    const haloMesh = new THREE.Mesh(pg, revealable(gHaloMat, rv)); haloMesh.position.z = T / 2 + .0002; inner.add(haloMesh);
    const foilMesh = new THREE.Mesh(pg, revealable(gFoilMat, rv)); foilMesh.position.z = T / 2 + .0005; foilMesh.receiveShadow = true; inner.add(foilMesh);
    const printMat = new THREE.MeshBasicMaterial({ color: 0x020617, alphaMap: makePrintTex(GABLE.hb * 2000, H * 1000), transparent: true, opacity: .62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
    const printMesh = new THREE.Mesh(pg, revealable(printMat, { ...rv, invert: true })); printMesh.position.z = T / 2 + .0001; inner.add(printMesh);

    const rib = new THREE.Group(); rib.position.set(0, yo + H - .11, T / 2); inner.add(rib);
    const { ribbon, numMat, hit, ribMat } = addPull(inner, rib, T, L.n);

    // tiroir : fond triangulaire et plancher garni de velours (ouvert sur le dessus pour laisser sortir la carte)
    const Dp = .27, t = .008, zb = -T / 2 - Dp / 2, bm = wood(1, 1);
    const backM = new THREE.Mesh(new THREE.ShapeGeometry(roundedShape(gableTri(.013, yo), .01)), bm); backM.position.z = -T / 2 - Dp + .001; backM.receiveShadow = true; inner.add(backM);
    const floorY = yo + .013 + t, fw = 2 * ((H - .013 - t) / TP - (.013 + t) / SP) - .01;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(fw + .01, t, Dp), bm); floor.position.set(0, floorY - t / 2, zb); floor.castShadow = floor.receiveShadow = true; inner.add(floor);
    const lining = new THREE.Mesh(new THREE.PlaneGeometry(fw, Dp - t), velvet(fw, Dp, 0x4a0d1a, 0xe07f8f));
    lining.rotation.x = -Math.PI / 2; lining.position.set(0, floorY + .0005, zb + t / 2); lining.receiveShadow = true; inner.add(lining);
    const cw = .17, chh = cw * 800 / 720;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(cw, chh), new THREE.MeshStandardMaterial({ map: cardTex(L), roughness: .85 }));
    const cardBack = new THREE.Mesh(new THREE.PlaneGeometry(cw, chh), new THREE.MeshStandardMaterial({ color: 0xf2e8d4, roughness: .9 }));
    cardBack.rotation.y = Math.PI; card.add(cardBack);
    const cardHome = { pos: new THREE.Vector3(0, floorY + .003, zb + .01), rot: new THREE.Euler(-Math.PI / 2, 0, 0) };
    card.position.copy(cardHome.pos); card.rotation.copy(cardHome.rot); card.castShadow = true; card.receiveShadow = true;
    inner.add(card);

    const d = { L, g, inner, front, rib, numMat, ribMat, reveal, card, cardHome, iso: isoOf(L.n), hover: 0, hoverT: 0, wiggle: -1, slide: 0 };
    markForgotten(d);
    [front, ribbon, hit].forEach(m => { m.userData.d = d; pickables.push(m); });
    drawers.push(d);
  }

  buildDoors({ wood, velvet, brass, foilMat, haloMat, slotMat });
  buildPlaque({ brass, slotMat, screwGeo, slotGeo });
}

// Tiroir oublié : son jour est passé et il n'a jamais été ouvert
function markForgotten(d) {
  d.forgot = d.iso < today && !seen.has(d.L.n);
  d.phase = Math.random() * 6;
  if (!d.forgot) return;
  if (RM) { d.ribMat.emissiveIntensity = .12; return; } // animations réduites : un léger éclat fixe
  d.ribMat.emissiveMap = glintTex.clone(); d.ribMat.emissiveMap.repeat.set(1, 1 / 2.4); d.ribMat.needsUpdate = true;
}

/* =========================================================
   Les deux battants, leur serrure et le chambranle
   ========================================================= */
const doors = [];
function buildDoors({ wood, velvet, brass, foilMat: fm, haloMat: hm, slotMat }) {
  const foil = makeFoil(DW, DH, drawDoorFoil, HQ ? 1.9 : 1.5);
  const foilMat = fm.clone(); foilMat.map = foil.color; foilMat.roughnessMap = foil.rough; foilMat.alphaMap = foil.bump; foilMat.bumpMap = foil.bump;
  const haloMat = hm.clone(); haloMat.alphaMap = foil.halo;
  const X = mm => (mm - DW / 2) / 1000, Y = mm => (DH / 2 - mm) / 1000;
  const put = (parent, geo, mat, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
    if (shadow) m.castShadow = m.receiveShadow = true;
    parent.add(m); return m;
  };
  const OW = DOOR_X * 2, OH = DOOR_Y1 - DOOR_Y0;
  const dw = OW / 2 - .0008, dh = OH - .004;

  // chambranle : planches qui habillent l'ouverture entre les rondins
  const JD = DOOR_Z + .012, jz = DOOR_Z + .012 - JD / 2 - .002;
  put(scene, new THREE.BoxGeometry(.022, OH + .02, JD), wood(.03, 1), -DOOR_X - .011, DOOR_CY, jz);
  put(scene, new THREE.BoxGeometry(.022, OH + .02, JD), wood(.03, 1), DOOR_X + .011, DOOR_CY, jz);
  put(scene, new THREE.BoxGeometry(OW + .044, .016, JD), wood(1, .03), 0, DOOR_Y1 + .006, jz);
  put(scene, new THREE.BoxGeometry(OW + .044, .016, JD), wood(1, .03), 0, DOOR_Y0 - .006, jz);

  [-1, 1].forEach((s, i) => {
    // pivot sur la charnière ; à l'intérieur, tout est placé en coordonnées de l'ouverture
    const pivot = new THREE.Group(); pivot.position.set(s * DOOR_X, DOOR_CY, DOOR_Z); scene.add(pivot);
    const door = new THREE.Group(); door.position.x = -s * DOOR_X; pivot.add(door);
    const cx0 = s * (dw / 2 + .0008);
    put(door, new RoundedBoxGeometry(dw, dh, DT, 4, .005), wood(dw * 1.3, dh * 1.3), cx0, 0, DT / 2);

    // panneau de velours, broderie, moulure en bois et filet de laiton
    const [x0, y0, x1, y1] = PANELS[i];
    const pw = (x1 - x0) / 1000, ph = (y1 - y0) / 1000, cx = X((x0 + x1) / 2), cy = Y((y0 + y1) / 2);
    put(door, new RoundedBoxGeometry(pw, ph, .006, 2, .002), velvet(pw, ph, 0x12306f, 0x4468c4), cx, cy, DT - .001);
    const pg = new THREE.PlaneGeometry(pw, ph), uv = pg.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (x0 + uv.getX(k) * (x1 - x0)) / DW, 1 - (y1 - uv.getY(k) * (y1 - y0)) / DH);
    put(door, pg, haloMat, cx, cy, DT + .0021, false);
    put(door, pg, foilMat, cx, cy, DT + .0024, false).receiveShadow = true;
    const MW = .018, MZ = DT + .004;
    [[cx, cy + ph / 2, pw + MW, MW], [cx, cy - ph / 2, pw + MW, MW], [cx - pw / 2, cy, MW, ph + MW], [cx + pw / 2, cy, MW, ph + MW]].forEach(([x, y, w, h]) =>
      put(door, new RoundedBoxGeometry(w, h, .012, 3, .004), wood(w * 1.3, h * 1.3), x, y, MZ));
    const gi = MW / 2 + .003;
    [[cx, cy + ph / 2 - gi, pw - 2 * gi, .0022], [cx, cy - ph / 2 + gi, pw - 2 * gi, .0022], [cx - pw / 2 + gi, cy, .0022, ph - 2 * gi], [cx + pw / 2 - gi, cy, .0022, ph - 2 * gi]].forEach(([x, y, w, h]) =>
      put(door, new THREE.BoxGeometry(w, h, .002), brass, x, y, DT + .0025, false));

    // charnières (fixes, sur le chambranle)
    [.33, 0, -.33].forEach(y => {
      const k = put(scene, new THREE.CylinderGeometry(.0065, .0065, .075, 20), brass, s * (DOOR_X + .002), DOOR_CY + y, DOOR_Z);
      [-.0375, .0375].forEach(o => put(k, new THREE.SphereGeometry(.0065, 16, 8), brass, 0, o, 0, false));
    });

    doors.push({ pivot, s });
  });

  // battant droit : la baguette qui recouvre la fente et l'entrée de serrure
  const right = doors[1].pivot.children[0];
  const zA = DT + .005;
  put(right, new RoundedBoxGeometry(.032, dh - .012, .010, 3, .004), wood(.04, 1.3), 0, 0, zA);
  const zE = zA + .0075;
  put(right, new THREE.CylinderGeometry(.03, .032, .005, 48), brass, 0, 0, zE).rotation.x = Math.PI / 2;
  put(right, new THREE.TorusGeometry(.031, .0026, 12, 64), brass, 0, 0, zE + .0025);
  put(right, new THREE.TorusGeometry(.021, .0012, 10, 48), brass, 0, 0, zE + .0026);
  const hole = new THREE.Shape(); hole.absarc(0, .005, .0055, 0, Math.PI * 2, false);
  const slot = new THREE.Shape(); slot.moveTo(-.0028, .002); slot.lineTo(.0028, .002); slot.lineTo(.0042, -.013); slot.lineTo(-.0042, -.013); slot.closePath();
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x020203 });
  [hole, slot].forEach(sh => put(right, new THREE.ShapeGeometry(sh, 24), holeMat, 0, 0, zE + .0027, false));
}

/* Plaque de laiton vissée sur le rondin du haut : le compte à rebours, gravé */
function buildPlaque({ brass, slotMat, screwGeo, slotGeo }) {
  const days = Math.round((Date.parse(RETURN_ISO) - Date.parse(today)) / 864e5);
  if (days < 0) return;
  const txt = countdownText(days);
  const draw = (fill, bg) => (x, w, h) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.fillStyle = fill; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '600 168px "Cormorant Garamond"'; if ('letterSpacing' in x) x.letterSpacing = '14px';
    x.fillText(txt, w / 2 + 7, h / 2 + 8);
    x.lineWidth = 6; x.strokeStyle = fill; x.strokeRect(22, 22, w - 44, h - 44);
  };
  const map = textTex(1024, 248, draw('#3a2a14', '#ffffff')); map.colorSpace = THREE.SRGBColorSpace;
  const bump = textTex(1024, 248, draw('#000000', '#ffffff'));
  const mat = brass.clone(); mat.map = map; mat.bumpMap = bump; mat.bumpScale = 1.2;
  const W = .19, H = .046, z = LOG_R + .0016;
  const plate = new THREE.Mesh(new RoundedBoxGeometry(W, H, .0028, 2, .001), mat);
  plate.position.set(0, LOG_Y0 + .002, z); plate.castShadow = plate.receiveShadow = true; scene.add(plate);
  [-1, 1].forEach(s => {
    const sc = new THREE.Mesh(screwGeo, brass); sc.rotation.x = Math.PI / 2; sc.position.set(s * (W / 2 - .008), LOG_Y0 + .002, z + .0018); scene.add(sc);
    const sl = new THREE.Mesh(slotGeo, slotMat); sl.rotation.z = Math.random() * Math.PI; sl.position.set(s * (W / 2 - .008), LOG_Y0 + .002, z + .0024); scene.add(sl);
  });
}

/* =========================================================
   Caméra, interactions et ouverture
   ========================================================= */
/* =========================================================
   Post-traitement : ce qui fait « photo » plutôt que « rendu »
   (tout est fixe : pas de halo ni de grain qui bougent)
   ========================================================= */
const FilmShader = {
  uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uRes; varying vec2 vUv;
    float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main(){
      vec2 c = vUv - .5; float r2 = dot(c, c);
      vec2 off = c * r2 * .01;                           // légère aberration de l'objectif sur les bords
      vec3 col = vec3(texture2D(tDiffuse, vUv - off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + off).b);
      col *= mix(1., 1. - smoothstep(.06, .62, r2), .5); // vignetage
      float l = dot(col, vec3(.299, .587, .114));
      float g = hash(floor(vUv * uRes)) - .5;
      col += g * .035 * (.35 + .65 * (1. - abs(l * 2. - 1.))); // grain, surtout dans les tons moyens
      gl_FragColor = vec4(col, 1.);
    }`,
};
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
if (HQ) {
  const gtao = new GTAOPass(scene, camera, 1, 1);
  gtao.updateGtaoMaterial({ radius: .07, distanceExponent: 1.4, thickness: .08, scale: 1.15, samples: 16, distanceFallOff: 1 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 16 });
  gtao.blendIntensity = .95;
  composer.addPass(gtao);
}
// flou du décor quand la carte est sortie (la carte, sur la couche 2, est rendue nette ensuite)
const BlurShader = {
  uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2(1, 0) }, uRes: { value: new THREE.Vector2(1, 1) }, uK: { value: 0 }, uStep: { value: 1 }, uDim: { value: .1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uDir, uRes; uniform float uK, uStep, uDim; varying vec2 vUv;
    void main(){
      vec2 st = uDir / uRes * uK * uStep;
      vec4 c = texture2D(tDiffuse, vUv) * .227;
      c += (texture2D(tDiffuse, vUv + st * 1.385) + texture2D(tDiffuse, vUv - st * 1.385)) * .316;
      c += (texture2D(tDiffuse, vUv + st * 3.231) + texture2D(tDiffuse, vUv - st * 3.231)) * .0703;
      gl_FragColor = vec4(c.rgb * (1. - uDim * uK), c.a);
    }`,
};
// deux allers-retours horizontal / vertical, à pas courts : un flou doux, sans stries
const blurs = [[1, 0, 1.9], [0, 1, 1.9], [1, 0, 1.1], [0, 1, 1.1]].map(([x, y, st]) => {
  const b = new ShaderPass(BlurShader); b.uniforms.uDir.value.set(x, y); b.uniforms.uStep.value = st * PR; return b;
});
const cardCam = new THREE.PerspectiveCamera(); cardCam.layers.set(2);
const cardPass = new RenderPass(scene, cardCam); cardPass.clear = false; cardPass.clearDepth = true;
const cardRender = cardPass.render.bind(cardPass);
cardPass.render = (...a) => { // ni fond ni ombres recalculées : seulement la carte, par-dessus le décor flou
  const bg = scene.background; scene.background = null; renderer.shadowMap.autoUpdate = false;
  cardRender(...a);
  renderer.shadowMap.autoUpdate = true; scene.background = bg;
};
[...blurs, cardPass].forEach(p => { p.enabled = false; composer.addPass(p); });
composer.addPass(new OutputPass());
const film = new ShaderPass(FilmShader);
composer.addPass(film);

let baseDist = 3, lookY = CENTER_Y;
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  composer.setPixelRatio(PR); composer.setSize(w, h);
  film.uniforms.uRes.value.set(w * PR, h * PR);
  blurs.forEach(b => b.uniforms.uRes.value.set(w * PR, h * PR));
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const vf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const needH = VIEW_H / 2 / vf, needW = VIEW_W / 2 / (vf * camera.aspect);
  baseDist = Math.max(needH, needW);
  // en portrait, le chalet se pose plus bas : le ciel au-dessus, juste ce qu'il faut de neige en dessous
  const visH = 2 * baseDist * vf;
  lookY = needW > needH ? Math.max(CENTER_Y, -.53 + visH * .27) : CENTER_Y; // le pied du chalet au quart de l'écran : la place du mot de passe
}
addEventListener('resize', resize);

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
ray.layers.enable(1);
let hovered = null, opened = null, openP = 0, openTarget = 0, cardShown = false, introT = 0;
let isOpen = false, unlockT = -1, rattleT = -1; // armoire fermée tant que le mot de passe n'est pas donné

function pick(e) {
  if (!isOpen) return null;
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(pickables, false)[0];
  return hit ? hit.object.userData.d : null;
}
function setHover(d) {
  if (hovered === d) return;
  hovered = d; canvas.style.cursor = d ? 'pointer' : '';
}
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse' && !opened) setHover(pick(e));
});
canvas.addEventListener('pointerleave', () => { if (!opened) setHover(null); });
canvas.addEventListener('pointerup', e => {
  if (opened) { if (openTarget && openP > .85) closeDrawer(); return; }
  const d = pick(e);
  if (!d) { setHover(null); return; }
  activate(d);
});

const toast = document.getElementById('toast');
let toastTimer;
function say(html) { toast.innerHTML = html; toast.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('on'), 2600); }

function activate(d) {
  if (opened) return;
  if (!openable(d.iso)) {
    d.wiggle = 0;
    say(`<i>Patience…</i> ce tiroir s'ouvre le ${fmt(d.iso, { day: 'numeric', month: 'long' })}.`);
    return;
  }
  opened = d; setHover(d); openTarget = 1;
  scene.attach(d.card);
  d.card.userData.from = { pos: d.card.position.clone(), quat: d.card.quaternion.clone() };
}
function closeDrawer() {
  if (!opened) return;
  hideCard(); openTarget = 0;
}

// la carte arrivée devant soi : on la lit, un toucher n'importe où (ou Échap) referme
let lastFocus = null;
const cardClose = document.getElementById('cardClose');
function showCard(d) {
  lastFocus = document.activeElement;
  cardShown = true;
  if (!seen.has(d.L.n)) { seen.add(d.L.n); store.set('ouvertes', [...seen]); }
  if (d.forgot) { d.forgot = false; d.ribMat.emissiveIntensity = 0; d.ribMat.emissiveMap = null; d.ribMat.needsUpdate = true; }
  // au clavier seulement : le bouton pour refermer prend le focus (invisible à la souris et au toucher)
  if (lastFocus && lastFocus.closest && lastFocus.closest('#sr')) { cardClose.hidden = false; setTimeout(() => cardClose.focus({ preventScroll: true }), 60); }
}
function hideCard() { cardShown = false; cardClose.hidden = true; if (lastFocus && lastFocus.focus && lastFocus !== cardClose) lastFocus.focus({ preventScroll: true }); }
cardClose.addEventListener('click', closeDrawer);
addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });

// mot de passe
const lockEl = document.getElementById('lock'), pwEl = document.getElementById('pw'), errEl = document.getElementById('pwErr');
const norm = s => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
async function sha256(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
lockEl.addEventListener('submit', async e => {
  e.preventDefault();
  if (unlockT >= 0 || !pwEl.value.trim()) return;
  let ok = false;
  try { ok = (await sha256(norm(pwEl.value))) === PASS_HASH; } catch (err) { console.error(err); }
  if (ok) {
    errEl.textContent = '';
    pwEl.blur(); lockEl.classList.remove('on');
    store.set('deverrouille', true);
    unlockT = RM ? 99 : 0;
  } else {
    errEl.textContent = 'Ce n’est pas le bon mot de passe.';
    lockEl.classList.remove('shake'); void lockEl.offsetWidth; lockEl.classList.add('shake');
    rattleT = 0; pwEl.select();
  }
});
function finishUnlock() {
  isOpen = true;
  document.body.classList.add('open');
  document.getElementById('sr').inert = false;
  lockEl.hidden = true;
}

// accès clavier
function buildSR() {
  const sr = document.getElementById('sr');
  drawers.slice().sort((a, b) => a.iso.localeCompare(b.iso)).forEach(d => {
    const b = document.createElement('button');
    b.textContent = `Tiroir du ${fmt(d.iso, { day: 'numeric', month: 'long' })}`;
    b.addEventListener('focus', () => { if (!opened) setHover(d); });
    b.addEventListener('blur', () => { if (!opened && hovered === d) setHover(null); });
    b.addEventListener('click', () => activate(d));
    sr.appendChild(b);
  });
}

/* boucle */
let last = performance.now();
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  introT = Math.min(1, introT + dt / (RM ? .01 : 2.4));

  // ouverture de l'armoire : le pêne claque, puis les battants s'ouvrent (le droit d'abord)
  const tl = unlockT >= 0 ? (unlockT += dt) : -1;
  if (doors.length) {
    const swingR = tl < 0 ? 0 : ease((tl - .45) / 2.8), swingL = tl < 0 ? 0 : ease((tl - .6) / 2.8);
    const pop = tl < 0 ? 0 : Math.sin(Math.PI * Math.min(1, Math.max(0, (tl - .12) / .3))) * .016;
    let rattle = 0;
    if (rattleT >= 0) { rattleT += dt; rattle = RM ? 0 : Math.abs(Math.sin(rattleT * 34)) * Math.exp(-rattleT * 6) * .012; if (rattleT > 1.2) rattleT = -1; }
    doors[0].pivot.rotation.y = -(swingL * SWING + pop + rattle);
    doors[1].pivot.rotation.y = swingR * SWING + pop + rattle;
    if (tl >= 3.5 && !isOpen) finishUnlock();
  }
  const openK = tl < 0 ? 0 : ease((tl - .3) / 3.2);

  // ouverture / fermeture
  const speed = openTarget ? 1 / 2.9 : 1 / 1.6;
  openP = RM ? openTarget : (openTarget > openP ? Math.min(1, openP + dt * speed) : Math.max(0, openP - dt * speed));
  if (opened) {
    const d = opened;
    const slide = openTarget ? easeOut(openP / .36) : ease(openP / .5);
    d.inner.position.z = slide * .2;
    const lift = ease((openP - .38) / .52);
    const from = d.card.userData.from;
    // point d'arrivée : face à la caméra
    tmpA.set(d.g.position.x, d.g.position.y + .07, .66);
    const home = d.inner.localToWorld(tmpB.copy(d.cardHome.pos));
    d.card.position.lerpVectors(home, tmpA, lift);
    d.card.position.y += Math.sin(lift * Math.PI) * .09;
    d.card.quaternion.setFromEuler(new THREE.Euler(lerp(-Math.PI / 2, 0, lift), 0, Math.sin(lift * Math.PI) * -.18));
    const front = lift > .3; // sortie du tiroir : la carte passe au premier plan, le décor se floute
    d.card.traverse(o => o.layers.set(front ? 2 : 0));
    const bk = RM ? (openTarget && front ? 1 : 0) : ease((openP - .42) / .45);
    blurs.forEach(b => { b.uniforms.uK.value = bk; b.enabled = front; }); cardPass.enabled = front;
    if (openTarget && openP >= 1 && !cardShown) showCard(d);
    if (!openTarget && openP <= 0) {
      d.inner.attach(d.card); d.card.position.copy(d.cardHome.pos); d.card.rotation.copy(d.cardHome.rot);
      d.inner.position.z = 0; opened = null; setHover(null);
      d.card.traverse(o => o.layers.set(0)); blurs.forEach(b => { b.enabled = false; }); cardPass.enabled = false;
      if (seen.has(d.L.n) && d.reveal.value < 1) d.revealing = true; // le dessin se brode à la fermeture
    }
  }

  // survol, ruban et petites secousses
  drawers.forEach(d => {
    const target = d === hovered ? 1 : 0;
    d.hover += (target - d.hover) * Math.min(1, dt * (RM ? 60 : 9));
    d.numMat.opacity = d.hover;
    d.rib.rotation.x = -d.hover * .22;
    let z = d.hover * .004;
    if (d.wiggle >= 0) { d.wiggle += dt; const t = d.wiggle; z += Math.sin(t * 26) * Math.exp(-t * 5) * .012 * (RM ? 0 : 1); if (t > 1.4) d.wiggle = -1; }
    if (d !== opened) d.inner.position.z = z;
    if (d.revealing) { d.reveal.value = RM ? 1 : Math.min(1, d.reveal.value + dt / 2.6); if (d.reveal.value >= 1) d.revealing = false; }
    if (d.forgot && !RM) { // un reflet passe sur le ruban toutes les six secondes
      const t = ((now / 1000 + d.phase) % 6) / 1.8;
      d.ribMat.emissiveMap.offset.y = t < 1 ? lerp(.75, -.75, t) : 2;
      d.ribMat.emissiveIntensity = .9;
    }
  });

  // caméra : vue de face fixe (ni curseur, ni dérive), pour que l'or ne bouge pas
  const intro = easeOut(introT);
  // un léger biais fixe : on voit le flanc du chalet, sans que rien ne bouge ensuite
  const dist = baseDist * (1.12 - .12 * intro) * lerp(1.04, 1, openK), YAW = .13, PIT = .05;
  const base = tmpA.set(Math.sin(YAW) * Math.cos(PIT) * dist, lookY + Math.sin(PIT) * dist, Math.cos(YAW) * Math.cos(PIT) * dist);
  const look = tmpB.set(0, lookY, 0);
  if (opened) {
    const k = ease((openP - .12) / .7), d = opened;
    const vf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), cwid = d.card.geometry.parameters.width, chei = d.card.geometry.parameters.height;
    const fit = Math.max(chei / (2 * vf * .62), cwid / (2 * vf * camera.aspect * .56));
    camPos.lerpVectors(base, new THREE.Vector3(d.g.position.x, d.g.position.y + .085, .66 + fit), k);
    camLook.lerpVectors(look, new THREE.Vector3(d.g.position.x, d.g.position.y + .07, .66), k);
  } else { camPos.copy(base); camLook.copy(look); }
  renderer.toneMappingExposure = 1.3;
  camera.position.copy(camPos); camera.lookAt(camLook);
  cardCam.position.copy(camera.position); cardCam.quaternion.copy(camera.quaternion);
  cardCam.projectionMatrix.copy(camera.projectionMatrix); cardCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);

  composer.render(dt);
  requestAnimationFrame(frame);
}

/* départ */
resize();
build().then(() => {
  buildSR();
  document.getElementById('loader').classList.add('gone');
  canvas.classList.add('ready');
  requestAnimationFrame(t => { last = t; frame(t); });
  // déjà déverrouillée sur cet appareil : les battants s'ouvrent seuls ; sinon, on demande le mot de passe
  if (store.get('deverrouille', false)) { lockEl.hidden = true; setTimeout(() => { if (unlockT < 0) unlockT = RM ? 99 : 0; }, RM ? 0 : 1000); }
  else setTimeout(() => { lockEl.classList.add('on'); if (CAN_HOVER) pwEl.focus({ preventScroll: true }); }, RM ? 0 : 1100);
}).catch(err => { console.error(err); document.getElementById('loader').textContent = 'Erreur de chargement'; });
