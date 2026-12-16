import * as THREE from 'three';
import { ASSET_MAP } from '../data/catalog';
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
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.stage = new StageManager(this.scene, initialSeed);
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
      onEndDrag: (id) => this.callbacks.onEndDrag(id),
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
      this.stemsGroup.add(built.rootGroup);
      this.managedStems.set(stem.id, built);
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
    };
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

      const swayX = Math.sin(elapsed * 1.15 + managed.phase) * 0.018;
      const swayZ = Math.cos(elapsed * 0.92 + managed.phase * 1.3) * 0.015;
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

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
