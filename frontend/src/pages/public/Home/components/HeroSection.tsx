// ============================================
// JPID PUBLIC SCHOOL — Hero Section
// ============================================

import { useTranslation } from 'react-i18next';
import { ArrowRight, GraduationCap } from 'lucide-react';
import { Button } from '../../../../components/common/ui/Button';
import './HeroSection.css';

export function HeroSection() {
  const { t } = useTranslation();

  return (
    <section className="hero" aria-label="Hero">
      {/* Background Image */}
      <div className="hero__bg">
        <img
          src="/images/hero-bg.png"
          alt="JPID Public School Campus"
          className="hero__bg-image"
          loading="eager"
        />
        <div className="hero__overlay" />
      </div>

      {/* Content */}
      <div className="container hero__content">
        <div className="hero__badge animate-fade-in-down">
          <GraduationCap size={16} />
          <span>{t('common.established')}</span>
        </div>

        <h1 className="hero__title animate-fade-in-up">
          {t('hero.headline')}
        </h1>

        <div className="hero__accent-line animate-fade-in animate-delay-2" />

        <p className="hero__tagline animate-fade-in-up animate-delay-2">
          "{t('hero.subheadline')}"
        </p>

        <p className="hero__values animate-fade-in-up animate-delay-3">
          {t('common.coreValues')}
        </p>

        <div className="hero__cta-group animate-fade-in-up animate-delay-4">
          <Button as="link" to="/about" variant="accent" size="lg">
            {t('hero.cta1')}
            <ArrowRight size={18} />
          </Button>
          <Button as="link" to="/admission" variant="outline-light" size="lg">
            {t('hero.cta2')}
          </Button>
        </div>
      </div>

      {/* Scroll Indicator */}
      <div className="hero__scroll-indicator animate-fade-in animate-delay-6">
        <div className="hero__scroll-line" />
      </div>
    </section>
  );
}
