// ============================================
// JPID PUBLIC SCHOOL — Contact Page
// ============================================

import { useTranslation } from 'react-i18next';
import { MapPin } from 'lucide-react';
import { PageHeader } from '../../../components/common/ui/PageHeader';
import { SCHOOL_INFO } from '../../../lib/constants';

export function Contact() {
  const { t } = useTranslation();
  const { address } = SCHOOL_INFO;

  return (
    <>
      <PageHeader titleKey="contact.title" subtitleKey="contact.subtitle" />
      <section className="page-content">
        <div className="container">
          <div className="page-content__placeholder">
            <div className="page-content__placeholder-icon">
              <MapPin size={28} />
            </div>
            <h2 className="page-content__placeholder-title">{t('contact.address')}</h2>
            <p className="page-content__placeholder-text">
              {address.line1}, {address.city}, {address.state}, {address.country}
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
