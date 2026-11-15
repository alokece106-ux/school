// ============================================
// JPID PUBLIC SCHOOL — Games Page
// ============================================

import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Calculator,
  HelpCircle,
  FlaskConical,
  Brain,
  Lightbulb,
  BookOpen,
  Puzzle,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { PageHeader } from '../../../components/common/ui/PageHeader';
import { GAME_CATEGORIES } from '../../../lib/constants';
import type { GameCategory } from '../../../types';
import './Games.css';

// Map icon names to Lucide components
const ICON_MAP: Record<string, React.ComponentType<{ size?: number }>> = {
  Calculator,
  HelpCircle,
  FlaskConical,
  Brain,
  Lightbulb,
  BookOpen,
  Puzzle,
};

// Map category IDs to available game routes
const PLAYABLE_GAMES: Record<string, { path: string; gameCount: number }> = {
  mathematics: { path: '/games/quick-maths', gameCount: 1 },
  quiz: { path: '/games/gk-quiz', gameCount: 1 },
  reasoning: { path: '/games/reasoning', gameCount: 1 },
};

export function Games() {
  const { t } = useTranslation();

  function renderCategoryCard(category: GameCategory) {
    const IconComponent = ICON_MAP[category.icon] ?? Calculator;
    const playable = PLAYABLE_GAMES[category.id];
    const isStudentOnly = category.accessLevel === 'student';

    return (
      <div key={category.id} className={`games__card ${playable ? 'games__card--playable' : ''}`}>
        <div className="games__card-icon">
          <IconComponent size={24} />
        </div>
        <h3 className="games__card-title">{t(category.nameKey)}</h3>
        <p className="games__card-description">{t(category.descriptionKey)}</p>

        {playable ? (
          <Link to={playable.path} className="games__card-play-link" id={`play-${category.id}`}>
            <span>{t('games.playNow')}</span>
            <ArrowRight size={16} />
          </Link>
        ) : isStudentOnly ? (
          <span className="games__card-badge games__card-badge--locked">
            <Lock size={12} />
            {t('games.studentOnly')}
          </span>
        ) : (
          <span className="games__card-badge">{t('common.comingSoon')}</span>
        )}
      </div>
    );
  }

  return (
    <>
      <PageHeader titleKey="games.title" subtitleKey="games.subtitle" />
      <section className="page-content">
        <div className="container">
          <div className="games__grid">
            {GAME_CATEGORIES.map(renderCategoryCard)}
          </div>
        </div>
      </section>
    </>
  );
}
