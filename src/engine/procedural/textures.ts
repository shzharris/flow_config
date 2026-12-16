import * as THREE from 'three';
import { createRng, rngRange } from './prng';

const textureCache = new Map<string, THREE.CanvasTexture>();
const textureSetCache = new Map<string, BotanicalTextureSet>();

export interface BotanicalTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  alphaMap?: THREE.CanvasTexture;
}

export type StemSkinStyle = 'herbaceous' | 'rose-blush' | 'woody-bark' | 'straw-culm';

/**
 * Converts a grayscale height canvas into a tangent-space Three.js normalMap via Sobel filter.
 * Gives wood grain, quilted fabric, and stem epidermis crisp directional sunlight shading!
 */
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength = 2.4,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const [outCanvas, outCtx] = makeCanvas(w, h);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dZ = 1.0;
      const invLen = 1 / Math.hypot(dX, dY, dZ);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dZ * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export type PetalStyle =
  | 'velvet-round'   // rose, ranunculus
  | 'ruffled-silk'   // peony, cosmos
  | 'cupped-waxy'    // tulip, calla-lily
  | 'narrow-ray'     // daisy, sunflower
  | 'speckled-lily'  // lily
  | 'veined-bract';  // hydrangea

export type LeafStyle =
  | 'eucalyptus'
  | 'fern-pinna'
  | 'ivy-lobed'
  | 'olive-lance'
  | 'serrated-rose';

function getOrCreate(key: string, builder: () => THREE.CanvasTexture): THREE.CanvasTexture {
  const existing = textureCache.get(key);
  if (existing) return existing;
  const tex = builder();
  textureCache.set(key, tex);
  return tex;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function mixHex(hexA: string, hexB: string, t: number): string {
  const ca = new THREE.Color(hexA);
  const cb = new THREE.Color(hexB);
  ca.lerp(cb, Math.max(0, Math.min(1, t)));
  return `#${ca.getHexString()}`;
}

/**
 * Generates a high-resolution (512x512) PBR botanical petal texture set:
 * - map: rich multi-stop pigment gradient, cellular watercolor mottling, translucent vein network
 * - bumpMap: fine longitudinal silk striations, central rib, and subtle crease relief
 * - alphaMap: crisp organic scalloped/notched botanical edge silhouette
 */
export function createBotanicalPetalTextureSet(
  style: PetalStyle,
  primaryHex: string,
  secondaryHex: string,
  throatHex: string,
  seed: number
): BotanicalTextureSet {
  const key = `pbr-petal-v2:${style}:${primaryHex}:${secondaryHex}:${throatHex}:${seed & 7}`;
  const cached = textureSetCache.get(key);
  if (cached) return cached;

  const size = 512;
  const rng = createRng('pbrPetalV2', style, primaryHex, seed & 7);

  // ==================== 1. DIFFUSE MAP (Richer oil-painting velvety pigment, less white-wash) ====================
  const [mapCanvas, mCtx] = makeCanvas(size, size);
  const lightTip = mixHex(primaryHex, '#fffaf2', style === 'velvet-round' ? 0.1 : 0.16);
  const deepBase = mixHex(secondaryHex, throatHex, style === 'speckled-lily' ? 0.55 : 0.45);
  const richMid = mixHex(primaryHex, secondaryHex, 0.24);

  // Richer botanical pigment transition (deep saturated throat -> velvety mid -> softly luminous rim)
  const vGrad = mCtx.createLinearGradient(0, size, 0, 0);
  vGrad.addColorStop(0.0, deepBase);
  vGrad.addColorStop(0.28, mixHex(secondaryHex, deepBase, 0.22));
  vGrad.addColorStop(0.64, richMid);
  vGrad.addColorStop(0.92, primaryHex);
  vGrad.addColorStop(1.0, lightTip);
  mCtx.fillStyle = vGrad;
  mCtx.fillRect(0, 0, size, size);

  // Deep velvety throat shadow & color concentration near base
  const throatGrad = mCtx.createRadialGradient(size * 0.5, size * 0.96, 10, size * 0.5, size * 0.92, size * 0.54);
  throatGrad.addColorStop(0, mixHex(throatHex, deepBase, 0.5));
  throatGrad.addColorStop(0.6, 'rgba(0,0,0,0)');
  mCtx.globalAlpha = style === 'cupped-waxy' ? 0.55 : 0.48;
  mCtx.fillStyle = throatGrad;
  mCtx.fillRect(0, 0, size, size);

  // Subtle lush velvet blush along outer petal curvature
  if (style === 'velvet-round' || style === 'ruffled-silk' || style === 'veined-bract') {
    const rimGrad = mCtx.createRadialGradient(size * 0.5, size * 0.56, size * 0.18, size * 0.5, size * 0.5, size * 0.56);
    rimGrad.addColorStop(0, 'rgba(255,255,255,0)');
    rimGrad.addColorStop(0.72, 'rgba(255,255,255,0)');
    rimGrad.addColorStop(1, mixHex(secondaryHex, deepBase, 0.3));
    mCtx.globalAlpha = 0.26;
    mCtx.fillStyle = rimGrad;
    mCtx.fillRect(0, 0, size, size);
  }

  // Organic painterly pigment clouds (velvety oil-painting tonal depth)
  for (let i = 0; i < 32; i++) {
    const cx = rngRange(rng, 36, size - 36);
    const cy = rngRange(rng, 36, size - 36);
    const r = rngRange(rng, 42, 136);
    const rad = mCtx.createRadialGradient(cx, cy, 4, cx, cy, r);
    rad.addColorStop(0, i % 3 === 0 ? lightTip : deepBase);
    rad.addColorStop(1, 'rgba(255,255,255,0)');
    mCtx.globalAlpha = rngRange(rng, 0.06, 0.15);
    mCtx.fillStyle = rad;
    mCtx.beginPath();
    mCtx.arc(cx, cy, r, 0, Math.PI * 2);
    mCtx.fill();
  }

  // Fine botanical vein network fanning gracefully from base to tip
  const veinCount = style === 'narrow-ray' ? 7 : style === 'veined-bract' ? 15 : 19;
  for (let i = 0; i < veinCount; i++) {
    const frac = (i / (veinCount - 1)) * 2 - 1;
    const startX = size * 0.5 + frac * size * 0.08;
    const ctrlX = size * 0.5 + frac * size * 0.34 + rngRange(rng, -8, 8);
    const endX = size * 0.5 + frac * size * 0.46 + rngRange(rng, -10, 10);
    const endY = size * (0.04 + Math.abs(frac) * 0.14);

    mCtx.globalAlpha = style === 'veined-bract' ? 0.3 : 0.18;
    mCtx.strokeStyle = deepBase;
    mCtx.lineWidth = Math.abs(frac) < 0.15 ? 2.6 : 1.5;
    mCtx.beginPath();
    mCtx.moveTo(startX, size);
    mCtx.quadraticCurveTo(ctrlX, size * 0.52, endX, endY);
    mCtx.stroke();

    mCtx.globalAlpha = 0.12;
    mCtx.strokeStyle = '#fff9ee';
    mCtx.lineWidth = 1.0;
    mCtx.beginPath();
    mCtx.moveTo(startX + 1.5, size);
    mCtx.quadraticCurveTo(ctrlX + 1.5, size * 0.52, endX + 1.5, endY);
    mCtx.stroke();

    if (style === 'veined-bract' && i % 2 === 0) {
      mCtx.globalAlpha = 0.2;
      mCtx.strokeStyle = deepBase;
      mCtx.lineWidth = 1.0;
      for (let k = 1; k <= 3; k++) {
        const t = k * 0.24;
        const bx = (1 - t) * (1 - t) * startX + 2 * (1 - t) * t * ctrlX + t * t * endX;
        const by = (1 - t) * (1 - t) * size + 2 * (1 - t) * t * (size * 0.52) + t * t * endY;
        mCtx.beginPath();
        mCtx.moveTo(bx, by);
        mCtx.lineTo(bx + (frac >= 0 ? 22 : -22), by - 26);
        mCtx.stroke();
      }
    }
  }

  if (style === 'speckled-lily') {
    mCtx.globalAlpha = 0.54;
    mCtx.fillStyle = mixHex(throatHex, '#843444', 0.68);
    for (let i = 0; i < 38; i++) {
      const sy = rngRange(rng, size * 0.46, size * 0.88);
      const spread = (1 - (sy - size * 0.46) / (size * 0.42)) * 90 + 24;
      const sx = size * 0.5 + rngRange(rng, -spread, spread);
      const rx = rngRange(rng, 1.8, 4.0);
      const ry = rx * rngRange(rng, 1.3, 2.0);
      mCtx.beginPath();
      mCtx.ellipse(sx, sy, rx, ry, rngRange(rng, -0.3, 0.3), 0, Math.PI * 2);
      mCtx.fill();
    }
    mCtx.globalAlpha = 0.34;
    const midGrad = mCtx.createLinearGradient(size * 0.5 - 16, 0, size * 0.5 + 16, 0);
    midGrad.addColorStop(0, 'rgba(255,255,255,0)');
    midGrad.addColorStop(0.5, '#f6f8e2');
    midGrad.addColorStop(1, 'rgba(255,255,255,0)');
    mCtx.fillStyle = midGrad;
    mCtx.fillRect(size * 0.5 - 18, size * 0.14, 36, size * 0.84);
  }

  // ==================== 2. HEIGHT + ROUGHNESS MAPS (Velvet Creases & Satin Ridges) ====================
  const [bumpCanvas, bCtx] = makeCanvas(size, size);
  const [roughCanvas, rCtx] = makeCanvas(size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  // Base velvet roughness: matte velvety throat & valleys (~0.74), smoother waxy sheen on tulips/lilies
  rCtx.fillStyle = style === 'cupped-waxy' ? '#707070' : '#b8b8b8';
  rCtx.fillRect(0, 0, size, size);

  const fluteCount = style === 'ruffled-silk' ? 28 : style === 'narrow-ray' ? 9 : 18;
  for (let i = 0; i < fluteCount; i++) {
    const frac = (i / (fluteCount - 1)) * 2 - 1;
    const startX = size * 0.5 + frac * size * 0.1;
    const endX = size * 0.5 + frac * size * 0.48;
    const bright = i % 2 === 0;
    bCtx.globalAlpha = style === 'ruffled-silk' ? 0.28 : 0.2;
    bCtx.strokeStyle = bright ? '#d8d8d8' : '#2c2c2c';
    bCtx.lineWidth = style === 'narrow-ray' ? 14 : 10;
    bCtx.beginPath();
    bCtx.moveTo(startX, size);
    bCtx.quadraticCurveTo(size * 0.5 + frac * size * 0.32, size * 0.5, endX, size * 0.04);
    bCtx.stroke();

    // Raised ridges catch soft velvety light, valleys stay deeper matte
    rCtx.globalAlpha = 0.24;
    rCtx.strokeStyle = bright ? '#7e7e7e' : '#e0e0e0';
    rCtx.lineWidth = 10;
    rCtx.beginPath();
    rCtx.moveTo(startX, size);
    rCtx.quadraticCurveTo(size * 0.5 + frac * size * 0.32, size * 0.5, endX, size * 0.04);
    rCtx.stroke();
  }

  for (let i = 0; i < 110; i++) {
    const frac = rngRange(rng, -0.95, 0.95);
    bCtx.globalAlpha = rngRange(rng, 0.08, 0.18);
    bCtx.strokeStyle = i % 2 === 0 ? '#e4e4e4' : '#3a3a3a';
    bCtx.lineWidth = rngRange(rng, 1.0, 2.4);
    bCtx.beginPath();
    bCtx.moveTo(size * 0.5 + frac * size * 0.12, size);
    bCtx.quadraticCurveTo(
      size * 0.5 + frac * size * 0.34,
      size * 0.5,
      size * 0.5 + frac * size * 0.49,
      size * 0.02
    );
    bCtx.stroke();
  }

  // ==================== 3. ALPHA MAP (Organic Botanical Rim Silhouette) ====================
  const [alphaCanvas, aCtx] = makeCanvas(size, size);
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, size, size);
  aCtx.fillStyle = '#ffffff';

  aCtx.beginPath();
  if (style === 'ruffled-silk') {
    aCtx.moveTo(size * 0.42, size);
    aCtx.bezierCurveTo(size * 0.04, size * 0.72, size * 0.02, size * 0.24, size * 0.14, size * 0.10);
    const scallops = 7;
    for (let i = 0; i <= scallops; i++) {
      const t = i / scallops;
      const x = size * (0.14 + t * 0.72);
      const arch = Math.sin(t * Math.PI) * 0.075;
      const notch = (i % 2 === 0 ? 0.022 : -0.016) * (0.6 + rng() * 0.5);
      const y = size * (0.11 - arch + notch);
      aCtx.lineTo(x, y);
    }
    aCtx.bezierCurveTo(size * 0.98, size * 0.24, size * 0.96, size * 0.72, size * 0.58, size);
    aCtx.closePath();
  } else if (style === 'velvet-round' || style === 'veined-bract') {
    aCtx.moveTo(size * 0.40, size);
    aCtx.bezierCurveTo(size * 0.04, size * 0.72, size * 0.02, size * 0.14, size * 0.28, size * 0.04);
    aCtx.quadraticCurveTo(size * 0.50, size * 0.09, size * 0.72, size * 0.04);
    aCtx.bezierCurveTo(size * 0.98, size * 0.14, size * 0.96, size * 0.72, size * 0.60, size);
    aCtx.closePath();
  } else if (style === 'narrow-ray') {
    aCtx.moveTo(size * 0.34, size);
    aCtx.bezierCurveTo(size * 0.10, size * 0.65, size * 0.08, size * 0.16, size * 0.34, size * 0.04);
    aCtx.quadraticCurveTo(size * 0.50, size * 0.01, size * 0.66, size * 0.04);
    aCtx.bezierCurveTo(size * 0.92, size * 0.16, size * 0.90, size * 0.65, size * 0.66, size);
    aCtx.closePath();
  } else {
    aCtx.moveTo(size * 0.36, size);
    aCtx.bezierCurveTo(size * 0.04, size * 0.68, size * 0.06, size * 0.22, size * 0.50, size * 0.02);
    aCtx.bezierCurveTo(size * 0.94, size * 0.22, size * 0.96, size * 0.68, size * 0.64, size);
    aCtx.closePath();
  }
  aCtx.fill();

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;

  const normalMap = heightCanvasToNormalTexture(bumpCanvas, style === 'ruffled-silk' ? 2.4 : 1.9);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = 4;

  const alphaMap = new THREE.CanvasTexture(alphaCanvas);
  alphaMap.anisotropy = 4;

  const set: BotanicalTextureSet = { map, bumpMap, normalMap, roughnessMap, alphaMap };
  textureSetCache.set(key, set);
  return set;
}

/**
 * Generates a high-resolution (512x512) PBR botanical leaf texture set with authentic
 * silhouettes (eucalyptus coin, serrated rose leaf, feathered fern pinna, 3-lobed ivy, olive lance),
 * netted veins, glaucous powdery bloom, and realistic bump relief!
 */
export function createBotanicalLeafTextureSet(
  style: LeafStyle,
  primaryHex: string,
  secondaryHex: string,
  veinHex: string,
  seed: number
): BotanicalTextureSet {
  const key = `pbr-leaf:${style}:${primaryHex}:${secondaryHex}:${seed & 7}`;
  const cached = textureSetCache.get(key);
  if (cached) return cached;

  const size = 512;
  const rng = createRng('pbrLeaf', style, primaryHex, seed & 7);

  // ==================== 1. DIFFUSE MAP ====================
  const [mapCanvas, mCtx] = makeCanvas(size, size);
  const grad = mCtx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0, secondaryHex);
  grad.addColorStop(0.45, primaryHex);
  grad.addColorStop(0.88, mixHex(primaryHex, '#eaf2e6', 0.18));
  grad.addColorStop(1.0, style === 'eucalyptus' ? mixHex(primaryHex, '#d9b5b8', 0.24) : mixHex(primaryHex, '#d8e6c6', 0.2));
  mCtx.fillStyle = grad;
  mCtx.fillRect(0, 0, size, size);

  // Powdery glaucous waxy bloom & natural chlorophyll dapple
  for (let i = 0; i < 32; i++) {
    const cx = rngRange(rng, 25, size - 25);
    const cy = rngRange(rng, 25, size - 25);
    const r = rngRange(rng, 32, 115);
    const rad = mCtx.createRadialGradient(cx, cy, 4, cx, cy, r);
    const col = i % 3 === 0 ? '#eef5ef' : i % 3 === 1 ? secondaryHex : mixHex(primaryHex, '#c5d6bf', 0.45);
    rad.addColorStop(0, col);
    rad.addColorStop(1, 'rgba(255,255,255,0)');
    mCtx.globalAlpha = style === 'eucalyptus' || style === 'olive-lance' ? 0.14 : 0.1;
    mCtx.fillStyle = rad;
    mCtx.beginPath();
    mCtx.arc(cx, cy, r, 0, Math.PI * 2);
    mCtx.fill();
  }

  // Subtle botanical blush margin on eucalyptus coins (just like real silver-dollar eucalyptus!)
  if (style === 'eucalyptus') {
    const edgeGrad = mCtx.createRadialGradient(size * 0.5, size * 0.5, size * 0.28, size * 0.5, size * 0.5, size * 0.49);
    edgeGrad.addColorStop(0, 'rgba(255,255,255,0)');
    edgeGrad.addColorStop(0.76, 'rgba(255,255,255,0)');
    edgeGrad.addColorStop(1, '#c7979e');
    mCtx.globalAlpha = 0.28;
    mCtx.fillStyle = edgeGrad;
    mCtx.fillRect(0, 0, size, size);
  }

  // ==================== 2. BUMP MAP ====================
  const [bumpCanvas, bCtx] = makeCanvas(size, size);
  bCtx.fillStyle = '#848484';
  bCtx.fillRect(0, 0, size, size);

  // Fine organic leaf lamina cell micro-grain
  for (let i = 0; i < 160; i++) {
    bCtx.globalAlpha = 0.06;
    bCtx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#646464';
    bCtx.beginPath();
    bCtx.arc(rngRange(rng, 0, size), rngRange(rng, 0, size), rngRange(rng, 8, 26), 0, Math.PI * 2);
    bCtx.fill();
  }

  // Draw crisp midrib & branching veins on BOTH diffuse and bump maps!
  const drawVein = (
    x0: number,
    y0: number,
    cx: number,
    cy: number,
    x1: number,
    y1: number,
    width: number,
    alpha: number
  ) => {
    mCtx.globalAlpha = alpha;
    mCtx.strokeStyle = veinHex;
    mCtx.lineWidth = width;
    mCtx.lineCap = 'round';
    mCtx.beginPath();
    mCtx.moveTo(x0, y0);
    mCtx.quadraticCurveTo(cx, cy, x1, y1);
    mCtx.stroke();

    // Recessed vein groove + slight edge ridge on bumpMap
    bCtx.globalAlpha = Math.min(0.65, alpha * 1.4);
    bCtx.strokeStyle = '#3c3c3c';
    bCtx.lineWidth = width * 1.45;
    bCtx.lineCap = 'round';
    bCtx.beginPath();
    bCtx.moveTo(x0, y0);
    bCtx.quadraticCurveTo(cx, cy, x1, y1);
    bCtx.stroke();
  };

  // Main midrib
  drawVein(size * 0.5, size * 0.98, size * 0.5, size * 0.5, size * 0.5, size * 0.06, 5.2, 0.48);

  if (style === 'ivy-lobed') {
    // Classic English Ivy palmate 3-5 main pale silver veins!
    drawVein(size * 0.5, size * 0.84, size * 0.30, size * 0.62, size * 0.12, size * 0.44, 4.0, 0.58);
    drawVein(size * 0.5, size * 0.84, size * 0.70, size * 0.62, size * 0.88, size * 0.44, 4.0, 0.58);
    drawVein(size * 0.5, size * 0.84, size * 0.36, size * 0.82, size * 0.20, size * 0.76, 2.8, 0.45);
    drawVein(size * 0.5, size * 0.84, size * 0.64, size * 0.82, size * 0.80, size * 0.76, 2.8, 0.45);
    for (let k = 0; k < 4; k++) {
      const y = size * (0.64 - k * 0.13);
      drawVein(size * 0.5, y, size * 0.38, y - 16, size * 0.28, y - 48, 2.0, 0.36);
      drawVein(size * 0.5, y, size * 0.62, y - 16, size * 0.72, y - 48, 2.0, 0.36);
    }
  } else {
    // Pinnate branching lateral veins
    const pairs = style === 'fern-pinna' ? 12 : style === 'eucalyptus' ? 7 : 9;
    for (let i = 0; i < pairs; i++) {
      const u = (i + 0.6) / (pairs + 0.4);
      const y = size * (0.90 - u * 0.76);
      const span = size * (style === 'olive-lance' ? 0.24 : 0.41) * Math.sin(u * Math.PI * 0.88 + 0.2);
      const rise = size * (style === 'fern-pinna' ? 0.04 : 0.11);
      const w = 2.6 * (1 - u * 0.45);
      drawVein(size * 0.5, y, size * 0.5 - span * 0.55, y - rise * 0.35, size * 0.5 - span, y - rise, w, 0.34);
      drawVein(size * 0.5, y, size * 0.5 + span * 0.55, y - rise * 0.35, size * 0.5 + span, y - rise, w, 0.34);
    }
  }

  // ==================== 3. ALPHA MAP (Crisp Botanical Leaf Silhouette) ====================
  const [alphaCanvas, aCtx] = makeCanvas(size, size);
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, size, size);
  aCtx.fillStyle = '#ffffff';

  aCtx.beginPath();
  if (style === 'eucalyptus') {
    // Iconic rounded silver-dollar coin with subtle cordate notch at stem attachment
    aCtx.moveTo(size * 0.5, size * 0.92);
    aCtx.bezierCurveTo(size * 0.24, size * 0.99, size * 0.05, size * 0.74, size * 0.07, size * 0.46);
    aCtx.bezierCurveTo(size * 0.09, size * 0.16, size * 0.30, size * 0.04, size * 0.50, size * 0.05);
    aCtx.bezierCurveTo(size * 0.70, size * 0.04, size * 0.91, size * 0.16, size * 0.93, size * 0.46);
    aCtx.bezierCurveTo(size * 0.95, size * 0.74, size * 0.76, size * 0.99, size * 0.5, size * 0.92);
    aCtx.closePath();
  } else if (style === 'ivy-lobed') {
    // Distinct 3-lobed English ivy leaf silhouette
    aCtx.moveTo(size * 0.5, size * 0.93);
    aCtx.bezierCurveTo(size * 0.32, size * 0.96, size * 0.14, size * 0.86, size * 0.16, size * 0.72);
    aCtx.quadraticCurveTo(size * 0.22, size * 0.64, size * 0.06, size * 0.44);
    aCtx.quadraticCurveTo(size * 0.22, size * 0.36, size * 0.30, size * 0.42);
    aCtx.quadraticCurveTo(size * 0.34, size * 0.22, size * 0.50, size * 0.04);
    aCtx.quadraticCurveTo(size * 0.66, size * 0.22, size * 0.70, size * 0.42);
    aCtx.quadraticCurveTo(size * 0.78, size * 0.36, size * 0.94, size * 0.44);
    aCtx.quadraticCurveTo(size * 0.78, size * 0.64, size * 0.84, size * 0.72);
    aCtx.bezierCurveTo(size * 0.86, size * 0.86, size * 0.68, size * 0.96, size * 0.5, size * 0.93);
    aCtx.closePath();
  } else if (style === 'fern-pinna') {
    // Deeply scalloped feathered fern pinna (looks like delicate individual sub-leaflets!)
    const lobes = 11;
    aCtx.moveTo(size * 0.46, size * 0.99);
    for (let i = 0; i < lobes; i++) {
      const u0 = i / lobes;
      const u1 = (i + 1) / lobes;
      const y0 = size * (0.96 - u0 * 0.88);
      const yMid = size * (0.96 - ((u0 + u1) * 0.5) * 0.88);
      const y1 = size * (0.96 - u1 * 0.88);
      const env = Math.sin(Math.pow((u0 + u1) * 0.5, 0.75) * Math.PI * 0.9 + 0.14);
      const outX = size * (0.5 - env * 0.44);
      const inX = size * (0.5 - env * 0.14);
      aCtx.quadraticCurveTo(outX, y0 - 8, outX + 4, yMid);
      aCtx.quadraticCurveTo(outX + 10, y1 + 4, inX, y1);
    }
    aCtx.lineTo(size * 0.50, size * 0.03);
    for (let i = lobes - 1; i >= 0; i--) {
      const u0 = i / lobes;
      const u1 = (i + 1) / lobes;
      const y0 = size * (0.96 - u0 * 0.88);
      const yMid = size * (0.96 - ((u0 + u1) * 0.5) * 0.88);
      const y1 = size * (0.96 - u1 * 0.88);
      const env = Math.sin(Math.pow((u0 + u1) * 0.5, 0.75) * Math.PI * 0.9 + 0.14);
      const outX = size * (0.5 + env * 0.44);
      const inX = size * (0.5 + env * 0.14);
      aCtx.lineTo(inX, y1);
      aCtx.quadraticCurveTo(outX - 10, y1 + 4, outX - 4, yMid);
      aCtx.quadraticCurveTo(outX, y0 - 8, size * 0.54, y0);
    }
    aCtx.closePath();
  } else if (style === 'serrated-rose') {
    // Classic finely serrated oval botanical leaflet
    const teeth = 10;
    aCtx.moveTo(size * 0.48, size * 0.98);
    for (let i = 0; i < teeth; i++) {
      const u = (i + 0.5) / teeth;
      const y = size * (0.94 - u * 0.86);
      const env = Math.sin(Math.pow(u, 0.72) * Math.PI);
      const xOut = size * (0.5 - env * 0.42);
      const xIn = size * (0.5 - env * 0.35);
      aCtx.lineTo(xOut, y);
      aCtx.lineTo(xIn, y - size * 0.035);
    }
    aCtx.lineTo(size * 0.5, size * 0.03);
    for (let i = teeth - 1; i >= 0; i--) {
      const u = (i + 0.5) / teeth;
      const y = size * (0.94 - u * 0.86);
      const env = Math.sin(Math.pow(u, 0.72) * Math.PI);
      const xOut = size * (0.5 + env * 0.42);
      const xIn = size * (0.5 + env * 0.35);
      aCtx.lineTo(xIn, y - size * 0.035);
      aCtx.lineTo(xOut, y);
    }
    aCtx.closePath();
  } else {
    // Slender graceful olive lanceolate leaf
    aCtx.moveTo(size * 0.46, size * 0.98);
    aCtx.bezierCurveTo(size * 0.22, size * 0.74, size * 0.22, size * 0.28, size * 0.50, size * 0.03);
    aCtx.bezierCurveTo(size * 0.78, size * 0.28, size * 0.78, size * 0.74, size * 0.54, size * 0.98);
    aCtx.closePath();
  }
  aCtx.fill();

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;

  const alphaMap = new THREE.CanvasTexture(alphaCanvas);
  alphaMap.anisotropy = 4;

  const set: BotanicalTextureSet = { map, bumpMap, alphaMap };
  textureSetCache.set(key, set);
  return set;
}

/**
 * Generates diffuse + high-relief bump map for Daisy / Sunflower / Cosmos pollen disc centers.
 */
export function createPollenDiscTextureSet(
  centerHex: string,
  ringHex: string,
  seed: number
): BotanicalTextureSet {
  const key = `pbr-pollen:${centerHex}:${ringHex}:${seed & 7}`;
  const cached = textureSetCache.get(key);
  if (cached) return cached;

  const size = 512;
  const rng = createRng('pbrPollen', centerHex, seed & 7);
  const [mapCanvas, mCtx] = makeCanvas(size, size);
  const [bumpCanvas, bCtx] = makeCanvas(size, size);

  const darkCore = mixHex(centerHex, '#3b2412', 0.45);
  const grad = mCtx.createRadialGradient(256, 256, 18, 256, 256, 250);
  grad.addColorStop(0, darkCore);
  grad.addColorStop(0.58, centerHex);
  grad.addColorStop(0.86, ringHex);
  grad.addColorStop(1.0, mixHex(ringHex, '#fff4cc', 0.25));
  mCtx.fillStyle = grad;
  mCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#404040';
  bCtx.fillRect(0, 0, size, size);

  // Dense Fibonacci spiral disc florets (gives true bumpy botanical pollen texture!)
  const golden = 2.3999632;
  const count = 340;
  for (let i = 0; i < count; i++) {
    const frac = i / count;
    const r = Math.sqrt(frac) * 234;
    const a = i * golden;
    const x = 256 + Math.cos(a) * r;
    const y = 256 + Math.sin(a) * r;
    const dotR = 3.2 + frac * 3.8 + rngRange(rng, -0.5, 0.5);

    mCtx.globalAlpha = 0.72;
    mCtx.fillStyle =
      frac > 0.76 ? mixHex(ringHex, '#fff0b0', 0.35) : i % 2 === 0 ? darkCore : mixHex(centerHex, ringHex, 0.45);
    mCtx.beginPath();
    mCtx.arc(x, y, dotR, 0, Math.PI * 2);
    mCtx.fill();

    // Raised dome per floret on bumpMap
    const bGrad = bCtx.createRadialGradient(x, y, 0.5, x, y, dotR * 1.15);
    bGrad.addColorStop(0, '#ffffff');
    bGrad.addColorStop(0.7, '#9a9a9a');
    bGrad.addColorStop(1, '#303030');
    bCtx.globalAlpha = 0.92;
    bCtx.fillStyle = bGrad;
    bCtx.beginPath();
    bCtx.arc(x, y, dotR * 1.15, 0, Math.PI * 2);
    bCtx.fill();
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;

  const set: BotanicalTextureSet = { map, bumpMap };
  textureSetCache.set(key, set);
  return set;
}

/**
 * Generates realistic species-specific botanical stem epidermis / bark PBR texture sets
 * (diffuse + Sobel normalMap + roughnessMap) so stems look truly organic up close!
 */
export function createStemTextureSet(
  baseHex: string,
  seed: number,
  style: StemSkinStyle = 'herbaceous'
): BotanicalTextureSet {
  const key = `pbr-stem-v2:${style}:${baseHex}:${seed & 7}`;
  const cached = textureSetCache.get(key);
  if (cached) return cached;

  const w = 256;
  const h = 512;
  const rng = createRng('pbrStemV2', style, baseHex, seed & 7);
  const [mapCanvas, mCtx] = makeCanvas(w, h);
  const [heightCanvas, hCtx] = makeCanvas(w, h);
  const [roughCanvas, rCtx] = makeCanvas(w, h);

  // Subtle vertical botanical tint gradient (slightly paler & fresher near cut base, deeper/warmer higher up)
  const baseGrad = mCtx.createLinearGradient(0, h, 0, 0);
  if (style === 'woody-bark') {
    baseGrad.addColorStop(0, mixHex(baseHex, '#5c4a3c', 0.25));
    baseGrad.addColorStop(0.55, baseHex);
    baseGrad.addColorStop(1, mixHex(baseHex, '#8c7a69', 0.22));
  } else if (style === 'rose-blush') {
    baseGrad.addColorStop(0, mixHex(baseHex, '#9ab58a', 0.22));
    baseGrad.addColorStop(0.55, baseHex);
    baseGrad.addColorStop(1, mixHex(baseHex, '#8c4c58', 0.28)); // subtle natural anthocyanin blush near bloom!
  } else if (style === 'straw-culm') {
    baseGrad.addColorStop(0, mixHex(baseHex, '#a88a55', 0.2));
    baseGrad.addColorStop(0.5, baseHex);
    baseGrad.addColorStop(1, mixHex(baseHex, '#f0d8a4', 0.26));
  } else {
    baseGrad.addColorStop(0, mixHex(baseHex, '#a5be94', 0.24));
    baseGrad.addColorStop(0.5, baseHex);
    baseGrad.addColorStop(1, mixHex(baseHex, '#486644', 0.16));
  }
  mCtx.fillStyle = baseGrad;
  mCtx.fillRect(0, 0, w, h);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, w, h);
  // Roughness base: woody bark is matte (~0.88), herbaceous stem has waxy cuticle (~0.56)
  rCtx.fillStyle = style === 'woody-bark' ? '#e2e2e2' : style === 'straw-culm' ? '#b8b8b8' : '#969696';
  rCtx.fillRect(0, 0, w, h);

  const lighter = mixHex(baseHex, '#ddebd3', style === 'woody-bark' ? 0.24 : 0.34);
  const darker = mixHex(baseHex, '#263322', style === 'woody-bark' ? 0.45 : 0.36);

  // 1. Longitudinal vascular ridges / bark fissures
  const striationCount = style === 'woody-bark' ? 95 : 72;
  for (let i = 0; i < striationCount; i++) {
    const x0 = rngRange(rng, 0, w);
    const lineW = style === 'woody-bark' ? rngRange(rng, 1.4, 4.8) : rngRange(rng, 1.0, 3.2);
    const isRidge = i % 2 === 0;
    const sway = style === 'woody-bark' ? rngRange(rng, 3, 9) : rngRange(rng, 0.5, 2.2);

    mCtx.globalAlpha = style === 'woody-bark' ? rngRange(rng, 0.14, 0.3) : rngRange(rng, 0.08, 0.2);
    mCtx.strokeStyle = isRidge ? lighter : darker;
    mCtx.lineWidth = lineW;
    mCtx.beginPath();
    mCtx.moveTo(x0, 0);
    mCtx.bezierCurveTo(x0 + sway, h * 0.33, x0 - sway, h * 0.66, x0, h);
    mCtx.stroke();

    hCtx.globalAlpha = style === 'woody-bark' ? rngRange(rng, 0.22, 0.42) : rngRange(rng, 0.14, 0.28);
    hCtx.strokeStyle = isRidge ? '#d2d2d2' : '#323232';
    hCtx.lineWidth = lineW;
    hCtx.beginPath();
    hCtx.moveTo(x0, 0);
    hCtx.bezierCurveTo(x0 + sway, h * 0.33, x0 - sway, h * 0.66, x0, h);
    hCtx.stroke();

    rCtx.globalAlpha = 0.22;
    rCtx.strokeStyle = isRidge ? '#787878' : '#dcdcdc';
    rCtx.lineWidth = lineW;
    rCtx.beginPath();
    rCtx.moveTo(x0, 0);
    rCtx.bezierCurveTo(x0 + sway, h * 0.33, x0 - sway, h * 0.66, x0, h);
    rCtx.stroke();
  }

  // 2. Species-specific skin details
  if (style === 'woody-bark') {
    // Horizontal bark lenticels (皮孔) & mottled lichen/cork flecks
    for (let i = 0; i < 85; i++) {
      const lx = rngRange(rng, 0, w);
      const ly = rngRange(rng, 0, h);
      const lw = rngRange(rng, 6, 20);
      const lh = rngRange(rng, 1.6, 3.2);
      mCtx.globalAlpha = rngRange(rng, 0.22, 0.42);
      mCtx.fillStyle = i % 3 === 0 ? '#c8baa8' : '#4a3a2f';
      mCtx.beginPath();
      mCtx.ellipse(lx, ly, lw * 0.5, lh * 0.5, rngRange(rng, -0.1, 0.1), 0, Math.PI * 2);
      mCtx.fill();

      hCtx.globalAlpha = 0.45;
      hCtx.fillStyle = '#e5e5e5';
      hCtx.beginPath();
      hCtx.ellipse(lx, ly, lw * 0.5, lh * 0.5, 0, 0, Math.PI * 2);
      hCtx.fill();
    }
  } else if (style === 'rose-blush') {
    // Organic rosy-burgundy epidermal blush patches + fine pale epidermal flecks
    for (let i = 0; i < 18; i++) {
      const cx = rngRange(rng, 0, w);
      const cy = rngRange(rng, 0, h * 0.72);
      const rx = rngRange(rng, 16, 48);
      const ry = rngRange(rng, 30, 95);
      const rad = mCtx.createRadialGradient(cx, cy, 4, cx, cy, ry);
      rad.addColorStop(0, '#8d4854');
      rad.addColorStop(1, 'rgba(141, 72, 84, 0)');
      mCtx.globalAlpha = rngRange(rng, 0.12, 0.24);
      mCtx.fillStyle = rad;
      mCtx.beginPath();
      mCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      mCtx.fill();
    }
    for (let i = 0; i < 120; i++) {
      mCtx.globalAlpha = rngRange(rng, 0.12, 0.24);
      mCtx.fillStyle = '#dce8cf';
      mCtx.fillRect(rngRange(rng, 0, w), rngRange(rng, 0, h), 1.6, rngRange(rng, 3, 7));
    }
  } else if (style === 'straw-culm') {
    // Crisp horizontal bamboo/wheat culm node rings
    for (const ny of [128, 286, 420]) {
      mCtx.globalAlpha = 0.42;
      mCtx.fillStyle = '#997a46';
      mCtx.fillRect(0, ny - 4, w, 8);
      mCtx.globalAlpha = 0.35;
      mCtx.fillStyle = '#f8e6bd';
      mCtx.fillRect(0, ny - 7, w, 3);

      hCtx.globalAlpha = 0.7;
      hCtx.fillStyle = '#ffffff';
      hCtx.fillRect(0, ny - 5, w, 10);
    }
  } else {
    // Fine herbaceous stomatal speckles & subtle powdery glaucous sheen
    for (let i = 0; i < 180; i++) {
      mCtx.globalAlpha = rngRange(rng, 0.08, 0.2);
      mCtx.fillStyle = i % 2 === 0 ? '#e3efda' : '#3a5436';
      mCtx.fillRect(rngRange(rng, 0, w), rngRange(rng, 0, h), 1.5, rngRange(rng, 2, 6));
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 2.2);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(heightCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 2.2);

  const normalMap = heightCanvasToNormalTexture(heightCanvas, style === 'woody-bark' ? 3.0 : 2.1, 1, 2.2);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 2.2);

  const set: BotanicalTextureSet = { map, bumpMap, normalMap, roughnessMap };
  textureSetCache.set(key, set);
  return set;
}

// ==================== HOME TABLETOP & NATURAL WINDOW LIGHT TEXTURES ====================

/**
 * Generates a realistic 1024x1024 rich dark American walnut tabletop PBR texture set
 * (deep espresso-chestnut grain, subtle hand-rubbed satin wax roughnessMap, Sobel normalMap).
 */
export function createOakWoodTextureSet(seed: number): BotanicalTextureSet {
  const key = `home-walnut-v1:${seed & 15}`;
  const cached = textureSetCache.get(key);
  if (cached) return cached;

  const size = 1024;
  const rng = createRng('homeWalnutV1', seed & 15);
  const [mapCanvas, mCtx] = makeCanvas(size, size);
  const [heightCanvas, hCtx] = makeCanvas(size, size);
  const [roughCanvas, rCtx] = makeCanvas(size, size);

  // Rich dark American walnut base (espresso brown with warm chocolate undertones)
  const baseGrad = mCtx.createLinearGradient(0, 0, size, 0);
  baseGrad.addColorStop(0, '#2c211b');
  baseGrad.addColorStop(0.35, '#372820');
  baseGrad.addColorStop(0.7, '#281d18');
  baseGrad.addColorStop(1, '#34261f');
  mCtx.fillStyle = baseGrad;
  mCtx.fillRect(0, 0, size, size);

  hCtx.fillStyle = '#848484';
  hCtx.fillRect(0, 0, size, size);
  // Hand-rubbed satin oiled walnut roughness base (~0.52) so gallery light glides across the grain
  rCtx.fillStyle = '#888888';
  rCtx.fillRect(0, 0, size, size);

  // 5 solid dark walnut planks with subtle natural tone & sheen variation
  const plankCount = 5;
  const plankH = size / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const toneShift = rngRange(rng, -0.05, 0.05);
    mCtx.fillStyle = toneShift >= 0 ? 'rgba(115, 82, 58, 0.28)' : 'rgba(18, 12, 9, 0.32)';
    mCtx.globalAlpha = Math.abs(toneShift) * 11;
    mCtx.fillRect(0, y0, size, plankH);

    rCtx.globalAlpha = 0.22;
    rCtx.fillStyle = p % 2 === 0 ? '#7a7a7a' : '#9c9c9c';
    rCtx.fillRect(0, y0, size, plankH);

    // Subtle dark beveled plank join seam
    if (p > 0) {
      mCtx.globalAlpha = 0.62;
      mCtx.fillStyle = '#120c09';
      mCtx.fillRect(0, y0 - 1.5, size, 3);
      mCtx.globalAlpha = 0.16;
      mCtx.fillStyle = '#5c4435';
      mCtx.fillRect(0, y0 + 1.5, size, 1.5);

      hCtx.globalAlpha = 0.85;
      hCtx.fillStyle = '#141414';
      hCtx.fillRect(0, y0 - 2, size, 4);

      rCtx.globalAlpha = 0.9;
      rCtx.fillStyle = '#f0f0f0';
      rCtx.fillRect(0, y0 - 2.5, size, 5);
    }

    // Flowing dark espresso & warm chestnut walnut grain fibers
    const fiberCount = 96;
    for (let f = 0; f < fiberCount; f++) {
      const fy = y0 + rngRange(rng, 2, plankH - 2);
      const waveAmp = rngRange(rng, 1.0, 6.2);
      const waveFreq = rngRange(rng, 0.004, 0.012);
      const phase = rngRange(rng, 0, Math.PI * 2);
      const isDark = f % 3 !== 0;
      const lw = rngRange(rng, 0.8, 2.8);

      mCtx.globalAlpha = rngRange(rng, 0.14, 0.34);
      mCtx.strokeStyle = isDark ? '#160f0c' : '#583f30';
      mCtx.lineWidth = lw;
      mCtx.beginPath();
      for (let x = 0; x <= size; x += 20) {
        const y = fy + Math.sin(x * waveFreq + phase) * waveAmp;
        if (x === 0) mCtx.moveTo(x, y);
        else mCtx.lineTo(x, y);
      }
      mCtx.stroke();

      hCtx.globalAlpha = rngRange(rng, 0.12, 0.28);
      hCtx.strokeStyle = isDark ? '#424242' : '#c0c0c0';
      hCtx.lineWidth = lw;
      hCtx.beginPath();
      for (let x = 0; x <= size; x += 20) {
        const y = fy + Math.sin(x * waveFreq + phase) * waveAmp;
        if (x === 0) hCtx.moveTo(x, y);
        else hCtx.lineTo(x, y);
      }
      hCtx.stroke();

      rCtx.globalAlpha = 0.22;
      rCtx.strokeStyle = isDark ? '#cecece' : '#6c6c6c';
      rCtx.lineWidth = lw;
      rCtx.beginPath();
      for (let x = 0; x <= size; x += 20) {
        const y = fy + Math.sin(x * waveFreq + phase) * waveAmp;
        if (x === 0) rCtx.moveTo(x, y);
        else rCtx.lineTo(x, y);
      }
      rCtx.stroke();
    }

    // Subtle organic walnut cathedral grain arches
    if (p % 2 === 0) {
      const kx = rngRange(rng, 160, size - 160);
      const ky = y0 + plankH * rngRange(rng, 0.3, 0.7);
      for (let r = 1; r <= 7; r++) {
        mCtx.globalAlpha = 0.2;
        mCtx.strokeStyle = r % 2 === 0 ? '#18100d' : '#513a2c';
        mCtx.lineWidth = 1.8;
        mCtx.beginPath();
        mCtx.ellipse(kx, ky, r * 30, r * 5.6, 0, 0, Math.PI * 2);
        mCtx.stroke();

        hCtx.globalAlpha = 0.14;
        hCtx.strokeStyle = '#525252';
        hCtx.lineWidth = 1.6;
        hCtx.beginPath();
        hCtx.ellipse(kx, ky, r * 30, r * 5.6, 0, 0, Math.PI * 2);
        hCtx.stroke();
      }
    }
  }

  // Fine recessed open walnut pores & delicate natural age patina streaks
  for (let i = 0; i < 1100; i++) {
    const x = rngRange(rng, 0, size);
    const y = rngRange(rng, 0, size);
    const len = rngRange(rng, 6, 26);
    mCtx.globalAlpha = rngRange(rng, 0.12, 0.26);
    mCtx.fillStyle = i % 5 === 0 ? '#69503f' : '#120c09';
    mCtx.fillRect(x, y, len, 1.2);

    hCtx.globalAlpha = 0.36;
    hCtx.fillStyle = '#262626';
    hCtx.fillRect(x, y, len, 1.2);

    rCtx.globalAlpha = 0.45;
    rCtx.fillStyle = '#e8e8e8';
    rCtx.fillRect(x, y, len, 1.4);
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.0, 2.0);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(heightCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.0, 2.0);

  const normalMap = heightCanvasToNormalTexture(heightCanvas, 2.8, 2.0, 2.0);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2.0, 2.0);

  const set: BotanicalTextureSet = { map, bumpMap, normalMap, roughnessMap };
  textureSetCache.set(key, set);
  return set;
}

/**
 * Generates a plush, tactile 512x512 quilted soft linen cushion texture set
 * (diffuse + Sobel normalMap + roughnessMap) with diamond quilting dimples,
 * hand-stitched cotton seams, and coarse warm oatmeal linen slub weave!
 */
export function createQuiltedCushionTextureSet(seed: number): BotanicalTextureSet {
  const key = `home-soft-cushion:${seed & 15}`;
  const cached = textureSetCache.get(key);
  if (cached) return cached;

  const size = 512;
  const rng = createRng('softCushion', seed & 15);
  const [mapCanvas, mCtx] = makeCanvas(size, size);
  const [heightCanvas, hCtx] = makeCanvas(size, size);
  const [roughCanvas, rCtx] = makeCanvas(size, size);

  // Warm artisanal raw-flax / stone-linen padded cushion (harmonizes richly with dark walnut!)
  const radBase = mCtx.createRadialGradient(256, 256, 20, 256, 256, 260);
  radBase.addColorStop(0, '#afa28f');
  radBase.addColorStop(0.45, '#c4b7a4');
  radBase.addColorStop(0.88, '#ccc0ae');
  radBase.addColorStop(1, '#a99b87');
  mCtx.fillStyle = radBase;
  mCtx.fillRect(0, 0, size, size);

  hCtx.fillStyle = '#c8c8c8';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e8e8e8'; // soft matte fabric
  rCtx.fillRect(0, 0, size, size);

  // 1. Tactile coarse woven linen warp & weft slub threads
  const weaveStep = 4;
  for (let i = 0; i < size; i += weaveStep) {
    const slub = rngRange(rng, 0.06, 0.16);
    mCtx.globalAlpha = slub;
    mCtx.fillStyle = i % 8 === 0 ? '#bfb29d' : '#faf5ec';
    mCtx.fillRect(0, i, size, 1.8);
    mCtx.fillRect(i, 0, 1.8, size);

    hCtx.globalAlpha = 0.22;
    hCtx.fillStyle = i % 8 === 0 ? '#787878' : '#e4e4e4';
    hCtx.fillRect(0, i, size, 1.8);
    hCtx.fillRect(i, 0, 1.8, size);
  }

  // Organic linen fiber specks (real unbleached cotton/linen slubs)
  for (let i = 0; i < 420; i++) {
    mCtx.globalAlpha = rngRange(rng, 0.08, 0.18);
    mCtx.fillStyle = i % 2 === 0 ? '#a89a84' : '#ffffff';
    const x = rngRange(rng, 0, size);
    const y = rngRange(rng, 0, size);
    if (i % 2 === 0) mCtx.fillRect(x, y, rngRange(rng, 4, 14), 1.4);
    else mCtx.fillRect(x, y, 1.4, rngRange(rng, 4, 14));
  }

  // 2. Plush diamond quilted stitching channels (creases puffing the fabric into soft pillows!)
  const gridSpacing = 74;
  const drawQuiltChannel = (x0: number, y0: number, x1: number, y1: number) => {
    // Soft shadow trough in heightmap -> normalMap makes every diamond puff up in 3D!
    hCtx.save();
    hCtx.filter = 'blur(4px)';
    hCtx.globalAlpha = 0.62;
    hCtx.strokeStyle = '#303030';
    hCtx.lineWidth = 10;
    hCtx.beginPath();
    hCtx.moveTo(x0, y0);
    hCtx.lineTo(x1, y1);
    hCtx.stroke();
    hCtx.restore();

    // Subtle shaded crease in diffuse
    mCtx.save();
    mCtx.filter = 'blur(2.5px)';
    mCtx.globalAlpha = 0.16;
    mCtx.strokeStyle = '#9c8e79';
    mCtx.lineWidth = 6;
    mCtx.beginPath();
    mCtx.moveTo(x0, y0);
    mCtx.lineTo(x1, y1);
    mCtx.stroke();
    mCtx.restore();

    // Crisp hand-sewn running thread stitches right inside the crease
    mCtx.save();
    mCtx.globalAlpha = 0.42;
    mCtx.strokeStyle = '#b4a58f';
    mCtx.lineWidth = 1.6;
    mCtx.setLineDash([5, 4]);
    mCtx.beginPath();
    mCtx.moveTo(x0, y0);
    mCtx.lineTo(x1, y1);
    mCtx.stroke();
    mCtx.setLineDash([]);
    mCtx.restore();
  };

  for (let offset = -size; offset <= size * 2; offset += gridSpacing) {
    drawQuiltChannel(offset, 0, offset + size, size);
    drawQuiltChannel(offset, 0, offset - size, size);
  }

  // Concentric stitched border channel near outer cushion piping
  hCtx.save();
  hCtx.filter = 'blur(3px)';
  hCtx.globalAlpha = 0.65;
  hCtx.strokeStyle = '#282828';
  hCtx.lineWidth = 9;
  hCtx.beginPath();
  hCtx.arc(256, 256, 224, 0, Math.PI * 2);
  hCtx.stroke();
  hCtx.restore();

  mCtx.globalAlpha = 0.45;
  mCtx.strokeStyle = '#aa9b85';
  mCtx.lineWidth = 2;
  mCtx.setLineDash([6, 4]);
  mCtx.beginPath();
  mCtx.arc(256, 256, 224, 0, Math.PI * 2);
  mCtx.stroke();
  mCtx.setLineDash([]);

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(heightCanvas);
  const normalMap = heightCanvasToNormalTexture(heightCanvas, 3.2);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);

  const set: BotanicalTextureSet = { map, bumpMap, normalMap, roughnessMap };
  textureSetCache.set(key, set);
  return set;
}

/**
 * Generates a wabi-sabi gallery limewash / micro-cement plaster interior wall texture:
 * smoky velvety warm-taupe upper wall transitioning seamlessly into a luminous warm
 * golden-amber uplight glow right behind the vase & walnut tabletop!
 */
export function createSunlitPlasterWallTexture(
  innerHex: string,
  outerHex: string,
  isDark: boolean,
  seed: number
): THREE.CanvasTexture {
  const key = `gallery-wabi-wall-v2:${innerHex}:${outerHex}:${isDark}:${seed & 7}`;
  return getOrCreate(key, () => {
    const [canvas, ctx] = makeCanvas(1024, 512);
    const rng = createRng('galleryWabiWall', innerHex, seed & 7);

    // Derive smoky gallery taupe upper wall + warm golden lower gallery glow subtly tinted by active Mood
    const moodTint = new THREE.Color(outerHex);
    const topBase = isDark
      ? new THREE.Color('#181d2b').lerp(moodTint, 0.22)
      : new THREE.Color('#5a534c').lerp(moodTint, 0.14);
    const midBase = isDark
      ? new THREE.Color('#2a2f3d').lerp(moodTint, 0.2)
      : new THREE.Color('#8e8171').lerp(moodTint, 0.18);
    const lowGlow = isDark
      ? new THREE.Color('#8a6e4c').lerp(new THREE.Color('#d4ad75'), 0.35)
      : new THREE.Color('#ecd0a0').lerp(moodTint, 0.22);

    const topHex = `#${topBase.getHexString()}`;
    const midHex = `#${midBase.getHexString()}`;
    const lowHex = `#${lowGlow.getHexString()}`;

    // Vertical chiaroscuro wall wash: moody smoky-taupe top -> velvety greige mid -> warm amber glow right behind vase (y≈0..3)
    const vGrad = ctx.createLinearGradient(0, 0, 0, 512);
    vGrad.addColorStop(0.0, topHex);
    vGrad.addColorStop(0.32, mixHex(topHex, midHex, 0.55));
    vGrad.addColorStop(0.56, midHex);
    vGrad.addColorStop(0.76, mixHex(midHex, lowHex, 0.78));
    vGrad.addColorStop(0.88, lowHex);
    vGrad.addColorStop(1.0, mixHex(midHex, lowHex, 0.45));
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 1024, 512);

    // Rich hand-troweled micro-cement / Venetian plaster clouds across the entire wall
    for (let i = 0; i < 140; i++) {
      const cx = rngRange(rng, 0, 1024);
      const cy = rngRange(rng, 0, 512);
      const rx = rngRange(rng, 45, 175);
      const ry = rngRange(rng, 32, 130);
      const rad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
      const cloudCol = i % 3 === 0 ? lowHex : i % 3 === 1 ? topHex : midHex;
      rad.addColorStop(0, cloudCol);
      rad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = rngRange(rng, 0.05, 0.14);
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, rngRange(rng, -0.4, 0.4), 0, Math.PI * 2);
      ctx.fill();
    }

    // Warm gallery floor-lamp / low golden sun halo pooling directly behind the bouquet (u = 0.5 -> x = 512)
    // and softly wrapping around so 360° orbit always feels enveloped in warm atmospheric light
    const haloPositions = [
      { x: 512, y: 405, r: 340, a: isDark ? 0.32 : 0.62 },
      { x: 512, y: 315, r: 260, a: isDark ? 0.16 : 0.34 },
      { x: 180, y: 410, r: 280, a: isDark ? 0.16 : 0.35 },
      { x: 860, y: 410, r: 280, a: isDark ? 0.16 : 0.35 },
    ];
    for (const h of haloPositions) {
      const glow = ctx.createRadialGradient(h.x, h.y, 18, h.x, h.y, h.r);
      glow.addColorStop(0, isDark ? '#f0ca8c' : '#fae4bc');
      glow.addColorStop(0.52, lowHex);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = h.a;
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 1024, 512);
    }

    // Subtle matte mineral micro-grain so the plaster feels tactile like real limewash
    for (let i = 0; i < 900; i++) {
      ctx.globalAlpha = rngRange(rng, 0.03, 0.08);
      ctx.fillStyle = i % 2 === 0 ? '#f7ecd8' : '#2a241f';
      ctx.fillRect(rngRange(rng, 0, 1024), rngRange(rng, 0, 512), rngRange(rng, 1.5, 4), rngRange(rng, 1.5, 4));
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  });
}

/**
 * Generates a soft window-mullion + botanical leaf-dapple light gobo texture for SpotLight projection!
 */
export function createWindowGoboTexture(seed: number): THREE.CanvasTexture {
  const key = `window-gobo:${seed & 7}`;
  return getOrCreate(key, () => {
    const [canvas, ctx] = makeCanvas(512, 512);
    const rng = createRng('winGobo', seed & 7);

    // Warm sunlit open window interior (bright light passes through white areas)
    ctx.fillStyle = '#484848';
    ctx.fillRect(0, 0, 512, 512);

    ctx.save();
    ctx.filter = 'blur(14px)';
    // Bright sunlit window opening panes
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(46, 46, 198, 198);
    ctx.fillRect(268, 46, 198, 198);
    ctx.fillRect(46, 268, 198, 198);
    ctx.fillRect(268, 268, 198, 198);

    // Gentle tree-leaf dapple shadows drifting at outer edges of the window beam
    ctx.fillStyle = '#6c6c6c';
    for (let i = 0; i < 16; i++) {
      const a = rngRange(rng, 0, Math.PI * 2);
      const dist = rngRange(rng, 155, 240);
      const lx = 256 + Math.cos(a) * dist;
      const ly = 256 + Math.sin(a) * dist;
      ctx.beginPath();
      ctx.ellipse(lx, ly, rngRange(rng, 18, 46), rngRange(rng, 10, 24), rngRange(rng, 0, Math.PI), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  });
}

// ==================== VASE & STAGE TEXTURES ====================

export function createBlushPorcelainTexture(seed: number): THREE.CanvasTexture {
  const key = `vase-blush:${seed & 31}`;
  return getOrCreate(key, () => {
    const [canvas, ctx] = makeCanvas(512, 512);
    const rng = createRng('vaseBlush', seed & 31);

    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#f4cfd2');
    grad.addColorStop(0.35, '#f2c5c8');
    grad.addColorStop(0.75, '#e8b3b6');
    grad.addColorStop(1, '#d89fa4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 42; i++) {
      const cx = rngRange(rng, 0, 512);
      const cy = rngRange(rng, 0, 512);
      const r = rngRange(rng, 35, 130);
      const rad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      rad.addColorStop(0, i % 3 === 0 ? '#fff3f4' : '#d69098');
      rad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = rngRange(rng, 0.07, 0.16);
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  });
}

export function createDripGlazeTexture(seed: number): THREE.CanvasTexture {
  const key = `vase-drip:${seed & 31}`;
  return getOrCreate(key, () => {
    const [canvas, ctx] = makeCanvas(512, 512);
    const rng = createRng('vaseDrip', seed & 31);

    const base = ctx.createLinearGradient(0, 0, 0, 512);
    base.addColorStop(0, '#efebe0');
    base.addColorStop(0.6, '#e7e2d4');
    base.addColorStop(1, '#d6cfbe');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 320; i++) {
      ctx.globalAlpha = rngRange(rng, 0.08, 0.22);
      ctx.fillStyle = i % 2 === 0 ? '#9c927d' : '#c2b8a3';
      ctx.beginPath();
      ctx.arc(rngRange(rng, 0, 512), rngRange(rng, 0, 512), rngRange(rng, 0.8, 2.2), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 0.84;
    const dripGrad = ctx.createLinearGradient(0, 0, 0, 320);
    dripGrad.addColorStop(0, '#8ba88e');
    dripGrad.addColorStop(0.5, '#a6bea2');
    dripGrad.addColorStop(1, '#cbd8c2');
    ctx.fillStyle = dripGrad;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(512, 0);
    const cols = 32;
    const depths: number[] = [];
    for (let i = 0; i <= cols; i++) {
      depths.push(rngRange(rng, 95, 290));
    }
    depths[cols] = depths[0];
    for (let i = cols; i >= 0; i--) {
      const x = (i / cols) * 512;
      const y = depths[i];
      if (i === cols) {
        ctx.lineTo(x, y);
      } else {
        const nextX = ((i + 1) / cols) * 512;
        const midX = (x + nextX) * 0.5;
        ctx.quadraticCurveTo(midX, Math.max(depths[i], depths[i + 1]) + 28, x, y);
      }
    }
    ctx.closePath();
    ctx.fill();

    for (let i = 0; i < 18; i++) {
      const x = rngRange(rng, 0, 512);
      const h = rngRange(rng, 120, 340);
      const w = rngRange(rng, 8, 22);
      ctx.globalAlpha = rngRange(rng, 0.14, 0.28);
      ctx.fillStyle = '#7e9b82';
      ctx.beginPath();
      ctx.roundRect(x, 0, w, h, w * 0.5);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  });
}

export function createBlueBowlTexture(seed: number): THREE.CanvasTexture {
  const key = `vase-blue-bowl:${seed & 31}`;
  return getOrCreate(key, () => {
    const [canvas, ctx] = makeCanvas(512, 512);
    const rng = createRng('vaseBlueBowl', seed & 31);

    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#c8d9e6');
    grad.addColorStop(0.25, '#a2bdd2');
    grad.addColorStop(0.75, '#82a2bc');
    grad.addColorStop(1, '#6d8ca8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 36; i++) {
      const cx = rngRange(rng, 0, 512);
      const cy = rngRange(rng, 0, 512);
      const r = rngRange(rng, 30, 110);
      const rad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      rad.addColorStop(0, i % 2 === 0 ? '#dfebf4' : '#5e7e99');
      rad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = rngRange(rng, 0.08, 0.16);
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 0.09;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    for (let y = 16; y < 512; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  });
}

export function createTerracottaTexture(seed: number): THREE.CanvasTexture {
  const key = `vase-terracotta:${seed & 31}`;
  return getOrCreate(key, () => {
    const [canvas, ctx] = makeCanvas(512, 512);
    const rng = createRng('vaseClay', seed & 31);

    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#de9f82');
    grad.addColorStop(0.5, '#d18d6e');
    grad.addColorStop(1, '#ba7659');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 40; i++) {
      const cx = rngRange(rng, 0, 512);
      const cy = rngRange(rng, 0, 512);
      const r = rngRange(rng, 30, 100);
      const rad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      rad.addColorStop(0, i % 2 === 0 ? '#ecc2ab' : '#9f5e44');
      rad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = rngRange(rng, 0.08, 0.16);
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < 520; i++) {
      ctx.globalAlpha = rngRange(rng, 0.08, 0.22);
      ctx.fillStyle = i % 3 === 0 ? '#f3dfd0' : '#7a4531';
      ctx.beginPath();
      ctx.arc(rngRange(rng, 0, 512), rngRange(rng, 0, 512), rngRange(rng, 0.6, 1.9), 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  });
}

export function createMoodBackgroundTexture(innerHex: string, outerHex: string): THREE.CanvasTexture {
  const key = `mood-bg:${innerHex}:${outerHex}`;
  return getOrCreate(key, () => {
    const [canvas, ctx] = makeCanvas(512, 512);
    const grad = ctx.createRadialGradient(256, 220, 40, 256, 256, 390);
    grad.addColorStop(0, innerHex);
    grad.addColorStop(1, outerHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  });
}

export function createSoftShadowTexture(): THREE.CanvasTexture {
  return getOrCreate('soft-shadow-v3', () => {
    const [canvas, ctx] = makeCanvas(256, 256);
    // Rich dark contact-occlusion core hugging the vase footprint + feathered outer penumbra
    const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
    grad.addColorStop(0.0, 'rgba(54, 34, 24, 0.62)');
    grad.addColorStop(0.46, 'rgba(60, 38, 28, 0.46)');
    grad.addColorStop(0.68, 'rgba(78, 54, 42, 0.22)');
    grad.addColorStop(0.88, 'rgba(92, 68, 56, 0.06)');
    grad.addColorStop(1.0, 'rgba(92, 68, 56, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  });
}

/**
 * Soft edge-feathered diagonal window sunlight shaft texture for lightweight volumetric air depth.
 */
export function createSunbeamShaftTexture(): THREE.CanvasTexture {
  return getOrCreate('window-sunbeam-shaft', () => {
    const [canvas, ctx] = makeCanvas(256, 512);
    // Horizontal soft beam envelope (bright in middle, 0 at left/right edges)
    const hGrad = ctx.createLinearGradient(0, 0, 256, 0);
    hGrad.addColorStop(0.0, 'rgba(255, 248, 232, 0)');
    hGrad.addColorStop(0.24, 'rgba(255, 248, 232, 0.45)');
    hGrad.addColorStop(0.46, 'rgba(255, 250, 238, 0.85)');
    hGrad.addColorStop(0.56, 'rgba(255, 248, 232, 0.25)'); // subtle window mullion shadow band!
    hGrad.addColorStop(0.74, 'rgba(255, 250, 238, 0.72)');
    hGrad.addColorStop(1.0, 'rgba(255, 248, 232, 0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, 256, 512);

    // Multiply by smooth vertical fade (strongest near upper window, gently dissipating toward table)
    ctx.globalCompositeOperation = 'destination-in';
    const vGrad = ctx.createLinearGradient(0, 0, 0, 512);
    vGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
    vGrad.addColorStop(0.18, 'rgba(255, 255, 255, 0.85)');
    vGrad.addColorStop(0.68, 'rgba(255, 255, 255, 0.42)');
    vGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 256, 512);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  });
}

export function createBokehTexture(): THREE.CanvasTexture {
  return getOrCreate('bokeh-disc', () => {
    const [canvas, ctx] = makeCanvas(128, 128);
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    grad.addColorStop(0.72, 'rgba(255, 255, 255, 0.45)');
    grad.addColorStop(0.92, 'rgba(255, 255, 255, 0.12)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  });
}
