// ============================================
// JPID PUBLIC SCHOOL — Teachers Directory
// ============================================
// Protected page: Authenticated student / teacher / admin only.
// Displays school faculty members with their qualification,
// subject, contact information, and biography.
// ============================================

import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  GraduationCap,
  BookOpen,
  Mail,
  Phone,
  Search,
  Sparkles,
  UserCheck,
  Calendar,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import type { Teacher } from '../../types';
import { getActiveTeachers } from '../../services/teachers/teacherService';
import './Teachers.css';

export function Teachers() {
  const { t } = useTranslation();
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');

  const fetchTeachers = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await getActiveTeachers();
      setTeachers(data);
    } catch (err) {
      setError(t('teachers.fetchError'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTeachers();
  }, []);

  // Extract unique subjects for filter dropdown
  const subjects = Array.from(new Set(teachers.map((t) => t.subject)));

  // Filter teachers based on search query & subject
  const filteredTeachers = teachers.filter((teacher) => {
    const matchesSearch =
      teacher.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      teacher.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
      teacher.qualification.toLowerCase().includes(searchQuery.toLowerCase()) ||
      teacher.designation.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesSubject = selectedSubject === 'all' || teacher.subject === selectedSubject;

    return matchesSearch && matchesSubject;
  });

  return (
    <div className="teachers-page page-container">
      {/* Hero Banner */}
      <section className="teachers-hero" aria-label="Teachers Header">
        <div className="teachers-hero__glow" />
        <div className="teachers-hero__content">
          <div className="teachers-hero__badge">
            <Sparkles size={14} />
            <span>{t('teachers.badge')}</span>
          </div>
          <h1 className="teachers-hero__title">{t('teachers.title')}</h1>
          <p className="teachers-hero__subtitle">{t('teachers.subtitle')}</p>

          <div className="teachers-hero__stats">
            <div className="teachers-hero__stat">
              <span className="teachers-hero__stat-num">{teachers.length}</span>
              <span className="teachers-hero__stat-label">{t('teachers.stats.total')}</span>
            </div>
            <div className="teachers-hero__stat-divider" />
            <div className="teachers-hero__stat">
              <span className="teachers-hero__stat-num">100%</span>
              <span className="teachers-hero__stat-label">{t('teachers.stats.qualified')}</span>
            </div>
            <div className="teachers-hero__stat-divider" />
            <div className="teachers-hero__stat">
              <span className="teachers-hero__stat-num">15+</span>
              <span className="teachers-hero__stat-label">{t('teachers.stats.avgExp')}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <section className="teachers-controls">
        <div className="teachers-controls__search">
          <Search size={18} className="teachers-controls__search-icon" />
          <input
            type="text"
            className="teachers-controls__input"
            placeholder={t('teachers.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="teachers-controls__filter">
          <label htmlFor="subject-filter" className="teachers-controls__filter-label">
            {t('teachers.filterBySubject')}:
          </label>
          <select
            id="subject-filter"
            className="teachers-controls__select"
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
          >
            <option value="all">{t('teachers.allSubjects')}</option>
            {subjects.map((subj) => (
              <option key={subj} value={subj}>
                {subj}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Main Content Area */}
      {loading ? (
        <div className="teachers-loading">
          <RefreshCw size={28} className="teachers-loading__spinner" />
          <p>{t('common.loading')}</p>
        </div>
      ) : error ? (
        <div className="teachers-error">
          <AlertCircle size={28} />
          <p>{error}</p>
          <button className="teachers-error__btn" onClick={fetchTeachers}>
            {t('teachers.retry')}
          </button>
        </div>
      ) : filteredTeachers.length === 0 ? (
        <div className="teachers-empty">
          <UserCheck size={36} />
          <h3>{t('teachers.noMatchTitle')}</h3>
          <p>{t('teachers.noMatchDesc')}</p>
        </div>
      ) : (
        <section className="teachers-grid" aria-label="Teachers List">
          {filteredTeachers.map((teacher) => {
            const initials = teacher.name
              .split(' ')
              .map((n) => n[0])
              .join('')
              .substring(0, 2)
              .toUpperCase();

            return (
              <article key={teacher.id} className="teacher-card">
                <div className="teacher-card__header">
                  <div className="teacher-card__avatar">
                    {teacher.photoUrl ? (
                      <img
                        src={teacher.photoUrl}
                        alt={teacher.name}
                        className="teacher-card__photo"
                      />
                    ) : (
                      <span className="teacher-card__initials">{initials}</span>
                    )}
                  </div>
                  <div className="teacher-card__badge">{teacher.designation}</div>
                </div>

                <div className="teacher-card__body">
                  <h3 className="teacher-card__name">{teacher.name}</h3>
                  <div className="teacher-card__subject-tag">
                    <BookOpen size={14} />
                    <span>{teacher.subject}</span>
                  </div>

                  <div className="teacher-card__details">
                    <div className="teacher-card__detail-item">
                      <GraduationCap size={15} className="teacher-card__detail-icon" />
                      <span>{teacher.qualification}</span>
                    </div>

                    {teacher.joinedYear && (
                      <div className="teacher-card__detail-item">
                        <Calendar size={15} className="teacher-card__detail-icon" />
                        <span>
                          {t('teachers.teachingSince', { year: teacher.joinedYear })}
                        </span>
                      </div>
                    )}
                  </div>

                  {teacher.bio && <p className="teacher-card__bio">{teacher.bio}</p>}

                  {/* Contact section — authenticated verified view */}
                  {(teacher.contactEmail || teacher.contactPhone) && (
                    <div className="teacher-card__contact">
                      {teacher.contactEmail && (
                        <a
                          href={`mailto:${teacher.contactEmail}`}
                          className="teacher-card__contact-link"
                          title="Send Email"
                        >
                          <Mail size={14} />
                          <span>{teacher.contactEmail}</span>
                        </a>
                      )}
                      {teacher.contactPhone && (
                        <a
                          href={`tel:${teacher.contactPhone}`}
                          className="teacher-card__contact-link"
                          title="Call Phone"
                        >
                          <Phone size={14} />
                          <span>{teacher.contactPhone}</span>
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
