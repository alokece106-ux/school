// ============================================
// JPID PUBLIC SCHOOL — Teacher: Mark Attendance
// ============================================
// Teacher Portal: Mark Attendance layout.
// Basic layout preview for student attendance roster,
// class/section selector, and date picker.
// ============================================

import { useState, useEffect } from 'react';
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
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../../components/common/ui/Button';
import { authenticatedFetch } from '../../services/auth/authService';
import './TeacherPages.css';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

interface StudentRosterItem {
  rollNo: number;
  name: string;
  gender: string;
  status: 'present' | 'absent' | 'leave';
  remarks?: string;
}

export function MarkAttendance() {
  const { t } = useTranslation();
  const { user } = useAuth();

  const [selectedClass, setSelectedClass] = useState('10');
  const [selectedSection, setSelectedSection] = useState('A');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [roster, setRoster] = useState<StudentRosterItem[]>([]);
  const [isFetching, setIsFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [submittedNotice, setSubmittedNotice] = useState(false);

  // Fetch students from backend whenever class or section changes
  useEffect(() => {
    let cancelled = false;
    setIsFetching(true);
    setFetchError(null);

    authenticatedFetch(
      `${API_BASE_URL}/auth/teacher/students?class=${encodeURIComponent(selectedClass)}&section=${encodeURIComponent(selectedSection)}`
    )
      .then(async (res) => {
        if (cancelled) return;
        const json = await res.json();
        if (res.ok && json.success && Array.isArray(json.data)) {
          const mapped: StudentRosterItem[] = json.data.map((s: any) => ({
            rollNo: s.rollNumber ?? s.roll_number ?? 0,
            name: s.name ?? s.full_name ?? '—',
            gender: s.gender ?? '—',
            status: 'present' as const,
          }));
          setRoster(mapped);
        } else {
          setFetchError(json.message || 'Failed to load students.');
          setRoster([]);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFetchError('Could not reach the server. Please check your connection.');
          setRoster([]);
        }
      })
      .finally(() => {
        if (!cancelled) setIsFetching(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedClass, selectedSection]);

  const presentCount = roster.filter((r) => r.status === 'present').length;
  const absentCount = roster.filter((r) => r.status === 'absent').length;
  const leaveCount = roster.filter((r) => r.status === 'leave').length;

  const handleStatusChange = (rollNo: number, status: 'present' | 'absent' | 'leave') => {
    setRoster((prev) =>
      prev.map((s) => (s.rollNo === rollNo ? { ...s, status } : s))
    );
  };

  const handleMarkAll = (status: 'present' | 'absent') => {
    setRoster((prev) => prev.map((s) => ({ ...s, status })));
  };

  const handleSave = () => {
    setSubmittedNotice(true);
    setTimeout(() => setSubmittedNotice(false), 5000);
  };

  return (
    <div className="teacher-page page-container">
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
          <Button variant="outline" size="sm" onClick={() => handleMarkAll('present')} disabled={roster.length === 0}>
            <CheckCircle2 size={16} />
            <span>{t('teacher.attendance.markAllPresent', 'Mark All Present')}</span>
          </Button>
          <Button variant="accent" size="sm" onClick={handleSave} disabled={roster.length === 0}>
            <Save size={16} />
            <span>{t('teacher.attendance.saveAttendance', 'Save Attendance')}</span>
          </Button>
        </div>
      </div>

      {/* Notice Banner */}
      <div className="teacher-page__notice" role="status">
        <AlertCircle size={18} style={{ flexShrink: 0 }} />
        <span>
          {t(
            'teacher.attendance.phaseNotice',
            'Phase Preview: Basic attendance page layout initialized. Full database submission and biometric synchronization will be activated in the next development phase.'
          )}
        </span>
      </div>

      {submittedNotice && (
        <div className="teacher-page__notice" style={{ background: 'hsla(142, 71%, 45%, 0.15)', color: '#16a34a', borderColor: 'hsla(142, 71%, 45%, 0.3)' }}>
          <CheckCircle2 size={18} />
          <span>{t('teacher.attendance.previewSaved', 'Attendance draft updated for preview!')}</span>
        </div>
      )}

      {/* Class / Date Filter Toolbar */}
      <div className="teacher-toolbar">
        <div className="teacher-toolbar__controls">
          <div className="teacher-toolbar__group">
            <label className="teacher-toolbar__label">{t('teacher.attendance.class', 'Class')}:</label>
            <select
              className="teacher-toolbar__select"
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((c) => (
                <option key={c} value={c}>Class {c}</option>
              ))}
            </select>
          </div>

          <div className="teacher-toolbar__group">
            <label className="teacher-toolbar__label">{t('teacher.attendance.section', 'Section')}:</label>
            <select
              className="teacher-toolbar__select"
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value)}
            >
              <option value="A">Section A</option>
              <option value="B">Section B</option>
              <option value="C">Section C</option>
            </select>
          </div>

          <div className="teacher-toolbar__group">
            <label className="teacher-toolbar__label">{t('teacher.attendance.date', 'Date')}:</label>
            <input
              type="date"
              className="teacher-toolbar__input"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>
        </div>

        <div style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)' }}>
          Faculty: <strong>{user?.name || 'Assigned Teacher'}</strong> ({user?.teacherRecord?.subject || 'Academics'})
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
            <div className="teacher-metric-card__meta">Enrolled in Class {selectedClass}-{selectedSection}</div>
          </div>
        </div>

        <div className="teacher-metric-card">
          <div className="teacher-metric-card__icon teacher-metric-card__icon--present">
            <CheckCircle2 size={24} />
          </div>
          <div className="teacher-metric-card__content">
            <div className="teacher-metric-card__label">{t('teacher.attendance.present', 'Present')}</div>
            <div className="teacher-metric-card__value" style={{ color: '#16a34a' }}>{presentCount}</div>
            <div className="teacher-metric-card__meta">{roster.length > 0 ? ((presentCount / roster.length) * 100).toFixed(0) : 0}% Attendance rate</div>
          </div>
        </div>

        <div className="teacher-metric-card">
          <div className="teacher-metric-card__icon teacher-metric-card__icon--leave">
            <XCircle size={24} />
          </div>
          <div className="teacher-metric-card__content">
            <div className="teacher-metric-card__label">{t('teacher.attendance.absent', 'Absent / Leave')}</div>
            <div className="teacher-metric-card__value" style={{ color: '#ef4444' }}>{absentCount + leaveCount}</div>
            <div className="teacher-metric-card__meta">{absentCount} Absent • {leaveCount} Leave</div>
          </div>
        </div>
      </div>

      {/* Student Roster Table */}
      <div className="teacher-card">
        <div className="teacher-card__header">
          <h2 className="teacher-card__title">
            <CalendarCheck size={20} />
            <span>Class {selectedClass}-{selectedSection} Attendance Roster ({selectedDate})</span>
          </h2>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)' }}>
            Session 2026–27
          </span>
        </div>

        {/* Loading state */}
        {isFetching && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '32px', color: 'var(--color-text-muted)' }}>
            <Loader2 size={20} style={{ animation: 'spin 1s linear infinite' }} />
            <span>Loading students for Class {selectedClass}-{selectedSection}…</span>
          </div>
        )}

        {/* Error state */}
        {!isFetching && fetchError && (
          <div className="teacher-page__notice" style={{ margin: '16px', borderColor: 'hsla(0,84%,60%,0.3)', color: '#ef4444', background: 'hsla(0,84%,60%,0.1)' }}>
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{fetchError}</span>
          </div>
        )}

        {/* Empty state */}
        {!isFetching && !fetchError && roster.length === 0 && (
          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
            <Users size={36} style={{ marginBottom: '8px', opacity: 0.4 }} />
            <p>No students found for Class {selectedClass}-{selectedSection}.</p>
          </div>
        )}

        {/* Table */}
        {!isFetching && roster.length > 0 && (
          <div className="teacher-table-wrap">
            <table className="teacher-table">
              <thead>
                <tr>
                  <th>Roll No</th>
                  <th>Student Name</th>
                  <th>Gender</th>
                  <th style={{ textAlign: 'center' }}>Attendance Status</th>
                </tr>
              </thead>
              <tbody>
                {roster.map((student) => (
                  <tr key={student.rollNo}>
                    <td>
                      <strong>#{student.rollNo}</strong>
                    </td>
                    <td>
                      <strong>{student.name}</strong>
                    </td>
                    <td>{student.gender}</td>
                    <td style={{ textAlign: 'center' }}>
                      <div className="attendance-pill-group">
                        <button
                          type="button"
                          className={`attendance-pill attendance-pill--present ${
                            student.status === 'present' ? 'active' : ''
                          }`}
                          onClick={() => handleStatusChange(student.rollNo, 'present')}
                        >
                          Present
                        </button>
                        <button
                          type="button"
                          className={`attendance-pill attendance-pill--absent ${
                            student.status === 'absent' ? 'active' : ''
                          }`}
                          onClick={() => handleStatusChange(student.rollNo, 'absent')}
                        >
                          Absent
                        </button>
                        <button
                          type="button"
                          className={`attendance-pill attendance-pill--leave ${
                            student.status === 'leave' ? 'active' : ''
                          }`}
                          onClick={() => handleStatusChange(student.rollNo, 'leave')}
                        >
                          Leave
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

