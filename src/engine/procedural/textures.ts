import * as THREE from 'three';
import { createRng, rngRange } from './prng';

const textureCache = new Map<string, THREE.CanvasTexture>();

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

export function createWatercolorPetalTexture(
  primaryHex: string,
  secondaryHex: string,
  seed: number
): THREE.CanvasTexture {
  const key = `petal:${primaryHex}:${secondaryHex}:${seed & 31}`;
  return getOrCreate(key, () => {
    const [canvas, ctx] = makeCanvas(256, 256);
    const rng = createRng('petalTex', primaryHex, seed & 31);

    // Base soft vertical watercolor wash (richer near base, translucent/light near tip)
    const grad = ctx.createLinearGradient(0, 256, 0, 0);
    grad.addColorStop(0, secondaryHex);
    grad.addColorStop(0.45, primaryHex);
    grad.addColorStop(1, '#ffffff');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Blend primary color softly back over top so tip isn't harsh pure white
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = primaryHex;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle organic watercolor pigment blotches
    for (let i = 0; i < 18; i++) {
      const cx = rngRange(rng, 20, 236);
      const cy = rngRange(rng, 20, 236);
      const r = rngRange(rng, 28, 92);
      const rad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
      const col = i % 2 === 0 ? secondaryHex : '#ffffff';
      rad.addColorStop(0, col);
      rad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = rngRange(rng, 0.06, 0.14);
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Delicate botanical vein lines fanning upward
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = secondaryHex;
    ctx.lineWidth = 1.4;
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(128 + i * 5, 256);
      ctx.quadraticCurveTo(128 + i * 18, 128, 128 + i * 26, 8);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  });
}

export function createLeafTexture(
  primaryHex: string,
  secondaryHex: string,
  seed: number
): THREE.CanvasTexture {
  const key = `leaf:${primaryHex}:${secondaryHex}:${seed & 15}`;
  return getOrCreate(key, () => {
    const [canvas, ctx] = makeCanvas(256, 256);
    const rng = createRng('leafTex', primaryHex, seed & 15);

    const grad = ctx.createLinearGradient(0, 256, 0, 0);
    grad.addColorStop(0, secondaryHex);
    grad.addColorStop(0.55, primaryHex);
    grad.addColorStop(1, primaryHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Soft painterly dapple
    for (let i = 0; i < 14; i++) {
      const cx = rngRange(rng, 20, 236);
      const cy = rngRange(rng, 20, 236);
      const r = rngRange(rng, 24, 75);
      const rad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
      rad.addColorStop(0, i % 2 === 0 ? '#eef5eb' : secondaryHex);
      rad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = 0.11;
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center midrib + lateral feather veins
    ctx.globalAlpha = 0.24;
    ctx.strokeStyle = '#edf3ea';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(128, 252);
    ctx.lineTo(128, 12);
    ctx.stroke();

    ctx.lineWidth = 1.4;
    for (let i = 0; i < 7; i++) {
      const y = 220 - i * 28;
      ctx.beginPath();
      ctx.moveTo(128, y);
      ctx.quadraticCurveTo(165, y - 10, 205, y - 34);
      ctx.moveTo(128, y);
      ctx.quadraticCurveTo(91, y - 10, 51, y - 34);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  });
}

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

    // Watercolor ceramic clouds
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

    // Warm speckled stoneware cream base
    const base = ctx.createLinearGradient(0, 0, 0, 512);
    base.addColorStop(0, '#efebe0');
    base.addColorStop(0.6, '#e7e2d4');
    base.addColorStop(1, '#d6cfbe');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 512);

    // Delicate mineral speckles
    for (let i = 0; i < 320; i++) {
      ctx.globalAlpha = rngRange(rng, 0.08, 0.22);
      ctx.fillStyle = i % 2 === 0 ? '#9c927d' : '#c2b8a3';
      ctx.beginPath();
      ctx.arc(rngRange(rng, 0, 512), rngRange(rng, 0, 512), rngRange(rng, 0.8, 2.2), 0, Math.PI * 2);
      ctx.fill();
    }

    // Celadon/sage glaze dripping organically from the top rim (v=1 -> y=0 in canvas)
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
    depths[cols] = depths[0]; // seamless wrap around cylinder!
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

    // Soft translucent glaze sheen streaks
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

    // Horizontal ceramic wheel throwing rings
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

    // Warm kiln-fired mineral mottling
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

    // Fine earthen grit speckles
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

export function createSunflowerDiscTexture(centerHex: string, seed: number): THREE.CanvasTexture {
  const key = `sunflower-disc:${centerHex}:${seed & 15}`;
  return getOrCreate(key, () => {
    const [canvas, ctx] = makeCanvas(256, 256);
    const rng = createRng('sfDisc', centerHex, seed & 15);

    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 126);
    grad.addColorStop(0, '#442815');
    grad.addColorStop(0.65, centerHex);
    grad.addColorStop(0.9, '#8a5d2a');
    grad.addColorStop(1, '#c8922d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Fibonacci phyllotaxis seed dots
    const golden = 2.3999632;
    for (let i = 0; i < 180; i++) {
      const r = Math.sqrt(i / 180) * 114;
      const a = i * golden;
      const x = 128 + Math.cos(a) * r;
      const y = 128 + Math.sin(a) * r;
      ctx.globalAlpha = 0.45 + rngRange(rng, 0, 0.35);
      ctx.fillStyle = i > 135 ? '#c7933a' : i % 2 === 0 ? '#3a2011' : '#754b27';
      ctx.beginPath();
      ctx.arc(x, y, 2.2 + (i / 180) * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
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
