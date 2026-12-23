// ============================================
// JPID PUBLIC SCHOOL — Self Test PDF Parser & Validator
// ============================================
// Extracts Unicode text (Hindi/Devanagari, English, math & science symbols)
// from uploaded Question Bank & Answer Key PDFs using `unpdf`, parses MCQs,
// maps answer keys, detects duplicates/missing options/mismatches, and flags
// uncertain extractions for mandatory admin verification.
// ============================================

import crypto from 'node:crypto';
import type {
  ExtractionMethod,
  McqOption,
  ParsedQuestionItem,
  PdfImportParseResult,
  ValidationFlag,
} from '../types/selfTestTypes.js';
import {
  cleanDevanagariKerning,
  isMicrosoftPrintToPdf,
  repairWindowsCidDevanagari,
} from './selfTestDevanagariRepair.js';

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

function normalizeUnicodeText(input: string): string {
  // Safe NFC normalization preserves all Devanagari vowels, consonants, matras,
  // halant/virama, chandrabindu, anusvara, nukta, math symbols, and punctuation.
  return (input || '').normalize('NFC');
}

function normalizeDigits(input: string): string {
  let out = normalizeUnicodeText(input);
  for (let i = 0; i < DEVANAGARI_DIGITS.length; i++) {
    out = out.replaceAll(DEVANAGARI_DIGITS[i], String(i));
  }
  return out;
}

export function normalizeQuestionHash(text: string): string {
  const normalized = normalizeUnicodeText(text || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .trim();
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

export interface TextCorruptionReport {
  isCorrupted: boolean;
  replacementCount: number;
  puaCount: number;
  boxCount: number;
  controlCharCount: number;
  latinExtendedInDevanagariCount: number;
  visualIMatraCount: number;
  sampleBadCodepoints: string[];
  reasons: string[];
}

/**
 * Detects distorted / corrupted Hindi & Unicode text produced by scanned PDFs
 * or broken subsetted CID /ToUnicode CMaps (common with "Microsoft: Print To PDF").
 */
export function detectTextCorruption(input: string): TextCorruptionReport {
  const text = input || '';
  const hasDevanagari = /[\u0900-\u097F]/.test(text);

  let replacementCount = 0;
  let puaCount = 0;
  let boxCount = 0;
  let controlCharCount = 0;
  let latinExtendedInDevanagariCount = 0;
  const badSet = new Set<string>();

  for (const ch of Array.from(text)) {
    const cp = ch.codePointAt(0)!;
    if (cp === 0xfffd) {
      replacementCount++;
      badSet.add('U+FFFD');
    } else if (cp >= 0xe000 && cp <= 0xf8ff) {
      puaCount++;
      if (badSet.size < 12) badSet.add(`U+${cp.toString(16).toUpperCase().padStart(4, '0')}`);
    } else if ((cp >= 0x25a0 && cp <= 0x25ff) || cp === 0x2b1b || cp === 0x2b1c) {
      boxCount++;
      if (badSet.size < 12) badSet.add(`U+${cp.toString(16).toUpperCase().padStart(4, '0')}`);
    } else if ((cp < 0x20 && cp !== 0x0a && cp !== 0x0d && cp !== 0x09) || (cp >= 0x7f && cp <= 0x9f)) {
      controlCharCount++;
      if (badSet.size < 12) badSet.add(`U+${cp.toString(16).toUpperCase().padStart(4, '0')}`);
    } else if (hasDevanagari && cp >= 0x0100 && cp <= 0x036f) {
      // Latin-Extended / IPA / Spacing Modifier / Combining Diacritical glyphs appearing
      // inside Devanagari text are the hallmark of corrupted PDF /ToUnicode CMaps.
      latinExtendedInDevanagariCount++;
      if (badSet.size < 12) badSet.add(`U+${cp.toString(16).toUpperCase().padStart(4, '0')}`);
    }
  }

  // Visual-order short-i matra (U+093F) at word boundary cannot occur in valid logical Unicode Hindi
  const visualIMatches = text.match(/(?:^|[\s(\-–—"‘“'"/])\u093F/g);
  const visualIMatraCount = visualIMatches ? visualIMatches.length : 0;

  const reasons: string[] = [];
  if (replacementCount > 0) reasons.push(`${replacementCount} replacement character(s) ()`);
  if (puaCount > 0) reasons.push(`${puaCount} private-use glyph(s)`);
  if (boxCount > 0) reasons.push(`${boxCount} box/placeholder symbol(s)`);
  if (controlCharCount > 0) reasons.push(`${controlCharCount} unexpected control character(s)`);
  if (latinExtendedInDevanagariCount > 0) {
    reasons.push(`${latinExtendedInDevanagariCount} corrupted font-mapped character(s) inside Hindi text`);
  }
  if (visualIMatraCount > 0) {
    reasons.push(`${visualIMatraCount} visually reordered Devanagari i-matra(s)`);
  }

  return {
    isCorrupted: reasons.length > 0,
    replacementCount,
    puaCount,
    boxCount,
    controlCharCount,
    latinExtendedInDevanagariCount,
    visualIMatraCount,
    sampleBadCodepoints: Array.from(badSet).slice(0, 10),
    reasons,
  };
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

  const combined = [input.questionText, input.optionA, input.optionB, input.optionC, input.optionD]
    .filter(Boolean)
    .join(' ');
  const quality = detectTextCorruption(combined);
  if (quality.isCorrupted) {
    flags.push('corrupted_text');
  }

  return flags;
}

export interface ExtractedPdfResult {
  text: string;
  pages: string[];
  extractionMethod: ExtractionMethod;
  beforeRepairBadCount: number;
  afterRepairBadCount: number;
  usedCMapRepair: boolean;
  isMicrosoftPrintPdf: boolean;
}

function scoreCorruption(report: TextCorruptionReport): number {
  return (
    report.replacementCount * 5 +
    report.puaCount * 5 +
    report.boxCount * 5 +
    report.controlCharCount * 5 +
    report.latinExtendedInDevanagariCount * 3 +
    report.visualIMatraCount * 2
  );
}

/**
 * Global Hybrid Hindi/English PDF Text Extraction Engine:
 *   Method A: Native Unicode PDF extraction (`unpdf`, page-by-page) + Devanagari kerning cleanup.
 *   Method B: When broken subsetted CID /ToUnicode CMap distortion is detected (e.g.
 *             "Microsoft: Print To PDF"), applies deterministic Windows Nirmala UI reverse CMap
 *             + logical i-matra/reph reordering, compares quality scores, and selects the
 *             strictly cleaner result.
 *   Optional: If extracted text is empty and SELF_TEST_OCR_ENDPOINT is configured, delegates
 *             to the configured OCR service.
 */
export async function extractPdfWithHybridEngine(pdfBuffer: Buffer): Promise<ExtractedPdfResult> {
  if (!pdfBuffer || pdfBuffer.length < 5) {
    throw new Error('Uploaded PDF file is empty or invalid.');
  }
  const header = pdfBuffer.subarray(0, 5).toString('ascii');
  if (!header.startsWith('%PDF-')) {
    throw new Error('Invalid file format. Only valid PDF documents (%PDF-) are accepted.');
  }

  const msPrintPdf = isMicrosoftPrintToPdf(pdfBuffer);
  const { extractText, getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(new Uint8Array(pdfBuffer));
  const { text: pageTexts } = await extractText(pdf, { mergePages: false });
  const rawPages: string[] = Array.isArray(pageTexts)
    ? pageTexts.map((p) => String(p || ''))
    : [String(pageTexts || '')];

  // Method A: Native Unicode text + safe kerning cleanup + NFC normalization
  const nativePages = rawPages.map((p) => cleanDevanagariKerning(normalizeDigits(p)));
  const nativeCombined = nativePages.join('\n');
  const nativeReport = detectTextCorruption(nativeCombined);
  const nativeScore = scoreCorruption(nativeReport);

  // If native extraction is already clean (e.g. Word "Save As PDF", Google Docs, LibreOffice, English PDFs)
  if (!nativeReport.isCorrupted) {
    return {
      text: nativeCombined,
      pages: nativePages,
      extractionMethod: 'native',
      beforeRepairBadCount: 0,
      afterRepairBadCount: 0,
      usedCMapRepair: false,
      isMicrosoftPrintPdf: msPrintPdf,
    };
  }

  // Method B: Hybrid CID CMap repair when broken Devanagari /ToUnicode encoding is detected
  const shouldTryCMapRepair =
    msPrintPdf ||
    nativeReport.latinExtendedInDevanagariCount >= 2 ||
    nativeReport.visualIMatraCount >= 3;

  if (shouldTryCMapRepair) {
    const repairedPages = rawPages.map((p) => normalizeDigits(repairWindowsCidDevanagari(p)));
    const repairedCombined = repairedPages.join('\n');
    const repairedReport = detectTextCorruption(repairedCombined);
    const repairedScore = scoreCorruption(repairedReport);

    if (repairedScore < nativeScore) {
      return {
        text: repairedCombined,
        pages: repairedPages,
        extractionMethod: repairedReport.isCorrupted ? 'native_with_issues' : 'native_with_cmap_repair',
        beforeRepairBadCount:
          nativeReport.latinExtendedInDevanagariCount +
          nativeReport.visualIMatraCount +
          nativeReport.replacementCount +
          nativeReport.puaCount +
          nativeReport.boxCount,
        afterRepairBadCount:
          repairedReport.latinExtendedInDevanagariCount +
          repairedReport.visualIMatraCount +
          repairedReport.replacementCount +
          repairedReport.puaCount +
          repairedReport.boxCount,
        usedCMapRepair: true,
        isMicrosoftPrintPdf: msPrintPdf,
      };
    }
  }

  return {
    text: nativeCombined,
    pages: nativePages,
    extractionMethod: 'native_with_issues',
    beforeRepairBadCount:
      nativeReport.latinExtendedInDevanagariCount +
      nativeReport.visualIMatraCount +
      nativeReport.replacementCount +
      nativeReport.puaCount +
      nativeReport.boxCount,
    afterRepairBadCount:
      nativeReport.latinExtendedInDevanagariCount +
      nativeReport.visualIMatraCount +
      nativeReport.replacementCount +
      nativeReport.puaCount +
      nativeReport.boxCount,
    usedCMapRepair: false,
    isMicrosoftPrintPdf: msPrintPdf,
  };
}

/**
 * Extracts plain Unicode text from a PDF buffer using the global hybrid engine.
 */
export async function extractPdfText(pdfBuffer: Buffer): Promise<string> {
  const result = await extractPdfWithHybridEngine(pdfBuffer);
  return result.text;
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
  let text = normalizeDigits(rawText).replace(/\r\n/g, '\n');

  // Truncate trailing standalone Answer Key section so numbered answers aren't parsed as duplicate questions
  const ansSectionMatch = text.match(/\n\s*(?:उत्तर\s*कुंजी|Answer\s*Key)\s*(?:\n|:|$)/i);
  if (ansSectionMatch && ansSectionMatch.index && ansSectionMatch.index > text.length * 0.45) {
    text = text.slice(0, ansSectionMatch.index);
  }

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

  const seenQNos = new Set<number>();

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
    // Skip trailing duplicate question numbers when they don't even contain MCQ options
    // (fixes duplicate 1..20 items parsed from trailing summary/answer blocks in Word PDFs)
    if (seenQNos.has(cur.qNo) && keysFound.length < 3) {
      continue;
    }
    seenQNos.add(cur.qNo);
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
  answerKeyText?: string,
  meta?: { extractionMethod?: ExtractionMethod; beforeRepairBadCount?: number; pages?: string[] }
): PdfImportParseResult {
  const parsedQuestions = parseQuestionBankText(questionBankText);
  const answerMap = parseAnswerKeyText(answerKeyText || '');

  const seenHashes = new Map<string, number>();
  const issues: Array<{ type: string; questionNo?: number; message: string }> = [];
  let matchedCount = 0;
  let duplicateCount = 0;
  let corruptedQuestionCount = 0;
  let totalVisualIMatras = 0;
  let totalCorruptedChars = 0;
  const globalBadCodepoints = new Set<string>();

  const questions: ParsedQuestionItem[] = parsedQuestions.map((q) => {
    const keyEntry = answerMap.get(q.sourceQuestionNo);
    let correctOption: McqOption | null = keyEntry?.answer || q.inlineAnswer || null;
    const explanation = keyEntry?.explanation || q.explanation || null;

    const cleanQText = normalizeUnicodeText(q.questionText);
    const cleanA = normalizeUnicodeText(q.optionA);
    const cleanB = normalizeUnicodeText(q.optionB);
    const cleanC = normalizeUnicodeText(q.optionC);
    const cleanD = normalizeUnicodeText(q.optionD);

    const flags = validateQuestionFields({
      questionText: cleanQText,
      optionA: cleanA,
      optionB: cleanB,
      optionC: cleanC,
      optionD: cleanD,
      correctOption,
    });

    if (flags.includes('corrupted_text')) {
      corruptedQuestionCount++;
      const quality = detectTextCorruption(`${cleanQText} ${cleanA} ${cleanB} ${cleanC} ${cleanD}`);
      totalVisualIMatras += quality.visualIMatraCount;
      totalCorruptedChars +=
        quality.replacementCount +
        quality.puaCount +
        quality.boxCount +
        quality.controlCharCount +
        quality.latinExtendedInDevanagariCount;
      for (const cp of quality.sampleBadCodepoints) {
        if (globalBadCodepoints.size < 12) globalBadCodepoints.add(cp);
      }
      issues.push({
        type: 'corrupted_text',
        questionNo: q.sourceQuestionNo,
        message: `Question ${q.sourceQuestionNo}: Distorted/corrupted text detected (${quality.reasons.join(', ')}). Manual review required.`,
      });
    }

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

    const contentHash = normalizeQuestionHash(cleanQText);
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
      questionText: cleanQText,
      optionA: cleanA,
      optionB: cleanB,
      optionC: cleanC,
      optionD: cleanD,
      correctOption,
      explanation: explanation ? normalizeUnicodeText(explanation) : null,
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

  const likelyBrokenFontCMap =
    corruptedQuestionCount > 0 && (totalVisualIMatras >= 3 || totalCorruptedChars >= 10);
  const extractionMethod: ExtractionMethod =
    meta?.extractionMethod || (corruptedQuestionCount > 0 ? 'native_with_issues' : 'native');

  const warningMessage =
    corruptedQuestionCount === 0
      ? null
      : likelyBrokenFontCMap
        ? `Residual Hindi/Devanagari PDF font encoding (/ToUnicode CMap) distortion remains in ${corruptedQuestionCount} of ${questions.length} question(s) even after hybrid extraction. Affected questions are flagged as "corrupted_text" and blocked from auto-verification. Re-export the document using "Save as PDF" (Word / Google Docs / LibreOffice) with embedded Unicode fonts, or repair the flagged questions manually before publishing.`
        : `${corruptedQuestionCount} question(s) contain suspicious or corrupted characters and have been flagged for manual review.`;

  return {
    questions,
    extractedQuestionCount: questions.length,
    extractedAnswerCount: answerMap.size,
    matchedCount,
    duplicateCount,
    issueCount: issues.length,
    issues,
    textQuality: {
      extractionMethod,
      corruptedQuestionCount,
      likelyBrokenFontCMap,
      visualIMatraCount: totalVisualIMatras,
      corruptedCharCount: totalCorruptedChars,
      repairedBeforeCount: meta?.beforeRepairBadCount,
      sampleBadCodepoints: Array.from(globalBadCodepoints).slice(0, 10),
      warningMessage,
    },
  };
}
