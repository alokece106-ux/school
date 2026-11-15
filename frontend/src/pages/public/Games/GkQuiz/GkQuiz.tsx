// ============================================
// JPID PUBLIC SCHOOL — GK Quiz Game
// ============================================
// A fully playable General Knowledge quiz game.
// Accessible without login. Fully localized in English and Hindi.
// 10 seconds per question, 10 points per correct answer.
// Topics include India GK, World GK, Science, Geography,
// History, Sports, Important Days, and Animals & Nature.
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
  Sparkles,
  Award,
  Globe,
  Flag,
  Compass,
  Landmark,
  Calendar,
  TreePine,
  HelpCircle,
} from 'lucide-react';
import { Button } from '../../../../components/common/ui/Button';
import {
  getRandomGkQuizQuestions,
  SECONDS_PER_QUESTION,
  POINTS_PER_CORRECT,
  QUESTIONS_PER_ROUND,
  type GkQuestion,
  type GkCategory,
} from '../../../../lib/gkQuizEngine';
import './GkQuiz.css';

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
  GkCategory,
  { icon: React.ComponentType<{ size?: number; className?: string }>; emoji: string }
> = {
  india: { icon: Flag, emoji: '🇮🇳' },
  world: { icon: Globe, emoji: '🌍' },
  science: { icon: Sparkles, emoji: '🔬' },
  geography: { icon: Compass, emoji: '🗺️' },
  history: { icon: Landmark, emoji: '🏛️' },
  sports: { icon: Award, emoji: '🏆' },
  important_days: { icon: Calendar, emoji: '📅' },
  nature: { icon: TreePine, emoji: '🦁' },
};

const CATEGORIES_LIST: Array<{ key: GkCategory; labelEn: string; labelHi: string; emoji: string }> = [
  { key: 'india', labelEn: 'India GK', labelHi: 'भारत सामान्य ज्ञान', emoji: '🇮🇳' },
  { key: 'world', labelEn: 'World GK', labelHi: 'विश्व सामान्य ज्ञान', emoji: '🌍' },
  { key: 'science', labelEn: 'Science', labelHi: 'विज्ञान', emoji: '🔬' },
  { key: 'geography', labelEn: 'Geography', labelHi: 'भूगोल', emoji: '🗺️' },
  { key: 'history', labelEn: 'History', labelHi: 'इतिहास', emoji: '🏛️' },
  { key: 'sports', labelEn: 'Sports', labelHi: 'खेलकूद', emoji: '🏆' },
  { key: 'important_days', labelEn: 'Important Days', labelHi: 'महत्वपूर्ण दिवस', emoji: '📅' },
  { key: 'nature', labelEn: 'Animals & Nature', labelHi: 'जीव-जंतु और प्रकृति', emoji: '🦁' },
];

export function GkQuiz() {
  const { t, i18n } = useTranslation();
  const isHindi = Boolean(i18n.language && i18n.language.startsWith('hi'));

  // Game state
  const [phase, setPhase] = useState<GamePhase>('setup');
  const [questions, setQuestions] = useState<GkQuestion[]>([]);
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

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Clear running countdown timer
  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Advance to next question or complete quiz
  const moveToNext = useCallback(() => {
    clearTimer();
    const nextIdx = currentIdx + 1;
    if (nextIdx >= questions.length) {
      // Quiz complete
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
      setPhase('results');
      return;
    }

    setCurrentIdx(nextIdx);
    setSelectedOptionId(null);
    setShowFeedback(false);
    setTimeLeft(SECONDS_PER_QUESTION);
  }, [clearTimer, currentIdx, questions.length, score, correctCount, wrongCount, unansweredCount]);

  // ---------- Countdown Timer (10 Seconds) ----------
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

  // ---------- Start / Restart Quiz ----------
  function startQuiz() {
    clearTimer();
    const roundQuestions = getRandomGkQuizQuestions(QUESTIONS_PER_ROUND);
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

  // ---------- Derived Values ----------
  const currentQuestion = questions[currentIdx] ?? null;
  const isDanger = timeLeft <= 3;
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
    if (!result) return { emoji: '🏆', text: '' };
    if (result.accuracyPct >= 90) {
      return { emoji: '🏆', text: t('games.gkQuiz.resultExcellent') };
    }
    if (result.accuracyPct >= 70) {
      return { emoji: '🌟', text: t('games.gkQuiz.resultGreat') };
    }
    if (result.accuracyPct >= 50) {
      return { emoji: '👍', text: t('games.gkQuiz.resultGood') };
    }
    if (result.accuracyPct >= 30) {
      return { emoji: '💪', text: t('games.gkQuiz.resultKeepPracticing') };
    }
    return { emoji: '📚', text: t('games.gkQuiz.resultTryAgain') };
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
            <span className="page-header__breadcrumb-current">{t('games.gkQuiz.title')}</span>
          </nav>
          <h1 className="page-header__title">{t('games.gkQuiz.title')}</h1>
          <p className="page-header__subtitle">{t('games.gkQuiz.subtitle')}</p>
        </div>
      </section>

      <section className="page-content gkq">
        <div className="container">

          {/* ==================================================== */}
          {/* SCREEN 1: SETUP / WELCOME SCREEN                    */}
          {/* ==================================================== */}
          {phase === 'setup' && (
            <div className="gkq__setup animate-fade-in-up">
              <div className="gkq__setup-card">
                <div className="gkq__setup-icon-bubble">
                  <HelpCircle size={40} />
                </div>
                <h2 className="gkq__setup-title">{t('games.gkQuiz.setupTitle')}</h2>
                <p className="gkq__setup-subtitle">{t('games.gkQuiz.setupSubtitle')}</p>

                {/* Key Quiz Rules Badges */}
                <div className="gkq__rules-strip">
                  <div className="gkq__rule-badge">
                    <span className="gkq__rule-icon">⏱️</span>
                    <span className="gkq__rule-text">{t('games.gkQuiz.timePerQuestionNotice')}</span>
                  </div>
                  <div className="gkq__rule-badge">
                    <span className="gkq__rule-icon">🎯</span>
                    <span className="gkq__rule-text">{fmtNum(QUESTIONS_PER_ROUND)} {t('games.gkQuiz.hudQuestion')}</span>
                  </div>
                  <div className="gkq__rule-badge">
                    <span className="gkq__rule-icon">🏆</span>
                    <span className="gkq__rule-text">{t('games.gkQuiz.pointsPerCorrectNotice')}</span>
                  </div>
                </div>

                {/* Instructions Box */}
                <div className="gkq__instructions">
                  <span className="gkq__instructions-title">{t('games.gkQuiz.instructionsTitle')}:</span>
                  <span>{t('games.gkQuiz.instructionsDesc')}</span>
                </div>

                {/* Covered Categories Grid */}
                <div className="gkq__categories-preview">
                  <div className="gkq__categories-title">{t('games.gkQuiz.categoriesTitle')}</div>
                  <div className="gkq__categories-grid">
                    {CATEGORIES_LIST.map((cat) => (
                      <div key={cat.key} className="gkq__cat-chip">
                        <span className="gkq__cat-emoji">{cat.emoji}</span>
                        <span className="gkq__cat-name">{isHindi ? cat.labelHi : cat.labelEn}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Start Button */}
                <button
                  id="gkq-start-btn"
                  className="gkq__start-btn"
                  onClick={startQuiz}
                >
                  <Play size={20} className="gkq__start-icon" />
                  <span>{t('games.gkQuiz.startGame')}</span>
                </button>
              </div>
            </div>
          )}

          {/* ==================================================== */}
          {/* SCREEN 2: GAMEPLAY SCREEN                           */}
          {/* ==================================================== */}
          {phase === 'playing' && currentQuestion && (
            <div className="gkq__game animate-fade-in">
              {/* HUD Bar */}
              <div className="gkq__hud">
                {/* Question Progress */}
                <div className="gkq__hud-item" title={t('games.gkQuiz.hudQuestion')}>
                  <span className="gkq__hud-icon"><Hash size={18} /></span>
                  <span className="gkq__hud-label">{t('games.gkQuiz.hudQuestion')}:</span>
                  <span className="gkq__hud-value">
                    {fmtNum(currentIdx + 1)} / {fmtNum(questions.length)}
                  </span>
                </div>

                {/* Score */}
                <div className="gkq__hud-item" title={t('games.gkQuiz.hudScore')}>
                  <span className="gkq__hud-icon gkq__hud-icon--gold"><Trophy size={18} /></span>
                  <span className="gkq__hud-label">{t('games.gkQuiz.hudScore')}:</span>
                  <span className="gkq__hud-value gkq__hud-value--score">
                    {fmtNum(score)}
                  </span>
                </div>

                {/* Timer (10 Seconds Countdown) */}
                <div className={`gkq__hud-item gkq__hud-item--timer ${isDanger ? 'gkq__hud-item--danger' : ''}`} title={t('games.gkQuiz.hudTime')}>
                  <span className="gkq__hud-icon"><Clock size={18} /></span>
                  <span className="gkq__hud-value gkq__hud-value--timer">
                    {fmtNum(timeLeft)} {t('games.gkQuiz.timeShort')}
                  </span>
                </div>
              </div>

              {/* Countdown Progress Bar */}
              <div className="gkq__timer-bar-track">
                <div
                  className={`gkq__timer-bar-fill ${isDanger ? 'gkq__timer-bar-fill--danger' : ''}`}
                  style={{ width: `${timerPct}%` }}
                />
              </div>

              {/* Main Question Card */}
              <div className="gkq__question-card animate-scale-in" key={currentQuestion.id}>
                <div className="gkq__card-top-row">
                  {/* Category Badge */}
                  <span className={`gkq__category-badge gkq__category-badge--${currentQuestion.category}`}>
                    <span className="gkq__category-emoji">
                      {CATEGORY_ICONS[currentQuestion.category]?.emoji ?? '✨'}
                    </span>
                    <span>{activeCategoryLabel}</span>
                  </span>

                  {/* Question Counter Tag */}
                  <span className="gkq__question-tag">
                    {t('games.gkQuiz.questionLabel', {
                      current: fmtNum(currentIdx + 1),
                      total: fmtNum(questions.length),
                    })}
                  </span>
                </div>

                {/* Question Prompt */}
                <h3 className="gkq__question-text">
                  {activeQuestionText}
                </h3>
              </div>

              {/* 4 Multiple Choice Options (A, B, C, D) */}
              <div className="gkq__options-grid">
                {currentQuestion.options.map((option) => {
                  const isSelected = selectedOptionId === option.id;
                  const isCorrect = option.id === currentQuestion.correctOptionId;

                  let optionClass = 'gkq__option-btn';
                  if (showFeedback) {
                    if (isCorrect) {
                      optionClass += ' gkq__option-btn--correct';
                    } else if (isSelected && !isCorrect) {
                      optionClass += ' gkq__option-btn--wrong';
                    } else {
                      optionClass += ' gkq__option-btn--dimmed';
                    }
                  }

                  const activeOptionText = isHindi ? option.text.hi : option.text.en;

                  return (
                    <button
                      key={option.id}
                      id={`gkq-option-${option.id}`}
                      className={optionClass}
                      onClick={() => handleOptionSelect(option.id)}
                      disabled={showFeedback || selectedOptionId !== null}
                      type="button"
                    >
                      <span className="gkq__option-letter">{option.id}</span>
                      <span className="gkq__option-text">{activeOptionText}</span>
                      {showFeedback && isCorrect && (
                        <span className="gkq__option-feedback-icon gkq__option-feedback-icon--correct">
                          <Check size={18} />
                        </span>
                      )}
                      {showFeedback && isSelected && !isCorrect && (
                        <span className="gkq__option-feedback-icon gkq__option-feedback-icon--wrong">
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
                  className={`gkq__feedback-banner gkq__feedback-banner--${feedbackType} animate-fade-in`}
                  role="status"
                >
                  {feedbackType === 'correct' && (
                    <>
                      <CheckCircle size={20} className="gkq__feedback-icon" />
                      <span>{t('games.gkQuiz.feedbackCorrect')}</span>
                    </>
                  )}
                  {feedbackType === 'wrong' && (
                    <>
                      <XCircle size={20} className="gkq__feedback-icon" />
                      <span>
                        {t('games.gkQuiz.feedbackWrong', {
                          answer: correctOptionText,
                        })}
                      </span>
                    </>
                  )}
                  {feedbackType === 'timeout' && (
                    <>
                      <Timer size={20} className="gkq__feedback-icon" />
                      <span>
                        {t('games.gkQuiz.feedbackTimeout', {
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
            <div className="gkq__results animate-fade-in-up">
              <div className="gkq__results-card">
                <div className="gkq__results-emoji" aria-hidden="true">
                  {resultBadge.emoji}
                </div>
                <h2 className="gkq__results-title">{t('games.gkQuiz.resultsTitle')}</h2>
                <p className="gkq__results-message">{resultBadge.text}</p>

                {/* Score & Accuracy Circle */}
                <div
                  className="gkq__score-circle"
                  style={{ '--score-pct': `${result.accuracyPct}%` } as React.CSSProperties}
                >
                  <div className="gkq__score-circle-inner">
                    <span className="gkq__score-value">{fmtNum(result.score)}</span>
                    <span className="gkq__score-sub">/ {fmtNum(result.maxScore)} pts</span>
                    <span className="gkq__score-acc">{fmtNum(result.accuracyPct)}% {t('games.gkQuiz.accuracyLabel')}</span>
                  </div>
                </div>

                {/* 4-Stat Performance Grid */}
                <div className="gkq__stats-grid">
                  <div className="gkq__stat-box gkq__stat-box--total">
                    <div className="gkq__stat-value">{fmtNum(result.total)}</div>
                    <div className="gkq__stat-label">{t('games.gkQuiz.statTotalQuestions')}</div>
                  </div>
                  <div className="gkq__stat-box gkq__stat-box--correct">
                    <div className="gkq__stat-value">{fmtNum(result.correct)}</div>
                    <div className="gkq__stat-label">{t('games.gkQuiz.statCorrect')}</div>
                  </div>
                  <div className="gkq__stat-box gkq__stat-box--wrong">
                    <div className="gkq__stat-value">{fmtNum(result.wrong)}</div>
                    <div className="gkq__stat-label">{t('games.gkQuiz.statWrong')}</div>
                  </div>
                  <div className="gkq__stat-box gkq__stat-box--unanswered">
                    <div className="gkq__stat-value">{fmtNum(result.unanswered)}</div>
                    <div className="gkq__stat-label">{t('games.gkQuiz.statUnanswered')}</div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="gkq__results-actions">
                  <Button
                    variant="accent"
                    size="lg"
                    onClick={startQuiz}
                    id="gkq-play-again"
                  >
                    <RotateCcw size={18} />
                    <span>{t('games.gkQuiz.playAgain')}</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="lg"
                    as="link"
                    to="/games"
                    id="gkq-back-to-games"
                  >
                    <ArrowLeft size={18} />
                    <span>{t('games.gkQuiz.backToGames')}</span>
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
