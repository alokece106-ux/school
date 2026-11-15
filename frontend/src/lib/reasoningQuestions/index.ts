// ============================================
// JPID PUBLIC SCHOOL — Reasoning Questions Aggregator
// ============================================

import type { ReasoningQuestion, ReasoningCategory } from './types';
import { NUMBER_SERIES_QUESTIONS } from './numberSeries';
import { PATTERN_RECOGNITION_QUESTIONS } from './patternRecognition';
import { ODD_ONE_OUT_QUESTIONS } from './oddOneOut';
import { ANALOGY_QUESTIONS } from './analogy';
import { DIRECTION_POSITION_QUESTIONS } from './directionPosition';
import { VISUAL_REASONING_QUESTIONS } from './visualReasoning';
import { LOGICAL_PUZZLES_QUESTIONS } from './logicalPuzzles';
import { EVERYDAY_REASONING_QUESTIONS } from './everydayReasoning';

export * from './types';

export const ALL_REASONING_CATEGORIES: ReasoningCategory[] = [
  'number_series',
  'pattern_recognition',
  'odd_one_out',
  'analogy',
  'direction_position',
  'visual_reasoning',
  'logical_puzzles',
  'everyday_reasoning',
];

export const REASONING_QUESTIONS_BANK: ReasoningQuestion[] = [
  ...NUMBER_SERIES_QUESTIONS,
  ...PATTERN_RECOGNITION_QUESTIONS,
  ...ODD_ONE_OUT_QUESTIONS,
  ...ANALOGY_QUESTIONS,
  ...DIRECTION_POSITION_QUESTIONS,
  ...VISUAL_REASONING_QUESTIONS,
  ...LOGICAL_PUZZLES_QUESTIONS,
  ...EVERYDAY_REASONING_QUESTIONS,
];

