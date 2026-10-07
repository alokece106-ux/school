// ============================================
// JPID PUBLIC SCHOOL — Values Section
// ============================================

import { useTranslation } from 'react-i18next';
import { BookOpen, Lightbulb, Star } from 'lucide-react';
import { useScrollReveal } from '../../../../hooks/useScrollReveal';
import './ValuesSection.css';

const VALUES = [
  { titleKey: 'home.values.knowledge', descKey: 'home.values.knowledgeDesc', Icon: BookOpen },
  { titleKey: 'home.values.wisdom', descKey: 'home.values.wisdomDesc', Icon: Lightbulb },
  { titleKey: 'home.values.excellence', descKey: 'home.values.excellenceDesc', Icon: Star },
];

export function ValuesSection() {
  const { t } = useTranslation();
  const { ref, isVisible } = useScrollReveal();

  return (
    <section className="values" aria-label="Core Values" ref={ref}>
      <div className="container">
        <h2 className={`values__heading ${isVisible ? 'values__heading--visible' : ''}`}>
          {t('home.values.heading')}
        </h2>
        <div className={`values__grid ${isVisible ? 'values__grid--visible' : ''}`}>
          {VALUES.map(({ titleKey, descKey, Icon }, index) => (
            <div
              key={titleKey}
              className="values__card"
              style={{ transitionDelay: `${index * 150}ms` }}
            >
              <div className="values__card-icon">
                <Icon size={28} />
              </div>
              <h3 className="values__card-title">{t(titleKey)}</h3>
              <p className="values__card-desc">{t(descKey)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
