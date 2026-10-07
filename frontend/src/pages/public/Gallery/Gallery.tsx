// ============================================
// JPID PUBLIC SCHOOL — Gallery Page
// ============================================

import { useTranslation } from 'react-i18next';
import { ImageIcon } from 'lucide-react';
import { PageHeader } from '../../../components/common/ui/PageHeader';

export function Gallery() {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader titleKey="gallery.title" subtitleKey="gallery.subtitle" />
      <section className="page-content">
        <div className="container">
          <div className="page-content__placeholder">
            <div className="page-content__placeholder-icon">
              <ImageIcon size={28} />
            </div>
            <h2 className="page-content__placeholder-title">{t('gallery.title')}</h2>
            <p className="page-content__placeholder-text">
              {t('common.comingSoon')}
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
