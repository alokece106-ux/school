// ============================================
// JPID PUBLIC SCHOOL — Student Attendance History Page
// ============================================
// Authoritative, mobile-first view of the authenticated
// student's daily attendance records & summary statistics.
// ============================================

import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  XCircle,
  Calendar,
  Percent,
  Filter,
  AlertCircle,
  RotateCcw,
  Loader2,
  BookOpen,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import {
  AttendanceService,
  type StudentAttendanceRecordsResponse,
} from '../../services/attendance/attendanceService';
import { CardDotPattern } from './StudentCornerIllustrations';
import './StudentAttendance.css';

export function StudentAttendance() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();

  const currentYear = new Date().getFullYear();

  // Filter state
  const [selectedMonth, setSelectedMonth] = useState<number | 'all'>('all');
  const [selectedYear, setSelectedYear] = useState<number | 'all'>(currentYear);

  // Data & loading state
  const [data, setData] = useState<StudentAttendanceRecordsResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Month names for localized dropdown
  const monthNames = useMemo(() => {
    if (i18n.language === 'hi') {
      return [
        'जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून',
        'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर',
      ];
    }
    return [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
  }, [i18n.language]);

  // Year choices (current year and adjacent years)
  const availableYears = useMemo(() => {
    return [currentYear, currentYear - 1, currentYear - 2];
  }, [currentYear]);

  // Fetch records whenever filters change
  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);
    setError(null);

    const filterPayload: { month?: number; year?: number } = {};
    if (selectedYear !== 'all') {
      filterPayload.year = selectedYear;
    }
    if (selectedMonth !== 'all') {
      filterPayload.month = selectedMonth;
      // If month is specified but year was 'all', default to current year
      if (selectedYear === 'all') {
        filterPayload.year = currentYear;
      }
    }

    AttendanceService.getMyAttendanceRecords(filterPayload)
      .then((res) => {
        if (isMounted) {
          setData(res);
        }
      })
      .catch((err) => {
        if (isMounted) {
          console.error('[StudentAttendance] Error loading records:', err);
          setError(err.message || t('student.attendance.errorLoading', 'Failed to load attendance records.'));
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [selectedMonth, selectedYear, currentYear, t]);

  // Helper for formatting date (e.g. 08 Nov 2026)
  const formatLocalizedDate = (dateStr: string) => {
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const dateObj = new Date(y, m - 1, d);
      return new Intl.DateTimeFormat(i18n.language === 'hi' ? 'hi-IN' : 'en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(dateObj);
    } catch {
      return dateStr;
    }
  };

  // Helper for localized day of week
  const getLocalizedDay = (dayIndex: number) => {
    const daysEn = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const daysHi = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
    return i18n.language === 'hi' ? daysHi[dayIndex] || daysEn[dayIndex] : daysEn[dayIndex];
  };

  const handleResetFilters = () => {
    setSelectedMonth('all');
    setSelectedYear(currentYear);
  };

  const summary = data?.summary || {
    totalClasses: 0,
    present: 0,
    absent: 0,
    percentage: 0,
  };

  const records = data?.records || [];
  const isFiltered = selectedMonth !== 'all' || selectedYear !== currentYear;

  const studentName = user?.name || user?.studentRecord?.name || '';
  const studentClass = user?.studentRecord?.class
    ? `Class ${user.studentRecord.class}${user.studentRecord.section ? ` - ${user.studentRecord.section}` : ''}`
    : '';

  return (
    <div className="student-att-page">
      {/* Top Navigation & Back Button */}
      <div className="student-att-page__top-nav">
        <button
          type="button"
          className="student-att-page__back-btn"
          onClick={() => navigate('/student/dashboard')}
          aria-label={t('student.attendance.backToDashboard', 'Back to Dashboard')}
        >
          <ArrowLeft size={18} className="student-att-page__back-icon" />
          <span>{t('student.attendance.backToDashboard', 'Back to Dashboard')}</span>
        </button>

        {studentClass && (
          <div className="student-att-page__class-badge">
            <BookOpen size={14} />
            <span>{studentClass}</span>
          </div>
        )}
      </div>

      {/* Page Header */}
      <header className="student-att-page__header">
        <div className="student-att-page__header-badge">
          <CalendarCheck size={14} className="student-att-page__badge-icon" />
          <span>{t('student.corner.attendance.title', 'Attendance')}</span>
        </div>
        <h1 className="student-att-page__title">
          {t('student.attendance.title', 'My Attendance')}
        </h1>
        <p className="student-att-page__subtitle">
          {t(
            'student.attendance.subtitle',
            'Track your daily attendance history and academic presence record'
          )}
          {studentName ? ` • ${studentName}` : ''}
        </p>
      </header>

      {/* Top Summary Card (Strictly 4 metrics: Total Classes, Present, Absent, % Attendance) */}
      <section className="student-att-summary-card" aria-label={t('student.attendance.summaryTitle', 'Attendance Overview')}>
        <CardDotPattern className="student-att-summary-card__dots" />
        <div className="student-att-summary-card__header">
          <div className="student-att-summary-card__icon-box" aria-hidden="true">
            <CalendarCheck size={22} />
          </div>
          <div>
            <h2 className="student-att-summary-card__title">
              {t('student.attendance.summaryTitle', 'Attendance Overview')}
            </h2>
            <span className="student-att-summary-card__period">
              {selectedMonth !== 'all'
                ? `${monthNames[(selectedMonth as number) - 1]} ${selectedYear !== 'all' ? selectedYear : ''}`
                : selectedYear !== 'all'
                ? `${t('student.attendance.allMonths', 'All Months')} ${selectedYear}`
                : t('student.attendance.allMonths', 'All Months')}
            </span>
          </div>
        </div>

        <div className="student-att-summary-grid">
          {/* 1. Total Classes */}
          <div className="student-att-stat-box student-att-stat-box--total">
            <div className="student-att-stat-box__top">
              <span className="student-att-stat-box__label">
                {t('student.attendance.totalClasses', 'Total Classes')}
              </span>
              <Calendar size={16} className="student-att-stat-box__icon" />
            </div>
            <span className="student-att-stat-box__value">
              {isLoading ? '—' : summary.totalClasses}
            </span>
          </div>

          {/* 2. Present */}
          <div className="student-att-stat-box student-att-stat-box--present">
            <div className="student-att-stat-box__top">
              <span className="student-att-stat-box__label">
                {t('student.attendance.present', 'Present')}
              </span>
              <CheckCircle2 size={16} className="student-att-stat-box__icon" />
            </div>
            <span className="student-att-stat-box__value">
              {isLoading ? '—' : summary.present}
            </span>
          </div>

          {/* 3. Absent */}
          <div className="student-att-stat-box student-att-stat-box--absent">
            <div className="student-att-stat-box__top">
              <span className="student-att-stat-box__label">
                {t('student.attendance.absent', 'Absent')}
              </span>
              <XCircle size={16} className="student-att-stat-box__icon" />
            </div>
            <span className="student-att-stat-box__value">
              {isLoading ? '—' : summary.absent}
            </span>
          </div>

          {/* 4. % Attendance */}
          <div className="student-att-stat-box student-att-stat-box--percent">
            <div className="student-att-stat-box__top">
              <span className="student-att-stat-box__label">
                {t('student.attendance.percentage', '% Attendance')}
              </span>
              <Percent size={16} className="student-att-stat-box__icon" />
            </div>
            <span className="student-att-stat-box__value">
              {isLoading ? '—' : `${summary.percentage}%`}
            </span>
          </div>
        </div>
      </section>

      {/* Compact Month/Year Filter Strip */}
      <section className="student-att-filter-section" aria-label="Attendance Filters">
        <div className="student-att-filter-container">
          <div className="student-att-filter-label-group">
            <Filter size={16} className="student-att-filter-icon" />
            <span className="student-att-filter-heading">
              {t('student.attendance.filterMonth', 'Month')} &amp; {t('student.attendance.filterYear', 'Year')}
            </span>
          </div>

          <div className="student-att-filter-controls">
            {/* Month Dropdown */}
            <div className="student-att-select-wrapper">
              <select
                className="student-att-select"
                value={selectedMonth}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedMonth(val === 'all' ? 'all' : parseInt(val, 10));
                }}
                aria-label={t('student.attendance.filterMonth', 'Month')}
              >
                <option value="all">{t('student.attendance.allMonths', 'All Months')}</option>
                {monthNames.map((name, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            {/* Year Dropdown */}
            <div className="student-att-select-wrapper">
              <select
                className="student-att-select"
                value={selectedYear}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedYear(val === 'all' ? 'all' : parseInt(val, 10));
                }}
                aria-label={t('student.attendance.filterYear', 'Year')}
              >
                <option value="all">{t('student.attendance.filterAll', 'All Years')}</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            {/* Reset button if filtered */}
            {isFiltered && (
              <button
                type="button"
                className="student-att-reset-btn"
                onClick={handleResetFilters}
                title="Reset filters"
                aria-label="Reset filters"
              >
                <RotateCcw size={14} />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Date-wise Attendance Records History (Ordered newest first) */}
      <section className="student-att-history-section" aria-label={t('student.attendance.historyTitle', 'Attendance History')}>
        <div className="student-att-history-header">
          <h2 className="student-att-history-title">
            {t('student.attendance.historyTitle', 'Attendance History')}
          </h2>
          <span className="student-att-history-count">
            {records.length} {records.length === 1 ? 'Record' : 'Records'}
          </span>
        </div>

        {/* Loading State */}
        {isLoading && (
          <div className="student-att-loading-card">
            <Loader2 size={24} className="student-att-spin" />
            <p>{t('student.attendance.loading', 'Loading attendance records...')}</p>
          </div>
        )}

        {/* Error State */}
        {!isLoading && error && (
          <div className="student-att-error-card" role="alert">
            <AlertCircle size={22} className="student-att-error-icon" />
            <div className="student-att-error-content">
              <p className="student-att-error-title">Error</p>
              <p className="student-att-error-desc">{error}</p>
            </div>
            <button
              type="button"
              className="student-att-retry-btn"
              onClick={() => handleResetFilters()}
            >
              Retry
            </button>
          </div>
        )}

        {/* Empty State */}
        {!isLoading && !error && records.length === 0 && (
          <div className="student-att-empty-card">
            <div className="student-att-empty-icon-box" aria-hidden="true">
              <CalendarCheck size={32} />
            </div>
            <h3 className="student-att-empty-title">
              {isFiltered
                ? t('student.attendance.emptyFilterTitle', 'No records for selected period')
                : t('student.attendance.emptyTitle', 'No attendance records recorded yet')}
            </h3>
            <p className="student-att-empty-subtitle">
              {isFiltered
                ? t(
                    'student.attendance.emptyFilterSubtitle',
                    'Try selecting a different month or year to view attendance history.'
                  )
                : t(
                    'student.attendance.emptySubtitle',
                    'Once your teacher marks attendance for your class, your records will appear here.'
                  )}
            </p>
            {isFiltered && (
              <button
                type="button"
                className="student-att-empty-reset-btn"
                onClick={handleResetFilters}
              >
                <RotateCcw size={14} />
                <span>Show All Records</span>
              </button>
            )}
          </div>
        )}

        {/* Records List (Date-wise stacked rows/cards, newest first) */}
        {!isLoading && !error && records.length > 0 && (
          <div className="student-att-records-list">
            {records.map((rec) => {
              const isPresent = rec.status === 'present';
              return (
                <div
                  key={rec.id}
                  className={`student-att-record-card ${
                    isPresent
                      ? 'student-att-record-card--present'
                      : 'student-att-record-card--absent'
                  }`}
                >
                  <div className="student-att-record-card__left">
                    <div
                      className={`student-att-record-card__indicator ${
                        isPresent
                          ? 'student-att-record-card__indicator--present'
                          : 'student-att-record-card__indicator--absent'
                      }`}
                      aria-hidden="true"
                    >
                      {isPresent ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                    </div>
                    <div className="student-att-record-card__date-group">
                      <span className="student-att-record-card__date">
                        {formatLocalizedDate(rec.date)}
                      </span>
                      <span className="student-att-record-card__day">
                        {getLocalizedDay(rec.dayIndex)}
                      </span>
                    </div>
                  </div>

                  <div className="student-att-record-card__right">
                    {/* Status Badge */}
                    <div
                      className={`student-att-status-badge ${
                        isPresent
                          ? 'student-att-status-badge--present'
                          : 'student-att-status-badge--absent'
                      }`}
                    >
                      {isPresent ? (
                        <CheckCircle2 size={13} className="student-att-status-badge__icon" />
                      ) : (
                        <XCircle size={13} className="student-att-status-badge__icon" />
                      )}
                      <span>
                        {isPresent
                          ? t('student.attendance.statusPresent', 'Present')
                          : t('student.attendance.statusAbsent', 'Absent')}
                      </span>
                    </div>

                    {/* Remarks if any */}
                    {rec.remarks && (
                      <div className="student-att-record-card__remarks" title={rec.remarks}>
                        <span>{rec.remarks}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

