// ============================================
// JPID PUBLIC SCHOOL — Games Page
// ============================================

import { useTranslation } from 'react-i18next';
import { Gamepad2 } from 'lucide-react';
import { PageHeader } from '../../../components/common/ui/PageHeader';
import { GAME_CATEGORIES } from '../../../lib/constants';
import './Games.css';

export function Games() {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader titleKey="games.title" subtitleKey="games.subtitle" />
      <section className="page-content">
        <div className="container">
          <div className="games__grid">
            {GAME_CATEGORIES.map((category) => (
              <div key={category.id} className="games__card">
                <div className="games__card-icon">
                  <Gamepad2 size={24} />
                </div>
                <h3 className="games__card-title">{t(category.nameKey)}</h3>
                <p className="games__card-description">{t(category.descriptionKey)}</p>
                <span className="games__card-badge">{t('common.comingSoon')}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
