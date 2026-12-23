// ============================================
// JPID PUBLIC SCHOOL — Self Test System Types
// ============================================

export type SelfTestStatus =
  | 'not_configured'
  | 'question_bank_pending'
  | 'import_in_progress'
  | 'verification_required'
  | 'ready_to_publish'
  | 'published'
  | 'unpublished';

export type QuestionBankVersionStatus =
  | 'draft'
  | 'import_in_progress'
  | 'verification_required'
  | 'ready'
  | 'published'
  | 'archived';

export type QuestionVerificationStatus = 'needs_review' | 'verified' | 'rejected';

export type McqOption = 'A' | 'B' | 'C' | 'D';

export type ImportStatus =
  | 'uploaded'
  | 'processing'
  | 'preview_ready'
  | 'verification_required'
  | 'completed'
  | 'failed';

export type ValidationFlag =
  | 'missing_question_text'
  | 'missing_option'
  | 'missing_answer'
  | 'duplicate'
  | 'uncertain_extraction'
  | 'answer_mismatch'
  | 'corrupted_text';

export interface ParsedQuestionItem {
  sourceQuestionNo: number;
  sourcePage?: number;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: McqOption | null;
  explanation: string | null;
  validationFlags: ValidationFlag[];
  contentHash: string;
}

export type ExtractionMethod =
  | 'native'
  | 'native_with_cmap_repair'
  | 'ocr_fallback'
  | 'native_with_issues';

export interface TextQualitySummary {
  extractionMethod?: ExtractionMethod;
  corruptedQuestionCount: number;
  likelyBrokenFontCMap: boolean;
  visualIMatraCount: number;
  corruptedCharCount: number;
  repairedBeforeCount?: number;
  sampleBadCodepoints: string[];
  warningMessage: string | null;
}

export interface PdfImportParseResult {
  questions: ParsedQuestionItem[];
  extractedQuestionCount: number;
  extractedAnswerCount: number;
  matchedCount: number;
  duplicateCount: number;
  issueCount: number;
  issues: Array<{
    type: string;
    questionNo?: number;
    message: string;
  }>;
  textQuality: TextQualitySummary;
}

export interface SelfTestQuestionSelectionItem {
  id: string;
  self_test_id: string;
  version_id: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: McqOption;
  explanation: string | null;
  image_url: string | null;
}

export interface QuestionHistoryRow {
  question_id: string;
  times_seen: number;
  last_seen_at: string;
}
