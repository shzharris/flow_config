import React, { useState } from 'react';
import { Download, Frame, Image as ImageIcon, X } from 'lucide-react';
import { I18N } from '../data/i18n';
import type { Locale } from '../types/bouquet';

interface ExportModalProps {
  locale: Locale;
  onClose: () => void;
  onCaptureExport: (mode: 'pure' | 'framed') => Promise<{ blob: Blob; dataUrl: string }>;
}

function isLikelyInAppOrMobile(): boolean {
  const ua = navigator.userAgent || '';
  return /MicroMessenger|Weibo|QQ\/|XiaoHongShu|iPhone|iPad|Android/i.test(ua);
}

export const ExportModal: React.FC<ExportModalProps> = ({
  locale,
  onClose,
  onCaptureExport,
}) => {
  const t = I18N[locale];
  const [exportingMode, setExportingMode] = useState<'pure' | 'framed' | null>(null);
  const [previewImgUrl, setPreviewImgUrl] = useState<string | null>(null);

  const triggerDownload = (dataUrl: string, filename: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleExport = async (mode: 'pure' | 'framed') => {
    setExportingMode(mode);
    try {
      const { blob, dataUrl } = await onCaptureExport(mode);
      const filename = `petalcraft-${mode}-${Date.now()}.png`;

      if (isLikelyInAppOrMobile()) {
        const file = new File([blob], filename, { type: 'image/png' });
        if (
          typeof navigator.share === 'function' &&
          typeof navigator.canShare === 'function' &&
          navigator.canShare({ files: [file] })
        ) {
          try {
            await navigator.share({ files: [file], title: t.appName });
            setExportingMode(null);
            return;
          } catch {
            // Fall back to long-press preview
          }
        }
        setPreviewImgUrl(dataUrl);
      } else {
        triggerDownload(dataUrl, filename);
      }
    } finally {
      setExportingMode(null);
    }
  };

  if (previewImgUrl) {
    return (
      <div className="modal-backdrop" onClick={() => setPreviewImgUrl(null)}>
        <div className="modal-card image-preview-card" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <h3>{t.longPressSaveTitle}</h3>
            <button type="button" className="icon-close-btn" onClick={() => setPreviewImgUrl(null)}>
              <X size={18} />
            </button>
          </div>
          <p className="modal-desc">{t.longPressSaveHint}</p>
          <div className="longpress-img-wrap">
            <img src={previewImgUrl} alt="PetalCraft Bouquet" className="longpress-img" />
          </div>
          <div className="modal-footer-row">
            <button
              type="button"
              className="secondary-btn"
              onClick={() => triggerDownload(previewImgUrl, `petalcraft-${Date.now()}.png`)}
            >
              <Download size={15} />
              <span>{t.downloadDirect}</span>
            </button>
            <button type="button" className="primary-btn" onClick={() => setPreviewImgUrl(null)}>
              {t.close}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{t.exportModalTitle}</h3>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label={t.close}>
            <X size={18} />
          </button>
        </div>
        <p className="modal-desc">{t.exportModalDesc}</p>

        <div className="export-grid">
          <button
            type="button"
            className="export-option-card"
            disabled={exportingMode !== null}
            onClick={() => handleExport('pure')}
          >
            <ImageIcon size={22} className="export-icon" />
            <span className="export-title">
              {exportingMode === 'pure' ? t.exporting : t.exportPure}
            </span>
            <span className="export-desc">{t.exportPureDesc}</span>
          </button>

          <button
            type="button"
            className="export-option-card"
            disabled={exportingMode !== null}
            onClick={() => handleExport('framed')}
          >
            <Frame size={22} className="export-icon" />
            <span className="export-title">
              {exportingMode === 'framed' ? t.exporting : t.exportFramed}
            </span>
            <span className="export-desc">{t.exportFramedDesc}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
