// ============================================
// JPID PUBLIC SCHOOL — Academic Section (Homepage & Public Page)
// ============================================

import { useTranslation } from 'react-i18next';
import {
  Languages,
  Sparkles,
  Puzzle,
  Award,
  GraduationCap,
  ClipboardCheck,
  CalendarCheck,
  Users,
} from 'lucide-react';
import activityImg from '../../../../assets/activity_learning.jpg';
import './AcademicSection.css';

export function AcademicSection() {
  const { t } = useTranslation();

  const academicPillars = [
    {
      id: 'medium',
      icon: Languages,
      titleKey: 'academics.pillars.medium.title',
      descKey: 'academics.pillars.medium.desc',
      accentColor: 'var(--color-secondary)',
      image: '/images/academics/bilingual_education.jpg',
    },
    {
      id: 'youngLearners',
      icon: Sparkles,
      titleKey: 'academics.pillars.youngLearners.title',
      descKey: 'academics.pillars.youngLearners.desc',
      accentColor: '#ec4899',
      image: '/images/academics/young_learners.jpg',
    },
    {
      id: 'activityLearning',
      icon: Puzzle,
      titleKey: 'academics.pillars.activityLearning.title',
      descKey: 'academics.pillars.activityLearning.desc',
      accentColor: '#10b981',
      image: activityImg,
    },
    {
      id: 'boardResults',
      icon: Award,
      titleKey: 'academics.pillars.boardResults.title',
      descKey: 'academics.pillars.boardResults.desc',
      accentColor: 'var(--color-accent)',
      highlight: true,
      image: '/images/academics/board_results.jpg',
    },
    {
      id: 'boardSupport',
      icon: GraduationCap,
      titleKey: 'academics.pillars.boardSupport.title',
      descKey: 'academics.pillars.boardSupport.desc',
      accentColor: '#3b82f6',
      image: '/images/academics/computer_education.jpg',
    },
    {
      id: 'homeworkAssessment',
      icon: ClipboardCheck,
      titleKey: 'academics.pillars.homeworkAssessment.title',
      descKey: 'academics.pillars.homeworkAssessment.desc',
      accentColor: '#8b5cf6',
      image: '/images/academics/homework_assessment.jpg',
    },
    {
      id: 'timelyExams',
      icon: CalendarCheck,
      titleKey: 'academics.pillars.timelyExams.title',
      descKey: 'academics.pillars.timelyExams.desc',
      accentColor: '#f59e0b',
      image: '/images/academics/exam_handwriting.jpg',
    },
    {
      id: 'ptm',
      icon: Users,
      titleKey: 'academics.pillars.ptm.title',
      descKey: 'academics.pillars.ptm.desc',
      accentColor: '#14b8a6',
      image: '/images/academics/ptm_meeting.jpg',
    },
  ];

  return (
    <section className="academic-section" aria-label="Academic Overview">
      <div className="container">
        {/* Section Header */}
        <div className="academic-section__header">
          <div className="academic-section__badge">
            <Sparkles size={14} />
            <span>{t('academics.badge')}</span>
          </div>
          <h2 className="academic-section__title">{t('academics.heroTitle')}</h2>
          <p className="academic-section__subtitle">{t('academics.heroSubtitle')}</p>
        </div>

        {/* Academic Pillars Grid */}
        <div className="academic-grid">
          {academicPillars.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <article
                key={pillar.id}
                className={`academic-card ${pillar.highlight ? 'academic-card--highlight' : ''}`}
              >
                {pillar.image && (
                  <div className="academic-card__image-wrap">
                    <img
                      src={pillar.image}
                      alt={t(pillar.titleKey)}
                      className="academic-card__image"
                      loading="lazy"
                    />
                    <div className="academic-card__image-overlay" />
                  </div>
                )}

                <div className="academic-card__body">
                  <div
                    className="academic-card__icon-box"
                    style={{ '--pillar-accent': pillar.accentColor } as React.CSSProperties}
                  >
                    <Icon size={22} />
                  </div>

                  <h3 className="academic-card__title">{t(pillar.titleKey)}</h3>
                  <p className="academic-card__desc">{t(pillar.descKey)}</p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
