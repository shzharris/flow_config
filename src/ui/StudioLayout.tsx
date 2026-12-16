import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  Globe,
  Orbit,
  Redo2,
  RotateCcw,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MAX_STEMS, MOOD_MAP } from '../data/catalog';
import { I18N } from '../data/i18n';
import { AudioSynth, type VesselMaterialAudio } from '../engine/AudioSynth';
import { BouquetEngine } from '../engine/BouquetEngine';
import { BouquetStore } from '../state/bouquetStore';
import { GalleryStorageError, saveBouquetToGallery } from '../state/galleryDb';
import {
  clearShareParamFromUrl,
  decodeBouquetPayload,
  extractSharePayloadFromLocation,
} from '../state/shareCodec';
import { ControlPanel } from './ControlPanel';
import { GalleryModal } from './GalleryModal';
import { ShareModal } from './ShareModal';
import { ShowcaseOverlay } from './ShowcaseOverlay';
import { StemInspector } from './StemInspector';
import { TemplatesModal } from './TemplatesModal';
import type {
  AssetId,
  BouquetSnapshot,
  BouquetState,
  CameraPreset,
  Locale,
  MoodId,
  StemPose,
  VaseId,
} from '../types/bouquet';

const LOCALE_KEY = 'petalcraft_locale_v1';

function detectInitialLocale(): Locale {
  try {
    const saved = window.localStorage.getItem(LOCALE_KEY);
    if (saved === 'zh' || saved === 'en') return saved;
  } catch {
    // ignore
  }
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

interface InitialRouteState {
  showcaseSnapshot: BouquetSnapshot | null;
  errorReason: 'corrupted' | 'unsupported_version' | null;
}

function resolveInitialShareRoute(): InitialRouteState {
  const payload = extractSharePayloadFromLocation(window.location);
  if (!payload) {
    return { showcaseSnapshot: null, errorReason: null };
  }
  const decoded = decodeBouquetPayload(payload);
  if (decoded.ok) {
    return { showcaseSnapshot: decoded.snapshot, errorReason: null };
  }
  clearShareParamFromUrl();
  return {
    showcaseSnapshot: null,
    errorReason: decoded.reason === 'unsupported_version' ? 'unsupported_version' : 'corrupted',
  };
}

function getVesselAudioMaterial(vaseId: VaseId): VesselMaterialAudio {
  if (vaseId === 'mason-jar' || vaseId === 'ribbed-glass') return 'glass';
  if (vaseId === 'terracotta-pitcher') return 'clay';
  return 'porcelain';
}

function vaseHasVisibleWater(vaseId: VaseId): boolean {
  return vaseId === 'mason-jar' || vaseId === 'ribbed-glass' || vaseId === 'blue-bowl';
}

export const StudioLayout: React.FC = () => {
  const store = useMemo(() => new BouquetStore(), []);
  const audio = useMemo(() => new AudioSynth(), []);
  const initialRoute = useMemo(() => resolveInitialShareRoute(), []);

  const [editorState, setEditorState] = useState<BouquetState>(() => store.getState());
  const [showcaseSnapshot, setShowcaseSnapshot] = useState<BouquetSnapshot | null>(
    initialRoute.showcaseSnapshot
  );
  const [isLocalShowcasePreview, setIsLocalShowcasePreview] = useState(false);

  const [locale, setLocale] = useState<Locale>(detectInitialLocale);
  const [muted, setMuted] = useState<boolean>(() => audio.isMuted());
  const [autoRotate, setAutoRotate] = useState<boolean>(initialRoute.showcaseSnapshot !== null);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 960);

  const [activeModal, setActiveModal] = useState<'none' | 'share' | 'gallery' | 'templates'>('none');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BouquetEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const t = I18N[locale];
  const isShowcaseMode = showcaseSnapshot !== null;

  const displayedState: BouquetState = useMemo(() => {
    if (showcaseSnapshot) {
      return {
        ...showcaseSnapshot,
        selectedStemId: null,
      };
    }
    return editorState;
  }, [showcaseSnapshot, editorState]);

  const currentMood = MOOD_MAP[displayedState.moodId];

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  // Show friendly fallback toast if initial URL share payload was invalid/unsupported
  useEffect(() => {
    if (initialRoute.errorReason === 'unsupported_version') {
      showToast(I18N[locale].unsupportedShareVersionToast);
    } else if (initialRoute.errorReason === 'corrupted') {
      showToast(I18N[locale].brokenShareLinkToast);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Responsive breakpoint listener
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 960);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Subscribe to BouquetStore (editor state)
  useEffect(() => {
    return store.subscribe((next) => {
      setEditorState(next);
    });
  }, [store]);

  // Mount Three.js BouquetEngine once
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const engine = new BouquetEngine(
      host,
      {
        onSelectStem: (id) => {
          store.selectStem(id);
          if (id) audio.playSelect();
        },
        onBeginDrag: () => {
          store.beginContinuousEdit();
        },
        onDragPose: (stemId, desired, resolved) => {
          store.applySolvedStemPose(stemId, desired, resolved);
        },
        onEndDrag: () => {
          store.commitContinuousEdit();
        },
        onAutoRotateChange: (enabled) => {
          setAutoRotate(enabled);
        },
        onFirstUserGesture: () => {
          audio.unlock();
        },
      },
      displayedState.bouquetSeed
    );

    engineRef.current = engine;
    engine.syncState(displayedState);
    engine.setInteractive(!isShowcaseMode);
    engine.setAutoRotate(autoRotate);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, audio]);

  // Sync displayed state & interactivity whenever editor state or Showcase Mode changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.syncState(displayedState);
    engine.setInteractive(!isShowcaseMode);
  }, [displayedState, isShowcaseMode]);

  // Keyboard shortcuts (Editor mode only)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isShowcaseMode || activeModal !== 'none') {
        if (e.key === 'Escape' && activeModal !== 'none') {
          setActiveModal('none');
        }
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          store.redo();
        } else {
          store.undo();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        store.redo();
      } else if (e.key === 'Escape') {
        store.selectStem(null);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        const sid = store.getState().selectedStemId;
        if (sid) {
          e.preventDefault();
          audio.playSnip();
          store.removeStem(sid);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [store, audio, isShowcaseMode, activeModal]);

  const toggleLocale = () => {
    audio.unlock();
    const next: Locale = locale === 'zh' ? 'en' : 'zh';
    setLocale(next);
    try {
      window.localStorage.setItem(LOCALE_KEY, next);
    } catch {
      // ignore
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    audio.setMuted(next);
    if (!next) {
      audio.unlock();
      audio.playSelect();
    }
  };

  const handleAddStem = (assetId: AssetId) => {
    audio.unlock();
    const added = store.addStem(assetId);
    if (added) {
      audio.playPlaceStem(vaseHasVisibleWater(editorState.vaseId));
    }
  };

  const handleSelectVase = (vaseId: VaseId) => {
    audio.unlock();
    if (vaseId !== editorState.vaseId) {
      audio.playSwitchVase(getVesselAudioMaterial(vaseId));
      store.setVase(vaseId);
    }
  };

  const handleSelectMood = (moodId: MoodId) => {
    audio.unlock();
    store.setMood(moodId);
  };

  const handleClearAll = () => {
    audio.unlock();
    if (window.confirm(t.clearConfirm)) {
      audio.playSnip();
      store.clearAllStems();
    }
  };

  const handleCameraPreset = (preset: CameraPreset) => {
    audio.unlock();
    engineRef.current?.setCameraPreset(preset);
  };

  const handleToggleAutoRotate = () => {
    audio.unlock();
    const next = !autoRotate;
    setAutoRotate(next);
    engineRef.current?.setAutoRotate(next);
  };

  const handleDesktopDragStart = (assetId: AssetId, e: React.DragEvent) => {
    e.dataTransfer.setData('text/petalcraft-asset', assetId);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleCanvasDragOver = (e: React.DragEvent) => {
    if (!isShowcaseMode && e.dataTransfer.types.includes('text/petalcraft-asset')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleCanvasDrop = (e: React.DragEvent) => {
    if (isShowcaseMode) return;
    const assetId = e.dataTransfer.getData('text/petalcraft-asset') as AssetId;
    if (!assetId) return;
    e.preventDefault();
    audio.unlock();
    const dropTarget = engineRef.current?.projectDropToVase(e.clientX, e.clientY);
    const added = store.addStem(assetId, dropTarget ?? undefined);
    if (added) {
      audio.playPlaceStem();
    }
  };

  const handleSaveToGallery = async () => {
    audio.unlock();
    const engine = engineRef.current;
    if (!engine) return;
    try {
      const thumbBlob = await engine.captureThumbnailBlob(240);
      await saveBouquetToGallery(store.getCurrentSnapshot(), thumbBlob, t.defaultBouquetTitle);
      audio.playShutter();
      showToast(t.savedToast);
    } catch (err) {
      if (err instanceof GalleryStorageError && err.code === 'limit_reached') {
        showToast(t.galleryLimitError);
      } else {
        showToast(t.storageUnavailableError);
      }
    }
  };

  const handleCaptureExport = async (mode: 'pure' | 'framed') => {
    audio.unlock();
    const engine = engineRef.current;
    if (!engine) throw new Error('Engine not ready');
    const result = await engine.captureExportImage(mode);
    audio.playShutter();
    return result;
  };

  const handleEnterLocalShowcasePreview = () => {
    setActiveModal('none');
    store.selectStem(null);
    setShowcaseSnapshot(store.getCurrentSnapshot());
    setIsLocalShowcasePreview(true);
    setAutoRotate(true);
    engineRef.current?.setAutoRotate(true);
  };

  const handleExitLocalShowcasePreview = () => {
    setShowcaseSnapshot(null);
    setIsLocalShowcasePreview(false);
    setAutoRotate(false);
    engineRef.current?.setAutoRotate(false);
  };

  const handleRemixFromShowcase = () => {
    if (!showcaseSnapshot) return;
    audio.unlock();
    audio.playPlaceStem();
    store.loadSnapshot(showcaseSnapshot, true);
    clearShareParamFromUrl();
    setShowcaseSnapshot(null);
    setIsLocalShowcasePreview(false);
    setAutoRotate(false);
    engineRef.current?.setAutoRotate(false);
    showToast(t.loadedToast);
  };

  const handleCreateNewFromShowcase = () => {
    audio.unlock();
    clearShareParamFromUrl();
    setShowcaseSnapshot(null);
    setIsLocalShowcasePreview(false);
    setAutoRotate(false);
    engineRef.current?.setAutoRotate(false);
  };

  const selectedStem =
    !isShowcaseMode && editorState.selectedStemId
      ? editorState.stems.find((s) => s.id === editorState.selectedStemId) ?? null
      : null;

  const activeSnapshotForShare: BouquetSnapshot = showcaseSnapshot ?? store.getCurrentSnapshot();

  return (
    <div
      className={`studio-root ${currentMood.isDark ? 'theme-dark-stage' : ''} ${
        isShowcaseMode ? 'mode-showcase' : ''
      }`}
    >
      <main
        className="stage-pane"
        onDragOver={handleCanvasDragOver}
        onDrop={handleCanvasDrop}
      >
        <div ref={canvasHostRef} className="stage-canvas-host" />

        {/* Top Bar: Brand, Locale & Sound */}
        <header className="stage-topbar">
          <div className="brand-pill">
            <span className="brand-dot" />
            <span className="brand-name">{t.appName}</span>
            {isShowcaseMode && <span className="brand-badge">{t.showcaseBadge}</span>}
          </div>

          <div className="top-actions">
            <button
              type="button"
              className="glass-btn"
              onClick={toggleLocale}
              title={t.langSwitch}
            >
              <Globe size={15} />
              <span>{t.langSwitch}</span>
            </button>
            <button
              type="button"
              className="glass-btn icon-only"
              onClick={toggleMute}
              title={muted ? t.soundOff : t.soundOn}
              aria-label={muted ? t.soundOff : t.soundOn}
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
          </div>
        </header>

        {/* Soft Interaction Hint */}
        <div className="stage-hint">
          {isShowcaseMode
            ? t.showcaseHint
            : selectedStem
              ? t.dragHintSelected
              : t.dragHintIdle}
        </div>

        {/* Toast feedback banner */}
        {toastMsg && (
          <div className="toast-pill" role="status">
            {toastMsg}
          </div>
        )}

        {/* Bottom-left Camera & Undo/Redo Controls */}
        <div className={`stage-toolbar ${isShowcaseMode ? 'toolbar-showcase' : ''}`}>
          {!isShowcaseMode && (
            <div className="toolbar-group">
              <button
                type="button"
                className="glass-btn icon-only"
                disabled={!store.canUndo()}
                onClick={() => store.undo()}
                title={t.undo}
                aria-label={t.undo}
              >
                <Undo2 size={15} />
              </button>
              <button
                type="button"
                className="glass-btn icon-only"
                disabled={!store.canRedo()}
                onClick={() => store.redo()}
                title={t.redo}
                aria-label={t.redo}
              >
                <Redo2 size={15} />
              </button>
            </div>
          )}

          <div className="toolbar-group">
            <button type="button" className="glass-btn" onClick={() => handleCameraPreset('front')}>
              <Eye size={14} />
              <span>{t.cameraFront}</span>
            </button>
            <button type="button" className="glass-btn" onClick={() => handleCameraPreset('top')}>
              <span>{t.cameraTop}</span>
            </button>
            {!isMobile && (
              <button type="button" className="glass-btn" onClick={() => handleCameraPreset('angle45')}>
                <span>{t.camera45}</span>
              </button>
            )}
            <button
              type="button"
              className={`glass-btn ${autoRotate ? 'active' : ''}`}
              onClick={handleToggleAutoRotate}
              title={t.cameraAutoRotate}
            >
              <Orbit size={14} />
              {!isMobile && <span>{t.cameraAutoRotate}</span>}
            </button>
            <button
              type="button"
              className="glass-btn icon-only"
              onClick={() => handleCameraPreset('reset')}
              title={t.cameraReset}
              aria-label={t.cameraReset}
            >
              <RotateCcw size={14} />
            </button>
          </div>
        </div>

        {/* Floating Stem Inspector in Editor Mode */}
        {selectedStem && (
          <StemInspector
            stem={selectedStem}
            vaseId={editorState.vaseId}
            locale={locale}
            canDuplicate={editorState.stems.length < MAX_STEMS}
            onBeginSlider={() => store.beginContinuousEdit()}
            onEndSlider={() => {
              store.commitContinuousEdit();
              engineRef.current?.nudgeStem(selectedStem.id, 0.55);
            }}
            onChangePose={(patch: Partial<StemPose>, recordUndo: boolean) => {
              store.updateStemPose(selectedStem.id, patch, recordUndo);
            }}
            onDuplicate={() => {
              const dup = store.duplicateStem(selectedStem.id);
              if (dup) audio.playPlaceStem(vaseHasVisibleWater(editorState.vaseId));
            }}
            onDelete={() => {
              audio.playSnip();
              store.removeStem(selectedStem.id);
            }}
          />
        )}

        {/* Showcase Overlay Bar when viewing a shared bouquet */}
        {isShowcaseMode && (
          <ShowcaseOverlay
            locale={locale}
            isLocalPreview={isLocalShowcasePreview}
            onRemix={handleRemixFromShowcase}
            onCreateNew={handleCreateNewFromShowcase}
            onExitPreview={handleExitLocalShowcasePreview}
            onOpenExport={() => setActiveModal('share')}
          />
        )}
      </main>

      {!isShowcaseMode && (
        <ControlPanel
          locale={locale}
          vaseId={editorState.vaseId}
          moodId={editorState.moodId}
          stemCount={editorState.stems.length}
          isMobile={isMobile}
          onAddStem={handleAddStem}
          onSelectVase={handleSelectVase}
          onSelectMood={handleSelectMood}
          onClearAll={handleClearAll}
          onOpenTemplates={() => setActiveModal('templates')}
          onOpenGallery={() => setActiveModal('gallery')}
          onSaveToGallery={handleSaveToGallery}
          onOpenShare={() => setActiveModal('share')}
          onDesktopDragStart={handleDesktopDragStart}
        />
      )}

      {activeModal === 'share' && (
        <ShareModal
          locale={locale}
          snapshot={activeSnapshotForShare}
          isShowcaseMode={isShowcaseMode}
          onClose={() => setActiveModal('none')}
          onPreviewShowcase={!isShowcaseMode ? handleEnterLocalShowcasePreview : undefined}
          onCaptureExport={handleCaptureExport}
          onCopied={() => showToast(t.copiedToast)}
        />
      )}

      {activeModal === 'gallery' && (
        <GalleryModal
          locale={locale}
          onClose={() => setActiveModal('none')}
          onLoadSnapshot={(snap) => {
            audio.playSwitchVase();
            store.loadSnapshot(snap, true);
            showToast(t.loadedToast);
          }}
          onCopiedLink={() => showToast(t.copiedToast)}
        />
      )}

      {activeModal === 'templates' && (
        <TemplatesModal
          locale={locale}
          onClose={() => setActiveModal('none')}
          onApplyTemplate={(snap) => {
            audio.playSwitchVase();
            store.loadSnapshot(snap, true);
            showToast(t.templateAppliedToast);
          }}
        />
      )}
    </div>
  );
};
