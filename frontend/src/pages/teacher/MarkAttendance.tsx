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
  id?: string;
  studentId?: string;
  rollNo: number;
  name: string;
  gender: string;
  status: 'present' | 'absent';
  remarks?: string;
}

export function MarkAttendance() {
  const { t } = useTranslation();
  const { user } = useAuth();

  // Academic master metadata
  const [availableClasses, setAvailableClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [availableSections, setAvailableSections] = useState<Array<{ id: string; name: string; class_id: string }>>([]);
  const [isMasterLoading, setIsMasterLoading] = useState(true);

  const [selectedClass, setSelectedClass] = useState('1');
  const [selectedSection, setSelectedSection] = useState('A');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [roster, setRoster] = useState<StudentRosterItem[]>([]);
  const [isFetching, setIsFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [submittedNotice, setSubmittedNotice] = useState(false);

  // 1. Fetch available classes & sections on mount
  useEffect(() => {
    let cancelled = false;
    setIsMasterLoading(true);

    async function loadAcademicMaster() {
      try {
        let res = await authenticatedFetch(`${API_BASE_URL}/auth/teacher/academic-master`);
        if (!res.ok) {
          res = await authenticatedFetch(`${API_BASE_URL}/admin/students/academic-master`);
        }
        if (cancelled) return;

        const json = await res.json().catch(() => ({}));
        if (json.success && json.data) {
          const classes = json.data.classes || [];
          const sections = json.data.sections || [];

          setAvailableClasses(classes);
          setAvailableSections(sections);

          if (classes.length > 0) {
            const firstClass = classes[0];
            setSelectedClass(firstClass.name);

            const classSecs = sections.filter((s: any) => s.class_id === firstClass.id);
            if (classSecs.length > 0) {
              setSelectedSection(classSecs[0].name);
            }
          }
        }
      } catch (err) {
        console.warn('Failed to load academic master data for attendance:', err);
      } finally {
        if (!cancelled) setIsMasterLoading(false);
      }
    }

    loadAcademicMaster();
    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Fetch students from backend whenever class or section changes
  useEffect(() => {
    let cancelled = false;
    if (!selectedClass) return;

    setIsFetching(true);
    setFetchError(null);

    // Find class and section IDs if available
    const matchedClass = availableClasses.find(
      (c) =>
        c.name.toLowerCase() === selectedClass.toLowerCase() ||
        c.name.replace(/^class\s*/i, '').toLowerCase() === selectedClass.replace(/^class\s*/i, '').toLowerCase()
    );
    const matchedSec = availableSections.find(
      (s) =>
        matchedClass &&
        s.class_id === matchedClass.id &&
        (s.name.toLowerCase() === selectedSection.toLowerCase() ||
          s.name.replace(/^section\s*/i, '').toLowerCase() === selectedSection.replace(/^section\s*/i, '').toLowerCase())
    );

    const queryParams = new URLSearchParams();
    queryParams.set('class', selectedClass);
    queryParams.set('section', selectedSection);
    if (matchedClass?.id) queryParams.set('classId', matchedClass.id);
    if (matchedSec?.id) queryParams.set('sectionId', matchedSec.id);

    authenticatedFetch(`${API_BASE_URL}/auth/teacher/students?${queryParams.toString()}`)
      .then(async (res) => {
        if (cancelled) return;
        const json = await res.json().catch(() => ({}));
        if (res.ok && json.success && Array.isArray(json.data)) {
          const mapped: StudentRosterItem[] = json.data.map((s: any, idx: number) => ({
            id: s.id,
            studentId: s.id,
            rollNo: typeof s.rollNumber === 'number' && s.rollNumber > 0 ? s.rollNumber : idx + 1,
            name: s.name ?? s.full_name ?? '—',
            gender: s.gender ?? '—',
            status: 'present' as const,
          }));

          // Pre-populate if attendance was already recorded for this class & date
          if (matchedClass?.id) {
            try {
              const attRes = await authenticatedFetch(
                `${API_BASE_URL}/teacher/attendance/class/${matchedClass.id}?date=${selectedDate}`
              );
              if (attRes.ok) {
                const attJson = await attRes.json();
                if (attJson.success && Array.isArray(attJson.data?.students)) {
                  const statusMap = new Map<string, 'present' | 'absent'>();
                  for (const st of attJson.data.students) {
                    if (st.status) statusMap.set(st.studentId, st.status);
                  }
                  if (statusMap.size > 0) {
                    mapped.forEach((m) => {
                      if (m.studentId && statusMap.has(m.studentId)) {
                        m.status = statusMap.get(m.studentId)!;
                      }
                    });
                  }
                }
              }
            } catch {
              // Silently ignore pre-population error
            }
          }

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
  }, [selectedClass, selectedSection, selectedDate, availableClasses, availableSections]);

  // Derived sections for currently selected class
  const currentClassRecord = availableClasses.find(
    (c) =>
      c.name.toLowerCase() === selectedClass.toLowerCase() ||
      c.name.replace(/^class\s*/i, '').toLowerCase() === selectedClass.replace(/^class\s*/i, '').toLowerCase()
  );
  const currentClassSections = availableSections.filter(
    (s) => currentClassRecord && s.class_id === currentClassRecord.id
  );

  const handleClassChange = (newClassName: string) => {
    setSelectedClass(newClassName);
    const matched = availableClasses.find(
      (c) =>
        c.name.toLowerCase() === newClassName.toLowerCase() ||
        c.name.replace(/^class\s*/i, '').toLowerCase() === newClassName.replace(/^class\s*/i, '').toLowerCase()
    );
    if (matched) {
      const classSecs = availableSections.filter((s) => s.class_id === matched.id);
      if (classSecs.length > 0) {
        setSelectedSection(classSecs[0].name);
      }
    }
  };

  const presentCount = roster.filter((r) => r.status === 'present').length;
  const absentCount = roster.filter((r) => r.status === 'absent').length;

  const handleStatusChange = (rollNo: number, status: 'present' | 'absent') => {
    setRoster((prev) =>
      prev.map((s) => (s.rollNo === rollNo ? { ...s, status } : s))
    );
  };

  const handleMarkAll = (status: 'present' | 'absent') => {
    setRoster((prev) => prev.map((s) => ({ ...s, status })));
  };

  const handleSave = async () => {
    if (!currentClassRecord?.id || roster.length === 0) return;
    setIsSaving(true);
    setSaveError(null);

    try {
      const records = roster.map((r) => ({
        studentId: r.studentId || r.id || '',
        status: r.status,
      }));

      const res = await authenticatedFetch(`${API_BASE_URL}/teacher/attendance/save`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          date: selectedDate,
          classId: currentClassRecord.id,
          sectionId: currentClassSections.find((s) => s.name.toLowerCase() === selectedSection.toLowerCase())?.id,
          records,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        setSubmittedNotice(true);
        setTimeout(() => setSubmittedNotice(false), 5000);
      } else {
        setSaveError(json.message || 'Failed to save attendance.');
      }
    } catch (err: any) {
      setSaveError(err?.message || 'Failed to reach server to save attendance.');
    } finally {
      setIsSaving(false);
    }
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
          <Button variant="outline" size="sm" onClick={() => handleMarkAll('present')} disabled={roster.length === 0 || isSaving}>
            <CheckCircle2 size={16} />
            <span>{t('teacher.attendance.markAllPresent', 'Mark All Present')}</span>
          </Button>
          <Button variant="accent" size="sm" onClick={handleSave} disabled={roster.length === 0 || isSaving}>
            {isSaving ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
            <span>{isSaving ? 'Saving...' : t('teacher.attendance.saveAttendance', 'Save Attendance')}</span>
          </Button>
        </div>
      </div>

      {submittedNotice && (
        <div className="teacher-page__notice" style={{ background: 'hsla(142, 71%, 45%, 0.15)', color: '#16a34a', borderColor: 'hsla(142, 71%, 45%, 0.3)' }} role="status">
          <CheckCircle2 size={18} />
          <span>{t('teacher.attendance.savedSuccess', 'Attendance records successfully saved to database!')}</span>
        </div>
      )}

      {saveError && (
        <div className="teacher-page__notice" style={{ background: 'hsla(0, 84%, 60%, 0.15)', color: '#ef4444', borderColor: 'hsla(0, 84%, 60%, 0.3)' }} role="alert">
          <AlertCircle size={18} />
          <span>{saveError}</span>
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
              onChange={(e) => handleClassChange(e.target.value)}
              disabled={isMasterLoading}
            >
              {availableClasses.length > 0 ? (
                availableClasses.map((cls) => {
                  const label = cls.name.toLowerCase().startsWith('class')
                    ? cls.name
                    : `Class ${cls.name}`;
                  return (
                    <option key={cls.id} value={cls.name}>
                      {label}
                    </option>
                  );
                })
              ) : (
                [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((c) => (
                  <option key={c} value={String(c)}>
                    Class {c}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="teacher-toolbar__group">
            <label className="teacher-toolbar__label">{t('teacher.attendance.section', 'Section')}:</label>
            <select
              className="teacher-toolbar__select"
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value)}
              disabled={isMasterLoading}
            >
              {currentClassSections.length > 0 ? (
                currentClassSections.map((sec) => (
                  <option key={sec.id} value={sec.name}>
                    Section {sec.name}
                  </option>
                ))
              ) : (
                ['A', 'B', 'C'].map((s) => (
                  <option key={s} value={s}>
                    Section {s}
                  </option>
                ))
              )}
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
          <div className="teacher-metric-card__icon teacher-metric-card__icon--absent">
            <XCircle size={24} />
          </div>
          <div className="teacher-metric-card__content">
            <div className="teacher-metric-card__label">{t('teacher.attendance.absent', 'Absent')}</div>
            <div className="teacher-metric-card__value" style={{ color: '#ef4444' }}>{absentCount}</div>
            <div className="teacher-metric-card__meta">{roster.length > 0 ? ((absentCount / roster.length) * 100).toFixed(0) : 0}% Absent rate</div>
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
          <div style={{ padding: '40px 24px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
            <Users size={38} style={{ margin: '0 auto 10px', opacity: 0.35, display: 'block' }} />
            <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--color-text-main)', marginBottom: '4px' }}>
              No Students Enrolled
            </h3>
            <p style={{ fontSize: '0.875rem' }}>
              No students are currently enrolled in Class {selectedClass} - Section {selectedSection}.
            </p>
          </div>
        )}

        {/* Table */}
        {!isFetching && roster.length > 0 && (
          <div className="teacher-table-wrap">
            <table className="teacher-table teacher-table--attendance">
              <thead>
                <tr>
                  <th className="teacher-col-roll">Roll No</th>
                  <th className="teacher-col-name">Student Name</th>
                  <th className="teacher-col-gender">Gender</th>
                  <th className="teacher-col-status" style={{ textAlign: 'center' }}>Attendance Status</th>
                </tr>
              </thead>
              <tbody>
                {roster.map((student) => (
                  <tr key={student.rollNo}>
                    <td className="teacher-col-roll">
                      <strong>#{student.rollNo}</strong>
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

