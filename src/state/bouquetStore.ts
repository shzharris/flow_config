import { ASSET_MAP, MAX_STEMS } from '../data/catalog';
import {
  createInitialStemPose,
  resolveBouquetStems,
  resolveStemPose,
  VASE_PROFILES,
  wrapAngle,
} from '../engine/VaseConstraint';
import { hashSeed } from '../engine/procedural/prng';
import type {
  AssetId,
  BouquetSnapshot,
  BouquetState,
  MoodId,
  StemInstance,
  StemPose,
  VaseId,
} from '../types/bouquet';

const DRAFT_KEY = 'petalcraft_autosave_draft_v1';
const MAX_HISTORY = 50;

let stemCounter = 1;
function nextStemId(): string {
  stemCounter += 1;
  return `stem_${stemCounter}`;
}

function cloneSnapshot(snap: BouquetSnapshot): BouquetSnapshot {
  return {
    vaseId: snap.vaseId,
    moodId: snap.moodId,
    bouquetSeed: snap.bouquetSeed,
    stems: snap.stems.map((s) => ({
      ...s,
      desired: { ...s.desired },
      resolved: { ...s.resolved },
    })),
  };
}

/**
 * Curated initial bouquet reminiscent of the reference image
 * (pink bulbous vase + eucalyptus + daisy + peony + peach ranunculus).
 */
export function createStarterSnapshot(): BouquetSnapshot {
  const vaseId: VaseId = 'pink-bulbous';
  const vase = VASE_PROFILES[vaseId];

  const defs: Array<{ assetId: AssetId; seed: number; desired: StemPose }> = [
    {
      assetId: 'daisy',
      seed: 41,
      desired: {
        anchorR: 0.22,
        anchorTheta: 1.5,
        height: 1.82,
        tilt: 0.08,
        azimuth: 1.45,
        bend: 0.14,
        roll: 0.05,
        colorShift: 0,
      },
    },
    {
      assetId: 'peony',
      seed: 73,
      desired: {
        anchorR: 0.54,
        anchorTheta: 3.05,
        height: 1.42,
        tilt: 0.42,
        azimuth: 2.95,
        bend: 0.22,
        roll: 0.25,
        colorShift: 0,
      },
    },
    {
      assetId: 'ranunculus',
      seed: 109,
      desired: {
        anchorR: 0.56,
        anchorTheta: 0.15,
        height: 1.46,
        tilt: 0.44,
        azimuth: 0.18,
        bend: 0.22,
        roll: 6.02,
        colorShift: 0,
      },
    },
    {
      assetId: 'eucalyptus',
      seed: 19,
      desired: {
        anchorR: 0.72,
        anchorTheta: 3.35,
        height: 1.82,
        tilt: 0.62,
        azimuth: 3.2,
        bend: 0.34,
        roll: 0.4,
        colorShift: 0,
      },
    },
    {
      assetId: 'eucalyptus',
      seed: 88,
      desired: {
        anchorR: 0.72,
        anchorTheta: 6.05,
        height: 1.85,
        tilt: 0.65,
        azimuth: 6.1,
        bend: 0.38,
        roll: 1.8,
        colorShift: 0,
      },
    },
    {
      assetId: 'eucalyptus',
      seed: 152,
      desired: {
        anchorR: 0.46,
        anchorTheta: 4.7,
        height: 1.65,
        tilt: 0.28,
        azimuth: 4.7,
        bend: 0.2,
        roll: 3.1,
        colorShift: 0,
      },
    },
  ];

  const stems = resolveBouquetStems(
    defs.map((d) => ({
      id: nextStemId(),
      assetId: d.assetId,
      seed: d.seed,
      desired: { ...d.desired },
      resolved: resolveStemPose(d.desired, d.assetId, vase),
    })),
    vase
  );

  return {
    vaseId,
    moodId: 'blush-pink',
    bouquetSeed: 42,
    stems,
  };
}

export function loadDraftOrStarter(): BouquetSnapshot {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return createStarterSnapshot();
    const parsed = JSON.parse(raw) as Partial<BouquetSnapshot>;
    const vaseId: VaseId =
      parsed.vaseId && parsed.vaseId in VASE_PROFILES ? parsed.vaseId : 'pink-bulbous';
    const vase = VASE_PROFILES[vaseId];
    const moodId: MoodId = parsed.moodId ?? 'blush-pink';
    const bouquetSeed =
      typeof parsed.bouquetSeed === 'number' && Number.isFinite(parsed.bouquetSeed)
        ? Math.floor(parsed.bouquetSeed) & 255
        : 42;

    const rawStems = Array.isArray(parsed.stems) ? parsed.stems.slice(0, MAX_STEMS) : [];
    const stems: StemInstance[] = [];
    for (const s of rawStems) {
      if (!s || !(s.assetId in ASSET_MAP) || !s.desired) continue;
      const desired: StemPose = { ...s.desired };
      stems.push({
        id: nextStemId(),
        assetId: s.assetId,
        seed: typeof s.seed === 'number' ? Math.floor(s.seed) & 255 : 17,
        desired,
        resolved: resolveStemPose(desired, s.assetId, vase),
      });
    }
    return { vaseId, moodId, bouquetSeed, stems: resolveBouquetStems(stems, vase) };
  } catch {
    return createStarterSnapshot();
  }
}

type Listener = (state: BouquetState) => void;

export class BouquetStore {
  private state: BouquetState;
  private undoStack: BouquetSnapshot[] = [];
  private redoStack: BouquetSnapshot[] = [];
  private listeners = new Set<Listener>();
  private draftTimer: number | null = null;
  private dragStartSnapshot: BouquetSnapshot | null = null;

  constructor(initial?: BouquetSnapshot) {
    const base = initial ?? loadDraftOrStarter();
    this.state = {
      ...cloneSnapshot(base),
      selectedStemId: null,
    };
  }

  public getState(): BouquetState {
    return this.state;
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(saveDraft = true): void {
    for (const fn of this.listeners) {
      fn(this.state);
    }
    if (saveDraft) {
      this.scheduleDraftSave();
    }
  }

  private scheduleDraftSave(): void {
    if (this.draftTimer !== null) {
      window.clearTimeout(this.draftTimer);
    }
    this.draftTimer = window.setTimeout(() => {
      try {
        const snap = this.getSnapshot();
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify(snap));
      } catch {
        // Ignore Safari private mode or storage quota issues gracefully
      }
      this.draftTimer = null;
    }, 350);
  }

  private getSnapshot(): BouquetSnapshot {
    return cloneSnapshot({
      vaseId: this.state.vaseId,
      moodId: this.state.moodId,
      bouquetSeed: this.state.bouquetSeed,
      stems: this.state.stems,
    });
  }

  private pushUndo(snapshot?: BouquetSnapshot): void {
    this.undoStack.push(snapshot ? cloneSnapshot(snapshot) : this.getSnapshot());
    if (this.undoStack.length > MAX_HISTORY) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  public selectStem(id: string | null): void {
    if (this.state.selectedStemId === id) return;
    this.state = { ...this.state, selectedStemId: id };
    this.emit(false);
  }

  public addStem(assetId: AssetId, customTarget?: { anchorR: number; anchorTheta: number; azimuth: number }): StemInstance | null {
    if (this.state.stems.length >= MAX_STEMS) {
      return null;
    }
    this.pushUndo();
    const vase = VASE_PROFILES[this.state.vaseId];
    const seed = hashSeed(this.state.bouquetSeed, assetId, this.state.stems.length, stemCounter) & 255;
    let desired = createInitialStemPose(assetId, this.state.stems, vase, seed);
    if (customTarget) {
      desired = {
        ...desired,
        anchorR: customTarget.anchorR,
        anchorTheta: customTarget.anchorTheta,
        azimuth: customTarget.azimuth,
      };
    }
    const resolved = resolveStemPose(desired, assetId, vase);
    const stem: StemInstance = {
      id: nextStemId(),
      assetId,
      seed,
      desired,
      resolved,
    };
    const nextStems = resolveBouquetStems([...this.state.stems, stem], vase, stem.id);
    this.state = {
      ...this.state,
      stems: nextStems,
      selectedStemId: stem.id,
    };
    this.emit(true);
    return nextStems[nextStems.length - 1];
  }

  /**
   * Non-destructive vase switch: preserves every stem's `desired` pose and re-resolves `resolved`
   * against the new vase profile AND bloom-vs-bloom collision separation!
   */
  public setVase(vaseId: VaseId): void {
    if (this.state.vaseId === vaseId) return;
    this.pushUndo();
    const vase = VASE_PROFILES[vaseId];
    const nextStems = resolveBouquetStems(this.state.stems, vase);
    this.state = {
      ...this.state,
      vaseId,
      stems: nextStems,
    };
    this.emit(true);
  }

  public setMood(moodId: MoodId): void {
    if (this.state.moodId === moodId) return;
    this.pushUndo();
    this.state = { ...this.state, moodId };
    this.emit(true);
  }

  public beginContinuousEdit(): void {
    if (!this.dragStartSnapshot) {
      this.dragStartSnapshot = this.getSnapshot();
    }
  }

  public commitContinuousEdit(): void {
    if (this.dragStartSnapshot) {
      this.pushUndo(this.dragStartSnapshot);
      this.dragStartSnapshot = null;
      this.emit(true);
    }
  }

  public updateStemPose(
    stemId: string,
    patch: Partial<StemPose>,
    recordUndo = true
  ): void {
    const idx = this.state.stems.findIndex((s) => s.id === stemId);
    if (idx === -1) return;
    if (recordUndo && !this.dragStartSnapshot) {
      this.pushUndo();
    }
    const vase = VASE_PROFILES[this.state.vaseId];
    const target = this.state.stems[idx];
    // When user actively edits a stem in the current vase, sync desired from current resolved + patch
    const nextDesired: StemPose = {
      ...target.resolved,
      ...patch,
    };
    const nextResolved = resolveStemPose(nextDesired, target.assetId, vase);
    const updatedStems = [...this.state.stems];
    updatedStems[idx] = {
      ...target,
      desired: nextDesired,
      resolved: nextResolved,
    };
    this.state = {
      ...this.state,
      stems: resolveBouquetStems(updatedStems, vase, stemId),
    };
    this.emit(recordUndo);
  }

  public applySolvedStemPose(
    stemId: string,
    desired: StemPose,
    resolved: StemPose
  ): void {
    const idx = this.state.stems.findIndex((s) => s.id === stemId);
    if (idx === -1) return;
    const vase = VASE_PROFILES[this.state.vaseId];
    const updatedStems = [...this.state.stems];
    updatedStems[idx] = {
      ...updatedStems[idx],
      desired,
      resolved,
    };
    this.state = {
      ...this.state,
      stems: resolveBouquetStems(updatedStems, vase, stemId),
    };
    this.emit(false);
  }

  /**
   * Duplicate stem with small polar/azimuth/height offset and fresh seed to avoid Z-fighting.
   */
  public duplicateStem(stemId: string): StemInstance | null {
    if (this.state.stems.length >= MAX_STEMS) return null;
    const src = this.state.stems.find((s) => s.id === stemId);
    if (!src) return null;
    this.pushUndo();

    const vase = VASE_PROFILES[this.state.vaseId];
    const newSeed = (src.seed + 37 + this.state.stems.length * 13) & 255;
    const heightDelta = (newSeed % 2 === 0 ? 1 : -1) * src.resolved.height * 0.035;
    const nextDesired: StemPose = {
      ...src.resolved,
      anchorTheta: wrapAngle(src.resolved.anchorTheta + (18 * Math.PI) / 180),
      azimuth: wrapAngle(src.resolved.azimuth + (15 * Math.PI) / 180),
      height: src.resolved.height + heightDelta,
      roll: wrapAngle(src.resolved.roll + 0.55),
    };
    const resolved = resolveStemPose(nextDesired, src.assetId, vase);
    const copy: StemInstance = {
      id: nextStemId(),
      assetId: src.assetId,
      seed: newSeed,
      desired: nextDesired,
      resolved,
    };
    const nextStems = resolveBouquetStems([...this.state.stems, copy], vase, copy.id);
    this.state = {
      ...this.state,
      stems: nextStems,
      selectedStemId: copy.id,
    };
    this.emit(true);
    return nextStems[nextStems.length - 1];
  }

  public removeStem(stemId: string): void {
    if (!this.state.stems.some((s) => s.id === stemId)) return;
    this.pushUndo();
    this.state = {
      ...this.state,
      stems: this.state.stems.filter((s) => s.id !== stemId),
      selectedStemId: this.state.selectedStemId === stemId ? null : this.state.selectedStemId,
    };
    this.emit(true);
  }

  public clearAllStems(): void {
    if (this.state.stems.length === 0) return;
    this.pushUndo();
    this.state = {
      ...this.state,
      stems: [],
      selectedStemId: null,
    };
    this.emit(true);
  }

  /**
   * Loads an entire bouquet snapshot (from template, gallery, or Showcase Remix)
   * with full Undo stack protection and secondary geometric resolution.
   */
  public loadSnapshot(snapshot: BouquetSnapshot, recordUndo = true): void {
    if (recordUndo) {
      this.pushUndo();
    }
    const vaseId: VaseId = snapshot.vaseId in VASE_PROFILES ? snapshot.vaseId : 'pink-bulbous';
    const vase = VASE_PROFILES[vaseId];
    const stems: StemInstance[] = snapshot.stems.slice(0, MAX_STEMS).map((s) => {
      const desired = { ...s.desired };
      return {
        id: nextStemId(),
        assetId: s.assetId,
        seed: s.seed & 255,
        desired,
        resolved: resolveStemPose(desired, s.assetId, vase),
      };
    });
    this.state = {
      vaseId,
      moodId: snapshot.moodId,
      bouquetSeed: snapshot.bouquetSeed & 255,
      stems: resolveBouquetStems(stems, vase),
      selectedStemId: null,
    };
    this.emit(true);
  }

  public getCurrentSnapshot(): BouquetSnapshot {
    return this.getSnapshot();
  }

  public undo(): void {
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.redoStack.push(this.getSnapshot());
    const stillSelected =
      this.state.selectedStemId && prev.stems.some((s) => s.id === this.state.selectedStemId)
        ? this.state.selectedStemId
        : null;
    this.state = {
      ...cloneSnapshot(prev),
      selectedStemId: stillSelected,
    };
    this.emit(true);
  }

  public redo(): void {
    const next = this.redoStack.pop();
    if (!next) return;
    this.undoStack.push(this.getSnapshot());
    const stillSelected =
      this.state.selectedStemId && next.stems.some((s) => s.id === this.state.selectedStemId)
        ? this.state.selectedStemId
        : null;
    this.state = {
      ...cloneSnapshot(next),
      selectedStemId: stillSelected,
    };
    this.emit(true);
  }
}
