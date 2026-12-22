// ============================================
// JPID PUBLIC SCHOOL — Online Self Test Runner
// ============================================
// No countdown timer. Progressive server persistence.
// Restores exact questions, order, and answers after refresh.
// Never exposes correct answers before final submission.
// ============================================

import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Flag,
  Eraser,
  Send,
  AlertCircle,
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  SelfTestApi,
  type AttemptQuestionsResponse,
  type McqOption,
} from '../../../services/selfTests/selfTestService';
import '../../admin/SelfTestManagement/SelfTestManagement.css';
import './SelfTestPortal.css';

export function SelfTestRunner() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();

  const [data, setData] = useState<AttemptQuestionsResponse | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadAttempt = useCallback(async () => {
    if (!attemptId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await SelfTestApi.getAttemptQuestions(attemptId);
      if (res.attempt.status === 'submitted') {
        navigate(`/student/self-test/result/${attemptId}`, { replace: true });
        return;
      }
      setData(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load test attempt.');
    } finally {
      setLoading(false);
    }
  }, [attemptId, navigate]);

  useEffect(() => {
    loadAttempt();
  }, [loadAttempt]);

  const currentQuestion = data?.questions[currentIdx] || null;

  const persistAnswer = async (
    attemptQuestionId: string,
    selectedOption: McqOption | null,
    isMarkedForReview: boolean,
    isVisited = true
  ) => {
    if (!attemptId) return;
    setSyncState('saving');
    try {
      await SelfTestApi.saveAnswer(attemptId, {
        attemptQuestionId,
        selectedOption,
        isVisited,
        isMarkedForReview,
      });
      setSyncState('saved');
    } catch (err: any) {
      setSyncState('error');
      setErrorMsg(err?.message || 'Could not sync answer. Check your connection.');
    }
  };

  // Mark visited when opening a question for the first time
  useEffect(() => {
    if (!currentQuestion || currentQuestion.isVisited || !attemptId) return;
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        questions: prev.questions.map((q) =>
          q.attemptQuestionId === currentQuestion.attemptQuestionId ? { ...q, isVisited: true } : q
        ),
      };
    });
    void persistAnswer(
      currentQuestion.attemptQuestionId,
      currentQuestion.selectedOption,
      currentQuestion.isMarkedForReview,
      true
    );
  }, [currentQuestion?.attemptQuestionId]);

  const handleSelectOption = (opt: McqOption) => {
    if (!currentQuestion) return;
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        questions: prev.questions.map((q) =>
          q.attemptQuestionId === currentQuestion.attemptQuestionId
            ? { ...q, selectedOption: opt, isVisited: true }
            : q
        ),
      };
    });
    void persistAnswer(currentQuestion.attemptQuestionId, opt, currentQuestion.isMarkedForReview, true);
  };

  const handleClearResponse = () => {
    if (!currentQuestion) return;
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        questions: prev.questions.map((q) =>
          q.attemptQuestionId === currentQuestion.attemptQuestionId
            ? { ...q, selectedOption: null, isVisited: true }
            : q
        ),
      };
    });
    void persistAnswer(currentQuestion.attemptQuestionId, null, currentQuestion.isMarkedForReview, true);
  };

  const handleToggleReview = () => {
    if (!currentQuestion) return;
    const nextReview = !currentQuestion.isMarkedForReview;
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        questions: prev.questions.map((q) =>
          q.attemptQuestionId === currentQuestion.attemptQuestionId
            ? { ...q, isMarkedForReview: nextReview, isVisited: true }
            : q
        ),
      };
    });
    void persistAnswer(currentQuestion.attemptQuestionId, currentQuestion.selectedOption, nextReview, true);
  };

  const handleSaveAndNext = async () => {
    if (!currentQuestion || !data) return;
    await persistAnswer(
      currentQuestion.attemptQuestionId,
      currentQuestion.selectedOption,
      currentQuestion.isMarkedForReview,
      true
    );
    if (currentIdx < data.questions.length - 1) {
      setCurrentIdx((i) => i + 1);
    }
  };

  const handleFinalSubmit = async () => {
    if (!attemptId || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await SelfTestApi.submitAttempt(attemptId);
      setShowSubmitModal(false);
      navigate(`/student/self-test/result/${attemptId}`, { replace: true });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Submission failed. Please try again.');
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="st-portal">
        <div className="st-card"><div className="st-empty">Loading your Self Test...</div></div>
      </div>
    );
  }

  if (!data || !currentQuestion) {
    return (
      <div className="st-portal">
        <div className="st-alert st-alert--error">
          <span>{errorMsg || 'Test attempt could not be loaded.'}</span>
          <button type="button" className="st-btn st-btn--ghost st-btn--sm" onClick={() => navigate('/student/self-test')}>
            Back to Self Tests
          </button>
        </div>
      </div>
    );
  }

  const totalCount = data.questions.length;
  const attemptedCount = data.questions.filter((q) => q.selectedOption !== null).length;
  const unattemptedCount = totalCount - attemptedCount;

  return (
    <div className="st-portal">
      <div className="st-hero">
        <div>
          <h1 className="st-hero__title">{data.attempt.chapterName}</h1>
          <p className="st-hero__sub">
            {data.attempt.subjectName} • Attempt #{data.attempt.attemptNumber} • {totalCount} MCQs • {data.attempt.totalMarks} Marks • No Negative Marking
          </p>
        </div>
        <div className="st-hero__pill" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          {syncState === 'saving' && 'Saving answer...'}
          {syncState === 'saved' && <><CheckCircle2 size={14} /> Progress Saved</>}
          {syncState === 'error' && <><AlertCircle size={14} /> Sync Warning</>}
        </div>
      </div>

      {errorMsg && (
        <div className="st-alert st-alert--error" role="alert">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}><X size={16} /></button>
        </div>
      )}

      <div className="st-runner-layout">
        <div className="st-runner-qcard">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <span className="st-badge st-badge--ready">Question {currentQuestion.questionOrder} of {totalCount}</span>
            <span style={{ fontSize: '0.82rem', color: '#64748b' }}>1 Mark • No Negative Marking</span>
          </div>

          <div className="st-runner-qtext">{currentQuestion.questionText}</div>

          {currentQuestion.imageUrl && (
            <img
              src={currentQuestion.imageUrl}
              alt={`Question ${currentQuestion.questionOrder} diagram`}
              style={{ maxHeight: '280px', borderRadius: '8px', objectFit: 'contain', border: '1px solid #cbd5e1' }}
            />
          )}

          <div className="st-runner-options">
            {(['A', 'B', 'C', 'D'] as McqOption[]).map((opt) => {
              const isSelected = currentQuestion.selectedOption === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  className={`st-runner-opt ${isSelected ? 'st-runner-opt--selected' : ''}`}
                  onClick={() => handleSelectOption(opt)}
                >
                  <span className="st-runner-opt__letter">{opt}</span>
                  <span>{currentQuestion.options[opt]}</span>
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.5rem', marginTop: '0.5rem' }}>
            <div className="st-actions">
              <button
                type="button"
                className="st-btn st-btn--ghost"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft size={16} /> Previous
              </button>
              <button type="button" className="st-btn st-btn--ghost" onClick={handleClearResponse}>
                <Eraser size={15} /> Clear Response
              </button>
              <button
                type="button"
                className={`st-btn ${currentQuestion.isMarkedForReview ? 'st-btn--warn' : 'st-btn--ghost'}`}
                onClick={handleToggleReview}
              >
                <Flag size={15} /> {currentQuestion.isMarkedForReview ? 'Unmark Review' : 'Mark for Review'}
              </button>
            </div>
            <button type="button" className="st-btn st-btn--primary" onClick={handleSaveAndNext}>
              {currentIdx < totalCount - 1 ? <>Save & Next <ChevronRight size={16} /></> : 'Save Answer'}
            </button>
          </div>
        </div>

        <aside className="st-palette-card">
          <h3 className="st-card__title">Question Palette</h3>
          <div className="st-palette-grid">
            {data.questions.map((q, idx) => {
              let stateCls = 'st-pal-btn--not-visited';
              if (q.isMarkedForReview) stateCls = 'st-pal-btn--review';
              else if (q.selectedOption !== null) stateCls = 'st-pal-btn--answered';
              else if (q.isVisited) stateCls = 'st-pal-btn--not-answered';

              return (
                <button
                  key={q.attemptQuestionId}
                  type="button"
                  className={`st-pal-btn ${stateCls} ${idx === currentIdx ? 'st-pal-btn--current' : ''}`}
                  onClick={() => setCurrentIdx(idx)}
                >
                  {q.questionOrder}
                </button>
              );
            })}
          </div>

          <div className="st-legend">
            <div><span className="st-legend-dot" style={{ background: '#dcfce7' }} />Answered ({attemptedCount})</div>
            <div><span className="st-legend-dot" style={{ background: '#fee2e2' }} />Not Answered</div>
            <div><span className="st-legend-dot" style={{ background: '#fef3c7' }} />Marked Review</div>
            <div><span className="st-legend-dot" style={{ background: '#e2e8f0' }} />Not Visited</div>
          </div>

          <button
            type="button"
            className="st-btn st-btn--success"
            style={{ width: '100%', padding: '0.75rem' }}
            onClick={() => setShowSubmitModal(true)}
          >
            <Send size={16} /> Final Submit
          </button>
        </aside>
      </div>

      {showSubmitModal && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 1000,
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem',
          }}
          onClick={() => !submitting && setShowSubmitModal(false)}
        >
          <div className="st-card" style={{ width: '100%', maxWidth: '460px' }} onClick={(e) => e.stopPropagation()}>
            <h3 className="st-card__title">Submit Self Test?</h3>
            <p style={{ fontSize: '0.9rem', margin: 0 }}>
              Once submitted, your answers will be locked and your score will be calculated immediately.
            </p>
            <div className="st-chapter-card__meta">
              <div>Total Questions <strong>{totalCount}</strong></div>
              <div>Attempted <strong>{attemptedCount}</strong></div>
              <div>Unattempted <strong>{unattemptedCount}</strong></div>
              <div>Negative Marking <strong>None</strong></div>
            </div>
            <div className="st-actions" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="st-btn st-btn--ghost" disabled={submitting} onClick={() => setShowSubmitModal(false)}>
                Keep Reviewing
              </button>
              <button type="button" className="st-btn st-btn--success" disabled={submitting} onClick={handleFinalSubmit}>
                {submitting ? 'Submitting...' : 'Confirm Final Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
