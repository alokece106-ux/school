// ============================================
// JPID PUBLIC SCHOOL — Self Test Frontend Service
// ============================================

import { authenticatedFetch } from '../auth/authService';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export type SelfTestStatus =
  | 'not_configured'
  | 'question_bank_pending'
  | 'import_in_progress'
  | 'verification_required'
  | 'ready_to_publish'
  | 'published'
  | 'unpublished';

export type McqOption = 'A' | 'B' | 'C' | 'D';

export interface SelfTestClass {
  id: string;
  primaryClassId?: string;
  name: string;
  label?: string;
  grade?: number;
  numeric_order: number;
  classIds?: string[];
  streamNames?: string[];
}

export interface SelfTestSubject {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  assignedClasses: Array<{
    linkId: string;
    classId: string;
    className: string;
    numericOrder: number;
    isActive: boolean;
  }>;
}

export interface ChapterOverviewItem {
  chapterId: string;
  chapterName: string;
  chapterDescription: string | null;
  chapterSortOrder: number;
  chapterIsActive: boolean;
  classId: string;
  className: string;
  numericOrder: number;
  subjectId: string;
  subjectName: string;
  subjectCode: string | null;
  selfTestId: string | null;
  testTitle: string;
  totalQuestionsPerAttempt: number;
  totalMarks: number;
  targetBankSize: number;
  instructions: string | null;
  publicationStatus: string;
  isPublished: boolean;
  questionBankStatus: SelfTestStatus;
  latestVersionId: string | null;
  latestVersionNumber: number;
  publishedVersionId: string | null;
  publishedVersionNumber: number;
  totalImportedQuestions: number;
  verifiedQuestions: number;
  reviewRequiredQuestions: number;
  totalStudentAttempts: number;
}

export interface QuestionBankVersion {
  id: string;
  self_test_id: string;
  version_number: number;
  status: string;
  total_questions: number;
  verified_questions: number;
  review_required_questions: number;
  notes: string | null;
  published_at: string | null;
  created_at: string;
}

export interface SelfTestQuestionRow {
  id: string;
  self_test_id: string;
  version_id: string;
  source_question_no: number | null;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: McqOption | null;
  explanation: string | null;
  image_url: string | null;
  verification_status: 'needs_review' | 'verified' | 'rejected';
  validation_flags: string[];
  is_active: boolean;
}

export interface StudentCatalogResponse {
  student: {
    name: string;
    admissionNumber: string;
    className: string | null;
    sectionName: string | null;
  };
  subjects: Array<{
    subjectId: string;
    name: string;
    code: string | null;
    description: string | null;
    publishedCount: number;
    totalChapters: number;
    chapters: Array<{
      chapterId: string;
      chapterName: string;
      description: string | null;
      selfTestId: string | null;
      title: string;
      totalQuestions: number;
      totalMarks: number;
      marksPerQuestion: number;
      negativeMarking: boolean;
      instructions: string | null;
      isAvailable: boolean;
      statusLabel: string;
      completedAttempts: number;
      latestScore: number | null;
      highestScore: number | null;
      inProgressAttemptId: string | null;
    }>;
  }>;
}

export interface AttemptQuestionsResponse {
  attempt: {
    id: string;
    attemptNumber: number;
    status: 'in_progress' | 'submitted';
    totalQuestions: number;
    totalMarks: number;
    startedAt: string;
    submittedAt: string | null;
    chapterId: string;
    chapterName: string;
    subjectName: string;
  };
  questions: Array<{
    attemptQuestionId: string;
    questionOrder: number;
    questionText: string;
    options: Record<McqOption, string>;
    imageUrl: string | null;
    selectedOption: McqOption | null;
    isVisited: boolean;
    isMarkedForReview: boolean;
  }>;
}

export interface AttemptResultResponse {
  alreadySubmitted?: boolean;
  result: {
    attemptId: string;
    attemptNumber: number;
    chapterId: string;
    chapterName: string;
    subjectName: string;
    totalQuestions: number;
    attemptedCount: number;
    correctCount: number;
    incorrectCount: number;
    unansweredCount: number;
    score: number;
    totalMarks: number;
    percentage: number;
    startedAt: string;
    submittedAt: string;
  };
  review: Array<{
    questionOrder: number;
    questionText: string;
    options: Record<McqOption, string>;
    imageUrl: string | null;
    selectedOption: McqOption | null;
    correctOption: McqOption;
    isCorrect: boolean;
    isUnanswered: boolean;
    explanation: string | null;
  }>;
}

export interface StudentPerformanceResponse {
  totalCompletedAttempts: number;
  averageScore: number;
  highestScore: number;
  overallAccuracy: number;
  chapterWisePerformance: Array<{
    chapterId: string;
    chapterName: string;
    subjectName: string;
    attempts: number;
    averageScore: number;
    highestScore: number;
    latestScore: number;
    latestSubmittedAt: string;
  }>;
  attemptHistory: Array<{
    attemptId: string;
    chapterId: string;
    chapterName: string;
    subjectName: string;
    attemptNumber: number;
    score: number;
    totalMarks: number;
    percentage: number;
    correctCount: number;
    incorrectCount: number;
    unansweredCount: number;
    submittedAt: string;
  }>;
}

async function apiJson<T = any>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await authenticatedFetch(`${API_BASE_URL}/self-tests${path}`, init);
  } catch (networkErr: any) {
    const raw = String(networkErr?.message || networkErr || 'Network error');
    const isFetchFail = /failed to fetch|networkerror|load failed/i.test(raw);
    throw new Error(
      isFetchFail
        ? `Could not reach the backend server (${API_BASE_URL}). Please verify the server is running, CORS allows this origin, the file size is within 15 MB per PDF, and your connection is stable.`
        : raw
    );
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.success === false) {
    throw new Error(body.message || `Request failed (HTTP ${res.status})`);
  }
  return body.data as T;
}

export const SelfTestApi = {
  // ---- Admin ----
  listClasses: () => apiJson<SelfTestClass[]>('/admin/classes'),
  listSubjectsForClass: (classIdOrGrade: string) =>
    apiJson<Array<{ id: string; name: string; code: string | null; description: string | null; is_active: boolean }>>(
      `/admin/classes/${encodeURIComponent(classIdOrGrade)}/subjects`
    ),
  listChaptersForClassAndSubject: (classIdOrGrade: string, subjectId: string) =>
    apiJson<ChapterOverviewItem[]>(
      `/admin/classes/${encodeURIComponent(classIdOrGrade)}/subjects/${encodeURIComponent(subjectId)}/chapters`
    ),
  listSubjects: () => apiJson<SelfTestSubject[]>('/admin/subjects'),
  createSubject: (payload: {
    name: string;
    code?: string;
    description?: string;
    classIds?: string[];
  }) =>
    apiJson('/admin/subjects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSubject: (
    subjectId: string,
    payload: {
      name?: string;
      code?: string;
      description?: string;
      isActive?: boolean;
      classIds?: string[];
    }
  ) =>
    apiJson(`/admin/subjects/${subjectId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getOverview: (filters?: { classId?: string; subjectId?: string }) => {
    const p = new URLSearchParams();
    if (filters?.classId) p.set('classId', filters.classId);
    if (filters?.subjectId) p.set('subjectId', filters.subjectId);
    const qs = p.toString();
    return apiJson<ChapterOverviewItem[]>(`/admin/overview${qs ? `?${qs}` : ''}`);
  },
  getAdminAnalytics: () => apiJson<any>('/admin/analytics'),

  createChapter: (payload: { classId: string; subjectId: string; name: string; description?: string }) =>
    apiJson('/admin/chapters', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateChapter: (
    chapterId: string,
    payload: { name?: string; description?: string; isActive?: boolean; sortOrder?: number }
  ) =>
    apiJson(`/admin/chapters/${chapterId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  reorderChapters: (orders: Array<{ chapterId: string; sortOrder: number }>) =>
    apiJson('/admin/chapters/reorder', {
      method: 'PUT',
      body: JSON.stringify({ orders }),
    }),
  deleteChapter: (chapterId: string) =>
    apiJson(`/admin/chapters/${chapterId}`, { method: 'DELETE' }),

  listVersions: (selfTestId: string) =>
    apiJson<QuestionBankVersion[]>(`/admin/tests/${selfTestId}/versions`),
  reprocessVersion: (versionId: string) =>
    apiJson<any>(`/admin/versions/${versionId}/reprocess`, {
      method: 'POST',
    }),
  listImports: (selfTestId: string) => apiJson<any[]>(`/admin/tests/${selfTestId}/imports`),
  uploadImport: (
    selfTestId: string,
    payload: {
      questionPdf: File;
      answerPdf?: File | null;
      classId?: string;
      subjectId?: string;
      chapterId?: string;
      notes?: string;
      forceReimport?: boolean;
    }
  ) => {
    const formData = new FormData();
    formData.append('questionPdf', payload.questionPdf, payload.questionPdf.name);
    if (payload.answerPdf) {
      formData.append('answerPdf', payload.answerPdf, payload.answerPdf.name);
    }
    if (payload.classId) formData.append('classId', payload.classId);
    if (payload.subjectId) formData.append('subjectId', payload.subjectId);
    if (payload.chapterId) formData.append('chapterId', payload.chapterId);
    if (payload.notes) formData.append('notes', payload.notes);
    if (payload.forceReimport) formData.append('forceReimport', 'true');

    // Do NOT set Content-Type header; authenticatedFetch preserves FormData multipart boundary
    return apiJson<any>(`/admin/tests/${selfTestId}/imports`, {
      method: 'POST',
      body: formData,
    });
  },
  listQuestions: (versionId: string, params?: { status?: string; onlyFlagged?: boolean }) => {
    const p = new URLSearchParams();
    if (params?.status && params.status !== 'all') p.set('status', params.status);
    if (params?.onlyFlagged) p.set('onlyFlagged', 'true');
    const qs = p.toString();
    return apiJson<SelfTestQuestionRow[]>(`/admin/versions/${versionId}/questions${qs ? `?${qs}` : ''}`);
  },
  updateQuestion: (
    questionId: string,
    payload: {
      questionText?: string;
      optionA?: string;
      optionB?: string;
      optionC?: string;
      optionD?: string;
      correctOption?: McqOption | null;
      explanation?: string | null;
      imageUrl?: string | null;
      verificationStatus?: 'needs_review' | 'verified' | 'rejected';
      isActive?: boolean;
    }
  ) =>
    apiJson(`/admin/questions/${questionId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  bulkVerifyQuestions: (
    versionId: string,
    payload: { questionIds?: string[]; status: 'verified' | 'rejected' }
  ) =>
    apiJson<any>(`/admin/versions/${versionId}/questions/verify`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  publishVersion: (selfTestId: string, versionId: string) =>
    apiJson(`/admin/tests/${selfTestId}/versions/${versionId}/publish`, {
      method: 'POST',
    }),
  unpublishTest: (selfTestId: string) =>
    apiJson(`/admin/tests/${selfTestId}/unpublish`, { method: 'POST' }),

  // ---- Student ----
  getStudentCatalog: () => apiJson<StudentCatalogResponse>('/student/catalog'),
  getStudentPerformance: () => apiJson<StudentPerformanceResponse>('/student/performance'),
  startOrResumeAttempt: (chapterId: string) =>
    apiJson<{ attempt: any; resumed: boolean }>(`/student/chapters/${chapterId}/start`, {
      method: 'POST',
    }),
  getAttemptQuestions: (attemptId: string) =>
    apiJson<AttemptQuestionsResponse>(`/student/attempts/${attemptId}`),
  saveAnswer: (
    attemptId: string,
    payload: {
      attemptQuestionId: string;
      selectedOption?: McqOption | null;
      isVisited?: boolean;
      isMarkedForReview?: boolean;
    }
  ) =>
    apiJson(`/student/attempts/${attemptId}/answer`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  submitAttempt: (attemptId: string) =>
    apiJson<AttemptResultResponse>(`/student/attempts/${attemptId}/submit`, {
      method: 'POST',
    }),
  getAttemptResult: (attemptId: string) =>
    apiJson<AttemptResultResponse>(`/student/attempts/${attemptId}/result`),
};

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read PDF file.'));
    reader.readAsDataURL(file);
  });
}
