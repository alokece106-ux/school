// ============================================
// JPID PUBLIC SCHOOL — Reasoning Challenge Engine
// ============================================
// Core game rules, scoring, 20-second timer,
// and smart question repetition prevention system.
// ============================================

import {
  REASONING_QUESTIONS_BANK,
  ALL_REASONING_CATEGORIES,
  type ReasoningQuestion,
} from './reasoningQuestions';

export * from './reasoningQuestions';

export const SECONDS_PER_QUESTION = 20;
export const POINTS_PER_CORRECT = 10;
export const QUESTIONS_PER_ROUND = 10;

const STORAGE_PREFIX = 'jpid_reasoning_history_';

/**
 * Returns a storage key scoped to the logged-in student or a guest visitor.
 */
export function getReasoningUserKey(
  user?: { id?: string; role?: string; studentRecord?: { id?: string; admissionId?: string } } | null
): string {
  if (user && user.role === 'student') {
    const studentId = user.studentRecord?.admissionId || user.studentRecord?.id || user.id || 'student';
    return `${STORAGE_PREFIX}student_${studentId}`;
  }
  return `${STORAGE_PREFIX}guest`;
}

/**
 * Retrieves the set of already attempted question IDs for a given user.
 */
export function getAttemptedQuestionIds(userKey: string): Set<number> {
  try {
    const raw = localStorage.getItem(userKey);
    if (!raw) return new Set<number>();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set<number>(parsed.filter((n) => typeof n === 'number'));
    }
  } catch {
    // Fallback if parsing fails
  }
  return new Set<number>();
}

/**
 * Saves attempted question IDs to localStorage.
 */
export function saveAttemptedQuestionIds(userKey: string, newIds: number[]): void {
  try {
    const existing = getAttemptedQuestionIds(userKey);
    for (const id of newIds) {
      existing.add(id);
    }
    localStorage.setItem(userKey, JSON.stringify(Array.from(existing)));
  } catch {
    // Handle quota errors silently
  }
}

/**
 * Clears the question history for a student or visitor, allowing a fresh start.
 */
export function resetAttemptedQuestionHistory(userKey: string): void {
  try {
    localStorage.removeItem(userKey);
  } catch {
    // Ignore
  }
}

/**
 * Returns overall progress metrics for the student or visitor.
 */
export function getReasoningProgress(userKey: string): {
  totalBankCount: number;
  attemptedCount: number;
  remainingCount: number;
  progressPct: number;
} {
  const attempted = getAttemptedQuestionIds(userKey);
  const total = REASONING_QUESTIONS_BANK.length;
  const count = attempted.size;
  const remaining = Math.max(0, total - count);
  const pct = total > 0 ? Math.min(100, Math.round((count / total) * 100)) : 0;

  return {
    totalBankCount: total,
    attemptedCount: count,
    remainingCount: remaining,
    progressPct: pct,
  };
}

/**
 * Shuffles an array randomly using Fisher-Yates algorithm.
 */
function shuffle<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export interface RoundQuestionsResult {
  questions: ReasoningQuestion[];
  cycleReset: boolean;
}

/**
 * Selects 10 questions for a round guaranteeing all 8 categories are represented
 * and avoiding questions already attempted by this user.
 * If the available pool of questions is exhausted, it resets the user's cycle.
 */
export function getRandomReasoningRoundQuestions(
  userKey: string,
  count: number = QUESTIONS_PER_ROUND
): RoundQuestionsResult {
  let attempted = getAttemptedQuestionIds(userKey);
  let cycleReset = false;

  // Check how many unattempted questions remain per category
  const unattemptedPool = REASONING_QUESTIONS_BANK.filter((q) => !attempted.has(q.id));

  // If fewer than count unattempted questions remain or any category has zero unattempted questions,
  // gracefully reset the cycle so students can keep practicing smoothly.
  const hasAllCategories = ALL_REASONING_CATEGORIES.every((cat) =>
    unattemptedPool.some((q) => q.category === cat)
  );

  if (unattemptedPool.length < count || !hasAllCategories) {
    resetAttemptedQuestionHistory(userKey);
    attempted = new Set<number>();
    cycleReset = true;
  }

  const picked: ReasoningQuestion[] = [];
  const pickedIds = new Set<number>();

  // Step 1: Guarantee at least 1 question from each of the 8 categories
  const shuffledCategories = shuffle(ALL_REASONING_CATEGORIES);
  for (const cat of shuffledCategories) {
    // Prefer unattempted questions in this category
    const catPool = REASONING_QUESTIONS_BANK.filter(
      (q) => q.category === cat && !pickedIds.has(q.id) && !attempted.has(q.id)
    );

    if (catPool.length > 0) {
      const q = catPool[Math.floor(Math.random() * catPool.length)];
      picked.push(q);
      pickedIds.add(q.id);
    } else {
      // Fallback to any question in this category
      const fallbackCatPool = REASONING_QUESTIONS_BANK.filter(
        (q) => q.category === cat && !pickedIds.has(q.id)
      );
      if (fallbackCatPool.length > 0) {
        const q = fallbackCatPool[Math.floor(Math.random() * fallbackCatPool.length)];
        picked.push(q);
        pickedIds.add(q.id);
      }
    }
  }

  // Step 2: Fill remaining slots up to requested count (e.g. 10)
  const remainingUnattempted = shuffle(
    REASONING_QUESTIONS_BANK.filter((q) => !pickedIds.has(q.id) && !attempted.has(q.id))
  );

  while (picked.length < count && remainingUnattempted.length > 0) {
    const q = remainingUnattempted.pop()!;
    picked.push(q);
    pickedIds.add(q.id);
  }

  // If still under count, fill from full bank
  if (picked.length < count) {
    const remainingBank = shuffle(REASONING_QUESTIONS_BANK.filter((q) => !pickedIds.has(q.id)));
    while (picked.length < count && remainingBank.length > 0) {
      const q = remainingBank.pop()!;
      picked.push(q);
      pickedIds.add(q.id);
    }
  }

  return {
    questions: shuffle(picked).slice(0, count),
    cycleReset,
  };
}
