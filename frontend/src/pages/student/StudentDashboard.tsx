// ============================================
// JPID PUBLIC SCHOOL — Student Dashboard
// ============================================

import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  User,
  Calendar,
  Award,
  BookOpen,
  Bell,
  FileText,
  CreditCard,
  Folder,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import './StudentDashboard.css';

export function StudentDashboard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const student = user?.studentRecord;

  const initials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .substring(0, 2)
        .toUpperCase()
    : 'ST';

  const featureCards = [
    {
      id: 'attendance',
      icon: Calendar,
      title: t('student.dashboard.features.attendance'),
      description: t('student.dashboard.features.attendanceDesc'),
      accentColor: 'var(--color-accent)',
    },
    {
      id: 'results',
      icon: Award,
      title: t('student.dashboard.features.results'),
      description: t('student.dashboard.features.resultsDesc'),
      accentColor: '#3b82f6',
    },
    {
      id: 'homework',
      icon: BookOpen,
      title: t('student.dashboard.features.homework'),
      description: t('student.dashboard.features.homeworkDesc'),
      accentColor: '#10b981',
    },
    {
      id: 'notices',
      icon: Bell,
      title: t('student.dashboard.features.notices'),
      description: t('student.dashboard.features.noticesDesc'),
      accentColor: '#f59e0b',
    },
    {
      id: 'exams',
      icon: FileText,
      title: t('student.dashboard.features.exams'),
      description: t('student.dashboard.features.examsDesc'),
      accentColor: '#8b5cf6',
    },
    {
      id: 'fees',
      icon: CreditCard,
      title: t('student.dashboard.features.fees'),
      description: t('student.dashboard.features.feesDesc'),
      accentColor: '#ec4899',
      link: '/fee-portal',
    },
    {
      id: 'documents',
      icon: Folder,
      title: t('student.dashboard.features.documents'),
      description: t('student.dashboard.features.documentsDesc'),
      accentColor: '#14b8a6',
    },
  ];

  return (
    <div className="student-dashboard page-container">
      {/* Hero Welcome Card */}
      <section className="student-dashboard__hero" aria-label="Student Overview">
        <div className="student-dashboard__hero-glow" />
        <div className="student-dashboard__hero-content">
          <div className="student-dashboard__avatar-wrap">
            {student?.profilePhotoUrl ? (
              <img
                src={student.profilePhotoUrl}
                alt={user?.name}
                className="student-dashboard__avatar-img"
              />
            ) : (
              <div className="student-dashboard__avatar-fallback">{initials}</div>
            )}
          </div>

          <div className="student-dashboard__welcome-text">
            <div className="student-dashboard__badge">
              <Sparkles size={14} />
              <span>JPID Student Portal</span>
            </div>
            <h1 className="student-dashboard__title">
              {t('student.dashboard.welcome', { name: user?.name || '' })}
            </h1>
            <p className="student-dashboard__subtitle">
              {t('student.dashboard.subtitle')}
            </p>

            <div className="student-dashboard__meta-row">
              <div className="student-dashboard__meta-chip">
                <span className="student-dashboard__chip-label">
                  {t('student.dashboard.class')}:
                </span>
                <span className="student-dashboard__chip-val">
                  {student?.class || '—'}-{student?.section || '—'}
                </span>
              </div>

              <div className="student-dashboard__meta-chip">
                <span className="student-dashboard__chip-label">
                  {t('student.profile.rollNumber')}:
                </span>
                <span className="student-dashboard__chip-val">
                  {student?.rollNumber ?? '—'}
                </span>
              </div>

              <div className="student-dashboard__meta-chip">
                <span className="student-dashboard__chip-label">
                  {t('student.dashboard.admissionNo')}:
                </span>
                <span className="student-dashboard__chip-val">
                  {student?.admissionNumber || '—'}
                </span>
              </div>

              <div className="student-dashboard__meta-chip">
                <span className="student-dashboard__chip-label">Session:</span>
                <span className="student-dashboard__chip-val">
                  {student?.academicSession || '2026–27'}
                </span>
              </div>
            </div>
          </div>

          <div className="student-dashboard__hero-actions">
            <Link to="/student/profile" className="student-dashboard__profile-btn">
              <User size={16} />
              <span>{t('auth.dropdown.myProfile')}</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </section>

      {/* Services & Features Grid */}
      <section className="student-dashboard__grid-section" aria-label="Student Services">
        <h2 className="student-dashboard__section-title">Academic & Portal Services</h2>

        <div className="student-dashboard__grid">
          {featureCards.map((card) => {
            const Icon = card.icon;
            const cardContent = (
              <div key={card.id} className={`student-card${card.link ? ' student-card--active' : ''}`}>
                <div
                  className="student-card__icon-box"
                  style={{ '--card-accent': card.accentColor } as React.CSSProperties}
                >
                  <Icon size={24} />
                </div>
                <div className="student-card__body">
                  <div className="student-card__header">
                    <h3 className="student-card__title">{card.title}</h3>
                    {!card.link && (
                      <span className="student-card__tag">
                        {t('student.dashboard.comingSoon')}
                      </span>
                    )}
                    {card.link && (
                      <span className="student-card__tag student-card__tag--live">
                        Live
                      </span>
                    )}
                  </div>
                  <p className="student-card__desc">{card.description}</p>
                </div>
              </div>
            );

            return card.link ? (
              <Link key={card.id} to={card.link} style={{ textDecoration: 'none' }}>
                {cardContent}
              </Link>
            ) : (
              <React.Fragment key={card.id}>{cardContent}</React.Fragment>
            );
          })}
        </div>
      </section>
    </div>
  );
}
