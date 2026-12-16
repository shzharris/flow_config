import * as THREE from 'three';
import { ASSET_MAP } from '../../data/catalog';
import { createRng, rngRange } from './prng';
import { applyBotanicalSSS } from './sss';
import {
  createBotanicalPetalTextureSet,
  createPollenDiscTextureSet,
  type PetalStyle,
} from './textures';
import type { FlowerAssetId } from '../../types/bouquet';

/**
 * Generates a curved, gently cupped botanical petal mesh whose UV [0..1]x[0..1]
 * maps cleanly to the 512x512 diffuse, bump, and alphaMap textures.
 * Supports natural upper-rim reflex curl (like real garden roses) and organic silk waves.
 */
function createBotanicalPetalGeometry(
  width: number,
  length: number,
  cupDepth: number,
  tipCurl: number,
  reflexEdge = 0,
  ruffle = 0
): THREE.BufferGeometry {
  const segU = 10;
  const segV = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = base, 1 = tip
    // Subtle organic narrowing at very base so stem attachment stays clean
    const baseTaper = 0.42 + 0.58 * Math.min(1, Math.pow(v * 2.2, 0.6));
    const halfW = width * 0.5 * baseTaper;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const s = u * 2 - 1; // -1..1

      const x = s * halfW;
      const y = v * length;

      // Natural transverse cupping (bowls inward)
      const cupZ = (1 - s * s) * cupDepth * Math.sin(v * Math.PI);
      // Graceful longitudinal outward arch
      const archZ = -tipCurl * Math.pow(v, 2.0);
      // Classic garden-rose reflex: outer upper corners curl gently backward!
      const reflexZ = reflexEdge > 0 ? -reflexEdge * Math.pow(v, 2.8) * (0.35 + 0.65 * s * s) : 0;
      // Silky wavy margin ruffle (peony / cosmos)
      const ruffleZ = ruffle > 0 ? Math.sin(s * Math.PI * 2.5) * ruffle * Math.pow(v, 1.9) : 0;

      const z = cupZ + archZ + reflexZ + ruffleZ;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

interface PetalMaterialOptions {
  style: PetalStyle;
  primary: string;
  secondary: string;
  throat: string;
  seed: number;
  aoShade?: number;       // 0.72 for deep inner shadow petals -> 1.02 for luminous outer petals
  roughness?: number;
  sheen?: number;
  bumpScale?: number;
  useAlpha?: boolean;
}

function makeVelvetPetalMaterial(opts: PetalMaterialOptions): THREE.MeshPhysicalMaterial {
  const texSet = createBotanicalPetalTextureSet(
    opts.style,
    opts.primary,
    opts.secondary,
    opts.throat,
    opts.seed
  );
  const shade = opts.aoShade ?? 1.0;
  const col = new THREE.Color('#ffffff').multiplyScalar(shade);
  const sheenColor = new THREE.Color(opts.primary).lerp(new THREE.Color('#ffffff'), 0.45);

  const mat = new THREE.MeshPhysicalMaterial({
    map: texSet.map,
    bumpMap: texSet.bumpMap,
    bumpScale: opts.bumpScale ?? 0.022,
    alphaMap: opts.useAlpha === false ? undefined : texSet.alphaMap,
    alphaTest: opts.useAlpha === false ? 0 : 0.46,
    color: col,
    roughness: opts.roughness ?? 0.56,
    metalness: 0.0,
    sheen: opts.sheen ?? 0.52,
    sheenRoughness: 0.62,
    sheenColor,
    side: THREE.DoubleSide,
  });

  // Warm backlit subsurface translucency through thin flower petals
  const sssTint = new THREE.Color(opts.primary).lerp(new THREE.Color('#fff3dc'), 0.42);
  const sssStrength =
    opts.style === 'ruffled-silk' || opts.style === 'narrow-ray'
      ? 0.52
      : opts.style === 'cupped-waxy'
        ? 0.44
        : 0.42;
  return applyBotanicalSSS(mat, { tint: sssTint, strength: sssStrength, power: 2.2 });
}

function createPlanarUvDomeGeometry(radius: number, heightScale: number): THREE.BufferGeometry {
  const geom = new THREE.SphereGeometry(radius, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.65);
  geom.scale(1, heightScale, 1);
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, 0.5 + x / (radius * 2.04), 0.5 + z / (radius * 2.04));
  }
  uv.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

function addGreenCalyx(group: THREE.Group, scale = 1.0): void {
  const calyxMat = new THREE.MeshPhysicalMaterial({
    color: '#5b7d53',
    roughness: 0.65,
    sheen: 0.2,
    side: THREE.DoubleSide,
  });
  const base = new THREE.Mesh(new THREE.SphereGeometry(0.052 * scale, 12, 10), calyxMat);
  base.scale.set(1, 0.72, 1);
  base.position.y = -0.045 * scale;
  group.add(base);

  const sepalGeom = createBotanicalPetalGeometry(0.045 * scale, 0.14 * scale, 0.012, 0.055, 0.01);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const sepal = new THREE.Mesh(sepalGeom, calyxMat);
    sepal.rotation.y = a;
    sepal.rotation.x = 1.32;
    sepal.position.y = -0.025 * scale;
    group.add(sepal);
  }
}

/**
 * Generates a complete deterministic 3D flower head with PBR botanical textures,
 * velvet sheen, micro-vein bump relief, and 3-tier inner-cup ambient occlusion depth.
 */
export function createFlowerHead(
  assetId: FlowerAssetId,
  colorShift: number,
  seed: number
): THREE.Group {
  const group = new THREE.Group();
  const asset = ASSET_MAP[assetId];
  const palette = asset.palettes[colorShift % asset.palettes.length] ?? asset.palettes[0];
  const rng = createRng('flower', assetId, seed);

  if (assetId === 'rose') {
    addGreenCalyx(group, 1.05);
    const coreMat = makeVelvetPetalMaterial({
      style: 'velvet-round',
      primary: palette.secondary,
      secondary: palette.center,
      throat: palette.center,
      seed,
      aoShade: 0.78,
      sheen: 0.65,
      bumpScale: 0.02,
    });
    const midMat = makeVelvetPetalMaterial({
      style: 'velvet-round',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 1,
      aoShade: 0.92,
      sheen: 0.62,
      bumpScale: 0.022,
    });
    const outerMat = makeVelvetPetalMaterial({
      style: 'velvet-round',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 2,
      aoShade: 1.02,
      sheen: 0.58,
      bumpScale: 0.024,
    });

    // Broad, velvety overlapping rose petals with classic reflexed upper margins!
    const geomInner = createBotanicalPetalGeometry(0.18, 0.21, 0.068, 0.01, 0.018);
    const geomMid = createBotanicalPetalGeometry(0.25, 0.26, 0.062, 0.035, 0.048);
    const geomOuter = createBotanicalPetalGeometry(0.30, 0.29, 0.05, 0.075, 0.078, 0.008);

    const total = 34;
    const golden = 2.3999632;
    for (let i = 0; i < total; i++) {
      const frac = i / (total - 1);
      const angle = i * golden + rngRange(rng, -0.07, 0.07);
      const radius = 0.008 + Math.pow(frac, 0.95) * 0.095;
      const tilt = 0.14 + Math.pow(frac, 0.85) * 1.06;

      const geom = frac < 0.32 ? geomInner : frac < 0.68 ? geomMid : geomOuter;
      const mat = frac < 0.3 ? coreMat : frac < 0.65 ? midMat : outerMat;

      const pivot = new THREE.Group();
      pivot.rotation.y = angle;
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(0, 0.018 + (1 - frac) * 0.045, radius);
      mesh.rotation.x = tilt + rngRange(rng, -0.05, 0.05);
      const s = 0.66 + frac * 0.54 + rngRange(rng, -0.03, 0.03);
      mesh.scale.set(s, s, s);
      pivot.add(mesh);
      group.add(pivot);
    }
    group.rotation.x = 0.44;
  } else if (assetId === 'tulip') {
    const innerMat = makeVelvetPetalMaterial({
      style: 'cupped-waxy',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed,
      aoShade: 0.92,
      roughness: 0.36,
      sheen: 0.42,
      bumpScale: 0.016,
    });
    const outerMat = makeVelvetPetalMaterial({
      style: 'cupped-waxy',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 1,
      aoShade: 1.02,
      roughness: 0.38,
      sheen: 0.45,
      bumpScale: 0.016,
    });

    const geom = createBotanicalPetalGeometry(0.24, 0.40, 0.095, -0.015, 0.012);
    for (let ring = 0; ring < 2; ring++) {
      for (let i = 0; i < 3; i++) {
        const angle = (i / 3) * Math.PI * 2 + ring * (Math.PI / 3) + rngRange(rng, -0.05, 0.05);
        const pivot = new THREE.Group();
        pivot.rotation.y = angle;
        const mesh = new THREE.Mesh(geom, ring === 0 ? innerMat : outerMat);
        mesh.position.set(0, 0, ring === 0 ? 0.022 : 0.046);
        mesh.rotation.x = ring === 0 ? 0.14 : 0.26;
        const s = ring === 0 ? 0.96 : 1.05;
        mesh.scale.set(s, s, s);
        pivot.add(mesh);
        group.add(pivot);
      }
    }
    const stMat = new THREE.MeshStandardMaterial({ color: '#e8c45e', roughness: 0.65 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.006, 0.16, 6), stMat);
      st.position.set(Math.cos(a) * 0.025, 0.1, Math.sin(a) * 0.025);
      group.add(st);
    }
  } else if (assetId === 'daisy') {
    addGreenCalyx(group, 0.92);

    // High-relief Fibonacci pollen disc dome
    const discTex = createPollenDiscTextureSet(palette.center, '#f0cb48', seed);
    const discMat = new THREE.MeshPhysicalMaterial({
      map: discTex.map,
      bumpMap: discTex.bumpMap,
      bumpScale: 0.032,
      roughness: 0.82,
      sheen: 0.25,
      sheenColor: new THREE.Color('#fff1b5'),
    });
    const disc = new THREE.Mesh(createPlanarUvDomeGeometry(0.135, 0.56), discMat);
    disc.position.y = 0.036;
    group.add(disc);

    const rayMat = makeVelvetPetalMaterial({
      style: 'narrow-ray',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed,
      roughness: 0.48,
      sheen: 0.4,
      bumpScale: 0.018,
    });
    const petalGeom = createBotanicalPetalGeometry(0.092, 0.31, 0.012, 0.035, 0.008);
    const petalCount = 26;
    for (let i = 0; i < petalCount; i++) {
      const a = (i / petalCount) * Math.PI * 2 + rngRange(rng, -0.03, 0.03);
      const pivot = new THREE.Group();
      pivot.rotation.y = a;
      const p = new THREE.Mesh(petalGeom, rayMat);
      p.position.set(0, 0.02 + (i % 2) * 0.009, 0.095);
      p.rotation.x = 1.42 + (i % 2) * 0.06 + rngRange(rng, -0.06, 0.06);
      const lenS = rngRange(rng, 0.93, 1.07);
      p.scale.set(1, lenS, 1);
      pivot.add(p);
      group.add(pivot);
    }
    group.rotation.x = 0.62;
  } else if (assetId === 'peony') {
    addGreenCalyx(group, 1.18);
    const coreMat = makeVelvetPetalMaterial({
      style: 'ruffled-silk',
      primary: palette.secondary,
      secondary: palette.secondary,
      throat: palette.center,
      seed,
      aoShade: 0.82,
      roughness: 0.54,
      sheen: 0.6,
      bumpScale: 0.026,
    });
    const midMat = makeVelvetPetalMaterial({
      style: 'ruffled-silk',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 1,
      aoShade: 0.95,
      roughness: 0.52,
      sheen: 0.58,
      bumpScale: 0.026,
    });
    const outerMat = makeVelvetPetalMaterial({
      style: 'ruffled-silk',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 2,
      aoShade: 1.04,
      roughness: 0.5,
      sheen: 0.55,
      bumpScale: 0.026,
    });

    // Delicate golden stamen crown nestled in peony heart
    const stMat = new THREE.MeshStandardMaterial({ color: palette.center, roughness: 0.72 });
    const heart = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), stMat);
    heart.scale.set(1, 0.65, 1);
    heart.position.y = 0.085;
    group.add(heart);

    const geomInner = createBotanicalPetalGeometry(0.22, 0.24, 0.065, 0.015, 0.015, 0.028);
    const geomOuter = createBotanicalPetalGeometry(0.31, 0.30, 0.06, 0.045, 0.032, 0.034);

    const total = 48;
    const golden = 2.3999632;
    for (let i = 0; i < total; i++) {
      const frac = i / (total - 1);
      const a = i * golden + rngRange(rng, -0.1, 0.1);
      const radius = 0.016 + frac * 0.115;
      const tilt = 0.22 + Math.pow(frac, 0.78) * 1.18;

      const mat = frac < 0.28 ? coreMat : frac < 0.62 ? midMat : outerMat;
      const geom = frac < 0.4 ? geomInner : geomOuter;

      const pivot = new THREE.Group();
      pivot.rotation.y = a;
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(0, 0.02 + (1 - frac) * 0.035, radius);
      mesh.rotation.x = tilt + rngRange(rng, -0.07, 0.07);
      const s = 0.54 + frac * 0.62;
      mesh.scale.set(s, s * rngRange(rng, 0.93, 1.07), s);
      pivot.add(mesh);
      group.add(pivot);
    }
    group.rotation.x = 0.52;
  } else if (assetId === 'ranunculus') {
    addGreenCalyx(group, 1.02);
    const coreMat = makeVelvetPetalMaterial({
      style: 'velvet-round',
      primary: palette.secondary,
      secondary: palette.center,
      throat: palette.center,
      seed,
      aoShade: 0.76,
      sheen: 0.55,
      bumpScale: 0.02,
    });
    const midMat = makeVelvetPetalMaterial({
      style: 'velvet-round',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 1,
      aoShade: 0.92,
      sheen: 0.52,
      bumpScale: 0.02,
    });
    const outerMat = makeVelvetPetalMaterial({
      style: 'velvet-round',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 2,
      aoShade: 1.03,
      sheen: 0.5,
      bumpScale: 0.022,
    });

    const total = 62;
    const golden = 2.3999632;
    const geom = createBotanicalPetalGeometry(0.24, 0.23, 0.072, 0.012, 0.018, 0.014);

    for (let i = 0; i < total; i++) {
      const frac = i / (total - 1);
      const a = i * golden + rngRange(rng, -0.04, 0.04);
      const radius = 0.006 + Math.pow(frac, 0.92) * 0.128;
      const tilt = 0.10 + Math.pow(frac, 0.88) * 1.22;
      const mat = frac < 0.26 ? coreMat : frac < 0.62 ? midMat : outerMat;

      const pivot = new THREE.Group();
      pivot.rotation.y = a;
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(0, 0.032 + (1 - frac) * 0.052, radius);
      mesh.rotation.x = tilt;
      const s = 0.40 + frac * 0.74;
      mesh.scale.set(s, s, s);
      pivot.add(mesh);
      group.add(pivot);
    }
    group.rotation.x = 0.52;
  } else if (assetId === 'hydrangea') {
    // Tightly nested dome of 46 richly veined 4-bract hydrangea florets!
    const bractGeom = createBotanicalPetalGeometry(0.088, 0.095, 0.016, 0.01, 0.008);
    const centerDotMat = new THREE.MeshStandardMaterial({
      color: palette.center,
      roughness: 0.58,
    });
    const subStemMat = new THREE.MeshStandardMaterial({ color: '#6b8a64', roughness: 0.75 });

    // Subtle dense green inner sub-umbel core so florets never look hollow
    const innerCore = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), subStemMat);
    innerCore.position.y = 0.12;
    group.add(innerCore);

    const floretCount = 46;
    const goldenAngle = 2.3999632;

    // 3 painterly veined bract shades per hydrangea
    const matA = makeVelvetPetalMaterial({
      style: 'veined-bract',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed,
      aoShade: 1.0,
      roughness: 0.58,
      sheen: 0.42,
      bumpScale: 0.025,
    });
    const matB = makeVelvetPetalMaterial({
      style: 'veined-bract',
      primary: palette.secondary,
      secondary: palette.primary,
      throat: palette.center,
      seed: seed + 2,
      aoShade: 0.94,
      roughness: 0.6,
      sheen: 0.42,
      bumpScale: 0.025,
    });
    const matC = makeVelvetPetalMaterial({
      style: 'veined-bract',
      primary: palette.center,
      secondary: palette.primary,
      throat: palette.secondary,
      seed: seed + 4,
      aoShade: 1.02,
      roughness: 0.55,
      sheen: 0.45,
      bumpScale: 0.025,
    });
    const mats = [matA, matB, matC];

    for (let i = 0; i < floretCount; i++) {
      const frac = (i + 0.5) / floretCount;
      const phi = Math.acos(1 - frac * 1.12);
      const theta = i * goldenAngle + rngRange(rng, -0.09, 0.09);
      const r = 0.24 + rngRange(rng, -0.028, 0.028);

      const pos = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * r,
        Math.cos(phi) * r * 0.84 + 0.14,
        Math.sin(phi) * Math.sin(theta) * r
      );

      const floret = new THREE.Group();
      floret.position.copy(pos);
      floret.lookAt(pos.clone().multiplyScalar(2));
      floret.rotateX(Math.PI / 2);

      const fMat = mats[i % 3];
      const scale = rngRange(rng, 0.88, 1.16);
      for (let p = 0; p < 4; p++) {
        const pMesh = new THREE.Mesh(bractGeom, fMat);
        pMesh.rotation.y = (p * Math.PI) / 2 + 0.35;
        pMesh.rotation.x = 1.28;
        pMesh.scale.setScalar(scale);
        floret.add(pMesh);
      }

      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.015, 7, 7), centerDotMat);
      dot.position.y = 0.012;
      floret.add(dot);

      group.add(floret);
    }
  } else if (assetId === 'lily') {
    const innerMat = makeVelvetPetalMaterial({
      style: 'speckled-lily',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed,
      aoShade: 0.98,
      roughness: 0.42,
      sheen: 0.5,
      bumpScale: 0.024,
    });
    const outerMat = makeVelvetPetalMaterial({
      style: 'speckled-lily',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 1,
      aoShade: 1.02,
      roughness: 0.44,
      sheen: 0.48,
      bumpScale: 0.024,
    });

    const outerPetalGeom = createBotanicalPetalGeometry(0.22, 0.50, 0.048, 0.17, 0.045, 0.012);
    const innerPetalGeom = createBotanicalPetalGeometry(0.25, 0.48, 0.055, 0.14, 0.04, 0.014);

    for (let ring = 0; ring < 2; ring++) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + ring * (Math.PI / 3) + rngRange(rng, -0.05, 0.05);
        const pivot = new THREE.Group();
        pivot.rotation.y = a;
        const p = new THREE.Mesh(ring === 0 ? innerPetalGeom : outerPetalGeom, ring === 0 ? innerMat : outerMat);
        p.position.set(0, 0.02, 0.022);
        p.rotation.x = ring === 0 ? 0.66 : 0.88;
        pivot.add(p);
        group.add(pivot);
      }
    }

    const filMat = new THREE.MeshStandardMaterial({ color: '#d9e6c3', roughness: 0.58 });
    const antherMat = new THREE.MeshPhysicalMaterial({
      color: palette.center,
      roughness: 0.88,
      sheen: 0.3,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.25;
      const stCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.02, 0),
        new THREE.Vector3(Math.cos(a) * 0.048, 0.19, Math.sin(a) * 0.048),
        new THREE.Vector3(Math.cos(a) * 0.115, 0.32, Math.sin(a) * 0.115),
      ]);
      const fil = new THREE.Mesh(new THREE.TubeGeometry(stCurve, 10, 0.006, 5, false), filMat);
      group.add(fil);

      const anther = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.04, 5, 8), antherMat);
      anther.position.set(Math.cos(a) * 0.12, 0.325, Math.sin(a) * 0.12);
      anther.rotation.z = 0.65;
      anther.rotation.y = a;
      group.add(anther);
    }
    group.rotation.x = 0.56;
  } else if (assetId === 'sunflower') {
    addGreenCalyx(group, 1.35);
    const discTex = createPollenDiscTextureSet(palette.center, '#b97e26', seed);
    const discMat = new THREE.MeshPhysicalMaterial({
      map: discTex.map,
      bumpMap: discTex.bumpMap,
      bumpScale: 0.04,
      roughness: 0.88,
      sheen: 0.22,
      sheenColor: new THREE.Color('#c79238'),
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.165, 0.058, 32), discMat);
    disc.position.y = 0.028;
    group.add(disc);

    const outerRayMat = makeVelvetPetalMaterial({
      style: 'narrow-ray',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed,
      roughness: 0.52,
      sheen: 0.45,
      bumpScale: 0.022,
    });
    const innerRayMat = makeVelvetPetalMaterial({
      style: 'narrow-ray',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 1,
      aoShade: 0.92,
      roughness: 0.54,
      sheen: 0.42,
      bumpScale: 0.022,
    });

    const petalGeom = createBotanicalPetalGeometry(0.11, 0.30, 0.016, 0.045, 0.01);
    for (let ring = 0; ring < 2; ring++) {
      const count = 22;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + ring * (Math.PI / count) + rngRange(rng, -0.04, 0.04);
        const pivot = new THREE.Group();
        pivot.rotation.y = a;
        const p = new THREE.Mesh(petalGeom, ring === 0 ? outerRayMat : innerRayMat);
        p.position.set(0, 0.026 - ring * 0.01, 0.17);
        p.rotation.x = 1.34 + ring * 0.14 + rngRange(rng, -0.06, 0.06);
        const s = ring === 0 ? rngRange(rng, 0.94, 1.08) : rngRange(rng, 0.88, 1.0);
        p.scale.set(1, s, 1);
        pivot.add(p);
        group.add(pivot);
      }
    }
    group.rotation.x = 0.62;
  } else if (assetId === 'babys-breath') {
    const twigMat = new THREE.MeshStandardMaterial({ color: '#789472', roughness: 0.72 });
    const bloomMat = new THREE.MeshPhysicalMaterial({
      color: palette.primary,
      roughness: 0.45,
      sheen: 0.55,
      sheenColor: new THREE.Color('#ffffff'),
      side: THREE.DoubleSide,
    });
    const dotMat = new THREE.MeshStandardMaterial({ color: palette.center, roughness: 0.7 });
    const miniPetalGeom = createBotanicalPetalGeometry(0.032, 0.042, 0.006, 0.005);

    const branchCount = 10;
    const golden = 2.3999632;
    for (let b = 0; b < branchCount; b++) {
      const a = b * golden + rngRange(rng, -0.2, 0.2);
      const spread = rngRange(rng, 0.12, 0.35);
      const h = rngRange(rng, 0.18, 0.44);
      const tip = new THREE.Vector3(Math.cos(a) * spread, h, Math.sin(a) * spread);
      const mid = tip.clone().multiplyScalar(0.5);
      mid.y += 0.04;

      const twigCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.08, 0), mid, tip]);
      const twig = new THREE.Mesh(new THREE.TubeGeometry(twigCurve, 8, 0.0055, 5, false), twigMat);
      group.add(twig);

      for (let f = 0; f < 4; f++) {
        const subA = f * 1.65 + a;
        const subR = f === 0 ? 0 : rngRange(rng, 0.04, 0.105);
        const fPos = tip.clone().add(
          new THREE.Vector3(
            Math.cos(subA) * subR,
            rngRange(rng, -0.05, 0.06),
            Math.sin(subA) * subR
          )
        );
        if (f > 0) {
          const subTwig = new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.LineCurve3(mid.clone().lerp(tip, 0.55), fPos), 2, 0.0038, 4, false),
            twigMat
          );
          group.add(subTwig);
        }

        const floret = new THREE.Group();
        floret.position.copy(fPos);
        floret.rotation.set(rngRange(rng, -0.5, 0.5), rngRange(rng, 0, Math.PI * 2), rngRange(rng, -0.5, 0.5));
        for (let p = 0; p < 5; p++) {
          const pet = new THREE.Mesh(miniPetalGeom, bloomMat);
          pet.rotation.y = (p / 5) * Math.PI * 2;
          pet.rotation.x = 1.15;
          floret.add(pet);
        }
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 6), dotMat);
        core.position.y = 0.006;
        floret.add(core);
        group.add(floret);
      }
    }
  } else if (assetId === 'lavender') {
    const spikeMat = new THREE.MeshStandardMaterial({ color: '#6c8471', roughness: 0.78 });
    const spike = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.013, 0.6, 7), spikeMat);
    spike.position.y = 0.25;
    group.add(spike);

    const calyxMat = new THREE.MeshStandardMaterial({ color: '#6b7e6f', roughness: 0.85 });
    const budGeom = new THREE.SphereGeometry(0.028, 9, 8);
    budGeom.scale(0.75, 1.42, 0.75);
    const calyxGeom = new THREE.ConeGeometry(0.018, 0.036, 6);

    const primCol = new THREE.Color(palette.primary);
    const secCol = new THREE.Color(palette.secondary);
    const tipCol = new THREE.Color(palette.center);

    const tiers = 12;
    for (let t = 0; t < tiers; t++) {
      const frac = t / (tiers - 1);
      const y = 0.04 + frac * 0.5;
      const budsInTier = frac > 0.82 ? 3 : 6;
      const ringR = 0.026 * (1 - frac * 0.46);
      const scale = 1.08 - frac * 0.42;

      const col = secCol.clone().lerp(primCol, frac * 0.65).lerp(tipCol, frac > 0.7 ? 0.22 : 0);
      const budMat = new THREE.MeshPhysicalMaterial({
        color: col,
        roughness: 0.74,
        sheen: 0.55,
        sheenColor: tipCol,
      });

      for (let b = 0; b < budsInTier; b++) {
        const a = (b / budsInTier) * Math.PI * 2 + t * 0.55;
        const cluster = new THREE.Group();
        cluster.position.set(Math.cos(a) * ringR, y, Math.sin(a) * ringR);
        cluster.rotation.y = a;
        cluster.rotation.z = 0.36;
        cluster.scale.setScalar(scale * rngRange(rng, 0.88, 1.12));

        const cal = new THREE.Mesh(calyxGeom, calyxMat);
        cal.position.y = -0.015;
        cluster.add(cal);

        const bud = new THREE.Mesh(budGeom, budMat);
        bud.position.y = 0.012;
        cluster.add(bud);

        group.add(cluster);
      }
    }
  } else if (assetId === 'calla-lily') {
    const spatheMat = makeVelvetPetalMaterial({
      style: 'cupped-waxy',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.secondary,
      seed,
      roughness: 0.34,
      sheen: 0.48,
      bumpScale: 0.015,
      useAlpha: false,
    });

    const segU = 28;
    const segV = 18;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const baseR = 0.028 + Math.pow(v, 1.22) * 0.17;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const angle = (u - 0.5) * Math.PI * 2.15;
        const tipLift = Math.pow(Math.max(0, Math.cos(angle * 0.5)), 1.6) * 0.20 * v;
        const flare = Math.pow(v, 2.2) * 0.072 * Math.cos(angle * 0.5);
        const r = baseR + flare + u * 0.018 * (1 - v * 0.5);
        const x = Math.sin(angle) * r;
        const z = Math.cos(angle) * r;
        const y = v * 0.43 + tipLift;
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = a + (segU + 1);
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }
    const spatheGeom = new THREE.BufferGeometry();
    spatheGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    spatheGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    spatheGeom.setIndex(indices);
    spatheGeom.computeVertexNormals();

    const spathe = new THREE.Mesh(spatheGeom, spatheMat);
    group.add(spathe);

    const spadixTex = createPollenDiscTextureSet(palette.center, '#f7df79', seed);
    const spadix = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.023, 0.24, 6, 14),
      new THREE.MeshPhysicalMaterial({
        map: spadixTex.map,
        bumpMap: spadixTex.bumpMap,
        bumpScale: 0.02,
        roughness: 0.76,
        sheen: 0.3,
      })
    );
    spadix.position.set(0, 0.21, 0.01);
    spadix.rotation.x = 0.08;
    group.add(spadix);

    group.rotation.x = 0.48;
  } else if (assetId === 'cosmos') {
    addGreenCalyx(group, 0.85);
    const discTex = createPollenDiscTextureSet(palette.center, '#f5d467', seed);
    const center = new THREE.Mesh(
      createPlanarUvDomeGeometry(0.092, 0.58),
      new THREE.MeshPhysicalMaterial({
        map: discTex.map,
        bumpMap: discTex.bumpMap,
        bumpScale: 0.028,
        roughness: 0.82,
      })
    );
    center.position.y = 0.032;
    group.add(center);

    const petalMat = makeVelvetPetalMaterial({
      style: 'ruffled-silk',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed,
      roughness: 0.48,
      sheen: 0.56,
      bumpScale: 0.024,
    });
    const petalGeom = createBotanicalPetalGeometry(0.22, 0.31, 0.018, 0.045, 0.012, 0.024);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + rngRange(rng, -0.04, 0.04);
      const pivot = new THREE.Group();
      pivot.rotation.y = a;
      const p = new THREE.Mesh(petalGeom, petalMat);
      p.position.set(0, 0.02 + (i % 2) * 0.008, 0.062);
      p.rotation.x = 1.38 + rngRange(rng, -0.07, 0.07);
      pivot.add(p);
      group.add(pivot);
    }
    group.rotation.x = 0.62;
  }

  // Enable soft shadows on flower head meshes
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  const hitbox = new THREE.Mesh(
    new THREE.SphereGeometry(asset.headRadius, 12, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitbox.position.y = 0.08;
  hitbox.userData.isHeadHitbox = true;
  group.add(hitbox);

  return group;
}
