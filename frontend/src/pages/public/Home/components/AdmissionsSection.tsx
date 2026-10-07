// ============================================
// JPID PUBLIC SCHOOL — Admissions CTA Section
// ============================================

import { useTranslation } from 'react-i18next';
import { ArrowRight } from 'lucide-react';
import { Button } from '../../../../components/common/ui/Button';
import { useScrollReveal } from '../../../../hooks/useScrollReveal';
import './AdmissionsSection.css';

export function AdmissionsSection() {
  const { t } = useTranslation();
  const { ref, isVisible } = useScrollReveal();

  return (
    <section className="admissions-cta" aria-label="Admissions" ref={ref}>
      <div className="admissions-cta__bg" />
      <div className={`container admissions-cta__inner ${isVisible ? 'admissions-cta__inner--visible' : ''}`}>
        <h2 className="admissions-cta__heading">{t('home.admissions.heading')}</h2>
        <p className="admissions-cta__description">{t('home.admissions.description')}</p>
        <div className="admissions-cta__buttons">
          <Button as="link" to="/admission" variant="accent" size="lg">
            {t('home.admissions.cta1')}
            <ArrowRight size={18} />
          </Button>
          <Button as="link" to="/admission" variant="outline-light" size="lg">
            {t('home.admissions.cta2')}
          </Button>
        </div>
      </div>
    </section>
  );
}
