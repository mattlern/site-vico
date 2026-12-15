import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/* =========================================================
   Réglages et données (provisoires pour l'essai)
   ========================================================= */
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PREVIEW = new URLSearchParams(location.search).get('preview') === '1';
const TEX = '../assets/textures/';
const CAN_HOVER = matchMedia('(hover: hover)').matches;
// Téléphone : pas d'occlusion ambiante et une dorure un peu moins définie, pour rester fluide
const HQ = !matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) >= 700;

// Façade de 960 × 880 mm, cases de 320 × 220 mm
const CW = 320, RH = 220, FW = 960, FH = 880, GAP = 2;
const LAYOUT = [
  { n: 21, c: 0, r: 0, w: 2, h: 1 },
  { n: 17, c: 2, r: 0, w: 1, h: 2 },
  { n: 28, c: 0, r: 1, w: 1, h: 1 },
  { n: 14, c: 1, r: 1, w: 1, h: 1 },
  { n: 23, c: 0, r: 2, w: 1, h: 2 },
  { n: 25, c: 1, r: 2, w: 2, h: 1, special: true },
  { n: 19, c: 1, r: 3, w: 1, h: 1 },
  { n: 30, c: 2, r: 3, w: 1, h: 1 },
];
const CONTENT = {}; // { 14: { photo: 'photos/14.jpg', message: '...' } } — à remplir plus tard

const isoOf = n => (n >= 14 ? `2026-12-${String(n).padStart(2, '0')}` : `2027-01-${String(n).padStart(2, '0')}`);
const fmt = (iso, o) => new Intl.DateTimeFormat('fr-FR', { ...o, timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
const today = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const openable = iso => PREVIEW || iso <= today;

// Le meuble, en mètres
const IW = FW / 1000, IH = FH / 1000;     // ouverture des tiroirs
const B = .075;                            // largeur du cadre
const OW = IW + 2 * B, OH = IH + 2 * B;    // 1,11 × 1,03 m
const ZF = .024;                           // face avant du cadre
const DEPTH = .40;
const ZB = ZF - DEPTH;                     // dos du meuble
const PLINTH = .075;
const FLOOR = -OH / 2 - PLINTH;
const ZW = ZB - .02;                       // le mur

// Mot de passe : on ne garde que son empreinte SHA-256 (en minuscules, sans accents).
// Provisoire : « calendrier ». Pour en changer : printf '%s' 'nouveau' | shasum -a 256
const PASS_HASH = 'c351ed9732734cb2c1236b68571f9dd40329c5db10db7c93496d08e78a2c9aca';

// Battants : ils couvrent la façade et son cadre, charnières sur les côtés.
// Ils se ferment un peu en avant du cadre (les rubans dépassent) ; une feuillure comble l'écart.
const DW = Math.round(OW * 1000), DH = Math.round(OH * 1000); // en mm
const ZD = .031, DT = .026, SWING = THREE.MathUtils.degToRad(114);

/* =========================================================
   Rendu
   ========================================================= */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const PR = Math.min(devicePixelRatio, HQ ? 2 : 1.6);
renderer.setPixelRatio(PR);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x060504);
const camera = new THREE.PerspectiveCamera(30, 1, 0.02, 30);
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
const lerp = (a, b, t) => a + (b - a) * t;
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
// fbm : octaves de rapport 2 et décalages entiers, pour que les motifs se répètent sans couture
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

/* =========================================================
   Dorure : le dessin et les liserés, brodés au fil d'or
   ========================================================= */
const LW = 1.85; // épaisseur du fil
function drawFoil(ctx) {
  ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const P = (d, w = 2) => { ctx.lineWidth = w * LW; ctx.stroke(new Path2D(d)); };
  const F = d => ctx.fill(new Path2D(d));
  const erase = d => { ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fill(new Path2D(d)); ctx.restore(); };
  const alpha = (a, fn) => { ctx.save(); ctx.globalAlpha = a; fn(); ctx.restore(); };

  // rayons Art déco depuis le sommet de la tour
  alpha(.6, () => {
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
  alpha(.65, () => {
    let s = 7; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    for (let y = 542; y < 580; y += 7) for (let x = 10 + rnd() * 30; x < 950; x += 40 + rnd() * 60) P(`M${x} ${y}H${x + 12 + rnd() * 26}`, .8);
    for (let y = 540; y < 584; y += 5) P(`M${592 - (y - 540) * .2} ${y}H${608 + (y - 540) * .2}`, .8);
  });

  // Balustrade
  P('M0 588H960M0 596H960', 2); P('M0 656H960M0 662H960', 1.6);
  for (let x = 12; x < 960; x += 24)
    P(`M${x - 4} 598C${x - 8} 612 ${x - 1} 617 ${x - 3} 627C${x - 7} 642 ${x - 5} 650 ${x - 5} 656M${x + 4} 598C${x + 8} 612 ${x + 1} 617 ${x + 3} 627C${x + 7} 642 ${x + 5} 650 ${x + 5} 656`, 1);

  // Lui (cheveux courts), de dos
  const HIM = 'M316 772C316 706 333 664 366 652L367 633C356 626 349 614 349 600C349 579 362 566 380 566C398 566 411 579 411 600C411 614 404 626 393 633L394 652C427 664 444 706 444 772Z';
  erase(HIM);
  P('M352 597C349 576 363 565 380 565C397 565 411 576 408 597C406 606 403 612 401 617C392 621 368 621 359 617C357 612 354 606 352 597Z', 2);
  P('M359 617C361 627 369 633 380 633C391 633 399 627 401 617', 1.8);
  P('M351 597C345 599 345 610 352 613M409 597C415 599 415 610 408 613', 1.6);
  P('M366 571C363 581 365 592 369 601M380 567V601M394 571C397 581 395 592 391 601M358 583C357 593 359 601 363 609M402 583C403 593 401 601 397 609M373 568C371 580 372 592 375 603M387 568C389 580 388 592 385 603', 1);
  P('M369 632L368 650M391 632L392 650', 1.8);
  P('M366 648L380 661L394 648', 1.6);
  P('M316 772C316 706 333 666 366 650M394 650C427 666 444 706 444 772', 2.3);
  P('M380 662V716', .9);

  // Elle (cheveux longs), de dos
  ctx.save(); ctx.translate(20, 0);
  const HER = 'M440 772C440 716 450 690 466 674L470 610C469 582 483 571 500 571C517 571 531 582 530 610L534 674C550 690 560 716 560 772Z';
  erase(HER);
  P('M440 772C440 718 450 692 468 674M532 674C550 692 560 718 560 772', 2.3);
  erase('M473 604C470 580 483 571 500 571C518 571 530 580 527 604C528 640 534 676 545 716L455 716C466 676 472 640 473 604Z');
  P('M473 604C470 580 483 571 500 571C518 571 530 580 527 604C528 640 534 676 545 716M473 604C472 640 466 676 455 716', 2.3);
  P('M488 576C481 600 482 650 474 716M500 573C497 612 498 662 496 716M512 576C517 600 518 650 524 716M481 612C478 642 472 682 465 716M520 612C524 642 529 682 536 716M494 590C490 620 490 660 486 716M506 590C510 620 510 660 512 716', 1.05);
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

  // Liserés de chaque tiroir (dessinés en dernier, ils passent devant tout)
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

/* Le dessin vectoriel devient une broderie : tracé qui ondule, épaisseur
   irrégulière, fil torsadé en relief, or plus ou moins terni, velours tassé autour. */
function makeFoil(FWmm = FW, FHmm = FH, draw = drawFoil, K = HQ ? 2.4 : 1.9) { // K : pixels par millimètre
  const W = Math.round(FWmm * K), H = Math.round(FHmm * K), n = W * H;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.scale(K, K); draw(ctx);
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
    tBump[o + 1] = a * 255; tBump[o + 3] = 255;
    let m = (rf(x, y) - .5) * 3.2 + .55; m = m < 0 ? 0 : m > 1 ? 1 : m;
    const shade = .62 + .38 * a; // le fil s'assombrit sur ses bords
    tCol[o] = (150 + 62 * m) * shade; tCol[o + 1] = (104 + 60 * m) * shade; tCol[o + 2] = (44 + 46 * m) * shade; tCol[o + 3] = 255;
    tRough[o + 1] = Math.min(255, (.36 + .36 * (1 - m) + (1 - a) * .2) * 255); tRough[o + 3] = 255;
    tHalo[o + 1] = Math.min(255, halo[i] * 1.6 * 255); tHalo[o + 3] = 255;
  }
  return { bump: dataTex(tBump, W, H), color: dataTex(tCol, W, H, true), rough: dataTex(tRough, W, H), halo: dataTex(tHalo, W, H) };
}

/* Broderie des battants : cadres à angles rentrants et un soleil centré sur la serrure,
   qui passe d'un battant à l'autre et se coupe en deux à l'ouverture */
const PANELS = [[68, 76, 512, DH - 76], [DW - 512, 76, DW - 68, DH - 76]]; // panneaux de velours, en mm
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
    const a = k / 72 * Math.PI * 2, L = k % 2 ? 250 : 400, r0 = k % 2 ? 112 : 104;
    ctx.lineWidth = (k % 2 ? .8 : 1.1) * LW; ctx.beginPath();
    ctx.moveTo(C[0] + Math.cos(a) * r0, C[1] + Math.sin(a) * r0); ctx.lineTo(C[0] + Math.cos(a) * L, C[1] + Math.sin(a) * L); ctx.stroke();
    if (k % 2) { ctx.beginPath(); ctx.arc(C[0] + Math.cos(a) * (L + 9), C[1] + Math.sin(a) * (L + 9), 2.4, 0, 7); ctx.fill(); }
  }
  ctx.restore();
  ctx.lineWidth = 2.2 * LW; ctx.beginPath(); ctx.arc(C[0], C[1], 78, 0, 7); ctx.stroke();
  ctx.lineWidth = 1 * LW; ctx.beginPath(); ctx.arc(C[0], C[1], 88, 0, 7); ctx.stroke();
  for (let k = 0; k < 48; k++) { const a = k / 48 * Math.PI * 2; ctx.beginPath(); ctx.arc(C[0] + Math.cos(a) * 98, C[1] + Math.sin(a) * 98, 2, 0, 7); ctx.fill(); }
  [[-170, -300, 9], [180, -260, 7], [-120, 330, 7], [150, 300, 9], [-330, -120, 6], [320, 140, 6], [-300, 230, 5], [300, -190, 5]].forEach(([dx, dy, s]) => star(C[0] + dx, C[1] + dy, s));
  ctx.restore();
}

/* Velours : le poil n'est jamais égal, il se tasse par endroits (motif sans couture) */
function makeCrush() {
  const S = 512, d = new Uint8Array(S * S * 4), n = valueNoise(77, 64), n2 = valueNoise(91, 64);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S * 8, v = y / S * 8;
    let c = fbm(n, u, v * 2, 4) * .65 + fbm(n2, u * 2, v * 2, 3) * .35; // traces allongées
    c = Math.min(1, Math.max(0, (c - .5) * 2.6 + .5));
    const o = (y * S + x) * 4;
    const g = (.8 + .2 * c) * 255;
    d[o] = d[o + 1] = d[o + 2] = g; d[o + 3] = (.55 + .45 * (1 - c)) * 255;
  }
  return dataTex(d, S, S);
}

function textTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.anisotropy = ANISO; return t;
}
const numberTex = n => textTex(256, 256, (x, w, h) => {
  x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `${n > 9 ? 150 : 170}px "Abril Fatface"`; x.fillText(String(n), w / 2, h / 2 + 10);
});
function cardTex(L) {
  const iso = isoOf(L.n);
  const t = textTex(720, 800, (x, w, h) => {
    x.fillStyle = '#f6eedd'; x.fillRect(0, 0, w, h);
    const g = x.createLinearGradient(30, 30, w - 30, 560); g.addColorStop(0, '#c9d4ea'); g.addColorStop(.55, '#e9dccf'); g.addColorStop(1, '#b9c8de');
    x.fillStyle = g; x.fillRect(30, 30, w - 60, (w - 60) * .75);
    x.fillStyle = '#13285e'; x.textAlign = 'center'; x.font = 'italic 500 34px "Cormorant Garamond"'; x.fillText('ta photo', w / 2, 30 + (w - 60) * .375 + 10);
    x.textAlign = 'left'; x.font = '84px "Abril Fatface"'; x.fillText(String(L.n), 40, 660);
    const nw = x.measureText(String(L.n)).width;
    x.fillStyle = '#8a6a2c'; x.font = '600 28px "Cormorant Garamond"';
    x.fillText(fmt(iso, { weekday: 'long' }).toUpperCase() + ' · ' + fmt(iso, { month: 'long' }).toUpperCase(), 40 + nw + 18, 650);
    x.fillStyle = '#13285e'; x.font = '600 44px "Dancing Script"'; x.fillText('Ton petit mot ici.', 40, 740);
  });
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* Moulure : un profil tiré le long d'un chemin, coupé d'onglet aux angles */
function moulding(path, profile) {
  const pos = [], uv = [], idx = [];
  const segs = path.length - 1;
  const nrm = [];
  for (let s = 0; s < segs; s++) {
    const dx = path[s + 1][0] - path[s][0], dz = path[s + 1][1] - path[s][1], l = Math.hypot(dx, dz);
    nrm.push([-dz / l, dx / l]);
  }
  const miter = i => {
    if (i === 0) return nrm[0];
    if (i === segs) return nrm[segs - 1];
    const a = nrm[i - 1], b = nrm[i], k = 1 + a[0] * b[0] + a[1] * b[1];
    return [(a[0] + b[0]) / k, (a[1] + b[1]) / k];
  };
  let run = 0;
  for (let s = 0; s < segs; s++) {
    const base = pos.length / 3, ends = [s, s + 1];
    const len = Math.hypot(path[s + 1][0] - path[s][0], path[s + 1][1] - path[s][1]);
    ends.forEach((pi, e) => {
      const m = miter(pi); let pv = 0;
      profile.forEach(([d, y], j) => {
        if (j) pv += Math.hypot(d - profile[j - 1][0], y - profile[j - 1][1]);
        pos.push(path[pi][0] + m[0] * d, y, path[pi][1] + m[1] * d);
        uv.push(run + e * len, pv);
      });
    });
    const P = profile.length;
    for (let j = 0; j < P - 1; j++) {
      const a = base + j, b = base + P + j, c2 = a + 1, d = b + 1;
      idx.push(a, b, c2, b, d, c2);
    }
    run += len;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const arc = (cx, cy, r, a0, a1, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });

/* =========================================================
   Construction
   ========================================================= */
const drawers = [];
const pickables = [];

async function build() {
  await Promise.all([document.fonts.load('80px "Abril Fatface"'), document.fonts.load('40px "Dancing Script"'), document.fonts.load('30px "Cormorant Garamond"')]).catch(() => {});
  const T = n => TEX + n;
  const [hdr, velN, velR, walD, walN, walR, plD, plN, plR, paD, paN, paR] = await Promise.all([
    loadHDR(T('brown_photostudio_02_1k.hdr')),
    loadTex(T('velour_velvet_nor_gl_1k.jpg')), loadTex(T('velour_velvet_rough_1k.jpg')),
    loadTex(T('american_walnut_veneer_diff_1k.jpg'), true), loadTex(T('american_walnut_veneer_nor_gl_1k.jpg')), loadTex(T('american_walnut_veneer_rough_1k.jpg')),
    loadTex(T('painted_plaster_wall_diff_1k.jpg'), true), loadTex(T('painted_plaster_wall_nor_gl_1k.jpg')), loadTex(T('painted_plaster_wall_rough_1k.jpg')),
    loadTex(T('herringbone_parquet_diff_1k.jpg'), true), loadTex(T('herringbone_parquet_nor_gl_1k.jpg')), loadTex(T('herringbone_parquet_rough_1k.jpg')),
  ]);
  const R = rng(4242);

  // Lumière : une lampe chaude en haut à gauche, presque rien d'autre
  const pmrem = new THREE.PMREMGenerator(renderer);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = .22;
  hdr.dispose(); pmrem.dispose();

  const lamp = new THREE.SpotLight(0xffcf98, 30, 0, .36, 1, 2);
  lamp.position.set(-1.25, 1.7, 1.75);
  lamp.target.position.set(-.12, .12, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(HQ ? 3072 : 2048, HQ ? 3072 : 2048);
  lamp.shadow.camera.near = 1; lamp.shadow.camera.far = 5;
  lamp.shadow.bias = -.00015; lamp.shadow.normalBias = .0025; lamp.shadow.radius = 3;
  scene.add(lamp, lamp.target);
  const moon = new THREE.DirectionalLight(0x9db2e6, .22); moon.position.set(2, .6, 1.2); scene.add(moon);

  // Matières
  const rep = (t, x, y, rot = 0, ox = 0, oy = 0) => { const c = t.clone(); c.repeat.set(x, y); c.rotation = rot; c.offset.set(ox, oy); c.needsUpdate = true; return c; };
  const crush = makeCrush();
  const velvet = (w, h, color, sheen) => {
    const ox = R(), oy = R(), rot = (R() - .5) * .3, cm = rep(crush, w * 1.4, h * 1.4, rot, ox, oy);
    return new THREE.MeshPhysicalMaterial({
      color, map: cm, roughness: 1, roughnessMap: rep(velR, w * 5, h * 5, rot, ox, oy),
      normalMap: rep(velN, w * 5, h * 5, rot, ox, oy), normalScale: new THREE.Vector2(.55, .55),
      sheen: 1, sheenColor: new THREE.Color(sheen), sheenColorMap: cm, sheenRoughness: .42, sheenRoughnessMap: cm,
    });
  };
  // noyer verni au tampon : satiné, pas brillant
  const wood = (rx, ry, rot = 0) => {
    const ox = R(), oy = R();
    return new THREE.MeshPhysicalMaterial({
      map: rep(walD, rx, ry, rot, ox, oy), color: 0x8f5a38,
      normalMap: rep(walN, rx, ry, rot, ox, oy), normalScale: new THREE.Vector2(.7, .7),
      roughnessMap: rep(walR, rx, ry, rot, ox, oy), roughness: .75, clearcoat: .35, clearcoatRoughness: .38,
    });
  };
  const brass = new THREE.MeshPhysicalMaterial({ color: 0xc99a4e, metalness: 1, roughness: .55, roughnessMap: rep(crush, 3, 3) });
  const foil = makeFoil();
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

  // ——— La pièce : mur enduit, plinthe peinte, parquet en point de Hongrie
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), new THREE.MeshStandardMaterial({
    map: rep(plD, 4, 2.2), color: 0x8a8076, normalMap: rep(plN, 4, 2.2), normalScale: new THREE.Vector2(.8, .8), roughnessMap: rep(plR, 4, 2.2), roughness: 1,
  }));
  wall.position.set(0, FLOOR + 2.5, ZW); wall.receiveShadow = true; scene.add(wall);
  const paint = new THREE.MeshPhysicalMaterial({ color: 0xa79f92, roughness: .48, clearcoat: .2, clearcoatRoughness: .5 });
  const skirt = new THREE.Mesh(new RoundedBoxGeometry(9, .14, .016, 2, .003), paint);
  skirt.position.set(0, FLOOR + .07, ZW + .008); skirt.receiveShadow = skirt.castShadow = true; scene.add(skirt);
  const skirtTop = new THREE.Mesh(new RoundedBoxGeometry(9, .014, .024, 2, .005), paint);
  skirtTop.position.set(0, FLOOR + .145, ZW + .012); skirtTop.receiveShadow = true; scene.add(skirtTop);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshPhysicalMaterial({
    map: rep(paD, 7, 7), color: 0x8c7865, normalMap: rep(paN, 7, 7), roughnessMap: rep(paR, 7, 7), roughness: .9, clearcoat: .25, clearcoatRoughness: .45,
  }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, FLOOR, ZW + 4.5); floor.receiveShadow = true; scene.add(floor);

  const face = new THREE.Group(); scene.add(face);
  const add = (m, parent = face) => { m.castShadow = m.receiveShadow = true; parent.add(m); return m; };

  // ——— Le meuble
  const cavity = new THREE.Mesh(new THREE.PlaneGeometry(IW, IH), new THREE.MeshStandardMaterial({ color: 0x050302, roughness: 1 }));
  cavity.position.z = -.34; face.add(cavity);

  // cadre en quatre pièces coupées d'onglet, le fil du bois suit chaque pièce
  const rail = (Lo, Li) => { const s = new THREE.Shape(); s.moveTo(-Lo / 2, B / 2); s.lineTo(Lo / 2, B / 2); s.lineTo(Li / 2, -B / 2); s.lineTo(-Li / 2, -B / 2); s.closePath(); return s; };
  const ext = { depth: .022, bevelEnabled: true, bevelThickness: .004, bevelSize: .004, bevelOffset: -.004, bevelSegments: 3, curveSegments: 1 };
  [[rail(OW, IW), 0, IH / 2 + B / 2, 0], [rail(OW, IW), 0, -IH / 2 - B / 2, Math.PI],
   [rail(OH, IH), IW / 2 + B / 2, 0, -Math.PI / 2], [rail(OH, IH), -IW / 2 - B / 2, 0, Math.PI / 2]].forEach(([s, x, y, r]) => {
    const m = add(new THREE.Mesh(new THREE.ExtrudeGeometry(s, ext), wood(1.3, 1.3)));
    m.position.set(x, y, ZF - .026); m.rotation.z = r;
  });
  // filet de laiton incrusté autour de l'ouverture
  const fo = .013;
  [[0, IH / 2 + fo, IW + 2 * fo + .002, .0022], [0, -IH / 2 - fo, IW + 2 * fo + .002, .0022], [IW / 2 + fo, 0, .0022, IH + 2 * fo], [-IW / 2 - fo, 0, .0022, IH + 2 * fo]].forEach(([x, y, w, h]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .002), brass); m.position.set(x, y, ZF - .0007); m.receiveShadow = true; face.add(m);
  });

  // caisson : côtés (fil vertical), dessus, dessous
  const sideD = DEPTH - .026, sideZ = ZB + sideD / 2;
  [-1, 1].forEach(s => add(new THREE.Mesh(new THREE.BoxGeometry(.02, OH, sideD), wood(sideD * 1.3, OH * 1.3, Math.PI / 2))).position.set(s * (OW / 2 - .01), 0, sideZ));
  add(new THREE.Mesh(new THREE.BoxGeometry(OW, .02, sideD), wood(OW * 1.3, sideD * 1.3))).position.set(0, OH / 2 - .01, sideZ);

  // corniche et socle moulurés
  const ring = [[-OW / 2, ZB], [-OW / 2, ZF], [OW / 2, ZF], [OW / 2, ZB]];
  const cornice = [[0, 0], [.004, 0], ...arc(.004, .004, .004, -Math.PI / 2, Math.PI / 2, 6).slice(1), [.006, .009],
    ...arc(.032, .009, .026, Math.PI, Math.PI / 2, 10), [.036, .036], ...arc(.036, .041, .005, -Math.PI / 2, Math.PI / 2, 6).slice(1), [.04, .049], [.04, .056]];
  add(new THREE.Mesh(moulding(ring, cornice.map(([d, y]) => [d, OH / 2 + y])), wood(1.3, 1.3)));
  const cap = add(new THREE.Mesh(new RoundedBoxGeometry(OW + .084, .01, DEPTH + .042, 2, .003), wood(1.3, 1.3)));
  cap.position.set(0, OH / 2 + .056 + .004, (ZB + ZF + .042) / 2 - .001);
  const socle = [[.016, -PLINTH], [.016, -.03], ...arc(.006, -.03, .01, 0, Math.PI / 2, 6).slice(1), [.006, -.014],
    ...arc(.006, -.009, .005, -Math.PI / 2, Math.PI / 2, 6).slice(1), [.002, -.004], [0, 0]];
  add(new THREE.Mesh(moulding(ring, socle.map(([d, y]) => [d, -OH / 2 + y])), wood(1.3, 1.3)));

  // ——— Ruban : boucle de velours qui sort d'une petite platine en laiton
  const ribbonCurve = new THREE.CatmullRomCurve3([
    [.006, .0012], [-.02, .0016], [-.056, .0032], [-.07, .0075], [-.073, .0125], [-.066, .016], [-.04, .0135], [-.014, .0085], [.004, .0042],
  ].map(([y, z]) => new THREE.Vector3(0, y, z)), false, 'catmullrom', .5);
  const RW = .03;
  const ribbonGeo = (seed) => {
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

  // ——— Tiroirs
  LAYOUT.forEach((L, li) => {
    const x0 = L.c * CW + GAP, y0 = L.r * RH + GAP, w = L.w * CW - 2 * GAP, h = L.h * RH - 2 * GAP;
    const fw = w / 1000, fh = h / 1000, TH = .022;
    const g = new THREE.Group(); g.position.set((x0 + w / 2) / 1000 - IW / 2, IH / 2 - (y0 + h / 2) / 1000, 0); face.add(g);
    // aucun tiroir n'est parfaitement d'aplomb
    g.position.z = (R() - .5) * .0014; g.rotation.z = (R() - .5) * .0016;
    const inner = new THREE.Group(); g.add(inner);

    const shade = new THREE.Color(0x12306f).offsetHSL((R() - .5) * .012, 0, (R() - .5) * .02);
    const front = add(new THREE.Mesh(new RoundedBoxGeometry(fw, fh, TH, 4, .008), velvet(fw, fh, shade, 0x4468c4)), inner);

    const pg = new THREE.PlaneGeometry(fw, fh), uv = pg.attributes.uv;
    const u0 = x0 / FW, u1 = (x0 + w) / FW, v0 = 1 - (y0 + h) / FH, v1 = 1 - y0 / FH;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    const haloMesh = new THREE.Mesh(pg, haloMat); haloMesh.position.z = TH / 2 + .0002; inner.add(haloMesh);
    const foilMesh = new THREE.Mesh(pg, foilMat); foilMesh.position.z = TH / 2 + .0005; foilMesh.receiveShadow = true; inner.add(foilMesh);

    // platine et ruban
    const ry = fh / 2 - .024;
    const plate = add(new THREE.Mesh(plateGeo, brass), inner); plate.position.set(0, ry + .002, TH / 2 + .00175);
    [-.0155, .0155].forEach(sx => {
      const sc = new THREE.Mesh(screwGeo, brass); sc.rotation.x = Math.PI / 2; sc.position.set(sx, ry + .002, TH / 2 + .0038); inner.add(sc);
      const sl = new THREE.Mesh(slotGeo, slotMat); sl.rotation.z = R() * Math.PI; sl.position.set(sx, ry + .002, TH / 2 + .0042); inner.add(sl);
    });
    const rib = new THREE.Group(); rib.position.set(0, ry - .004, TH / 2); inner.add(rib);
    const ribbon = add(new THREE.Mesh(ribbonGeo(100 + li), ribbonMat), rib);
    const numMat = new THREE.MeshStandardMaterial({ color: 0xe0b462, metalness: 1, roughness: .35, alphaMap: numberTex(L.n), transparent: true, opacity: 0, depthWrite: false });
    const num = new THREE.Mesh(new THREE.PlaneGeometry(.027, .027), numMat); num.position.set(0, -.04, .0147); num.rotation.x = -.13; rib.add(num);
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(.065, .1), new THREE.MeshBasicMaterial()); hit.position.set(0, -.033, .03); hit.layers.set(1); rib.add(hit);

    // caisson du tiroir (visible à l'ouverture)
    const Dp = .27, t = .008, bw = fw - .026, bh = fh - .032, by = -.004, zb = -TH / 2 - Dp / 2;
    const bm = wood(Dp * 1.3, bh * 1.3);
    [[-bw / 2 + t / 2, by, zb, t, bh, Dp], [bw / 2 - t / 2, by, zb, t, bh, Dp], [0, by, -TH / 2 - Dp + t / 2, bw, bh, t], [0, by - bh / 2 + t / 2, zb, bw, t, Dp]].forEach(([x, y, z, a, b, c]) => {
      const m = add(new THREE.Mesh(new THREE.BoxGeometry(a, b, c), bm), inner); m.position.set(x, y, z);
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

    const d = { L, g, inner, front, rib, numMat, card, cardHome, iso: isoOf(L.n), hover: 0, wiggle: -1, z0: g.position.z };
    [front, ribbon, hit].forEach(m => { m.userData.d = d; pickables.push(m); });
    drawers.push(d);
  });

  buildDoors({ wood, velvet, brass, slotMat });
}

/* =========================================================
   Les deux battants et leur serrure
   ========================================================= */
const doors = [];
function buildDoors({ wood, velvet, brass, slotMat }) {
  const foil = makeFoil(DW, DH, drawDoorFoil, HQ ? 1.9 : 1.5);
  const foilMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, map: foil.color, metalness: 1, roughness: 1, roughnessMap: foil.rough,
    alphaMap: foil.bump, bumpMap: foil.bump, bumpScale: 4.5,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  });
  const haloMat = new THREE.MeshBasicMaterial({ color: 0x01030c, alphaMap: foil.halo, transparent: true, opacity: .42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const X = mm => (mm - DW / 2) / 1000, Y = mm => (DH / 2 - mm) / 1000;
  const put = (parent, geo, mat, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
    if (shadow) m.castShadow = m.receiveShadow = true;
    parent.add(m); return m;
  };
  const dw = OW / 2 - .0008, dh = OH - .004, LIP = .07;

  [-1, 1].forEach((s, i) => {
    // pivot sur la charnière ; à l'intérieur, tout est placé en coordonnées de façade
    const pivot = new THREE.Group(); pivot.position.set(s * OW / 2, 0, ZD); scene.add(pivot);
    const door = new THREE.Group(); door.position.x = -s * OW / 2; pivot.add(door);
    const cx0 = s * (dw / 2 + .0008);
    put(door, new RoundedBoxGeometry(dw, dh, DT, 4, .005), wood(dw * 1.3, dh * 1.3, Math.PI / 2), cx0, 0, DT / 2);
    // feuillure au dos : elle vient s'appuyer sur le cadre du meuble
    const lz = (ZF - ZD) / 2;
    [[cx0, dh / 2 - LIP / 2, dw, LIP], [cx0, -dh / 2 + LIP / 2, dw, LIP], [s * (OW / 2 - LIP / 2), 0, LIP, dh]].forEach(([x, y, w, h]) =>
      put(door, new THREE.BoxGeometry(w, h, ZD - ZF), wood(w * 1.3, h * 1.3), x, y, lz));

    // panneau de velours, broderie, moulure en noyer et filet de laiton
    const [x0, y0, x1, y1] = PANELS[i];
    const pw = (x1 - x0) / 1000, ph = (y1 - y0) / 1000, cx = X((x0 + x1) / 2), cy = Y((y0 + y1) / 2);
    put(door, new RoundedBoxGeometry(pw, ph, .006, 2, .002), velvet(pw, ph, 0x12306f, 0x4468c4), cx, cy, DT - .001);
    const pg = new THREE.PlaneGeometry(pw, ph), uv = pg.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (x0 + uv.getX(k) * (x1 - x0)) / DW, 1 - (y1 - uv.getY(k) * (y1 - y0)) / DH);
    put(door, pg, haloMat, cx, cy, DT + .0021, false);
    put(door, pg, foilMat, cx, cy, DT + .0024, false).receiveShadow = true;
    const MW = .018, MZ = DT + .004;
    [[cx, cy + ph / 2, pw + MW, MW], [cx, cy - ph / 2, pw + MW, MW], [cx - pw / 2, cy, MW, ph + MW], [cx + pw / 2, cy, MW, ph + MW]].forEach(([x, y, w, h]) =>
      put(door, new RoundedBoxGeometry(w, h, .012, 3, .004), wood(w * 1.3, h * 1.3, w < h ? Math.PI / 2 : 0), x, y, MZ));
    const gi = MW / 2 + .003;
    [[cx, cy + ph / 2 - gi, pw - 2 * gi, .0022], [cx, cy - ph / 2 + gi, pw - 2 * gi, .0022], [cx - pw / 2 + gi, cy, .0022, ph - 2 * gi], [cx + pw / 2 - gi, cy, .0022, ph - 2 * gi]].forEach(([x, y, w, h]) =>
      put(door, new THREE.BoxGeometry(w, h, .002), brass, x, y, DT + .0025, false));

    // charnières (fixes, sur le cadre)
    [.4, 0, -.4].forEach(y => {
      const k = put(scene, new THREE.CylinderGeometry(.0065, .0065, .075, 20), brass, s * (OW / 2 + .002), y, ZD);
      [-.0375, .0375].forEach(o => put(k, new THREE.SphereGeometry(.0065, 16, 8), brass, 0, o, 0, false));
    });

    doors.push({ pivot, s });
  });

  // battant droit : la baguette qui recouvre la fente et l'entrée de serrure
  const right = doors[1].pivot.children[0];
  const zA = DT + .005;
  put(right, new RoundedBoxGeometry(.032, dh - .012, .010, 3, .004), wood(.04, 1.3, Math.PI / 2), 0, 0, zA);
  const zE = zA + .0075;
  put(right, new THREE.CylinderGeometry(.03, .032, .005, 48), brass, 0, 0, zE).rotation.x = Math.PI / 2;
  put(right, new THREE.TorusGeometry(.031, .0026, 12, 64), brass, 0, 0, zE + .0025);
  put(right, new THREE.TorusGeometry(.021, .0012, 10, 48), brass, 0, 0, zE + .0026);
  const hole = new THREE.Shape(); hole.absarc(0, .005, .0055, 0, Math.PI * 2, false);
  const slot = new THREE.Shape(); slot.moveTo(-.0028, .002); slot.lineTo(.0028, .002); slot.lineTo(.0042, -.013); slot.lineTo(-.0042, -.013); slot.closePath();
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x020203 });
  [hole, slot].forEach(sh => put(right, new THREE.ShapeGeometry(sh, 24), holeMat, 0, 0, zE + .0027, false));
}

/* =========================================================
   Post-traitement : ce qui fait « photo » plutôt que « rendu »
   ========================================================= */
const FilmShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; varying vec2 vUv;
    float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main(){
      vec2 c = vUv - .5; float r2 = dot(c, c);
      vec2 off = c * r2 * .012;                         // légère aberration de l'objectif sur les bords
      vec3 col = vec3(texture2D(tDiffuse, vUv - off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + off).b);
      col *= mix(1., 1. - smoothstep(.06, .62, r2), .5); // vignetage
      float l = dot(col, vec3(.299, .587, .114));
      col = mix(col, col * vec3(.95, 1., 1.06), (1. - l) * .3); // ombres un peu froides
      float g = hash(floor(vUv * uRes) + fract(uTime * 7.31) * 417.) - .5;
      col += g * .05 * (.35 + .65 * (1. - abs(l * 2. - 1.)));  // grain de pellicule, surtout dans les tons moyens
      gl_FragColor = vec4(col, 1.);
    }`,
};
const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
let gtao = null;
if (HQ) {
  gtao = new GTAOPass(scene, camera, 1, 1);
  gtao.updateGtaoMaterial({ radius: .07, distanceExponent: 1.4, thickness: .08, scale: 1.15, samples: 16, distanceFallOff: 1 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 16 });
  gtao.blendIntensity = .95;
  composer.addPass(gtao);
}
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), .07, .7, 1.4);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const film = new ShaderPass(FilmShader);
composer.addPass(film);

/* =========================================================
   Caméra, interactions et ouverture
   ========================================================= */
const LOOK = new THREE.Vector3(.02, -.04, 0);
const YAW = .2, PITCH = .085;
let baseDist = 3;
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  composer.setPixelRatio(PR); composer.setSize(w, h);
  film.uniforms.uRes.value.set(w * PR, h * PR);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const vf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const needH = 1.45 / 2 / vf, needW = 1.5 / 2 / (vf * camera.aspect);
  baseDist = Math.max(needH, needW);
}
addEventListener('resize', resize);

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
ray.layers.enable(1);
let hovered = null, opened = null, openP = 0, openTarget = 0, cardShown = false, introT = 0;
let isOpen = false, unlockT = -1, rattleT = -1; // armoire fermée tant que le mot de passe n'est pas donné
const par = { x: 0, y: 0, tx: 0, ty: 0, active: false };

function pick(e) {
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
  par.tx = (e.clientX / innerWidth - .5) * 2; par.ty = (e.clientY / innerHeight - .5) * 2; par.active = true;
  if (isOpen && e.pointerType === 'mouse' && !opened) setHover(pick(e));
});
canvas.addEventListener('pointerleave', () => { par.active = false; if (!opened) setHover(null); });
let askedTilt = false;
canvas.addEventListener('pointerup', e => {
  if (!askedTilt && window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') {
    askedTilt = true; DeviceOrientationEvent.requestPermission().catch(() => {});
  }
  if (!isOpen || opened) return;
  const d = pick(e);
  if (!d) { setHover(null); return; }
  if (e.pointerType !== 'mouse' && hovered !== d) { setHover(d); return; } // 1er toucher : on montre la date
  activate(d);
});
addEventListener('deviceorientation', e => {
  if (e.gamma == null) return;
  par.tx = Math.max(-1, Math.min(1, e.gamma / 22)); par.ty = Math.max(-1, Math.min(1, (e.beta - 50) / 22)); par.active = true;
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

// carte HTML
const cardEl = document.getElementById('card');
let lastFocus = null;
function showCard(d) {
  const c = CONTENT[d.L.n] || {};
  document.getElementById('cardDay').textContent = d.L.n;
  document.getElementById('cardMonth').textContent = fmt(d.iso, { weekday: 'long' }) + ' · ' + fmt(d.iso, { month: 'long' });
  document.getElementById('cardMsg').textContent = c.message || 'Ton petit mot ici.';
  const ph = document.getElementById('cardPhoto');
  ph.innerHTML = c.photo ? `<img src="${c.photo}" alt="">` : 'ta photo';
  lastFocus = document.activeElement;
  cardEl.classList.add('show'); cardShown = true;
  setTimeout(() => document.getElementById('cardClose').focus({ preventScroll: true }), 60);
}
function hideCard() { cardEl.classList.remove('show'); cardShown = false; if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); }
document.getElementById('cardClose').addEventListener('click', closeDrawer);
cardEl.addEventListener('click', e => { if (e.target === cardEl) closeDrawer(); });
addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });

// mot de passe
const lockEl = document.getElementById('lock'), pwEl = document.getElementById('pw'), errEl = document.getElementById('pwErr');
const norm = s => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');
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
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  introT = Math.min(1, introT + dt / (RM ? .01 : 2.8));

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
    tmpA.set(d.g.position.x, d.g.position.y + .07, .66);
    const home = d.inner.localToWorld(tmpB.copy(d.cardHome.pos));
    d.card.position.lerpVectors(home, tmpA, lift);
    d.card.position.y += Math.sin(lift * Math.PI) * .09;
    d.card.quaternion.setFromEuler(new THREE.Euler(lerp(-Math.PI / 2, 0, lift), 0, Math.sin(lift * Math.PI) * -.18));
    if (openTarget && openP >= 1 && !cardShown) showCard(d);
    if (!openTarget && openP <= 0) {
      d.inner.attach(d.card); d.card.position.copy(d.cardHome.pos); d.card.rotation.copy(d.cardHome.rot);
      d.inner.position.z = 0; opened = null; setHover(null);
    }
  }

  // survol, ruban et petites secousses
  drawers.forEach(d => {
    const target = d === hovered ? 1 : 0;
    d.hover += (target - d.hover) * Math.min(1, dt * (RM ? 60 : 8));
    d.numMat.opacity = d.hover;
    d.rib.rotation.x = -d.hover * .26;
    let z = d.hover * .004;
    if (d.wiggle >= 0) { d.wiggle += dt; const t = d.wiggle; z += Math.sin(t * 26) * Math.exp(-t * 5) * .012 * (RM ? 0 : 1); if (t > 1.4) d.wiggle = -1; }
    if (d !== opened) d.inner.position.z = z;
  });

  // caméra : un peu de biais, comme quelqu'un debout devant le meuble
  if (!par.active && !RM) { const t = now / 1000; par.tx = Math.sin(t * .31) * .35; par.ty = Math.sin(t * .23) * .25; }
  par.x += (par.tx - par.x) * Math.min(1, dt * 2.5); par.y += (par.ty - par.y) * Math.min(1, dt * 2.5);
  const intro = easeOut(introT);
  const yaw = YAW * (.7 + .3 * intro) + par.x * .06, pitch = PITCH + par.y * .035;
  const dist = baseDist * lerp(1.32 - .18 * intro, 1, openK); // fermée : un pas en arrière ; ouverte : on s'approche
  const base = tmpA.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(LOOK);
  const look = tmpB.copy(LOOK);
  if (opened) {
    const k = ease((openP - .12) / .7), d = opened;
    const vf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), cwid = d.card.geometry.parameters.width, chei = d.card.geometry.parameters.height;
    const fit = Math.max(chei / (2 * vf * .62), cwid / (2 * vf * camera.aspect * .56));
    camPos.lerpVectors(base, tmpC.set(d.g.position.x, d.g.position.y + .085, .66 + fit), k);
    camLook.lerpVectors(look, tmpC.set(d.g.position.x, d.g.position.y + .07, .66), k);
    renderer.toneMappingExposure = 1 - .12 * k;
  } else { camPos.copy(base); camLook.copy(look); renderer.toneMappingExposure = 1; }
  camera.position.copy(camPos); camera.lookAt(camLook);

  film.uniforms.uTime.value = RM ? 0 : now / 1000;
  composer.render(dt);
  requestAnimationFrame(frame);
}

/* départ */
resize();
document.getElementById('hint').textContent = CAN_HOVER ? 'Survole un ruban pour voir sa date' : 'Touche un ruban pour voir sa date, puis touche encore pour ouvrir';
build().then(() => {
  buildSR();
  document.getElementById('loader').classList.add('gone');
  canvas.classList.add('ready');
  requestAnimationFrame(t => { last = t; frame(t); });
  setTimeout(() => { lockEl.classList.add('on'); if (CAN_HOVER) pwEl.focus({ preventScroll: true }); }, RM ? 0 : 1100);
}).catch(err => { console.error(err); document.getElementById('loader').textContent = 'Erreur de chargement'; });
