import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Eye, Frame, Image as ImageIcon, X } from 'lucide-react';
import { I18N } from '../data/i18n';
import { buildShareUrl, encodeBouquetPayload } from '../state/shareCodec';
import type { BouquetSnapshot, Locale } from '../types/bouquet';

interface ShareModalProps {
  locale: Locale;
  snapshot: BouquetSnapshot;
  isShowcaseMode?: boolean;
  onClose: () => void;
  onPreviewShowcase?: () => void;
  onCaptureExport: (mode: 'pure' | 'framed') => Promise<{ blob: Blob; dataUrl: string }>;
  onCopied: () => void;
}

function isLikelyInAppOrMobile(): boolean {
  const ua = navigator.userAgent || '';
  return /MicroMessenger|Weibo|QQ\/|XiaoHongShu|iPhone|iPad|Android/i.test(ua);
}

export const ShareModal: React.FC<ShareModalProps> = ({
  locale,
  snapshot,
  isShowcaseMode = false,
  onClose,
  onPreviewShowcase,
  onCaptureExport,
  onCopied,
}) => {
  const t = I18N[locale];
  const [copied, setCopied] = useState(false);
  const [exportingMode, setExportingMode] = useState<'pure' | 'framed' | null>(null);
  const [previewImgUrl, setPreviewImgUrl] = useState<string | null>(null);

  const shareUrl = useMemo(() => buildShareUrl(snapshot), [snapshot]);
  const payloadChars = useMemo(() => encodeBouquetPayload(snapshot).length, [snapshot]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const input = document.createElement('input');
      input.value = shareUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    setCopied(true);
    onCopied();
    window.setTimeout(() => setCopied(false), 2000);
  };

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
        // PRD §5.2: try native Web Share files API first, otherwise show full-screen long-press <img> sheet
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
            // User cancelled or WebView blocked share; fall back to long-press preview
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
          <h3>{t.shareModalTitle}</h3>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label={t.close}>
            <X size={18} />
          </button>
        </div>

        {!isShowcaseMode && (
          <div className="share-block">
            <p className="modal-desc">{t.shareModalDesc}</p>
            <div className="share-url-row">
              <input
                type="text"
                readOnly
                value={shareUrl}
                className="share-url-input"
                onFocus={(e) => e.currentTarget.select()}
              />
              <button type="button" className="primary-btn compact" onClick={handleCopy}>
                {copied ? <Check size={15} /> : <Copy size={15} />}
                <span>{copied ? t.copied : t.copyLink}</span>
              </button>
            </div>
            <div className="share-meta-row">
              <span className="payload-meta">
                ?b= · {payloadChars} / 512 chars
              </span>
              {onPreviewShowcase && (
                <button type="button" className="link-btn" onClick={onPreviewShowcase}>
                  <Eye size={14} />
                  <span>{t.previewShowcase}</span>
                </button>
              )}
            </div>
          </div>
        )}

        <div className="export-block">
          <div className="section-label">{t.exportSectionTitle}</div>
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
    </div>
  );
};
