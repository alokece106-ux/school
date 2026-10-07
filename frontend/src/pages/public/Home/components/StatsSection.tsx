// ============================================
// JPID PUBLIC SCHOOL — Stats Section
// ============================================

import { useTranslation } from 'react-i18next';
import { useScrollReveal } from '../../../../hooks/useScrollReveal';
import {
  Calendar,
  GraduationCap,
  Users,
  Award,
} from 'lucide-react';
import './StatsSection.css';

const STATS = [
  { valueKey: 'home.stats.years', labelKey: 'home.stats.yearsLabel', Icon: Calendar },
  { valueKey: 'home.stats.students', labelKey: 'home.stats.studentsLabel', Icon: GraduationCap },
  { valueKey: 'home.stats.teachers', labelKey: 'home.stats.teachersLabel', Icon: Users },
  { valueKey: 'home.stats.results', labelKey: 'home.stats.resultsLabel', Icon: Award },
];

export function StatsSection() {
  const { t } = useTranslation();
  const { ref, isVisible } = useScrollReveal();

  return (
    <section className="stats" aria-label="School Statistics" ref={ref}>
      <div className="container">
        <div className={`stats__grid ${isVisible ? 'stats__grid--visible' : ''}`}>
          {STATS.map(({ valueKey, labelKey, Icon }, index) => (
            <div
              key={valueKey}
              className="stats__card"
              style={{ transitionDelay: `${index * 100}ms` }}
            >
              <div className="stats__icon-wrap">
                <Icon size={24} />
              </div>
              <span className="stats__value">{t(valueKey)}</span>
              <span className="stats__label">{t(labelKey)}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
