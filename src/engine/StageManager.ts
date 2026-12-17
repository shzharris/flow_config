import * as THREE from 'three';
import { MOOD_MAP } from '../data/catalog';
import { createRng, rngRange } from './procedural/prng';
import { sharedSssUniforms } from './procedural/sss';
import {
  createBokehTexture,
  createOakWoodTextureSet,
  createQuiltedCushionTextureSet,
  createSoftShadowTexture,
  createSunbeamShaftTexture,
  createSunlitPlasterWallTexture,
  createWindowGoboTexture,
} from './procedural/textures';
import type { MoodId } from '../types/bouquet';

interface FloatingPetal {
  mesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  fallSpeed: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  spinX: number;
  spinY: number;
}

interface DustMote {
  sprite: THREE.Sprite;
  baseX: number;
  baseY: number;
  baseZ: number;
  ampY: number;
  ampX: number;
  freq: number;
  phase: number;
}

const TABLE_SURFACE_Y = -0.055;
const CUSHION_RADIUS = 1.08;

/**
 * Builds a solid oak tabletop with a smooth bullnose rounded edge and clean planar top-down UVs
 * so wood planks run straight across the surface with zero radial UV distortion.
 */
function createBeveledOakTableGeometry(radius: number, thickness: number): THREE.BufferGeometry {
  const bevel = 0.045;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -thickness),
    new THREE.Vector2(radius - bevel, -thickness),
    new THREE.Vector2(radius, -thickness + bevel * 0.65),
    new THREE.Vector2(radius, -bevel),
    new THREE.Vector2(radius - bevel * 0.35, -bevel * 0.25),
    new THREE.Vector2(radius - bevel, 0),
    new THREE.Vector2(0.001, 0),
  ];
  const geom = new THREE.LatheGeometry(pts, 72);
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  const span = radius * 2;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, x / span + 0.5, z / span + 0.5);
  }
  uv.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

/**
 * Exact radial height profile of the 3D soft quilted cushion top surface.
 * Flat depressed pocket (y = -0.004) from r=0..0.46 so every vase sits firmly nestled
 * inside the plush pad, then softly puffs up to y = +0.036 around the outside of the vase!
 */
function cushionTopY(r: number): number {
  const u = Math.min(1, Math.max(0, r / CUSHION_RADIUS));
  if (u <= 0.42) return -0.004;
  if (u <= 0.85) {
    const t = (u - 0.42) / (0.85 - 0.42);
    // Smooth S-curve rise hugging the outside of the vase base
    const smooth = t * t * (3 - 2 * t);
    return -0.004 + smooth * 0.04;
  }
  const t = (u - 0.85) / 0.15;
  return 0.036 * Math.cos(t * Math.PI * 0.5);
}

/**
 * Builds a 3D plump quilted soft cushion pad that rests on the oak table (y = TABLE_SURFACE_Y),
 * pillows smoothly up around its rounded edge (y = +0.036), and forms a flat depressed cradle
 * in the center so every vase seats firmly with zero floating gap!
 *
 * NOTE: LatheGeometry requires bottom-to-top profile order so normals point OUTWARD / UPWARD (+Y).
 */
function createSoftCushionGeometry(radius: number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  // 1. Bottom center -> bottom outer edge (sits 4mm above table so contact shadow at +1.5mm never Z-fights)
  pts.push(new THREE.Vector2(0.001, TABLE_SURFACE_Y + 0.004));
  pts.push(new THREE.Vector2(radius * 0.91, TABLE_SURFACE_Y + 0.004));
  pts.push(new THREE.Vector2(radius * 0.985, -0.024));

  // 2. Outer waist -> top surface inward to center (reverse radial order => +Y upward normals!)
  const topSteps = 28;
  for (let i = topSteps; i >= 0; i--) {
    const r = Math.max(0.001, (i / topSteps) * radius);
    pts.push(new THREE.Vector2(r, cushionTopY(r)));
  }

  const geom = new THREE.LatheGeometry(pts, 72);

  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  const span = radius * 2.04;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, x / span + 0.5, z / span + 0.5);
  }
  uv.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a surface-conforming contact shadow disc draped cleanly ABOVE cushionTopY(r),
 * with +Y upward-facing triangle winding and polygonOffset to eliminate any Z-fighting.
 */
function createConformingVaseShadowGeometry(maxRadius: number): THREE.BufferGeometry {
  const rings = 16;
  const segs = 48;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ir = 0; ir <= rings; ir++) {
    const frac = ir / rings;
    const r = frac * maxRadius;
    const y = cushionTopY(r) + 0.004;
    for (let is = 0; is <= segs; is++) {
      const a = (is / segs) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      positions.push(x, y, z);
      uvs.push(0.5 + x / (maxRadius * 2), 0.5 + z / (maxRadius * 2));
    }
  }

  // Winding (a, b, c) produces upward +Y normals for FrontSide visibility from above
  for (let ir = 0; ir < rings; ir++) {
    for (let is = 0; is < segs; is++) {
      const a = ir * (segs + 1) + is;
      const b = a + 1;
      const c = a + (segs + 1);
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export class StageManager {
  private scene: THREE.Scene;
  private bouquetSeed: number;

  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private windowSpot: THREE.SpotLight;
  private rimLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;

  private roomWallMesh: THREE.Mesh;
  private tableTopMesh: THREE.Mesh;
  private cushionMesh: THREE.Mesh;
  private cushionPipingMesh: THREE.Mesh;
  private cushionContactShadow: THREE.Mesh;
  private shadowDisc: THREE.Mesh;
  private sunbeamMeshes: THREE.Mesh[] = [];
  private tableFallenPetals: THREE.Mesh[] = [];

  private petals: FloatingPetal[] = [];
  private dustMotes: DustMote[] = [];
  private petalGroup = new THREE.Group();
  private moteGroup = new THREE.Group();

  constructor(scene: THREE.Scene, bouquetSeed: number) {
    this.scene = scene;
    this.bouquetSeed = bouquetSeed;

    // 1. Natural Home Window Daylight Rig
    this.hemiLight = new THREE.HemisphereLight('#fffdf8', '#c4a07d', 0.72);
    this.scene.add(this.hemiLight);

    // Primary angled sunlight streaming through a side window with tight bouquet-focused shadow frustum
    // so individual petals cast crisp straight-line self-shadows onto neighboring petals!
    this.keyLight = new THREE.DirectionalLight('#fff2da', 2.25);
    this.keyLight.position.set(4.4, 5.6, 3.4);
    this.keyLight.target.position.set(0, 1.45, 0);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 2.0;
    this.keyLight.shadow.camera.far = 14.5;
    const d = 3.1;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    // Ultra-fine bias & normalBias prevent peter-panning across 1.5–3cm petal gaps!
    this.keyLight.shadow.bias = -0.00018;
    this.keyLight.shadow.normalBias = 0.0038;
    this.keyLight.shadow.radius = 1.65;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.windowSpot = new THREE.SpotLight('#fff6e5', 15, 22, Math.PI * 0.27, 0.55, 1.1);
    this.windowSpot.position.set(5.4, 6.8, 4.2);
    this.windowSpot.target.position.set(-0.3, 0.4, -0.3);
    this.windowSpot.map = createWindowGoboTexture(bouquetSeed);
    this.scene.add(this.windowSpot);
    this.scene.add(this.windowSpot.target);

    this.rimLight = new THREE.DirectionalLight('#f8e8dc', 0.58);
    this.rimLight.position.set(-4.6, 4.2, -3.4);
    this.scene.add(this.rimLight);

    this.fillLight = new THREE.DirectionalLight('#fffbf5', 0.32);
    this.fillLight.position.set(-3.0, 2.2, 4.0);
    this.scene.add(this.fillLight);

    // 2. Solid Beveled Dark American Walnut Tabletop (hand-rubbed satin wax oil finish)
    const woodTex = createOakWoodTextureSet(bouquetSeed);
    const woodMat = new THREE.MeshPhysicalMaterial({
      map: woodTex.map,
      normalMap: woodTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: woodTex.roughnessMap,
      roughness: 0.56,
      metalness: 0.04,
      clearcoat: 0.24,
      clearcoatRoughness: 0.42,
    });
    const tableGeom = createBeveledOakTableGeometry(5.8, 0.24);
    this.tableTopMesh = new THREE.Mesh(tableGeom, woodMat);
    this.tableTopMesh.position.y = TABLE_SURFACE_Y;
    this.tableTopMesh.receiveShadow = true;
    this.scene.add(this.tableTopMesh);

    // 3. 3D Sculpted Soft Quilted Flax-Linen Cushion Pad (软垫) resting on the walnut table
    const cushionRadius = CUSHION_RADIUS;
    const cushionTex = createQuiltedCushionTextureSet(bouquetSeed);
    const cushionMat = new THREE.MeshPhysicalMaterial({
      map: cushionTex.map,
      normalMap: cushionTex.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: cushionTex.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.58,
      sheenRoughness: 0.84,
      sheenColor: new THREE.Color('#f7ecda'),
    });
    this.cushionMesh = new THREE.Mesh(createSoftCushionGeometry(cushionRadius), cushionMat);
    // Cushion receives crisp bouquet/vase shadows; its own oak-table occlusion is handled cleanly by cushionContactShadow (zero self-acne at ultra-fine normalBias!)
    this.cushionMesh.castShadow = false;
    this.cushionMesh.receiveShadow = true;
    this.scene.add(this.cushionMesh);

    // Stitched fabric piping cord wrapping neatly around the soft cushion's waist seam
    const pipingMat = new THREE.MeshPhysicalMaterial({
      color: '#b2a38d',
      roughness: 0.9,
      sheen: 0.45,
      sheenColor: new THREE.Color('#f5ead8'),
    });
    this.cushionPipingMesh = new THREE.Mesh(
      new THREE.TorusGeometry(cushionRadius * 0.995, 0.015, 12, 72),
      pipingMat
    );
    this.cushionPipingMesh.rotation.x = Math.PI / 2;
    this.cushionPipingMesh.position.y = -0.002;
    this.cushionPipingMesh.castShadow = true;
    this.cushionPipingMesh.receiveShadow = true;
    this.scene.add(this.cushionPipingMesh);

    // Dual-Layer Contact Shadows (Layer 1: Cushion firmly grounded on oak planks)
    this.cushionContactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(cushionRadius * 2.38, cushionRadius * 2.38),
      new THREE.MeshBasicMaterial({
        map: createSoftShadowTexture(),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    this.cushionContactShadow.rotation.x = -Math.PI / 2;
    this.cushionContactShadow.position.y = TABLE_SURFACE_Y + 0.0015;
    this.cushionContactShadow.renderOrder = 1;
    this.scene.add(this.cushionContactShadow);

    // Dual-Layer Contact Shadows (Layer 2: Conforming shadow draped flush OVER the cushion curve around vase foot!)
    this.shadowDisc = new THREE.Mesh(
      createConformingVaseShadowGeometry(0.84),
      new THREE.MeshBasicMaterial({
        map: createSoftShadowTexture(),
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    this.shadowDisc.renderOrder = 2;
    this.scene.add(this.shadowDisc);

    // Lightweight Volumetric Window Sunlight Shafts (soft diagonal god-rays from upper-right window)
    const beamTex = createSunbeamShaftTexture();
    const beamConfigs = [
      { pos: [1.65, 3.05, -0.8], rotY: -0.22, rotZ: 0.48, w: 3.4, h: 6.4 },
      { pos: [1.85, 3.15, -0.4], rotY: 0.28, rotZ: 0.46, w: 3.0, h: 6.2 },
    ];
    for (const cfg of beamConfigs) {
      const bMat = new THREE.MeshBasicMaterial({
        map: beamTex,
        color: '#fff6e0',
        transparent: true,
        opacity: 0.11,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const bMesh = new THREE.Mesh(new THREE.PlaneGeometry(cfg.w, cfg.h), bMat);
      bMesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      bMesh.rotation.set(0.06, cfg.rotY, cfg.rotZ);
      bMesh.renderOrder = 6;
      this.scene.add(bMesh);
      this.sunbeamMeshes.push(bMesh);
    }

    // Organic lived-in detail: 2 delicate curled petals resting naturally on the oak wood beside the cushion
    const fallenShape = new THREE.Shape();
    fallenShape.moveTo(0, 0);
    fallenShape.bezierCurveTo(0.065, 0.02, 0.09, 0.12, 0.01, 0.17);
    fallenShape.bezierCurveTo(-0.08, 0.13, -0.06, 0.03, 0, 0);
    const fallenGeom = new THREE.ShapeGeometry(fallenShape, 10);
    // Give each resting petal a delicate natural upward edge curl so it casts a tiny soft shadow on the wood!
    const fPos = fallenGeom.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const x = fPos.getX(i);
      const y = fPos.getY(i);
      fPos.setZ(i, (x * x * 1.4 + Math.max(0, y - 0.08) * 0.12));
    }
    fallenGeom.computeVertexNormals();

    const restingDefs = [
      { x: -1.32, z: 0.54, rotY: 0.85, scale: 1.05 },
      { x: 1.24, z: 0.72, rotY: 2.45, scale: 0.88 },
    ];
    for (const def of restingDefs) {
      const pMat = new THREE.MeshPhysicalMaterial({
        color: '#f7c5d3',
        roughness: 0.58,
        sheen: 0.45,
        side: THREE.DoubleSide,
      });
      const petal = new THREE.Mesh(fallenGeom, pMat);
      petal.rotation.x = -Math.PI / 2;
      petal.rotation.z = def.rotY;
      petal.position.set(def.x, TABLE_SURFACE_Y + 0.008, def.z);
      petal.scale.setScalar(def.scale);
      petal.castShadow = true;
      petal.receiveShadow = true;
      this.scene.add(petal);
      this.tableFallenPetals.push(petal);
    }

    // 4. Seamless Wabi-Sabi Gallery Limewash Plaster Backdrop
    // Extends well below table edge (y = -3.0..+13.0) so ZERO horizon seam ever appears at 45° or top views!
    const wallGeom = new THREE.CylinderGeometry(14.5, 14.5, 16.0, 48, 1, true);
    const wallMat = new THREE.MeshBasicMaterial({
      side: THREE.BackSide,
      fog: false,
    });
    this.roomWallMesh = new THREE.Mesh(wallGeom, wallMat);
    this.roomWallMesh.position.y = 5.0;
    this.scene.add(this.roomWallMesh);

    // 5. Floating Golden Sunbeam Dust Motes & Delicate Drifting Petals
    this.initDustMotes(bouquetSeed);
    this.initPetals(bouquetSeed);
    this.scene.add(this.moteGroup);
    this.scene.add(this.petalGroup);
  }

  private initDustMotes(seed: number): void {
    const rng = createRng('sunMotes', seed);
    const tex = createBokehTexture();
    const count = 20;

    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: '#fff6de',
        transparent: true,
        opacity: rngRange(rng, 0.18, 0.36),
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(mat);
      const baseX = rngRange(rng, -2.6, 2.8);
      const baseY = rngRange(rng, 0.55, 3.9);
      const baseZ = rngRange(rng, -1.8, 1.8);
      const size = rngRange(rng, 0.02, 0.046);
      sprite.position.set(baseX, baseY, baseZ);
      sprite.scale.set(size, size, 1);
      this.moteGroup.add(sprite);

      this.dustMotes.push({
        sprite,
        baseX,
        baseY,
        baseZ,
        ampY: rngRange(rng, 0.08, 0.22),
        ampX: rngRange(rng, 0.06, 0.16),
        freq: rngRange(rng, 0.22, 0.48),
        phase: rngRange(rng, 0, Math.PI * 2),
      });
    }
  }

  private initPetals(seed: number): void {
    const rng = createRng('stagePetals', seed);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(0.055, 0.025, 0.07, 0.095, 0, 0.14);
    shape.bezierCurveTo(-0.07, 0.095, -0.055, 0.025, 0, 0);
    const geom = new THREE.ShapeGeometry(shape, 8);

    const count = 8;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#f8b9cb',
        transparent: true,
        opacity: rngRange(rng, 0.26, 0.48),
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geom, mat);
      const baseX = rngRange(rng, -2.4, 2.4);
      const baseZ = rngRange(rng, -1.8, 1.6);
      mesh.position.set(baseX, rngRange(rng, 0.4, 4.4), baseZ);
      const s = rngRange(rng, 0.7, 1.15);
      mesh.scale.setScalar(s);
      this.petalGroup.add(mesh);

      this.petals.push({
        mesh,
        baseX,
        baseZ,
        fallSpeed: rngRange(rng, 0.09, 0.18),
        swayAmp: rngRange(rng, 0.14, 0.34),
        swayFreq: rngRange(rng, 0.45, 0.95),
        phase: rngRange(rng, 0, Math.PI * 2),
        spinX: rngRange(rng, 0.25, 0.75),
        spinY: rngRange(rng, 0.35, 0.9),
      });
    }
  }

  public applyMood(moodId: MoodId): void {
    const mood = MOOD_MAP[moodId];

    const wallTex = createSunlitPlasterWallTexture(
      mood.bgInner,
      mood.bgOuter,
      mood.isDark,
      this.bouquetSeed
    );
    const wallMat = this.roomWallMesh.material as THREE.MeshBasicMaterial;
    wallMat.map = wallTex;
    wallMat.needsUpdate = true;

    const fogColor = mood.isDark
      ? new THREE.Color('#181d2b')
      : new THREE.Color('#7a6c5d').lerp(new THREE.Color(mood.bgOuter), 0.16);
    this.scene.background = fogColor;
    this.scene.fog = new THREE.Fog(fogColor, 9.5, 18.5);

    this.keyLight.color.set(mood.isDark ? '#ffdfa8' : '#ffefd6');
    this.rimLight.color.set(mood.isDark ? '#f5cfa0' : '#ffdfb2');

    // Keep global botanical SSS sunlight color synced with warm gallery sunlight
    sharedSssUniforms.uSunColor.value.set(mood.isDark ? '#ffd592' : '#ffebd0');

    // Update lightweight window sunlight shafts & tabletop fallen petals
    this.sunbeamMeshes.forEach((mesh) => {
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.color.set('#ffe7bd');
      mat.opacity = mood.isDark ? 0.05 : 0.085;
    });
    this.tableFallenPetals.forEach((mesh, idx) => {
      const mat = mesh.material as THREE.MeshPhysicalMaterial;
      mat.color.set(mood.petalColors[idx % mood.petalColors.length]);
    });

    if (mood.isDark) {
      this.hemiLight.intensity = 0.34;
      this.hemiLight.groundColor.set('#221814');
      this.keyLight.intensity = 2.15;
      this.windowSpot.color.set('#ffd694');
      this.windowSpot.intensity = 20;
      this.rimLight.intensity = 0.78;
      this.scene.environmentIntensity = 0.22;
    } else {
      // Sculptural wabi-sabi gallery lighting: strong crisp key light vs lower ambient fill so petal-on-petal shadows clearly read!
      this.hemiLight.intensity = 0.44;
      this.hemiLight.groundColor.set('#38281f');
      this.keyLight.intensity = 2.3;
      this.windowSpot.color.set('#ffebd0');
      this.windowSpot.intensity = 13;
      this.rimLight.intensity = 0.72;
      this.scene.environmentIntensity = 0.3;
    }

    const tableMat = this.tableTopMesh.material as THREE.MeshPhysicalMaterial;
    tableMat.color.set(mood.isDark ? '#bfb0a2' : '#ffffff');

    const cushionMat = this.cushionMesh.material as THREE.MeshPhysicalMaterial;
    cushionMat.color.set(mood.isDark ? '#b5a898' : '#ffffff');

    const pipingMat = this.cushionPipingMesh.material as THREE.MeshPhysicalMaterial;
    pipingMat.color.set(mood.isDark ? '#928576' : '#b2a38d');

    this.dustMotes.forEach((m) => {
      m.sprite.material.color.set(mood.isDark ? '#ffe4a8' : '#fff8e2');
      m.sprite.material.opacity = mood.isDark ? 0.36 : 0.22;
    });

    this.petals.forEach((p, idx) => {
      const col = mood.petalColors[idx % mood.petalColors.length];
      (p.mesh.material as THREE.MeshBasicMaterial).color.set(col);
    });
  }

  public update(elapsedSec: number, dt: number): void {
    for (const m of this.dustMotes) {
      m.sprite.position.y = m.baseY + Math.sin(elapsedSec * m.freq + m.phase) * m.ampY;
      m.sprite.position.x = m.baseX + Math.cos(elapsedSec * m.freq * 0.75 + m.phase) * m.ampX;
    }

    for (const p of this.petals) {
      p.mesh.position.y -= p.fallSpeed * dt;
      if (p.mesh.position.y < 0.08) {
        p.mesh.position.y = 4.4;
      }
      p.mesh.position.x = p.baseX + Math.sin(elapsedSec * p.swayFreq + p.phase) * p.swayAmp;
      p.mesh.position.z = p.baseZ + Math.cos(elapsedSec * p.swayFreq * 0.7 + p.phase) * p.swayAmp * 0.5;
      p.mesh.rotation.x += p.spinX * dt;
      p.mesh.rotation.y += p.spinY * dt;
    }
  }
}
