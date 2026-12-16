import React from 'react';
import { ArrowLeft, Download, Sparkles, Wand2 } from 'lucide-react';
import { I18N } from '../data/i18n';
import type { Locale } from '../types/bouquet';

interface ShowcaseOverlayProps {
  locale: Locale;
  isLocalPreview: boolean;
  onRemix: () => void;
  onCreateNew: () => void;
  onExitPreview: () => void;
  onOpenExport: () => void;
}

export const ShowcaseOverlay: React.FC<ShowcaseOverlayProps> = ({
  locale,
  isLocalPreview,
  onRemix,
  onCreateNew,
  onExitPreview,
  onOpenExport,
}) => {
  const t = I18N[locale];

  return (
    <div className="showcase-bar">
      {isLocalPreview ? (
        <button type="button" className="primary-btn" onClick={onExitPreview}>
          <ArrowLeft size={16} />
          <span>{t.showcaseExitPreview}</span>
        </button>
      ) : (
        <>
          <button type="button" className="primary-btn" onClick={onRemix}>
            <Wand2 size={16} />
            <span>{t.showcaseRemix}</span>
          </button>
          <button type="button" className="secondary-btn" onClick={onCreateNew}>
            <Sparkles size={15} />
            <span>{t.showcaseCreateNew}</span>
          </button>
        </>
      )}

      <button type="button" className="secondary-btn" onClick={onOpenExport}>
        <Download size={15} />
        <span>{t.exportImage}</span>
      </button>
    </div>
  );
};
