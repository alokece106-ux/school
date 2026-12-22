// ============================================
// JPID PUBLIC SCHOOL — Student Self Test Portal
// ============================================

import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  BarChart3,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Clock,
  Award,
  X,
  ArrowLeft,
} from 'lucide-react';
import {
  SelfTestApi,
  type StudentCatalogResponse,
  type StudentPerformanceResponse,
} from '../../../services/selfTests/selfTestService';
import '../../admin/SelfTestManagement/SelfTestManagement.css';
import './SelfTestPortal.css';

type ChapterCard = StudentCatalogResponse['subjects'][number]['chapters'][number];

export function SelfTestPortal() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'tests' | 'performance'>('tests');
  const [catalog, setCatalog] = useState<StudentCatalogResponse | null>(null);
  const [performance, setPerformance] = useState<StudentPerformanceResponse | null>(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [preTestChapter, setPreTestChapter] = useState<ChapterCard | null>(null);
  const [starting, setStarting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [cat, perf] = await Promise.all([
        SelfTestApi.getStudentCatalog(),
        SelfTestApi.getStudentPerformance(),
      ]);
      setCatalog(cat);
      setPerformance(perf);
      if (cat.subjects.length > 0) {
        setSelectedSubjectId((prev) =>
          prev && cat.subjects.some((s) => s.subjectId === prev)
            ? prev
            : cat.subjects[0].subjectId
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load Self Test portal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeSubject =
    catalog?.subjects.find((s) => s.subjectId === selectedSubjectId) ||
    catalog?.subjects[0] ||
    null;

  const handleStartTest = async (chapter: ChapterCard) => {
    setStarting(true);
    setErrorMsg(null);
    try {
      const { attempt } = await SelfTestApi.startOrResumeAttempt(chapter.chapterId);
      setPreTestChapter(null);
      navigate(`/student/self-test/attempt/${attempt.id}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to start this Self Test right now.');
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="st-portal">
      <div className="st-hero">
        <div>
          <button
            type="button"
            onClick={() => navigate('/student/dashboard')}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
              color: 'rgba(255,255,255,0.85)', fontSize: '0.84rem', marginBottom: '0.5rem', cursor: 'pointer',
            }}
          >
            <ArrowLeft size={15} /> Back to Dashboard
          </button>
          <h1 className="st-hero__title">Chapter-Wise Self Test</h1>
          <p className="st-hero__sub">
            20 Random MCQs • 20 Marks • No Negative Marking • Instant Score & Answer Review
          </p>
        </div>
        <div className="st-hero__pill">
          {catalog?.student.className ? `Class ${catalog.student.className}` : 'Student Portal'}
          {catalog?.student.sectionName ? ` (${catalog.student.sectionName})` : ''}
        </div>
      </div>

      {errorMsg && (
        <div className="st-alert st-alert--error" role="alert">
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <AlertCircle size={16} /> {errorMsg}
          </span>
          <button type="button" onClick={() => setErrorMsg(null)}><X size={16} /></button>
        </div>
      )}

      <div className="st-admin__tabs" role="tablist">
        <button type="button" className={`st-tab ${tab === 'tests' ? 'st-tab--active' : ''}`} onClick={() => setTab('tests')}>
          <BookOpen size={16} /> Self Tests
        </button>
        <button type="button" className={`st-tab ${tab === 'performance' ? 'st-tab--active' : ''}`} onClick={() => setTab('performance')}>
          <BarChart3 size={16} /> My Performance ({performance?.totalCompletedAttempts ?? 0})
        </button>
      </div>

      {loading ? (
        <div className="st-card"><div className="st-empty">Loading Self Tests for your class...</div></div>
      ) : tab === 'tests' ? (
        !catalog || catalog.subjects.length === 0 ? (
          <div className="st-card">
            <div className="st-empty">
              No subjects or published Self Tests are available for your class yet. Please check back once your school uploads chapter Question Banks.
            </div>
          </div>
        ) : (
          <>
            <div className="st-subject-pills" role="tablist">
              {catalog.subjects.map((sub) => (
                <button
                  key={sub.subjectId}
                  type="button"
                  className={`st-subject-pill ${activeSubject?.subjectId === sub.subjectId ? 'st-subject-pill--active' : ''}`}
                  onClick={() => setSelectedSubjectId(sub.subjectId)}
                >
                  {sub.name} ({sub.publishedCount}/{sub.totalChapters})
                </button>
              ))}
            </div>

            {activeSubject && activeSubject.chapters.length === 0 ? (
              <div className="st-card">
                <div className="st-empty">No chapters have been added under {activeSubject.name} yet.</div>
              </div>
            ) : (
              <div className="st-chapter-grid">
                {activeSubject?.chapters.map((ch) => (
                  <div key={ch.chapterId} className="st-chapter-card">
                    <div className="st-chapter-card__top">
                      <h3 className="st-chapter-card__title">{ch.chapterName}</h3>
                      <span className={`st-badge ${ch.isAvailable ? 'st-badge--published' : 'st-badge--muted'}`}>
                        {ch.isAvailable ? 'Published' : 'Unavailable'}
                      </span>
                    </div>

                    <div className="st-chapter-card__meta">
                      <div>Questions <strong>{ch.totalQuestions} MCQs</strong></div>
                      <div>Total Marks <strong>{ch.totalMarks}</strong></div>
                      <div>Attempts <strong>{ch.completedAttempts}</strong></div>
                      <div>
                        Best / Latest{' '}
                        <strong>
                          {ch.highestScore !== null ? `${ch.highestScore}/20` : '—'} /{' '}
                          {ch.latestScore !== null ? `${ch.latestScore}/20` : '—'}
                        </strong>
                      </div>
                    </div>

                    {!ch.isAvailable ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem', color: '#64748b' }}>
                        <Clock size={15} /> Question Bank not published yet.
                      </div>
                    ) : ch.inProgressAttemptId ? (
                      <button
                        type="button"
                        className="st-btn st-btn--warn"
                        onClick={() => navigate(`/student/self-test/attempt/${ch.inProgressAttemptId}`)}
                      >
                        <Play size={15} /> Resume In-Progress Test
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="st-btn st-btn--primary"
                        onClick={() => setPreTestChapter(ch)}
                      >
                        {ch.completedAttempts > 0 ? <><RotateCcw size={15} /> Retake Test</> : <><Play size={15} /> Start Test</>}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )
      ) : (
        /* ---------------- PERFORMANCE TAB ---------------- */
        <>
          <div className="st-kpi-grid">
            <div className="st-kpi"><span className="st-kpi__label">Completed Attempts</span><span className="st-kpi__value">{performance?.totalCompletedAttempts ?? 0}</span></div>
            <div className="st-kpi"><span className="st-kpi__label">Average Score</span><span className="st-kpi__value">{performance?.averageScore ?? 0} / 20</span></div>
            <div className="st-kpi"><span className="st-kpi__label">Highest Score</span><span className="st-kpi__value" style={{ color: '#059669' }}>{performance?.highestScore ?? 0} / 20</span></div>
            <div className="st-kpi"><span className="st-kpi__label">Overall Accuracy</span><span className="st-kpi__value">{performance?.overallAccuracy ?? 0}%</span></div>
          </div>

          <div className="st-card">
            <h2 className="st-card__title"><Award size={18} /> Chapter-Wise Performance</h2>
            {!performance || performance.chapterWisePerformance.length === 0 ? (
              <div className="st-empty">Complete your first Self Test to see chapter-wise analytics here.</div>
            ) : (
              <div className="st-table-wrap">
                <table className="st-table">
                  <thead>
                    <tr><th>Subject</th><th>Chapter</th><th>Attempts</th><th>Latest Score</th><th>Highest Score</th><th>Average</th></tr>
                  </thead>
                  <tbody>
                    {performance.chapterWisePerformance.map((row) => (
                      <tr key={row.chapterId}>
                        <td>{row.subjectName}</td>
                        <td><strong>{row.chapterName}</strong></td>
                        <td>{row.attempts}</td>
                        <td>{row.latestScore} / 20</td>
                        <td><strong>{row.highestScore} / 20</strong></td>
                        <td>{row.averageScore} / 20</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="st-card">
            <h2 className="st-card__title"><CheckCircle2 size={18} /> Attempt History</h2>
            {!performance || performance.attemptHistory.length === 0 ? (
              <div className="st-empty">No completed test attempts yet.</div>
            ) : (
              <div className="st-table-wrap">
                <table className="st-table">
                  <thead>
                    <tr><th>Attempt #</th><th>Subject</th><th>Chapter</th><th>Score</th><th>%</th><th>Date</th><th>Action</th></tr>
                  </thead>
                  <tbody>
                    {performance.attemptHistory.map((h) => (
                      <tr key={h.attemptId}>
                        <td>#{h.attemptNumber}</td>
                        <td>{h.subjectName}</td>
                        <td><strong>{h.chapterName}</strong></td>
                        <td>{h.score} / {h.totalMarks}</td>
                        <td>{h.percentage}%</td>
                        <td>{h.submittedAt ? new Date(h.submittedAt).toLocaleDateString('en-IN') : '—'}</td>
                        <td>
                          <button type="button" className="st-btn st-btn--primary st-btn--sm" onClick={() => navigate(`/student/self-test/result/${h.attemptId}`)}>
                            View Result
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ---------------- PRE-TEST INSTRUCTIONS MODAL ---------------- */}
      {preTestChapter && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 1000,
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem',
          }}
          onClick={() => setPreTestChapter(null)}
        >
          <div className="st-card" style={{ width: '100%', maxWidth: '500px' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="st-card__title">{preTestChapter.chapterName}</h3>
              <button type="button" onClick={() => setPreTestChapter(null)}><X size={18} /></button>
            </div>
            <div className="st-chapter-card__meta">
              <div>Total Questions <strong>20 MCQs</strong></div>
              <div>Total Marks <strong>20 Marks</strong></div>
              <div>Marks per Question <strong>+1 Mark</strong></div>
              <div>Negative Marking <strong>None</strong></div>
            </div>
            <ul style={{ fontSize: '0.88rem', lineHeight: 1.65, paddingLeft: '1.1rem', listStyle: 'disc' }}>
              <li>Each attempt selects 20 unique random questions prioritizing unseen questions.</li>
              <li>There is no countdown timer — take your time and answer carefully.</li>
              <li>Your answers are saved automatically so refreshing will resume your exact attempt.</li>
              <li>Once submitted, your score is calculated on the server and answers are locked.</li>
            </ul>
            <div className="st-actions" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="st-btn st-btn--ghost" onClick={() => setPreTestChapter(null)}>Cancel</button>
              <button type="button" className="st-btn st-btn--success" disabled={starting} onClick={() => handleStartTest(preTestChapter)}>
                {starting ? 'Starting...' : 'Begin Self Test'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
