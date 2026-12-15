import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/* =========================================================
   Réglages et données (provisoires pour l'essai)
   ========================================================= */
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PREVIEW = new URLSearchParams(location.search).get('preview') === '1';
const TEX = '../../assets/textures/';
const CAN_HOVER = matchMedia('(hover: hover)').matches;

// Façade de 960 × 880 mm, cases de 320 × 220 mm
const CW = 320, RH = 220, FW = 960, FH = 880, GAP = 2;
const LAYOUT = [
  { n: 21, c: 0, r: 0, w: 2, h: 1 },
  { n: 17, c: 2, r: 0, w: 1, h: 2 },
  { n: 28, c: 0, r: 1, w: 1, h: 1 },
  { n: 14, c: 1, r: 1, w: 1, h: 1 },
  { n: 23, c: 0, r: 2, w: 1, h: 2 },
  { n: 31, c: 1, r: 2, w: 2, h: 1, special: true },
  { n: 19, c: 1, r: 3, w: 1, h: 1 },
  { n: 30, c: 2, r: 3, w: 1, h: 1 },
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
const CENTER_Y = .37, VIEW_H = 2.02, VIEW_W = 1.9;
const CONTENT = {}; // { 14: { photo: 'photos/14.jpg', message: '...' } } — à remplir plus tard

const isoOf = n => (n >= 14 ? `2026-12-${String(n).padStart(2, '0')}` : `2027-01-${String(n).padStart(2, '0')}`);
const fmt = (iso, o) => new Intl.DateTimeFormat('fr-FR', { ...o, timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
const today = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const openable = iso => PREVIEW || iso <= today;

/* =========================================================
   Rendu
   ========================================================= */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(26, 1, 0.01, 20);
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
function drawFoil(ctx) {
  ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const P = (d, w = 2) => { ctx.lineWidth = w * 1.55; ctx.stroke(new Path2D(d)); };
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
      for (let x = a + 7; x < b - 10; x += 15) { ctx.lineWidth = 1.25; ctx.strokeRect(x, y, 7, 13); }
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
    const rr = (i, lw) => { ctx.lineWidth = lw * 1.5; ctx.beginPath(); ctx.roundRect(x + i, y + i, w - 2 * i, h - 2 * i, 3); ctx.stroke(); };
    rr(15, 1.7);
    if (L.special) {
      rr(23, 1);
      [[x + 23, y + 23], [x + w - 23, y + 23], [x + 23, y + h - 23], [x + w - 23, y + h - 23]].forEach(([cx, cy]) => F(`M${cx} ${cy - 6}L${cx + 6} ${cy}L${cx} ${cy + 6}L${cx - 6} ${cy}Z`));
    }
  });
}

// Dorure de la grande case du pignon : montagnes, sapins, traces de ski et étoiles
function drawGableFoil(ctx, W, H) {
  ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const P = (d, w = 2) => { ctx.lineWidth = w * 1.55; ctx.stroke(new Path2D(d)); };
  const F = d => ctx.fill(new Path2D(d));
  const alpha = (a, fn) => { ctx.save(); ctx.globalAlpha = a; fn(); ctx.restore(); };
  const c = W / 2;
  // liserés qui suivent le triangle (y mesuré depuis la pointe)
  const tri = d => { const yb = H - d, hw = yb / TP - d / SP; return [[c - hw, yb], [c + hw, yb], [c, d / CP]]; };
  const triPath = d => { const p = tri(d); return `M${p[0][0]} ${p[0][1]}L${p[1][0]} ${p[1][1]}L${p[2][0]} ${p[2][1]}Z`; };
  ctx.lineWidth = 1.7 * 1.5; ctx.stroke(new Path2D(triPath(15)));
  ctx.lineWidth = 1.5; ctx.stroke(new Path2D(triPath(23)));
  tri(23).forEach(([x, y]) => F(`M${x} ${y - 6}L${x + 6} ${y}L${x} ${y + 6}L${x - 6} ${y}Z`));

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

function makeFoil(Wmm = FW, Hmm = FH, draw = drawFoil) {
  const K = 2.4; // pixels par millimètre
  const mk = () => { const c = document.createElement('canvas'); c.width = Math.round(Wmm * K); c.height = Math.round(Hmm * K); return c; };
  const a = mk(), ac = a.getContext('2d');
  ac.fillStyle = '#000'; ac.fillRect(0, 0, a.width, a.height);
  const art = mk(), artc = art.getContext('2d');
  artc.scale(K, K); draw(artc, Wmm, Hmm);
  ac.drawImage(art, 0, 0);
  const b = mk(), bc = b.getContext('2d');
  bc.fillStyle = '#000'; bc.fillRect(0, 0, b.width, b.height);
  bc.filter = 'blur(1.6px)'; bc.drawImage(art, 0, 0);
  const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = ANISO; return t; };
  return { alpha: tex(a), bump: tex(b) };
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
const stitchTex = () => textTex(256, 256, (x, w, h) => {
  x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
  x.strokeStyle = '#fff'; x.lineWidth = 5; x.setLineDash([13, 9]); x.lineCap = 'round';
  x.beginPath(); x.moveTo(22, 0); x.lineTo(22, h); x.moveTo(w - 22, 0); x.lineTo(w - 22, h); x.stroke();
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

// Bois de bout des rondins : cernes, fentes de séchage, écorce
function endGrainTex(seed) {
  const t = textTex(512, 512, (x, w, h) => {
    let s = seed; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    const cx = w / 2 + (rnd() - .5) * 36, cy = h / 2 + (rnd() - .5) * 36;
    const g = x.createRadialGradient(cx, cy, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, '#b78759'); g.addColorStop(.55, '#a8774d'); g.addColorStop(.84, '#8a5a37'); g.addColorStop(.895, '#4a2e1a'); g.addColorStop(1, '#22150c');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    const p1 = rnd() * 6, p2 = rnd() * 6;
    for (let r = 6; r < w * .425; r += 4 + rnd() * 8) {
      x.strokeStyle = `rgba(72,40,20,${.16 + rnd() * .3})`; x.lineWidth = .8 + rnd() * 2.2;
      x.beginPath();
      for (let a = 0; a <= 72; a++) {
        const t = a / 72 * Math.PI * 2, rr = r * (1 + .035 * Math.sin(3 * t + p1) + .02 * Math.sin(5 * t + p2));
        const px = cx + Math.cos(t) * rr, py = cy + Math.sin(t) * rr; a ? x.lineTo(px, py) : x.moveTo(px, py);
      }
      x.stroke();
    }
    x.strokeStyle = 'rgba(28,15,7,.75)';
    for (let k = 0, n = 2 + Math.floor(rnd() * 2); k < n; k++) {
      const t = rnd() * Math.PI * 2; let r = 24 + rnd() * 50; x.lineWidth = 2.6 + rnd() * 2;
      x.beginPath(); x.moveTo(cx + Math.cos(t) * r, cy + Math.sin(t) * r);
      for (; r < w * .45; r += 14) { const tt = t + (rnd() - .5) * .09; x.lineTo(cx + Math.cos(tt) * r, cy + Math.sin(tt) * r); }
      x.stroke();
    }
    x.fillStyle = 'rgba(60,32,16,.85)'; x.beginPath(); x.arc(cx, cy, 5, 0, 7); x.fill();
  });
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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

// Lambrequin : planche festonnée et ajourée qui pend sous la rive du toit
function lambrequinShape(L) {
  const s = new THREE.Shape(), lw = .048, n = Math.floor(L / lw), off = (L - n * lw) / 2, top = -.011, D = .04;
  s.moveTo(0, 0); s.lineTo(L, 0); s.lineTo(L, top); s.lineTo(off + n * lw, top);
  for (let i = n - 1; i >= 0; i--) {
    const x0 = off + i * lw, x1 = x0 + lw, m = x0 + lw / 2;
    s.bezierCurveTo(x1 - lw * .02, -D * .62, m + lw * .2, -D, m, -D);
    s.bezierCurveTo(m - lw * .2, -D, x0 + lw * .02, -D * .62, x0, top);
    const h = new THREE.Path(); h.absarc(m, -.022, .0058, 0, Math.PI * 2, true); s.holes.push(h);
    if (i > 0) { const k = new THREE.Path(); k.moveTo(x0, -.004); k.lineTo(x0 + .0035, -.0075); k.lineTo(x0, -.011 + .0005); k.lineTo(x0 - .0035, -.0075); k.closePath(); s.holes.push(k); }
  }
  s.lineTo(0, top); s.closePath();
  return s;
}

// Le chalet : rondins croisés aux angles, pignon, toit enneigé, lambrequins et étoile de faîtage
function buildChalet(face, { wood, goldSolid, rep, walD, walN, walR, velN, dark }) {
  const add = (m, parent = face) => { m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  let seed = 11; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;

  // rondins
  const endMats = [3, 17, 29, 41].map(k => { const t = endGrainTex(k); return new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 1.4, roughness: .84 }); });
  const logMat = (len, r) => {
    const u = len * 1.6, v = 2 * Math.PI * r * 1.6;
    return new THREE.MeshPhysicalMaterial({ map: rep(walD, u, v), color: 0x93603d, normalMap: rep(walN, u, v), roughnessMap: rep(walR, u, v), roughness: .7, clearcoat: .2, clearcoatRoughness: .45 });
  };
  const log = (axis, len, r, x, y, z) => {
    const g = new THREE.CylinderGeometry(r, r, len, 40, 1);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i)); // le fil suit le rondin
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
  add(new THREE.Mesh(wg, wood(1, 1)));
  // couvre-joints verticaux
  const batten = wood(.02, 1);
  for (let x = -.6; x <= .601; x += .1) {
    const ytop = ROOF_U - Math.abs(x) * TP + .01, ybot = WALL_TOP - .012;
    const caseTop = GABLE.base + GABLE.H - Math.abs(x) * TP + .01;
    const segs = Math.abs(x) < GABLE.hb + .01 ? [[Math.max(ybot, caseTop), ytop]] : [[ybot, ytop]];
    segs.forEach(([a, b]) => { if (b - a > .02) { const m = add(new THREE.Mesh(new RoundedBoxGeometry(.018, b - a, .008, 2, .003), batten)); m.position.set(x, (a + b) / 2, 0); } });
  }
  const gc = new THREE.Mesh(new THREE.ShapeGeometry(roundedShape(gableTri(-.004, GABLE.base), .014)), dark); gc.position.z = -.31; face.add(gc);

  // toit (côté droit, puis son miroir)
  const at = (s, h) => [CP * s + SP * h, ROOF_U - SP * s + CP * h];
  const Lr = EAVE_X / CP, EXT = .2, SN = .07;
  const snowMat = new THREE.MeshPhysicalMaterial({ color: 0xf2f5fa, roughness: .8, normalMap: rep(velN, 3, 3), normalScale: new THREE.Vector2(.3, .3), sheen: .6, sheenColor: new THREE.Color(0xd6e4ff), sheenRoughness: .8 });
  const side = new THREE.Group();
  const bl = Lr + EXT, [bx, by] = at((Lr - EXT) / 2, BT / 2);
  const board = add(new THREE.Mesh(new RoundedBoxGeometry(bl, BT, .05, 3, .008), wood(bl, BT)), side);
  board.position.set(bx, by, .06); board.rotation.z = -PITCH;
  [BT * .22, -BT * .22].forEach(o => { const [fx, fy] = at((Lr - EXT) / 2, BT / 2 + o); const f = new THREE.Mesh(new THREE.BoxGeometry(bl - .05, .0035, .003), goldSolid); f.position.set(fx, fy, .0865); f.rotation.z = -PITCH; side.add(f); });
  const [sx, sy] = at((Lr - .06) / 2, BT * .45);
  const slab = add(new THREE.Mesh(new THREE.BoxGeometry(Lr + .06, BT * .8, .5), wood(Lr, .5)), side); slab.position.set(sx, sy, -.215); slab.rotation.z = -PITCH;
  const [nx, ny] = at((Lr - .08) / 2, BT + SN / 2 - .014);
  const snow = add(new THREE.Mesh(new RoundedBoxGeometry(Lr + .12, SN, .56, 5, .03), snowMat), side); snow.position.set(nx, ny, .095 - .28); snow.rotation.z = -PITCH;
  const s0 = .05 / CP, s1 = (EAVE_X - .03) / CP;
  const lg = new THREE.ExtrudeGeometry(lambrequinShape(s1 - s0), { depth: .008, bevelEnabled: true, bevelThickness: .0015, bevelSize: .0012, bevelSegments: 2, curveSegments: 10 });
  const lam = add(new THREE.Mesh(lg, wood(1, 1)), side);
  const [lx, ly] = at(s0, .004); lam.position.set(lx, ly, .062); lam.rotation.z = -PITCH;
  const left = side.clone(); left.scale.x = -1; left.position.z = -.004;
  face.add(side, left);

  // étoile dorée au faîtage
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .02 : .05; i ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  star.closePath();
  const sgeo = new THREE.ExtrudeGeometry(star, { depth: .008, bevelEnabled: true, bevelThickness: .005, bevelSize: .004, bevelSegments: 3 }); sgeo.center();
  const st = add(new THREE.Mesh(sgeo, goldSolid)); st.position.set(0, ROOF_U + (BT + SN - .014) / CP + .06, .03);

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
  const [hdr, velN, velR, velD, walD, walN, walR] = await Promise.all([
    loadHDR(TEX + 'brown_photostudio_02_1k.hdr'),
    loadTex(TEX + 'velour_velvet_nor_gl_1k.jpg'), loadTex(TEX + 'velour_velvet_rough_1k.jpg'), loadTex(TEX + 'velour_velvet_diff_1k.jpg', true),
    loadTex(TEX + 'american_walnut_veneer_diff_1k.jpg', true), loadTex(TEX + 'american_walnut_veneer_nor_gl_1k.jpg'), loadTex(TEX + 'american_walnut_veneer_rough_1k.jpg'),
  ]);

  // Éclairage : studio photo réel + une lumière principale chaude
  const pmrem = new THREE.PMREMGenerator(renderer);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = .5;
  hdr.dispose(); pmrem.dispose();
  const key = new THREE.DirectionalLight(0xfff0dc, 2.1);
  key.position.set(-.7, .95 + CENTER_Y, 1.4); key.target.position.set(0, CENTER_Y, 0); scene.add(key.target);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -1.15, right: 1.15, top: 1.15, bottom: -1.15, near: .1, far: 4.5 });
  key.shadow.bias = -.0004; key.shadow.normalBias = .002; key.shadow.radius = 4;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbcd0ff, .5); rim.position.set(1, .2, .8); scene.add(rim);

  // Matières
  const rep = (t, x, y) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };
  const velvet = (w, h, color, sheen) => new THREE.MeshPhysicalMaterial({
    color, roughness: 1, roughnessMap: rep(velR, w * 5, h * 5), normalMap: rep(velN, w * 5, h * 5), normalScale: new THREE.Vector2(.9, .9),
    sheen: 1, sheenColor: new THREE.Color(sheen), sheenRoughness: .55,
  });
  const wood = (w, h) => new THREE.MeshPhysicalMaterial({
    map: rep(walD, w * 1.6, h * 1.6), color: 0x9a6440, normalMap: rep(walN, w * 1.6, h * 1.6), roughnessMap: rep(walR, w * 1.6, h * 1.6),
    roughness: .6, clearcoat: .55, clearcoatRoughness: .28,
  });
  const goldSolid = new THREE.MeshStandardMaterial({ color: 0xe6c27a, metalness: 1, roughness: .26 });
  foil = makeFoil();
  const foilMat = new THREE.MeshStandardMaterial({
    color: 0xf2d08a, metalness: 1, roughness: .22, alphaMap: foil.alpha, bumpMap: foil.bump, bumpScale: 3,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  });
  const ribbonMat = new THREE.MeshPhysicalMaterial({
    map: rep(velD, 1, 1), color: 0x7a2a3a, roughness: 1, roughnessMap: rep(velR, 1, 1), normalMap: rep(velN, .6, .6), normalScale: new THREE.Vector2(.5, .5),
    sheen: 1, sheenColor: new THREE.Color(0xd06a7e), sheenRoughness: .5, side: THREE.DoubleSide,
  });
  const stitchMat = new THREE.MeshStandardMaterial({ color: 0xe8c983, metalness: .9, roughness: .4, alphaMap: stitchTex(), transparent: true, depthWrite: false });

  const face = new THREE.Group(); scene.add(face);

  // Fond sombre derrière les tiroirs, puis le chalet autour
  const dark = new THREE.MeshStandardMaterial({ color: 0x020409, roughness: 1 });
  const cavity = new THREE.Mesh(new THREE.PlaneGeometry(.98, .9), dark);
  cavity.position.z = -.34; face.add(cavity);
  buildChalet(face, { wood, goldSolid, rep, walD, walN, walR, velN, dark });

  // Tiroirs
  const ribbonCurve = new THREE.CatmullRomCurve3([
    [0, 0, 0], [0, .006, .009], [0, .001, .019], [0, -.010, .0235], [0, -.056, .0225], [0, -.067, .018], [0, -.072, .009], [0, -.070, 0],
  ].map(p => new THREE.Vector3(...p)), false, 'catmullrom', .35);
  const RW = .04;
  const ribbonGeo = (() => {
    const segs = 64, across = 8, pts = ribbonCurve.getSpacedPoints(segs), pos = [], uv = [], idx = [];
    pts.forEach((p, i) => {
      for (let j = 0; j <= across; j++) {
        const u = j / across, k = 2 * u - 1;
        const bulge = (1 - k * k) * .0018 * Math.min(1, p.z / .01); // le tissu se bombe légèrement
        pos.push(k * RW / 2 * (1 - .06 * (1 - k * k)), p.y, p.z + bulge);
        uv.push(u, i / segs * 1.8);
      }
    });
    const row = across + 1;
    for (let i = 0; i < segs; i++) for (let j = 0; j < across; j++) {
      const a = i * row + j, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  })();

  LAYOUT.forEach(L => {
    const x0 = L.c * CW + GAP, y0 = L.r * RH + GAP, w = L.w * CW - 2 * GAP, h = L.h * RH - 2 * GAP;
    const fw = w / 1000, fh = h / 1000, T = .022;
    const g = new THREE.Group(); g.position.set((x0 + w / 2) / 1000 - .48, .44 - (y0 + h / 2) / 1000, 0); face.add(g);
    const inner = new THREE.Group(); g.add(inner);

    const front = new THREE.Mesh(new RoundedBoxGeometry(fw, fh, T, 4, .007), velvet(fw, fh, 0x0d2c86, 0x4a74de));
    front.castShadow = front.receiveShadow = true; inner.add(front);

    const pg = new THREE.PlaneGeometry(fw, fh), uv = pg.attributes.uv;
    const u0 = x0 / FW, u1 = (x0 + w) / FW, v0 = 1 - (y0 + h) / FH, v1 = 1 - y0 / FH;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    const foilMesh = new THREE.Mesh(pg, foilMat); foilMesh.position.z = T / 2 + .0004; foilMesh.receiveShadow = true; inner.add(foilMesh);

    // ruban
    const rib = new THREE.Group(); rib.position.set(0, fh / 2 - .026, T / 2); inner.add(rib);
    const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat); ribbon.castShadow = true; rib.add(ribbon);
    const stitch = new THREE.Mesh(new THREE.PlaneGeometry(RW * .92, .05), stitchMat); stitch.position.set(0, -.033, .0252); rib.add(stitch);
    const numMat = new THREE.MeshStandardMaterial({ color: 0xf0cf86, metalness: 1, roughness: .28, alphaMap: numberTex(L.n), transparent: true, opacity: 0, depthWrite: false });
    const num = new THREE.Mesh(new THREE.PlaneGeometry(.034, .034), numMat); num.position.set(0, -.033, .0255); rib.add(num);
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(.075, .095), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(0, -.032, .03); rib.add(hit);

    // caisson du tiroir (visible à l'ouverture)
    const Dp = .27, t = .008, bw = fw - .026, bh = fh - .032, by = -.004, zb = -T / 2 - Dp / 2;
    const bm = wood(bw, Dp);
    [[-bw / 2 + t / 2, by, zb, t, bh, Dp], [bw / 2 - t / 2, by, zb, t, bh, Dp], [0, by, -T / 2 - Dp + t / 2, bw, bh, t], [0, by - bh / 2 + t / 2, zb, bw, t, Dp]].forEach(([x, y, z, a, b, c]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), bm); m.position.set(x, y, z); m.receiveShadow = m.castShadow = true; inner.add(m);
    });
    const lining = new THREE.Mesh(new THREE.PlaneGeometry(bw - 2 * t, Dp - t), velvet(bw, Dp, 0x5e1222, 0xff8f9c));
    lining.rotation.x = -Math.PI / 2; lining.position.set(0, by - bh / 2 + t + .0005, zb + t / 2); lining.receiveShadow = true; inner.add(lining);
    const cw = Math.min(.17, bw * .78), chh = cw * 800 / 720;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(cw, chh), new THREE.MeshStandardMaterial({ map: cardTex(L), roughness: .85 }));
    const cardBack = new THREE.Mesh(new THREE.PlaneGeometry(cw, chh), new THREE.MeshStandardMaterial({ color: 0xf2e8d4, roughness: .9 }));
    cardBack.rotation.y = Math.PI; card.add(cardBack);
    const cardHome = { pos: new THREE.Vector3(0, by - bh / 2 + t + .003, zb + .01), rot: new THREE.Euler(-Math.PI / 2, 0, 0) };
    card.position.copy(cardHome.pos); card.rotation.copy(cardHome.rot); card.castShadow = true; card.receiveShadow = true;
    inner.add(card);

    const d = { L, g, inner, front, rib, numMat, card, cardHome, iso: isoOf(L.n), hover: 0, hoverT: 0, wiggle: -1, slide: 0 };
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
    const front = new THREE.Mesh(fg, velvet(1, 1, 0x0d2c86, 0x4a74de)); front.castShadow = front.receiveShadow = true; inner.add(front);

    const gf = makeFoil(GABLE.hb * 2000, H * 1000, drawGableFoil);
    const gFoilMat = foilMat.clone(); gFoilMat.alphaMap = gf.alpha; gFoilMat.bumpMap = gf.bump;
    const pg = new THREE.ShapeGeometry(roundedShape(gableTri(.002, yo), .012), 6), uv = pg.attributes.uv, pos = pg.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + GABLE.hb) / (2 * GABLE.hb), (pos.getY(i) - yo) / H);
    const foilMesh = new THREE.Mesh(pg, gFoilMat); foilMesh.position.z = T / 2 + .0004; foilMesh.receiveShadow = true; inner.add(foilMesh);

    const rib = new THREE.Group(); rib.position.set(0, yo + H - .11, T / 2); inner.add(rib);
    const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat); ribbon.castShadow = true; rib.add(ribbon);
    const stitch = new THREE.Mesh(new THREE.PlaneGeometry(RW * .92, .05), stitchMat); stitch.position.set(0, -.033, .0252); rib.add(stitch);
    const numMat = new THREE.MeshStandardMaterial({ color: 0xf0cf86, metalness: 1, roughness: .28, alphaMap: numberTex(L.n), transparent: true, opacity: 0, depthWrite: false });
    const num = new THREE.Mesh(new THREE.PlaneGeometry(.034, .034), numMat); num.position.set(0, -.033, .0255); rib.add(num);
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(.075, .095), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(0, -.032, .03); rib.add(hit);

    // tiroir : fond triangulaire et plancher garni de velours (ouvert sur le dessus pour laisser sortir la carte)
    const Dp = .27, t = .008, zb = -T / 2 - Dp / 2, bm = wood(1, 1);
    const backM = new THREE.Mesh(new THREE.ShapeGeometry(roundedShape(gableTri(.013, yo), .01)), bm); backM.position.z = -T / 2 - Dp + .001; backM.receiveShadow = true; inner.add(backM);
    const floorY = yo + .013 + t, fw = 2 * ((H - .013 - t) / TP - (.013 + t) / SP) - .01;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(fw + .01, t, Dp), bm); floor.position.set(0, floorY - t / 2, zb); floor.castShadow = floor.receiveShadow = true; inner.add(floor);
    const lining = new THREE.Mesh(new THREE.PlaneGeometry(fw, Dp - t), velvet(fw, Dp, 0x5e1222, 0xff8f9c));
    lining.rotation.x = -Math.PI / 2; lining.position.set(0, floorY + .0005, zb + t / 2); lining.receiveShadow = true; inner.add(lining);
    const cw = .17, chh = cw * 800 / 720;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(cw, chh), new THREE.MeshStandardMaterial({ map: cardTex(L), roughness: .85 }));
    const cardBack = new THREE.Mesh(new THREE.PlaneGeometry(cw, chh), new THREE.MeshStandardMaterial({ color: 0xf2e8d4, roughness: .9 }));
    cardBack.rotation.y = Math.PI; card.add(cardBack);
    const cardHome = { pos: new THREE.Vector3(0, floorY + .003, zb + .01), rot: new THREE.Euler(-Math.PI / 2, 0, 0) };
    card.position.copy(cardHome.pos); card.rotation.copy(cardHome.rot); card.castShadow = true; card.receiveShadow = true;
    inner.add(card);

    const d = { L, g, inner, front, rib, numMat, card, cardHome, iso: isoOf(L.n), hover: 0, hoverT: 0, wiggle: -1, slide: 0 };
    [front, ribbon, hit].forEach(m => { m.userData.d = d; pickables.push(m); });
    drawers.push(d);
  }
}

/* =========================================================
   Caméra, interactions et ouverture
   ========================================================= */
let baseDist = 3;
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const vf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const needH = VIEW_H / 2 / vf, needW = VIEW_W / 2 / (vf * camera.aspect);
  baseDist = Math.max(needH, needW) * 1.06;
}
addEventListener('resize', resize);

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let hovered = null, opened = null, openP = 0, openTarget = 0, cardShown = false, introT = 0;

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
  if (e.pointerType === 'mouse' && !opened) setHover(pick(e));
});
canvas.addEventListener('pointerleave', () => { if (!opened) setHover(null); });
canvas.addEventListener('pointerup', e => {
  if (opened) return;
  const d = pick(e);
  if (!d) { setHover(null); return; }
  if (e.pointerType !== 'mouse' && hovered !== d) { setHover(d); return; } // 1er toucher : on montre la date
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
    if (openTarget && openP >= 1 && !cardShown) showCard(d);
    if (!openTarget && openP <= 0) {
      d.inner.attach(d.card); d.card.position.copy(d.cardHome.pos); d.card.rotation.copy(d.cardHome.rot);
      d.inner.position.z = 0; opened = null; setHover(null);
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
  });

  // caméra : vue de face fixe (ni curseur, ni dérive), pour que l'or ne bouge pas
  const intro = easeOut(introT);
  const base = tmpA.set(0, CENTER_Y + .005, baseDist * (1.16 - .16 * intro));
  const look = tmpB.set(0, CENTER_Y, 0);
  if (opened) {
    const k = ease((openP - .12) / .7), d = opened;
    const vf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), cwid = d.card.geometry.parameters.width, chei = d.card.geometry.parameters.height;
    const fit = Math.max(chei / (2 * vf * .62), cwid / (2 * vf * camera.aspect * .56));
    camPos.lerpVectors(base, new THREE.Vector3(d.g.position.x, d.g.position.y + .085, .66 + fit), k);
    camLook.lerpVectors(look, new THREE.Vector3(d.g.position.x, d.g.position.y + .07, .66), k);
    renderer.toneMappingExposure = 1.05 - .12 * k;
  } else { camPos.copy(base); camLook.copy(look); renderer.toneMappingExposure = 1.05; }
  camera.position.copy(camPos); camera.lookAt(camLook);

  renderer.render(scene, camera);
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
}).catch(err => { console.error(err); document.getElementById('loader').textContent = 'Erreur de chargement'; });
