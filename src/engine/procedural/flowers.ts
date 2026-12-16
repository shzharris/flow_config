import * as THREE from 'three';
import { ASSET_MAP } from '../../data/catalog';
import { createRng, rngRange } from './prng';
import { createWatercolorPetalTexture } from './textures';
import type { FlowerAssetId } from '../../types/bouquet';

/**
 * Parametric cupped/curled petal BufferGeometry growing from origin (0,0,0) upward along +Y.
 */
function createCuppedPetalGeometry(
  width: number,
  length: number,
  cupDepth: number,
  tipCurl: number,
  tipPointiness = 0.35,
  ruffle = 0
): THREE.BufferGeometry {
  const segU = 8;
  const segV = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = base, 1 = tip
    // Fuller, velvety rounded botanical petal silhouette
    const sinProfile = Math.sin(Math.pow(v, 0.58) * Math.PI);
    const tipPinch = 1 - tipPointiness * Math.pow(v, 2.6);
    const halfW = width * 0.5 * Math.max(0.08, Math.pow(Math.max(0, sinProfile), 0.78) * tipPinch);

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU; // 0..1 across width
      const s = u * 2 - 1; // -1..1

      const x = s * halfW;
      const y = v * length;
      // Cupping across width + outward curl along length + optional peony/cosmos ruffle
      const cupZ = (1 - s * s) * cupDepth * Math.sin(v * Math.PI);
      const archZ = -tipCurl * Math.pow(v, 2.1);
      const ruffleZ = ruffle > 0 ? Math.sin(s * Math.PI * 2.5) * ruffle * Math.pow(v, 2) : 0;
      const z = cupZ + archZ + ruffleZ;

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

function makePetalMaterial(
  primary: string,
  secondary: string,
  seed: number,
  tintFactor = 1.0
): THREE.MeshStandardMaterial {
  const tex = createWatercolorPetalTexture(primary, secondary, seed);
  const col = new THREE.Color('#ffffff').multiplyScalar(tintFactor);
  return new THREE.MeshStandardMaterial({
    map: tex,
    color: col,
    roughness: 0.62,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
}

function addGreenCalyx(group: THREE.Group, scale = 1.0): void {
  const calyxMat = new THREE.MeshStandardMaterial({
    color: '#63845a',
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const base = new THREE.Mesh(new THREE.SphereGeometry(0.055 * scale, 10, 8), calyxMat);
  base.scale.set(1, 0.75, 1);
  base.position.y = -0.025 * scale;
  group.add(base);

  const sepalGeom = createCuppedPetalGeometry(0.048 * scale, 0.13 * scale, 0.015, 0.05, 0.85);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const sepal = new THREE.Mesh(sepalGeom, calyxMat);
    sepal.rotation.y = a;
    sepal.rotation.x = 1.15;
    sepal.position.y = -0.01 * scale;
    group.add(sepal);
  }
}

/**
 * Generates a complete deterministic 3D flower head centered at local origin growing along +Y.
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

  const outerMat = makePetalMaterial(palette.primary, palette.secondary, seed, 1.0);
  const innerMat = makePetalMaterial(palette.secondary, palette.center, seed + 7, 0.96);

  if (assetId === 'rose') {
    addGreenCalyx(group, 1.0);
    const total = 30;
    const golden = 2.3999632;
    const geomInner = createCuppedPetalGeometry(0.17, 0.21, 0.055, 0.015, 0.04);
    const geomOuter = createCuppedPetalGeometry(0.27, 0.27, 0.06, 0.075, 0.03, 0.01);

    for (let i = 0; i < total; i++) {
      const frac = i / (total - 1);
      const angle = i * golden + rngRange(rng, -0.08, 0.08);
      const radius = 0.012 + frac * 0.085;
      const tilt = 0.22 + Math.pow(frac, 0.82) * 1.02;
      const mesh = new THREE.Mesh(frac < 0.45 ? geomInner : geomOuter, frac < 0.35 ? innerMat : outerMat);

      const pivot = new THREE.Group();
      pivot.rotation.y = angle;
      mesh.position.set(0, 0.01 + (1 - frac) * 0.04, radius);
      mesh.rotation.x = tilt;
      const s = 0.68 + frac * 0.54 + rngRange(rng, -0.04, 0.04);
      mesh.scale.set(s, s, s);
      pivot.add(mesh);
      group.add(pivot);
    }
    group.rotation.x = 0.48;
  } else if (assetId === 'tulip') {
    const geom = createCuppedPetalGeometry(0.19, 0.38, 0.082, -0.02, 0.45);
    for (let ring = 0; ring < 2; ring++) {
      for (let i = 0; i < 3; i++) {
        const angle = (i / 3) * Math.PI * 2 + ring * (Math.PI / 3) + rngRange(rng, -0.06, 0.06);
        const pivot = new THREE.Group();
        pivot.rotation.y = angle;
        const mesh = new THREE.Mesh(geom, ring === 0 ? innerMat : outerMat);
        mesh.position.set(0, 0, ring === 0 ? 0.025 : 0.048);
        mesh.rotation.x = ring === 0 ? 0.16 : 0.28;
        const s = ring === 0 ? 0.95 : 1.04;
        mesh.scale.set(s, s, s);
        pivot.add(mesh);
        group.add(pivot);
      }
    }
    // Delicate inner stamens
    const stMat = new THREE.MeshStandardMaterial({ color: '#e9c868', roughness: 0.7 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.006, 0.16, 6), stMat);
      st.position.set(Math.cos(a) * 0.025, 0.1, Math.sin(a) * 0.025);
      group.add(st);
    }
  } else if (assetId === 'daisy') {
    addGreenCalyx(group, 0.9);
    // Warm golden dotted disc center
    const discMat = new THREE.MeshStandardMaterial({
      color: palette.center,
      roughness: 0.78,
    });
    const disc = new THREE.Mesh(new THREE.SphereGeometry(0.125, 20, 14), discMat);
    disc.scale.set(1, 0.48, 1);
    disc.position.y = 0.032;
    group.add(disc);

    // Subtle darker amber ring around center disc
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#cf9224',
      roughness: 0.8,
    });
    const pollenRing = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.016, 8, 24), ringMat);
    pollenRing.rotation.x = Math.PI / 2;
    pollenRing.position.y = 0.034;
    group.add(pollenRing);

    const petalGeom = createCuppedPetalGeometry(0.082, 0.30, 0.01, 0.025, 0.08);
    const petalCount = 24;
    for (let i = 0; i < petalCount; i++) {
      const a = (i / petalCount) * Math.PI * 2 + rngRange(rng, -0.04, 0.04);
      const pivot = new THREE.Group();
      pivot.rotation.y = a;
      const p = new THREE.Mesh(petalGeom, outerMat);
      p.position.set(0, 0.02 + (i % 2) * 0.008, 0.095);
      p.rotation.x = 1.42 + rngRange(rng, -0.07, 0.07);
      const lenS = rngRange(rng, 0.94, 1.08);
      p.scale.set(1, lenS, 1);
      pivot.add(p);
      group.add(pivot);
    }
    // Gentle forward face tilt so viewer sees the iconic daisy face!
    group.rotation.x = 0.68;
  } else if (assetId === 'peony') {
    addGreenCalyx(group, 1.15);
    const total = 44;
    const golden = 2.3999632;
    const geom = createCuppedPetalGeometry(0.26, 0.28, 0.068, 0.035, 0.03, 0.024);

    // Subtle sunny stamen heart hidden in deep center
    const heart = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 12, 10),
      new THREE.MeshStandardMaterial({ color: palette.center, roughness: 0.75 })
    );
    heart.position.y = 0.09;
    group.add(heart);

    for (let i = 0; i < total; i++) {
      const frac = i / (total - 1);
      const a = i * golden + rngRange(rng, -0.12, 0.12);
      const radius = 0.02 + frac * 0.11;
      const tilt = 0.25 + Math.pow(frac, 0.8) * 1.18;
      const pivot = new THREE.Group();
      pivot.rotation.y = a;

      const mesh = new THREE.Mesh(geom, frac < 0.32 ? innerMat : outerMat);
      mesh.position.set(0, 0.02 + (1 - frac) * 0.03, radius);
      mesh.rotation.x = tilt + rngRange(rng, -0.08, 0.08);
      const s = 0.56 + frac * 0.62;
      mesh.scale.set(s, s * rngRange(rng, 0.92, 1.08), s);
      pivot.add(mesh);
      group.add(pivot);
    }
    group.rotation.x = 0.58;
  } else if (assetId === 'ranunculus') {
    addGreenCalyx(group, 1.0);
    // Iconic dense concentric overlapping layers of thin papery petals
    const total = 56;
    const golden = 2.3999632;
    const geom = createCuppedPetalGeometry(0.22, 0.22, 0.065, 0.015, 0.02, 0.012);

    for (let i = 0; i < total; i++) {
      const frac = i / (total - 1);
      const a = i * golden + rngRange(rng, -0.05, 0.05);
      const radius = 0.008 + Math.pow(frac, 0.92) * 0.125;
      const tilt = 0.12 + Math.pow(frac, 0.88) * 1.2;
      const pivot = new THREE.Group();
      pivot.rotation.y = a;

      const mesh = new THREE.Mesh(geom, frac < 0.28 ? innerMat : outerMat);
      mesh.position.set(0, 0.03 + (1 - frac) * 0.05, radius);
      mesh.rotation.x = tilt;
      const s = 0.44 + frac * 0.72;
      mesh.scale.set(s, s, s);
      pivot.add(mesh);
      group.add(pivot);
    }
    group.rotation.x = 0.58;
  } else if (assetId === 'hydrangea') {
    // Lush spherical cluster of 38 delicate 4-petal florets
    const floretPetalGeom = createCuppedPetalGeometry(0.068, 0.088, 0.015, 0.012, 0.18);
    const centerDotMat = new THREE.MeshStandardMaterial({
      color: palette.center,
      roughness: 0.6,
    });
    const floretCount = 40;
    const goldenAngle = 2.3999632;
    const baseColor = new THREE.Color(palette.primary);
    const secColor = new THREE.Color(palette.secondary);

    for (let i = 0; i < floretCount; i++) {
      // Fibonacci hemisphere dome distribution
      const frac = (i + 0.5) / floretCount;
      const phi = Math.acos(1 - frac * 1.15); // slightly more than hemisphere
      const theta = i * goldenAngle + rngRange(rng, -0.1, 0.1);
      const r = 0.26 + rngRange(rng, -0.035, 0.035);

      const pos = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * r,
        Math.cos(phi) * r * 0.88 + 0.14,
        Math.sin(phi) * Math.sin(theta) * r
      );

      const floret = new THREE.Group();
      floret.position.copy(pos);
      floret.lookAt(pos.clone().multiplyScalar(2));
      floret.rotateX(Math.PI / 2);

      // Subtle per-floret color variation for painterly depth
      const mix = rngRange(rng, 0.0, 0.85);
      const col = baseColor.clone().lerp(secColor, mix);
      const fMat = new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.65,
        side: THREE.DoubleSide,
      });

      const scale = rngRange(rng, 0.85, 1.15);
      for (let p = 0; p < 4; p++) {
        const pMesh = new THREE.Mesh(floretPetalGeom, fMat);
        pMesh.rotation.y = (p * Math.PI) / 2 + 0.35;
        pMesh.rotation.x = 1.25;
        pMesh.scale.setScalar(scale);
        floret.add(pMesh);
      }

      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), centerDotMat);
      dot.position.y = 0.012;
      floret.add(dot);

      group.add(floret);
    }
  }

  // Enable soft shadows on flower head meshes
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  // Generous invisible hit sphere for easy clicking & dragging of the bloom head
  const hitbox = new THREE.Mesh(
    new THREE.SphereGeometry(asset.headRadius, 12, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitbox.position.y = 0.08;
  hitbox.userData.isHeadHitbox = true;
  group.add(hitbox);

  return group;
}
