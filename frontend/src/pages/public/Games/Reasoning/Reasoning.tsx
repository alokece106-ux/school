// ============================================
// JPID PUBLIC SCHOOL — Reasoning Challenge Game
// ============================================
// A fully playable, interactive logical reasoning game.
// Accessible to everyone without login (visitors & students).
// Features 20-second countdown timer, 10 questions per round,
// 8 distinct reasoning categories, and question repetition prevention.
// ============================================

import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ChevronRight,
  Clock,
  Hash,
  Trophy,
  CheckCircle,
  XCircle,
  Timer,
  ArrowLeft,
  RotateCcw,
  Play,
  Check,
  X,
  Compass,
  Brain,
  Lightbulb,
  Eye,
  RefreshCw,
  Zap,
} from 'lucide-react';
import { Button } from '../../../../components/common/ui/Button';
import { useAuth } from '../../../../hooks/useAuth';
import {
  getRandomReasoningRoundQuestions,
  getReasoningUserKey,
  getReasoningProgress,
  saveAttemptedQuestionIds,
  resetAttemptedQuestionHistory,
  SECONDS_PER_QUESTION,
  POINTS_PER_CORRECT,
  QUESTIONS_PER_ROUND,
  type ReasoningQuestion,
  type ReasoningCategory,
} from '../../../../lib/reasoningEngine';
import './Reasoning.css';

// ---------- Types ----------

type GamePhase = 'setup' | 'playing' | 'results';

interface QuizResult {
  score: number;
  maxScore: number;
  correct: number;
  wrong: number;
  unanswered: number;
  total: number;
  accuracyPct: number;
}

// Category visual metadata
const CATEGORY_ICONS: Record<
  ReasoningCategory,
  { icon: React.ComponentType<{ size?: number; className?: string }>; emoji: string }
> = {
  number_series: { icon: Hash, emoji: '🔢' },
  pattern_recognition: { icon: Lightbulb, emoji: '🔷' },
  odd_one_out: { icon: Brain, emoji: '🔍' },
  analogy: { icon: Zap, emoji: '⚖️' },
  direction_position: { icon: Compass, emoji: '🧭' },
  visual_reasoning: { icon: Eye, emoji: '👁️' },
  logical_puzzles: { icon: Brain, emoji: '🧩' },
  everyday_reasoning: { icon: Clock, emoji: '⏰' },
};

const CATEGORIES_LIST: Array<{
  key: ReasoningCategory;
  labelEn: string;
  labelHi: string;
  emoji: string;
}> = [
  { key: 'number_series', labelEn: 'Number Series', labelHi: 'संख्या श्रृंखला', emoji: '🔢' },
  { key: 'pattern_recognition', labelEn: 'Shape & Pattern', labelHi: 'आकृति एवं पैटर्न', emoji: '🔷' },
  { key: 'odd_one_out', labelEn: 'Odd One Out', labelHi: 'विषम चुनें', emoji: '🔍' },
  { key: 'analogy', labelEn: 'Analogy', labelHi: 'सादृश्यता', emoji: '⚖️' },
  { key: 'direction_position', labelEn: 'Direction & Position', labelHi: 'दिशा और स्थिति', emoji: '🧭' },
  { key: 'visual_reasoning', labelEn: 'Visual Reasoning', labelHi: 'दृश्य तर्कशक्ति', emoji: '👁️' },
  { key: 'logical_puzzles', labelEn: 'Logical Puzzles', labelHi: 'तार्किक पहेलियाँ', emoji: '🧩' },
  { key: 'everyday_reasoning', labelEn: 'Everyday Reasoning', labelHi: 'दैनिक तर्क', emoji: '⏰' },
];

export function Reasoning() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const isHindi = Boolean(i18n.language && i18n.language.startsWith('hi'));

  // User storage key for question repetition prevention
  const userKey = getReasoningUserKey(user);

  // Game state
  const [phase, setPhase] = useState<GamePhase>('setup');
  const [questions, setQuestions] = useState<ReasoningQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(SECONDS_PER_QUESTION);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [unansweredCount, setUnansweredCount] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState<'A' | 'B' | 'C' | 'D' | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackType, setFeedbackType] = useState<'correct' | 'wrong' | 'timeout'>('correct');
  const [result, setResult] = useState<QuizResult | null>(null);
  const [progress, setProgress] = useState(() => getReasoningProgress(userKey));
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Refresh progress stats when userKey changes
  useEffect(() => {
    setProgress(getReasoningProgress(userKey));
  }, [userKey]);

  // Clear running countdown timer
  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Advance to next question or complete game
  const moveToNext = useCallback(() => {
    clearTimer();
    const nextIdx = currentIdx + 1;
    if (nextIdx >= questions.length) {
      // Game complete
      const totalQs = questions.length;
      const finalAccuracy = totalQs > 0 ? Math.round((correctCount / totalQs) * 100) : 0;
      setResult({
        score,
        maxScore: totalQs * POINTS_PER_CORRECT,
        correct: correctCount,
        wrong: wrongCount,
        unanswered: unansweredCount,
        total: totalQs,
        accuracyPct: finalAccuracy,
      });

      // Save all answered question IDs to prevent repetition
      const attemptedIds = questions.map((q) => q.id);
      saveAttemptedQuestionIds(userKey, attemptedIds);
      setProgress(getReasoningProgress(userKey));

      setPhase('results');
      return;
    }

    setCurrentIdx(nextIdx);
    setSelectedOptionId(null);
    setShowFeedback(false);
    setTimeLeft(SECONDS_PER_QUESTION);
  }, [clearTimer, currentIdx, questions, score, correctCount, wrongCount, unansweredCount, userKey]);

  // ---------- Countdown Timer (20 Seconds) ----------
  useEffect(() => {
    if (phase !== 'playing' || showFeedback) return;

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          // Timer reached 0 — mark as unanswered (0 points) and show timeout feedback
          clearTimer();
          setFeedbackType('timeout');
          setShowFeedback(true);
          setUnansweredCount((u) => u + 1);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearTimer();
  }, [phase, currentIdx, showFeedback, clearTimer]);

  // Auto-advance after feedback period (1.3 seconds)
  useEffect(() => {
    if (!showFeedback) return;
    const advanceTimer = setTimeout(() => {
      moveToNext();
    }, 1300);
    return () => clearTimeout(advanceTimer);
  }, [showFeedback, moveToNext]);

  // Clean up timer on unmount
  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  // ---------- Start / Restart Challenge ----------
  function startChallenge() {
    clearTimer();
    const { questions: roundQuestions, cycleReset } = getRandomReasoningRoundQuestions(
      userKey,
      QUESTIONS_PER_ROUND
    );

    if (cycleReset) {
      setResetNotice(t('games.reasoning.cycleNotice'));
      setTimeout(() => setResetNotice(null), 3000);
    }

    setQuestions(roundQuestions);
    setCurrentIdx(0);
    setScore(0);
    setCorrectCount(0);
    setWrongCount(0);
    setUnansweredCount(0);
    setSelectedOptionId(null);
    setShowFeedback(false);
    setTimeLeft(SECONDS_PER_QUESTION);
    setResult(null);
    setPhase('playing');
  }

  // ---------- Option Selection Handler ----------
  function handleOptionSelect(optionId: 'A' | 'B' | 'C' | 'D') {
    // Prevent multiple selections or answering during feedback
    if (showFeedback || selectedOptionId !== null) return;
    clearTimer();
    setSelectedOptionId(optionId);

    const current = questions[currentIdx];
    if (optionId === current.correctOptionId) {
      setFeedbackType('correct');
      setScore((s) => s + POINTS_PER_CORRECT);
      setCorrectCount((c) => c + 1);
    } else {
      setFeedbackType('wrong');
      setWrongCount((w) => w + 1);
    }
    setShowFeedback(true);
  }

  // Manual reset of question history
  function handleResetHistory() {
    resetAttemptedQuestionHistory(userKey);
    setProgress(getReasoningProgress(userKey));
    setResetNotice(t('games.reasoning.historyResetConfirm'));
    setTimeout(() => setResetNotice(null), 3000);
  }

  // ---------- Derived Values ----------
  const currentQuestion = questions[currentIdx] ?? null;
  const isDanger = timeLeft <= 5;
  const timerPct = (timeLeft / SECONDS_PER_QUESTION) * 100;

  // Active question text in current language
  const activeQuestionText = currentQuestion
    ? isHindi
      ? currentQuestion.question.hi
      : currentQuestion.question.en
    : '';

  // Active category label in current language
  const activeCategoryLabel = currentQuestion
    ? isHindi
      ? currentQuestion.categoryLabel.hi
      : currentQuestion.categoryLabel.en
    : '';

  // Correct option text for feedback banner
  const correctOption = currentQuestion
    ? currentQuestion.options.find((opt) => opt.id === currentQuestion.correctOptionId)
    : null;
  const correctOptionText = correctOption
    ? isHindi
      ? correctOption.text.hi
      : correctOption.text.en
    : '';

  // Format numbers to always use standard English/Roman digits (1, 2, 3...)
  const fmtNum = (n: number | string) => String(n);

  // Result messaging & icons
  const getResultBadge = () => {
    if (!result) return { emoji: '🧠', text: '' };
    if (result.accuracyPct >= 90) {
      return { emoji: '🏆', text: t('games.reasoning.resultExcellent') };
    }
    if (result.accuracyPct >= 70) {
      return { emoji: '🌟', text: t('games.reasoning.resultGreat') };
    }
    if (result.accuracyPct >= 50) {
      return { emoji: '👍', text: t('games.reasoning.resultGood') };
    }
    if (result.accuracyPct >= 30) {
      return { emoji: '💪', text: t('games.reasoning.resultKeepPracticing') };
    }
    return { emoji: '📚', text: t('games.reasoning.resultTryAgain') };
  };

  const resultBadge = getResultBadge();

  return (
    <>
      {/* Page Header with Breadcrumbs */}
      <section className="page-header">
        <div className="container page-header__content animate-fade-in-up">
          <nav className="page-header__breadcrumb" aria-label="Breadcrumb">
            <Link to="/">{t('nav.home')}</Link>
            <ChevronRight size={14} className="page-header__breadcrumb-separator" />
            <Link to="/games">{t('nav.games')}</Link>
            <ChevronRight size={14} className="page-header__breadcrumb-separator" />
            <span className="page-header__breadcrumb-current">{t('games.reasoning.title')}</span>
          </nav>
          <h1 className="page-header__title">{t('games.reasoning.title')}</h1>
          <p className="page-header__subtitle">{t('games.reasoning.subtitle')}</p>
        </div>
      </section>

      <section className="page-content rsc">
        <div className="container">

          {/* ==================================================== */}
          {/* SCREEN 1: SETUP / WELCOME SCREEN                    */}
          {/* ==================================================== */}
          {phase === 'setup' && (
            <div className="rsc__setup animate-fade-in-up">
              <div className="rsc__setup-card">
                <div className="rsc__setup-icon-bubble">
                  <Brain size={42} />
                </div>
                <h2 className="rsc__setup-title">{t('games.reasoning.setupTitle')}</h2>
                <p className="rsc__setup-subtitle">{t('games.reasoning.setupSubtitle')}</p>

                {/* Key Rules Badges */}
                <div className="rsc__rules-strip">
                  <div className="rsc__rule-badge">
                    <span className="rsc__rule-icon">⏱️</span>
                    <span className="rsc__rule-text">{t('games.reasoning.timePerQuestionNotice')}</span>
                  </div>
                  <div className="rsc__rule-badge">
                    <span className="rsc__rule-icon">🎯</span>
                    <span className="rsc__rule-text">{fmtNum(QUESTIONS_PER_ROUND)} {t('games.reasoning.hudQuestion')}</span>
                  </div>
                  <div className="rsc__rule-badge">
                    <span className="rsc__rule-icon">🏆</span>
                    <span className="rsc__rule-text">{t('games.reasoning.pointsPerCorrectNotice')}</span>
                  </div>
                </div>

                {/* Progress / History Bar */}
                <div className="rsc__progress-box">
                  <div className="rsc__progress-header">
                    <span className="rsc__progress-label">
                      {t('games.reasoning.progressExplored')}: {fmtNum(progress.attemptedCount)} / {fmtNum(progress.totalBankCount)}
                    </span>
                    {progress.attemptedCount > 0 && (
                      <button
                        type="button"
                        onClick={handleResetHistory}
                        className="rsc__reset-btn"
                        title={t('games.reasoning.resetHistoryBtn')}
                      >
                        <RefreshCw size={13} />
                        <span>{t('games.reasoning.resetHistoryBtn')}</span>
                      </button>
                    )}
                  </div>
                  <div className="rsc__progress-track">
                    <div
                      className="rsc__progress-fill"
                      style={{ width: `${progress.progressPct}%` }}
                    />
                  </div>
                  {resetNotice && (
                    <div className="rsc__reset-notice animate-fade-in">
                      {resetNotice}
                    </div>
                  )}
                </div>

                {/* Instructions Box */}
                <div className="rsc__instructions">
                  <span className="rsc__instructions-title">{t('games.reasoning.instructionsTitle')}:</span>
                  <span>{t('games.reasoning.instructionsDesc')}</span>
                </div>

                {/* Covered Categories Grid */}
                <div className="rsc__categories-preview">
                  <div className="rsc__categories-title">{t('games.reasoning.categoriesTitle')}</div>
                  <div className="rsc__categories-grid">
                    {CATEGORIES_LIST.map((cat) => (
                      <div key={cat.key} className="rsc__cat-chip">
                        <span className="rsc__cat-emoji">{cat.emoji}</span>
                        <span className="rsc__cat-name">{isHindi ? cat.labelHi : cat.labelEn}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Start Button */}
                <button
                  id="rsc-start-btn"
                  className="rsc__start-btn"
                  onClick={startChallenge}
                >
                  <Play size={20} className="rsc__start-icon" />
                  <span>{t('games.reasoning.startGame')}</span>
                </button>
              </div>
            </div>
          )}

          {/* ==================================================== */}
          {/* SCREEN 2: GAMEPLAY SCREEN                           */}
          {/* ==================================================== */}
          {phase === 'playing' && currentQuestion && (
            <div className="rsc__game animate-fade-in">
              {/* HUD Bar */}
              <div className="rsc__hud">
                {/* Question Progress */}
                <div className="rsc__hud-item" title={t('games.reasoning.hudQuestion')}>
                  <span className="rsc__hud-icon"><Hash size={18} /></span>
                  <span className="rsc__hud-label">{t('games.reasoning.hudQuestion')}:</span>
                  <span className="rsc__hud-value">
                    {fmtNum(currentIdx + 1)} / {fmtNum(questions.length)}
                  </span>
                </div>

                {/* Score */}
                <div className="rsc__hud-item" title={t('games.reasoning.hudScore')}>
                  <span className="rsc__hud-icon rsc__hud-icon--gold"><Trophy size={18} /></span>
                  <span className="rsc__hud-label">{t('games.reasoning.hudScore')}:</span>
                  <span className="rsc__hud-value rsc__hud-value--score">
                    {fmtNum(score)}
                  </span>
                </div>

                {/* Timer (20 Seconds Countdown) */}
                <div className={`rsc__hud-item rsc__hud-item--timer ${isDanger ? 'rsc__hud-item--danger' : ''}`} title={t('games.reasoning.hudTime')}>
                  <span className="rsc__hud-icon"><Clock size={18} /></span>
                  <span className="rsc__hud-value rsc__hud-value--timer">
                    {fmtNum(timeLeft)} {t('games.reasoning.timeShort')}
                  </span>
                </div>
              </div>

              {/* Countdown Progress Bar */}
              <div className="rsc__timer-bar-track">
                <div
                  className={`rsc__timer-bar-fill ${isDanger ? 'rsc__timer-bar-fill--danger' : ''}`}
                  style={{ width: `${timerPct}%` }}
                />
              </div>

              {/* Main Question Card */}
              <div className="rsc__question-card animate-scale-in" key={currentQuestion.id}>
                <div className="rsc__card-top-row">
                  {/* Category Badge */}
                  <span className={`rsc__category-badge rsc__category-badge--${currentQuestion.category}`}>
                    <span className="rsc__category-emoji">
                      {CATEGORY_ICONS[currentQuestion.category]?.emoji ?? '✨'}
                    </span>
                    <span>{activeCategoryLabel}</span>
                  </span>

                  {/* Question Counter Tag */}
                  <span className="rsc__question-tag">
                    {t('games.reasoning.questionLabel', {
                      current: fmtNum(currentIdx + 1),
                      total: fmtNum(questions.length),
                    })}
                  </span>
                </div>

                {/* Optional Visual Display */}
                {currentQuestion.visual && (
                  <div className="rsc__visual-box">
                    <span className="rsc__visual-content">{currentQuestion.visual.content}</span>
                  </div>
                )}

                {/* Question Prompt */}
                <h3 className="rsc__question-text">
                  {activeQuestionText}
                </h3>
              </div>

              {/* 4 Multiple Choice Options (A, B, C, D) */}
              <div className="rsc__options-grid">
                {currentQuestion.options.map((option) => {
                  const isSelected = selectedOptionId === option.id;
                  const isCorrect = option.id === currentQuestion.correctOptionId;

                  let optionClass = 'rsc__option-btn';
                  if (showFeedback) {
                    if (isCorrect) {
                      optionClass += ' rsc__option-btn--correct';
                    } else if (isSelected && !isCorrect) {
                      optionClass += ' rsc__option-btn--wrong';
                    } else {
                      optionClass += ' rsc__option-btn--dimmed';
                    }
                  }

                  const activeOptionText = isHindi ? option.text.hi : option.text.en;

                  return (
                    <button
                      key={option.id}
                      id={`rsc-option-${option.id}`}
                      className={optionClass}
                      onClick={() => handleOptionSelect(option.id)}
                      disabled={showFeedback || selectedOptionId !== null}
                      type="button"
                    >
                      <span className="rsc__option-letter">{option.id}</span>
                      <span className="rsc__option-text">{activeOptionText}</span>
                      {showFeedback && isCorrect && (
                        <span className="rsc__option-feedback-icon rsc__option-feedback-icon--correct">
                          <Check size={18} />
                        </span>
                      )}
                      {showFeedback && isSelected && !isCorrect && (
                        <span className="rsc__option-feedback-icon rsc__option-feedback-icon--wrong">
                          <X size={18} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Instant Feedback Toast */}
              {showFeedback && (
                <div
                  className={`rsc__feedback-banner rsc__feedback-banner--${feedbackType} animate-fade-in`}
                  role="status"
                >
                  {feedbackType === 'correct' && (
                    <>
                      <CheckCircle size={20} className="rsc__feedback-icon" />
                      <span>{t('games.reasoning.feedbackCorrect')}</span>
                    </>
                  )}
                  {feedbackType === 'wrong' && (
                    <>
                      <XCircle size={20} className="rsc__feedback-icon" />
                      <span>
                        {t('games.reasoning.feedbackWrong', {
                          answer: correctOptionText,
                        })}
                      </span>
                    </>
                  )}
                  {feedbackType === 'timeout' && (
                    <>
                      <Timer size={20} className="rsc__feedback-icon" />
                      <span>
                        {t('games.reasoning.feedbackTimeout', {
                          answer: correctOptionText,
                        })}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ==================================================== */}
          {/* SCREEN 3: RESULTS SCREEN                            */}
          {/* ==================================================== */}
          {phase === 'results' && result && (
            <div className="rsc__results animate-fade-in-up">
              <div className="rsc__results-card">
                <div className="rsc__results-emoji" aria-hidden="true">
                  {resultBadge.emoji}
                </div>
                <h2 className="rsc__results-title">{t('games.reasoning.resultsTitle')}</h2>
                <p className="rsc__results-message">{resultBadge.text}</p>

                {/* Score & Accuracy Circle */}
                <div
                  className="rsc__score-circle"
                  style={{ '--score-pct': `${result.accuracyPct}%` } as React.CSSProperties}
                >
                  <div className="rsc__score-circle-inner">
                    <span className="rsc__score-value">{fmtNum(result.score)}</span>
                    <span className="rsc__score-sub">/ {fmtNum(result.maxScore)} pts</span>
                    <span className="rsc__score-acc">{fmtNum(result.accuracyPct)}% {t('games.reasoning.accuracyLabel')}</span>
                  </div>
                </div>

                {/* 4-Stat Performance Grid */}
                <div className="rsc__stats-grid">
                  <div className="rsc__stat-box rsc__stat-box--total">
                    <div className="rsc__stat-value">{fmtNum(result.total)}</div>
                    <div className="rsc__stat-label">{t('games.reasoning.statTotalQuestions')}</div>
                  </div>
                  <div className="rsc__stat-box rsc__stat-box--correct">
                    <div className="rsc__stat-value">{fmtNum(result.correct)}</div>
                    <div className="rsc__stat-label">{t('games.reasoning.statCorrect')}</div>
                  </div>
                  <div className="rsc__stat-box rsc__stat-box--wrong">
                    <div className="rsc__stat-value">{fmtNum(result.wrong)}</div>
                    <div className="rsc__stat-label">{t('games.reasoning.statWrong')}</div>
                  </div>
                  <div className="rsc__stat-box rsc__stat-box--unanswered">
                    <div className="rsc__stat-value">{fmtNum(result.unanswered)}</div>
                    <div className="rsc__stat-label">{t('games.reasoning.statUnanswered')}</div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="rsc__results-actions">
                  <Button
                    variant="accent"
                    size="lg"
                    onClick={startChallenge}
                    id="rsc-play-again"
                  >
                    <RotateCcw size={18} />
                    <span>{t('games.reasoning.playAgain')}</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="lg"
                    as="link"
                    to="/games"
                    id="rsc-back-to-games"
                  >
                    <ArrowLeft size={18} />
                    <span>{t('games.reasoning.backToGames')}</span>
                  </Button>
                </div>
              </div>
            </div>
          )}

        </div>
      </section>
    </>
  );
}

