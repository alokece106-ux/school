// ============================================
// JPID PUBLIC SCHOOL — Games Promo Section
// ============================================

import { useTranslation } from 'react-i18next';
import { ArrowRight, Calculator, HelpCircle, Brain, Lightbulb } from 'lucide-react';
import { Button } from '../../../../components/common/ui/Button';
import { useScrollReveal } from '../../../../hooks/useScrollReveal';
import './GamesSection.css';

const GAME_PREVIEWS = [
  { labelKey: 'home.games.mathematics', Icon: Calculator },
  { labelKey: 'home.games.quiz', Icon: HelpCircle },
  { labelKey: 'home.games.memory', Icon: Brain },
  { labelKey: 'home.games.reasoning', Icon: Lightbulb },
];

export function GamesSection() {
  const { t } = useTranslation();
  const { ref, isVisible } = useScrollReveal();

  return (
    <section className="games-promo" aria-label="Learning Games" ref={ref}>
      <div className={`container games-promo__inner ${isVisible ? 'games-promo__inner--visible' : ''}`}>
        <div className="games-promo__content">
          <div className="games-promo__accent-line" />
          <h2 className="games-promo__heading">{t('home.games.heading')}</h2>
          <p className="games-promo__description">{t('home.games.description')}</p>
          <Button as="link" to="/games" variant="accent" size="md">
            {t('home.games.cta')}
            <ArrowRight size={16} />
          </Button>
        </div>

        <div className="games-promo__previews">
          {GAME_PREVIEWS.map(({ labelKey, Icon }, index) => (
            <div
              key={labelKey}
              className="games-promo__preview-card"
              style={{ transitionDelay: `${200 + index * 100}ms` }}
            >
              <div className="games-promo__preview-icon">
                <Icon size={24} />
              </div>
              <span className="games-promo__preview-label">{t(labelKey)}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
