import React from 'react';
import { Copy, Trash2 } from 'lucide-react';
import { ASSET_MAP } from '../data/catalog';
import { I18N } from '../data/i18n';
import { VASE_PROFILES } from '../engine/VaseConstraint';
import type { Locale, StemInstance, StemPose, VaseId } from '../types/bouquet';

interface StemInspectorProps {
  stem: StemInstance;
  vaseId: VaseId;
  locale: Locale;
  canDuplicate: boolean;
  onBeginSlider: () => void;
  onEndSlider: () => void;
  onChangePose: (patch: Partial<StemPose>, recordUndo: boolean) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export const StemInspector: React.FC<StemInspectorProps> = ({
  stem,
  vaseId,
  locale,
  canDuplicate,
  onBeginSlider,
  onEndSlider,
  onChangePose,
  onDuplicate,
  onDelete,
}) => {
  const t = I18N[locale];
  const asset = ASSET_MAP[stem.assetId];
  const vase = VASE_PROFILES[vaseId];
  const r = stem.resolved;

  return (
    <div className="stem-inspector" role="region" aria-label={locale === 'zh' ? '单枝微调' : 'Stem controls'}>
      <div className="inspector-header">
        <span className="inspector-title">
          {locale === 'zh' ? asset.nameZh : asset.nameEn}
        </span>
        <div className="inspector-actions">
          <button
            type="button"
            className="chip-btn"
            disabled={!canDuplicate}
            onClick={onDuplicate}
            title={t.inspectorDuplicate}
          >
            <Copy size={14} />
            <span>{t.inspectorDuplicate}</span>
          </button>
          <button
            type="button"
            className="chip-btn danger"
            onClick={onDelete}
            title={t.inspectorDelete}
          >
            <Trash2 size={14} />
            <span>{t.inspectorDelete}</span>
          </button>
        </div>
      </div>

      <div className="inspector-sliders">
        <label className="slider-field">
          <span>{t.inspectorHeight}</span>
          <input
            type="range"
            min={vase.minHeight}
            max={vase.maxHeight}
            step={0.02}
            value={r.height}
            onPointerDown={onBeginSlider}
            onPointerUp={onEndSlider}
            onPointerCancel={onEndSlider}
            onChange={(e) => onChangePose({ height: parseFloat(e.target.value) }, false)}
          />
        </label>

        <label className="slider-field">
          <span>{t.inspectorBend}</span>
          <input
            type="range"
            min={-0.15}
            max={asset.maxBend}
            step={0.02}
            value={r.bend}
            onPointerDown={onBeginSlider}
            onPointerUp={onEndSlider}
            onPointerCancel={onEndSlider}
            onChange={(e) => onChangePose({ bend: parseFloat(e.target.value) }, false)}
          />
        </label>

        <label className="slider-field">
          <span>{t.inspectorRoll}</span>
          <input
            type="range"
            min={0}
            max={Math.PI * 2}
            step={0.05}
            value={r.roll}
            onPointerDown={onBeginSlider}
            onPointerUp={onEndSlider}
            onPointerCancel={onEndSlider}
            onChange={(e) => onChangePose({ roll: parseFloat(e.target.value) }, false)}
          />
        </label>
      </div>

      {asset.palettes.length > 1 && (
        <div className="inspector-colors">
          <span className="inspector-color-label">{t.inspectorColor}</span>
          <div className="swatch-row">
            {asset.palettes.map((pal) => (
              <button
                key={pal.id}
                type="button"
                className={`tone-swatch ${r.colorShift === pal.id ? 'active' : ''}`}
                style={{
                  background: `radial-gradient(circle at 35% 35%, ${pal.primary}, ${pal.secondary})`,
                }}
                title={locale === 'zh' ? pal.labelZh : pal.labelEn}
                onClick={() => onChangePose({ colorShift: pal.id }, true)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
