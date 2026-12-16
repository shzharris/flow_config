import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ASSET_MAP, MOOD_MAP } from '../data/catalog';
import { CameraRig } from './CameraRig';
import { StageManager } from './StageManager';
import { StemController, type StemRenderEntry } from './StemController';
import { buildStemCurve, VASE_PROFILES } from './VaseConstraint';
import { createFlowerHead } from './procedural/flowers';
import { buildGreenFoliageAlongStem, buildStemTubeAndLeaves } from './procedural/greens';
import { createVaseMesh } from './procedural/vases';
import type {
  BouquetState,
  CameraPreset,
  FlowerAssetId,
  GreenAssetId,
  MoodId,
  StemInstance,
  StemPose,
  VaseId,
} from '../types/bouquet';

interface ManagedStem extends StemRenderEntry {
  signature: string;
  phase: number;
  spawnAnim: number; // 0 -> 1 spring-in progress
  bounceX: number;
  bounceZ: number;
  bounceVelX: number;
  bounceVelZ: number;
  swayPivot: THREE.Group;
}

export interface BouquetEngineCallbacks {
  onSelectStem: (id: string | null) => void;
  onBeginDrag: (stemId: string) => void;
  onDragPose: (stemId: string, desired: StemPose, resolved: StemPose) => void;
  onEndDrag: (stemId: string) => void;
  onAutoRotateChange: (enabled: boolean) => void;
  onFirstUserGesture: () => void;
}

function stemSignature(s: StemInstance, vaseId: VaseId): string {
  const r = s.resolved;
  return [
    vaseId,
    s.assetId,
    s.seed,
    r.anchorR.toFixed(4),
    r.anchorTheta.toFixed(4),
    r.height.toFixed(4),
    r.tilt.toFixed(4),
    r.azimuth.toFixed(4),
    r.bend.toFixed(4),
    r.roll.toFixed(4),
    r.colorShift,
  ].join('|');
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        // Keep shared cached CanvasTextures alive; dispose material instances cleanly
        m.dispose();
      }
    }
  });
}

export class BouquetEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private cameraRig: CameraRig;
  private stage: StageManager;
  private stemController: StemController;
  private callbacks: BouquetEngineCallbacks;

  private vaseGroup = new THREE.Group();
  private stemsGroup = new THREE.Group();
  private selectionRing: THREE.Mesh;

  private currentState: BouquetState | null = null;
  private currentVaseKey = '';
  private currentMoodId: MoodId | null = null;
  private managedStems = new Map<string, ManagedStem>();

  private resizeObserver: ResizeObserver;
  private envRT: THREE.WebGLRenderTarget;
  private rafId = 0;
  private clock = new THREE.Clock();
  private disposed = false;

  constructor(container: HTMLElement, callbacks: BouquetEngineCallbacks, initialSeed = 42) {
    this.container = container;
    this.callbacks = callbacks;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Soft studio PMREM environment gives physical petals, waxy leaves, ceramic & glass natural light roll-off
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.42;
    roomEnv.dispose();
    pmrem.dispose();

    this.stage = new StageManager(this.scene, initialSeed);
    // Seat vase gently into the depressed center of the soft quilted cushion (-5mm) for zero floating gap
    this.vaseGroup.position.y = -0.005;
    this.scene.add(this.vaseGroup);
    this.scene.add(this.stemsGroup);

    // Subtle pastel selection halo around the active stem's bloom head
    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.37, 40),
      new THREE.MeshBasicMaterial({
        color: '#df5585',
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthTest: false,
      })
    );
    this.selectionRing.renderOrder = 10;
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    this.cameraRig = new CameraRig(this.renderer.domElement, width / height, () => {
      if (this.cameraRig.getAutoRotate()) {
        this.cameraRig.setAutoRotate(false);
        this.callbacks.onAutoRotateChange(false);
      }
    });

    this.stemController = new StemController(this.renderer.domElement, this.cameraRig.camera, {
      getSelectedStemId: () => this.currentState?.selectedStemId ?? null,
      getStemById: (id) => this.currentState?.stems.find((s) => s.id === id),
      getCurrentVaseId: () => this.currentState?.vaseId ?? 'pink-bulbous',
      getStemEntries: () => this.managedStems,
      setOrbitEnabled: (enabled) => this.cameraRig.setEnabled(enabled),
      onSelectStem: (id) => this.callbacks.onSelectStem(id),
      onBeginDrag: (id) => this.callbacks.onBeginDrag(id),
      onDragPose: (id, d, r) => this.callbacks.onDragPose(id, d, r),
      onEndDrag: (id) => {
        this.nudgeStem(id, 1.0);
        this.callbacks.onEndDrag(id);
      },
      onFirstUserGesture: () => this.callbacks.onFirstUserGesture(),
    });

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.animate();
  }

  public syncState(state: BouquetState): void {
    this.currentState = state;

    // 1. Mood background & lighting
    if (this.currentMoodId !== state.moodId) {
      this.currentMoodId = state.moodId;
      this.stage.applyMood(state.moodId);
    }

    // 2. Vase mesh
    const vaseKey = `${state.vaseId}:${state.bouquetSeed}`;
    if (this.currentVaseKey !== vaseKey) {
      this.currentVaseKey = vaseKey;
      while (this.vaseGroup.children.length > 0) {
        const child = this.vaseGroup.children[0];
        this.vaseGroup.remove(child);
        disposeObjectTree(child);
      }
      const vaseMesh = createVaseMesh(state.vaseId, state.bouquetSeed);
      this.vaseGroup.add(vaseMesh);
    }

    // 3. Diff stems
    const activeIds = new Set(state.stems.map((s) => s.id));
    for (const [id, managed] of this.managedStems.entries()) {
      if (!activeIds.has(id)) {
        this.stemsGroup.remove(managed.rootGroup);
        disposeObjectTree(managed.rootGroup);
        this.managedStems.delete(id);
      }
    }

    const vase = VASE_PROFILES[state.vaseId];
    for (const stem of state.stems) {
      const sig = stemSignature(stem, state.vaseId);
      const existing = this.managedStems.get(stem.id);
      if (existing && existing.signature === sig) {
        continue;
      }

      const isBrandNew = !existing;
      if (existing) {
        this.stemsGroup.remove(existing.rootGroup);
        disposeObjectTree(existing.rootGroup);
      }

      const built = this.buildStemObject(stem, vase, isBrandNew);
      built.signature = sig;
      if (existing) {
        built.bounceX = existing.bounceX;
        built.bounceZ = existing.bounceZ;
        built.bounceVelX = existing.bounceVelX;
        built.bounceVelZ = existing.bounceVelZ;
      }
      this.stemsGroup.add(built.rootGroup);
      this.managedStems.set(stem.id, built);
      if (isBrandNew) {
        this.nudgeStem(stem.id, 0.85);
      }
    }

    // 4. Update selection halo immediately
    this.updateSelectionRing();
  }

  private buildStemObject(
    stem: StemInstance,
    vase: (typeof VASE_PROFILES)[VaseId],
    animateSpawn: boolean
  ): ManagedStem {
    const asset = ASSET_MAP[stem.assetId];
    const curveRes = buildStemCurve(stem.resolved, stem.assetId, vase);

    // Outer root positioned at pivot so gentle wind sway bends cleanly around the vase mouth/kenzan!
    const rootGroup = new THREE.Group();
    rootGroup.position.copy(curveRes.pivot);
    rootGroup.userData.stemId = stem.id;

    const swayPivot = new THREE.Group();
    swayPivot.userData.stemId = stem.id;
    rootGroup.add(swayPivot);

    // Inner offset brings world-space curve coordinates back into pivot-local space
    const localWrapper = new THREE.Group();
    localWrapper.position.copy(curveRes.pivot).negate();
    localWrapper.userData.stemId = stem.id;
    swayPivot.add(localWrapper);

    // Stem tube + optional flower stem leaves
    const stemTube = buildStemTubeAndLeaves(stem.assetId, curveRes, stem.seed);
    stemTube.userData.stemId = stem.id;
    localWrapper.add(stemTube);

    let headWorldPos = curveRes.headPosition.clone();

    if (asset.category === 'flower') {
      const headMount = new THREE.Group();
      headMount.position.copy(curveRes.headPosition);
      headMount.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), curveRes.headTangent);
      headMount.rotateY(stem.resolved.roll);
      headMount.userData.stemId = stem.id;
      headMount.userData.isHeadGroup = true;

      const headGroup = createFlowerHead(
        stem.assetId as FlowerAssetId,
        stem.resolved.colorShift,
        stem.seed
      );
      headGroup.userData.stemId = stem.id;
      headGroup.userData.isHeadGroup = true;
      headMount.add(headGroup);
      localWrapper.add(headMount);
    } else {
      const foliage = buildGreenFoliageAlongStem(
        stem.assetId as GreenAssetId,
        stem.resolved.colorShift,
        curveRes,
        stem.seed,
        stem.resolved.roll
      );
      foliage.userData.stemId = stem.id;
      foliage.userData.isHeadGroup = true;
      localWrapper.add(foliage);
      headWorldPos = curveRes.curve.getPoint(0.88);
    }

    return {
      stemId: stem.id,
      rootGroup,
      swayPivot,
      headWorldPos,
      pivotPos: curveRes.pivot.clone(),
      pickTargets: [rootGroup],
      signature: '',
      phase: (stem.seed / 255) * Math.PI * 2,
      spawnAnim: animateSpawn ? 0 : 1,
      bounceX: 0,
      bounceZ: 0,
      bounceVelX: 0,
      bounceVelZ: 0,
    };
  }

  /**
   * Imparts a gentle damped elastic wobble to a released/placed stem and a subtle
   * sympathetic ripple to neighboring stems for tactile botanical responsiveness.
   */
  public nudgeStem(stemId: string, strength = 1.0): void {
    const target = this.managedStems.get(stemId);
    if (!target) return;
    const angle = target.phase * 1.7;
    target.bounceVelX += Math.cos(angle) * 0.65 * strength;
    target.bounceVelZ += Math.sin(angle) * 0.65 * strength;

    for (const [id, other] of this.managedStems.entries()) {
      if (id === stemId) continue;
      const dist = other.headWorldPos.distanceTo(target.headWorldPos);
      if (dist < 1.35) {
        const falloff = (1 - dist / 1.35) * 0.24 * strength;
        other.bounceVelX += Math.cos(other.phase) * falloff;
        other.bounceVelZ += Math.sin(other.phase) * falloff;
      }
    }
  }

  private updateSelectionRing(): void {
    const selectedId = this.currentState?.selectedStemId;
    if (!selectedId) {
      this.selectionRing.visible = false;
      return;
    }
    const managed = this.managedStems.get(selectedId);
    const stem = this.currentState?.stems.find((s) => s.id === selectedId);
    if (!managed || !stem) {
      this.selectionRing.visible = false;
      return;
    }
    const asset = ASSET_MAP[stem.assetId];
    this.selectionRing.visible = true;
    this.selectionRing.position.copy(managed.headWorldPos);
    const s = Math.max(0.75, asset.headRadius / 0.34);
    this.selectionRing.scale.setScalar(s);
    this.selectionRing.quaternion.copy(this.cameraRig.camera.quaternion);
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.cameraRig.goToPreset(preset);
  }

  public setAutoRotate(enabled: boolean): void {
    this.cameraRig.setAutoRotate(enabled);
  }

  public projectDropToVase(
    clientX: number,
    clientY: number
  ): { anchorR: number; anchorTheta: number; azimuth: number } | null {
    if (!this.currentState) return null;
    return this.stemController.projectDropToVase(clientX, clientY, this.currentState.vaseId);
  }

  public setInteractive(enabled: boolean): void {
    this.stemController.setPickingEnabled(enabled);
  }

  /**
   * Safe high-resolution synchronous frame capture (PRD §5.2):
   * Caps maximum edge to 2048px (never blindly multiplying mobile DPR) and reads back
   * immediately after a synchronous render() to guarantee zero black frames or context loss.
   */
  public async captureExportImage(
    mode: 'pure' | 'framed'
  ): Promise<{ blob: Blob; dataUrl: string }> {
    const prevW = Math.max(1, this.container.clientWidth);
    const prevH = Math.max(1, this.container.clientHeight);
    const prevPixelRatio = this.renderer.getPixelRatio();
    const prevRingVisible = this.selectionRing.visible;

    // Determine safe capped resolution (max edge 2048px)
    const maxEdge = 2048;
    const aspect = prevW / prevH;
    let targetW: number;
    let targetH: number;
    if (aspect >= 1) {
      targetW = Math.min(maxEdge, Math.max(1200, Math.round(prevW * 2)));
      targetH = Math.round(targetW / aspect);
    } else {
      targetH = Math.min(maxEdge, Math.max(1200, Math.round(prevH * 2)));
      targetW = Math.round(targetH * aspect);
    }

    this.selectionRing.visible = false;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(targetW, targetH, false);
    this.cameraRig.resize(targetW, targetH);
    this.renderer.render(this.scene, this.cameraRig.camera);

    const outCanvas = document.createElement('canvas');
    const ctx = outCanvas.getContext('2d')!;

    if (mode === 'pure') {
      outCanvas.width = targetW;
      outCanvas.height = targetH;
      ctx.drawImage(this.renderer.domElement, 0, 0, targetW, targetH);
    } else {
      // Art Frame Edition: soft museum watercolor paper mat + subtle Mood palette swatches (zero user text!)
      const padSide = Math.round(Math.min(targetW, targetH) * 0.065);
      const padTop = padSide;
      const padBottom = Math.round(padSide * 2.15);
      outCanvas.width = targetW + padSide * 2;
      outCanvas.height = targetH + padTop + padBottom;

      const mood = MOOD_MAP[this.currentState?.moodId ?? 'blush-pink'];

      // Paper mat background
      ctx.fillStyle = mood.isDark ? '#1a233d' : '#fffdf9';
      ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);

      // Subtle inner hairline mat border
      ctx.strokeStyle = mood.isDark ? 'rgba(255,255,255,0.16)' : 'rgba(185,140,160,0.28)';
      ctx.lineWidth = Math.max(2, Math.round(padSide * 0.04));
      ctx.strokeRect(padSide - 4, padTop - 4, targetW + 8, targetH + 8);

      // Draw 3D bouquet artwork
      ctx.drawImage(this.renderer.domElement, padSide, padTop, targetW, targetH);

      // Decorative Mood color palette dots along bottom center
      const swatches = [mood.swatch, ...mood.petalColors.slice(0, 3)];
      const dotR = Math.max(8, Math.round(padSide * 0.17));
      const gap = dotR * 3.1;
      const totalSpan = (swatches.length - 1) * gap;
      const startX = outCanvas.width * 0.5 - totalSpan * 0.5;
      const centerY = padTop + targetH + padBottom * 0.52;

      swatches.forEach((hex, idx) => {
        ctx.beginPath();
        ctx.arc(startX + idx * gap, centerY, dotR, 0, Math.PI * 2);
        ctx.fillStyle = hex;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = mood.isDark ? 'rgba(255,255,255,0.25)' : 'rgba(140,100,118,0.22)';
        ctx.stroke();
      });
    }

    // Restore live viewport immediately
    this.renderer.setPixelRatio(prevPixelRatio);
    this.renderer.setSize(prevW, prevH, false);
    this.cameraRig.resize(prevW, prevH);
    this.selectionRing.visible = prevRingVisible;
    this.renderer.render(this.scene, this.cameraRig.camera);

    const dataUrl = outCanvas.toDataURL('image/png');
    const blob = await new Promise<Blob>((resolve, reject) => {
      outCanvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode PNG'))),
        'image/png'
      );
    });

    return { blob, dataUrl };
  }

  /**
   * Generates a lightweight 240x240 WebP/JPEG thumbnail Blob for IndexedDB gallery storage.
   */
  public async captureThumbnailBlob(size = 240): Promise<Blob> {
    const prevRingVisible = this.selectionRing.visible;
    this.selectionRing.visible = false;
    this.renderer.render(this.scene, this.cameraRig.camera);

    const src = this.renderer.domElement;
    const minSide = Math.min(src.width, src.height);
    const sx = Math.round((src.width - minSide) * 0.5);
    const sy = Math.round((src.height - minSide) * 0.5);

    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = size;
    thumbCanvas.height = size;
    const ctx = thumbCanvas.getContext('2d')!;
    ctx.drawImage(src, sx, sy, minSide, minSide, 0, 0, size, size);

    this.selectionRing.visible = prevRingVisible;

    return new Promise<Blob>((resolve, reject) => {
      thumbCanvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            thumbCanvas.toBlob(
              (fallback) => (fallback ? resolve(fallback) : reject(new Error('Thumbnail failed'))),
              'image/jpeg',
              0.75
            );
          }
        },
        'image/webp',
        0.78
      );
    });
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height);
    this.cameraRig.resize(width, height);
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    this.cameraRig.update(dt);
    this.stage.update(elapsed, dt);

    // Gentle botanical breeze sway & spring-in spawn animation
    for (const managed of this.managedStems.values()) {
      if (managed.spawnAnim < 1) {
        managed.spawnAnim = Math.min(1, managed.spawnAnim + dt * 4.2);
        const t = managed.spawnAnim;
        // Soft overshoot spring curve
        const spring = 1 - Math.exp(-6.5 * t) * Math.cos(t * Math.PI * 2.2);
        managed.swayPivot.scale.setScalar(Math.max(0.01, spring));
      } else {
        managed.swayPivot.scale.setScalar(1);
      }

      // Damped harmonic spring settlement on released/nudged stems
      const stiffness = 62;
      const damping = 7.5;
      managed.bounceVelX += (-stiffness * managed.bounceX - damping * managed.bounceVelX) * dt;
      managed.bounceVelZ += (-stiffness * managed.bounceZ - damping * managed.bounceVelZ) * dt;
      managed.bounceX += managed.bounceVelX * dt;
      managed.bounceZ += managed.bounceVelZ * dt;

      const swayX = Math.sin(elapsed * 1.15 + managed.phase) * 0.018 + managed.bounceX;
      const swayZ = Math.cos(elapsed * 0.92 + managed.phase * 1.3) * 0.015 + managed.bounceZ;
      managed.swayPivot.rotation.set(swayX, 0, swayZ);
    }

    if (this.selectionRing.visible) {
      this.updateSelectionRing();
      const pulse = 1 + Math.sin(elapsed * 4.2) * 0.06;
      this.selectionRing.scale.multiplyScalar(pulse);
    }

    this.renderer.render(this.scene, this.cameraRig.camera);
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.stemController.dispose();
    this.cameraRig.dispose();

    for (const managed of this.managedStems.values()) {
      disposeObjectTree(managed.rootGroup);
    }
    this.managedStems.clear();
    disposeObjectTree(this.vaseGroup);
    this.envRT.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
