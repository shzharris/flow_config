import * as THREE from 'three';
import { solveHeadDragPose, VASE_PROFILES, wrapAngle } from './VaseConstraint';
import type { StemInstance, StemPose, VaseId } from '../types/bouquet';

const CLICK_THRESHOLD_PX = 6;

export interface StemRenderEntry {
  stemId: string;
  rootGroup: THREE.Group;
  headWorldPos: THREE.Vector3;
  pivotPos: THREE.Vector3;
  pickTargets: THREE.Object3D[];
}

export interface StemControllerCallbacks {
  getSelectedStemId: () => string | null;
  getStemById: (id: string) => StemInstance | undefined;
  getCurrentVaseId: () => VaseId;
  getStemEntries: () => ReadonlyMap<string, StemRenderEntry>;
  setOrbitEnabled: (enabled: boolean) => void;
  onSelectStem: (id: string | null) => void;
  onBeginDrag: (stemId: string) => void;
  onDragPose: (stemId: string, desired: StemPose, resolved: StemPose) => void;
  onEndDrag: (stemId: string) => void;
  onFirstUserGesture: () => void;
}

/**
 * Decoupled 3D picking & flower-head drag controller:
 * - Click threshold (< 6px) separates click-selection from camera orbiting.
 * - ONLY dragging the currently selected stem's bloom head hotspot enters pose-drag mode
 *   and locks OrbitControls; dragging unselected blooms or empty space orbits 360° smoothly.
 */
export class StemController {
  private dom: HTMLElement;
  private camera: THREE.PerspectiveCamera;
  private cb: StemControllerCallbacks;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private dragPlane = new THREE.Plane();
  private planeHit = new THREE.Vector3();

  private activePointerId: number | null = null;
  private downX = 0;
  private downY = 0;
  private movedBeyondClick = false;
  private draggingStemId: string | null = null;
  private downHitStemId: string | null = null;
  private pickingEnabled = true;

  public setPickingEnabled(enabled: boolean): void {
    this.pickingEnabled = enabled;
    if (!enabled && this.draggingStemId) {
      this.draggingStemId = null;
      this.activePointerId = null;
      this.cb.setOrbitEnabled(true);
      this.dom.style.cursor = 'default';
    }
  }

  constructor(
    dom: HTMLElement,
    camera: THREE.PerspectiveCamera,
    callbacks: StemControllerCallbacks
  ) {
    this.dom = dom;
    this.camera = camera;
    this.cb = callbacks;

    this.dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  private updateNdc(clientX: number, clientY: number): void {
    const rect = this.dom.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  private raycastStems(clientX: number, clientY: number): {
    stemId: string | null;
    isHeadHit: boolean;
  } {
    this.updateNdc(clientX, clientY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const targets: THREE.Object3D[] = [];
    for (const entry of this.cb.getStemEntries().values()) {
      targets.push(...entry.pickTargets);
    }

    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length === 0) {
      return { stemId: null, isHeadHit: false };
    }

    // Prioritize hitting the currently selected stem's head hotspot so dragging feels super responsive
    const selectedId = this.cb.getSelectedStemId();
    if (selectedId) {
      for (const h of hits) {
        const sid = this.findStemId(h.object);
        if (sid === selectedId && this.isHeadObject(h.object)) {
          return { stemId: selectedId, isHeadHit: true };
        }
      }
    }

    const first = hits[0];
    return {
      stemId: this.findStemId(first.object),
      isHeadHit: this.isHeadObject(first.object),
    };
  }

  private findStemId(obj: THREE.Object3D | null): string | null {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (typeof cur.userData.stemId === 'string') {
        return cur.userData.stemId;
      }
      cur = cur.parent;
    }
    return null;
  }

  private isHeadObject(obj: THREE.Object3D | null): boolean {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.userData.isHeadHitbox || cur.userData.isHeadGroup) {
        return true;
      }
      cur = cur.parent;
    }
    return false;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.cb.onFirstUserGesture();
    if (!this.pickingEnabled) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (this.activePointerId !== null) return;

    this.activePointerId = e.pointerId;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.movedBeyondClick = false;
    this.draggingStemId = null;

    const hit = this.raycastStems(e.clientX, e.clientY);
    this.downHitStemId = hit.stemId;

    const selectedId = this.cb.getSelectedStemId();
    // PRD §3.3: ONLY pressing on the ALREADY SELECTED stem's bloom head enters head-drag pose mode!
    if (selectedId && hit.stemId === selectedId && hit.isHeadHit) {
      const entry = this.cb.getStemEntries().get(selectedId);
      if (entry) {
        this.draggingStemId = selectedId;
        const camDir = new THREE.Vector3();
        this.camera.getWorldDirection(camDir);
        this.dragPlane.setFromNormalAndCoplanarPoint(camDir, entry.headWorldPos);
        this.cb.setOrbitEnabled(false);
        this.cb.onBeginDrag(selectedId);
        this.dom.style.cursor = 'grabbing';
        try {
          this.dom.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture unavailable
        }
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.pickingEnabled) return;
    // Hover cursor feedback on desktop when idle
    if (this.activePointerId === null) {
      if (e.pointerType === 'mouse' && e.target === this.dom) {
        const hit = this.raycastStems(e.clientX, e.clientY);
        const selectedId = this.cb.getSelectedStemId();
        if (selectedId && hit.stemId === selectedId && hit.isHeadHit) {
          this.dom.style.cursor = 'grab';
        } else if (hit.stemId) {
          this.dom.style.cursor = 'pointer';
        } else {
          this.dom.style.cursor = 'default';
        }
      }
      return;
    }

    if (e.pointerId !== this.activePointerId) return;

    const dist = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);
    if (dist >= CLICK_THRESHOLD_PX) {
      this.movedBeyondClick = true;
    }

    if (this.draggingStemId) {
      this.updateNdc(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.planeHit)) {
        const stem = this.cb.getStemById(this.draggingStemId);
        if (stem) {
          const vase = VASE_PROFILES[this.cb.getCurrentVaseId()];
          const solved = solveHeadDragPose(
            stem.desired,
            stem.resolved,
            this.planeHit,
            stem.assetId,
            vase
          );
          this.cb.onDragPose(this.draggingStemId, solved.desired, solved.resolved);
        }
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.activePointerId) return;

    const wasDragging = this.draggingStemId;
    const wasClick = !this.movedBeyondClick;
    const hitId = this.downHitStemId;

    this.activePointerId = null;
    this.draggingStemId = null;
    this.downHitStemId = null;
    this.dom.style.cursor = 'default';

    if (wasDragging) {
      this.cb.setOrbitEnabled(true);
      this.cb.onEndDrag(wasDragging);
      try {
        this.dom.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      return;
    }

    // Short tap/click (< 6px movement): select stem or deselect on empty canvas
    if (wasClick) {
      this.cb.onSelectStem(hitId);
    }
  };

  /**
   * Projects a desktop drag-drop point onto the current vase's mouth plane to place a stem right where dropped.
   */
  public projectDropToVase(
    clientX: number,
    clientY: number,
    vaseId: VaseId
  ): { anchorR: number; anchorTheta: number; azimuth: number } | null {
    const rect = this.dom.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    this.updateNdc(clientX, clientY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const vase = VASE_PROFILES[vaseId];
    const mouthPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(vase.neckY + 0.6));
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(mouthPlane, hit)) {
      return null;
    }

    const r = Math.hypot(hit.x, hit.z);
    const angle = wrapAngle(Math.atan2(hit.z, hit.x));
    const normalizedR = Math.min(0.88, Math.max(0.15, r / 1.4));
    return {
      anchorR: normalizedR,
      anchorTheta: angle,
      azimuth: angle,
    };
  }

  public dispose(): void {
    this.dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
  }
}
