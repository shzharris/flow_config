import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  Globe,
  Music,
  Orbit,
  Redo2,
  RotateCcw,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MAX_STEMS, MOOD_MAP } from '../data/catalog';
import { I18N } from '../data/i18n';
import { AmbientMusicEngine } from '../engine/AmbientMusic';
import { AudioSynth, type VesselMaterialAudio } from '../engine/AudioSynth';
import { BouquetEngine } from '../engine/BouquetEngine';
import { BouquetStore } from '../state/bouquetStore';
import { GalleryStorageError, saveBouquetToGallery } from '../state/galleryDb';
import { ControlPanel } from './ControlPanel';
import { ExportModal } from './ExportModal';
import { GalleryModal } from './GalleryModal';
import { StemInspector } from './StemInspector';
import { TemplatesModal } from './TemplatesModal';
import type {
  AssetId,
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
  const bgm = useMemo(() => new AmbientMusicEngine(), []);

  const [state, setState] = useState<BouquetState>(() => store.getState());
  const [locale, setLocale] = useState<Locale>(detectInitialLocale);
  const [muted, setMuted] = useState<boolean>(() => audio.isMuted());
  const [bgmEnabled, setBgmEnabled] = useState<boolean>(() => bgm.isEnabled());
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 960);

  const [activeModal, setActiveModal] = useState<'none' | 'export' | 'gallery' | 'templates'>('none');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BouquetEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const t = I18N[locale];
  const currentMood = MOOD_MAP[state.moodId];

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

  // Dispose BGM cleanly on unmount & unlock gently on first global pointer gesture
  useEffect(() => {
    const onFirstGesture = () => {
      audio.unlock();
      bgm.unlockAndStartIfEnabled();
    };
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      bgm.dispose();
    };
  }, [audio, bgm]);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 960);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    return store.subscribe((next) => {
      setState(next);
      engineRef.current?.syncState(next);
    });
  }, [store]);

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
      store.getState().bouquetSeed
    );

    engineRef.current = engine;
    engine.syncState(store.getState());

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [store, audio]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeModal !== 'none') {
        if (e.key === 'Escape') setActiveModal('none');
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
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
  }, [store, audio, activeModal]);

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

  const toggleBgm = () => {
    const next = !bgmEnabled;
    setBgmEnabled(next);
    bgm.setEnabled(next);
  };

  const handleAddStem = (assetId: AssetId) => {
    audio.unlock();
    const added = store.addStem(assetId);
    if (added) {
      audio.playPlaceStem(vaseHasVisibleWater(state.vaseId));
    }
  };

  const handleSelectVase = (vaseId: VaseId) => {
    audio.unlock();
    if (vaseId !== state.vaseId) {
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
    if (e.dataTransfer.types.includes('text/petalcraft-asset')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleCanvasDrop = (e: React.DragEvent) => {
    const assetId = e.dataTransfer.getData('text/petalcraft-asset') as AssetId;
    if (!assetId) return;
    e.preventDefault();
    audio.unlock();
    const dropTarget = engineRef.current?.projectDropToVase(e.clientX, e.clientY);
    const added = store.addStem(assetId, dropTarget ?? undefined);
    if (added) {
      audio.playPlaceStem(vaseHasVisibleWater(state.vaseId));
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

  const selectedStem = state.selectedStemId
    ? state.stems.find((s) => s.id === state.selectedStemId) ?? null
    : null;

  return (
    <div className={`studio-root ${currentMood.isDark ? 'theme-dark-stage' : ''}`}>
      <main
        className="stage-pane"
        onDragOver={handleCanvasDragOver}
        onDrop={handleCanvasDrop}
      >
        <div ref={canvasHostRef} className="stage-canvas-host" />

        <header className="stage-topbar">
          <div className="brand-pill">
            <span className="brand-dot" />
            <span className="brand-name">{t.appName}</span>
          </div>

          <div className="top-actions">
            <button
              type="button"
              className={`glass-btn ${bgmEnabled ? 'active' : ''}`}
              onClick={toggleBgm}
              title={bgmEnabled ? t.musicOn : t.musicOff}
              aria-label={bgmEnabled ? t.musicOn : t.musicOff}
            >
              <Music size={15} />
              {!isMobile && <span>{bgmEnabled ? t.musicOn : t.musicOff}</span>}
            </button>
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

        <div className="stage-hint">
          {selectedStem ? t.dragHintSelected : t.dragHintIdle}
        </div>

        {toastMsg && (
          <div className="toast-pill" role="status">
            {toastMsg}
          </div>
        )}

        <div className="stage-toolbar">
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

        {selectedStem && (
          <StemInspector
            stem={selectedStem}
            vaseId={state.vaseId}
            locale={locale}
            canDuplicate={state.stems.length < MAX_STEMS}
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
              if (dup) audio.playPlaceStem(vaseHasVisibleWater(state.vaseId));
            }}
            onDelete={() => {
              audio.playSnip();
              store.removeStem(selectedStem.id);
            }}
          />
        )}
      </main>

      <ControlPanel
        locale={locale}
        vaseId={state.vaseId}
        moodId={state.moodId}
        stemCount={state.stems.length}
        isMobile={isMobile}
        onAddStem={handleAddStem}
        onSelectVase={handleSelectVase}
        onSelectMood={handleSelectMood}
        onClearAll={handleClearAll}
        onOpenTemplates={() => setActiveModal('templates')}
        onOpenGallery={() => setActiveModal('gallery')}
        onSaveToGallery={handleSaveToGallery}
        onOpenExport={() => setActiveModal('export')}
        onDesktopDragStart={handleDesktopDragStart}
      />

      {activeModal === 'export' && (
        <ExportModal
          locale={locale}
          onClose={() => setActiveModal('none')}
          onCaptureExport={handleCaptureExport}
        />
      )}

      {activeModal === 'gallery' && (
        <GalleryModal
          locale={locale}
          onClose={() => setActiveModal('none')}
          onLoadSnapshot={(snap) => {
            audio.playSwitchVase(getVesselAudioMaterial(snap.vaseId));
            store.loadSnapshot(snap, true);
            showToast(t.loadedToast);
          }}
        />
      )}

      {activeModal === 'templates' && (
        <TemplatesModal
          locale={locale}
          onClose={() => setActiveModal('none')}
          onApplyTemplate={(snap) => {
            audio.playSwitchVase(getVesselAudioMaterial(snap.vaseId));
            store.loadSnapshot(snap, true);
            showToast(t.templateAppliedToast);
          }}
        />
      )}
    </div>
  );
};
