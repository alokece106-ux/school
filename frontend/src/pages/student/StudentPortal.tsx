// ============================================
// JPID PUBLIC SCHOOL — Student Portal (Placeholder)
// ============================================

import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { GraduationCap, ArrowLeft } from 'lucide-react';
import { Button } from '../../components/common/ui/Button';
import './Portal.css';

export function StudentPortal() {
  const { t } = useTranslation();

  return (
    <div className="portal">
      <div className="portal__card">
        <div className="portal__icon">
          <GraduationCap size={36} />
        </div>
        <h1 className="portal__title">{t('portal.studentLogin')}</h1>
        <p className="portal__text">{t('portal.placeholder')}</p>
        <Link to="/" style={{ textDecoration: 'none' }}>
          <Button variant="outline" size="md">
            <ArrowLeft size={16} />
            {t('portal.backToWebsite')}
          </Button>
        </Link>
      </div>
    </div>
  );
}
