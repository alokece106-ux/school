// ============================================
// JPID PUBLIC SCHOOL — Teacher: Mark Attendance
// ============================================
// Authoritative Classroom Attendance Marking:
// - Loads enrolled students via AttendanceService
// - Pre-populates previously saved attendance from canonical database
// - Persists updates directly to unified student_attendance table
// - Instant two-way synchronization with Admin Attendance Management
// - Responsive, strictly 4-column attendance table (no horizontal scroll)
// ============================================

import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CalendarCheck,
  Users,
  CheckCircle2,
  XCircle,
  Save,
  AlertCircle,
  Sparkles,
  Loader2,
  Clock,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../../components/common/ui/Button';
import { authenticatedFetch } from '../../services/auth/authService';
import {
  AttendanceService,
  getLocalTodayDate,
} from '../../services/attendance/attendanceService';
import './TeacherPages.css';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

interface StudentRosterItem {
  studentId: string;
  rollNo: number;
  name: string;
  gender: string;
  status: 'present' | 'absent';
  isRecorded: boolean;
}

export function MarkAttendance() {
  const { t } = useTranslation();
  const { user } = useAuth();

  // Academic master metadata
  const [availableClasses, setAvailableClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [availableSections, setAvailableSections] = useState<Array<{ id: string; name: string; class_id: string }>>([]);
  const [isMasterLoading, setIsMasterLoading] = useState(true);
  const [masterError, setMasterError] = useState<string | null>(null);

  // Class / Section / Date selection
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(getLocalTodayDate);

  // Roster and attendance state
  const [roster, setRoster] = useState<StudentRosterItem[]>([]);
  const [isAlreadySubmitted, setIsAlreadySubmitted] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);

  const activeRequestIdRef = useRef(0);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cleanup any pending notice timer on unmount
  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  // 1. Fetch available classes & sections on mount
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setIsMasterLoading(true);
    setMasterError(null);

    async function loadAcademicMaster() {
      try {
        let res = await authenticatedFetch(`${API_BASE_URL}/auth/teacher/academic-master`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          res = await authenticatedFetch(`${API_BASE_URL}/admin/students/academic-master`, {
            signal: controller.signal,
          });
        }
        if (cancelled) return;

        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json?.message || 'Unable to load classes and sections.');
        }

        const rawClasses: Array<{ id?: string; name?: string }> = Array.isArray(json.data.classes)
          ? json.data.classes
          : [];
        const rawSections: Array<{ id?: string; name?: string; class_id?: string }> = Array.isArray(
          json.data.sections
        )
          ? json.data.sections
          : [];

        // Deduplicate by ID and sanitize null/missing names
        const classMap = new Map<string, { id: string; name: string }>();
        for (const cls of rawClasses) {
          if (cls?.id && !classMap.has(String(cls.id))) {
            classMap.set(String(cls.id), {
              id: String(cls.id),
              name: String(cls.name || 'Class').trim(),
            });
          }
        }
        const classes = Array.from(classMap.values());

        const sectionMap = new Map<string, { id: string; name: string; class_id: string }>();
        for (const sec of rawSections) {
          if (sec?.id && sec?.class_id && !sectionMap.has(String(sec.id))) {
            sectionMap.set(String(sec.id), {
              id: String(sec.id),
              name: String(sec.name || 'A').trim(),
              class_id: String(sec.class_id),
            });
          }
        }
        const sections = Array.from(sectionMap.values());

        setAvailableClasses(classes);
        setAvailableSections(sections);

        if (classes.length > 0) {
          // Default to Class 1 if found, or first class
          const defaultClass =
            classes.find((c) => c.name === '1' || c.name === 'Class 1') || classes[0];
          setSelectedClassId(defaultClass.id);

          const classSecs = sections.filter((s) => s.class_id === defaultClass.id);
          setSelectedSectionId(classSecs.length > 0 ? classSecs[0].id : '');
        }
      } catch (err: any) {
        if (cancelled || err?.name === 'AbortError') return;
        console.warn('[MarkAttendance] Failed to load academic master data:', err);
        setMasterError(err?.message || 'Unable to load classes and sections. Please refresh.');
      } finally {
        if (!cancelled) setIsMasterLoading(false);
      }
    }

    loadAcademicMaster();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  // 2. Fetch class attendance details whenever class, section, or date changes
  useEffect(() => {
    if (!selectedClassId) return;

    const controller = new AbortController();
    const requestId = ++activeRequestIdRef.current;
    let cancelled = false;

    setIsFetching(true);
    setFetchError(null);
    setSubmittedNotice(null);

    AttendanceService.getClassDetails(
      selectedClassId,
      selectedDate,
      selectedSectionId || undefined,
      controller.signal
    )
      .then((details) => {
        if (cancelled || requestId !== activeRequestIdRef.current) return;

        setIsAlreadySubmitted(Boolean(details?.isSubmitted));

        // Deduplicate roster by studentId and normalize nullable fields
        const seenStudentIds = new Set<string>();
        const mapped: StudentRosterItem[] = [];
        for (const s of details?.students || []) {
          const sid = s?.studentId ? String(s.studentId) : '';
          if (!sid || seenStudentIds.has(sid)) continue;
          seenStudentIds.add(sid);

          mapped.push({
            studentId: sid,
            rollNo: typeof s.rollNo === 'number' && s.rollNo > 0 ? s.rollNo : mapped.length + 1,
            name: typeof s.name === 'string' && s.name.trim() ? s.name.trim() : 'Student',
            gender: typeof s.gender === 'string' && s.gender.trim() ? s.gender.trim() : '—',
            // If already recorded in database (by Teacher or Admin), reflect it directly.
            // If not yet recorded, default to 'present' for easy teacher marking.
            status: s.status === 'absent' ? 'absent' : 'present',
            isRecorded: s.status !== null,
          });
        }

        setRoster(mapped);
      })
      .catch((err: any) => {
        if (cancelled || err?.name === 'AbortError' || requestId !== activeRequestIdRef.current) {
          return;
        }
        setFetchError(err?.message || 'Failed to load students for this class.');
        setRoster([]);
      })
      .finally(() => {
        if (!cancelled && requestId === activeRequestIdRef.current) {
          setIsFetching(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [selectedClassId, selectedSectionId, selectedDate]);

  // Derived records for labels and dropdown options
  const currentClassRecord = availableClasses.find((c) => c.id === selectedClassId);
  const currentClassSections = availableSections.filter((s) => s.class_id === selectedClassId);
  const currentSectionRecord = currentClassSections.find((s) => s.id === selectedSectionId);

  const displayClassName = currentClassRecord
    ? currentClassRecord.name.toLowerCase().startsWith('class')
      ? currentClassRecord.name
      : `Class ${currentClassRecord.name}`
    : 'Class';
  const displaySectionName = currentSectionRecord ? `Section ${currentSectionRecord.name}` : '';

  const handleClassChange = (newClassId: string) => {
    setSelectedClassId(newClassId);
    setRoster([]);
    setIsAlreadySubmitted(false);
    setFetchError(null);
    const classSecs = availableSections.filter((s) => s.class_id === newClassId);
    if (classSecs.length > 0) {
      setSelectedSectionId(classSecs[0].id);
    } else {
      setSelectedSectionId('');
    }
  };

  const handleSectionChange = (newSectionId: string) => {
    setSelectedSectionId(newSectionId);
    setRoster([]);
    setIsAlreadySubmitted(false);
    setFetchError(null);
  };

  const presentCount = roster.filter((r) => r.status === 'present').length;
  const absentCount = roster.filter((r) => r.status === 'absent').length;
  const attendanceRate = roster.length > 0 ? ((presentCount / roster.length) * 100).toFixed(0) : '0';
  const absentRate = roster.length > 0 ? ((absentCount / roster.length) * 100).toFixed(0) : '0';
  const rosterTitle = `${displayClassName}${displaySectionName ? ` ${displaySectionName}` : ''} Attendance Roster (${selectedDate})`;
  const enrolledMetaText = `Enrolled in ${displayClassName}${displaySectionName ? ` ${displaySectionName}` : ''}`;
  const loadingRosterText = `Loading students for ${displayClassName}${displaySectionName ? ` ${displaySectionName}` : ''}…`;

  const effectiveError = masterError || fetchError;
  const rosterViewState: 'loading' | 'error' | 'empty' | 'ready' =
    isMasterLoading || isFetching
      ? 'loading'
      : effectiveError
      ? 'error'
      : roster.length === 0
      ? 'empty'
      : 'ready';

  const handleStatusChange = (studentId: string, status: 'present' | 'absent') => {
    setRoster((prev) =>
      prev.map((s) => (s.studentId === studentId ? { ...s, status } : s))
    );
  };

  const handleMarkAll = (status: 'present' | 'absent') => {
    setRoster((prev) => prev.map((s) => ({ ...s, status })));
  };

  const handleSave = async () => {
    if (!selectedClassId || roster.length === 0 || isFetching || isMasterLoading) return;
    setIsSaving(true);
    setSaveError(null);
    setSubmittedNotice(null);

    try {
      const records = roster.map((r) => ({
        studentId: r.studentId,
        status: r.status,
      }));

      const res = await AttendanceService.saveAttendance({
        date: selectedDate,
        classId: selectedClassId,
        sectionId: selectedSectionId || undefined,
        records,
      });

      setSubmittedNotice(res.message || 'Attendance records successfully saved to database!');
      setIsAlreadySubmitted(true);
      setRoster((prev) => prev.map((s) => ({ ...s, isRecorded: true })));
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
      noticeTimerRef.current = setTimeout(() => setSubmittedNotice(null), 5000);
    } catch (err: any) {
      setSaveError(err?.message || 'Failed to save attendance records.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="teacher-page page-container notranslate" translate="no">
      {/* Header */}
      <div className="teacher-page__header">
        <div>
          <div className="teacher-page__badge">
            <Sparkles size={14} />
            <span>{t('teacher.badge', 'Teacher Portal')}</span>
          </div>
          <h1 className="teacher-page__title">
            {t('teacher.attendance.title', 'Mark Student Attendance')}
          </h1>
          <p className="teacher-page__subtitle">
            {t('teacher.attendance.subtitle', 'Record and verify daily classroom attendance for your assigned classes.')}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleMarkAll('present')}
            disabled={isMasterLoading || isFetching || roster.length === 0 || isSaving}
          >
            <CheckCircle2 size={16} />
            <span>{t('teacher.attendance.markAllPresent', 'Mark All Present')}</span>
          </Button>
          <Button
            variant="accent"
            size="sm"
            onClick={handleSave}
            disabled={isMasterLoading || isFetching || roster.length === 0 || isSaving}
          >
            {isSaving ? (
              <Loader2 key="save-spinner" size={16} className="spin" />
            ) : (
              <Save key="save-icon" size={16} />
            )}
            <span>{isSaving ? 'Saving...' : t('teacher.attendance.saveAttendance', 'Save Attendance')}</span>
          </Button>
        </div>
      </div>

      {submittedNotice && (
        <div
          key="submitted-notice"
          className="teacher-page__notice"
          style={{
            background: 'hsla(142, 71%, 45%, 0.15)',
            color: '#16a34a',
            borderColor: 'hsla(142, 71%, 45%, 0.3)',
          }}
          role="status"
        >
          <CheckCircle2 size={18} />
          <span>{submittedNotice}</span>
        </div>
      )}

      {saveError && (
        <div
          key="save-error"
          className="teacher-page__notice"
          style={{
            background: 'hsla(0, 84%, 60%, 0.15)',
            color: '#ef4444',
            borderColor: 'hsla(0, 84%, 60%, 0.3)',
          }}
          role="alert"
        >
          <AlertCircle size={18} />
          <span>{saveError}</span>
        </div>
      )}

      {/* Class / Section / Date Filter Toolbar */}
      <div className="teacher-toolbar">
        <div className="teacher-toolbar__controls">
          <div className="teacher-toolbar__group">
            <label htmlFor="attendance-class-select" className="teacher-toolbar__label">
              <span>{`${t('teacher.attendance.class', 'Class')}:`}</span>
            </label>
            <select
              id="attendance-class-select"
              className="teacher-toolbar__select"
              value={selectedClassId}
              onChange={(e) => handleClassChange(e.target.value)}
              disabled={isMasterLoading}
            >
              {availableClasses.length > 0 ? (
                availableClasses.map((cls) => {
                  const label = cls.name.toLowerCase().startsWith('class')
                    ? cls.name
                    : `Class ${cls.name}`;
                  return (
                    <option key={cls.id} value={cls.id}>
                      {label}
                    </option>
                  );
                })
              ) : (
                <option key="__loading-classes" value="">
                  {isMasterLoading ? 'Loading classes...' : 'No classes available'}
                </option>
              )}
            </select>
          </div>

          <div className="teacher-toolbar__group">
            <label htmlFor="attendance-section-select" className="teacher-toolbar__label">
              <span>{`${t('teacher.attendance.section', 'Section')}:`}</span>
            </label>
            <select
              id="attendance-section-select"
              className="teacher-toolbar__select"
              value={selectedSectionId}
              onChange={(e) => handleSectionChange(e.target.value)}
              disabled={isMasterLoading || currentClassSections.length === 0}
            >
              {currentClassSections.length > 0 ? (
                currentClassSections.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {`Section ${sec.name}`}
                  </option>
                ))
              ) : (
                <option key="__no-section" value="">
                  {isMasterLoading ? 'Loading...' : 'Default Section'}
                </option>
              )}
            </select>
          </div>

          <div className="teacher-toolbar__group">
            <label htmlFor="attendance-date-input" className="teacher-toolbar__label">
              <span>{`${t('teacher.attendance.date', 'Date')}:`}</span>
            </label>
            <input
              id="attendance-date-input"
              type="date"
              className="teacher-toolbar__input"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {isAlreadySubmitted ? (
            <span
              key="status-recorded"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '0.8125rem',
                fontWeight: 600,
                color: '#16a34a',
                background: 'hsla(142, 71%, 45%, 0.1)',
                padding: '3px 10px',
                borderRadius: '9999px',
              }}
            >
              <CheckCircle2 size={13} />
              <span>Recorded in Database</span>
            </span>
          ) : (
            <span
              key="status-pending"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '0.8125rem',
                fontWeight: 600,
                color: '#d97706',
                background: 'hsla(38, 92%, 50%, 0.1)',
                padding: '3px 10px',
                borderRadius: '9999px',
              }}
            >
              <Clock size={13} />
              <span>Not Submitted</span>
            </span>
          )}

          <div style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)' }}>
            <span>Faculty: </span>
            <strong>{user?.name || 'Assigned Teacher'}</strong>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="teacher-metrics-grid">
        <div className="teacher-metric-card">
          <div className="teacher-metric-card__icon teacher-metric-card__icon--salary">
            <Users size={24} />
          </div>
          <div className="teacher-metric-card__content">
            <div className="teacher-metric-card__label">{t('teacher.attendance.totalStudents', 'Total Students')}</div>
            <div className="teacher-metric-card__value">{roster.length}</div>
            <div className="teacher-metric-card__meta">
              <span>{enrolledMetaText}</span>
            </div>
          </div>
        </div>

        <div className="teacher-metric-card">
          <div className="teacher-metric-card__icon teacher-metric-card__icon--present">
            <CheckCircle2 size={24} />
          </div>
          <div className="teacher-metric-card__content">
            <div className="teacher-metric-card__label">{t('teacher.attendance.present', 'Present')}</div>
            <div className="teacher-metric-card__value" style={{ color: '#16a34a' }}>
              {presentCount}
            </div>
            <div className="teacher-metric-card__meta">
              <span>{`${attendanceRate}% Attendance rate`}</span>
            </div>
          </div>
        </div>

        <div className="teacher-metric-card">
          <div className="teacher-metric-card__icon teacher-metric-card__icon--absent">
            <XCircle size={24} />
          </div>
          <div className="teacher-metric-card__content">
            <div className="teacher-metric-card__label">{t('teacher.attendance.absent', 'Absent')}</div>
            <div className="teacher-metric-card__value" style={{ color: '#ef4444' }}>
              {absentCount}
            </div>
            <div className="teacher-metric-card__meta">
              <span>{`${absentRate}% Absent rate`}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Student Roster Table */}
      <div className="teacher-card">
        <div className="teacher-card__header">
          <h2 className="teacher-card__title">
            <CalendarCheck size={20} />
            <span>{rosterTitle}</span>
          </h2>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)' }}>
            Session 2026–27
          </span>
        </div>

        {/* Dedicated state-keyed container prevents conflicting insertBefore mutations across rapid state transitions */}
        {rosterViewState === 'loading' && (
          <div
            key="roster-state-loading"
            style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '32px', color: 'var(--color-text-muted)' }}
          >
            <Loader2 size={20} className="spin" />
            <span>{loadingRosterText}</span>
          </div>
        )}

        {rosterViewState === 'error' && (
          <div
            key="roster-state-error"
            className="teacher-page__notice"
            style={{
              margin: '16px',
              borderColor: 'hsla(0,84%,60%,0.3)',
              color: '#ef4444',
              background: 'hsla(0,84%,60%,0.1)',
            }}
          >
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{effectiveError}</span>
          </div>
        )}

        {rosterViewState === 'empty' && (
          <div
            key="roster-state-empty"
            style={{ padding: '40px 24px', textAlign: 'center', color: 'var(--color-text-muted)' }}
          >
            <Users size={38} style={{ margin: '0 auto 10px', opacity: 0.35, display: 'block' }} />
            <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--color-text-main)', marginBottom: '4px' }}>
              No Students Enrolled
            </h3>
            <p style={{ fontSize: '0.875rem' }}>
              <span>{`No active students are enrolled in ${displayClassName}${displaySectionName ? ` ${displaySectionName}` : ''}.`}</span>
            </p>
          </div>
        )}

        {rosterViewState === 'ready' && (
          <div key={`roster-state-ready-${selectedClassId}-${selectedSectionId}-${selectedDate}`} className="teacher-table-wrap">
            <table className="teacher-table teacher-table--attendance">
              <thead>
                <tr>
                  <th className="teacher-col-roll">Roll No</th>
                  <th className="teacher-col-name">Student Name</th>
                  <th className="teacher-col-gender">Gender</th>
                  <th className="teacher-col-status" style={{ textAlign: 'center' }}>
                    Attendance Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {roster.map((student) => (
                  <tr key={student.studentId}>
                    <td className="teacher-col-roll">
                      <strong>{`#${student.rollNo}`}</strong>
                    </td>
                    <td className="teacher-col-name">
                      <span className="student-name-text">{student.name}</span>
                    </td>
                    <td className="teacher-col-gender">{student.gender}</td>
                    <td className="teacher-col-status" style={{ textAlign: 'center' }}>
                      <div className="attendance-pill-group">
                        <button
                          type="button"
                          className={`attendance-pill attendance-pill--present ${
                            student.status === 'present' ? 'active' : ''
                          }`}
                          onClick={() => handleStatusChange(student.studentId, 'present')}
                        >
                          Present
                        </button>
                        <button
                          type="button"
                          className={`attendance-pill attendance-pill--absent ${
                            student.status === 'absent' ? 'active' : ''
                          }`}
                          onClick={() => handleStatusChange(student.studentId, 'absent')}
                        >
                          Absent
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default MarkAttendance;
