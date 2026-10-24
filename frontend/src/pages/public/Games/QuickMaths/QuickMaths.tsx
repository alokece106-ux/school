// ============================================
// JPID PUBLIC SCHOOL — Quick Maths Game
// ============================================
// A fully playable mental-arithmetic game.
// Accessible without login. Fully localized in
// English and Hindi (Devanagari script).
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
  Zap,
} from 'lucide-react';
import { Button } from '../../../../components/common/ui/Button';
import {
  generateQuestions,
  getTimePerQuestion,
  QUESTIONS_PER_ROUND,
  type Difficulty,
  type MathQuestion,
} from '../../../../lib/quickMathsEngine';
import './QuickMaths.css';

// ---------- Types ----------

type GamePhase = 'setup' | 'playing' | 'results';

interface GameResult {
  correct: number;
  wrong: number;
  skipped: number;
  total: number;
  timeTaken: number; // seconds
}

// ---------- Component ----------

export function QuickMaths() {
  const { t, i18n } = useTranslation();
  const isHindi = i18n.language?.startsWith('hi');

  // Setup state
  const [classNum, setClassNum] = useState(5);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');

  // Game state
  const [phase, setPhase] = useState<GamePhase>('setup');
  const [questions, setQuestions] = useState<MathQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [score, setScore] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [skippedCount, setSkippedCount] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackType, setFeedbackType] = useState<'correct' | 'wrong' | 'timeout'>('correct');
  const [result, setResult] = useState<GameResult | null>(null);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef(0);
  const timePerQ = getTimePerQuestion(difficulty);

  // ---------- Helpers ----------

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const moveToNext = useCallback(() => {
    clearTimer();
    const nextIdx = currentIdx + 1;
    if (nextIdx >= questions.length) {
      // Game over
      const elapsed = Math.round((Date.now() - startTimeRef.current) / 1000);
      setResult({
        correct: score,
        wrong: wrongCount,
        skipped: skippedCount,
        total: questions.length,
        timeTaken: elapsed,
      });
      setPhase('results');
      return;
    }
    setCurrentIdx(nextIdx);
    setSelectedOption(null);
    setShowFeedback(false);
    setTimeLeft(timePerQ);
  }, [clearTimer, currentIdx, questions.length, score, wrongCount, skippedCount, timePerQ]);

  // ---------- Timer ----------

  useEffect(() => {
    if (phase !== 'playing' || showFeedback) return;

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          // Time ran out
          clearTimer();
          setFeedbackType('timeout');
          setShowFeedback(true);
          setSkippedCount((s) => s + 1);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearTimer();
  }, [phase, currentIdx, showFeedback, clearTimer]);

  // Auto-advance after feedback
  useEffect(() => {
    if (!showFeedback) return;
    const timer = setTimeout(() => moveToNext(), 1200);
    return () => clearTimeout(timer);
  }, [showFeedback, moveToNext]);

  // ---------- Handlers ----------

  function startGame() {
    const qs = generateQuestions(classNum, difficulty, QUESTIONS_PER_ROUND);
    setQuestions(qs);
    setCurrentIdx(0);
    setScore(0);
    setWrongCount(0);
    setSkippedCount(0);
    setSelectedOption(null);
    setShowFeedback(false);
    setTimeLeft(timePerQ);
    startTimeRef.current = Date.now();
    setResult(null);
    setPhase('playing');
  }

  function handleOptionClick(optionValue: number) {
    if (showFeedback || selectedOption !== null) return;
    clearTimer();
    setSelectedOption(optionValue);

    const current = questions[currentIdx];
    if (optionValue === current.correctAnswer) {
      setFeedbackType('correct');
      setScore((s) => s + 1);
    } else {
      setFeedbackType('wrong');
      setWrongCount((w) => w + 1);
    }
    setShowFeedback(true);
  }

  function playAgain() {
    startGame();
  }

  // ---------- Derived ----------

  const currentQuestion = questions[currentIdx] ?? null;
  const timerPct = (timeLeft / timePerQ) * 100;
  const isDanger = timeLeft <= 5;

  // Active question prompt text depending on language
  const activePromptText = currentQuestion
    ? (isHindi ? currentQuestion.prompt.hi : currentQuestion.prompt.en)
    : '';

  // Results
  const scorePct = result ? Math.round((result.correct / result.total) * 100) : 0;
  const getResultEmoji = () => {
    if (scorePct >= 90) return '🏆';
    if (scorePct >= 70) return '🌟';
    if (scorePct >= 50) return '👍';
    if (scorePct >= 30) return '💪';
    return '📚';
  };
  const getResultMessage = () => {
    if (scorePct >= 90) return t('games.quickMaths.resultExcellent');
    if (scorePct >= 70) return t('games.quickMaths.resultGreat');
    if (scorePct >= 50) return t('games.quickMaths.resultGood');
    if (scorePct >= 30) return t('games.quickMaths.resultKeepPracticing');
    return t('games.quickMaths.resultTryAgain');
  };

  // Format number for display using English numerals (0–9)
  const fmtNum = (n: number | string) => String(n);

  // ---------- Render ----------

  return (
    <>
      {/* Page Header */}
      <section className="page-header">
        <div className="container page-header__content animate-fade-in-up">
          <nav className="page-header__breadcrumb" aria-label="Breadcrumb">
            <Link to="/">{t('nav.home')}</Link>
            <ChevronRight size={14} className="page-header__breadcrumb-separator" />
            <Link to="/games">{t('nav.games')}</Link>
            <ChevronRight size={14} className="page-header__breadcrumb-separator" />
            <span className="page-header__breadcrumb-current">{t('games.quickMaths.title')}</span>
          </nav>
          <h1 className="page-header__title">{t('games.quickMaths.title')}</h1>
          <p className="page-header__subtitle">{t('games.quickMaths.subtitle')}</p>
        </div>
      </section>

      <section className="page-content qm">
        <div className="container">

          {/* ========== SETUP SCREEN ========== */}
          {phase === 'setup' && (
            <div className="qm__setup animate-fade-in-up">
              <div className="qm__setup-title">{t('games.quickMaths.setupTitle')}</div>
              <p className="qm__setup-subtitle">{t('games.quickMaths.setupSubtitle')}</p>

              {/* Instructions / How to play banner */}
              <div className="qm__instructions">
                <span className="qm__instructions-title">{t('games.quickMaths.instructionsTitle')}:</span>
                <span>{t('games.quickMaths.instructionsDesc')}</span>
              </div>

              {/* Class Selector */}
              <div className="qm__field">
                <label className="qm__label" htmlFor="qm-class">{t('games.quickMaths.selectClass')}</label>
                <select
                  id="qm-class"
                  className="qm__select"
                  value={classNum}
                  onChange={(e) => setClassNum(Number(e.target.value))}
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((c) => (
                    <option key={c} value={c}>
                      {t('games.quickMaths.classLabel', { num: fmtNum(c) })}
                    </option>
                  ))}
                </select>
              </div>

              {/* Difficulty Selector */}
              <div className="qm__field">
                <span className="qm__label">{t('games.quickMaths.selectDifficulty')}</span>
                <div className="qm__diff-group" role="radiogroup" aria-label="Difficulty">
                  {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
                    <label key={d} className="qm__diff-option">
                      <input
                        type="radio"
                        name="difficulty"
                        value={d}
                        checked={difficulty === d}
                        onChange={() => setDifficulty(d)}
                      />
                      <span className="qm__diff-label">
                        <span className="qm__diff-emoji">
                          {d === 'easy' ? '🟢' : d === 'medium' ? '🟡' : '🔴'}
                        </span>
                        {t(`games.quickMaths.difficulty.${d}`)}
                        <span className="qm__diff-time">
                          {t('games.quickMaths.secondsPerQuestion', {
                            seconds: fmtNum(getTimePerQuestion(d)),
                          })}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <button
                id="qm-start-btn"
                className="qm__start-btn"
                onClick={startGame}
              >
                <Zap size={18} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 6 }} />
                {t('games.quickMaths.startGame')}
              </button>
            </div>
          )}

          {/* ========== GAMEPLAY SCREEN ========== */}
          {phase === 'playing' && currentQuestion && (
            <div className="qm__game animate-fade-in">
              {/* HUD */}
              <div className="qm__hud">
                <div className="qm__hud-item" title={t('games.quickMaths.hudQuestion')}>
                  <span className="qm__hud-icon"><Hash size={16} /></span>
                  <span className="qm__hud-value">
                    {fmtNum(currentIdx + 1)} / {fmtNum(questions.length)}
                  </span>
                </div>
                <div className="qm__hud-item" title={t('games.quickMaths.hudScore')}>
                  <span className="qm__hud-icon"><Trophy size={16} /></span>
                  <span className="qm__hud-value">{fmtNum(score)}</span>
                </div>
                <div className="qm__hud-item" title={t('games.quickMaths.hudTime')}>
                  <span className="qm__hud-icon"><Clock size={16} /></span>
                  <span className={`qm__hud-value ${isDanger ? 'qm__hud-value--danger' : ''}`}>
                    {fmtNum(timeLeft)} {t('games.quickMaths.timeShort')}
                  </span>
                </div>
              </div>

              {/* Timer Bar */}
              <div className="qm__timer-bar-container">
                <div
                  className={`qm__timer-bar ${isDanger ? 'qm__timer-bar--danger' : ''}`}
                  style={{ width: `${timerPct}%` }}
                />
              </div>

              {/* Question Card */}
              <div className="qm__question-card animate-scale-in" key={currentQuestion.id}>
                <span className="qm__question-number">
                  {t('games.quickMaths.questionLabel', {
                    current: fmtNum(currentIdx + 1),
                    total: fmtNum(questions.length),
                  })}
                </span>
                <div className={`qm__question-text ${activePromptText.length > 25 ? 'qm__question-text--long' : ''}`}>
                  {activePromptText}
                </div>
              </div>

              {/* Options */}
              <div className="qm__options">
                {currentQuestion.options.map((option, i) => {
                  let optionClass = 'qm__option';
                  if (showFeedback) {
                    if (option.value === currentQuestion.correctAnswer) {
                      optionClass += ' qm__option--correct';
                    } else if (option.value === selectedOption && option.value !== currentQuestion.correctAnswer) {
                      optionClass += ' qm__option--wrong';
                    }
                  }

                  return (
                    <button
                      key={`${currentQuestion.id}-${i}`}
                      className={optionClass}
                      onClick={() => handleOptionClick(option.value)}
                      disabled={showFeedback}
                      id={`qm-option-${i}`}
                    >
                      {isHindi ? option.text.hi : option.text.en}
                    </button>
                  );
                })}
              </div>

              {/* Instant Feedback */}
              {showFeedback && (
                <div className={`qm__feedback qm__feedback--${feedbackType}`}>
                  {feedbackType === 'correct' && (
                    <>
                      <CheckCircle size={18} />
                      {t('games.quickMaths.feedbackCorrect')}
                    </>
                  )}
                  {feedbackType === 'wrong' && (
                    <>
                      <XCircle size={18} />
                      {t('games.quickMaths.feedbackWrong', {
                        answer: fmtNum(currentQuestion.correctAnswer),
                      })}
                    </>
                  )}
                  {feedbackType === 'timeout' && (
                    <>
                      <Timer size={18} />
                      {t('games.quickMaths.feedbackTimeout', {
                        answer: fmtNum(currentQuestion.correctAnswer),
                      })}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ========== RESULTS SCREEN ========== */}
          {phase === 'results' && result && (
            <div className="qm__results animate-fade-in-up">
              <div className="qm__results-card">
                <div className="qm__results-emoji">{getResultEmoji()}</div>
                <h2 className="qm__results-title">{t('games.quickMaths.resultsTitle')}</h2>
                <p className="qm__results-message">{getResultMessage()}</p>

                {/* Score Circle */}
                <div
                  className="qm__score-circle"
                  style={{ '--score-pct': `${scorePct}%` } as React.CSSProperties}
                >
                  <div className="qm__score-circle-inner">
                    <span className="qm__score-value">{fmtNum(scorePct)}%</span>
                    <span className="qm__score-label">{t('games.quickMaths.scoreLabel')}</span>
                  </div>
                </div>

                {/* Stats */}
                <div className="qm__stats">
                  <div className="qm__stat qm__stat--correct">
                    <div className="qm__stat-value">{fmtNum(result.correct)}</div>
                    <div className="qm__stat-label">{t('games.quickMaths.statCorrect')}</div>
                  </div>
                  <div className="qm__stat qm__stat--wrong">
                    <div className="qm__stat-value">{fmtNum(result.wrong)}</div>
                    <div className="qm__stat-label">{t('games.quickMaths.statWrong')}</div>
                  </div>
                  <div className="qm__stat qm__stat--skipped">
                    <div className="qm__stat-value">{fmtNum(result.skipped)}</div>
                    <div className="qm__stat-label">{t('games.quickMaths.statSkipped')}</div>
                  </div>
                </div>

                {/* Actions */}
                <div className="qm__results-actions">
                  <Button variant="accent" size="lg" onClick={playAgain} id="qm-play-again">
                    <RotateCcw size={18} />
                    {t('games.quickMaths.playAgain')}
                  </Button>
                  <Button variant="outline" size="lg" as="link" to="/games" id="qm-back-to-games">
                    <ArrowLeft size={18} />
                    {t('games.quickMaths.backToGames')}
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
