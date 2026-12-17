import * as THREE from 'three';
import { ASSET_MAP } from '../../data/catalog';
import { createRng, rngRange } from './prng';
import { applyBotanicalSSS } from './sss';
import {
  createBotanicalLeafTextureSet,
  createStemTextureSet,
  type LeafStyle,
  type StemSkinStyle,
} from './textures';
import type { StemCurveResult } from '../VaseConstraint';
import type { AssetId, GreenAssetId } from '../../types/bouquet';

function pickStemSkinStyle(assetId: AssetId): StemSkinStyle {
  if (assetId === 'rose' || assetId === 'peony') return 'rose-blush';
  if (
    assetId === 'eucalyptus' ||
    assetId === 'olive' ||
    assetId === 'pussy-willow' ||
    assetId === 'hydrangea'
  ) {
    return 'woody-bark';
  }
  if (assetId === 'wheat') return 'straw-culm';
  return 'herbaceous';
}

/**
 * Generates an organically tapered, slightly nodal botanical stem mesh along `curve`
 * (thicker near cut base, tapering gracefully toward tip, with subtle swells at leaf nodes
 * and clean cylindrical UVs so PBR bark/epidermis normalMaps wrap seamlessly).
 */
function createTaperedOrganicStemGeometry(
  curve: THREE.CatmullRomCurve3,
  baseRadius: number,
  tipTaper: number,
  nodeTs: number[],
  seed: number,
  tubularSegments = 36,
  radialSegments = 10
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const rng = createRng('taperStem', seed);
  const wobblePhase = rngRange(rng, 0, Math.PI * 2);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const center = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    // Natural taper from thick cut base (1.22x) down to slender upper neck (tipTaper)
    let r = baseRadius * (1.22 * (1 - t) + tipTaper * t);

    // Subtle organic botanical swell right around leaf-attachment nodes
    for (const nt of nodeTs) {
      const d = Math.abs(t - nt);
      if (d < 0.045) {
        r *= 1 + 0.14 * Math.cos((d / 0.045) * Math.PI * 0.5);
      }
    }

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      // Subtle vascular cross-section ribbing (natural stems are never mathematical cylinders!)
      const rib = 1 + Math.sin(theta * 5 + wobblePhase + t * 4) * 0.045;
      const rr = r * rib;

      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const vx = center.x + rr * (cos * N.x + sin * B.x);
      const vy = center.y + rr * (cos * N.y + sin * B.y);
      const vz = center.z + rr * (cos * N.z + sin * B.z);

      positions.push(vx, vy, vz);
      uvs.push(u, t);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * (radialSegments + 1) + j;
      const b = a + (radialSegments + 1);
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Generates an arched, softly folded botanical leaf card geometry (UV [0..1]x[0..1])
 * whose exact silhouette is carved cleanly by the 512x512 alphaMap!
 */
function createArchedLeafCardGeometry(
  width: number,
  length: number,
  archDrop: number,
  vFold = 0.018
): THREE.BufferGeometry {
  const segU = 8;
  const segV = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = base, 1 = tip
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const s = u * 2 - 1; // -1..1

      const x = s * width * 0.5;
      const y = v * length;
      // Gentle V-fold along central midrib + graceful natural downward arch toward tip
      const foldZ = Math.abs(s) * vFold * Math.sin(v * Math.PI);
      const droopZ = -archDrop * Math.pow(v, 2.0);
      const z = foldZ + droopZ;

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

function makeBotanicalLeafMaterial(
  style: LeafStyle,
  primary: string,
  secondary: string,
  veinHex: string,
  seed: number,
  opts?: { roughness?: number; sheen?: number; bumpScale?: number }
): THREE.MeshPhysicalMaterial {
  const texSet = createBotanicalLeafTextureSet(style, primary, secondary, veinHex, seed);
  const mat = new THREE.MeshPhysicalMaterial({
    map: texSet.map,
    bumpMap: texSet.bumpMap,
    bumpScale: opts?.bumpScale ?? 0.022,
    alphaMap: texSet.alphaMap,
    alphaTest: 0.48,
    roughness: opts?.roughness ?? 0.54,
    metalness: 0.0,
    sheen: opts?.sheen ?? 0.34,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(primary).lerp(new THREE.Color('#eef5ee'), 0.45),
    side: THREE.DoubleSide,
  });

  // Natural warm chlorophyll-yellow-green backlit translucency when sunlight filters through leaves!
  const leafSssTint = new THREE.Color(primary).lerp(new THREE.Color('#d6eb98'), 0.55);
  return applyBotanicalSSS(mat, {
    tint: leafSssTint,
    strength: style === 'fern-pinna' ? 0.38 : 0.28,
    power: 2.5,
  });
}

/**
 * Builds the organically tapered, PBR-skinned botanical stem mesh along the full curve
 * (with species bark/epidermis normalMap & roughnessMap, fresh pale cut bottom tip,
 * soft rose prickles, and realistic petiole-mounted serrated stem leaves).
 */
export function buildStemTubeAndLeaves(
  assetId: AssetId,
  curveRes: StemCurveResult,
  seed: number
): THREE.Group {
  const group = new THREE.Group();
  const asset = ASSET_MAP[assetId];
  const rng = createRng('stem', assetId, seed);
  const skinStyle = pickStemSkinStyle(assetId);

  const leafTs =
    asset.category === 'flower' && assetId !== 'babys-breath' && assetId !== 'lavender'
      ? [
          THREE.MathUtils.lerp(curveRes.exitT, 1, 0.32),
          THREE.MathUtils.lerp(curveRes.exitT, 1, 0.58),
        ]
      : [];

  const stemTex = createStemTextureSet(asset.stemColor, seed, skinStyle);
  const stemMat = new THREE.MeshPhysicalMaterial({
    map: stemTex.map,
    normalMap: stemTex.normalMap,
    normalScale: new THREE.Vector2(
      skinStyle === 'woody-bark' ? 1.05 : 0.72,
      skinStyle === 'woody-bark' ? 1.05 : 0.72
    ),
    roughnessMap: stemTex.roughnessMap,
    roughness: skinStyle === 'woody-bark' ? 0.92 : 0.64,
    metalness: 0.0,
    sheen: skinStyle === 'woody-bark' ? 0.12 : 0.24,
    sheenColor: new THREE.Color('#eef5e8'),
  });

  const tipTaper = asset.category === 'green' ? 0.52 : 0.78;
  const stemGeom = createTaperedOrganicStemGeometry(
    curveRes.curve,
    asset.stemRadius,
    tipTaper,
    leafTs,
    seed
  );
  const tubeMesh = new THREE.Mesh(stemGeom, stemMat);
  tubeMesh.castShadow = true;
  tubeMesh.receiveShadow = true;
  tubeMesh.userData.isStemBody = true;
  group.add(tubeMesh);

  // Freshly trimmed pale cream-green pith cross-section cap at submerged bottom end (visible in glass jars!)
  const botPt = curveRes.curve.getPointAt(0);
  const botTan = curveRes.curve.getTangentAt(0).normalize();
  const cutCap = new THREE.Mesh(
    new THREE.CircleGeometry(asset.stemRadius * 1.18, 10),
    new THREE.MeshStandardMaterial({
      color: skinStyle === 'woody-bark' ? '#d9cbb3' : '#d5e4be',
      roughness: 0.85,
      side: THREE.DoubleSide,
    })
  );
  cutCap.position.copy(botPt);
  cutCap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), botTan);
  cutCap.rotateX(0.38); // florist diagonal cut feel
  group.add(cutCap);

  // Delicate natural thorns/prickles along rose stems
  if (assetId === 'rose') {
    const prickleMat = new THREE.MeshStandardMaterial({ color: '#7d4d50', roughness: 0.65 });
    const prickleGeom = new THREE.ConeGeometry(0.011, 0.034, 6);
    prickleGeom.translate(0, 0.017, 0);
    for (let i = 0; i < 4; i++) {
      const t = THREE.MathUtils.lerp(curveRes.exitT, 1, 0.18 + i * 0.2);
      const pt = curveRes.curve.getPointAt(t);
      const tan = curveRes.curve.getTangentAt(t).normalize();
      const thornNode = new THREE.Group();
      thornNode.position.copy(pt);
      thornNode.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      thornNode.rotateY(i * 2.3 + rngRange(rng, -0.3, 0.3));

      const thorn = new THREE.Mesh(prickleGeom, prickleMat);
      thorn.position.z = asset.stemRadius * 0.85;
      thorn.rotation.x = 1.95; // subtly hooked downward like real rose prickles!
      thornNode.add(thorn);
      group.add(thornNode);
    }
  }

  // Attach natural petiole-mounted serrated foliage leaves with sheathing node collars
  if (leafTs.length > 0) {
    const leafMat = makeBotanicalLeafMaterial(
      'serrated-rose',
      '#61875a',
      '#42633e',
      '#b7cfad',
      seed,
      { roughness: 0.44, sheen: 0.25, bumpScale: 0.024 }
    );
    const bladeGeom = createArchedLeafCardGeometry(0.16, 0.26, 0.045, 0.016);
    const petioleGeom = new THREE.CylinderGeometry(0.0055, 0.0085, 0.085, 6);
    petioleGeom.translate(0, 0.042, 0);
    const stipuleGeom = new THREE.ConeGeometry(0.014, 0.042, 6);

    leafTs.forEach((t, idx) => {
      const pt = curveRes.curve.getPoint(t);
      const tan = curveRes.curve.getTangent(t).normalize();
      const node = new THREE.Group();
      node.position.copy(pt);
      node.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      node.rotateY(idx * Math.PI + rngRange(rng, -0.45, 0.45));

      // Subtle sheathing stipule collar wrapping the stem-to-petiole junction
      const stipule = new THREE.Mesh(stipuleGeom, stemMat);
      stipule.position.set(0, 0.01, asset.stemRadius * 0.45);
      stipule.rotation.x = 0.42;
      node.add(stipule);

      const spray = new THREE.Group();
      spray.rotation.x = 0.78 + rngRange(rng, -0.1, 0.12);

      const petiole = new THREE.Mesh(petioleGeom, stemMat);
      spray.add(petiole);

      const mainLeaf = new THREE.Mesh(bladeGeom, leafMat);
      mainLeaf.position.y = 0.078;
      mainLeaf.rotation.x = 0.24;
      const s = rngRange(rng, 0.78, 1.0);
      mainLeaf.scale.setScalar(s);
      mainLeaf.castShadow = true;
      mainLeaf.receiveShadow = true;
      spray.add(mainLeaf);

      if (assetId === 'rose' || assetId === 'peony' || assetId === 'hydrangea') {
        for (const side of [-1, 1]) {
          const sideLeaf = new THREE.Mesh(bladeGeom, leafMat);
          sideLeaf.position.set(side * 0.024, 0.052, 0);
          sideLeaf.rotation.z = -side * 0.85;
          sideLeaf.rotation.x = 0.28;
          sideLeaf.scale.setScalar(s * 0.62);
          sideLeaf.castShadow = true;
          spray.add(sideLeaf);
        }
      }

      node.add(spray);
      group.add(node);
    });
  }

  return group;
}

/**
 * Builds rich, realistic botanical greenery directly along the curved upper stem for all 6 greens.
 */
export function buildGreenFoliageAlongStem(
  assetId: GreenAssetId,
  colorShift: number,
  curveRes: StemCurveResult,
  seed: number,
  roll: number
): THREE.Group {
  const group = new THREE.Group();
  const asset = ASSET_MAP[assetId];
  const palette = asset.palettes[colorShift % asset.palettes.length] ?? asset.palettes[0];
  const rng = createRng('green', assetId, seed);

  const startT = THREE.MathUtils.lerp(curveRes.exitT, 1, assetId === 'fern' ? 0.18 : 0.12);

  if (assetId === 'eucalyptus') {
    const leafMat = makeBotanicalLeafMaterial(
      'eucalyptus',
      palette.primary,
      palette.secondary,
      '#dce7df',
      seed,
      { roughness: 0.68, sheen: 0.52, bumpScale: 0.02 }
    );
    const coinGeom = createArchedLeafCardGeometry(0.28, 0.27, 0.032, 0.02);
    const petioleMat = new THREE.MeshStandardMaterial({ color: '#7a8a7e', roughness: 0.75 });
    const petioleGeom = new THREE.CylinderGeometry(0.005, 0.006, 0.038, 5);
    petioleGeom.translate(0, 0.019, 0);

    const pairs = 10;
    for (let i = 0; i < pairs; i++) {
      const u = i / (pairs - 1);
      const t = THREE.MathUtils.lerp(startT, 0.99, u);
      const pt = curveRes.curve.getPoint(t);
      const tan = curveRes.curve.getTangent(t).normalize();

      const node = new THREE.Group();
      node.position.copy(pt);
      node.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      node.rotateY(roll + i * 1.18);

      const size = (1.14 - u * 0.56) * rngRange(rng, 0.9, 1.08);
      for (const side of [-1, 1]) {
        const branch = new THREE.Group();
        branch.rotation.y = side > 0 ? 0 : Math.PI;
        branch.rotation.x = 0.85 + rngRange(rng, -0.15, 0.15);

        const pet = new THREE.Mesh(petioleGeom, petioleMat);
        branch.add(pet);

        const leaf = new THREE.Mesh(coinGeom, leafMat);
        leaf.position.y = 0.032;
        leaf.scale.setScalar(size);
        leaf.castShadow = true;
        leaf.receiveShadow = true;
        branch.add(leaf);
        node.add(branch);
      }
      group.add(node);
    }

    // Tender young tip coin
    const tipPt = curveRes.curve.getPoint(1);
    const tipTan = curveRes.curve.getTangent(1).normalize();
    const tip = new THREE.Mesh(coinGeom, leafMat);
    tip.position.copy(tipPt);
    tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipTan);
    tip.scale.setScalar(0.5);
    tip.castShadow = true;
    group.add(tip);
  } else if (assetId === 'fern') {
    const leafMat = makeBotanicalLeafMaterial(
      'fern-pinna',
      palette.primary,
      palette.secondary,
      '#b6d49f',
      seed,
      { roughness: 0.48, sheen: 0.28, bumpScale: 0.026 }
    );
    const pinnaGeom = createArchedLeafCardGeometry(0.14, 0.36, 0.055, 0.012);
    const pairs = 15;
    for (let i = 0; i < pairs; i++) {
      const u = i / (pairs - 1);
      const t = THREE.MathUtils.lerp(startT, 0.99, u);
      const pt = curveRes.curve.getPoint(t);
      const tan = curveRes.curve.getTangent(t).normalize();

      const node = new THREE.Group();
      node.position.copy(pt);
      node.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      node.rotateY(roll);

      const frondEnv = Math.sin(Math.pow(u, 0.65) * Math.PI * 0.92 + 0.16);
      const scaleLen = Math.max(0.24, frondEnv * 1.18);

      for (const side of [-1, 1]) {
        const pinna = new THREE.Mesh(pinnaGeom, leafMat);
        pinna.rotation.y = side > 0 ? Math.PI * 0.48 : -Math.PI * 0.48;
        pinna.rotation.x = 1.06 - u * 0.34;
        pinna.scale.set(0.88, scaleLen, 1);
        pinna.castShadow = true;
        pinna.receiveShadow = true;
        node.add(pinna);
      }
      group.add(node);
    }
  } else if (assetId === 'ivy') {
    const leafMat = makeBotanicalLeafMaterial(
      'ivy-lobed',
      palette.primary,
      palette.secondary,
      '#e4edd8',
      seed,
      { roughness: 0.36, sheen: 0.24, bumpScale: 0.028 }
    );
    const ivyGeom = createArchedLeafCardGeometry(0.26, 0.27, 0.04, 0.022);
    const petioleMat = new THREE.MeshStandardMaterial({ color: '#587852', roughness: 0.72 });
    const petioleGeom = new THREE.CylinderGeometry(0.005, 0.006, 0.055, 5);
    petioleGeom.translate(0, 0.027, 0);

    const count = 11;
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const t = THREE.MathUtils.lerp(startT, 0.99, u);
      const pt = curveRes.curve.getPoint(t);
      const tan = curveRes.curve.getTangent(t).normalize();

      const node = new THREE.Group();
      node.position.copy(pt);
      node.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      node.rotateY(roll + (i % 2 === 0 ? 0.85 : -0.85) + rngRange(rng, -0.25, 0.25));

      const branch = new THREE.Group();
      branch.rotation.x = 0.72 + rngRange(rng, -0.14, 0.18);

      const pet = new THREE.Mesh(petioleGeom, petioleMat);
      branch.add(pet);

      const leaf = new THREE.Mesh(ivyGeom, leafMat);
      leaf.position.y = 0.048;
      const size = (1.06 - u * 0.46) * rngRange(rng, 0.9, 1.08);
      leaf.scale.setScalar(size);
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      branch.add(leaf);

      node.add(branch);
      group.add(node);
    }
  } else if (assetId === 'olive') {
    const leafMat = makeBotanicalLeafMaterial(
      'olive-lance',
      palette.primary,
      palette.secondary,
      '#dce3d4',
      seed,
      { roughness: 0.58, sheen: 0.46, bumpScale: 0.02 }
    );
    const oliveLeafGeom = createArchedLeafCardGeometry(0.11, 0.34, 0.048, 0.014);
    const berryMat = new THREE.MeshPhysicalMaterial({
      color: '#6b7e58',
      roughness: 0.34,
      clearcoat: 0.35,
    });
    const pairs = 9;

    for (let i = 0; i < pairs; i++) {
      const u = i / (pairs - 1);
      const t = THREE.MathUtils.lerp(startT, 0.99, u);
      const pt = curveRes.curve.getPoint(t);
      const tan = curveRes.curve.getTangent(t).normalize();

      const node = new THREE.Group();
      node.position.copy(pt);
      node.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      node.rotateY(roll + i * 1.42);

      const scale = (1.08 - u * 0.38) * rngRange(rng, 0.9, 1.08);
      for (const side of [-1, 1]) {
        const leaf = new THREE.Mesh(oliveLeafGeom, leafMat);
        leaf.rotation.y = side > 0 ? 0 : Math.PI;
        leaf.rotation.x = 0.66 + rngRange(rng, -0.14, 0.14);
        leaf.scale.setScalar(scale);
        leaf.castShadow = true;
        leaf.receiveShadow = true;
        node.add(leaf);
      }

      if (i === 2 || i === 5 || i === 7) {
        const berry = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), berryMat);
        berry.scale.set(0.85, 1.25, 0.85);
        berry.position.set(0.045, 0.02, 0.03);
        berry.castShadow = true;
        node.add(berry);
      }
      group.add(node);
    }
  } else if (assetId === 'pussy-willow') {
    const catkinMat = new THREE.MeshPhysicalMaterial({
      color: palette.primary,
      roughness: 0.92,
      sheen: 0.85,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color('#ffffff'),
    });
    const scaleMat = new THREE.MeshStandardMaterial({
      color: palette.center,
      roughness: 0.72,
    });
    const catkinGeom = new THREE.SphereGeometry(0.044, 12, 10);
    catkinGeom.scale(0.8, 1.48, 0.8);
    const bractGeom = new THREE.ConeGeometry(0.028, 0.05, 7);

    const count = 12;
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const t = THREE.MathUtils.lerp(startT, 0.99, u);
      const pt = curveRes.curve.getPoint(t);
      const tan = curveRes.curve.getTangent(t).normalize();

      const node = new THREE.Group();
      node.position.copy(pt);
      node.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      node.rotateY(roll + i * 2.15);

      const s = 1.05 - u * 0.42;
      const bud = new THREE.Mesh(catkinGeom, catkinMat);
      bud.position.set(0, 0.036 * s, 0.034 * s);
      bud.rotation.x = 0.52;
      bud.scale.setScalar(s);
      bud.castShadow = true;
      node.add(bud);

      const bract = new THREE.Mesh(bractGeom, scaleMat);
      bract.position.set(0, 0.005, 0.022 * s);
      bract.rotation.x = 0.65;
      bract.scale.setScalar(s);
      node.add(bract);

      group.add(node);
    }
  } else if (assetId === 'wheat') {
    const grainTex = createStemTextureSet(palette.primary, seed);
    const grainMat = new THREE.MeshPhysicalMaterial({
      map: grainTex.map,
      bumpMap: grainTex.bumpMap,
      bumpScale: 0.015,
      roughness: 0.7,
      sheen: 0.35,
      sheenColor: new THREE.Color(palette.center),
    });
    const awnMat = new THREE.MeshStandardMaterial({
      color: palette.secondary,
      roughness: 0.78,
    });
    const grainGeom = new THREE.SphereGeometry(0.034, 9, 7);
    grainGeom.scale(0.68, 1.55, 0.58);
    const awnGeom = new THREE.CylinderGeometry(0.002, 0.0035, 0.25, 4);

    const headStartT = THREE.MathUtils.lerp(curveRes.exitT, 1, 0.54);
    const pairs = 12;
    for (let i = 0; i < pairs; i++) {
      const u = i / (pairs - 1);
      const t = THREE.MathUtils.lerp(headStartT, 0.99, u);
      const pt = curveRes.curve.getPoint(t);
      const tan = curveRes.curve.getTangent(t).normalize();

      const node = new THREE.Group();
      node.position.copy(pt);
      node.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      node.rotateY(roll + (i % 2) * (Math.PI * 0.5));

      const s = 0.85 + Math.sin(u * Math.PI) * 0.35;
      for (const side of [-1, 1]) {
        const grain = new THREE.Mesh(grainGeom, grainMat);
        grain.position.set(side * 0.026 * s, 0.02, 0);
        grain.rotation.z = -side * 0.38;
        grain.scale.setScalar(s);
        grain.castShadow = true;
        node.add(grain);

        const awn = new THREE.Mesh(awnGeom, awnMat);
        awn.position.set(side * 0.055 * s, 0.155 * s, 0);
        awn.rotation.z = -side * 0.22;
        node.add(awn);
      }
      group.add(node);
    }
  }

  const hitPos = curveRes.curve.getPoint(0.88);
  const hitbox = new THREE.Mesh(
    new THREE.SphereGeometry(asset.headRadius, 10, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitbox.position.copy(hitPos);
  hitbox.userData.isHeadHitbox = true;
  group.add(hitbox);

  return group;
}
