// ============================================
// JPID PUBLIC SCHOOL — Page Header Component
// ============================================

import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import './PageHeader.css';

interface PageHeaderProps {
  titleKey: string;
  subtitleKey?: string;
}

export function PageHeader({ titleKey, subtitleKey }: PageHeaderProps) {
  const { t } = useTranslation();

  return (
    <section className="page-header">
      <div className="container page-header__content animate-fade-in-up">
        <nav className="page-header__breadcrumb" aria-label="Breadcrumb">
          <Link to="/">{t('nav.home')}</Link>
          <ChevronRight size={14} className="page-header__breadcrumb-separator" />
          <span className="page-header__breadcrumb-current">{t(titleKey)}</span>
        </nav>
        <h1 className="page-header__title">{t(titleKey)}</h1>
        {subtitleKey && (
          <p className="page-header__subtitle">{t(subtitleKey)}</p>
        )}
      </div>
    </section>
  );
}
