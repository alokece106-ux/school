// ============================================
// JPID PUBLIC SCHOOL — Section Placeholder
// ============================================

import { useTranslation } from 'react-i18next';
import './SectionPlaceholder.css';

interface SectionPlaceholderProps {
  titleKey: string;
  index: number;
}

export function SectionPlaceholder({ titleKey, index }: SectionPlaceholderProps) {
  const { t } = useTranslation();
  const isAlt = index % 2 === 1;

  return (
    <section
      className={`section-placeholder ${isAlt ? 'section-placeholder--alt' : ''}`}
    >
      <div className="container section-placeholder__inner">
        <span className="section-placeholder__label">{t('common.comingSoon')}</span>
        <h2 className="section-placeholder__title">{t(titleKey)}</h2>
        <div className="section-placeholder__bar" />
      </div>
    </section>
  );
}
