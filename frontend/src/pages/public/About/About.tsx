// ============================================
// JPID PUBLIC SCHOOL — About Page
// ============================================

import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import { PageHeader } from '../../../components/common/ui/PageHeader';

export function About() {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader titleKey="about.title" subtitleKey="about.subtitle" />
      <section className="page-content">
        <div className="container">
          <div className="page-content__placeholder">
            <div className="page-content__placeholder-icon">
              <Info size={28} />
            </div>
            <h2 className="page-content__placeholder-title">{t('about.title')}</h2>
            <p className="page-content__placeholder-text">
              {t('common.comingSoon')}
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
