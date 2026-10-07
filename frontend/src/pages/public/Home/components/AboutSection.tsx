// ============================================
// JPID PUBLIC SCHOOL — About Section
// ============================================

import { useTranslation } from 'react-i18next';
import { ArrowRight } from 'lucide-react';
import { Button } from '../../../../components/common/ui/Button';
import { useScrollReveal } from '../../../../hooks/useScrollReveal';
import './AboutSection.css';

export function AboutSection() {
  const { t } = useTranslation();
  const { ref, isVisible } = useScrollReveal();

  return (
    <section className="about-home" aria-label="About JPID" ref={ref}>
      <div className={`container about-home__inner ${isVisible ? 'about-home__inner--visible' : ''}`}>
        <div className="about-home__accent-line" />
        <h2 className="about-home__heading">{t('home.about.heading')}</h2>
        <p className="about-home__description">{t('home.about.description')}</p>
        <Button as="link" to="/about" variant="outline" size="md">
          {t('home.about.cta')}
          <ArrowRight size={16} />
        </Button>
      </div>
    </section>
  );
}
