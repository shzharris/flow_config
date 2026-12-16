import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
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
  onDesktopDragStart: (assetId: AssetId, e: React.DragEvent) => void;
}

type MobileTab = 'flowers' | 'vase' | 'greens' | 'mood';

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
          {atLimit && <div className="limit-banner">{t.limitReached}</div>}
          {mobileTab === 'flowers' && renderFlowers()}
          {mobileTab === 'vase' && renderVases()}
          {mobileTab === 'greens' && renderGreens()}
          {mobileTab === 'mood' && renderMoods()}
        </div>
      </aside>
    );
  }

  return (
    <aside className="studio-panel">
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
    </aside>
  );
};
