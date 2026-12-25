// ============================================
// JPID PUBLIC SCHOOL — Self Test System Service
// ============================================
// Complete backend service for:
// - Hierarchy: Class (reused) -> Subject -> Chapter -> ONE Self Test -> Question Bank
// - Immutable Question Bank versioning & PDF import workflow
// - Independent student-specific 20-MCQ random selection (unseen first, LRU fallback)
// - Immutable attempt question snapshots & progressive answer persistence
// - Server-side scoring, locked submitted attempts & historical preservation
// - Zero answer leakage before final submission
// ============================================

import crypto from 'node:crypto';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import {
  buildValidatedImportResult,
  extractPdfWithHybridEngine,
  normalizeQuestionHash,
  validateQuestionFields,
} from './selfTestPdfParser.js';
import type {
  McqOption,
  QuestionHistoryRow,
  QuestionVerificationStatus,
  SelfTestQuestionSelectionItem,
  SelfTestStatus,
} from '../types/selfTestTypes.js';

const TEST_QUESTION_COUNT = 20;
const MARKS_PER_QUESTION = 1;
const MAX_PDF_BYTES = 15 * 1024 * 1024;
const STORAGE_BUCKET = 'self-test-assets';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(value: string, label: string): string {
  const clean = (value || '').trim();
  if (!UUID_REGEX.test(clean)) {
    throw Object.assign(new Error(`Invalid ${label} ID.`), { statusCode: 400 });
  }
  return clean;
}

function assertConfigured(): void {
  if (!isSupabaseConfigured) {
    throw Object.assign(new Error('Supabase database is not configured on the server.'), {
      statusCode: 503,
    });
  }
}

/**
 * Cryptographically uniform Fisher-Yates shuffle.
 */
export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Pure deterministic selection algorithm (exported for unit tests):
 * 1. Partition verified questions into unseen vs seen (by student's own history).
 * 2. Randomly shuffle unseen questions and take up to `targetCount` (20).
 * 3. If fewer than `targetCount` unseen remain, fill remaining slots with
 *    least recently seen questions (oldest `last_seen_at`, lowest `times_seen`).
 * 4. Shuffle final list so question order is randomized.
 */
export function selectQuestionsForAttempt(
  verifiedQuestions: SelfTestQuestionSelectionItem[],
  history: QuestionHistoryRow[],
  targetCount = TEST_QUESTION_COUNT
): SelfTestQuestionSelectionItem[] {
  const historyMap = new Map<string, QuestionHistoryRow>();
  for (const h of history) {
    historyMap.set(h.question_id, h);
  }

  // Deduplicate input pool by id
  const uniqueMap = new Map<string, SelfTestQuestionSelectionItem>();
  for (const q of verifiedQuestions) {
    if (!uniqueMap.has(q.id)) uniqueMap.set(q.id, q);
  }
  const pool = Array.from(uniqueMap.values());

  const unseen = pool.filter((q) => !historyMap.has(q.id));
  const seen = pool
    .filter((q) => historyMap.has(q.id))
    .sort((a, b) => {
      const ha = historyMap.get(a.id)!;
      const hb = historyMap.get(b.id)!;
      const timeCmp = (ha.last_seen_at || '').localeCompare(hb.last_seen_at || '');
      if (timeCmp !== 0) return timeCmp;
      return ha.times_seen - hb.times_seen;
    });

  const shuffledUnseen = shuffleArray(unseen);
  const selected: SelfTestQuestionSelectionItem[] = shuffledUnseen.slice(0, targetCount);

  if (selected.length < targetCount) {
    const needed = targetCount - selected.length;
    const fill = seen.slice(0, needed);
    selected.push(...fill);
  }

  return shuffleArray(selected);
}

/**
 * Computes chapter test status consistently from test + latest version stats.
 */
export function deriveSelfTestStatus(params: {
  isPublished: boolean;
  hasPublishedVersion: boolean;
  totalQuestions: number;
  verifiedQuestions: number;
  reviewRequiredQuestions: number;
  importInProgress?: boolean;
  wasPreviouslyPublished?: boolean;
}): SelfTestStatus {
  if (params.isPublished && params.hasPublishedVersion) return 'published';
  if (params.importInProgress) return 'import_in_progress';
  if (params.totalQuestions === 0) return 'question_bank_pending';
  if (params.reviewRequiredQuestions > 0 && params.verifiedQuestions < TEST_QUESTION_COUNT) {
    return 'verification_required';
  }
  if (params.verifiedQuestions < TEST_QUESTION_COUNT) {
    return 'verification_required';
  }
  if (params.wasPreviouslyPublished) return 'unpublished';
  return 'ready_to_publish';
}

export class SelfTestService {
  // ==========================================================================
  // SHARED IDENTITY & STATS HELPERS
  // ==========================================================================

  private static async resolveStudentContext(userId: string): Promise<{
    studentId: string;
    fullName: string;
    admissionNumber: string;
    classId: string | null;
    className: string | null;
    sectionName: string | null;
  }> {
    assertConfigured();
    if (!userId) {
      throw Object.assign(new Error('Authenticated user ID is required.'), { statusCode: 401 });
    }

    const { data: student, error } = await supabase
      .from('students')
      .select(`
        id,
        full_name,
        admission_number,
        is_active,
        student_enrollments (
          class_id,
          section_id,
          enrollment_status,
          classes (id, name),
          sections (id, name),
          academic_sessions (id, name, is_current, start_date)
        )
      `)
      .eq('user_id', userId)
      .eq('is_active', true)
      .maybeSingle();

    if (error) {
      throw Object.assign(new Error(`Failed to resolve student record: ${error.message}`), {
        statusCode: 500,
      });
    }
    if (!student) {
      throw Object.assign(
        new Error('No active student profile is linked to this account.'),
        { statusCode: 403 }
      );
    }

    const enrollments = Array.isArray(student.student_enrollments)
      ? (student.student_enrollments as any[])
      : [];
    const currentEnrollment =
      enrollments.find((e) => e.academic_sessions?.is_current) ||
      enrollments.sort((a, b) =>
        String(b.academic_sessions?.start_date || '').localeCompare(
          String(a.academic_sessions?.start_date || '')
        )
      )[0];

    const cls = Array.isArray(currentEnrollment?.classes)
      ? currentEnrollment.classes[0]
      : currentEnrollment?.classes;
    const sec = Array.isArray(currentEnrollment?.sections)
      ? currentEnrollment.sections[0]
      : currentEnrollment?.sections;

    return {
      studentId: student.id,
      fullName: student.full_name,
      admissionNumber: student.admission_number,
      classId: currentEnrollment?.class_id || cls?.id || null,
      className: cls?.name || null,
      sectionName: sec?.name || null,
    };
  }

  private static async recomputeVersionAndTestStats(versionId: string): Promise<{
    totalQuestions: number;
    verifiedQuestions: number;
    reviewRequiredQuestions: number;
    rejectedQuestions: number;
    status: string;
  }> {
    const { data: version, error: vErr } = await supabase
      .from('self_test_question_bank_versions')
      .select('id, self_test_id, status')
      .eq('id', versionId)
      .single();

    if (vErr || !version) {
      throw new Error(`Question bank version not found: ${vErr?.message || versionId}`);
    }

    const { data: questions, error: qErr } = await supabase
      .from('self_test_questions')
      .select('id, verification_status, is_active')
      .eq('version_id', versionId)
      .eq('is_active', true);

    if (qErr) throw new Error(qErr.message);

    const rows = questions || [];
    const totalQuestions = rows.length;
    const verifiedQuestions = rows.filter((q) => q.verification_status === 'verified').length;
    const reviewRequiredQuestions = rows.filter((q) => q.verification_status === 'needs_review').length;
    const rejectedQuestions = rows.filter((q) => q.verification_status === 'rejected').length;

    let newVersionStatus = version.status;
    if (version.status !== 'published' && version.status !== 'archived') {
      if (totalQuestions === 0) newVersionStatus = 'draft';
      else if (verifiedQuestions >= TEST_QUESTION_COUNT && reviewRequiredQuestions === 0) {
        newVersionStatus = 'ready';
      } else {
        newVersionStatus = 'verification_required';
      }
    }

    await supabase
      .from('self_test_question_bank_versions')
      .update({
        total_questions: totalQuestions,
        verified_questions: verifiedQuestions,
        review_required_questions: reviewRequiredQuestions,
        status: newVersionStatus,
      })
      .eq('id', versionId);

    // Sync parent chapter self_tests status if not already published on another version
    const { data: selfTest } = await supabase
      .from('self_tests')
      .select('id, is_published, published_version_id, status')
      .eq('id', version.self_test_id)
      .single();

    if (selfTest && !selfTest.is_published) {
      const nextTestStatus = deriveSelfTestStatus({
        isPublished: false,
        hasPublishedVersion: Boolean(selfTest.published_version_id),
        totalQuestions,
        verifiedQuestions,
        reviewRequiredQuestions,
        wasPreviouslyPublished: selfTest.status === 'unpublished',
      });
      await supabase
        .from('self_tests')
        .update({ status: nextTestStatus })
        .eq('id', selfTest.id);
    }

    return {
      totalQuestions,
      verifiedQuestions,
      reviewRequiredQuestions,
      rejectedQuestions,
      status: newVersionStatus,
    };
  }

  private static async ensureChapterSelfTest(chapterId: string, chapterName: string): Promise<any> {
    const { data: existing } = await supabase
      .from('self_tests')
      .select('*')
      .eq('chapter_id', chapterId)
      .maybeSingle();

    if (existing) return existing;

    const { data: created, error } = await supabase
      .from('self_tests')
      .insert({
        chapter_id: chapterId,
        title: `${chapterName} — Self Test`,
        total_questions: TEST_QUESTION_COUNT,
        marks_per_question: MARKS_PER_QUESTION,
        total_marks: TEST_QUESTION_COUNT,
        negative_marking: false,
        target_bank_size: 100,
        status: 'question_bank_pending',
        is_published: false,
      })
      .select()
      .single();

    if (error) {
      const { data: retry } = await supabase
        .from('self_tests')
        .select('*')
        .eq('chapter_id', chapterId)
        .maybeSingle();
      if (retry) return retry;
      throw new Error(`Failed to initialize chapter self test: ${error.message}`);
    }
    return created;
  }

  // ==========================================================================
  // ADMIN: CLASSES, SUBJECTS & CHAPTERS MANAGEMENT
  // ==========================================================================

  private static handleSchemaError(err: any): never {
    const msg = String(err?.message || err || '');
    if (
      err?.code === 'PGRST205' ||
      err?.code === '42P01' ||
      /Could not find the table 'public\.self_test_/i.test(msg)
    ) {
      throw Object.assign(
        new Error(
          `Self Test database tables are not created yet (${msg}). Please run backend/database/migrations/016_self_test_system.sql in Supabase SQL Editor and reload the schema cache.`
        ),
        { statusCode: 503 }
      );
    }
    throw Object.assign(new Error(msg || 'Database operation failed.'), {
      statusCode: typeof err?.statusCode === 'number' ? err.statusCode : 500,
    });
  }

  /**
   * Maps existing public.classes rows into the canonical 12 grade options (Class 1 .. Class 12).
   * Streams like 11A/11S map together under Class 11, and 12A/12S map under Class 12.
   */
  private static buildGradeOptions(
    rawClasses: Array<{ id: string; name: string; numeric_order: number }>
  ): Array<{
    id: string;
    primaryClassId: string;
    name: string;
    label: string;
    grade: number;
    numeric_order: number;
    classIds: string[];
    streamNames: string[];
  }> {
    const groups = new Map<number, Array<{ id: string; name: string; numeric_order: number }>>();
    for (const c of rawClasses) {
      const m = String(c.name || '').trim().match(/^(\d{1,2})/);
      if (!m) continue; // Skip NUR, LKG, UKG for 1-12 Self Test dropdown
      const grade = parseInt(m[1], 10);
      if (grade < 1 || grade > 12) continue;
      const list = groups.get(grade) || [];
      list.push(c);
      groups.set(grade, list);
    }

    const result = [];
    for (let grade = 1; grade <= 12; grade++) {
      const rows = (groups.get(grade) || []).sort((a, b) => a.numeric_order - b.numeric_order);
      // Prefer exact numeric name or Science/first stream row as primaryClassId
      const primary =
        rows.find((r) => r.name.trim() === String(grade)) ||
        rows.find((r) => r.name.trim().toUpperCase().endsWith('S')) ||
        rows[0];
      result.push({
        id: primary?.id || `class-${grade}`,
        primaryClassId: primary?.id || `class-${grade}`,
        name: String(grade),
        label: `Class ${grade}`,
        grade,
        numeric_order: grade,
        classIds: rows.map((r) => r.id),
        streamNames: rows.map((r) => r.name),
      });
    }
    return result;
  }

  private static async resolveClassGroupIds(classIdOrGrade: string): Promise<string[]> {
    const clean = (classIdOrGrade || '').trim();
    if (!clean) return [];
    const { data: rawClasses, error } = await supabase
      .from('classes')
      .select('id, name, numeric_order')
      .order('numeric_order', { ascending: true });
    if (error) throw new Error(error.message);

    const rows = rawClasses || [];
    // Direct numeric grade match ("1".."12" or "class-12")
    const gradeMatch = clean.match(/^(?:class[-_\s]*)?(\d{1,2})$/i);
    if (gradeMatch) {
      const grade = parseInt(gradeMatch[1], 10);
      return rows
        .filter((c) => {
          const m = String(c.name || '').trim().match(/^(\d{1,2})/);
          return m && parseInt(m[1], 10) === grade;
        })
        .map((c) => c.id);
    }

    // UUID match -> expand to entire grade group (e.g. 11S -> [11A, 11S])
    const found = rows.find((c) => c.id === clean);
    if (!found) return UUID_REGEX.test(clean) ? [clean] : [];
    const m = String(found.name || '').trim().match(/^(\d{1,2})/);
    if (!m) return [found.id];
    const grade = parseInt(m[1], 10);
    return rows
      .filter((c) => {
        const cm = String(c.name || '').trim().match(/^(\d{1,2})/);
        return cm && parseInt(cm[1], 10) === grade;
      })
      .map((c) => c.id);
  }

  static async listClasses() {
    assertConfigured();
    const { data, error } = await supabase
      .from('classes')
      .select('id, name, numeric_order')
      .order('numeric_order', { ascending: true });
    if (error) throw new Error(error.message);
    return this.buildGradeOptions(data || []);
  }

  static async getSubjectsForClass(classIdOrGrade: string) {
    assertConfigured();
    const classIds = await this.resolveClassGroupIds(classIdOrGrade);
    if (classIds.length === 0) return [];

    const { data, error } = await supabase
      .from('self_test_class_subjects')
      .select('subject_id, sort_order, is_active, self_test_subjects(id, name, code, description, is_active, sort_order)')
      .in('class_id', classIds)
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (error) this.handleSchemaError(error);

    const seen = new Map<string, any>();
    for (const row of data || []) {
      const sub = Array.isArray(row.self_test_subjects)
        ? row.self_test_subjects[0]
        : (row.self_test_subjects as any);
      if (!sub || sub.is_active === false || seen.has(sub.id)) continue;
      seen.set(sub.id, {
        id: sub.id,
        name: sub.name,
        code: sub.code,
        description: sub.description,
        sort_order: sub.sort_order ?? row.sort_order ?? 0,
        is_active: sub.is_active,
      });
    }

    return Array.from(seen.values()).sort(
      (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)
    );
  }

  static async getChaptersForClassAndSubject(classIdOrGrade: string, subjectId: string) {
    assertConfigured();
    const sid = assertUuid(subjectId, 'subject');
    const classIds = await this.resolveClassGroupIds(classIdOrGrade);
    if (classIds.length === 0) return [];

    const { data: chapters, error } = await supabase
      .from('self_test_chapters')
      .select('id, class_id, subject_id, name, description, sort_order, is_active, classes(id, name, numeric_order), self_test_subjects(id, name, code)')
      .in('class_id', classIds)
      .eq('subject_id', sid)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) this.handleSchemaError(error);
    if (!chapters || chapters.length === 0) return [];

    const chapterIds = chapters.map((c: any) => c.id);
    const { data: tests } = await supabase
      .from('self_tests')
      .select('*')
      .in('chapter_id', chapterIds);
    const testByChapter = new Map<string, any>((tests || []).map((t: any) => [t.chapter_id, t]));

    const testIds = (tests || []).map((t: any) => t.id);
    const { data: versions } =
      testIds.length > 0
        ? await supabase
            .from('self_test_question_bank_versions')
            .select('*')
            .in('self_test_id', testIds)
            .order('version_number', { ascending: false })
        : { data: [] };

    const latestByTest = new Map<string, any>();
    for (const v of versions || []) {
      if (!latestByTest.has(v.self_test_id)) latestByTest.set(v.self_test_id, v);
    }

    return chapters.map((c: any) => {
      const cls = Array.isArray(c.classes) ? c.classes[0] : c.classes;
      const sub = Array.isArray(c.self_test_subjects) ? c.self_test_subjects[0] : c.self_test_subjects;
      const test = testByChapter.get(c.id);
      const latestVer = test ? latestByTest.get(test.id) : null;
      return {
        chapterId: c.id,
        chapterName: c.name,
        chapterDescription: c.description,
        chapterSortOrder: c.sort_order,
        chapterIsActive: c.is_active,
        classId: c.class_id,
        className: cls?.name || '',
        numericOrder: cls?.numeric_order ?? 999,
        subjectId: c.subject_id,
        subjectName: sub?.name || '',
        subjectCode: sub?.code || null,
        selfTestId: test?.id || null,
        testTitle: test?.title || `${c.name} — Self Test`,
        totalQuestionsPerAttempt: test?.total_questions || TEST_QUESTION_COUNT,
        totalMarks: Number(test?.total_marks || TEST_QUESTION_COUNT),
        targetBankSize: test?.target_bank_size || 100,
        instructions: test?.instructions || null,
        publicationStatus: test?.is_published ? 'Published' : 'Unpublished',
        isPublished: Boolean(test?.is_published),
        questionBankStatus: (test?.status || 'not_configured') as SelfTestStatus,
        latestVersionId: latestVer?.id || null,
        latestVersionNumber: latestVer?.version_number || 0,
        publishedVersionId: test?.published_version_id || null,
        publishedVersionNumber: 0,
        totalImportedQuestions: latestVer?.total_questions || 0,
        verifiedQuestions: latestVer?.verified_questions || 0,
        reviewRequiredQuestions: latestVer?.review_required_questions || 0,
        totalStudentAttempts: 0,
      };
    });
  }

  static async listSubjects() {
    assertConfigured();
    const [subjectsRes, linksRes] = await Promise.all([
      supabase
        .from('self_test_subjects')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true }),
      supabase
        .from('self_test_class_subjects')
        .select('id, class_id, subject_id, is_active, sort_order, classes(id, name, numeric_order)'),
    ]);

    if (subjectsRes.error) this.handleSchemaError(subjectsRes.error);
    if (linksRes.error) this.handleSchemaError(linksRes.error);

    const linksBySubject = new Map<string, any[]>();
    for (const l of linksRes.data || []) {
      const list = linksBySubject.get(l.subject_id) || [];
      const cls = Array.isArray(l.classes) ? l.classes[0] : l.classes;
      list.push({
        linkId: l.id,
        classId: l.class_id,
        className: cls?.name || '',
        numericOrder: cls?.numeric_order ?? 999,
        isActive: l.is_active,
        sortOrder: l.sort_order,
      });
      linksBySubject.set(l.subject_id, list);
    }

    return (subjectsRes.data || []).map((s: any) => ({
      ...s,
      assignedClasses: (linksBySubject.get(s.id) || []).sort(
        (a, b) => a.numericOrder - b.numericOrder
      ),
    }));
  }

  static async createSubject(
    input: { name: string; code?: string; description?: string; sortOrder?: number; classIds?: string[] },
    adminUserId?: string
  ) {
    assertConfigured();
    const name = (input.name || '').trim();
    if (!name) {
      throw Object.assign(new Error('Subject name is required.'), { statusCode: 400 });
    }

    const { data: subject, error } = await supabase
      .from('self_test_subjects')
      .insert({
        name,
        code: input.code?.trim() || null,
        description: input.description?.trim() || null,
        sort_order: typeof input.sortOrder === 'number' ? input.sortOrder : 0,
        is_active: true,
        created_by: UUID_REGEX.test(adminUserId || '') ? adminUserId : null,
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        throw Object.assign(new Error(`Subject "${name}" already exists.`), { statusCode: 409 });
      }
      throw new Error(error.message);
    }

    if (Array.isArray(input.classIds) && input.classIds.length > 0) {
      await this.assignSubjectToClasses(subject.id, input.classIds);
    }

    return subject;
  }

  static async updateSubject(
    subjectId: string,
    updates: { name?: string; code?: string; description?: string; sortOrder?: number; isActive?: boolean; classIds?: string[] }
  ) {
    assertConfigured();
    const id = assertUuid(subjectId, 'subject');
    const payload: Record<string, any> = {};

    if (updates.name !== undefined) {
      const clean = updates.name.trim();
      if (!clean) throw Object.assign(new Error('Subject name cannot be empty.'), { statusCode: 400 });
      payload.name = clean;
    }
    if (updates.code !== undefined) payload.code = updates.code?.trim() || null;
    if (updates.description !== undefined) payload.description = updates.description?.trim() || null;
    if (updates.sortOrder !== undefined) payload.sort_order = Number(updates.sortOrder) || 0;
    if (updates.isActive !== undefined) payload.is_active = Boolean(updates.isActive);

    if (Object.keys(payload).length > 0) {
      const { error } = await supabase.from('self_test_subjects').update(payload).eq('id', id);
      if (error) {
        if (error.code === '23505') {
          throw Object.assign(new Error('Another subject with this name already exists.'), { statusCode: 409 });
        }
        throw new Error(error.message);
      }
    }

    if (Array.isArray(updates.classIds)) {
      await this.assignSubjectToClasses(id, updates.classIds);
    }

    const { data: updated, error: fetchErr } = await supabase
      .from('self_test_subjects')
      .select('*')
      .eq('id', id)
      .single();
    if (fetchErr) throw new Error(fetchErr.message);
    return updated;
  }

  static async assignSubjectToClasses(subjectId: string, classIds: string[]) {
    assertConfigured();
    const sid = assertUuid(subjectId, 'subject');
    const expanded = new Set<string>();
    for (const cid of classIds) {
      const group = await this.resolveClassGroupIds(cid);
      if (group.length > 0) {
        group.forEach((id) => expanded.add(id));
      } else {
        expanded.add(assertUuid(cid, 'class'));
      }
    }
    const validClassIds = Array.from(expanded);

    // Fetch existing links for this subject
    const { data: existingLinks } = await supabase
      .from('self_test_class_subjects')
      .select('id, class_id, is_active')
      .eq('subject_id', sid);

    const existingMap = new Map<string, any>((existingLinks || []).map((l: any) => [l.class_id, l]));

    // Upsert active links for selected classes
    if (validClassIds.length > 0) {
      const upsertRows = validClassIds.map((cid) => ({
        class_id: cid,
        subject_id: sid,
        is_active: true,
      }));
      const { error } = await supabase
        .from('self_test_class_subjects')
        .upsert(upsertRows, { onConflict: 'class_id,subject_id' });
      if (error) throw new Error(error.message);
    }

    // Soft-disable removed links so existing chapters/FKs remain intact
    for (const [cid, link] of existingMap.entries()) {
      if (!validClassIds.includes(cid) && link.is_active) {
        await supabase
          .from('self_test_class_subjects')
          .update({ is_active: false })
          .eq('id', link.id);
      }
    }

    return { subjectId: sid, assignedClassIds: validClassIds };
  }

  static async listChapters(filters: { classId?: string; subjectId?: string } = {}) {
    assertConfigured();
    let query = supabase
      .from('self_test_chapters')
      .select('*, classes(id, name, numeric_order), self_test_subjects(id, name, code)')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (filters.classId) {
      const groupIds = await this.resolveClassGroupIds(filters.classId);
      if (groupIds.length > 0) query = query.in('class_id', groupIds);
      else query = query.eq('class_id', assertUuid(filters.classId, 'class'));
    }
    if (filters.subjectId) query = query.eq('subject_id', assertUuid(filters.subjectId, 'subject'));

    const { data, error } = await query;
    if (error) this.handleSchemaError(error);
    return data || [];
  }

  static async createChapter(
    input: { classId: string; subjectId: string; name: string; description?: string; sortOrder?: number },
    adminUserId?: string
  ) {
    assertConfigured();
    const classId = assertUuid(input.classId, 'class');
    const subjectId = assertUuid(input.subjectId, 'subject');
    const name = (input.name || '').trim();
    if (!name) {
      throw Object.assign(new Error('Chapter name is required.'), { statusCode: 400 });
    }

    // Ensure class-subject mapping exists & is active
    const { data: link } = await supabase
      .from('self_test_class_subjects')
      .select('id, is_active')
      .eq('class_id', classId)
      .eq('subject_id', subjectId)
      .maybeSingle();

    if (!link) {
      await supabase
        .from('self_test_class_subjects')
        .insert({ class_id: classId, subject_id: subjectId, is_active: true });
    } else if (!link.is_active) {
      await supabase
        .from('self_test_class_subjects')
        .update({ is_active: true })
        .eq('id', link.id);
    }

    // Determine next sort order if not provided
    let sortOrder = input.sortOrder;
    if (sortOrder === undefined || sortOrder === null) {
      const { data: existing } = await supabase
        .from('self_test_chapters')
        .select('sort_order')
        .eq('class_id', classId)
        .eq('subject_id', subjectId)
        .order('sort_order', { ascending: false })
        .limit(1);
      sortOrder = existing?.[0] ? existing[0].sort_order + 1 : 1;
    }

    const { data: chapter, error } = await supabase
      .from('self_test_chapters')
      .insert({
        class_id: classId,
        subject_id: subjectId,
        name,
        description: input.description?.trim() || null,
        sort_order: sortOrder,
        is_active: true,
        created_by: UUID_REGEX.test(adminUserId || '') ? adminUserId : null,
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        throw Object.assign(
          new Error(`Chapter "${name}" already exists for this class and subject.`),
          { statusCode: 409 }
        );
      }
      throw new Error(error.message);
    }

    // Ensure exactly ONE self test row exists (even if DB trigger was bypassed)
    const selfTest = await this.ensureChapterSelfTest(chapter.id, chapter.name);
    return { ...chapter, selfTest };
  }

  static async updateChapter(
    chapterId: string,
    updates: { name?: string; description?: string; sortOrder?: number; isActive?: boolean }
  ) {
    assertConfigured();
    const id = assertUuid(chapterId, 'chapter');
    const payload: Record<string, any> = {};

    if (updates.name !== undefined) {
      const clean = updates.name.trim();
      if (!clean) throw Object.assign(new Error('Chapter name cannot be empty.'), { statusCode: 400 });
      payload.name = clean;
    }
    if (updates.description !== undefined) payload.description = updates.description?.trim() || null;
    if (updates.sortOrder !== undefined) payload.sort_order = Number(updates.sortOrder) || 0;
    if (updates.isActive !== undefined) payload.is_active = Boolean(updates.isActive);

    const { data: updated, error } = await supabase
      .from('self_test_chapters')
      .update(payload)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        throw Object.assign(new Error('A chapter with this name already exists.'), { statusCode: 409 });
      }
      throw new Error(error.message);
    }

    if (payload.name) {
      await supabase
        .from('self_tests')
        .update({ title: `${payload.name} — Self Test` })
        .eq('chapter_id', id);
    }

    return updated;
  }

  static async reorderChapters(orders: Array<{ chapterId: string; sortOrder: number }>) {
    assertConfigured();
    for (const item of orders) {
      const id = assertUuid(item.chapterId, 'chapter');
      await supabase
        .from('self_test_chapters')
        .update({ sort_order: Number(item.sortOrder) || 0 })
        .eq('id', id);
    }
    return { updated: orders.length };
  }

  static async deleteChapter(chapterId: string) {
    assertConfigured();
    const id = assertUuid(chapterId, 'chapter');

    // Protect historical records: block deletion if attempts or questions exist
    const { data: selfTest } = await supabase
      .from('self_tests')
      .select('id')
      .eq('chapter_id', id)
      .maybeSingle();

    if (selfTest) {
      const [{ data: attempts }, { data: questions }] = await Promise.all([
        supabase.from('self_test_attempts').select('id').eq('self_test_id', selfTest.id).limit(1),
        supabase.from('self_test_questions').select('id').eq('self_test_id', selfTest.id).limit(1),
      ]);

      if (attempts && attempts.length > 0) {
        throw Object.assign(
          new Error('Cannot delete this chapter because student attempt records exist. Disable it instead.'),
          { statusCode: 409 }
        );
      }
      if (questions && questions.length > 0) {
        throw Object.assign(
          new Error('Cannot delete this chapter because Question Bank records exist. Disable it instead.'),
          { statusCode: 409 }
        );
      }
    }

    const { error } = await supabase.from('self_test_chapters').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { deleted: true, chapterId: id };
  }

  // ==========================================================================
  // ADMIN: CHAPTER TEST OVERVIEW & CONFIGURATION
  // ==========================================================================

  static async getChapterTestOverview(filters: { classId?: string; subjectId?: string } = {}) {
    assertConfigured();
    const chapters = await this.listChapters(filters);
    if (chapters.length === 0) return [];

    const chapterIds = chapters.map((c: any) => c.id);

    const { data: tests } = await supabase
      .from('self_tests')
      .select('*')
      .in('chapter_id', chapterIds);

    const testByChapter = new Map<string, any>();
    for (const t of tests || []) testByChapter.set(t.chapter_id, t);

    const testIds = (tests || []).map((t: any) => t.id);

    const [versionsRes, attemptsRes] = await Promise.all([
      testIds.length > 0
        ? supabase
            .from('self_test_question_bank_versions')
            .select('*')
            .in('self_test_id', testIds)
            .order('version_number', { ascending: false })
        : Promise.resolve({ data: [] }),
      testIds.length > 0
        ? supabase
            .from('self_test_attempts')
            .select('self_test_id, status')
            .in('self_test_id', testIds)
        : Promise.resolve({ data: [] }),
    ]);

    const latestVersionByTest = new Map<string, any>();
    const publishedVersionByTest = new Map<string, any>();
    for (const v of versionsRes.data || []) {
      if (!latestVersionByTest.has(v.self_test_id)) {
        latestVersionByTest.set(v.self_test_id, v);
      }
      if (v.status === 'published' && !publishedVersionByTest.has(v.self_test_id)) {
        publishedVersionByTest.set(v.self_test_id, v);
      }
    }

    const attemptsCountByTest = new Map<string, number>();
    for (const a of attemptsRes.data || []) {
      if (a.status === 'submitted') {
        attemptsCountByTest.set(a.self_test_id, (attemptsCountByTest.get(a.self_test_id) || 0) + 1);
      }
    }

    return chapters.map((c: any) => {
      const cls = Array.isArray(c.classes) ? c.classes[0] : c.classes;
      const sub = Array.isArray(c.self_test_subjects) ? c.self_test_subjects[0] : c.self_test_subjects;
      const test = testByChapter.get(c.id);
      const latestVer = test ? latestVersionByTest.get(test.id) : null;
      const pubVer = test ? publishedVersionByTest.get(test.id) : null;
      const activeVer = latestVer || pubVer;

      const totalImported = activeVer?.total_questions || 0;
      const verifiedCount = activeVer?.verified_questions || 0;
      const reviewCount = activeVer?.review_required_questions || 0;

      const status: SelfTestStatus = test
        ? (test.status as SelfTestStatus)
        : 'not_configured';

      return {
        chapterId: c.id,
        chapterName: c.name,
        chapterDescription: c.description,
        chapterSortOrder: c.sort_order,
        chapterIsActive: c.is_active,
        classId: c.class_id,
        className: cls?.name || '',
        numericOrder: cls?.numeric_order ?? 999,
        subjectId: c.subject_id,
        subjectName: sub?.name || '',
        subjectCode: sub?.code || null,
        selfTestId: test?.id || null,
        testTitle: test?.title || `${c.name} — Self Test`,
        totalQuestionsPerAttempt: test?.total_questions || TEST_QUESTION_COUNT,
        totalMarks: Number(test?.total_marks || TEST_QUESTION_COUNT),
        targetBankSize: test?.target_bank_size || 100,
        instructions: test?.instructions || null,
        publicationStatus: test?.is_published ? 'Published' : 'Unpublished',
        isPublished: Boolean(test?.is_published),
        questionBankStatus: status,
        latestVersionId: latestVer?.id || null,
        latestVersionNumber: latestVer?.version_number || 0,
        publishedVersionId: test?.published_version_id || null,
        publishedVersionNumber: pubVer?.version_number || 0,
        totalImportedQuestions: totalImported,
        verifiedQuestions: verifiedCount,
        reviewRequiredQuestions: reviewCount,
        totalStudentAttempts: test ? attemptsCountByTest.get(test.id) || 0 : 0,
      };
    });
  }

  static async updateChapterTestConfig(
    selfTestId: string,
    updates: { title?: string; instructions?: string; targetBankSize?: number }
  ) {
    assertConfigured();
    const id = assertUuid(selfTestId, 'self test');
    const payload: Record<string, any> = {};
    if (updates.title !== undefined && updates.title.trim()) payload.title = updates.title.trim();
    if (updates.instructions !== undefined) payload.instructions = updates.instructions?.trim() || null;
    if (updates.targetBankSize !== undefined) {
      const n = Math.max(TEST_QUESTION_COUNT, Number(updates.targetBankSize) || 100);
      payload.target_bank_size = n;
    }

    const { data, error } = await supabase
      .from('self_tests')
      .update(payload)
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  // ==========================================================================
  // ADMIN: PDF IMPORT, VERSIONING, QUESTION REVIEW & PUBLISHING
  // ==========================================================================

  static async uploadAndProcessImport(params: {
    selfTestId: string;
    classId?: string;
    subjectId?: string;
    chapterId?: string;
    questionPdfName?: string;
    questionPdfBuffer?: Buffer;
    questionPdfBase64?: string;
    answerPdfName?: string;
    answerPdfBuffer?: Buffer;
    answerPdfBase64?: string;
    notes?: string;
    forceReimport?: boolean;
    adminUserId?: string;
  }) {
    assertConfigured();
    const selfTestId = assertUuid(params.selfTestId, 'self test');
    const qName = (params.questionPdfName || 'question_bank.pdf').trim();

    const stripDataUrl = (b64: string) => b64.replace(/^data:application\/pdf;base64,/i, '').trim();

    let qBuf: Buffer;
    if (params.questionPdfBuffer && Buffer.isBuffer(params.questionPdfBuffer)) {
      qBuf = params.questionPdfBuffer;
    } else if (params.questionPdfBase64 && params.questionPdfBase64.trim()) {
      qBuf = Buffer.from(stripDataUrl(params.questionPdfBase64), 'base64');
    } else {
      throw Object.assign(new Error('Question Bank PDF file is required.'), { statusCode: 400 });
    }

    if (qBuf.length === 0 || qBuf.length > MAX_PDF_BYTES) {
      throw Object.assign(new Error('Question Bank PDF must be between 1 byte and 15 MB.'), {
        statusCode: qBuf.length > MAX_PDF_BYTES ? 413 : 400,
      });
    }
    if (qBuf.length < 5 || !qBuf.subarray(0, 5).toString('ascii').startsWith('%PDF-')) {
      throw Object.assign(
        new Error(`"${qName}" is not a valid PDF document (missing %PDF- header).`),
        { statusCode: 400 }
      );
    }

    let aBuf: Buffer | null = null;
    const aName = params.answerPdfName?.trim() || null;
    if (params.answerPdfBuffer && Buffer.isBuffer(params.answerPdfBuffer)) {
      aBuf = params.answerPdfBuffer;
    } else if (params.answerPdfBase64 && params.answerPdfBase64.trim()) {
      aBuf = Buffer.from(stripDataUrl(params.answerPdfBase64), 'base64');
    }

    if (aBuf) {
      if (aBuf.length === 0 || aBuf.length > MAX_PDF_BYTES) {
        throw Object.assign(new Error('Answer Key PDF must be between 1 byte and 15 MB.'), {
          statusCode: aBuf.length > MAX_PDF_BYTES ? 413 : 400,
        });
      }
      if (aBuf.length < 5 || !aBuf.subarray(0, 5).toString('ascii').startsWith('%PDF-')) {
        throw Object.assign(
          new Error(`"${aName || 'Answer Key PDF'}" is not a valid PDF document (missing %PDF- header).`),
          { statusCode: 400 }
        );
      }
    }

    const { data: selfTest, error: stErr } = await supabase
      .from('self_tests')
      .select('id, chapter_id, is_published')
      .eq('id', selfTestId)
      .single();

    if (stErr || !selfTest) {
      throw Object.assign(new Error('Chapter Self Test record not found.'), { statusCode: 404 });
    }

    // Optional consistency check when frontend supplies chapter/class/subject IDs
    if (params.chapterId && UUID_REGEX.test(params.chapterId.trim()) && params.chapterId.trim() !== selfTest.chapter_id) {
      throw Object.assign(
        new Error('Selected chapter does not match the target Self Test record.'),
        { statusCode: 400 }
      );
    }

    // Duplicate-submission protection (prevents accidental double-clicks or retries creating duplicate versions)
    if (!params.forceReimport) {
      const twoMinAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
      const { data: recentSame } = await supabase
        .from('self_test_imports')
        .select('id, version_id, status, created_at')
        .eq('self_test_id', selfTestId)
        .eq('question_pdf_name', qName)
        .eq('question_pdf_size', qBuf.length)
        .gte('created_at', twoMinAgo)
        .in('status', ['processing', 'preview_ready', 'verification_required'])
        .order('created_at', { ascending: false })
        .limit(1);

      if (recentSame && recentSame.length > 0) {
        const dup = recentSame[0];
        throw Object.assign(
          new Error(
            dup.status === 'processing'
              ? `This file ("${qName}") is already being processed. Please wait a moment.`
              : `This file ("${qName}") was already imported moments ago. Refresh the review list or retry later if you intend to create a new version.`
          ),
          { statusCode: 409 }
        );
      }
    }

    // Step 1: Extract & parse PDFs using the global Hybrid Engine BEFORE creating any DB version
    // (Prevents creating empty Question Bank versions when extraction fails!)
    let qExtracted;
    let aText = '';
    try {
      qExtracted = await extractPdfWithHybridEngine(qBuf);
    } catch (qErr: any) {
      throw Object.assign(
        new Error(`Could not extract text from Question Bank PDF ("${qName}"): ${qErr?.message || 'Corrupt or unsupported PDF.'}`),
        { statusCode: 422 }
      );
    }

    if (aBuf) {
      try {
        const aExtracted = await extractPdfWithHybridEngine(aBuf);
        aText = aExtracted.text;
      } catch (aErr: any) {
        throw Object.assign(
          new Error(`Could not extract text from Answer Key PDF ("${aName || 'answer_key.pdf'}"): ${aErr?.message || 'Corrupt or unsupported PDF.'}`),
          { statusCode: 422 }
        );
      }
    }

    const qText = qExtracted.text;
    const parsed = buildValidatedImportResult(qText, aText, {
      extractionMethod: qExtracted.extractionMethod,
      beforeRepairBadCount: qExtracted.beforeRepairBadCount,
      pages: qExtracted.pages,
    });
    if (parsed.extractedQuestionCount === 0) {
      const charCount = qText.trim().length;
      const reason =
        charCount === 0
          ? `No selectable text could be extracted from "${qName}". It may be a scanned/image-only PDF. Please upload a text-based PDF (searchable Unicode text).`
          : `Text was extracted from "${qName}" (${charCount} characters), but no MCQ questions matching standard numbering/options (e.g. "1. ... (A) ... (B) ... (C) ... (D) ...") were detected. No empty Question Bank was created.`;
      throw Object.assign(new Error(reason), { statusCode: 422 });
    }

    // Step 2: Create a NEW immutable draft version (never overwrites published/historical versions!)
    const { data: existingVersions } = await supabase
      .from('self_test_question_bank_versions')
      .select('version_number')
      .eq('self_test_id', selfTestId)
      .order('version_number', { ascending: false })
      .limit(1);

    const nextVersionNumber = existingVersions?.[0] ? existingVersions[0].version_number + 1 : 1;
    const safeAdminId = UUID_REGEX.test(params.adminUserId || '') ? params.adminUserId : null;

    const { data: version, error: verErr } = await supabase
      .from('self_test_question_bank_versions')
      .insert({
        self_test_id: selfTestId,
        version_number: nextVersionNumber,
        status: 'import_in_progress',
        notes: params.notes?.trim() || `Imported from ${qName}`,
        created_by: safeAdminId,
      })
      .select()
      .single();

    if (verErr || !version) {
      throw new Error(`Failed to create Question Bank version: ${verErr?.message}`);
    }

    if (!selfTest.is_published) {
      await supabase
        .from('self_tests')
        .update({ status: 'import_in_progress' })
        .eq('id', selfTestId);
    }

    // Step 3: Persist uploaded PDFs in private Supabase Storage bucket (log explicit warnings on failure)
    const ts = Date.now();
    let qPath: string | null = null;
    let aPath: string | null = null;
    let storageWarning: string | null = null;
    try {
      const targetQPath = `${selfTestId}/v${nextVersionNumber}/${ts}_questions.pdf`;
      const upQ = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(targetQPath, qBuf, { contentType: 'application/pdf', upsert: false });
      if (upQ.error) {
        console.warn('[SelfTestService] Question PDF storage upload warning:', upQ.error.message);
        storageWarning = `Question PDF could not be archived in storage: ${upQ.error.message}`;
      } else {
        qPath = targetQPath;
      }

      if (aBuf) {
        const targetAPath = `${selfTestId}/v${nextVersionNumber}/${ts}_answers.pdf`;
        const upA = await supabase.storage
          .from(STORAGE_BUCKET)
          .upload(targetAPath, aBuf, { contentType: 'application/pdf', upsert: false });
        if (upA.error) {
          console.warn('[SelfTestService] Answer PDF storage upload warning:', upA.error.message);
          storageWarning = storageWarning
            ? `${storageWarning}; Answer PDF: ${upA.error.message}`
            : `Answer PDF could not be archived in storage: ${upA.error.message}`;
        } else {
          aPath = targetAPath;
        }
      }
    } catch (storageErr: any) {
      console.warn('[SelfTestService] Private PDF storage upload note:', storageErr);
      storageWarning = storageErr?.message || 'Storage archive warning.';
    }

    const { data: importRow, error: impErr } = await supabase
      .from('self_test_imports')
      .insert({
        self_test_id: selfTestId,
        version_id: version.id,
        question_pdf_name: qName,
        question_pdf_path: qPath,
        question_pdf_size: qBuf.length,
        answer_pdf_name: aName,
        answer_pdf_path: aPath,
        answer_pdf_size: aBuf ? aBuf.length : null,
        status: 'processing',
        created_by: safeAdminId,
      })
      .select()
      .single();

    if (impErr || !importRow) {
      // Roll back empty draft version so no orphan record remains
      await supabase.from('self_test_question_bank_versions').delete().eq('id', version.id);
      throw new Error(`Failed to create import record: ${impErr?.message}`);
    }

    // Step 4: Save extracted questions in batches (rollback version/import if DB insert fails)
    try {
      const insertRows = parsed.questions.map((q) => ({
        self_test_id: selfTestId,
        version_id: version.id,
        import_id: importRow.id,
        source_question_no: q.sourceQuestionNo,
        question_text: q.questionText || `[Extraction pending for Q${q.sourceQuestionNo}]`,
        option_a: q.optionA,
        option_b: q.optionB,
        option_c: q.optionC,
        option_d: q.optionD,
        correct_option: q.correctOption,
        explanation: q.explanation,
        verification_status: 'needs_review' as QuestionVerificationStatus,
        validation_flags: q.validationFlags,
        content_hash: q.contentHash,
        is_active: true,
      }));

      const BATCH = 100;
      for (let i = 0; i < insertRows.length; i += BATCH) {
        const chunk = insertRows.slice(i, i + BATCH);
        const { error: qInsErr } = await supabase.from('self_test_questions').insert(chunk);
        if (qInsErr) throw new Error(`Failed saving extracted questions: ${qInsErr.message}`);
      }

      const importStatus = parsed.issueCount > 0 ? 'verification_required' : 'preview_ready';

      const { data: updatedImport } = await supabase
        .from('self_test_imports')
        .update({
          status: importStatus,
          extracted_question_count: parsed.extractedQuestionCount,
          extracted_answer_count: parsed.extractedAnswerCount,
          matched_count: parsed.matchedCount,
          duplicate_count: parsed.duplicateCount,
          issue_count: parsed.issueCount,
          issue_summary: parsed.issues,
          error_message: null,
          processed_at: new Date().toISOString(),
        })
        .eq('id', importRow.id)
        .select()
        .single();

      const stats = await this.recomputeVersionAndTestStats(version.id);

      return {
        importRecord: updatedImport,
        version: { ...version, ...stats },
        parseSummary: {
          extractedQuestionCount: parsed.extractedQuestionCount,
          extractedAnswerCount: parsed.extractedAnswerCount,
          matchedCount: parsed.matchedCount,
          duplicateCount: parsed.duplicateCount,
          issueCount: parsed.issueCount,
          issues: parsed.issues,
          textQuality: parsed.textQuality,
        },
        storage: {
          bucket: STORAGE_BUCKET,
          questionPdfStored: Boolean(qPath),
          answerPdfStored: aBuf ? Boolean(aPath) : null,
          warning: storageWarning,
        },
        stages: [
          'Files received',
          'PDF processing started',
          'Extraction completed',
          'Import saved successfully',
        ],
      };
    } catch (procErr: any) {
      // Clean up partial draft version & import row on save failure so we never leave an empty Question Bank
      await supabase.from('self_test_questions').delete().eq('version_id', version.id);
      await supabase.from('self_test_imports').delete().eq('id', importRow.id);
      await supabase.from('self_test_question_bank_versions').delete().eq('id', version.id);

      // Restore test status if not published
      if (!selfTest.is_published) {
        await supabase
          .from('self_tests')
          .update({ status: 'question_bank_pending' })
          .eq('id', selfTestId);
      }
      throw Object.assign(
        new Error(procErr?.message || 'Failed to save extracted questions to the database.'),
        { statusCode: 500 }
      );
    }
  }

  static async reprocessVersion(versionId: string, adminUserId?: string) {
    assertConfigured();
    const vid = assertUuid(versionId, 'version');

    const { data: imp, error: impErr } = await supabase
      .from('self_test_imports')
      .select('*')
      .eq('version_id', vid)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (impErr || !imp || !imp.question_pdf_path) {
      throw Object.assign(
        new Error('No archived source Question Bank PDF was found for this version.'),
        { statusCode: 404 }
      );
    }

    const { data: qBlob, error: qDlErr } = await supabase.storage
      .from(STORAGE_BUCKET)
      .download(imp.question_pdf_path);
    if (qDlErr || !qBlob) {
      throw Object.assign(
        new Error(`Could not download source Question Bank PDF from storage: ${qDlErr?.message || 'Not found'}`),
        { statusCode: 500 }
      );
    }
    const qBuf = Buffer.from(await qBlob.arrayBuffer());

    let aBuf: Buffer | undefined;
    if (imp.answer_pdf_path) {
      const { data: aBlob } = await supabase.storage
        .from(STORAGE_BUCKET)
        .download(imp.answer_pdf_path);
      if (aBlob) {
        aBuf = Buffer.from(await aBlob.arrayBuffer());
      }
    }

    // Reprocess into a NEW immutable draft version (never overwrites existing/published versions!)
    return this.uploadAndProcessImport({
      selfTestId: imp.self_test_id,
      questionPdfName: imp.question_pdf_name,
      questionPdfBuffer: qBuf,
      answerPdfName: imp.answer_pdf_name || undefined,
      answerPdfBuffer: aBuf,
      notes: `Reprocessed from ${imp.question_pdf_name} (Hybrid Hindi Engine)`,
      forceReimport: true,
      adminUserId,
    });
  }

  static async listVersions(selfTestId: string) {
    assertConfigured();
    const id = assertUuid(selfTestId, 'self test');
    const { data, error } = await supabase
      .from('self_test_question_bank_versions')
      .select('*')
      .eq('self_test_id', id)
      .order('version_number', { ascending: false });
    if (error) throw new Error(error.message);
    return data || [];
  }

  static async listImports(selfTestId: string) {
    assertConfigured();
    const id = assertUuid(selfTestId, 'self test');
    const { data, error } = await supabase
      .from('self_test_imports')
      .select('*')
      .eq('self_test_id', id)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return data || [];
  }

  static async listQuestions(
    versionId: string,
    filters: { status?: string; onlyFlagged?: boolean } = {}
  ) {
    assertConfigured();
    const vid = assertUuid(versionId, 'version');
    let query = supabase
      .from('self_test_questions')
      .select('*')
      .eq('version_id', vid)
      .eq('is_active', true)
      .order('source_question_no', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true });

    if (filters.status && filters.status !== 'all') {
      query = query.eq('verification_status', filters.status);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    let list = data || [];
    if (filters.onlyFlagged) {
      list = list.filter((q: any) => Array.isArray(q.validation_flags) && q.validation_flags.length > 0);
    }
    return list;
  }

  static async updateQuestion(
    questionId: string,
    updates: {
      questionText?: string;
      optionA?: string;
      optionB?: string;
      optionC?: string;
      optionD?: string;
      correctOption?: McqOption | null;
      explanation?: string | null;
      imageUrl?: string | null;
      verificationStatus?: QuestionVerificationStatus;
      isActive?: boolean;
    },
    adminUserId?: string
  ) {
    assertConfigured();
    const qid = assertUuid(questionId, 'question');

    const { data: existing, error: fetchErr } = await supabase
      .from('self_test_questions')
      .select('*')
      .eq('id', qid)
      .single();

    if (fetchErr || !existing) {
      throw Object.assign(new Error('Question not found.'), { statusCode: 404 });
    }

    // Check if parent version is already published/archived — protect historical integrity
    const { data: version } = await supabase
      .from('self_test_question_bank_versions')
      .select('status')
      .eq('id', existing.version_id)
      .single();

    if (version && (version.status === 'published' || version.status === 'archived')) {
      throw Object.assign(
        new Error(
          'Published or archived Question Bank versions are immutable. Upload a new draft version to make changes.'
        ),
        { statusCode: 409 }
      );
    }

    const nextText = updates.questionText !== undefined ? updates.questionText.trim() : existing.question_text;
    const nextA = updates.optionA !== undefined ? updates.optionA.trim() : existing.option_a;
    const nextB = updates.optionB !== undefined ? updates.optionB.trim() : existing.option_b;
    const nextC = updates.optionC !== undefined ? updates.optionC.trim() : existing.option_c;
    const nextD = updates.optionD !== undefined ? updates.optionD.trim() : existing.option_d;
    const nextCorrect: McqOption | null =
      updates.correctOption !== undefined ? updates.correctOption : existing.correct_option;

    const flags = validateQuestionFields({
      questionText: nextText,
      optionA: nextA,
      optionB: nextB,
      optionC: nextC,
      optionD: nextD,
      correctOption: nextCorrect,
    });

    if (updates.verificationStatus === 'verified' && flags.length > 0) {
      throw Object.assign(
        new Error(
          `Cannot verify incomplete question. Fix missing fields first: ${flags.join(', ')}.`
        ),
        { statusCode: 400 }
      );
    }

    const payload: Record<string, any> = {
      question_text: nextText,
      option_a: nextA,
      option_b: nextB,
      option_c: nextC,
      option_d: nextD,
      correct_option: nextCorrect,
      validation_flags: flags,
      content_hash: normalizeQuestionHash(nextText),
    };
    if (updates.explanation !== undefined) payload.explanation = updates.explanation?.trim() || null;
    if (updates.imageUrl !== undefined) {
      const rawUrl = updates.imageUrl?.trim() || '';
      if (!rawUrl) {
        payload.image_url = null;
      } else if (rawUrl.startsWith('/') && !rawUrl.startsWith('//') && !rawUrl.startsWith('/\\')) {
        payload.image_url = rawUrl;
      } else {
        let parsedImgUrl: URL;
        try {
          parsedImgUrl = new URL(rawUrl);
        } catch {
          throw Object.assign(new Error('Invalid diagram image URL format.'), { statusCode: 400 });
        }
        if (parsedImgUrl.protocol !== 'https:') {
          throw Object.assign(
            new Error('Diagram image URL must use https:// or a safe relative path.'),
            { statusCode: 400 }
          );
        }
        payload.image_url = parsedImgUrl.toString();
      }
    }
    if (updates.isActive !== undefined) payload.is_active = Boolean(updates.isActive);
    if (updates.verificationStatus !== undefined) {
      payload.verification_status = updates.verificationStatus;
      if (updates.verificationStatus === 'verified') {
        payload.verified_by = UUID_REGEX.test(adminUserId || '') ? adminUserId : null;
        payload.verified_at = new Date().toISOString();
      }
    }

    const { data: updated, error: updErr } = await supabase
      .from('self_test_questions')
      .update(payload)
      .eq('id', qid)
      .select()
      .single();

    if (updErr) throw new Error(updErr.message);

    const versionStats = await this.recomputeVersionAndTestStats(existing.version_id);
    return { question: updated, versionStats };
  }

  static async bulkVerifyQuestions(
    versionId: string,
    questionIds: string[],
    status: QuestionVerificationStatus,
    adminUserId?: string
  ) {
    assertConfigured();
    const vid = assertUuid(versionId, 'version');

    const { data: version } = await supabase
      .from('self_test_question_bank_versions')
      .select('status')
      .eq('id', vid)
      .single();

    if (version && (version.status === 'published' || version.status === 'archived')) {
      throw Object.assign(
        new Error('Published or archived Question Bank versions cannot be modified.'),
        { statusCode: 409 }
      );
    }

    let query = supabase
      .from('self_test_questions')
      .select('*')
      .eq('version_id', vid)
      .eq('is_active', true);

    if (Array.isArray(questionIds) && questionIds.length > 0) {
      query = query.in('id', questionIds.map((q) => assertUuid(q, 'question')));
    }

    const { data: rows, error } = await query;
    if (error) throw new Error(error.message);

    const safeAdminId = UUID_REGEX.test(adminUserId || '') ? adminUserId : null;
    const validIds: string[] = [];
    const skipped: Array<{ id: string; sourceQuestionNo: number | null; flags: string[] }> = [];

    for (const q of rows || []) {
      if (status === 'verified') {
        const flags = validateQuestionFields({
          questionText: q.question_text,
          optionA: q.option_a,
          optionB: q.option_b,
          optionC: q.option_c,
          optionD: q.option_d,
          correctOption: q.correct_option,
        });
        if (flags.length > 0) {
          skipped.push({ id: q.id, sourceQuestionNo: q.source_question_no, flags });
          continue;
        }
      }
      validIds.push(q.id);
    }

    if (validIds.length > 0) {
      const updatePayload: Record<string, any> = { verification_status: status };
      if (status === 'verified') {
        updatePayload.verified_by = safeAdminId;
        updatePayload.verified_at = new Date().toISOString();
      }
      const { error: updErr } = await supabase
        .from('self_test_questions')
        .update(updatePayload)
        .in('id', validIds);
      if (updErr) throw new Error(updErr.message);
    }

    const versionStats = await this.recomputeVersionAndTestStats(vid);
    return {
      updatedCount: validIds.length,
      skipped,
      versionStats,
    };
  }

  static async publishVersion(selfTestId: string, versionId: string, adminUserId?: string) {
    assertConfigured();
    const tid = assertUuid(selfTestId, 'self test');
    const vid = assertUuid(versionId, 'version');

    const { data: version, error: vErr } = await supabase
      .from('self_test_question_bank_versions')
      .select('*')
      .eq('id', vid)
      .eq('self_test_id', tid)
      .single();

    if (vErr || !version) {
      throw Object.assign(new Error('Question Bank version not found for this test.'), {
        statusCode: 404,
      });
    }

    // Re-validate verified question count strictly before publishing!
    const { data: verifiedRows, error: qErr } = await supabase
      .from('self_test_questions')
      .select('id, question_text, option_a, option_b, option_c, option_d, correct_option')
      .eq('version_id', vid)
      .eq('is_active', true)
      .eq('verification_status', 'verified');

    if (qErr) throw new Error(qErr.message);

    const validVerified = (verifiedRows || []).filter(
      (q) =>
        validateQuestionFields({
          questionText: q.question_text,
          optionA: q.option_a,
          optionB: q.option_b,
          optionC: q.option_c,
          optionD: q.option_d,
          correctOption: q.correct_option,
        }).length === 0
    );

    if (validVerified.length < TEST_QUESTION_COUNT) {
      throw Object.assign(
        new Error(
          `Cannot publish: at least ${TEST_QUESTION_COUNT} valid and verified questions are required (currently ${validVerified.length}).`
        ),
        { statusCode: 400 }
      );
    }

    const now = new Date().toISOString();
    const safeAdminId = UUID_REGEX.test(adminUserId || '') ? adminUserId : null;

    // Archive previously published version (immutable — historical attempts keep referencing it!)
    await supabase
      .from('self_test_question_bank_versions')
      .update({ status: 'archived' })
      .eq('self_test_id', tid)
      .eq('status', 'published')
      .neq('id', vid);

    await supabase
      .from('self_test_question_bank_versions')
      .update({
        status: 'published',
        published_at: now,
        verified_questions: validVerified.length,
      })
      .eq('id', vid);

    const { data: publishedTest, error: pubErr } = await supabase
      .from('self_tests')
      .update({
        is_published: true,
        published_version_id: vid,
        status: 'published',
        published_at: now,
        published_by: safeAdminId,
      })
      .eq('id', tid)
      .select()
      .single();

    if (pubErr) throw new Error(pubErr.message);
    return { test: publishedTest, validVerifiedCount: validVerified.length };
  }

  static async unpublishTest(selfTestId: string) {
    assertConfigured();
    const tid = assertUuid(selfTestId, 'self test');
    const { data, error } = await supabase
      .from('self_tests')
      .update({ is_published: false, status: 'unpublished' })
      .eq('id', tid)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  static async getAdminAnalytics() {
    assertConfigured();
    const [overview, attemptsRes] = await Promise.all([
      this.getChapterTestOverview(),
      supabase
        .from('self_test_attempts')
        .select('self_test_id, score, total_marks, correct_count, attempted_count, status')
        .eq('status', 'submitted'),
    ]);

    const attempts = attemptsRes.data || [];
    const totalAttempts = attempts.length;
    const avgScore =
      totalAttempts > 0
        ? Math.round((attempts.reduce((s, a) => s + Number(a.score || 0), 0) / totalAttempts) * 100) / 100
        : 0;
    const highestScore =
      totalAttempts > 0 ? Math.max(...attempts.map((a) => Number(a.score || 0))) : 0;

    return {
      totalChapters: overview.length,
      publishedTests: overview.filter((c) => c.isPublished).length,
      readyToPublish: overview.filter((c) => c.questionBankStatus === 'ready_to_publish').length,
      verificationRequired: overview.filter((c) => c.questionBankStatus === 'verification_required').length,
      pendingQuestionBanks: overview.filter((c) => c.questionBankStatus === 'question_bank_pending').length,
      totalCompletedAttempts: totalAttempts,
      averageScore: avgScore,
      highestScore,
      chapters: overview,
    };
  }

  // ==========================================================================
  // STUDENT: SUBJECTS, CHAPTERS, TEST ENGINE, RESULTS & PERFORMANCE
  // ==========================================================================

  static async getStudentCatalog(userId: string) {
    const student = await this.resolveStudentContext(userId);
    if (!student.classId) {
      return {
        student: {
          name: student.fullName,
          admissionNumber: student.admissionNumber,
          className: null,
          sectionName: null,
        },
        subjects: [],
      };
    }

    const { data: links, error: linkErr } = await supabase
      .from('self_test_class_subjects')
      .select('subject_id, sort_order, self_test_subjects(id, name, code, description, is_active)')
      .in('class_id', await this.resolveClassGroupIds(student.classId))
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (linkErr) this.handleSchemaError(linkErr);

    const activeSubjects = (links || [])
      .map((l: any) => {
        const sub = Array.isArray(l.self_test_subjects)
          ? l.self_test_subjects[0]
          : l.self_test_subjects;
        return sub && sub.is_active ? { ...sub, classSortOrder: l.sort_order } : null;
      })
      .filter(Boolean) as any[];

    if (activeSubjects.length === 0) {
      return {
        student: {
          name: student.fullName,
          admissionNumber: student.admissionNumber,
          className: student.className,
          sectionName: student.sectionName,
        },
        subjects: [],
      };
    }

    const subjectIds = activeSubjects.map((s) => s.id);
    const studentClassGroupIds = await this.resolveClassGroupIds(student.classId);
    const { data: chapters, error: chErr } = await supabase
      .from('self_test_chapters')
      .select('*')
      .in('class_id', studentClassGroupIds)
      .in('subject_id', subjectIds)
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (chErr) throw new Error(chErr.message);

    const chapterIds = (chapters || []).map((c: any) => c.id);
    const { data: tests } =
      chapterIds.length > 0
        ? await supabase
            .from('self_tests')
            .select('id, chapter_id, title, total_questions, total_marks, marks_per_question, negative_marking, instructions, status, is_published, published_version_id')
            .in('chapter_id', chapterIds)
        : { data: [] };

    const testByChapter = new Map<string, any>();
    for (const t of tests || []) testByChapter.set(t.chapter_id, t);

    const testIds = (tests || []).map((t: any) => t.id);
    const { data: myAttempts } =
      testIds.length > 0
        ? await supabase
            .from('self_test_attempts')
            .select('id, self_test_id, status, score, total_marks, percentage, attempt_number, submitted_at')
            .eq('student_id', student.studentId)
            .in('self_test_id', testIds)
            .order('started_at', { ascending: false })
        : { data: [] };

    const attemptsByTest = new Map<string, any[]>();
    for (const a of myAttempts || []) {
      const list = attemptsByTest.get(a.self_test_id) || [];
      list.push(a);
      attemptsByTest.set(a.self_test_id, list);
    }

    const subjectsWithChapters = activeSubjects.map((sub) => {
      const subChapters = (chapters || [])
        .filter((c: any) => c.subject_id === sub.id)
        .map((c: any) => {
          const test = testByChapter.get(c.id);
          const allAtt = test ? attemptsByTest.get(test.id) || [] : [];
          const completed = allAtt
            .filter((a) => a.status === 'submitted')
            .sort((a, b) => String(b.submitted_at || '').localeCompare(String(a.submitted_at || '')));
          const activeAttempt = allAtt.find((a) => a.status === 'in_progress') || null;
          const isAvailable = Boolean(test?.is_published && test?.published_version_id);

          return {
            chapterId: c.id,
            chapterName: c.name,
            description: c.description,
            selfTestId: test?.id || null,
            title: test?.title || `${c.name} — Self Test`,
            totalQuestions: TEST_QUESTION_COUNT,
            totalMarks: TEST_QUESTION_COUNT,
            marksPerQuestion: MARKS_PER_QUESTION,
            negativeMarking: false,
            instructions: test?.instructions || null,
            isAvailable,
            statusLabel: isAvailable ? 'Published' : 'Coming Soon',
            completedAttempts: completed.length,
            latestScore: completed.length > 0 ? Number(completed[0].score) : null,
            highestScore:
              completed.length > 0
                ? Math.max(...completed.map((a) => Number(a.score)))
                : null,
            inProgressAttemptId: activeAttempt?.id || null,
          };
        });

      return {
        subjectId: sub.id,
        name: sub.name,
        code: sub.code,
        description: sub.description,
        publishedCount: subChapters.filter((ch: any) => ch.isAvailable).length,
        totalChapters: subChapters.length,
        chapters: subChapters,
      };
    });

    return {
      student: {
        name: student.fullName,
        admissionNumber: student.admissionNumber,
        className: student.className,
        sectionName: student.sectionName,
      },
      subjects: subjectsWithChapters,
    };
  }

  static async startOrResumeAttempt(userId: string, chapterId: string) {
    const student = await this.resolveStudentContext(userId);
    const cid = assertUuid(chapterId, 'chapter');

    // Verify chapter belongs to student's own class!
    const { data: chapter, error: chErr } = await supabase
      .from('self_test_chapters')
      .select('id, name, class_id, subject_id, is_active')
      .eq('id', cid)
      .maybeSingle();

    if (chErr || !chapter || !chapter.is_active) {
      throw Object.assign(new Error('Chapter not found or currently unavailable.'), { statusCode: 404 });
    }
    const studentClassGroupIds = student.classId ? await this.resolveClassGroupIds(student.classId) : [];
    if (!student.classId || !studentClassGroupIds.includes(chapter.class_id)) {
      throw Object.assign(new Error('Forbidden. This chapter does not belong to your class.'), {
        statusCode: 403,
      });
    }

    const { data: selfTest, error: stErr } = await supabase
      .from('self_tests')
      .select('*')
      .eq('chapter_id', cid)
      .maybeSingle();

    if (stErr || !selfTest || !selfTest.is_published || !selfTest.published_version_id) {
      throw Object.assign(
        new Error('This chapter Self Test is not published yet.'),
        { statusCode: 400 }
      );
    }

    // 1. Resume existing in-progress attempt (never duplicate on refresh!)
    const { data: activeAttempt } = await supabase
      .from('self_test_attempts')
      .select('*')
      .eq('student_id', student.studentId)
      .eq('self_test_id', selfTest.id)
      .eq('status', 'in_progress')
      .maybeSingle();

    if (activeAttempt) {
      return { attempt: activeAttempt, resumed: true };
    }

    // 2. Fetch published verified question bank
    const { data: verifiedQuestions, error: qErr } = await supabase
      .from('self_test_questions')
      .select('id, self_test_id, version_id, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, image_url')
      .eq('version_id', selfTest.published_version_id)
      .eq('is_active', true)
      .eq('verification_status', 'verified');

    if (qErr) throw new Error(qErr.message);

    const validPool = (verifiedQuestions || []).filter(
      (q: any) =>
        q.correct_option &&
        ['A', 'B', 'C', 'D'].includes(q.correct_option) &&
        q.question_text?.trim() &&
        q.option_a?.trim() &&
        q.option_b?.trim() &&
        q.option_c?.trim() &&
        q.option_d?.trim()
    ) as SelfTestQuestionSelectionItem[];

    if (validPool.length < TEST_QUESTION_COUNT) {
      throw Object.assign(
        new Error(
          `Not enough verified questions available to start this test (need ${TEST_QUESTION_COUNT}).`
        ),
        { statusCode: 400 }
      );
    }

    // 3. Fetch student's OWN question history for this chapter & version
    const { data: historyRows } = await supabase
      .from('self_test_student_question_history')
      .select('question_id, times_seen, last_seen_at')
      .eq('student_id', student.studentId)
      .eq('chapter_id', cid)
      .eq('version_id', selfTest.published_version_id);

    const selected = selectQuestionsForAttempt(
      validPool,
      (historyRows || []) as QuestionHistoryRow[],
      TEST_QUESTION_COUNT
    );

    // 4. Compute next attempt number
    const { data: prevAttempt } = await supabase
      .from('self_test_attempts')
      .select('attempt_number')
      .eq('student_id', student.studentId)
      .eq('self_test_id', selfTest.id)
      .order('attempt_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextAttemptNumber = prevAttempt ? prevAttempt.attempt_number + 1 : 1;

    // 5. Insert new in-progress attempt (handle concurrent duplicate race safely)
    const { data: newAttempt, error: attErr } = await supabase
      .from('self_test_attempts')
      .insert({
        student_id: student.studentId,
        self_test_id: selfTest.id,
        chapter_id: cid,
        version_id: selfTest.published_version_id,
        attempt_number: nextAttemptNumber,
        status: 'in_progress',
        total_questions: selected.length,
        unanswered_count: selected.length,
        total_marks: selected.length * MARKS_PER_QUESTION,
      })
      .select()
      .single();

    if (attErr) {
      if (attErr.code === '23505') {
        const { data: retryActive } = await supabase
          .from('self_test_attempts')
          .select('*')
          .eq('student_id', student.studentId)
          .eq('self_test_id', selfTest.id)
          .eq('status', 'in_progress')
          .maybeSingle();
        if (retryActive) return { attempt: retryActive, resumed: true };
      }
      throw new Error(`Failed to start test attempt: ${attErr.message}`);
    }

    // 6. Store immutable question snapshots for this attempt
    const snapshotRows = selected.map((q, idx) => ({
      attempt_id: newAttempt.id,
      question_id: q.id,
      question_order: idx + 1,
      question_text_snapshot: q.question_text,
      option_a_snapshot: q.option_a,
      option_b_snapshot: q.option_b,
      option_c_snapshot: q.option_c,
      option_d_snapshot: q.option_d,
      correct_option_snapshot: q.correct_option,
      explanation_snapshot: q.explanation || null,
      image_url_snapshot: q.image_url || null,
    }));

    const { error: snapErr } = await supabase
      .from('self_test_attempt_questions')
      .insert(snapshotRows);

    if (snapErr) {
      await supabase.from('self_test_attempts').delete().eq('id', newAttempt.id);
      throw new Error(`Failed to snapshot test questions: ${snapErr.message}`);
    }

    return { attempt: newAttempt, resumed: false };
  }

  /**
   * Fetches questions for an attempt WITHOUT ever exposing correct answers or
   * explanations while the attempt is in progress!
   */
  static async getAttemptQuestions(userId: string, attemptId: string) {
    const student = await this.resolveStudentContext(userId);
    const aid = assertUuid(attemptId, 'attempt');

    const { data: attempt, error: aErr } = await supabase
      .from('self_test_attempts')
      .select('id, student_id, self_test_id, chapter_id, version_id, attempt_number, status, total_questions, total_marks, started_at, submitted_at, self_test_chapters(name, self_test_subjects(name))')
      .eq('id', aid)
      .maybeSingle();

    if (aErr || !attempt) {
      throw Object.assign(new Error('Test attempt not found.'), { statusCode: 404 });
    }
    if (attempt.student_id !== student.studentId) {
      throw Object.assign(new Error('Forbidden. You cannot access another student attempt.'), {
        statusCode: 403,
      });
    }

    // STRICTLY exclude correct_option_snapshot and explanation_snapshot from SELECT!
    const { data: snapRows, error: sErr } = await supabase
      .from('self_test_attempt_questions')
      .select('id, question_order, question_text_snapshot, option_a_snapshot, option_b_snapshot, option_c_snapshot, option_d_snapshot, image_url_snapshot')
      .eq('attempt_id', aid)
      .order('question_order', { ascending: true });

    if (sErr) throw new Error(sErr.message);

    const { data: answers, error: ansErr } = await supabase
      .from('self_test_attempt_answers')
      .select('attempt_question_id, selected_option, is_visited, is_marked_for_review')
      .eq('attempt_id', aid);

    if (ansErr) throw new Error(ansErr.message);

    const answerMap = new Map<string, any>();
    for (const ans of answers || []) {
      answerMap.set(ans.attempt_question_id, ans);
    }

    const chObj = Array.isArray(attempt.self_test_chapters)
      ? attempt.self_test_chapters[0]
      : (attempt.self_test_chapters as any);
    const subObj = Array.isArray(chObj?.self_test_subjects)
      ? chObj.self_test_subjects[0]
      : chObj?.self_test_subjects;

    return {
      attempt: {
        id: attempt.id,
        attemptNumber: attempt.attempt_number,
        status: attempt.status,
        totalQuestions: attempt.total_questions,
        totalMarks: Number(attempt.total_marks),
        startedAt: attempt.started_at,
        submittedAt: attempt.submitted_at,
        chapterId: attempt.chapter_id,
        chapterName: chObj?.name || '',
        subjectName: subObj?.name || '',
      },
      questions: (snapRows || []).map((q: any) => {
        const saved = answerMap.get(q.id);
        return {
          attemptQuestionId: q.id,
          questionOrder: q.question_order,
          questionText: q.question_text_snapshot,
          options: {
            A: q.option_a_snapshot,
            B: q.option_b_snapshot,
            C: q.option_c_snapshot,
            D: q.option_d_snapshot,
          },
          imageUrl: q.image_url_snapshot || null,
          selectedOption: saved?.selected_option || null,
          isVisited: Boolean(saved?.is_visited),
          isMarkedForReview: Boolean(saved?.is_marked_for_review),
        };
      }),
    };
  }

  static async saveAttemptAnswer(
    userId: string,
    attemptId: string,
    input: {
      attemptQuestionId: string;
      selectedOption?: McqOption | null;
      isVisited?: boolean;
      isMarkedForReview?: boolean;
    }
  ) {
    const student = await this.resolveStudentContext(userId);
    const aid = assertUuid(attemptId, 'attempt');
    const aqid = assertUuid(input.attemptQuestionId, 'attempt question');

    const { data: attempt } = await supabase
      .from('self_test_attempts')
      .select('id, student_id, status')
      .eq('id', aid)
      .maybeSingle();

    if (!attempt) {
      throw Object.assign(new Error('Test attempt not found.'), { statusCode: 404 });
    }
    if (attempt.student_id !== student.studentId) {
      throw Object.assign(new Error('Forbidden. You cannot modify another student attempt.'), {
        statusCode: 403,
      });
    }
    if (attempt.status === 'submitted') {
      throw Object.assign(new Error('This test attempt has already been submitted and is locked.'), {
        statusCode: 409,
      });
    }

    if (
      input.selectedOption !== undefined &&
      input.selectedOption !== null &&
      !['A', 'B', 'C', 'D'].includes(input.selectedOption)
    ) {
      throw Object.assign(new Error('Selected option must be A, B, C, D, or null.'), {
        statusCode: 400,
      });
    }

    // Verify question belongs to this attempt
    const { data: snap } = await supabase
      .from('self_test_attempt_questions')
      .select('id')
      .eq('id', aqid)
      .eq('attempt_id', aid)
      .maybeSingle();

    if (!snap) {
      throw Object.assign(new Error('Question does not belong to this attempt.'), {
        statusCode: 400,
      });
    }

    const { data: saved, error } = await supabase
      .from('self_test_attempt_answers')
      .upsert(
        {
          attempt_id: aid,
          attempt_question_id: aqid,
          selected_option: input.selectedOption ?? null,
          is_visited: input.isVisited !== undefined ? Boolean(input.isVisited) : true,
          is_marked_for_review: Boolean(input.isMarkedForReview),
          answered_at: input.selectedOption ? new Date().toISOString() : null,
        },
        { onConflict: 'attempt_id,attempt_question_id' }
      )
      .select('attempt_question_id, selected_option, is_visited, is_marked_for_review')
      .single();

    if (error) throw new Error(error.message);
    return saved;
  }

  static async submitAttempt(userId: string, attemptId: string) {
    const student = await this.resolveStudentContext(userId);
    const aid = assertUuid(attemptId, 'attempt');

    const { data: attempt } = await supabase
      .from('self_test_attempts')
      .select('*')
      .eq('id', aid)
      .maybeSingle();

    if (!attempt) {
      throw Object.assign(new Error('Test attempt not found.'), { statusCode: 404 });
    }
    if (attempt.student_id !== student.studentId) {
      throw Object.assign(new Error('Forbidden. You cannot submit another student attempt.'), {
        statusCode: 403,
      });
    }

    // Idempotent duplicate submission guard: return locked result!
    if (attempt.status === 'submitted') {
      const result = await this.getAttemptResultAndReview(userId, aid);
      return { alreadySubmitted: true, ...result };
    }

    const [snapsRes, ansRes] = await Promise.all([
      supabase
        .from('self_test_attempt_questions')
        .select('id, question_id, correct_option_snapshot')
        .eq('attempt_id', aid),
      supabase
        .from('self_test_attempt_answers')
        .select('id, attempt_question_id, selected_option')
        .eq('attempt_id', aid),
    ]);

    if (snapsRes.error) throw new Error(snapsRes.error.message);
    if (ansRes.error) throw new Error(ansRes.error.message);

    const snaps = snapsRes.data || [];
    const ansBySnap = new Map<string, any>();
    for (const a of ansRes.data || []) ansBySnap.set(a.attempt_question_id, a);

    let attemptedCount = 0;
    let correctCount = 0;
    let incorrectCount = 0;

    for (const snap of snaps) {
      const ans = ansBySnap.get(snap.id);
      const selected = ans?.selected_option || null;
      if (selected) {
        attemptedCount++;
        const isCorrect = selected === snap.correct_option_snapshot;
        if (isCorrect) correctCount++;
        else incorrectCount++;

        await supabase
          .from('self_test_attempt_answers')
          .update({ is_correct: isCorrect })
          .eq('id', ans.id);
      }
    }

    const totalQuestions = snaps.length || TEST_QUESTION_COUNT;
    const unansweredCount = Math.max(0, totalQuestions - attemptedCount);
    const score = correctCount * MARKS_PER_QUESTION;
    const totalMarks = totalQuestions * MARKS_PER_QUESTION;
    const percentage = totalMarks > 0 ? Math.round((score / totalMarks) * 10000) / 100 : 0;
    const now = new Date().toISOString();

    // Update attempt to submitted (locks answers via DB trigger!)
    const { data: lockedAttempt, error: lockErr } = await supabase
      .from('self_test_attempts')
      .update({
        status: 'submitted',
        submitted_at: now,
        total_questions: totalQuestions,
        attempted_count: attemptedCount,
        correct_count: correctCount,
        incorrect_count: incorrectCount,
        unanswered_count: unansweredCount,
        score,
        total_marks: totalMarks,
        percentage,
      })
      .eq('id', aid)
      .eq('status', 'in_progress')
      .select()
      .maybeSingle();

    if (lockErr || !lockedAttempt) {
      // Handle race where a parallel request submitted at the same instant
      const result = await this.getAttemptResultAndReview(userId, aid);
      return { alreadySubmitted: true, ...result };
    }

    // Update student-specific question history for ALL assigned questions (including unanswered!)
    const qIds = snaps.map((s: any) => s.question_id);
    const { data: existingHist } = await supabase
      .from('self_test_student_question_history')
      .select('id, question_id, times_seen')
      .eq('student_id', student.studentId)
      .eq('chapter_id', attempt.chapter_id)
      .eq('version_id', attempt.version_id)
      .in('question_id', qIds);

    const histMap = new Map<string, any>((existingHist || []).map((h: any) => [h.question_id, h]));

    for (const qId of qIds) {
      const prev = histMap.get(qId);
      if (prev) {
        await supabase
          .from('self_test_student_question_history')
          .update({
            times_seen: prev.times_seen + 1,
            last_seen_at: now,
            last_attempt_id: aid,
          })
          .eq('id', prev.id);
      } else {
        await supabase.from('self_test_student_question_history').insert({
          student_id: student.studentId,
          chapter_id: attempt.chapter_id,
          version_id: attempt.version_id,
          question_id: qId,
          times_seen: 1,
          first_seen_at: now,
          last_seen_at: now,
          last_attempt_id: aid,
        });
      }
    }

    const result = await this.getAttemptResultAndReview(userId, aid);
    return { alreadySubmitted: false, ...result };
  }

  static async getAttemptResultAndReview(userId: string, attemptId: string) {
    const student = await this.resolveStudentContext(userId);
    const aid = assertUuid(attemptId, 'attempt');

    const { data: attempt, error: aErr } = await supabase
      .from('self_test_attempts')
      .select('*, self_test_chapters(name, self_test_subjects(name))')
      .eq('id', aid)
      .maybeSingle();

    if (aErr || !attempt) {
      throw Object.assign(new Error('Test attempt not found.'), { statusCode: 404 });
    }
    if (attempt.student_id !== student.studentId) {
      throw Object.assign(new Error('Forbidden. You cannot view another student result.'), {
        statusCode: 403,
      });
    }
    if (attempt.status !== 'submitted') {
      throw Object.assign(
        new Error('Results and answer key are only available after final submission.'),
        { statusCode: 403 }
      );
    }

    const [snapsRes, ansRes] = await Promise.all([
      supabase
        .from('self_test_attempt_questions')
        .select('*')
        .eq('attempt_id', aid)
        .order('question_order', { ascending: true }),
      supabase
        .from('self_test_attempt_answers')
        .select('attempt_question_id, selected_option, is_correct, is_marked_for_review')
        .eq('attempt_id', aid),
    ]);

    if (snapsRes.error) throw new Error(snapsRes.error.message);
    const ansMap = new Map<string, any>((ansRes.data || []).map((a: any) => [a.attempt_question_id, a]));

    const chObj = Array.isArray(attempt.self_test_chapters)
      ? attempt.self_test_chapters[0]
      : (attempt.self_test_chapters as any);
    const subObj = Array.isArray(chObj?.self_test_subjects)
      ? chObj.self_test_subjects[0]
      : chObj?.self_test_subjects;

    return {
      result: {
        attemptId: attempt.id,
        attemptNumber: attempt.attempt_number,
        chapterId: attempt.chapter_id,
        chapterName: chObj?.name || '',
        subjectName: subObj?.name || '',
        totalQuestions: attempt.total_questions,
        attemptedCount: attempt.attempted_count,
        correctCount: attempt.correct_count,
        incorrectCount: attempt.incorrect_count,
        unansweredCount: attempt.unanswered_count,
        score: Number(attempt.score),
        totalMarks: Number(attempt.total_marks),
        percentage: Number(attempt.percentage),
        startedAt: attempt.started_at,
        submittedAt: attempt.submitted_at,
      },
      review: (snapsRes.data || []).map((q: any) => {
        const ans = ansMap.get(q.id);
        const selected = ans?.selected_option || null;
        return {
          questionOrder: q.question_order,
          questionText: q.question_text_snapshot,
          options: {
            A: q.option_a_snapshot,
            B: q.option_b_snapshot,
            C: q.option_c_snapshot,
            D: q.option_d_snapshot,
          },
          imageUrl: q.image_url_snapshot || null,
          selectedOption: selected,
          correctOption: q.correct_option_snapshot,
          isCorrect: selected ? selected === q.correct_option_snapshot : false,
          isUnanswered: !selected,
          explanation: q.explanation_snapshot || null,
        };
      }),
    };
  }

  static async getStudentPerformance(userId: string) {
    const student = await this.resolveStudentContext(userId);

    const { data: attempts, error } = await supabase
      .from('self_test_attempts')
      .select('id, self_test_id, chapter_id, attempt_number, total_questions, attempted_count, correct_count, incorrect_count, unanswered_count, score, total_marks, percentage, submitted_at, self_test_chapters(name, self_test_subjects(name))')
      .eq('student_id', student.studentId)
      .eq('status', 'submitted')
      .order('submitted_at', { ascending: false });

    if (error) throw new Error(error.message);

    const rows = attempts || [];
    const totalCompletedAttempts = rows.length;
    const totalCorrect = rows.reduce((s, a) => s + Number(a.correct_count || 0), 0);
    const totalAttempted = rows.reduce((s, a) => s + Number(a.attempted_count || 0), 0);
    const averageScore =
      totalCompletedAttempts > 0
        ? Math.round((rows.reduce((s, a) => s + Number(a.score || 0), 0) / totalCompletedAttempts) * 100) / 100
        : 0;
    const highestScore =
      totalCompletedAttempts > 0 ? Math.max(...rows.map((a) => Number(a.score || 0))) : 0;
    const overallAccuracy =
      totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 10000) / 100 : 0;

    // Chapter-wise aggregation
    const chapterMap = new Map<
      string,
      {
        chapterId: string;
        chapterName: string;
        subjectName: string;
        attempts: number;
        totalScore: number;
        highestScore: number;
        latestScore: number;
        latestSubmittedAt: string;
      }
    >();

    const history = rows.map((a: any) => {
      const chObj = Array.isArray(a.self_test_chapters) ? a.self_test_chapters[0] : a.self_test_chapters;
      const subObj = Array.isArray(chObj?.self_test_subjects)
        ? chObj.self_test_subjects[0]
        : chObj?.self_test_subjects;
      const chName = chObj?.name || '';
      const subName = subObj?.name || '';
      const score = Number(a.score || 0);

      const cur = chapterMap.get(a.chapter_id);
      if (!cur) {
        chapterMap.set(a.chapter_id, {
          chapterId: a.chapter_id,
          chapterName: chName,
          subjectName: subName,
          attempts: 1,
          totalScore: score,
          highestScore: score,
          latestScore: score,
          latestSubmittedAt: a.submitted_at,
        });
      } else {
        cur.attempts += 1;
        cur.totalScore += score;
        cur.highestScore = Math.max(cur.highestScore, score);
      }

      return {
        attemptId: a.id,
        chapterId: a.chapter_id,
        chapterName: chName,
        subjectName: subName,
        attemptNumber: a.attempt_number,
        score,
        totalMarks: Number(a.total_marks || TEST_QUESTION_COUNT),
        percentage: Number(a.percentage || 0),
        correctCount: a.correct_count,
        incorrectCount: a.incorrect_count,
        unansweredCount: a.unanswered_count,
        submittedAt: a.submitted_at,
      };
    });

    const chapterWisePerformance = Array.from(chapterMap.values()).map((c) => ({
      chapterId: c.chapterId,
      chapterName: c.chapterName,
      subjectName: c.subjectName,
      attempts: c.attempts,
      averageScore: Math.round((c.totalScore / c.attempts) * 100) / 100,
      highestScore: c.highestScore,
      latestScore: c.latestScore,
      latestSubmittedAt: c.latestSubmittedAt,
    }));

    return {
      totalCompletedAttempts,
      averageScore,
      highestScore,
      overallAccuracy,
      chapterWisePerformance,
      attemptHistory: history,
    };
  }
}
