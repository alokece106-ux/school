// ============================================
// JPID PUBLIC SCHOOL — Student Dashboard
// ============================================

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  User,
  Calendar,
  Award,
  BookOpen,
  Bell,
  CreditCard,
  ArrowRight,
  Sparkles,
  Phone,
  MapPin,
  Users,
  Hash,
  GraduationCap,
  MessageSquareWarning,
  KeyRound,
  IdCard,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { studentService } from '../../services/students/studentService';
import type { StudentRecord } from '../../types';
import './StudentDashboard.css';

export function StudentDashboard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [profile, setProfile] = useState<StudentRecord | null>(user?.studentRecord || null);
  const [isLoading, setIsLoading] = useState<boolean>(!user?.studentRecord);

  useEffect(() => {
    let isMounted = true;

    studentService
      .getMyStudentProfile()
      .then((data) => {
        if (isMounted && data) {
          setProfile(data);
        }
      })
      .catch((err) => {
        console.warn('[StudentDashboard] Error loading live profile:', err);
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const student = profile || user?.studentRecord;

  const initials = (student?.name || user?.name || 'ST')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  const featureCards = [
    {
      id: 'fees',
      icon: CreditCard,
      title: t('student.dashboard.features.fees', 'Fee Portal'),
      description: t('student.dashboard.features.feesDesc', 'View your month-wise tuition ledger, due balances, and payment receipts.'),
      accentColor: '#10b981',
      link: '/fee-portal',
      isLive: true,
    },
    {
      id: 'complaints',
      icon: MessageSquareWarning,
      title: t('nav.complain', 'Submit a Complaint'),
      description: 'Submit confidential suggestions, grievances, or feedback directly to school administration.',
      accentColor: '#f59e0b',
      link: '/complaints',
      isLive: true,
    },
    {
      id: 'password',
      icon: KeyRound,
      title: t('auth.changePassword.title', 'Set Your New Password'),
      description: 'Update your portal password to keep your student account secure.',
      accentColor: '#8b5cf6',
      link: '/student/change-password',
      isLive: true,
    },
    {
      id: 'profile',
      icon: User,
      title: t('auth.dropdown.myProfile', 'My Profile'),
      description: 'Manage your profile photograph and review your student identity card.',
      accentColor: 'var(--color-accent)',
      link: '/student/profile',
      isLive: true,
    },
    {
      id: 'attendance',
      icon: Calendar,
      title: t('student.dashboard.features.attendance', 'Attendance Tracking'),
      description: t('student.dashboard.features.attendanceDesc', 'Monthly attendance records and leave status.'),
      accentColor: '#3b82f6',
      isLive: false,
    },
    {
      id: 'results',
      icon: Award,
      title: t('student.dashboard.features.results', 'Report Cards & Marks'),
      description: t('student.dashboard.features.resultsDesc', 'Terminal assessment grades and report cards.'),
      accentColor: '#3b82f6',
      isLive: false,
    },
    {
      id: 'homework',
      icon: BookOpen,
      title: t('student.dashboard.features.homework', 'Homework & Assignments'),
      description: t('student.dashboard.features.homeworkDesc', 'Daily subject homework assignments and syllabus.'),
      accentColor: '#10b981',
      isLive: false,
    },
    {
      id: 'notices',
      icon: Bell,
      title: t('student.dashboard.features.notices', 'Notices & Circulars'),
      description: t('student.dashboard.features.noticesDesc', 'Important school announcements and exam dates.'),
      accentColor: '#f59e0b',
      isLive: false,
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
                alt={student?.name || user?.name}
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
              {t('student.dashboard.welcome', { name: student?.name || user?.name || 'Student' })}
            </h1>
            <p className="student-dashboard__subtitle">
              {t('student.dashboard.subtitle', 'Welcome to your official JPID Public School student dashboard.')}
            </p>

            <div className="student-dashboard__meta-row">
              <div className="student-dashboard__meta-chip">
                <span className="student-dashboard__chip-label">{t('student.dashboard.admissionNo', 'Admission No')}:</span>
                <span className="student-dashboard__chip-val">
                  {student?.admissionNumber || 'Not available'}
                </span>
              </div>

              <div className="student-dashboard__meta-chip">
                <span className="student-dashboard__chip-label">{t('student.dashboard.class', 'Class')}:</span>
                <span className="student-dashboard__chip-val">
                  {student?.class ? `Class ${student.class}${student.section ? `-${student.section}` : ''}` : 'Not available'}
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
            <Link to="/fee-portal" className="student-dashboard__profile-btn">
              <CreditCard size={16} />
              <span>{t('nav.feePortal', 'Fee Portal')}</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </section>

      {/* Official Student Information Card */}
      <section className="student-dashboard__info-card" aria-label="Student Record Details">
        <div className="student-info-card__header">
          <div className="student-info-card__header-left">
            <div className="student-info-card__icon">
              <IdCard size={22} />
            </div>
            <div>
              <h2 className="student-info-card__title">Student Information</h2>
              <p className="student-info-card__subtitle">
                Official verified database record derived from your authenticated student session
              </p>
            </div>
          </div>
          {isLoading && (
            <div className="student-info-card__loading">
              <RefreshCw size={15} className="student-spin" />
              <span>Updating live records...</span>
            </div>
          )}
        </div>

        <div className="student-info-card__grid">
          {/* 1. Student Name */}
          <div className="student-info-item">
            <div className="student-info-item__icon-wrap">
              <User size={18} />
            </div>
            <div className="student-info-item__content">
              <span className="student-info-item__label">Student Name</span>
              <span className={`student-info-item__val ${!student?.name ? 'student-info-item__val--na' : ''}`}>
                {student?.name || 'Not available'}
              </span>
            </div>
          </div>

          {/* 2. Admission Number */}
          <div className="student-info-item">
            <div className="student-info-item__icon-wrap">
              <Hash size={18} />
            </div>
            <div className="student-info-item__content">
              <span className="student-info-item__label">Admission Number</span>
              <span className={`student-info-item__val ${!student?.admissionNumber ? 'student-info-item__val--na' : ''}`}>
                {student?.admissionNumber || 'Not available'}
              </span>
            </div>
          </div>

          {/* 3. Class */}
          <div className="student-info-item">
            <div className="student-info-item__icon-wrap">
              <GraduationCap size={18} />
            </div>
            <div className="student-info-item__content">
              <span className="student-info-item__label">Class</span>
              <span className={`student-info-item__val ${!student?.class ? 'student-info-item__val--na' : ''}`}>
                {student?.class ? `Class ${student.class}` : 'Not available'}
              </span>
            </div>
          </div>

          {/* 4. Section */}
          <div className="student-info-item">
            <div className="student-info-item__icon-wrap">
              <BookOpen size={18} />
            </div>
            <div className="student-info-item__content">
              <span className="student-info-item__label">Section</span>
              <span className={`student-info-item__val ${!student?.section ? 'student-info-item__val--na' : ''}`}>
                {student?.section || 'Not available'}
              </span>
            </div>
          </div>

          {/* 5. Roll Number */}
          <div className="student-info-item">
            <div className="student-info-item__icon-wrap">
              <Award size={18} />
            </div>
            <div className="student-info-item__content">
              <span className="student-info-item__label">Roll Number</span>
              <span
                className={`student-info-item__val ${
                  student?.rollNumber == null ? 'student-info-item__val--na' : ''
                }`}
              >
                {student?.rollNumber != null ? student.rollNumber : 'Not available'}
              </span>
            </div>
          </div>

          {/* 6. Parent/Guardian Name */}
          <div className="student-info-item">
            <div className="student-info-item__icon-wrap">
              <Users size={18} />
            </div>
            <div className="student-info-item__content">
              <span className="student-info-item__label">Parent / Guardian Name</span>
              <span className={`student-info-item__val ${!student?.parentName ? 'student-info-item__val--na' : ''}`}>
                {student?.parentName || 'Not available'}
              </span>
            </div>
          </div>

          {/* 7. Registered Mobile Number */}
          <div className="student-info-item">
            <div className="student-info-item__icon-wrap">
              <Phone size={18} />
            </div>
            <div className="student-info-item__content">
              <span className="student-info-item__label">Registered Mobile Number</span>
              <span className={`student-info-item__val ${!student?.mobileNumber ? 'student-info-item__val--na' : ''}`}>
                {student?.mobileNumber || 'Not available'}
              </span>
            </div>
          </div>

          {/* 8. Address */}
          <div className="student-info-item">
            <div className="student-info-item__icon-wrap">
              <MapPin size={18} />
            </div>
            <div className="student-info-item__content">
              <span className="student-info-item__label">Address</span>
              <span className={`student-info-item__val ${!student?.address ? 'student-info-item__val--na' : ''}`}>
                {student?.address || 'Not available'}
              </span>
            </div>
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
                    {card.isLive ? (
                      <span className="student-card__tag student-card__tag--live">Live</span>
                    ) : (
                      <span className="student-card__tag">{t('student.dashboard.comingSoon', 'Coming Soon')}</span>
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
