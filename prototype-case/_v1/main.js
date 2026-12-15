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
  { n: 25, c: 1, r: 2, w: 2, h: 1, special: true },
  { n: 19, c: 1, r: 3, w: 1, h: 1 },
  { n: 30, c: 2, r: 3, w: 1, h: 1 },
];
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

function makeFoil() {
  const K = 2.4; // pixels par millimètre
  const mk = () => { const c = document.createElement('canvas'); c.width = Math.round(FW * K); c.height = Math.round(FH * K); return c; };
  const a = mk(), ac = a.getContext('2d');
  ac.fillStyle = '#000'; ac.fillRect(0, 0, a.width, a.height);
  const art = mk(), artc = art.getContext('2d');
  artc.scale(K, K); drawFoil(artc);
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
  key.position.set(-.7, .95, 1.4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -.75, right: .75, top: .7, bottom: -.7, near: .1, far: 4 });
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

  // Caisson : fond sombre et cadre en noyer
  const cavity = new THREE.Mesh(new THREE.PlaneGeometry(.98, .9), new THREE.MeshStandardMaterial({ color: 0x020409, roughness: 1 }));
  cavity.position.z = -.34; face.add(cavity);
  const B = .07, D = .38, Z0 = .022;
  [[0, .44 + B / 2, FW / 1000 + 2 * B, B], [0, -.44 - B / 2, FW / 1000 + 2 * B, B], [-.48 - B / 2, 0, B, FH / 1000], [.48 + B / 2, 0, B, FH / 1000]].forEach(([x, y, w, h]) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, D, 4, .008), wood(w, h));
    m.position.set(x, y, Z0 - D / 2); m.castShadow = m.receiveShadow = true; face.add(m);
  });
  [[0, .44 + .013, .96 + .026, .004], [0, -.44 - .013, .96 + .026, .004], [-.48 - .013, 0, .004, .88 + .03], [.48 + .013, 0, .004, .88 + .03]].forEach(([x, y, w, h]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .004), goldSolid); m.position.set(x, y, Z0 + .001); face.add(m);
  });
  [[0, .44 + B - .012, .96 + 2 * B - .024, .003], [0, -.44 - B + .012, .96 + 2 * B - .024, .003], [-.48 - B + .012, 0, .003, .88 + 2 * B - .024], [.48 + B - .012, 0, .003, .88 + 2 * B - .024]].forEach(([x, y, w, h]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .003), goldSolid); m.position.set(x, y, Z0 + .001); face.add(m);
  });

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
  const needH = 1.04 / 2 / vf, needW = 1.14 / 2 / (vf * camera.aspect);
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
  const base = tmpA.set(0, .005, baseDist * (1.16 - .16 * intro));
  const look = tmpB.set(0, 0, 0);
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
