import React, { useState } from 'react';
import { Bookmark, Download, FolderHeart, Share2, Sparkles, Trash2 } from 'lucide-react';
import {
  FLOWER_CATALOG,
  GREEN_CATALOG,
  MAX_STEMS,
  MOOD_CATALOG,
  VASE_CATALOG,
} from '../data/catalog';
import { I18N } from '../data/i18n';
import { AssetIcon, VaseIcon } from './AssetIcons';
import type { AssetId, Locale, MoodId, VaseId } from '../types/bouquet';

interface ControlPanelProps {
  locale: Locale;
  vaseId: VaseId;
  moodId: MoodId;
  stemCount: number;
  isMobile: boolean;
  onAddStem: (assetId: AssetId) => void;
  onSelectVase: (vaseId: VaseId) => void;
  onSelectMood: (moodId: MoodId) => void;
  onClearAll: () => void;
  onOpenTemplates: () => void;
  onOpenGallery: () => void;
  onSaveToGallery: () => void;
  onOpenShare: () => void;
  onDesktopDragStart: (assetId: AssetId, e: React.DragEvent) => void;
}

type MobileTab = 'flowers' | 'vase' | 'greens' | 'mood' | 'share';

export const ControlPanel: React.FC<ControlPanelProps> = ({
  locale,
  vaseId,
  moodId,
  stemCount,
  isMobile,
  onAddStem,
  onSelectVase,
  onSelectMood,
  onClearAll,
  onOpenTemplates,
  onOpenGallery,
  onSaveToGallery,
  onOpenShare,
  onDesktopDragStart,
}) => {
  const t = I18N[locale];
  const [mobileTab, setMobileTab] = useState<MobileTab>('flowers');
  const atLimit = stemCount >= MAX_STEMS;

  const mouthLabel = (type: 'narrow' | 'medium' | 'wide') => {
    if (type === 'narrow') return t.vaseNarrow;
    if (type === 'wide') return t.vaseWide;
    return t.vaseMedium;
  };

  const renderFlowers = () => (
    <div className="picker-grid flowers-grid">
      {FLOWER_CATALOG.map((item) => (
        <button
          key={item.id}
          type="button"
          className="asset-card"
          disabled={atLimit}
          draggable={!isMobile && !atLimit}
          onDragStart={(e) => !isMobile && onDesktopDragStart(item.id, e)}
          onClick={() => onAddStem(item.id)}
          title={locale === 'zh' ? item.nameZh : item.nameEn}
        >
          <AssetIcon id={item.id} />
          <span className="asset-label">{locale === 'zh' ? item.nameZh : item.nameEn}</span>
        </button>
      ))}
    </div>
  );

  const renderVases = () => (
    <div className="picker-grid vase-grid">
      {VASE_CATALOG.map((v) => (
        <button
          key={v.id}
          type="button"
          className={`asset-card vase-card ${vaseId === v.id ? 'selected' : ''}`}
          onClick={() => onSelectVase(v.id)}
          title={locale === 'zh' ? v.nameZh : v.nameEn}
        >
          <VaseIcon id={v.id} />
          <span className="asset-label">{locale === 'zh' ? v.nameZh : v.nameEn}</span>
          <span className="vase-tag">{mouthLabel(v.mouthType)}</span>
        </button>
      ))}
    </div>
  );

  const renderGreens = () => (
    <div className="picker-grid greens-grid">
      {GREEN_CATALOG.map((item) => (
        <button
          key={item.id}
          type="button"
          className="asset-card"
          disabled={atLimit}
          draggable={!isMobile && !atLimit}
          onDragStart={(e) => !isMobile && onDesktopDragStart(item.id, e)}
          onClick={() => onAddStem(item.id)}
          title={locale === 'zh' ? item.nameZh : item.nameEn}
        >
          <AssetIcon id={item.id} />
          <span className="asset-label">{locale === 'zh' ? item.nameZh : item.nameEn}</span>
        </button>
      ))}
    </div>
  );

  const renderMoods = () => (
    <div className="mood-row">
      {MOOD_CATALOG.map((m) => (
        <button
          key={m.id}
          type="button"
          className={`mood-dot ${moodId === m.id ? 'selected' : ''}`}
          style={{ backgroundColor: m.swatch }}
          onClick={() => onSelectMood(m.id)}
          title={locale === 'zh' ? m.nameZh : m.nameEn}
          aria-label={locale === 'zh' ? m.nameZh : m.nameEn}
        />
      ))}
    </div>
  );

  if (isMobile) {
    return (
      <aside className="mobile-drawer">
        <div className="mobile-drawer-header">
          <div className="mobile-tabs">
            {(
              [
                ['flowers', t.flowers],
                ['vase', t.vase],
                ['greens', t.greens],
                ['mood', t.mood],
                ['share', t.tabShare],
              ] as Array<[MobileTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`mobile-tab-btn ${mobileTab === key ? 'active' : ''}`}
                onClick={() => setMobileTab(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <span className={`count-pill ${atLimit ? 'warn' : ''}`}>
            {t.stemCount(stemCount, MAX_STEMS)}
          </span>
        </div>

        <div className="mobile-drawer-body">
          {atLimit && mobileTab !== 'share' && <div className="limit-banner">{t.limitReached}</div>}
          {mobileTab === 'flowers' && renderFlowers()}
          {mobileTab === 'vase' && renderVases()}
          {mobileTab === 'greens' && renderGreens()}
          {mobileTab === 'mood' && renderMoods()}
          {mobileTab === 'share' && (
            <div className="mobile-share-actions">
              <button type="button" className="primary-btn full" onClick={onOpenShare}>
                <Share2 size={16} />
                <span>{t.shareBouquet}</span>
              </button>
              <div className="panel-secondary-row">
                <button type="button" className="secondary-btn" onClick={onSaveToGallery}>
                  <Bookmark size={15} />
                  <span>{t.saveToGallery}</span>
                </button>
                <button type="button" className="secondary-btn" onClick={onOpenGallery}>
                  <FolderHeart size={15} />
                  <span>{t.myBouquets}</span>
                </button>
              </div>
              <div className="panel-secondary-row">
                <button type="button" className="secondary-btn" onClick={onOpenTemplates}>
                  <Sparkles size={15} />
                  <span>{t.templates}</span>
                </button>
                {stemCount > 0 && (
                  <button type="button" className="secondary-btn" onClick={onClearAll}>
                    <Trash2 size={15} />
                    <span>{t.clearVase}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>
    );
  }

  return (
    <aside className="studio-panel">
      <div className="panel-top-links">
        <button type="button" className="panel-pill-link" onClick={onOpenTemplates}>
          <Sparkles size={14} />
          <span>{t.templates}</span>
        </button>
        <button type="button" className="panel-pill-link" onClick={onOpenGallery}>
          <FolderHeart size={14} />
          <span>{t.myBouquets}</span>
        </button>
      </div>

      <div className="panel-header">
        <div>
          <h1 className="panel-title">{t.panelTitle}</h1>
          <p className="panel-subtitle">{t.panelSubtitle}</p>
        </div>
        <div className="panel-header-meta">
          <span className={`count-pill ${atLimit ? 'warn' : ''}`}>
            {t.stemCount(stemCount, MAX_STEMS)}
          </span>
          {stemCount > 0 && (
            <button
              type="button"
              className="text-action-btn"
              onClick={onClearAll}
              title={t.clearVase}
            >
              <Trash2 size={13} />
              <span>{t.clearVase}</span>
            </button>
          )}
        </div>
      </div>

      {atLimit && <div className="limit-banner">{t.limitReached}</div>}

      <section className="panel-section">
        <div className="section-label">{t.flowers}</div>
        {renderFlowers()}
      </section>

      <section className="panel-section">
        <div className="section-label">{t.vase}</div>
        {renderVases()}
      </section>

      <section className="panel-section">
        <div className="section-label">{t.greens}</div>
        {renderGreens()}
      </section>

      <section className="panel-section mood-section">
        <div className="section-label">{t.mood}</div>
        {renderMoods()}
      </section>

      <footer className="panel-cta-footer">
        <button type="button" className="primary-btn full cta-main" onClick={onOpenShare}>
          <Share2 size={17} />
          <span>{t.shareBouquet}</span>
        </button>
        <div className="panel-secondary-row">
          <button type="button" className="secondary-btn" onClick={onSaveToGallery}>
            <Bookmark size={15} />
            <span>{t.saveToGallery}</span>
          </button>
          <button type="button" className="secondary-btn" onClick={onOpenShare}>
            <Download size={15} />
            <span>{t.exportImage}</span>
          </button>
        </div>
      </footer>
    </aside>
  );
};
