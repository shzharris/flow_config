import * as THREE from 'three';
import { ASSET_MAP } from '../../data/catalog';
import { createRng, rngRange } from './prng';
import { createLeafTexture } from './textures';
import type { StemCurveResult } from '../VaseConstraint';
import type { AssetId, GreenAssetId } from '../../types/bouquet';

/**
 * Generates an organic leaf blade BufferGeometry growing along +Y from origin.
 */
function createLeafBladeGeometry(
  width: number,
  length: number,
  shape: 'round' | 'lance' | 'ivy'
): THREE.BufferGeometry {
  const segU = 6;
  const segV = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    let profile = Math.sin(v * Math.PI);
    if (shape === 'round') {
      // Eucalyptus silver-dollar rounded coin leaf
      profile = Math.pow(Math.sin(Math.pow(v, 0.85) * Math.PI), 0.72);
    } else if (shape === 'lance') {
      // Narrow fern / flower stem leaf
      profile = Math.sin(Math.pow(v, 0.7) * Math.PI) * (1 - 0.35 * v);
    } else if (shape === 'ivy') {
      // 3-lobed heart-ish ivy leaf silhouette
      const lobe = 1 + 0.36 * Math.sin(v * Math.PI * 2.4) * Math.sin(v * Math.PI);
      profile = Math.sin(Math.pow(v, 0.65) * Math.PI) * lobe;
    }

    const halfW = width * 0.5 * Math.max(0.03, profile);
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const s = u * 2 - 1;
      const x = s * halfW;
      const y = v * length;
      const z = (1 - Math.abs(s)) * 0.014 * Math.sin(v * Math.PI) - Math.pow(v, 2) * length * 0.12;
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

/**
 * Builds the curved botanical stem mesh along the full curve (including underwater segment),
 * plus subtle stem leaves for flowers.
 */
export function buildStemTubeAndLeaves(
  assetId: AssetId,
  curveRes: StemCurveResult,
  seed: number
): THREE.Group {
  const group = new THREE.Group();
  const asset = ASSET_MAP[assetId];
  const rng = createRng('stem', assetId, seed);

  const stemMat = new THREE.MeshStandardMaterial({
    color: asset.stemColor,
    roughness: 0.72,
    metalness: 0.0,
  });

  const tubeGeom = new THREE.TubeGeometry(curveRes.curve, 28, asset.stemRadius, 8, false);
  const tubeMesh = new THREE.Mesh(tubeGeom, stemMat);
  tubeMesh.castShadow = true;
  tubeMesh.receiveShadow = true;
  tubeMesh.userData.isStemBody = true;
  group.add(tubeMesh);

  // For flowers, attach 2 small natural leaves along the exposed upper stem
  if (asset.category === 'flower') {
    const leafTex = createLeafTexture('#6e9168', '#4f704c', seed);
    const leafMat = new THREE.MeshStandardMaterial({
      map: leafTex,
      roughness: 0.68,
      side: THREE.DoubleSide,
    });
    const bladeGeom = createLeafBladeGeometry(0.14, 0.28, 'lance');

    const leafTs = [
      THREE.MathUtils.lerp(curveRes.pivotT, 1, 0.34),
      THREE.MathUtils.lerp(curveRes.pivotT, 1, 0.60),
    ];

    leafTs.forEach((t, idx) => {
      const pt = curveRes.curve.getPoint(t);
      const tan = curveRes.curve.getTangent(t).normalize();
      const holder = new THREE.Group();
      holder.position.copy(pt);
      holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);

      const leaf = new THREE.Mesh(bladeGeom, leafMat);
      leaf.rotation.y = idx * Math.PI + rngRange(rng, -0.5, 0.5);
      leaf.rotation.x = 0.85 + rngRange(rng, -0.15, 0.15);
      const s = rngRange(rng, 0.8, 1.05);
      leaf.scale.setScalar(s);
      leaf.castShadow = true;
      holder.add(leaf);
      group.add(holder);
    });
  }

  return group;
}

/**
 * Builds rich greenery foliage directly along the exposed upper stem curve for green assets.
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

  const leafTex = createLeafTexture(palette.primary, palette.secondary, seed);
  const leafMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    roughness: 0.68,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const startT = THREE.MathUtils.lerp(curveRes.pivotT, 1, 0.14);

  if (assetId === 'eucalyptus') {
    const coinGeom = createLeafBladeGeometry(0.27, 0.28, 'round');
    const pairs = 10;
    for (let i = 0; i < pairs; i++) {
      const u = i / (pairs - 1);
      const t = THREE.MathUtils.lerp(startT, 0.99, u);
      const pt = curveRes.curve.getPoint(t);
      const tan = curveRes.curve.getTangent(t).normalize();

      const node = new THREE.Group();
      node.position.copy(pt);
      node.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      node.rotateY(roll + i * 1.12);

      // Opposite pair of rounded eucalyptus coins, tapering nicely toward tip
      const size = (1.12 - u * 0.52) * rngRange(rng, 0.9, 1.1);
      for (const side of [-1, 1]) {
        const leaf = new THREE.Mesh(coinGeom, leafMat);
        leaf.rotation.y = side > 0 ? 0 : Math.PI;
        leaf.rotation.x = 0.88 + rngRange(rng, -0.18, 0.18);
        leaf.scale.setScalar(size);
        leaf.castShadow = true;
        leaf.receiveShadow = true;
        node.add(leaf);
      }
      group.add(node);
    }

    // Terminal tip coin
    const tipPt = curveRes.curve.getPoint(1);
    const tipTan = curveRes.curve.getTangent(1).normalize();
    const tip = new THREE.Mesh(coinGeom, leafMat);
    tip.position.copy(tipPt);
    tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipTan);
    tip.scale.setScalar(0.55);
    group.add(tip);
  } else if (assetId === 'fern') {
    const pinnaGeom = createLeafBladeGeometry(0.085, 0.34, 'lance');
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

      // Classic fern frond bell silhouette (widest near lower-middle, pointed at tip)
      const frondEnv = Math.sin(Math.pow(u, 0.65) * Math.PI * 0.92 + 0.16);
      const scaleLen = Math.max(0.22, frondEnv * 1.15);

      for (const side of [-1, 1]) {
        const pinna = new THREE.Mesh(pinnaGeom, leafMat);
        pinna.rotation.y = side > 0 ? Math.PI * 0.48 : -Math.PI * 0.48;
        pinna.rotation.x = 1.05 - u * 0.35;
        pinna.scale.set(0.85, scaleLen, 1);
        pinna.castShadow = true;
        node.add(pinna);
      }
      group.add(node);
    }
  } else if (assetId === 'ivy') {
    const ivyGeom = createLeafBladeGeometry(0.22, 0.24, 'ivy');
    const count = 11;
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const t = THREE.MathUtils.lerp(startT, 0.99, u);
      const pt = curveRes.curve.getPoint(t);
      const tan = curveRes.curve.getTangent(t).normalize();

      const node = new THREE.Group();
      node.position.copy(pt);
      node.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      node.rotateY(roll + (i % 2 === 0 ? 0.8 : -0.8) + rngRange(rng, -0.3, 0.3));

      const leaf = new THREE.Mesh(ivyGeom, leafMat);
      leaf.rotation.x = 0.72 + rngRange(rng, -0.15, 0.2);
      const size = (1.05 - u * 0.48) * rngRange(rng, 0.9, 1.1);
      leaf.scale.setScalar(size);
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      node.add(leaf);
      group.add(node);
    }
  } else if (assetId === 'olive') {
    // Slender French-style olive branch with paired narrow silvery-sage lance leaves + tiny olives
    const oliveLeafGeom = createLeafBladeGeometry(0.095, 0.32, 'lance');
    const berryMat = new THREE.MeshStandardMaterial({ color: '#6b7e58', roughness: 0.52 });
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

      const scale = (1.06 - u * 0.38) * rngRange(rng, 0.9, 1.1);
      for (const side of [-1, 1]) {
        const leaf = new THREE.Mesh(oliveLeafGeom, leafMat);
        leaf.rotation.y = side > 0 ? 0 : Math.PI;
        leaf.rotation.x = 0.68 + rngRange(rng, -0.14, 0.14);
        leaf.scale.setScalar(scale);
        leaf.castShadow = true;
        node.add(leaf);
      }

      // Add subtle olive drupes on 3 mid-branch nodes
      if (i === 2 || i === 5 || i === 7) {
        const berry = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), berryMat);
        berry.scale.set(0.85, 1.25, 0.85);
        berry.position.set(0.045, 0.02, 0.03);
        berry.castShadow = true;
        node.add(berry);
      }
      group.add(node);
    }
  } else if (assetId === 'pussy-willow') {
    // Silky silver/blush fuzzy oval catkins alternating along a graceful reddish-brown wand
    const catkinMat = new THREE.MeshStandardMaterial({
      color: palette.primary,
      roughness: 0.92,
      metalness: 0.0,
    });
    const scaleMat = new THREE.MeshStandardMaterial({
      color: palette.center,
      roughness: 0.78,
    });
    const catkinGeom = new THREE.SphereGeometry(0.042, 10, 8);
    catkinGeom.scale(0.8, 1.48, 0.8);
    const bractGeom = new THREE.ConeGeometry(0.028, 0.048, 6);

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
      bud.position.set(0, 0.035 * s, 0.032 * s);
      bud.rotation.x = 0.52;
      bud.scale.setScalar(s);
      bud.castShadow = true;
      node.add(bud);

      const bract = new THREE.Mesh(bractGeom, scaleMat);
      bract.position.set(0, 0.005, 0.02 * s);
      bract.rotation.x = 0.65;
      bract.scale.setScalar(s);
      node.add(bract);

      group.add(node);
    }
  } else if (assetId === 'wheat') {
    // Warm golden wheat spike with braided grain husks & delicate fine whiskers (awns)
    const grainMat = new THREE.MeshStandardMaterial({
      color: palette.primary,
      roughness: 0.75,
    });
    const awnMat = new THREE.MeshStandardMaterial({
      color: palette.secondary,
      roughness: 0.8,
    });
    const grainGeom = new THREE.SphereGeometry(0.032, 8, 6);
    grainGeom.scale(0.68, 1.55, 0.58);
    const awnGeom = new THREE.CylinderGeometry(0.002, 0.0035, 0.24, 4);

    const headStartT = THREE.MathUtils.lerp(curveRes.pivotT, 1, 0.56);
    const pairs = 11;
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
        awn.position.set(side * 0.055 * s, 0.15 * s, 0);
        awn.rotation.z = -side * 0.22;
        node.add(awn);
      }
      group.add(node);
    }
  }

  // Invisible generous hit sphere near the tip of the greenery so dragging works identically to flowers!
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
