import * as THREE from 'three';
import { createRng, rngRange } from './prng';

const textureCache = new Map<string, THREE.CanvasTexture>();
const textureSetCache = new Map<string, BotanicalTextureSet>();

export interface BotanicalTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  alphaMap?: THREE.CanvasTexture;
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
  const key = `pbr-petal:${style}:${primaryHex}:${secondaryHex}:${throatHex}:${seed & 7}`;
  const cached = textureSetCache.get(key);
  if (cached) return cached;

  const size = 512;
  const rng = createRng('pbrPetal', style, primaryHex, seed & 7);

  // ==================== 1. DIFFUSE MAP ====================
  const [mapCanvas, mCtx] = makeCanvas(size, size);
  const lightTip = mixHex(primaryHex, '#fffdf9', style === 'velvet-round' ? 0.22 : 0.34);
  const deepBase = mixHex(secondaryHex, throatHex, style === 'speckled-lily' ? 0.45 : 0.32);

  // Base vertical botanical pigment transition (v=0 base at bottom y=512, v=1 tip at top y=0)
  const vGrad = mCtx.createLinearGradient(0, size, 0, 0);
  vGrad.addColorStop(0.0, deepBase);
  vGrad.addColorStop(0.24, secondaryHex);
  vGrad.addColorStop(0.68, primaryHex);
  vGrad.addColorStop(0.94, lightTip);
  vGrad.addColorStop(1.0, mixHex(primaryHex, '#ffffff', 0.42));
  mCtx.fillStyle = vGrad;
  mCtx.fillRect(0, 0, size, size);

  // Radial throat glow near petal base (y = size)
  const throatGrad = mCtx.createRadialGradient(size * 0.5, size * 0.96, 12, size * 0.5, size * 0.94, size * 0.48);
  throatGrad.addColorStop(0, mixHex(throatHex, secondaryHex, 0.4));
  throatGrad.addColorStop(0.55, 'rgba(255,255,255,0)');
  mCtx.globalAlpha = style === 'cupped-waxy' ? 0.48 : 0.34;
  mCtx.fillStyle = throatGrad;
  mCtx.fillRect(0, 0, size, size);

  // Subtle translucent edge blush for rose/peony/hydrangea
  if (style === 'velvet-round' || style === 'ruffled-silk' || style === 'veined-bract') {
    const rimGrad = mCtx.createRadialGradient(size * 0.5, size * 0.56, size * 0.2, size * 0.5, size * 0.5, size * 0.56);
    rimGrad.addColorStop(0, 'rgba(255,255,255,0)');
    rimGrad.addColorStop(0.75, 'rgba(255,255,255,0)');
    rimGrad.addColorStop(1, mixHex(secondaryHex, '#ffffff', 0.25));
    mCtx.globalAlpha = 0.24;
    mCtx.fillStyle = rimGrad;
    mCtx.fillRect(0, 0, size, size);
  }

  // Organic painterly pigment clouds (breaks up computer-flat gradients)
  for (let i = 0; i < 28; i++) {
    const cx = rngRange(rng, 40, size - 40);
    const cy = rngRange(rng, 40, size - 40);
    const r = rngRange(rng, 38, 128);
    const rad = mCtx.createRadialGradient(cx, cy, 4, cx, cy, r);
    rad.addColorStop(0, i % 2 === 0 ? lightTip : secondaryHex);
    rad.addColorStop(1, 'rgba(255,255,255,0)');
    mCtx.globalAlpha = rngRange(rng, 0.05, 0.12);
    mCtx.fillStyle = rad;
    mCtx.beginPath();
    mCtx.arc(cx, cy, r, 0, Math.PI * 2);
    mCtx.fill();
  }

  // Fine botanical vein network fanning gracefully from base to tip
  const veinCount = style === 'narrow-ray' ? 7 : style === 'veined-bract' ? 15 : 19;
  for (let i = 0; i < veinCount; i++) {
    const frac = (i / (veinCount - 1)) * 2 - 1; // -1..1
    const startX = size * 0.5 + frac * size * 0.08;
    const ctrlX = size * 0.5 + frac * size * 0.34 + rngRange(rng, -8, 8);
    const endX = size * 0.5 + frac * size * 0.46 + rngRange(rng, -10, 10);
    const endY = size * (0.04 + Math.abs(frac) * 0.14);

    // Subtle dark vein shadow
    mCtx.globalAlpha = style === 'veined-bract' ? 0.24 : 0.13;
    mCtx.strokeStyle = deepBase;
    mCtx.lineWidth = Math.abs(frac) < 0.15 ? 2.4 : 1.3;
    mCtx.beginPath();
    mCtx.moveTo(startX, size);
    mCtx.quadraticCurveTo(ctrlX, size * 0.52, endX, endY);
    mCtx.stroke();

    // Adjacent luminous micro-highlight (gives real translucent tissue look)
    mCtx.globalAlpha = 0.14;
    mCtx.strokeStyle = '#ffffff';
    mCtx.lineWidth = 1.0;
    mCtx.beginPath();
    mCtx.moveTo(startX + 1.5, size);
    mCtx.quadraticCurveTo(ctrlX + 1.5, size * 0.52, endX + 1.5, endY);
    mCtx.stroke();

    // Secondary cross-veinlets for hydrangea bracts
    if (style === 'veined-bract' && i % 2 === 0) {
      mCtx.globalAlpha = 0.16;
      mCtx.strokeStyle = deepBase;
      mCtx.lineWidth = 0.9;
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

  // Lily throat botanical freckles / papillae
  if (style === 'speckled-lily') {
    mCtx.globalAlpha = 0.48;
    mCtx.fillStyle = mixHex(throatHex, '#8c3c4c', 0.65);
    for (let i = 0; i < 36; i++) {
      const sy = rngRange(rng, size * 0.48, size * 0.88);
      const spread = (1 - (sy - size * 0.48) / (size * 0.42)) * 90 + 24;
      const sx = size * 0.5 + rngRange(rng, -spread, spread);
      const rx = rngRange(rng, 1.8, 3.8);
      const ry = rx * rngRange(rng, 1.3, 2.0);
      mCtx.beginPath();
      mCtx.ellipse(sx, sy, rx, ry, rngRange(rng, -0.3, 0.3), 0, Math.PI * 2);
      mCtx.fill();
    }
    // Luminous central lime-cream midrib stripe on lily
    mCtx.globalAlpha = 0.32;
    const midGrad = mCtx.createLinearGradient(size * 0.5 - 16, 0, size * 0.5 + 16, 0);
    midGrad.addColorStop(0, 'rgba(255,255,255,0)');
    midGrad.addColorStop(0.5, '#f6f8e2');
    midGrad.addColorStop(1, 'rgba(255,255,255,0)');
    mCtx.fillStyle = midGrad;
    mCtx.fillRect(size * 0.5 - 18, size * 0.14, 36, size * 0.84);
  }

  // ==================== 2. BUMP MAP (Silk Micro-striations + Creases) ====================
  const [bumpCanvas, bCtx] = makeCanvas(size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Soft longitudinal silk flutes (light catches realistic petal folds!)
  const fluteCount = style === 'ruffled-silk' ? 28 : style === 'narrow-ray' ? 9 : 18;
  for (let i = 0; i < fluteCount; i++) {
    const frac = (i / (fluteCount - 1)) * 2 - 1;
    const startX = size * 0.5 + frac * size * 0.1;
    const endX = size * 0.5 + frac * size * 0.48;
    const bright = i % 2 === 0;
    bCtx.globalAlpha = style === 'ruffled-silk' ? 0.22 : 0.15;
    bCtx.strokeStyle = bright ? '#c8c8c8' : '#3a3a3a';
    bCtx.lineWidth = style === 'narrow-ray' ? 14 : 9;
    bCtx.beginPath();
    bCtx.moveTo(startX, size);
    bCtx.quadraticCurveTo(size * 0.5 + frac * size * 0.32, size * 0.5, endX, size * 0.04);
    bCtx.stroke();
  }

  // Crisp fine silk fiber striations
  for (let i = 0; i < 90; i++) {
    const frac = rngRange(rng, -0.95, 0.95);
    bCtx.globalAlpha = rngRange(rng, 0.06, 0.14);
    bCtx.strokeStyle = i % 2 === 0 ? '#dadada' : '#4a4a4a';
    bCtx.lineWidth = rngRange(rng, 1.0, 2.2);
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
    // Organic softly scalloped/notched top rim (peony / cosmos)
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
    // Broad lush obovate / subtle heart-top rose & ranunculus petal
    aCtx.moveTo(size * 0.40, size);
    aCtx.bezierCurveTo(size * 0.04, size * 0.72, size * 0.02, size * 0.14, size * 0.28, size * 0.04);
    aCtx.quadraticCurveTo(size * 0.50, size * 0.09, size * 0.72, size * 0.04);
    aCtx.bezierCurveTo(size * 0.98, size * 0.14, size * 0.96, size * 0.72, size * 0.60, size);
    aCtx.closePath();
  } else if (style === 'narrow-ray') {
    // Graceful elongated daisy/sunflower ray with delicate rounded tip
    aCtx.moveTo(size * 0.34, size);
    aCtx.bezierCurveTo(size * 0.10, size * 0.65, size * 0.08, size * 0.16, size * 0.34, size * 0.04);
    aCtx.quadraticCurveTo(size * 0.50, size * 0.01, size * 0.66, size * 0.04);
    aCtx.bezierCurveTo(size * 0.92, size * 0.16, size * 0.90, size * 0.65, size * 0.66, size);
    aCtx.closePath();
  } else {
    // Smooth classical tulip / lily oval with gentle tapered tip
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

  const alphaMap = new THREE.CanvasTexture(alphaCanvas);
  alphaMap.anisotropy = 4;

  const set: BotanicalTextureSet = { map, bumpMap, alphaMap };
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
 * Generates subtle fibrous longitudinal striations for natural botanical stems.
 */
export function createStemTextureSet(baseHex: string, seed: number): BotanicalTextureSet {
  const key = `pbr-stem:${baseHex}:${seed & 7}`;
  const cached = textureSetCache.get(key);
  if (cached) return cached;

  const rng = createRng('pbrStem', baseHex, seed & 7);
  const [mapCanvas, mCtx] = makeCanvas(128, 256);
  const [bumpCanvas, bCtx] = makeCanvas(128, 256);

  mCtx.fillStyle = baseHex;
  mCtx.fillRect(0, 0, 128, 256);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 128, 256);

  const lighter = mixHex(baseHex, '#d9e8cf', 0.28);
  const darker = mixHex(baseHex, '#2d3f29', 0.3);

  for (let i = 0; i < 40; i++) {
    const x = rngRange(rng, 0, 128);
    const w = rngRange(rng, 1.5, 4.5);
    mCtx.globalAlpha = rngRange(rng, 0.1, 0.22);
    mCtx.fillStyle = i % 2 === 0 ? lighter : darker;
    mCtx.fillRect(x, 0, w, 256);

    bCtx.globalAlpha = rngRange(rng, 0.12, 0.26);
    bCtx.fillStyle = i % 2 === 0 ? '#bcbcbc' : '#4a4a4a';
    bCtx.fillRect(x, 0, w, 256);
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const set: BotanicalTextureSet = { map, bumpMap };
  textureSetCache.set(key, set);
  return set;
}

// ==================== HOME TABLETOP & NATURAL WINDOW LIGHT TEXTURES ====================

/**
 * Generates a realistic 1024x1024 light natural oak tabletop texture set (diffuse + bump).
 */
export function createOakWoodTextureSet(seed: number): BotanicalTextureSet {
  const key = `home-oak:${seed & 15}`;
  const cached = textureSetCache.get(key);
  if (cached) return cached;

  const size = 1024;
  const rng = createRng('homeOak', seed & 15);
  const [mapCanvas, mCtx] = makeCanvas(size, size);
  const [bumpCanvas, bCtx] = makeCanvas(size, size);

  // Warm sunlit natural honey-oak base (rich enough to show natural grain & window shadows!)
  const baseGrad = mCtx.createLinearGradient(0, 0, size, 0);
  baseGrad.addColorStop(0, '#c7a27c');
  baseGrad.addColorStop(0.35, '#d2b08b');
  baseGrad.addColorStop(0.7, '#c49d76');
  baseGrad.addColorStop(1, '#cfa982');
  mCtx.fillStyle = baseGrad;
  mCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle wide plank tone variation (5 natural oak boards)
  const plankCount = 5;
  const plankH = size / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const toneShift = rngRange(rng, -0.05, 0.05);
    mCtx.fillStyle = toneShift >= 0 ? 'rgba(255, 246, 232, 0.22)' : 'rgba(148, 108, 72, 0.12)';
    mCtx.globalAlpha = Math.abs(toneShift) * 9;
    mCtx.fillRect(0, y0, size, plankH);

    // Subtle board seam groove
    if (p > 0) {
      mCtx.globalAlpha = 0.22;
      mCtx.fillStyle = '#9c7c5c';
      mCtx.fillRect(0, y0 - 1, size, 2.2);

      bCtx.globalAlpha = 0.65;
      bCtx.fillStyle = '#2a2a2a';
      bCtx.fillRect(0, y0 - 1.5, size, 3);
    }

    // Flowing organic oak grain fibers within each plank
    const fiberCount = 68;
    for (let f = 0; f < fiberCount; f++) {
      const fy = y0 + rngRange(rng, 2, plankH - 2);
      const waveAmp = rngRange(rng, 1.2, 6.5);
      const waveFreq = rngRange(rng, 0.004, 0.012);
      const phase = rngRange(rng, 0, Math.PI * 2);
      const isDark = f % 3 !== 0;

      mCtx.globalAlpha = rngRange(rng, 0.08, 0.22);
      mCtx.strokeStyle = isDark ? '#8b6542' : '#ebd4b8';
      mCtx.lineWidth = rngRange(rng, 0.8, 2.8);
      mCtx.beginPath();
      for (let x = 0; x <= size; x += 24) {
        const y = fy + Math.sin(x * waveFreq + phase) * waveAmp;
        if (x === 0) mCtx.moveTo(x, y);
        else mCtx.lineTo(x, y);
      }
      mCtx.stroke();

      bCtx.globalAlpha = rngRange(rng, 0.06, 0.15);
      bCtx.strokeStyle = isDark ? '#585858' : '#a8a8a8';
      bCtx.lineWidth = rngRange(rng, 0.8, 2.2);
      bCtx.beginPath();
      for (let x = 0; x <= size; x += 24) {
        const y = fy + Math.sin(x * waveFreq + phase) * waveAmp;
        if (x === 0) bCtx.moveTo(x, y);
        else bCtx.lineTo(x, y);
      }
      bCtx.stroke();
    }

    // Occasional gentle oak cathedral ring / soft knot
    if (p % 2 === 0) {
      const kx = rngRange(rng, 140, size - 140);
      const ky = y0 + plankH * rngRange(rng, 0.3, 0.7);
      for (let r = 1; r <= 5; r++) {
        mCtx.globalAlpha = 0.08;
        mCtx.strokeStyle = '#a07b58';
        mCtx.lineWidth = 1.6;
        mCtx.beginPath();
        mCtx.ellipse(kx, ky, r * 26, r * 5.2, 0, 0, Math.PI * 2);
        mCtx.stroke();
      }
    }
  }

  // Fine horizontal oak pores
  for (let i = 0; i < 650; i++) {
    const x = rngRange(rng, 0, size);
    const y = rngRange(rng, 0, size);
    const len = rngRange(rng, 6, 22);
    mCtx.globalAlpha = rngRange(rng, 0.05, 0.13);
    mCtx.fillStyle = '#8f6c4b';
    mCtx.fillRect(x, y, len, 1.1);

    bCtx.globalAlpha = 0.14;
    bCtx.fillStyle = '#484848';
    bCtx.fillRect(x, y, len, 1.1);
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.2, 2.2);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.2, 2.2);
  bumpMap.anisotropy = 4;

  const set: BotanicalTextureSet = { map, bumpMap };
  textureSetCache.set(key, set);
  return set;
}

/**
 * Generates a delicate woven oatmeal-linen round coaster/placemat texture set (diffuse + bump + alpha).
 */
export function createLinenPlacematTextureSet(seed: number): BotanicalTextureSet {
  const key = `home-linen:${seed & 15}`;
  const cached = textureSetCache.get(key);
  if (cached) return cached;

  const size = 512;
  const rng = createRng('homeLinen', seed & 15);
  const [mapCanvas, mCtx] = makeCanvas(size, size);
  const [bumpCanvas, bCtx] = makeCanvas(size, size);
  const [alphaCanvas, aCtx] = makeCanvas(size, size);

  mCtx.fillStyle = '#e7ddcd';
  mCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle woven linen warp & weft threads
  const step = 4;
  for (let i = 0; i < size; i += step) {
    const shadeH = rngRange(rng, 0.08, 0.18);
    mCtx.globalAlpha = shadeH;
    mCtx.fillStyle = i % 8 === 0 ? '#bfb099' : '#f7f1e6';
    mCtx.fillRect(0, i, size, 1.8);
    mCtx.fillRect(i, 0, 1.8, size);

    bCtx.globalAlpha = 0.24;
    bCtx.fillStyle = i % 8 === 0 ? '#555555' : '#b2b2b2';
    bCtx.fillRect(0, i, size, 1.8);
    bCtx.fillRect(i, 0, 1.8, size);
  }

  // Soft stitched hem ring near outer edge
  mCtx.globalAlpha = 0.28;
  mCtx.strokeStyle = '#c5b69f';
  mCtx.lineWidth = 2.5;
  mCtx.setLineDash([7, 5]);
  mCtx.beginPath();
  mCtx.arc(256, 256, 224, 0, Math.PI * 2);
  mCtx.stroke();
  mCtx.setLineDash([]);

  // Soft circular alpha mask
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, size, size);
  const aGrad = aCtx.createRadialGradient(256, 256, 225, 256, 256, 250);
  aGrad.addColorStop(0, '#ffffff');
  aGrad.addColorStop(0.85, '#ffffff');
  aGrad.addColorStop(1, '#000000');
  aCtx.fillStyle = aGrad;
  aCtx.beginPath();
  aCtx.arc(256, 256, 250, 0, Math.PI * 2);
  aCtx.fill();

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;

  const alphaMap = new THREE.CanvasTexture(alphaCanvas);

  const set: BotanicalTextureSet = { map, bumpMap, alphaMap };
  textureSetCache.set(key, set);
  return set;
}

/**
 * Generates a warm sunlit limewash plaster interior wall texture tinted by the active Mood.
 * Includes a soft diagonal window sunlight wash across the upper-left wall!
 */
export function createSunlitPlasterWallTexture(
  innerHex: string,
  outerHex: string,
  isDark: boolean,
  seed: number
): THREE.CanvasTexture {
  const key = `home-wall:${innerHex}:${outerHex}:${isDark}:${seed & 7}`;
  return getOrCreate(key, () => {
    const [canvas, ctx] = makeCanvas(1024, 512);
    const rng = createRng('homeWall', innerHex, seed & 7);

    // Base warm home limewash plaster gradient (brighter above table, softer shadowed lower wall)
    const wallTop = isDark ? mixHex(innerHex, '#18223d', 0.25) : mixHex(innerHex, '#f7f1e7', 0.45);
    const wallBot = isDark ? outerHex : mixHex(outerHex, '#dfd3c5', 0.38);
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, wallTop);
    grad.addColorStop(0.68, mixHex(wallTop, wallBot, 0.45));
    grad.addColorStop(1, wallBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    // Subtle organic plaster trowel clouds
    for (let i = 0; i < 65; i++) {
      const cx = rngRange(rng, 0, 1024);
      const cy = rngRange(rng, 0, 512);
      const r = rngRange(rng, 55, 190);
      const rad = ctx.createRadialGradient(cx, cy, 8, cx, cy, r);
      rad.addColorStop(0, i % 2 === 0 ? (isDark ? '#32426b' : '#ffffff') : wallBot);
      rad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = isDark ? 0.06 : 0.09;
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft out-of-focus sunlit window light patch falling diagonally onto the back wall (z = -R is u = 0.5 -> x = 512!)
    ctx.save();
    ctx.translate(525, 275);
    ctx.rotate(-0.16);
    ctx.filter = 'blur(14px)';
    ctx.globalAlpha = isDark ? 0.2 : 0.56;
    ctx.fillStyle = isDark ? '#ffdfa8' : '#fffdf4';
    const paneW = 115;
    const paneH = 128;
    const gap = 22;
    ctx.fillRect(-paneW - gap * 0.5, -paneH - gap * 0.5, paneW, paneH);
    ctx.fillRect(gap * 0.5, -paneH - gap * 0.5, paneW, paneH);
    ctx.fillRect(-paneW - gap * 0.5, gap * 0.5, paneW, paneH);
    ctx.fillRect(gap * 0.5, gap * 0.5, paneW, paneH);

    // Subtle botanical leaf shadows cast softly across the sunlit window patch
    ctx.globalAlpha = isDark ? 0.12 : 0.18;
    ctx.fillStyle = wallBot;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.ellipse(
        rngRange(rng, -135, 135),
        rngRange(rng, -135, 135),
        rngRange(rng, 22, 54),
        rngRange(rng, 10, 22),
        rngRange(rng, -0.8, 0.8),
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();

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
  return getOrCreate('soft-shadow', () => {
    const [canvas, ctx] = makeCanvas(256, 256);
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, 'rgba(130, 96, 112, 0.28)');
    grad.addColorStop(0.55, 'rgba(130, 96, 112, 0.12)');
    grad.addColorStop(1, 'rgba(130, 96, 112, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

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
