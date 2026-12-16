import React, { useEffect, useState } from 'react';
import { Copy, FolderOpen, Trash2, X } from 'lucide-react';
import { I18N } from '../data/i18n';
import {
  deleteSavedBouquet,
  GalleryStorageError,
  listSavedBouquets,
  MAX_GALLERY_ITEMS,
  type SavedBouquetRecord,
} from '../state/galleryDb';
import { buildShareUrl } from '../state/shareCodec';
import type { BouquetSnapshot, Locale } from '../types/bouquet';

interface GalleryModalProps {
  locale: Locale;
  onClose: () => void;
  onLoadSnapshot: (snapshot: BouquetSnapshot) => void;
  onCopiedLink: () => void;
}

export const GalleryModal: React.FC<GalleryModalProps> = ({
  locale,
  onClose,
  onLoadSnapshot,
  onCopiedLink,
}) => {
  const t = I18N[locale];
  const [items, setItems] = useState<SavedBouquetRecord[]>([]);
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const createdUrls: string[] = [];

    listSavedBouquets()
      .then((records) => {
        if (!active) return;
        const map: Record<string, string> = {};
        for (const rec of records) {
          const url = URL.createObjectURL(rec.thumbnailBlob);
          createdUrls.push(url);
          map[rec.id] = url;
        }
        setItems(records);
        setThumbUrls(map);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof GalleryStorageError && err.code === 'storage_unavailable') {
          setErrorMsg(t.storageUnavailableError);
        } else {
          setErrorMsg(t.storageUnavailableError);
        }
        setLoading(false);
      });

    return () => {
      active = false;
      for (const u of createdUrls) {
        URL.revokeObjectURL(u);
      }
    };
  }, [t.storageUnavailableError]);

  const handleDelete = async (id: string) => {
    try {
      await deleteSavedBouquet(id);
      if (thumbUrls[id]) {
        URL.revokeObjectURL(thumbUrls[id]);
      }
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setErrorMsg(t.storageUnavailableError);
    }
  };

  const handleCopyShare = async (snapshot: BouquetSnapshot) => {
    const url = buildShareUrl(snapshot);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    onCopiedLink();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <h3>{t.galleryModalTitle}</h3>
            <span className="count-pill">{t.galleryCount(items.length, MAX_GALLERY_ITEMS)}</span>
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label={t.close}>
            <X size={18} />
          </button>
        </div>

        {errorMsg && <div className="limit-banner">{errorMsg}</div>}

        {loading ? (
          <div className="empty-state">...</div>
        ) : items.length === 0 ? (
          <div className="empty-state">{t.galleryEmpty}</div>
        ) : (
          <div className="gallery-grid">
            {items.map((item) => (
              <div key={item.id} className="gallery-card">
                <div className="gallery-thumb-wrap">
                  {thumbUrls[item.id] && (
                    <img src={thumbUrls[item.id]} alt={item.title} className="gallery-thumb" />
                  )}
                  <span className="gallery-stem-badge">{item.snapshot.stems.length}</span>
                </div>
                <div className="gallery-card-meta">
                  <div className="gallery-card-title">{item.title}</div>
                  <div className="gallery-card-date">
                    {new Date(item.createdAt).toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-US', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
                <div className="gallery-card-actions">
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() => {
                      onLoadSnapshot(item.snapshot);
                      onClose();
                    }}
                  >
                    <FolderOpen size={13} />
                    <span>{t.galleryLoad}</span>
                  </button>
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() => handleCopyShare(item.snapshot)}
                    title={t.galleryShare}
                  >
                    <Copy size={13} />
                  </button>
                  <button
                    type="button"
                    className="chip-btn danger"
                    onClick={() => handleDelete(item.id)}
                    title={t.galleryDelete}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
