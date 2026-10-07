// ============================================
// JPID PUBLIC SCHOOL — Principal's Message Section
// ============================================

import { useTranslation } from 'react-i18next';
import { Quote } from 'lucide-react';
import { useScrollReveal } from '../../../../hooks/useScrollReveal';
import './PrincipalSection.css';

export function PrincipalSection() {
  const { t } = useTranslation();
  const { ref, isVisible } = useScrollReveal();

  return (
    <section className="principal" aria-label="Principal's Message" ref={ref}>
      <div className={`container principal__inner ${isVisible ? 'principal__inner--visible' : ''}`}>
        <div className="principal__header">
          <div className="principal__accent-line" />
          <h2 className="principal__heading">{t('home.principal.heading')}</h2>
        </div>

        <div className="principal__content">
          <div className="principal__avatar">
            <div className="principal__avatar-placeholder">
              <Quote size={32} />
            </div>
          </div>

          <div className="principal__message-wrap">
            <blockquote className="principal__message">
              <p>"{t('home.principal.message')}"</p>
            </blockquote>
            <p className="principal__signature">{t('home.principal.signature')}</p>
            <span className="principal__designation">{t('home.principal.designation')}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
