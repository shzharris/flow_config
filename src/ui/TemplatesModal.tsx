import React from 'react';
import { Sparkles, X } from 'lucide-react';
import { I18N } from '../data/i18n';
import { BOUQUET_TEMPLATES } from '../data/templates';
import type { BouquetSnapshot, Locale } from '../types/bouquet';

interface TemplatesModalProps {
  locale: Locale;
  onClose: () => void;
  onApplyTemplate: (snapshot: BouquetSnapshot) => void;
}

export const TemplatesModal: React.FC<TemplatesModalProps> = ({
  locale,
  onClose,
  onApplyTemplate,
}) => {
  const t = I18N[locale];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{t.templatesModalTitle}</h3>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label={t.close}>
            <X size={18} />
          </button>
        </div>
        <p className="modal-desc">{t.templatesModalDesc}</p>

        <div className="template-list">
          {BOUQUET_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              className="template-card"
              onClick={() => {
                onApplyTemplate(tpl.build());
                onClose();
              }}
            >
              <span className="template-swatch" style={{ backgroundColor: tpl.accentSwatch }} />
              <div className="template-info">
                <div className="template-name">
                  {locale === 'zh' ? tpl.nameZh : tpl.nameEn}
                </div>
                <div className="template-desc">
                  {locale === 'zh' ? tpl.descZh : tpl.descEn}
                </div>
              </div>
              <span className="template-cta">
                <Sparkles size={13} />
                <span>{t.useTemplate}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
