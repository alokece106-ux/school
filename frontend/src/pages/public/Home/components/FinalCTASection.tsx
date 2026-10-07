// ============================================
// JPID PUBLIC SCHOOL — Final CTA Section
// ============================================

import { useTranslation } from 'react-i18next';
import { ArrowRight } from 'lucide-react';
import { Button } from '../../../../components/common/ui/Button';
import { useScrollReveal } from '../../../../hooks/useScrollReveal';
import './FinalCTASection.css';

export function FinalCTASection() {
  const { t } = useTranslation();
  const { ref, isVisible } = useScrollReveal();

  return (
    <section className="final-cta" aria-label="Call to Action" ref={ref}>
      <div className="final-cta__bg" />
      <div className={`container final-cta__inner ${isVisible ? 'final-cta__inner--visible' : ''}`}>
        <p className="final-cta__tagline">"{t('home.finalCta.tagline')}"</p>
        <p className="final-cta__values">{t('home.finalCta.values')}</p>
        <Button as="link" to="/admission" variant="accent" size="lg">
          {t('home.finalCta.cta')}
          <ArrowRight size={18} />
        </Button>
      </div>
    </section>
  );
}
