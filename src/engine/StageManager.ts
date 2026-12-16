import * as THREE from 'three';
import { MOOD_MAP } from '../data/catalog';
import { createRng, rngRange } from './procedural/prng';
import {
  createBokehTexture,
  createLinenPlacematTextureSet,
  createOakWoodTextureSet,
  createSoftShadowTexture,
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
  private linenCoasterMesh: THREE.Mesh;
  private shadowDisc: THREE.Mesh;

  private petals: FloatingPetal[] = [];
  private dustMotes: DustMote[] = [];
  private petalGroup = new THREE.Group();
  private moteGroup = new THREE.Group();

  constructor(scene: THREE.Scene, bouquetSeed: number) {
    this.scene = scene;
    this.bouquetSeed = bouquetSeed;

    // 1. Natural Home Window Daylight Rig
    // Cool-warm sky light from window above + warm oak bounce light from the table below
    this.hemiLight = new THREE.HemisphereLight('#fffdf8', '#dcc1a2', 1.02);
    this.scene.add(this.hemiLight);

    // Primary angled sunlight streaming through a side window, casting crisp-feathered floral shadows onto the oak table
    this.keyLight = new THREE.DirectionalLight('#fff5e4', 1.55);
    this.keyLight.position.set(4.6, 6.0, 3.6);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 1.0;
    this.keyLight.shadow.camera.far = 18;
    const d = 4.4;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.radius = 3.5;
    this.scene.add(this.keyLight);

    // Window-mullion & leafy dappled sunbeam gobo projected softly across the wooden table & vase
    this.windowSpot = new THREE.SpotLight('#fff6e5', 18, 22, Math.PI * 0.27, 0.55, 1.1);
    this.windowSpot.position.set(5.4, 6.8, 4.2);
    this.windowSpot.target.position.set(-0.3, 0.4, -0.3);
    this.windowSpot.map = createWindowGoboTexture(bouquetSeed);
    this.scene.add(this.windowSpot);
    this.scene.add(this.windowSpot.target);

    // Gentle daylight rim from opposite room window bounce
    this.rimLight = new THREE.DirectionalLight('#f8e8dc', 0.62);
    this.rimLight.position.set(-4.6, 4.2, -3.4);
    this.scene.add(this.rimLight);

    // Soft interior room bounce fill
    this.fillLight = new THREE.DirectionalLight('#fffbf5', 0.36);
    this.fillLight.position.set(-3.0, 2.2, 4.0);
    this.scene.add(this.fillLight);

    // 2. Cozy Sunlit Home Oak Tabletop (round table works seamlessly from all 360° orbit angles!)
    const woodTex = createOakWoodTextureSet(bouquetSeed);
    const woodMat = new THREE.MeshPhysicalMaterial({
      map: woodTex.map,
      bumpMap: woodTex.bumpMap,
      bumpScale: 0.014,
      roughness: 0.72,
      metalness: 0.0,
      clearcoat: 0.08,
      clearcoatRoughness: 0.65,
    });
    const tableGeom = new THREE.CylinderGeometry(5.8, 5.65, 0.22, 64);
    this.tableTopMesh = new THREE.Mesh(tableGeom, woodMat);
    // Top surface sits flush at y = 0.0 so every vase rests naturally on the oak wood!
    this.tableTopMesh.position.y = -0.11;
    this.tableTopMesh.receiveShadow = true;
    this.scene.add(this.tableTopMesh);

    // Subtle woven oatmeal-linen round coaster/placemat under the vase
    const linenTex = createLinenPlacematTextureSet(bouquetSeed);
    const linenMat = new THREE.MeshPhysicalMaterial({
      map: linenTex.map,
      bumpMap: linenTex.bumpMap,
      bumpScale: 0.012,
      alphaMap: linenTex.alphaMap,
      transparent: true,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.25,
      sheenColor: new THREE.Color('#fff9ee'),
      depthWrite: false,
    });
    this.linenCoasterMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 2.35), linenMat);
    this.linenCoasterMesh.rotation.x = -Math.PI / 2;
    this.linenCoasterMesh.position.y = 0.002;
    this.linenCoasterMesh.receiveShadow = true;
    this.scene.add(this.linenCoasterMesh);

    // Grounded soft contact shadow directly beneath the vase base
    this.shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 1.75),
      new THREE.MeshBasicMaterial({
        map: createSoftShadowTexture(),
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    );
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.004;
    this.scene.add(this.shadowDisc);

    // 3. Seamless Sunlit Home Plaster Room Backdrop (wraps 360° smoothly behind the table)
    const wallGeom = new THREE.CylinderGeometry(14.5, 14.5, 18, 48, 1, true);
    const wallMat = new THREE.MeshBasicMaterial({
      side: THREE.BackSide,
      fog: false,
    });
    this.roomWallMesh = new THREE.Mesh(wallGeom, wallMat);
    this.roomWallMesh.position.y = 5.2;
    this.scene.add(this.roomWallMesh);

    // 4. Floating Golden Sunbeam Dust Motes & Delicate Drifting Petals
    this.initDustMotes(bouquetSeed);
    this.initPetals(bouquetSeed);
    this.scene.add(this.moteGroup);
    this.scene.add(this.petalGroup);
  }

  private initDustMotes(seed: number): void {
    const rng = createRng('sunMotes', seed);
    const tex = createBokehTexture();
    const count = 22;

    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: '#fff6de',
        transparent: true,
        opacity: rngRange(rng, 0.25, 0.58),
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(mat);
      const baseX = rngRange(rng, -2.6, 2.8);
      const baseY = rngRange(rng, 0.55, 3.9);
      const baseZ = rngRange(rng, -1.8, 1.8);
      const size = rngRange(rng, 0.02, 0.048);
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
        opacity: rngRange(rng, 0.28, 0.52),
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

    // Update sunlit plaster room backdrop & matching atmospheric fog so far table edge blends softly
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
      ? new THREE.Color(mood.bgOuter)
      : new THREE.Color(mood.bgOuter).lerp(new THREE.Color('#eee5d8'), 0.45);
    this.scene.background = fogColor;
    this.scene.fog = new THREE.Fog(fogColor, 7.5, 16.5);

    // Adjust natural sunlight & home lighting feel per Mood (daylight vs golden hour vs cozy evening lamp)
    this.keyLight.color.set(mood.isDark ? '#ffdfa8' : mood.lightTint);
    this.rimLight.color.set(mood.rimTint);

    if (mood.isDark) {
      // Cozy evening home room with warm golden table lamp pooling over the oak table
      this.hemiLight.intensity = 0.45;
      this.hemiLight.groundColor.set('#4a3c30');
      this.keyLight.intensity = 1.65;
      this.windowSpot.color.set('#ffd996');
      this.windowSpot.intensity = 24;
      this.rimLight.intensity = 0.72;
      this.scene.environmentIntensity = 0.24;
    } else {
      // Bright airy natural daylight streaming through a home window with evocative warm-shadow contrast
      this.hemiLight.intensity = 0.72;
      this.hemiLight.groundColor.set('#c4a07d');
      this.keyLight.intensity = 1.78;
      this.windowSpot.color.set(mood.lightTint);
      this.windowSpot.intensity = 15;
      this.rimLight.intensity = 0.58;
      this.scene.environmentIntensity = 0.38;
    }

    // Subtle oak table tint shift so evening lamp feels warmer & daylight feels crisp
    const tableMat = this.tableTopMesh.material as THREE.MeshPhysicalMaterial;
    tableMat.color.set(mood.isDark ? '#a8927c' : '#ffffff');

    const linenMat = this.linenCoasterMesh.material as THREE.MeshPhysicalMaterial;
    linenMat.color.set(mood.isDark ? '#c4b6a4' : '#ffffff');

    this.dustMotes.forEach((m) => {
      m.sprite.material.color.set(mood.isDark ? '#ffe4a8' : '#fff8e2');
      m.sprite.material.opacity = mood.isDark ? 0.38 : 0.24;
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
