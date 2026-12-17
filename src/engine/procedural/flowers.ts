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

type ThickPetalSilhouette =
  | 'rose-heart'
  | 'peony-scallop'
  | 'ranunculus-cup'
  | 'tulip-goblet'
  | 'lily-lance';

/**
 * Generates a watertight 3D fleshy closed-shell botanical petal with real physical thickness
 * (plump at the base & spine, pillowed rounded rim catching directional gallery light,
 * shaded volumetric underside — eliminating the flat "single-sheet paper" look!).
 */
function createThickBotanicalPetalGeometry(
  silhouette: ThickPetalSilhouette,
  width: number,
  length: number,
  cupDepth: number,
  tipCurl: number,
  baseThickness: number,
  reflexEdge = 0,
  ruffle = 0
): THREE.BufferGeometry {
  const segU = 8;
  const segV = 9;
  const cols = segU + 1;
  const rows = segV + 1;
  const gridCount = cols * rows;

  const positions: number[] = new Array(gridCount * 2 * 3);
  const colors: number[] = new Array(gridCount * 2 * 3);
  const uvs: number[] = new Array(gridCount * 2 * 2);
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = base, 1 = tip

    // Species-specific silhouette width profile
    let wEnv: number;
    if (silhouette === 'rose-heart') {
      wEnv = Math.pow(Math.max(0, Math.sin(Math.pow(v, 0.56) * Math.PI)), 0.72);
    } else if (silhouette === 'peony-scallop') {
      wEnv = Math.pow(Math.max(0, Math.sin(Math.pow(v, 0.54) * Math.PI)), 0.68);
    } else if (silhouette === 'ranunculus-cup') {
      wEnv = Math.pow(Math.max(0, Math.sin(Math.pow(v, 0.52) * Math.PI)), 0.62);
    } else if (silhouette === 'tulip-goblet') {
      wEnv = Math.pow(Math.max(0, Math.sin(Math.pow(v, 0.62) * Math.PI)), 0.78);
    } else {
      // lily-lance
      wEnv = Math.sin(Math.pow(v, 0.66) * Math.PI) * (1 - 0.18 * v);
    }
    const halfW = width * 0.5 * Math.max(0.05, wEnv);

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const s = u * 2 - 1; // -1..1

      // Organic upper-rim contouring (heart cleft on rose, soft scallop wave on peony)
      let yMod = 1.0;
      if (silhouette === 'rose-heart') {
        yMod -= 0.045 * (1 - s * s) * Math.pow(v, 3.0);
      } else if (silhouette === 'peony-scallop') {
        yMod += Math.sin(s * Math.PI * 3.5) * 0.032 * Math.pow(v, 2.4);
      }

      const x = s * halfW;
      const y = v * length * yMod;

      const cupZ = (1 - s * s) * cupDepth * Math.sin(v * Math.PI);
      const archZ = -tipCurl * Math.pow(v, 2.0);
      const reflexZ = reflexEdge > 0 ? -reflexEdge * Math.pow(v, 2.6) * (0.35 + 0.65 * s * s) : 0;
      const ruffleZ = ruffle > 0 ? Math.sin(s * Math.PI * 2.5) * ruffle * Math.pow(v, 1.8) : 0;
      const zMid = cupZ + archZ + reflexZ + ruffleZ;

      // Plump pillowed elliptical thickness profile (thick fleshy base, softly rounded rim)
      const edgeU = Math.pow(Math.max(0, Math.sin(u * Math.PI)), 0.42);
      const edgeV = Math.pow(Math.max(0, Math.sin(v * Math.PI)), 0.36);
      const longitudinalTaper = 1.0 - 0.58 * v;
      const halfT = baseThickness * 0.5 * longitudinalTaper * edgeU * edgeV;

      const idxF = iv * cols + iu;
      const idxB = gridCount + idxF;

      // Baked inter-petal crevice AO: tucked lower base & concave overlap pocket stay deeply shaded,
      // while exposed curled rim catches full straight-line light!
      const baseCreviceAO = 0.42 + 0.58 * Math.pow(v, 0.72);
      const cupPocketAO = 1.0 - 0.14 * (1 - s * s) * (1 - v);
      const frontAO = Math.min(1, baseCreviceAO * cupPocketAO);
      const backAO = Math.min(1, baseCreviceAO * 0.84);

      // Front face (+Z)
      positions[idxF * 3] = x;
      positions[idxF * 3 + 1] = y;
      positions[idxF * 3 + 2] = zMid + halfT;
      colors[idxF * 3] = frontAO;
      colors[idxF * 3 + 1] = frontAO * (0.94 + 0.06 * v); // subtly warmer in deep crevice shadow
      colors[idxF * 3 + 2] = frontAO * (0.91 + 0.09 * v);
      uvs[idxF * 2] = u;
      uvs[idxF * 2 + 1] = v;

      // Back face (-Z)
      positions[idxB * 3] = x;
      positions[idxB * 3 + 1] = y;
      positions[idxB * 3 + 2] = zMid - halfT;
      colors[idxB * 3] = backAO;
      colors[idxB * 3 + 1] = backAO * (0.95 + 0.05 * v);
      colors[idxB * 3 + 2] = backAO * (0.92 + 0.08 * v);
      uvs[idxB * 2] = u;
      uvs[idxB * 2 + 1] = v;
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      // Front surface (+Z outward winding)
      const a = iv * cols + iu;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);

      // Back surface (-Z outward winding)
      const aB = gridCount + a;
      const bB = gridCount + b;
      const cB = gridCount + c;
      const dB = gridCount + d;
      indices.push(aB, dB, bB, aB, cB, dB);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Generates a curved single-sheet botanical petal mesh (used with alphaMap for delicate ray petals
 * like daisies, sunflowers, cosmos, and veined hydrangea bracts).
 */
function createBotanicalPetalGeometry(
  width: number,
  length: number,
  cupDepth: number,
  tipCurl: number,
  reflexEdge = 0,
  ruffle = 0
): THREE.BufferGeometry {
  const segU = 8;
  const segV = 10;
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const baseTaper = 0.42 + 0.58 * Math.min(1, Math.pow(v * 2.2, 0.6));
    const halfW = width * 0.5 * baseTaper;
    const rayAO = 0.54 + 0.46 * Math.pow(v, 0.65);

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const s = u * 2 - 1;

      const x = s * halfW;
      const y = v * length;
      const cupZ = (1 - s * s) * cupDepth * Math.sin(v * Math.PI);
      const archZ = -tipCurl * Math.pow(v, 2.0);
      const reflexZ = reflexEdge > 0 ? -reflexEdge * Math.pow(v, 2.8) * (0.35 + 0.65 * s * s) : 0;
      const ruffleZ = ruffle > 0 ? Math.sin(s * Math.PI * 2.5) * ruffle * Math.pow(v, 1.9) : 0;

      positions.push(x, y, cupZ + archZ + reflexZ + ruffleZ);
      colors.push(rayAO, rayAO * (0.96 + 0.04 * v), rayAO * (0.93 + 0.07 * v));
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
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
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
  /** Inner-cup ambient occlusion darkening (e.g. 0.44 deep velvety core -> 1.02 sunlit outer rim) */
  aoShade?: number;
  /** Multiplier on SSS backlighting (keep low ~0.2 in dense core so inner shadows stay rich & deep!) */
  sssScale?: number;
  roughness?: number;
  sheen?: number;
  normalScale?: number;
  useAlpha?: boolean;
  doubleSide?: boolean;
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
  // Slightly enrich saturation in deep inner shadows (oil-painting depth, never muddy gray!)
  const baseTint = new THREE.Color('#ffffff');
  if (shade < 0.85) {
    const warmShadow = new THREE.Color(opts.secondary).lerp(new THREE.Color(opts.throat), 0.35);
    baseTint.lerp(warmShadow, (0.85 - shade) * 0.55);
  }
  baseTint.multiplyScalar(shade);

  const sheenColor = new THREE.Color(opts.primary).lerp(new THREE.Color('#fff7eb'), 0.38);
  const nScale = opts.normalScale ?? 0.72;

  const mat = new THREE.MeshPhysicalMaterial({
    map: texSet.map,
    normalMap: texSet.normalMap,
    normalScale: new THREE.Vector2(nScale, nScale),
    roughnessMap: texSet.roughnessMap,
    alphaMap: opts.useAlpha === false ? undefined : texSet.alphaMap,
    alphaTest: opts.useAlpha === false ? 0 : 0.46,
    color: baseTint,
    vertexColors: true,
    roughness: opts.roughness ?? 0.64,
    metalness: 0.0,
    sheen: opts.sheen ?? 0.62,
    sheenRoughness: 0.65,
    sheenColor,
    side: opts.doubleSide === false ? THREE.FrontSide : THREE.DoubleSide,
    shadowSide: THREE.DoubleSide,
  });

  // Outer petals glow with sunlit SSS; deep dense inner cup stays dark & sculptural!
  const sssTint = new THREE.Color(opts.primary).lerp(new THREE.Color('#ffeed0'), 0.36);
  const baseSss =
    opts.style === 'ruffled-silk' || opts.style === 'narrow-ray'
      ? 0.46
      : opts.style === 'cupped-waxy'
        ? 0.4
        : 0.38;
  const finalSss = baseSss * (opts.sssScale ?? 1.0);
  if (finalSss > 0.04) {
    return applyBotanicalSSS(mat, { tint: sssTint, strength: finalSss, power: 2.35 });
  }
  return mat;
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

/**
 * Substantial fleshy botanical receptacle & thick recurved calyx sepals underneath heavy blooms
 * so flower heads look genuinely weighted and anchored onto the stem.
 */
function addGreenCalyx(group: THREE.Group, scale = 1.0): void {
  const calyxMat = new THREE.MeshPhysicalMaterial({
    color: '#4e6f47',
    roughness: 0.62,
    sheen: 0.25,
    sheenColor: new THREE.Color('#d2e4c8'),
    side: THREE.DoubleSide,
  });

  // Plump urn-shaped receptacle bulb tapering down into the stem neck
  const recPts = [
    new THREE.Vector2(0.014 * scale, -0.115 * scale),
    new THREE.Vector2(0.036 * scale, -0.088 * scale),
    new THREE.Vector2(0.068 * scale, -0.048 * scale),
    new THREE.Vector2(0.064 * scale, -0.018 * scale),
    new THREE.Vector2(0.001, -0.015 * scale),
  ];
  const receptacle = new THREE.Mesh(new THREE.LatheGeometry(recPts, 18), calyxMat);
  group.add(receptacle);

  const sepalGeom = createThickBotanicalPetalGeometry(
    'lily-lance',
    0.056 * scale,
    0.16 * scale,
    0.014 * scale,
    0.065 * scale,
    0.01 * scale
  );
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const sepal = new THREE.Mesh(sepalGeom, calyxMat);
    sepal.rotation.y = a;
    sepal.rotation.x = 1.38;
    sepal.position.y = -0.028 * scale;
    group.add(sepal);
  }
}

/**
 * Generates a rich, substantial 3D flower head with watertight fleshy 3D petals,
 * deep velvety inner-cup shadows, Sobel normalMaps, and warm sunlit outer SSS.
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
    addGreenCalyx(group, 1.18);
    // Deep velvety crimson/wine core -> lush saturated mid -> luminous reflexed outer rim
    const coreMat = makeVelvetPetalMaterial({
      style: 'velvet-round',
      primary: palette.secondary,
      secondary: palette.center,
      throat: palette.center,
      seed,
      aoShade: 0.44,
      sssScale: 0.16,
      roughness: 0.72,
      sheen: 0.72,
      useAlpha: false,
      doubleSide: false,
    });
    const midMat = makeVelvetPetalMaterial({
      style: 'velvet-round',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 1,
      aoShade: 0.76,
      sssScale: 0.55,
      roughness: 0.65,
      sheen: 0.68,
      useAlpha: false,
      doubleSide: false,
    });
    const outerMat = makeVelvetPetalMaterial({
      style: 'velvet-round',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 2,
      aoShade: 1.0,
      sssScale: 1.0,
      roughness: 0.6,
      sheen: 0.64,
      useAlpha: false,
      doubleSide: false,
    });

    // Fleshy closed-shell 3D rose petals with plump rolled upper margins!
    const geomInner = createThickBotanicalPetalGeometry('rose-heart', 0.21, 0.23, 0.072, 0.01, 0.015, 0.02);
    const geomMid = createThickBotanicalPetalGeometry('rose-heart', 0.28, 0.28, 0.068, 0.04, 0.016, 0.056);
    const geomOuter = createThickBotanicalPetalGeometry('rose-heart', 0.34, 0.31, 0.055, 0.085, 0.016, 0.086, 0.008);

    const total = 36;
    const golden = 2.3999632;
    for (let i = 0; i < total; i++) {
      const frac = i / (total - 1);
      const angle = i * golden + rngRange(rng, -0.06, 0.06);
      const radius = 0.006 + Math.pow(frac, 0.94) * 0.105;
      const tilt = 0.12 + Math.pow(frac, 0.84) * 1.08;

      const geom = frac < 0.32 ? geomInner : frac < 0.68 ? geomMid : geomOuter;
      const mat = frac < 0.3 ? coreMat : frac < 0.64 ? midMat : outerMat;

      const pivot = new THREE.Group();
      pivot.rotation.y = angle;
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(0, 0.015 + (1 - frac) * 0.048, radius);
      mesh.rotation.x = tilt + rngRange(rng, -0.04, 0.04);
      const s = 0.72 + frac * 0.56 + rngRange(rng, -0.03, 0.03);
      mesh.scale.set(s, s, s);
      pivot.add(mesh);
      group.add(pivot);
    }
    group.rotation.x = 0.46;
  } else if (assetId === 'tulip') {
    const innerMat = makeVelvetPetalMaterial({
      style: 'cupped-waxy',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed,
      aoShade: 0.72,
      sssScale: 0.45,
      roughness: 0.34,
      sheen: 0.48,
      useAlpha: false,
      doubleSide: false,
    });
    const outerMat = makeVelvetPetalMaterial({
      style: 'cupped-waxy',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 1,
      aoShade: 1.0,
      sssScale: 0.95,
      roughness: 0.36,
      sheen: 0.5,
      useAlpha: false,
      doubleSide: false,
    });

    const geom = createThickBotanicalPetalGeometry('tulip-goblet', 0.27, 0.43, 0.105, -0.015, 0.019, 0.014);
    for (let ring = 0; ring < 2; ring++) {
      for (let i = 0; i < 3; i++) {
        const angle = (i / 3) * Math.PI * 2 + ring * (Math.PI / 3) + rngRange(rng, -0.05, 0.05);
        const pivot = new THREE.Group();
        pivot.rotation.y = angle;
        const mesh = new THREE.Mesh(geom, ring === 0 ? innerMat : outerMat);
        mesh.position.set(0, 0, ring === 0 ? 0.024 : 0.052);
        mesh.rotation.x = ring === 0 ? 0.14 : 0.26;
        const s = ring === 0 ? 0.98 : 1.08;
        mesh.scale.set(s, s, s);
        pivot.add(mesh);
        group.add(pivot);
      }
    }
    const stMat = new THREE.MeshStandardMaterial({ color: '#c4962c', roughness: 0.65 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.007, 0.18, 6), stMat);
      st.position.set(Math.cos(a) * 0.026, 0.11, Math.sin(a) * 0.026);
      group.add(st);
    }
  } else if (assetId === 'daisy') {
    addGreenCalyx(group, 1.08);

    const discTex = createPollenDiscTextureSet(palette.center, '#e6b82e', seed);
    const discMat = new THREE.MeshPhysicalMaterial({
      map: discTex.map,
      bumpMap: discTex.bumpMap,
      bumpScale: 0.038,
      roughness: 0.84,
      sheen: 0.28,
      sheenColor: new THREE.Color('#ffe894'),
    });
    const disc = new THREE.Mesh(createPlanarUvDomeGeometry(0.142, 0.6), discMat);
    disc.position.y = 0.038;
    group.add(disc);

    const upperRayMat = makeVelvetPetalMaterial({
      style: 'narrow-ray',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed,
      aoShade: 1.0,
      sssScale: 0.9,
      roughness: 0.48,
      sheen: 0.45,
    });
    const lowerRayMat = makeVelvetPetalMaterial({
      style: 'narrow-ray',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 2,
      aoShade: 0.84,
      sssScale: 0.55,
      roughness: 0.54,
      sheen: 0.38,
    });

    // Double-layered dense daisy crown (30 rays) for crisp sculptural presence!
    const petalGeom = createBotanicalPetalGeometry(0.10, 0.32, 0.015, 0.038, 0.008);
    const petalCount = 30;
    for (let i = 0; i < petalCount; i++) {
      const a = (i / petalCount) * Math.PI * 2 + rngRange(rng, -0.025, 0.025);
      const isBackRow = i % 2 === 1;
      const pivot = new THREE.Group();
      pivot.rotation.y = a;
      const p = new THREE.Mesh(petalGeom, isBackRow ? lowerRayMat : upperRayMat);
      p.position.set(0, isBackRow ? 0.016 : 0.03, 0.102);
      p.rotation.x = (isBackRow ? 1.52 : 1.38) + rngRange(rng, -0.05, 0.05);
      const lenS = rngRange(rng, 0.94, 1.08);
      p.scale.set(1, lenS, 1);
      pivot.add(p);
      group.add(pivot);
    }
    group.rotation.x = 0.62;
  } else if (assetId === 'peony') {
    addGreenCalyx(group, 1.32);
    const coreMat = makeVelvetPetalMaterial({
      style: 'ruffled-silk',
      primary: palette.secondary,
      secondary: palette.secondary,
      throat: palette.center,
      seed,
      aoShade: 0.5,
      sssScale: 0.2,
      roughness: 0.66,
      sheen: 0.65,
      useAlpha: false,
      doubleSide: false,
    });
    const midMat = makeVelvetPetalMaterial({
      style: 'ruffled-silk',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 1,
      aoShade: 0.8,
      sssScale: 0.62,
      roughness: 0.6,
      sheen: 0.62,
      useAlpha: false,
      doubleSide: false,
    });
    const outerMat = makeVelvetPetalMaterial({
      style: 'ruffled-silk',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 2,
      aoShade: 1.02,
      sssScale: 1.0,
      roughness: 0.56,
      sheen: 0.58,
      useAlpha: false,
      doubleSide: false,
    });

    // Solid rich inner heart cushion so zero light leaks through center gaps
    const heartCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 14, 12),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(palette.secondary).multiplyScalar(0.55),
        roughness: 0.82,
      })
    );
    heartCore.scale.set(1, 0.72, 1);
    heartCore.position.y = 0.075;
    group.add(heartCore);

    const geomInner = createThickBotanicalPetalGeometry('peony-scallop', 0.25, 0.26, 0.072, 0.018, 0.013, 0.018, 0.028);
    const geomOuter = createThickBotanicalPetalGeometry('peony-scallop', 0.34, 0.32, 0.068, 0.052, 0.014, 0.036, 0.036);

    const total = 52;
    const golden = 2.3999632;
    for (let i = 0; i < total; i++) {
      const frac = i / (total - 1);
      const a = i * golden + rngRange(rng, -0.09, 0.09);
      const radius = 0.015 + frac * 0.125;
      const tilt = 0.2 + Math.pow(frac, 0.78) * 1.22;

      const mat = frac < 0.28 ? coreMat : frac < 0.62 ? midMat : outerMat;
      const geom = frac < 0.42 ? geomInner : geomOuter;

      const pivot = new THREE.Group();
      pivot.rotation.y = a;
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(0, 0.018 + (1 - frac) * 0.04, radius);
      mesh.rotation.x = tilt + rngRange(rng, -0.06, 0.06);
      const s = 0.6 + frac * 0.64;
      mesh.scale.set(s, s * rngRange(rng, 0.93, 1.07), s);
      pivot.add(mesh);
      group.add(pivot);
    }
    group.rotation.x = 0.54;
  } else if (assetId === 'ranunculus') {
    addGreenCalyx(group, 1.15);
    const coreMat = makeVelvetPetalMaterial({
      style: 'velvet-round',
      primary: palette.secondary,
      secondary: palette.center,
      throat: palette.center,
      seed,
      aoShade: 0.44,
      sssScale: 0.18,
      roughness: 0.68,
      sheen: 0.62,
      useAlpha: false,
      doubleSide: false,
    });
    const midMat = makeVelvetPetalMaterial({
      style: 'velvet-round',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 1,
      aoShade: 0.76,
      sssScale: 0.58,
      roughness: 0.62,
      sheen: 0.58,
      useAlpha: false,
      doubleSide: false,
    });
    const outerMat = makeVelvetPetalMaterial({
      style: 'velvet-round',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 2,
      aoShade: 1.02,
      sssScale: 1.0,
      roughness: 0.58,
      sheen: 0.56,
      useAlpha: false,
      doubleSide: false,
    });

    const total = 64;
    const golden = 2.3999632;
    const geom = createThickBotanicalPetalGeometry('ranunculus-cup', 0.27, 0.25, 0.08, 0.014, 0.012, 0.02, 0.014);

    for (let i = 0; i < total; i++) {
      const frac = i / (total - 1);
      const a = i * golden + rngRange(rng, -0.04, 0.04);
      const radius = 0.006 + Math.pow(frac, 0.92) * 0.138;
      const tilt = 0.09 + Math.pow(frac, 0.88) * 1.24;
      const mat = frac < 0.26 ? coreMat : frac < 0.62 ? midMat : outerMat;

      const pivot = new THREE.Group();
      pivot.rotation.y = a;
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(0, 0.03 + (1 - frac) * 0.056, radius);
      mesh.rotation.x = tilt;
      const s = 0.44 + frac * 0.76;
      mesh.scale.set(s, s, s);
      pivot.add(mesh);
      group.add(pivot);
    }
    group.rotation.x = 0.54;
  } else if (assetId === 'hydrangea') {
    const bractGeom = createBotanicalPetalGeometry(0.10, 0.106, 0.02, 0.012, 0.008);
    const centerDotMat = new THREE.MeshStandardMaterial({
      color: palette.center,
      roughness: 0.58,
    });
    const subStemMat = new THREE.MeshStandardMaterial({
      color: '#3f5a3e',
      roughness: 0.85,
    });

    // Dense dark interior dome core gives the hydrangea sphere true solid botanical weight!
    const innerCore = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), subStemMat);
    innerCore.position.y = 0.13;
    group.add(innerCore);

    const floretCount = 52;
    const goldenAngle = 2.3999632;

    const matDeep = makeVelvetPetalMaterial({
      style: 'veined-bract',
      primary: palette.secondary,
      secondary: palette.secondary,
      throat: palette.center,
      seed,
      aoShade: 0.64,
      sssScale: 0.35,
      roughness: 0.66,
      sheen: 0.45,
    });
    const matMid = makeVelvetPetalMaterial({
      style: 'veined-bract',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 2,
      aoShade: 0.9,
      sssScale: 0.75,
      roughness: 0.6,
      sheen: 0.46,
    });
    const matBright = makeVelvetPetalMaterial({
      style: 'veined-bract',
      primary: palette.center,
      secondary: palette.primary,
      throat: palette.secondary,
      seed: seed + 4,
      aoShade: 1.04,
      sssScale: 1.0,
      roughness: 0.56,
      sheen: 0.5,
    });

    for (let i = 0; i < floretCount; i++) {
      const frac = (i + 0.5) / floretCount;
      const phi = Math.acos(1 - frac * 1.15);
      const theta = i * goldenAngle + rngRange(rng, -0.08, 0.08);
      const r = 0.265 + rngRange(rng, -0.026, 0.026);

      const pos = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * r,
        Math.cos(phi) * r * 0.86 + 0.15,
        Math.sin(phi) * Math.sin(theta) * r
      );

      const floret = new THREE.Group();
      floret.position.copy(pos);
      floret.lookAt(pos.clone().multiplyScalar(2));
      floret.rotateX(Math.PI / 2);

      // Lower & tucked florets get deeper AO shading while crown florets catch bright light
      const fMat = frac > 0.65 ? matDeep : i % 3 === 0 ? matBright : matMid;
      const scale = rngRange(rng, 0.92, 1.2);
      for (let p = 0; p < 4; p++) {
        const pMesh = new THREE.Mesh(bractGeom, fMat);
        pMesh.rotation.y = (p * Math.PI) / 2 + 0.35;
        pMesh.rotation.x = 1.26;
        pMesh.scale.setScalar(scale);
        floret.add(pMesh);
      }

      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 7, 7), centerDotMat);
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
      aoShade: 0.9,
      sssScale: 0.72,
      roughness: 0.4,
      sheen: 0.52,
      useAlpha: false,
      doubleSide: false,
    });
    const outerMat = makeVelvetPetalMaterial({
      style: 'speckled-lily',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 1,
      aoShade: 1.02,
      sssScale: 1.0,
      roughness: 0.42,
      sheen: 0.5,
      useAlpha: false,
      doubleSide: false,
    });

    const outerPetalGeom = createThickBotanicalPetalGeometry('lily-lance', 0.24, 0.52, 0.052, 0.18, 0.015, 0.048, 0.014);
    const innerPetalGeom = createThickBotanicalPetalGeometry('lily-lance', 0.27, 0.50, 0.058, 0.15, 0.016, 0.042, 0.016);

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

    const filMat = new THREE.MeshStandardMaterial({ color: '#d4e2bc', roughness: 0.58 });
    const antherMat = new THREE.MeshPhysicalMaterial({
      color: palette.center,
      roughness: 0.88,
      sheen: 0.32,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.25;
      const stCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.02, 0),
        new THREE.Vector3(Math.cos(a) * 0.048, 0.19, Math.sin(a) * 0.048),
        new THREE.Vector3(Math.cos(a) * 0.115, 0.32, Math.sin(a) * 0.115),
      ]);
      const fil = new THREE.Mesh(new THREE.TubeGeometry(stCurve, 10, 0.0065, 5, false), filMat);
      group.add(fil);

      const anther = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.042, 5, 8), antherMat);
      anther.position.set(Math.cos(a) * 0.12, 0.325, Math.sin(a) * 0.12);
      anther.rotation.z = 0.65;
      anther.rotation.y = a;
      group.add(anther);
    }
    group.rotation.x = 0.56;
  } else if (assetId === 'sunflower') {
    addGreenCalyx(group, 1.48);
    const discTex = createPollenDiscTextureSet(palette.center, '#a86e1c', seed);
    const discMat = new THREE.MeshPhysicalMaterial({
      map: discTex.map,
      bumpMap: discTex.bumpMap,
      bumpScale: 0.048,
      roughness: 0.9,
      sheen: 0.24,
      sheenColor: new THREE.Color('#c79238'),
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.175, 0.068, 32), discMat);
    disc.position.y = 0.032;
    group.add(disc);

    const outerRayMat = makeVelvetPetalMaterial({
      style: 'narrow-ray',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed,
      aoShade: 1.0,
      sssScale: 0.95,
      roughness: 0.52,
      sheen: 0.48,
    });
    const innerRayMat = makeVelvetPetalMaterial({
      style: 'narrow-ray',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed: seed + 1,
      aoShade: 0.78,
      sssScale: 0.45,
      roughness: 0.56,
      sheen: 0.42,
    });

    const petalGeom = createBotanicalPetalGeometry(0.115, 0.31, 0.018, 0.048, 0.012);
    for (let ring = 0; ring < 2; ring++) {
      const count = 24;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + ring * (Math.PI / count) + rngRange(rng, -0.04, 0.04);
        const pivot = new THREE.Group();
        pivot.rotation.y = a;
        const p = new THREE.Mesh(petalGeom, ring === 0 ? outerRayMat : innerRayMat);
        p.position.set(0, 0.032 - ring * 0.012, 0.185);
        p.rotation.x = 1.34 + ring * 0.15 + rngRange(rng, -0.06, 0.06);
        const s = ring === 0 ? rngRange(rng, 0.95, 1.1) : rngRange(rng, 0.88, 1.02);
        p.scale.set(1, s, 1);
        pivot.add(p);
        group.add(pivot);
      }
    }
    group.rotation.x = 0.62;
  } else if (assetId === 'babys-breath') {
    const twigMat = new THREE.MeshStandardMaterial({ color: '#6b8766', roughness: 0.74 });
    const bloomMat = new THREE.MeshPhysicalMaterial({
      color: palette.primary,
      roughness: 0.45,
      sheen: 0.58,
      sheenColor: new THREE.Color('#ffffff'),
      side: THREE.DoubleSide,
    });
    const dotMat = new THREE.MeshStandardMaterial({ color: palette.center, roughness: 0.7 });
    const miniPetalGeom = createBotanicalPetalGeometry(0.035, 0.045, 0.007, 0.005);

    const branchCount = 11;
    const golden = 2.3999632;
    for (let b = 0; b < branchCount; b++) {
      const a = b * golden + rngRange(rng, -0.2, 0.2);
      const spread = rngRange(rng, 0.12, 0.36);
      const h = rngRange(rng, 0.18, 0.44);
      const tip = new THREE.Vector3(Math.cos(a) * spread, h, Math.sin(a) * spread);
      const mid = tip.clone().multiplyScalar(0.5);
      mid.y += 0.04;

      const twigCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.08, 0), mid, tip]);
      const twig = new THREE.Mesh(new THREE.TubeGeometry(twigCurve, 8, 0.0058, 5, false), twigMat);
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
            new THREE.TubeGeometry(new THREE.LineCurve3(mid.clone().lerp(tip, 0.55), fPos), 2, 0.004, 4, false),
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
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), dotMat);
        core.position.y = 0.006;
        floret.add(core);
        group.add(floret);
      }
    }
  } else if (assetId === 'lavender') {
    const spikeMat = new THREE.MeshStandardMaterial({ color: '#617a66', roughness: 0.78 });
    const spike = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.014, 0.6, 7), spikeMat);
    spike.position.y = 0.25;
    group.add(spike);

    const calyxMat = new THREE.MeshStandardMaterial({ color: '#5c7060', roughness: 0.85 });
    const budGeom = new THREE.SphereGeometry(0.032, 9, 8);
    budGeom.scale(0.78, 1.44, 0.78);
    const calyxGeom = new THREE.ConeGeometry(0.02, 0.038, 6);

    const primCol = new THREE.Color(palette.primary);
    const secCol = new THREE.Color(palette.secondary);
    const tipCol = new THREE.Color(palette.center);

    const tiers = 13;
    for (let t = 0; t < tiers; t++) {
      const frac = t / (tiers - 1);
      const y = 0.04 + frac * 0.52;
      const budsInTier = frac > 0.82 ? 3 : 6;
      const ringR = 0.028 * (1 - frac * 0.45);
      const scale = 1.12 - frac * 0.42;

      const col = secCol.clone().lerp(primCol, frac * 0.65).lerp(tipCol, frac > 0.7 ? 0.2 : 0);
      const budMat = new THREE.MeshPhysicalMaterial({
        color: col,
        roughness: 0.74,
        sheen: 0.58,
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
    // Thickened sculptural double-wall waxy calla lily spathe!
    const spatheMat = makeVelvetPetalMaterial({
      style: 'cupped-waxy',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.secondary,
      seed,
      aoShade: 0.98,
      sssScale: 0.85,
      roughness: 0.32,
      sheen: 0.52,
      useAlpha: false,
      doubleSide: true,
    });

    const segU = 28;
    const segV = 18;
    const cols = segU + 1;
    const rows = segV + 1;
    const gridCount = cols * rows;
    const positions: number[] = new Array(gridCount * 2 * 3);
    const colors: number[] = new Array(gridCount * 2 * 3);
    const uvs: number[] = new Array(gridCount * 2 * 2);
    const indices: number[] = [];

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const baseR = 0.03 + Math.pow(v, 1.2) * 0.18;
      const outAO = 0.64 + 0.36 * Math.pow(v, 0.6);
      const inAO = 0.36 + 0.64 * Math.pow(v, 0.85);
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const angle = (u - 0.5) * Math.PI * 2.15;
        const tipLift = Math.pow(Math.max(0, Math.cos(angle * 0.5)), 1.6) * 0.21 * v;
        const flare = Math.pow(v, 2.2) * 0.075 * Math.cos(angle * 0.5);
        const r = baseR + flare + u * 0.018 * (1 - v * 0.5);
        const y = v * 0.45 + tipLift;

        // Real waxy spathe wall thickness (~8mm tapering slightly at very lip)
        const wallHalf = 0.0055 * (1 - 0.35 * v) * Math.pow(Math.max(0, Math.sin(u * Math.PI)), 0.25);

        const idxOut = iv * cols + iu;
        const idxIn = gridCount + idxOut;

        positions[idxOut * 3] = Math.sin(angle) * (r + wallHalf);
        positions[idxOut * 3 + 1] = y;
        positions[idxOut * 3 + 2] = Math.cos(angle) * (r + wallHalf);
        colors[idxOut * 3] = outAO;
        colors[idxOut * 3 + 1] = outAO;
        colors[idxOut * 3 + 2] = outAO * (0.96 + 0.04 * v);
        uvs[idxOut * 2] = u;
        uvs[idxOut * 2 + 1] = v;

        positions[idxIn * 3] = Math.sin(angle) * Math.max(0.01, r - wallHalf);
        positions[idxIn * 3 + 1] = y;
        positions[idxIn * 3 + 2] = Math.cos(angle) * Math.max(0.01, r - wallHalf);
        colors[idxIn * 3] = inAO;
        colors[idxIn * 3 + 1] = inAO * 0.98;
        colors[idxIn * 3 + 2] = inAO * 0.94;
        uvs[idxIn * 2] = u;
        uvs[idxIn * 2 + 1] = v;
      }
    }
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * cols + iu;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
        const aI = gridCount + a;
        const bI = gridCount + b;
        const cI = gridCount + c;
        const dI = gridCount + d;
        indices.push(aI, dI, bI, aI, cI, dI);
      }
    }
    const spatheGeom = new THREE.BufferGeometry();
    spatheGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    spatheGeom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    spatheGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    spatheGeom.setIndex(indices);
    spatheGeom.computeVertexNormals();

    const spathe = new THREE.Mesh(spatheGeom, spatheMat);
    group.add(spathe);

    const spadixTex = createPollenDiscTextureSet(palette.center, '#f0c748', seed);
    const spadix = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.025, 0.25, 6, 14),
      new THREE.MeshPhysicalMaterial({
        map: spadixTex.map,
        bumpMap: spadixTex.bumpMap,
        bumpScale: 0.024,
        roughness: 0.78,
        sheen: 0.32,
      })
    );
    spadix.position.set(0, 0.22, 0.01);
    spadix.rotation.x = 0.08;
    group.add(spadix);

    group.rotation.x = 0.48;
  } else if (assetId === 'cosmos') {
    addGreenCalyx(group, 0.98);
    const discTex = createPollenDiscTextureSet(palette.center, '#f0c444', seed);
    const center = new THREE.Mesh(
      createPlanarUvDomeGeometry(0.098, 0.62),
      new THREE.MeshPhysicalMaterial({
        map: discTex.map,
        bumpMap: discTex.bumpMap,
        bumpScale: 0.032,
        roughness: 0.84,
      })
    );
    center.position.y = 0.034;
    group.add(center);

    const petalMat = makeVelvetPetalMaterial({
      style: 'ruffled-silk',
      primary: palette.primary,
      secondary: palette.secondary,
      throat: palette.center,
      seed,
      aoShade: 0.98,
      sssScale: 0.95,
      roughness: 0.5,
      sheen: 0.58,
    });
    const petalGeom = createBotanicalPetalGeometry(0.24, 0.32, 0.02, 0.048, 0.014, 0.028);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + rngRange(rng, -0.04, 0.04);
      const pivot = new THREE.Group();
      pivot.rotation.y = a;
      const p = new THREE.Mesh(petalGeom, petalMat);
      p.position.set(0, 0.022 + (i % 2) * 0.008, 0.066);
      p.rotation.x = 1.38 + rngRange(rng, -0.07, 0.07);
      pivot.add(p);
      group.add(pivot);
    }
    group.rotation.x = 0.62;
  }

  // Enable soft shadows on all flower head meshes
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
