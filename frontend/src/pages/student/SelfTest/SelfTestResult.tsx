// ============================================
// JPID PUBLIC SCHOOL — Self Test Result & Answer Review
// ============================================

import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, RotateCcw, CheckCircle2, XCircle, MinusCircle, Award } from 'lucide-react';
import {
  SelfTestApi,
  type AttemptResultResponse,
  type McqOption,
} from '../../../services/selfTests/selfTestService';
import '../../admin/SelfTestManagement/SelfTestManagement.css';
import './SelfTestPortal.css';

export function SelfTestResult() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<AttemptResultResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retaking, setRetaking] = useState(false);

  useEffect(() => {
    if (!attemptId) return;
    setLoading(true);
    SelfTestApi.getAttemptResult(attemptId)
      .then(setData)
      .catch((err) => setErrorMsg(err?.message || 'Failed to load result.'))
      .finally(() => setLoading(false));
  }, [attemptId]);

  const handleRetake = async () => {
    if (!data?.result.chapterId) return;
    setRetaking(true);
    try {
      const { attempt } = await SelfTestApi.startOrResumeAttempt(data.result.chapterId);
      navigate(`/student/self-test/attempt/${attempt.id}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not start retake.');
      setRetaking(false);
    }
  };

  if (loading) {
    return <div className="st-portal"><div className="st-card"><div className="st-empty">Loading your result...</div></div></div>;
  }

  if (!data) {
    return (
      <div className="st-portal">
        <div className="st-alert st-alert--error">
          <span>{errorMsg || 'Result not found.'}</span>
          <button type="button" className="st-btn st-btn--ghost st-btn--sm" onClick={() => navigate('/student/self-test')}>
            Back to Self Tests
          </button>
        </div>
      </div>
    );
  }

  const { result, review } = data;

  return (
    <div className="st-portal">
      <div className="st-hero">
        <div>
          <h1 className="st-hero__title">{result.chapterName} — Result</h1>
          <p className="st-hero__sub">
            {result.subjectName} • Attempt #{result.attemptNumber} • Submitted{' '}
            {new Date(result.submittedAt).toLocaleString('en-IN')}
          </p>
        </div>
        <div className="st-hero__pill" style={{ fontSize: '1.1rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
          <Award size={20} /> {result.score} / {result.totalMarks} ({result.percentage}%)
        </div>
      </div>

      <div className="st-kpi-grid">
        <div className="st-kpi"><span className="st-kpi__label">Total Questions</span><span className="st-kpi__value">{result.totalQuestions}</span></div>
        <div className="st-kpi"><span className="st-kpi__label">Attempted</span><span className="st-kpi__value">{result.attemptedCount}</span></div>
        <div className="st-kpi"><span className="st-kpi__label">Correct (+1)</span><span className="st-kpi__value" style={{ color: '#059669' }}>{result.correctCount}</span></div>
        <div className="st-kpi"><span className="st-kpi__label">Incorrect (0)</span><span className="st-kpi__value" style={{ color: '#dc2626' }}>{result.incorrectCount}</span></div>
        <div className="st-kpi"><span className="st-kpi__label">Unanswered (0)</span><span className="st-kpi__value" style={{ color: '#64748b' }}>{result.unansweredCount}</span></div>
        <div className="st-kpi"><span className="st-kpi__label">Percentage</span><span className="st-kpi__value">{result.percentage}%</span></div>
      </div>

      <div className="st-actions">
        <button type="button" className="st-btn st-btn--ghost" onClick={() => navigate('/student/self-test')}>
          <ArrowLeft size={15} /> Back to Self Tests
        </button>
        <button type="button" className="st-btn st-btn--primary" disabled={retaking} onClick={handleRetake}>
          <RotateCcw size={15} /> {retaking ? 'Starting...' : 'Retake Test (New Random Set)'}
        </button>
      </div>

      <div className="st-card">
        <h2 className="st-card__title">Answer Review</h2>
        {review.map((item) => (
          <div
            key={item.questionOrder}
            className={`st-review-card ${
              item.isUnanswered ? '' : item.isCorrect ? 'st-review-card--correct' : 'st-review-card--wrong'
            }`}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <strong>Question {item.questionOrder}</strong>
              {item.isUnanswered ? (
                <span className="st-badge st-badge--muted" style={{ display: 'inline-flex', gap: '0.25rem' }}>
                  <MinusCircle size={13} /> Unanswered
                </span>
              ) : item.isCorrect ? (
                <span className="st-badge st-badge--published" style={{ display: 'inline-flex', gap: '0.25rem' }}>
                  <CheckCircle2 size={13} /> Correct (+1)
                </span>
              ) : (
                <span className="st-badge st-badge--danger" style={{ display: 'inline-flex', gap: '0.25rem' }}>
                  <XCircle size={13} /> Incorrect (0)
                </span>
              )}
            </div>

            <div style={{ fontWeight: 600, whiteSpace: 'pre-wrap' }}>{item.questionText}</div>
            {item.imageUrl && (
              <img src={item.imageUrl} alt={`Q${item.questionOrder} diagram`} style={{ maxHeight: '220px', objectFit: 'contain' }} />
            )}

            <div className="st-options-grid">
              {(['A', 'B', 'C', 'D'] as McqOption[]).map((opt) => {
                const isRight = item.correctOption === opt;
                const isPicked = item.selectedOption === opt;
                return (
                  <div
                    key={opt}
                    className={`st-opt-pill ${isRight ? 'st-opt-pill--correct' : ''}`}
                    style={isPicked && !isRight ? { borderColor: '#dc2626', background: '#fef2f2', color: '#991b1b' } : undefined}
                  >
                    <strong>({opt})</strong> {item.options[opt]}
                    {isRight && ' ✓'}
                    {isPicked && !isRight && ' (Your Answer)'}
                  </div>
                );
              })}
            </div>

            {item.explanation && (
              <div style={{ fontSize: '0.86rem', color: '#334155', background: '#f1f5f9', padding: '0.6rem 0.85rem', borderRadius: '8px' }}>
                <strong>Explanation:</strong> {item.explanation}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
