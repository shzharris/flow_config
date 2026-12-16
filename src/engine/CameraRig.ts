import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CameraPreset } from '../types/bouquet';

interface CameraTween {
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
  elapsed: number;
  duration: number;
}

const DEFAULT_TARGET = new THREE.Vector3(0, 1.85, 0);
const PRESET_VIEWS: Record<CameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  front: { pos: new THREE.Vector3(0, 2.35, 7.4), target: DEFAULT_TARGET.clone() },
  reset: { pos: new THREE.Vector3(0, 2.35, 7.4), target: DEFAULT_TARGET.clone() },
  angle45: { pos: new THREE.Vector3(4.9, 2.95, 5.4), target: DEFAULT_TARGET.clone() },
  top: { pos: new THREE.Vector3(0, 7.2, 1.6), target: new THREE.Vector3(0, 1.65, 0) },
};

export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera;
  public readonly controls: OrbitControls;
  private tween: CameraTween | null = null;
  private onUserInteract?: () => void;

  constructor(domElement: HTMLElement, aspect: number, onUserInteract?: () => void) {
    this.onUserInteract = onUserInteract;
    this.camera = new THREE.PerspectiveCamera(36, aspect, 0.1, 60);
    this.camera.position.copy(PRESET_VIEWS.front.pos);

    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.target.copy(PRESET_VIEWS.front.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.8;
    this.controls.maxDistance = 11.5;
    this.controls.minPolarAngle = 0.14;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.85;
    this.controls.autoRotate = false;
    this.controls.autoRotateSpeed = 1.1;

    this.controls.addEventListener('start', () => {
      this.tween = null;
      this.onUserInteract?.();
    });

    this.controls.update();
  }

  public setEnabled(enabled: boolean): void {
    this.controls.enabled = enabled;
  }

  public setAutoRotate(enabled: boolean): void {
    this.controls.autoRotate = enabled;
  }

  public getAutoRotate(): boolean {
    return this.controls.autoRotate;
  }

  public goToPreset(preset: CameraPreset): void {
    const view = PRESET_VIEWS[preset];
    this.tween = {
      startPos: this.camera.position.clone(),
      endPos: view.pos.clone(),
      startTarget: this.controls.target.clone(),
      endTarget: view.target.clone(),
      elapsed: 0,
      duration: 0.48,
    };
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = Math.max(0.1, width / Math.max(1, height));
    this.camera.updateProjectionMatrix();
  }

  public update(dt: number): void {
    if (this.tween) {
      this.tween.elapsed += dt;
      const t = Math.min(1, this.tween.elapsed / this.tween.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(this.tween.startPos, this.tween.endPos, ease);
      this.controls.target.lerpVectors(this.tween.startTarget, this.tween.endTarget, ease);
      if (t >= 1) {
        this.tween = null;
      }
    }
    this.controls.update();
  }

  public dispose(): void {
    this.controls.dispose();
  }
}
