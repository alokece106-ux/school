// ============================================
// JPID PUBLIC SCHOOL — Self Test PDF Parser & Validator
// ============================================
// Extracts Unicode text (Hindi/Devanagari, English, math & science symbols)
// from uploaded Question Bank & Answer Key PDFs using `unpdf`, parses MCQs,
// maps answer keys, detects duplicates/missing options/mismatches, and flags
// uncertain extractions for mandatory admin verification.
// ============================================

import crypto from 'node:crypto';
import type { McqOption, ParsedQuestionItem, PdfImportParseResult, ValidationFlag } from '../types/selfTestTypes.js';

const DEVANAGARI_OPTION_MAP: Record<string, McqOption> = {
  A: 'A',
  B: 'B',
  C: 'C',
  D: 'D',
  a: 'A',
  b: 'B',
  c: 'C',
  d: 'D',
  क: 'A',
  ख: 'B',
  ग: 'C',
  घ: 'D',
};

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

function normalizeDigits(input: string): string {
  let out = input;
  for (let i = 0; i < DEVANAGARI_DIGITS.length; i++) {
    out = out.replaceAll(DEVANAGARI_DIGITS[i], String(i));
  }
  return out;
}

export function normalizeQuestionHash(text: string): string {
  const normalized = (text || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .trim();
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

export function validateQuestionFields(input: {
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: McqOption | null | undefined;
}): ValidationFlag[] {
  const flags: ValidationFlag[] = [];
  if (!input.questionText || !input.questionText.trim()) {
    flags.push('missing_question_text');
  }
  if (
    !input.optionA?.trim() ||
    !input.optionB?.trim() ||
    !input.optionC?.trim() ||
    !input.optionD?.trim()
  ) {
    flags.push('missing_option');
  }
  if (!input.correctOption || !['A', 'B', 'C', 'D'].includes(input.correctOption)) {
    flags.push('missing_answer');
  }
  return flags;
}

/**
 * Extracts plain Unicode text from a PDF buffer using `unpdf`.
 */
export async function extractPdfText(pdfBuffer: Buffer): Promise<string> {
  if (!pdfBuffer || pdfBuffer.length < 5) {
    throw new Error('Uploaded PDF file is empty or invalid.');
  }
  const header = pdfBuffer.subarray(0, 5).toString('ascii');
  if (!header.startsWith('%PDF-')) {
    throw new Error('Invalid file format. Only valid PDF documents (%PDF-) are accepted.');
  }

  const { extractText, getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(new Uint8Array(pdfBuffer));
  const { text } = await extractText(pdf, { mergePages: true });
  return normalizeDigits(Array.isArray(text) ? text.join('\n') : String(text || ''));
}

/**
 * Parses an Answer Key text block into Map<questionNo, { answer, explanation? }>.
 */
export function parseAnswerKeyText(rawText: string): Map<number, { answer: McqOption; explanation: string | null }> {
  const map = new Map<number, { answer: McqOption; explanation: string | null }>();
  if (!rawText || !rawText.trim()) return map;

  const text = normalizeDigits(rawText).replace(/\r\n/g, '\n');

  // Match patterns like: "1. A", "1) (B)", "Q1: C", "Q.12 - D", "12 B", "1. (क)"
  const pairRegex =
    /(?:^|[\s,;|])(?:Q\.?\s*|प्र\.?\s*|प्रश्न\s*)?(\d{1,3})\s*[\.\):\-–—]?\s*[\(\[]?\s*([A-Da-dकखगघ])\s*[\)\]]?(?=\s|$|[,;|])/gm;

  let match: RegExpExecArray | null;
  while ((match = pairRegex.exec(text)) !== null) {
    const qNo = parseInt(match[1], 10);
    const rawOpt = match[2];
    const mapped = DEVANAGARI_OPTION_MAP[rawOpt];
    if (qNo >= 1 && qNo <= 500 && mapped && !map.has(qNo)) {
      map.set(qNo, { answer: mapped, explanation: null });
    }
  }

  return map;
}

/**
 * Parses a Question Bank text block into structured MCQ items.
 */
export function parseQuestionBankText(rawText: string): Array<{
  sourceQuestionNo: number;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  inlineAnswer: McqOption | null;
  explanation: string | null;
  uncertain: boolean;
}> {
  if (!rawText || !rawText.trim()) return [];
  const text = normalizeDigits(rawText).replace(/\r\n/g, '\n');

  // Split by question start markers at line boundaries
  const qStartRegex = /^(?:Q\.?\s*|प्र\.?\s*|प्रश्न\s*)?(\d{1,3})\s*[\.\)]\s+/gm;
  const starts: Array<{ index: number; endMarker: number; qNo: number }> = [];
  let m: RegExpExecArray | null;

  while ((m = qStartRegex.exec(text)) !== null) {
    const qNo = parseInt(m[1], 10);
    if (qNo >= 1 && qNo <= 500) {
      starts.push({ index: m.index, endMarker: qStartRegex.lastIndex, qNo });
    }
  }

  if (starts.length === 0) return [];

  const results: Array<{
    sourceQuestionNo: number;
    questionText: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    inlineAnswer: McqOption | null;
    explanation: string | null;
    uncertain: boolean;
  }> = [];

  for (let i = 0; i < starts.length; i++) {
    const cur = starts[i];
    const blockEnd = i + 1 < starts.length ? starts[i + 1].index : text.length;
    let block = text.slice(cur.endMarker, blockEnd).trim();

    // Extract optional inline explanation
    let explanation: string | null = null;
    const expMatch = block.match(/(?:Explanation|Exp|व्याख्या)\s*[:\-]\s*([\s\S]+)$/i);
    if (expMatch) {
      explanation = expMatch[1].trim();
      block = block.slice(0, expMatch.index).trim();
    }

    // Extract optional inline answer
    let inlineAnswer: McqOption | null = null;
    const ansMatch = block.match(/(?:Answer|Ans|उत्तर)\s*[:\-]\s*[\(\[]?\s*([A-Da-dकखगघ])\s*[\)\]]?/i);
    if (ansMatch) {
      inlineAnswer = DEVANAGARI_OPTION_MAP[ansMatch[1]] || null;
      block = block.slice(0, ansMatch.index).trim();
    }

    // Locate option markers (A)/(B)/(C)/(D) or A./B./C./D. or (क)/(ख)/(ग)/(घ)
    const optRegex = /(?:^|\s)[\(\[]?\s*([A-Da-dकखगघ])\s*[\)\]\.]\s+/g;
    const optHits: Array<{ opt: McqOption; index: number; contentStart: number }> = [];
    let om: RegExpExecArray | null;
    while ((om = optRegex.exec(block)) !== null) {
      const mapped = DEVANAGARI_OPTION_MAP[om[1]];
      if (mapped) {
        optHits.push({ opt: mapped, index: om.index, contentStart: optRegex.lastIndex });
      }
    }

    // Keep first sequential A -> B -> C -> D match sequence
    const ordered: Partial<Record<McqOption, { index: number; contentStart: number }>> = {};
    let lastPos = -1;
    for (const key of ['A', 'B', 'C', 'D'] as McqOption[]) {
      const found = optHits.find((h) => h.opt === key && h.index > lastPos);
      if (found) {
        ordered[key] = { index: found.index, contentStart: found.contentStart };
        lastPos = found.index;
      }
    }

    const keysFound = (['A', 'B', 'C', 'D'] as McqOption[]).filter((k) => Boolean(ordered[k]));
    const firstOptIdx = keysFound.length > 0 ? ordered[keysFound[0]]!.index : block.length;
    const questionText = block.slice(0, firstOptIdx).replace(/\s+/g, ' ').trim();

    const extractOpt = (k: McqOption): string => {
      const pos = ordered[k];
      if (!pos) return '';
      const idxInFound = keysFound.indexOf(k);
      const nextKey = idxInFound >= 0 && idxInFound + 1 < keysFound.length ? keysFound[idxInFound + 1] : null;
      const endIdx = nextKey ? ordered[nextKey]!.index : block.length;
      return block.slice(pos.contentStart, endIdx).replace(/\s+/g, ' ').trim();
    };

    results.push({
      sourceQuestionNo: cur.qNo,
      questionText,
      optionA: extractOpt('A'),
      optionB: extractOpt('B'),
      optionC: extractOpt('C'),
      optionD: extractOpt('D'),
      inlineAnswer,
      explanation,
      uncertain: keysFound.length < 4 || !questionText,
    });
  }

  return results;
}

/**
 * Orchestrates Question Bank + Answer Key parsing and comprehensive validation.
 */
export function buildValidatedImportResult(
  questionBankText: string,
  answerKeyText?: string
): PdfImportParseResult {
  const parsedQuestions = parseQuestionBankText(questionBankText);
  const answerMap = parseAnswerKeyText(answerKeyText || '');

  const seenHashes = new Map<string, number>();
  const issues: Array<{ type: string; questionNo?: number; message: string }> = [];
  let matchedCount = 0;
  let duplicateCount = 0;

  const questions: ParsedQuestionItem[] = parsedQuestions.map((q) => {
    const keyEntry = answerMap.get(q.sourceQuestionNo);
    let correctOption: McqOption | null = keyEntry?.answer || q.inlineAnswer || null;
    const explanation = keyEntry?.explanation || q.explanation || null;

    const flags = validateQuestionFields({
      questionText: q.questionText,
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      correctOption,
    });

    if (keyEntry && q.inlineAnswer && keyEntry.answer !== q.inlineAnswer) {
      flags.push('answer_mismatch');
      issues.push({
        type: 'answer_mismatch',
        questionNo: q.sourceQuestionNo,
        message: `Question ${q.sourceQuestionNo}: Answer Key (${keyEntry.answer}) differs from inline answer (${q.inlineAnswer}).`,
      });
    }

    if (correctOption) matchedCount++;
    if (q.uncertain && !flags.includes('missing_option') && !flags.includes('missing_question_text')) {
      flags.push('uncertain_extraction');
    }

    const contentHash = normalizeQuestionHash(q.questionText);
    if (contentHash && seenHashes.has(contentHash)) {
      flags.push('duplicate');
      duplicateCount++;
      issues.push({
        type: 'duplicate',
        questionNo: q.sourceQuestionNo,
        message: `Question ${q.sourceQuestionNo} appears to duplicate Question ${seenHashes.get(contentHash)}.`,
      });
    } else if (contentHash) {
      seenHashes.set(contentHash, q.sourceQuestionNo);
    }

    if (flags.includes('missing_option')) {
      issues.push({
        type: 'missing_option',
        questionNo: q.sourceQuestionNo,
        message: `Question ${q.sourceQuestionNo} is missing one or more options (A–D).`,
      });
    }
    if (flags.includes('missing_answer')) {
      issues.push({
        type: 'missing_answer',
        questionNo: q.sourceQuestionNo,
        message: `Question ${q.sourceQuestionNo} has no mapped correct answer.`,
      });
    }

    return {
      sourceQuestionNo: q.sourceQuestionNo,
      questionText: q.questionText,
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      correctOption,
      explanation,
      validationFlags: Array.from(new Set(flags)),
      contentHash,
    };
  });

  // Check question numbering gaps & answer key mismatches
  if (parsedQuestions.length > 0 && answerMap.size > 0 && parsedQuestions.length !== answerMap.size) {
    issues.push({
      type: 'count_mismatch',
      message: `Question count mismatch: extracted ${parsedQuestions.length} questions vs. ${answerMap.size} answer key entries.`,
    });
  }

  const parsedNoSet = new Set(parsedQuestions.map((q) => q.sourceQuestionNo));
  for (const ansNo of answerMap.keys()) {
    if (!parsedNoSet.has(ansNo)) {
      issues.push({
        type: 'missing_question',
        questionNo: ansNo,
        message: `Answer key entry #${ansNo} has no matching extracted question.`,
      });
    }
  }

  return {
    questions,
    extractedQuestionCount: questions.length,
    extractedAnswerCount: answerMap.size,
    matchedCount,
    duplicateCount,
    issueCount: issues.length,
    issues,
  };
}
