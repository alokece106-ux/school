// ============================================
// JPID PUBLIC SCHOOL — Admin Attendance Management
// ============================================

import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CalendarCheck,
  Calendar,
  Users,
  CheckCircle2,
  XCircle,
  Percent,
  Save,
  ArrowLeft,
  RotateCcw,
  Loader2,
  AlertCircle,
  Clock,
  Sparkles,
} from 'lucide-react';
import { Button } from '../../../components/common/ui/Button';
import {
  AttendanceService,
  type SchoolAttendanceSummary,
  type ClassAttendanceSummaryItem,
  type StudentAttendanceDetailItem,
} from '../../../services/attendance/attendanceService';
import './AttendanceManagement.css';

export function AttendanceManagement() {
  const { t } = useTranslation();

  // Selected date (defaults to current local date YYYY-MM-DD)
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });

  // Overview Data
  const [schoolSummary, setSchoolSummary] = useState<SchoolAttendanceSummary | null>(null);
  const [classSummaries, setClassSummaries] = useState<ClassAttendanceSummaryItem[]>([]);
  const [isOverviewLoading, setIsOverviewLoading] = useState<boolean>(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  // Selected Class Detailed View
  const [selectedClass, setSelectedClass] = useState<ClassAttendanceSummaryItem | null>(null);
  const [roster, setRoster] = useState<StudentAttendanceDetailItem[]>([]);
  const [isDetailsLoading, setIsDetailsLoading] = useState<boolean>(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState<string | null>(null);

  // 1. Fetch Overview (School Summary + Class Summaries) for Selected Date
  const loadOverviewData = useCallback(async (dateToLoad: string) => {
    setIsOverviewLoading(true);
    setOverviewError(null);

    try {
      const [summary, classes] = await Promise.all([
        AttendanceService.getSchoolSummary(dateToLoad),
        AttendanceService.getClassSummaries(dateToLoad),
      ]);
      setSchoolSummary(summary);
      setClassSummaries(classes);
    } catch (err: any) {
      console.error('[AttendanceManagement] Failed to fetch overview:', err);
      setOverviewError(err?.message || 'Could not load attendance summaries. Please try again.');
    } finally {
      setIsOverviewLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverviewData(selectedDate);
  }, [selectedDate, loadOverviewData]);

  // 2. Load Detailed Class Roster
  const loadClassRoster = useCallback(
    async (cls: ClassAttendanceSummaryItem, dateToLoad: string) => {
      setSelectedClass(cls);
      setIsDetailsLoading(true);
      setDetailsError(null);
      setSaveSuccessNotice(null);

      try {
        const details = await AttendanceService.getClassDetails(cls.classId, dateToLoad);
        setRoster(details.students || []);
      } catch (err: any) {
        console.error('[AttendanceManagement] Failed to fetch class roster:', err);
        setDetailsError(err?.message || 'Failed to retrieve class attendance roster.');
        setRoster([]);
      } finally {
        setIsDetailsLoading(false);
      }
    },
    []
  );

  // Re-fetch detailed roster if date changes while a class is open
  useEffect(() => {
    if (selectedClass) {
      loadClassRoster(selectedClass, selectedDate);
    }
  }, [selectedDate]);

  // Handle Date Change
  const handleDateChange = (newDate: string) => {
    if (!newDate) return;
    setSelectedDate(newDate);
  };

  const handleResetToToday = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    setSelectedDate(`${year}-${month}-${day}`);
  };

  // Toggle Single Student Status
  const handleStatusChange = (studentId: string, status: 'present' | 'absent') => {
    setRoster((prev) =>
      prev.map((s) => (s.studentId === studentId ? { ...s, status } : s))
    );
  };

  // Bulk Status Mark
  const handleMarkAll = (status: 'present' | 'absent') => {
    setRoster((prev) => prev.map((s) => ({ ...s, status })));
  };

  // Save Attendance to Backend
  const handleSaveAttendance = async () => {
    if (!selectedClass || roster.length === 0) return;

    // Verify all students have a status selected; default unselected to 'present' if saving
    const unselected = roster.filter((s) => !s.status);
    let preparedRoster = roster;
    if (unselected.length > 0) {
      preparedRoster = roster.map((s) => ({
        ...s,
        status: s.status || 'present',
      }));
      setRoster(preparedRoster);
    }

    setIsSaving(true);
    setSaveSuccessNotice(null);
    setDetailsError(null);

    try {
      const records = preparedRoster.map((s) => ({
        studentId: s.studentId,
        status: s.status as 'present' | 'absent',
      }));

      const res = await AttendanceService.saveAttendance({
        date: selectedDate,
        classId: selectedClass.classId,
        records,
      });

      setSaveSuccessNotice(res.message || 'Attendance saved successfully.');

      // Refresh overview in background so cards and counts update immediately
      await loadOverviewData(selectedDate);

      // Update current selected class object
      setClassSummaries((prev) => {
        const updated = prev.map((c) => {
          if (c.classId === selectedClass.classId) {
            const present = records.filter((r) => r.status === 'present').length;
            const absent = records.filter((r) => r.status === 'absent').length;
            const pct = Math.round((present / (present + absent)) * 100);
            return {
              ...c,
              isSubmitted: true,
              presentCount: present,
              absentCount: absent,
              attendancePercentage: pct,
            };
          }
          return c;
        });
        return updated;
      });

      // Clear notice after 5 seconds
      setTimeout(() => {
        setSaveSuccessNotice(null);
      }, 5000);
    } catch (err: any) {
      console.error('[AttendanceManagement] Save error:', err);
      setDetailsError(err?.message || 'Failed to save attendance. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  // Compute live counts in detail view
  const currentPresentCount = roster.filter((r) => r.status === 'present').length;
  const currentAbsentCount = roster.filter((r) => r.status === 'absent').length;

  return (
    <div className="admin-attendance">
      {/* 1. Header Toolbar with Unified Date Picker */}
      <div className="admin-attendance__header">
        <div className="admin-attendance__header-info">
          <h1 className="admin-attendance__title">
            <CalendarCheck size={26} color="var(--color-primary)" />
            <span>{t('admin.attendance.title', 'Attendance Management')}</span>
          </h1>
          <p className="admin-attendance__subtitle">
            {t('admin.attendance.subtitle', 'Authoritative attendance records, daily classroom submissions, and school-wide verification.')}
          </p>
        </div>

        <div className="admin-attendance__date-toolbar">
          <div className="admin-attendance__date-group">
            <Calendar size={16} color="var(--color-text-muted)" />
            <span className="admin-attendance__date-label">Date:</span>
            <input
              type="date"
              className="admin-attendance__date-input"
              value={selectedDate}
              onChange={(e) => handleDateChange(e.target.value)}
              aria-label="Select Attendance Date"
            />
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={handleResetToToday}
          >
            Today
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => loadOverviewData(selectedDate)}
            disabled={isOverviewLoading}
          >
            <RotateCcw size={16} className={isOverviewLoading ? 'spin' : ''} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {overviewError && (
        <div className="admin-attendance-alert admin-attendance-alert--error" role="alert">
          <AlertCircle size={18} />
          <span>{overviewError}</span>
        </div>
      )}

      {/* 2. Overall School Summary Cards */}
      <div className="admin-attendance__summary-grid">
        {/* Card 1: Total Enrolled */}
        <div className="admin-attendance-card">
          <div className="admin-attendance-card__icon-wrap admin-attendance-card__icon-wrap--enrolled">
            <Users size={24} />
          </div>
          <div className="admin-attendance-card__content">
            <span className="admin-attendance-card__value">
              {isOverviewLoading ? '—' : schoolSummary?.totalStudents ?? 0}
            </span>
            <span className="admin-attendance-card__label">Total Enrolled</span>
            <span className="admin-attendance-card__subtext">Active student records</span>
          </div>
        </div>

        {/* Card 2: Total Present */}
        <div className="admin-attendance-card">
          <div className="admin-attendance-card__icon-wrap admin-attendance-card__icon-wrap--present">
            <CheckCircle2 size={24} />
          </div>
          <div className="admin-attendance-card__content">
            <span className="admin-attendance-card__value" style={{ color: '#16a34a' }}>
              {isOverviewLoading ? '—' : schoolSummary?.totalPresent ?? 0}
            </span>
            <span className="admin-attendance-card__label">Total Present</span>
            <span className="admin-attendance-card__subtext">Marked Present today</span>
          </div>
        </div>

        {/* Card 3: Total Absent */}
        <div className="admin-attendance-card">
          <div className="admin-attendance-card__icon-wrap admin-attendance-card__icon-wrap--absent">
            <XCircle size={24} />
          </div>
          <div className="admin-attendance-card__content">
            <span className="admin-attendance-card__value" style={{ color: '#ef4444' }}>
              {isOverviewLoading ? '—' : schoolSummary?.totalAbsent ?? 0}
            </span>
            <span className="admin-attendance-card__label">Total Absent</span>
            <span className="admin-attendance-card__subtext">Marked Absent today</span>
          </div>
        </div>

        {/* Card 4: Attendance Rate */}
        <div className="admin-attendance-card">
          <div className="admin-attendance-card__icon-wrap admin-attendance-card__icon-wrap--rate">
            <Percent size={24} />
          </div>
          <div className="admin-attendance-card__content">
            <span className="admin-attendance-card__value" style={{ color: '#9333ea' }}>
              {isOverviewLoading ? '—' : `${schoolSummary?.attendancePercentage ?? 0}%`}
            </span>
            <span className="admin-attendance-card__label">Attendance Rate</span>
            <span className="admin-attendance-card__subtext">Present ÷ Recorded</span>
          </div>
        </div>
      </div>

      {/* 3. Detailed Class Attendance View OR Class Summaries Grid */}
      {selectedClass ? (
        <div className="admin-attendance-detail">
          {/* Detail View Header */}
          <div className="admin-attendance-detail__header">
            <div className="admin-attendance-detail__left">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedClass(null)}
              >
                <ArrowLeft size={16} />
                <span>All Classes</span>
              </Button>

              <div>
                <h2 className="admin-attendance-detail__title">
                  Class {selectedClass.className} Attendance
                </h2>
                <span className="admin-attendance-detail__subtitle">
                  Date: <strong>{selectedDate}</strong> • Enrolled: {roster.length} • Present:{' '}
                  <strong style={{ color: '#16a34a' }}>{currentPresentCount}</strong> • Absent:{' '}
                  <strong style={{ color: '#ef4444' }}>{currentAbsentCount}</strong>
                </span>
              </div>
            </div>

            <div className="admin-attendance-detail__actions">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleMarkAll('present')}
                disabled={roster.length === 0 || isSaving}
              >
                <CheckCircle2 size={16} />
                <span>Mark All Present</span>
              </Button>

              <Button
                variant="accent"
                size="sm"
                onClick={handleSaveAttendance}
                disabled={roster.length === 0 || isSaving}
              >
                {isSaving ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
                <span>{isSaving ? 'Saving...' : 'Save Attendance'}</span>
              </Button>
            </div>
          </div>

          {/* Feedback Alerts */}
          {saveSuccessNotice && (
            <div className="admin-attendance-alert admin-attendance-alert--success" role="status">
              <CheckCircle2 size={18} />
              <span>{saveSuccessNotice}</span>
            </div>
          )}

          {detailsError && (
            <div className="admin-attendance-alert admin-attendance-alert--error" role="alert">
              <AlertCircle size={18} />
              <span>{detailsError}</span>
            </div>
          )}

          {/* Roster Table (Strict 4 Columns, Responsive, Zero Horizontal Scroll) */}
          {isDetailsLoading ? (
            <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
              <Loader2 size={32} className="spin" style={{ margin: '0 auto', color: 'var(--color-primary)' }} />
              <p style={{ marginTop: 'var(--space-3)', color: 'var(--color-text-muted)' }}>
                Loading students for Class {selectedClass.className}...
              </p>
            </div>
          ) : roster.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 'var(--space-12)', color: 'var(--color-text-muted)' }}>
              <Users size={40} style={{ margin: '0 auto var(--space-3)' }} />
              <p>No active enrolled students found in Class {selectedClass.className}.</p>
            </div>
          ) : (
            <div className="admin-attendance-table-wrap">
              <table className="admin-attendance-table" aria-label={`Class ${selectedClass.className} Attendance Roster`}>
                <thead>
                  <tr>
                    <th className="col-roll">Roll No</th>
                    <th className="col-name">Student Name</th>
                    <th className="col-gender">Gender</th>
                    <th className="col-status">Attendance Status</th>
                  </tr>
                </thead>
                <tbody>
                  {roster.map((student) => {
                    const isPresent = student.status === 'present';
                    const isAbsent = student.status === 'absent';

                    return (
                      <tr key={student.studentId}>
                        <td className="col-roll">{student.rollNo}</td>
                        <td className="col-name">
                          <span className="student-name-strong">{student.name}</span>
                        </td>
                        <td className="col-gender">{student.gender || '—'}</td>
                        <td className="col-status">
                          <div className="attendance-pills" role="group" aria-label={`Status for ${student.name}`}>
                            <button
                              type="button"
                              className={`attendance-pill-btn attendance-pill-btn--present ${
                                isPresent ? 'active' : ''
                              }`}
                              onClick={() => handleStatusChange(student.studentId, 'present')}
                              title="Mark Present"
                            >
                              <CheckCircle2 size={13} />
                              <span>Present</span>
                            </button>

                            <button
                              type="button"
                              className={`attendance-pill-btn attendance-pill-btn--absent ${
                                isAbsent ? 'active' : ''
                              }`}
                              onClick={() => handleStatusChange(student.studentId, 'absent')}
                              title="Mark Absent"
                            >
                              <XCircle size={13} />
                              <span>Absent</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Class-wise Attendance Summaries Grid */
        <div className="admin-attendance__classes-section">
          <div className="admin-attendance__classes-header">
            <div className="admin-attendance__classes-title">
              <Sparkles size={20} color="var(--color-primary)" />
              <span>Class-wise Attendance</span>
            </div>

            <div className="admin-attendance__classes-meta">
              <span>
                Total Classes: <strong>{classSummaries.length}</strong>
              </span>
              <span>•</span>
              <span>
                Submitted:{' '}
                <strong style={{ color: '#16a34a' }}>
                  {classSummaries.filter((c) => c.isSubmitted).length}
                </strong>
              </span>
              <span>•</span>
              <span>
                Not Submitted:{' '}
                <strong style={{ color: '#d97706' }}>
                  {classSummaries.filter((c) => !c.isSubmitted).length}
                </strong>
              </span>
            </div>
          </div>

          {isOverviewLoading ? (
            <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
              <Loader2 size={32} className="spin" style={{ margin: '0 auto', color: 'var(--color-primary)' }} />
              <p style={{ marginTop: 'var(--space-3)', color: 'var(--color-text-muted)' }}>
                Loading classroom summaries...
              </p>
            </div>
          ) : classSummaries.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 'var(--space-12)', color: 'var(--color-text-muted)' }}>
              <p>No class records found.</p>
            </div>
          ) : (
            <div className="admin-attendance__classes-grid">
              {classSummaries.map((cls) => {
                const isSubmitted = cls.isSubmitted;

                return (
                  <div
                    key={cls.classId}
                    className="admin-class-card"
                    onClick={() => loadClassRoster(cls, selectedDate)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        loadClassRoster(cls, selectedDate);
                      }
                    }}
                  >
                    <div className="admin-class-card__top">
                      <span className="admin-class-card__title">
                        {cls.className.toLowerCase().startsWith('class')
                          ? cls.className
                          : `Class ${cls.className}`}
                      </span>

                      {isSubmitted ? (
                        <span className="admin-badge admin-badge--recorded">
                          <CheckCircle2 size={12} />
                          {cls.attendancePercentage !== null ? `${cls.attendancePercentage}%` : 'Recorded'}
                        </span>
                      ) : (
                        <span className="admin-badge admin-badge--not-submitted">
                          <Clock size={12} />
                          Not Submitted
                        </span>
                      )}
                    </div>

                    <div className="admin-class-card__stats">
                      <div className="admin-class-card__stat-item">
                        <span className="admin-class-card__stat-label">Enrolled</span>
                        <span className="admin-class-card__stat-val">{cls.totalEnrolled}</span>
                      </div>

                      {isSubmitted ? (
                        <>
                          <div className="admin-class-card__stat-item">
                            <span className="admin-class-card__stat-label">Present</span>
                            <span className="admin-class-card__stat-val admin-class-card__stat-val--present">
                              {cls.presentCount}
                            </span>
                          </div>
                          <div className="admin-class-card__stat-item">
                            <span className="admin-class-card__stat-label">Absent</span>
                            <span className="admin-class-card__stat-val admin-class-card__stat-val--absent">
                              {cls.absentCount}
                            </span>
                          </div>
                        </>
                      ) : (
                        <div className="admin-class-card__stat-item" style={{ gridColumn: 'span 2' }}>
                          <span className="admin-class-card__stat-label">Status</span>
                          <span className="admin-class-card__stat-val" style={{ color: '#d97706', fontSize: '0.8125rem' }}>
                            Pending Submission
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="admin-class-card__footer">
                      <span>{isSubmitted ? 'Edit Attendance' : 'Enter Attendance'}</span>
                      <ArrowLeft size={14} style={{ transform: 'rotate(180deg)' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
export default AttendanceManagement;
