import * as THREE from 'three';
import { MOOD_MAP } from '../data/catalog';
import { createRng, rngRange } from './procedural/prng';
import {
  createBokehTexture,
  createMoodBackgroundTexture,
  createSoftShadowTexture,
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

interface BokehOrb {
  sprite: THREE.Sprite;
  baseY: number;
  amp: number;
  freq: number;
  phase: number;
}

export class StageManager {
  private scene: THREE.Scene;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private shadowDisc: THREE.Mesh;
  private petals: FloatingPetal[] = [];
  private bokehOrbs: BokehOrb[] = [];
  private petalGroup = new THREE.Group();
  private bokehGroup = new THREE.Group();

  constructor(scene: THREE.Scene, bouquetSeed: number) {
    this.scene = scene;

    // 1. Soft watercolor-studio lighting
    this.hemiLight = new THREE.HemisphereLight('#fffaf7', '#f0dde4', 1.25);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#fff8f2', 1.25);
    this.keyLight.position.set(3.4, 6.2, 4.6);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1.0;
    this.keyLight.shadow.camera.far = 16;
    const d = 3.6;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.radius = 4;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#ffdbe9', 0.65);
    this.rimLight.position.set(-4.0, 3.8, -3.5);
    this.scene.add(this.rimLight);

    this.fillLight = new THREE.DirectionalLight('#ffffff', 0.42);
    this.fillLight.position.set(-2.6, 1.8, 3.4);
    this.scene.add(this.fillLight);

    // 2. Invisible shadow-catching stage floor + soft radial contact shadow disc
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.1 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    this.scene.add(floor);

    this.shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 2.3),
      new THREE.MeshBasicMaterial({
        map: createSoftShadowTexture(),
        transparent: true,
        depthWrite: false,
      })
    );
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.002;
    this.scene.add(this.shadowDisc);

    // 3. Soft pastel bokeh circles & gently falling petals (seeded)
    this.initBokeh(bouquetSeed);
    this.initPetals(bouquetSeed);
    this.scene.add(this.bokehGroup);
    this.scene.add(this.petalGroup);
  }

  private initBokeh(seed: number): void {
    const rng = createRng('stageBokeh', seed);
    const tex = createBokehTexture();
    const count = 9;

    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: '#fbd8e4',
        transparent: true,
        opacity: rngRange(rng, 0.22, 0.44),
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const angle = rngRange(rng, 0, Math.PI * 2);
      const dist = rngRange(rng, 2.8, 5.2);
      const baseY = rngRange(rng, 0.7, 3.8);
      const size = rngRange(rng, 0.75, 1.85);
      sprite.position.set(Math.cos(angle) * dist, baseY, Math.sin(angle) * dist - 1.2);
      sprite.scale.set(size, size, 1);
      this.bokehGroup.add(sprite);

      this.bokehOrbs.push({
        sprite,
        baseY,
        amp: rngRange(rng, 0.08, 0.22),
        freq: rngRange(rng, 0.28, 0.55),
        phase: rngRange(rng, 0, Math.PI * 2),
      });
    }
  }

  private initPetals(seed: number): void {
    const rng = createRng('stagePetals', seed);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(0.06, 0.03, 0.08, 0.11, 0, 0.16);
    shape.bezierCurveTo(-0.08, 0.11, -0.06, 0.03, 0, 0);
    const geom = new THREE.ShapeGeometry(shape, 8);

    const count = 14;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#f8b9cb',
        transparent: true,
        opacity: rngRange(rng, 0.35, 0.65),
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geom, mat);
      const baseX = rngRange(rng, -2.8, 2.8);
      const baseZ = rngRange(rng, -2.2, 1.8);
      mesh.position.set(baseX, rngRange(rng, 0.2, 4.6), baseZ);
      const s = rngRange(rng, 0.75, 1.35);
      mesh.scale.setScalar(s);
      this.petalGroup.add(mesh);

      this.petals.push({
        mesh,
        baseX,
        baseZ,
        fallSpeed: rngRange(rng, 0.12, 0.24),
        swayAmp: rngRange(rng, 0.16, 0.42),
        swayFreq: rngRange(rng, 0.55, 1.15),
        phase: rngRange(rng, 0, Math.PI * 2),
        spinX: rngRange(rng, 0.3, 0.9),
        spinY: rngRange(rng, 0.4, 1.1),
      });
    }
  }

  public applyMood(moodId: MoodId): void {
    const mood = MOOD_MAP[moodId];
    this.scene.background = createMoodBackgroundTexture(mood.bgInner, mood.bgOuter);

    this.keyLight.color.set(mood.lightTint);
    this.rimLight.color.set(mood.rimTint);
    this.hemiLight.intensity = mood.isDark ? 0.65 : 1.05;
    this.keyLight.intensity = mood.isDark ? 1.55 : 1.38;
    this.rimLight.intensity = mood.isDark ? 1.05 : 0.78;
    this.scene.environmentIntensity = mood.isDark ? 0.28 : 0.44;

    this.bokehOrbs.forEach((orb, idx) => {
      const col = mood.bokehColors[idx % mood.bokehColors.length];
      orb.sprite.material.color.set(col);
      orb.sprite.material.opacity = mood.isDark ? 0.24 : 0.36;
    });

    this.petals.forEach((p, idx) => {
      const col = mood.petalColors[idx % mood.petalColors.length];
      (p.mesh.material as THREE.MeshBasicMaterial).color.set(col);
    });
  }

  public update(elapsedSec: number, dt: number): void {
    for (const orb of this.bokehOrbs) {
      orb.sprite.position.y = orb.baseY + Math.sin(elapsedSec * orb.freq + orb.phase) * orb.amp;
    }

    for (const p of this.petals) {
      p.mesh.position.y -= p.fallSpeed * dt;
      if (p.mesh.position.y < 0.06) {
        p.mesh.position.y = 4.5;
      }
      p.mesh.position.x = p.baseX + Math.sin(elapsedSec * p.swayFreq + p.phase) * p.swayAmp;
      p.mesh.position.z = p.baseZ + Math.cos(elapsedSec * p.swayFreq * 0.7 + p.phase) * p.swayAmp * 0.5;
      p.mesh.rotation.x += p.spinX * dt;
      p.mesh.rotation.y += p.spinY * dt;
    }
  }
}
