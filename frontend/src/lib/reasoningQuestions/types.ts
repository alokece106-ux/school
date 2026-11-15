// ============================================
// JPID PUBLIC SCHOOL — Reasoning Question Types
// ============================================

export type ReasoningCategory =
  | 'number_series'
  | 'pattern_recognition'
  | 'odd_one_out'
  | 'analogy'
  | 'direction_position'
  | 'visual_reasoning'
  | 'logical_puzzles'
  | 'everyday_reasoning';

export type ReasoningDifficulty = 'easy' | 'medium' | 'hard';

export interface ReasoningOption {
  id: 'A' | 'B' | 'C' | 'D';
  text: {
    en: string;
    hi: string;
  };
}

export interface ReasoningQuestion {
  id: number;
  category: ReasoningCategory;
  categoryLabel: {
    en: string;
    hi: string;
  };
  question: {
    en: string;
    hi: string;
  };
  options: [ReasoningOption, ReasoningOption, ReasoningOption, ReasoningOption];
  correctOptionId: 'A' | 'B' | 'C' | 'D';
  difficulty: ReasoningDifficulty;
  explanation?: {
    en: string;
    hi: string;
  };
  visual?: {
    type: 'pattern' | 'sequence' | 'grid' | 'shapes' | 'ascii';
    content: string;
  };
}

