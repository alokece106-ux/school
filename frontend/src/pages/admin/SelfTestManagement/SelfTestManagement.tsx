// ============================================
// JPID PUBLIC SCHOOL — Admin Self Test Management
// ============================================

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  BookOpen,
  Layers,
  Upload,
  BarChart3,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Edit3,
  Trash2,
  ArrowUp,
  ArrowDown,
  Globe,
  EyeOff,
  FileUp,
  X,
  ClipboardList,
} from 'lucide-react';
import {
  SelfTestApi,
  type SelfTestClass,
  type SelfTestSubject,
  type ChapterOverviewItem,
  type QuestionBankVersion,
  type SelfTestQuestionRow,
  type McqOption,
  type SelfTestStatus,
} from '../../../services/selfTests/selfTestService';
import './SelfTestManagement.css';

type AdminSubTab = 'overview' | 'subjects' | 'chapters' | 'import' | 'analytics';

const STATUS_LABELS: Record<SelfTestStatus, { label: string; cls: string }> = {
  not_configured: { label: 'Not Configured', cls: 'st-badge--muted' },
  question_bank_pending: { label: 'Question Bank Pending', cls: 'st-badge--muted' },
  import_in_progress: { label: 'Import In Progress', cls: 'st-badge--warn' },
  verification_required: { label: 'Verification Required', cls: 'st-badge--warn' },
  ready_to_publish: { label: 'Ready to Publish', cls: 'st-badge--ready' },
  published: { label: 'Published', cls: 'st-badge--published' },
  unpublished: { label: 'Unpublished', cls: 'st-badge--danger' },
};

export function SelfTestManagement() {
  const [subTab, setSubTab] = useState<AdminSubTab>('overview');
  const [classes, setClasses] = useState<SelfTestClass[]>([]);
  const [subjects, setSubjects] = useState<SelfTestSubject[]>([]);
  const [overview, setOverview] = useState<ChapterOverviewItem[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters
  const [filterClassId, setFilterClassId] = useState('');
  const [filterSubjectId, setFilterSubjectId] = useState('');

  // Subject form state
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [subjectName, setSubjectName] = useState('');
  const [subjectCode, setSubjectCode] = useState('');
  const [subjectDesc, setSubjectDesc] = useState('');
  const [subjectClassIds, setSubjectClassIds] = useState<string[]>([]);
  const [savingSubject, setSavingSubject] = useState(false);

  // Chapter form state
  const [chClassId, setChClassId] = useState('');
  const [chSubjectId, setChSubjectId] = useState('');
  const [chName, setChName] = useState('');
  const [chDesc, setChDesc] = useState('');
  const [savingChapter, setSavingChapter] = useState(false);

  // PDF Import & Review state (strict cascading Class -> Subject -> Chapter)
  const [impClassId, setImpClassId] = useState('');
  const [impSubjectId, setImpSubjectId] = useState('');
  const [impChapterId, setImpChapterId] = useState('');
  const [impSubjects, setImpSubjects] = useState<Array<{ id: string; name: string; code: string | null; description: string | null; is_active: boolean }>>([]);
  const [impSubjectsLoading, setImpSubjectsLoading] = useState(false);
  const [impSubjectsError, setImpSubjectsError] = useState<string | null>(null);
  const [impChapters, setImpChapters] = useState<ChapterOverviewItem[]>([]);
  const [impChaptersLoading, setImpChaptersLoading] = useState(false);
  const [impChaptersError, setImpChaptersError] = useState<string | null>(null);
  const subjectsReqIdRef = useRef(0);
  const chaptersReqIdRef = useRef(0);
  const [qPdfFile, setQPdfFile] = useState<File | null>(null);
  const [aPdfFile, setAPdfFile] = useState<File | null>(null);
  const [impNotes, setImpNotes] = useState('');
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadStage, setUploadStage] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const uploadingRef = useRef(false);
  const qFileInputRef = useRef<HTMLInputElement | null>(null);
  const aFileInputRef = useRef<HTMLInputElement | null>(null);
  const [versions, setVersions] = useState<QuestionBankVersion[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState('');
  const [questions, setQuestions] = useState<SelfTestQuestionRow[]>([]);
  const [qFilter, setQFilter] = useState<'all' | 'needs_review' | 'verified' | 'flagged'>('all');
  const [editingQuestion, setEditingQuestion] = useState<SelfTestQuestionRow | null>(null);
  const [lastImportSummary, setLastImportSummary] = useState<any>(null);

  const getClassLabel = useCallback(
    (classIdOrObj: string | SelfTestClass) => {
      if (typeof classIdOrObj === 'object') {
        return classIdOrObj.label || `Class ${classIdOrObj.name}`;
      }
      const match = classes.find((c) => c.id === classIdOrObj || c.classIds?.includes(classIdOrObj));
      return match ? (match.label || `Class ${match.name}`) : 'Selected Class';
    },
    [classes]
  );

  const normalizeToGradeOptionId = useCallback(
    (rawClassId: string) => {
      const match = classes.find((c) => c.id === rawClassId || c.classIds?.includes(rawClassId));
      return match ? match.id : rawClassId;
    },
    [classes]
  );

  const fetchImportSubjects = useCallback(async (classId: string) => {
    const reqId = ++subjectsReqIdRef.current;
    if (!classId) {
      setImpSubjects([]);
      setImpSubjectsLoading(false);
      setImpSubjectsError(null);
      return;
    }
    setImpSubjectsLoading(true);
    setImpSubjectsError(null);
    try {
      const list = await SelfTestApi.listSubjectsForClass(classId);
      if (reqId !== subjectsReqIdRef.current) return; // Ignore stale response
      setImpSubjects(list || []);
    } catch (err: any) {
      if (reqId !== subjectsReqIdRef.current) return;
      setImpSubjects([]);
      setImpSubjectsError(err?.message || 'Failed to load subjects for the selected class.');
    } finally {
      if (reqId === subjectsReqIdRef.current) {
        setImpSubjectsLoading(false);
      }
    }
  }, []);

  const fetchImportChapters = useCallback(async (classId: string, subjectId: string) => {
    const reqId = ++chaptersReqIdRef.current;
    if (!classId || !subjectId) {
      setImpChapters([]);
      setImpChaptersLoading(false);
      setImpChaptersError(null);
      return;
    }
    setImpChaptersLoading(true);
    setImpChaptersError(null);
    try {
      const list = await SelfTestApi.listChaptersForClassAndSubject(classId, subjectId);
      if (reqId !== chaptersReqIdRef.current) return; // Ignore stale response
      setImpChapters(list || []);
    } catch (err: any) {
      if (reqId !== chaptersReqIdRef.current) return;
      setImpChapters([]);
      setImpChaptersError(err?.message || 'Failed to load chapters for the selected class and subject.');
    } finally {
      if (reqId === chaptersReqIdRef.current) {
        setImpChaptersLoading(false);
      }
    }
  }, []);

  const handleImportClassChange = (newClassId: string) => {
    // Immediately invalidate any in-flight subject/chapter requests
    chaptersReqIdRef.current++;
    setImpClassId(newClassId);
    setImpSubjectId('');
    setImpChapterId('');
    setImpSubjects([]);
    setImpChapters([]);
    setImpSubjectsError(null);
    setImpChaptersError(null);
    setImpChaptersLoading(false);
    setVersions([]);
    setSelectedVersionId('');
    setQuestions([]);
    setLastImportSummary(null);
    void fetchImportSubjects(newClassId);
  };

  const handleImportSubjectChange = (newSubjectId: string) => {
    setImpSubjectId(newSubjectId);
    setImpChapterId('');
    setImpChapters([]);
    setImpChaptersError(null);
    setVersions([]);
    setSelectedVersionId('');
    setQuestions([]);
    setLastImportSummary(null);
    void fetchImportChapters(impClassId, newSubjectId);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      // Load Classes independently so the Class 1–12 dropdown always populates
      // even if self_test_subjects / self_test_chapters are missing or failing.
      const [clsRes, subsRes, ovRes] = await Promise.allSettled([
        SelfTestApi.listClasses(),
        SelfTestApi.listSubjects(),
        SelfTestApi.getOverview({
          classId: filterClassId || undefined,
          subjectId: filterSubjectId || undefined,
        }),
      ]);

      const errors: string[] = [];
      if (clsRes.status === 'fulfilled') {
        setClasses(clsRes.value);
      } else {
        errors.push(clsRes.reason?.message || 'Failed to load classes.');
      }

      if (subsRes.status === 'fulfilled') {
        setSubjects(subsRes.value);
      } else {
        setSubjects([]);
        errors.push(subsRes.reason?.message || 'Failed to load subjects.');
      }

      if (ovRes.status === 'fulfilled') {
        setOverview(ovRes.value);
      } else {
        setOverview([]);
        const ovErr = ovRes.reason?.message || 'Failed to load chapter overview.';
        if (!errors.some((e) => e === ovErr)) {
          errors.push(ovErr);
        }
      }

      if (errors.length > 0) {
        setErrorMsg(errors[0]);
      }
    } finally {
      setLoading(false);
    }
  }, [filterClassId, filterSubjectId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (subTab === 'analytics') {
      SelfTestApi.getAdminAnalytics()
        .then(setAnalytics)
        .catch((err) => setErrorMsg(err?.message || 'Failed to load analytics.'));
    }
  }, [subTab]);

  // Selected chapter for Import tab (prefer freshly fetched cascading chapters)
  const selectedImportChapter =
    impChapters.find((c) => c.chapterId === impChapterId) ||
    overview.find((c) => c.chapterId === impChapterId) ||
    null;

  const loadVersionsAndQuestions = useCallback(async (selfTestId: string, preferVersionId?: string) => {
    try {
      const vers = await SelfTestApi.listVersions(selfTestId);
      setVersions(vers);
      const vid = preferVersionId || vers[0]?.id || '';
      setSelectedVersionId(vid);
      if (vid) {
        const qs = await SelfTestApi.listQuestions(vid, {
          status: qFilter === 'all' || qFilter === 'flagged' ? 'all' : qFilter,
          onlyFlagged: qFilter === 'flagged',
        });
        setQuestions(qs);
      } else {
        setQuestions([]);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load Question Bank versions.');
    }
  }, [qFilter]);

  useEffect(() => {
    if (selectedImportChapter?.selfTestId) {
      void loadVersionsAndQuestions(selectedImportChapter.selfTestId, selectedVersionId || undefined);
    } else {
      setVersions([]);
      setSelectedVersionId('');
      setQuestions([]);
    }
  }, [selectedImportChapter?.selfTestId]);

  useEffect(() => {
    if (selectedVersionId) {
      SelfTestApi.listQuestions(selectedVersionId, {
        status: qFilter === 'all' || qFilter === 'flagged' ? 'all' : qFilter,
        onlyFlagged: qFilter === 'flagged',
      })
        .then(setQuestions)
        .catch((err) => setErrorMsg(err?.message || 'Failed to filter questions.'));
    }
  }, [selectedVersionId, qFilter]);

  // ---------------- SUBJECT HANDLERS ----------------
  const resetSubjectForm = () => {
    setEditingSubjectId(null);
    setSubjectName('');
    setSubjectCode('');
    setSubjectDesc('');
    setSubjectClassIds([]);
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!subjectName.trim()) {
      setErrorMsg('Please enter a subject name.');
      return;
    }
    setSavingSubject(true);
    try {
      if (editingSubjectId) {
        await SelfTestApi.updateSubject(editingSubjectId, {
          name: subjectName.trim(),
          code: subjectCode.trim() || undefined,
          description: subjectDesc.trim() || undefined,
          classIds: subjectClassIds,
        });
        setSuccessMsg('Subject updated successfully.');
      } else {
        await SelfTestApi.createSubject({
          name: subjectName.trim(),
          code: subjectCode.trim() || undefined,
          description: subjectDesc.trim() || undefined,
          classIds: subjectClassIds,
        });
        setSuccessMsg('Subject created successfully.');
      }
      resetSubjectForm();
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save subject.');
    } finally {
      setSavingSubject(false);
    }
  };

  const handleToggleSubject = async (sub: SelfTestSubject) => {
    try {
      await SelfTestApi.updateSubject(sub.id, { isActive: !sub.is_active });
      setSuccessMsg(`Subject "${sub.name}" ${!sub.is_active ? 'enabled' : 'disabled'}.`);
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to toggle subject.');
    }
  };

  const toggleClassChip = (classId: string) => {
    setSubjectClassIds((prev) =>
      prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId]
    );
  };

  // ---------------- CHAPTER HANDLERS ----------------
  const handleCreateChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!chClassId || !chSubjectId || !chName.trim()) {
      setErrorMsg('Please select class, subject, and enter a chapter name.');
      return;
    }
    setSavingChapter(true);
    try {
      await SelfTestApi.createChapter({
        classId: chClassId,
        subjectId: chSubjectId,
        name: chName.trim(),
        description: chDesc.trim() || undefined,
      });
      setChName('');
      setChDesc('');
      setSuccessMsg('Chapter created with one Self Test slot (20 MCQs, 20 Marks).');
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create chapter.');
    } finally {
      setSavingChapter(false);
    }
  };

  const handleRenameChapter = async (ch: ChapterOverviewItem) => {
    const next = window.prompt('Enter updated chapter name:', ch.chapterName);
    if (!next || !next.trim() || next.trim() === ch.chapterName) return;
    try {
      await SelfTestApi.updateChapter(ch.chapterId, { name: next.trim() });
      setSuccessMsg('Chapter renamed.');
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to rename chapter.');
    }
  };

  const handleToggleChapter = async (ch: ChapterOverviewItem) => {
    try {
      await SelfTestApi.updateChapter(ch.chapterId, { isActive: !ch.chapterIsActive });
      setSuccessMsg(`Chapter "${ch.chapterName}" ${!ch.chapterIsActive ? 'enabled' : 'disabled'}.`);
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update chapter status.');
    }
  };

  const handleDeleteChapter = async (ch: ChapterOverviewItem) => {
    if (!window.confirm(`Delete chapter "${ch.chapterName}"? Only allowed when no questions or student attempts exist.`)) return;
    try {
      await SelfTestApi.deleteChapter(ch.chapterId);
      setSuccessMsg(`Chapter "${ch.chapterName}" deleted.`);
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not delete chapter.');
    }
  };

  const handleMoveChapter = async (ch: ChapterOverviewItem, dir: -1 | 1) => {
    const siblings = overview
      .filter((x) => x.classId === ch.classId && x.subjectId === ch.subjectId)
      .sort((a, b) => a.chapterSortOrder - b.chapterSortOrder);
    const idx = siblings.findIndex((s) => s.chapterId === ch.chapterId);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return;
    const target = siblings[swapIdx];
    try {
      await SelfTestApi.reorderChapters([
        { chapterId: ch.chapterId, sortOrder: target.chapterSortOrder },
        { chapterId: target.chapterId, sortOrder: ch.chapterSortOrder },
      ]);
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to reorder chapters.');
    }
  };

  // ---------------- IMPORT & PUBLISH HANDLERS ----------------
  const handleUploadPdfImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingRef.current) return; // Guard against double submit

    setErrorMsg(null);
    setSuccessMsg(null);
    setUploadError(null);
    setLastImportSummary(null);

    if (!selectedImportChapter?.selfTestId) {
      setErrorMsg('Please select a class, subject, and chapter first.');
      return;
    }
    if (!qPdfFile) {
      setErrorMsg('Please select a Question Bank PDF file.');
      return;
    }
    if (!/\.pdf$/i.test(qPdfFile.name) && qPdfFile.type !== 'application/pdf') {
      setUploadError(`"${qPdfFile.name}" is not a PDF file. Please select a .pdf file.`);
      return;
    }
    if (qPdfFile.size === 0 || qPdfFile.size > 15 * 1024 * 1024) {
      setUploadError('Question Bank PDF must be between 1 byte and 15 MB.');
      return;
    }
    if (aPdfFile) {
      if (!/\.pdf$/i.test(aPdfFile.name) && aPdfFile.type !== 'application/pdf') {
        setUploadError(`"${aPdfFile.name}" is not a PDF file. Please select a .pdf file.`);
        return;
      }
      if (aPdfFile.size === 0 || aPdfFile.size > 15 * 1024 * 1024) {
        setUploadError('Answer Key PDF must be between 1 byte and 15 MB.');
        return;
      }
    }

    uploadingRef.current = true;
    setUploadingPdf(true);
    setUploadStage('Upload started — sending PDF files to server...');
    try {
      const stageTimer1 = window.setTimeout(() => {
        if (uploadingRef.current) {
          setUploadStage('Files received — PDF processing started on server...');
        }
      }, 1200);

      let result: any;
      try {
        result = await SelfTestApi.uploadImport(selectedImportChapter.selfTestId, {
          questionPdf: qPdfFile,
          answerPdf: aPdfFile,
          classId: impClassId || undefined,
          subjectId: impSubjectId || undefined,
          chapterId: impChapterId || undefined,
          notes: impNotes.trim() || undefined,
        });
      } finally {
        window.clearTimeout(stageTimer1);
      }

      setUploadStage('Extraction completed — import saved successfully.');
      setLastImportSummary(result.parseSummary);
      setQPdfFile(null);
      setAPdfFile(null);
      setImpNotes('');
      if (qFileInputRef.current) qFileInputRef.current.value = '';
      if (aFileInputRef.current) aFileInputRef.current.value = '';

      const storageNote = result.storage?.warning ? ` (Note: ${result.storage.warning})` : '';
      setSuccessMsg(
        `Import saved (v${result.version.version_number}): ${result.parseSummary.extractedQuestionCount} question(s) extracted, ${result.parseSummary.matchedCount} answer(s) mapped. Review and verify before publishing.${storageNote}`
      );
      await loadAll();
      await loadVersionsAndQuestions(selectedImportChapter.selfTestId, result.version.id);
    } catch (err: any) {
      const message = err?.message || 'PDF import failed. Please check the files and try again.';
      setUploadStage(null);
      setUploadError(message);
      setErrorMsg(message);
    } finally {
      uploadingRef.current = false;
      setUploadingPdf(false);
    }
  };

  const handleSaveEditedQuestion = async (verifyAfter = false) => {
    if (!editingQuestion) return;
    setErrorMsg(null);
    try {
      await SelfTestApi.updateQuestion(editingQuestion.id, {
        questionText: editingQuestion.question_text,
        optionA: editingQuestion.option_a,
        optionB: editingQuestion.option_b,
        optionC: editingQuestion.option_c,
        optionD: editingQuestion.option_d,
        correctOption: editingQuestion.correct_option,
        explanation: editingQuestion.explanation,
        imageUrl: editingQuestion.image_url,
        verificationStatus: verifyAfter ? 'verified' : editingQuestion.verification_status,
      });
      setEditingQuestion(null);
      setSuccessMsg(verifyAfter ? 'Question saved & verified.' : 'Question updated.');
      if (selectedImportChapter?.selfTestId) {
        await loadVersionsAndQuestions(selectedImportChapter.selfTestId, selectedVersionId);
      }
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update question.');
    }
  };

  const handleReprocessVersion = async () => {
    if (!selectedVersionId || !selectedImportChapter?.selfTestId || uploadingRef.current) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setUploadError(null);
    uploadingRef.current = true;
    setUploadingPdf(true);
    setUploadStage('Reprocessing archived source PDF with Hybrid Hindi Engine...');
    try {
      const result = await SelfTestApi.reprocessVersion(selectedVersionId);
      setLastImportSummary(result.parseSummary);
      setUploadStage('Reprocessing completed — new draft version created.');
      const methodLabel =
        result.parseSummary.textQuality?.extractionMethod === 'native_with_cmap_repair'
          ? 'Hybrid CID CMap Auto-Repair'
          : result.parseSummary.textQuality?.extractionMethod === 'native'
            ? 'Native Unicode'
            : 'Hybrid (Review Required)';
      setSuccessMsg(
        `Created v${result.version.version_number} via ${methodLabel}: ${result.parseSummary.extractedQuestionCount} question(s), ${result.parseSummary.textQuality?.corruptedQuestionCount ?? 0} corrupted. Previous version preserved.`
      );
      await loadAll();
      await loadVersionsAndQuestions(selectedImportChapter.selfTestId, result.version.id);
    } catch (err: any) {
      setUploadStage(null);
      setErrorMsg(err?.message || 'Failed to reprocess version.');
    } finally {
      uploadingRef.current = false;
      setUploadingPdf(false);
    }
  };

  const handleBulkVerify = async () => {
    if (!selectedVersionId) return;
    try {
      const res = await SelfTestApi.bulkVerifyQuestions(selectedVersionId, { status: 'verified' });
      setSuccessMsg(
        `Verified ${res.updatedCount} complete question(s).${
          res.skipped?.length ? ` Skipped ${res.skipped.length} incomplete question(s).` : ''
        }`
      );
      if (selectedImportChapter?.selfTestId) {
        await loadVersionsAndQuestions(selectedImportChapter.selfTestId, selectedVersionId);
      }
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Bulk verification failed.');
    }
  };

  const handlePublish = async (selfTestId: string, versionId: string) => {
    setErrorMsg(null);
    try {
      await SelfTestApi.publishVersion(selfTestId, versionId);
      setSuccessMsg('Chapter Self Test published successfully!');
      await loadAll();
      if (selectedImportChapter?.selfTestId === selfTestId) {
        await loadVersionsAndQuestions(selfTestId, versionId);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Cannot publish test yet.');
    }
  };

  const handleUnpublish = async (selfTestId: string) => {
    try {
      await SelfTestApi.unpublishTest(selfTestId);
      setSuccessMsg('Chapter Self Test unpublished.');
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to unpublish test.');
    }
  };

  const openImportForChapter = (ch: ChapterOverviewItem) => {
    const gradeOptionId = normalizeToGradeOptionId(ch.classId);
    setImpClassId(gradeOptionId);
    setImpSubjectId(ch.subjectId);
    setImpChapterId(ch.chapterId);
    setSelectedVersionId(ch.latestVersionId || '');
    setImpSubjectsError(null);
    setImpChaptersError(null);
    setLastImportSummary(null);
    setSubTab('import');
    void fetchImportSubjects(gradeOptionId);
    void fetchImportChapters(gradeOptionId, ch.subjectId);
  };

  // KPIs
  const totalChapters = overview.length;
  const publishedCount = overview.filter((c) => c.isPublished).length;
  const readyCount = overview.filter((c) => c.questionBankStatus === 'ready_to_publish').length;
  const reviewCount = overview.filter((c) => c.questionBankStatus === 'verification_required').length;
  const pendingCount = overview.filter((c) => c.questionBankStatus === 'question_bank_pending').length;
  const totalAttempts = overview.reduce((s, c) => s + c.totalStudentAttempts, 0);

  return (
    <div className="st-admin">
      <div className="st-admin__header">
        <div>
          <h1 className="st-admin__title">Self Test Management</h1>
          <p className="st-admin__subtitle">
            Class → Subject → Chapter → 1 Self Test (20 MCQs, 20 Marks, No Negative Marking) • PDF Question Bank Pipeline
          </p>
        </div>
        <button type="button" className="st-btn st-btn--ghost" onClick={loadAll} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'st-spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {errorMsg && (
        <div className="st-alert st-alert--error" role="alert">
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <AlertCircle size={16} /> {errorMsg}
          </span>
          <button type="button" onClick={() => setErrorMsg(null)} aria-label="Close"><X size={16} /></button>
        </div>
      )}
      {successMsg && (
        <div className="st-alert st-alert--success" role="status">
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <CheckCircle2 size={16} /> {successMsg}
          </span>
          <button type="button" onClick={() => setSuccessMsg(null)} aria-label="Close"><X size={16} /></button>
        </div>
      )}

      <div className="st-admin__tabs" role="tablist">
        <button type="button" className={`st-tab ${subTab === 'overview' ? 'st-tab--active' : ''}`} onClick={() => setSubTab('overview')}>
          <ClipboardList size={16} /> Chapter Test Overview
        </button>
        <button type="button" className={`st-tab ${subTab === 'subjects' ? 'st-tab--active' : ''}`} onClick={() => setSubTab('subjects')}>
          <BookOpen size={16} /> Subjects ({subjects.length})
        </button>
        <button type="button" className={`st-tab ${subTab === 'chapters' ? 'st-tab--active' : ''}`} onClick={() => setSubTab('chapters')}>
          <Layers size={16} /> Chapters ({totalChapters})
        </button>
        <button type="button" className={`st-tab ${subTab === 'import' ? 'st-tab--active' : ''}`} onClick={() => setSubTab('import')}>
          <Upload size={16} /> PDF Import & Review
        </button>
        <button type="button" className={`st-tab ${subTab === 'analytics' ? 'st-tab--active' : ''}`} onClick={() => setSubTab('analytics')}>
          <BarChart3 size={16} /> Analytics
        </button>
      </div>

      {/* ---------------- OVERVIEW TAB ---------------- */}
      {subTab === 'overview' && (
        <>
          <div className="st-kpi-grid">
            <div className="st-kpi"><span className="st-kpi__label">Total Chapters</span><span className="st-kpi__value">{totalChapters}</span></div>
            <div className="st-kpi"><span className="st-kpi__label">Published Tests</span><span className="st-kpi__value" style={{ color: '#059669' }}>{publishedCount}</span></div>
            <div className="st-kpi"><span className="st-kpi__label">Ready to Publish</span><span className="st-kpi__value" style={{ color: '#2563eb' }}>{readyCount}</span></div>
            <div className="st-kpi"><span className="st-kpi__label">Needs Verification</span><span className="st-kpi__value" style={{ color: '#d97706' }}>{reviewCount}</span></div>
            <div className="st-kpi"><span className="st-kpi__label">Bank Pending</span><span className="st-kpi__value" style={{ color: '#64748b' }}>{pendingCount}</span></div>
            <div className="st-kpi"><span className="st-kpi__label">Student Attempts</span><span className="st-kpi__value">{totalAttempts}</span></div>
          </div>

          <div className="st-card">
            <div className="st-form-grid">
              <div className="st-field">
                <label>Filter by Class</label>
                <select className="st-select" value={filterClassId} onChange={(e) => setFilterClassId(e.target.value)}>
                  <option value="">All Classes</option>
                  {classes.map((c) => <option key={c.id} value={c.id}>{c.label || `Class ${c.name}`}</option>)}
                </select>
              </div>
              <div className="st-field">
                <label>Filter by Subject</label>
                <select className="st-select" value={filterSubjectId} onChange={(e) => setFilterSubjectId(e.target.value)}>
                  <option value="">All Subjects</option>
                  {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            </div>

            {overview.length === 0 ? (
              <div className="st-empty">
                No chapters configured yet. Create subjects and chapters in the tabs above — each chapter automatically receives one Self Test slot ready for future PDF Question Bank imports.
              </div>
            ) : (
              <div className="st-table-wrap">
                <table className="st-table">
                  <thead>
                    <tr>
                      <th>Class</th>
                      <th>Subject</th>
                      <th>Chapter</th>
                      <th>Status</th>
                      <th>Imported / Target</th>
                      <th>Verified</th>
                      <th>Needs Review</th>
                      <th>Attempts</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.map((ch) => {
                      const badge = STATUS_LABELS[ch.questionBankStatus] || STATUS_LABELS.not_configured;
                      return (
                        <tr key={ch.chapterId}>
                          <td><strong>Class {ch.className}</strong></td>
                          <td>{ch.subjectName}</td>
                          <td>{ch.chapterName}</td>
                          <td><span className={`st-badge ${badge.cls}`}>{badge.label}</span></td>
                          <td>{ch.totalImportedQuestions} / {ch.targetBankSize}</td>
                          <td>{ch.verifiedQuestions}</td>
                          <td>{ch.reviewRequiredQuestions}</td>
                          <td>{ch.totalStudentAttempts}</td>
                          <td>
                            <div className="st-actions">
                              <button type="button" className="st-btn st-btn--primary st-btn--sm" onClick={() => openImportForChapter(ch)}>
                                <Upload size={13} /> Import / Review
                              </button>
                              {ch.isPublished && ch.selfTestId ? (
                                <button type="button" className="st-btn st-btn--warn st-btn--sm" onClick={() => handleUnpublish(ch.selfTestId!)}>
                                  <EyeOff size={13} /> Unpublish
                                </button>
                              ) : (
                                ch.selfTestId && ch.latestVersionId && ch.verifiedQuestions >= 20 && (
                                  <button type="button" className="st-btn st-btn--success st-btn--sm" onClick={() => handlePublish(ch.selfTestId!, ch.latestVersionId!)}>
                                    <Globe size={13} /> Publish
                                  </button>
                                )
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ---------------- SUBJECTS TAB ---------------- */}
      {subTab === 'subjects' && (
        <>
          <form className="st-card" onSubmit={handleSaveSubject}>
            <h2 className="st-card__title"><Plus size={18} /> {editingSubjectId ? 'Edit Subject' : 'Add Subject'}</h2>
            <div className="st-form-grid">
              <div className="st-field">
                <label>Subject Name *</label>
                <input className="st-input" value={subjectName} onChange={(e) => setSubjectName(e.target.value)} placeholder="e.g. Physics" />
              </div>
              <div className="st-field">
                <label>Code (Optional)</label>
                <input className="st-input" value={subjectCode} onChange={(e) => setSubjectCode(e.target.value)} placeholder="e.g. PHY" />
              </div>
              <div className="st-field">
                <label>Description (Optional)</label>
                <input className="st-input" value={subjectDesc} onChange={(e) => setSubjectDesc(e.target.value)} placeholder="Brief description" />
              </div>
            </div>
            <div className="st-field">
              <label>Assign to Classes (reusing existing school classes)</label>
              <div className="st-class-chips">
                {classes.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`st-chip ${subjectClassIds.includes(c.id) ? 'st-chip--selected' : ''}`}
                    onClick={() => toggleClassChip(c.id)}
                  >
                    {c.label || `Class ${c.name}`}
                  </button>
                ))}
              </div>
            </div>
            <div className="st-actions">
              <button type="submit" className="st-btn st-btn--primary" disabled={savingSubject}>
                {savingSubject ? 'Saving...' : editingSubjectId ? 'Update Subject' : 'Create Subject'}
              </button>
              {editingSubjectId && (
                <button type="button" className="st-btn st-btn--ghost" onClick={resetSubjectForm}>Cancel Edit</button>
              )}
            </div>
          </form>

          <div className="st-card">
            <h2 className="st-card__title">Configured Subjects</h2>
            {subjects.length === 0 ? (
              <div className="st-empty">No subjects added yet. Use the form above to add subjects and assign them to classes.</div>
            ) : (
              <div className="st-table-wrap">
                <table className="st-table">
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th>Code</th>
                      <th>Assigned Classes</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subjects.map((sub) => (
                      <tr key={sub.id}>
                        <td><strong>{sub.name}</strong></td>
                        <td>{sub.code || '—'}</td>
                        <td>
                          {sub.assignedClasses.filter((c) => c.isActive).length === 0
                            ? 'None'
                            : sub.assignedClasses.filter((c) => c.isActive).map((c) => c.className).join(', ')}
                        </td>
                        <td>
                          <span className={`st-badge ${sub.is_active ? 'st-badge--published' : 'st-badge--danger'}`}>
                            {sub.is_active ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td>
                          <div className="st-actions">
                            <button
                              type="button"
                              className="st-btn st-btn--ghost st-btn--sm"
                              onClick={() => {
                                setEditingSubjectId(sub.id);
                                setSubjectName(sub.name);
                                setSubjectCode(sub.code || '');
                                setSubjectDesc(sub.description || '');
                                const mappedClassIds = sub.assignedClasses
                                  .filter((c) => c.isActive)
                                  .map((c) => normalizeToGradeOptionId(c.classId));
                                setSubjectClassIds(Array.from(new Set(mappedClassIds)));
                              }}
                            >
                              <Edit3 size={13} /> Edit
                            </button>
                            <button type="button" className="st-btn st-btn--warn st-btn--sm" onClick={() => handleToggleSubject(sub)}>
                              {sub.is_active ? 'Disable' : 'Enable'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ---------------- CHAPTERS TAB ---------------- */}
      {subTab === 'chapters' && (
        <>
          <form className="st-card" onSubmit={handleCreateChapter}>
            <h2 className="st-card__title"><Plus size={18} /> Add Chapter (Auto-creates 1 Self Test)</h2>
            <div className="st-form-grid">
              <div className="st-field">
                <label>Class *</label>
                <select className="st-select" value={chClassId} onChange={(e) => setChClassId(e.target.value)}>
                  <option value="">Select Class</option>
                  {classes.map((c) => <option key={c.id} value={c.id}>{c.label || `Class ${c.name}`}</option>)}
                </select>
              </div>
              <div className="st-field">
                <label>Subject *</label>
                <select className="st-select" value={chSubjectId} onChange={(e) => setChSubjectId(e.target.value)}>
                  <option value="">Select Subject</option>
                  {subjects.filter((s) => s.is_active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="st-field">
                <label>Chapter Name *</label>
                <input className="st-input" value={chName} onChange={(e) => setChName(e.target.value)} placeholder="e.g. Electrostatics" />
              </div>
              <div className="st-field">
                <label>Description (Optional)</label>
                <input className="st-input" value={chDesc} onChange={(e) => setChDesc(e.target.value)} placeholder="Optional chapter notes" />
              </div>
            </div>
            <div>
              <button type="submit" className="st-btn st-btn--primary" disabled={savingChapter}>
                {savingChapter ? 'Creating...' : 'Create Chapter & Self Test'}
              </button>
            </div>
          </form>

          <div className="st-card">
            <h2 className="st-card__title">Manage Chapters</h2>
            {overview.length === 0 ? (
              <div className="st-empty">No chapters created yet.</div>
            ) : (
              <div className="st-table-wrap">
                <table className="st-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Class</th>
                      <th>Subject</th>
                      <th>Chapter</th>
                      <th>Test Status</th>
                      <th>Active</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.map((ch) => (
                      <tr key={ch.chapterId}>
                        <td>{ch.chapterSortOrder}</td>
                        <td>Class {ch.className}</td>
                        <td>{ch.subjectName}</td>
                        <td><strong>{ch.chapterName}</strong></td>
                        <td><span className={`st-badge ${STATUS_LABELS[ch.questionBankStatus]?.cls || 'st-badge--muted'}`}>{STATUS_LABELS[ch.questionBankStatus]?.label || ch.questionBankStatus}</span></td>
                        <td><span className={`st-badge ${ch.chapterIsActive ? 'st-badge--published' : 'st-badge--danger'}`}>{ch.chapterIsActive ? 'Enabled' : 'Disabled'}</span></td>
                        <td>
                          <div className="st-actions">
                            <button type="button" className="st-btn st-btn--ghost st-btn--sm" onClick={() => handleMoveChapter(ch, -1)} title="Move Up"><ArrowUp size={13} /></button>
                            <button type="button" className="st-btn st-btn--ghost st-btn--sm" onClick={() => handleMoveChapter(ch, 1)} title="Move Down"><ArrowDown size={13} /></button>
                            <button type="button" className="st-btn st-btn--ghost st-btn--sm" onClick={() => handleRenameChapter(ch)}><Edit3 size={13} /> Rename</button>
                            <button type="button" className="st-btn st-btn--warn st-btn--sm" onClick={() => handleToggleChapter(ch)}>{ch.chapterIsActive ? 'Disable' : 'Enable'}</button>
                            <button type="button" className="st-btn st-btn--danger st-btn--sm" onClick={() => handleDeleteChapter(ch)} title="Delete Chapter"><Trash2 size={13} /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ---------------- PDF IMPORT & REVIEW TAB ---------------- */}
      {subTab === 'import' && (
        <>
          <form className="st-card" onSubmit={handleUploadPdfImport}>
            <h2 className="st-card__title"><FileUp size={18} /> Import Chapter Question Bank PDF & Answer Key PDF</h2>
            <div className="st-form-grid">
              <div className="st-field">
                <label>Class *</label>
                <select
                  className="st-select"
                  value={impClassId}
                  onChange={(e) => handleImportClassChange(e.target.value)}
                >
                  <option value="">Select Class (Class 1–12)</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label || `Class ${c.name}`}
                    </option>
                  ))}
                </select>
              </div>
              <div className="st-field">
                <label>Subject *</label>
                <select
                  className="st-select"
                  value={impSubjectId}
                  disabled={!impClassId || impSubjectsLoading}
                  onChange={(e) => handleImportSubjectChange(e.target.value)}
                >
                  <option value="">
                    {!impClassId
                      ? 'Select a class first'
                      : impSubjectsLoading
                        ? 'Loading subjects...'
                        : impSubjectsError
                          ? 'Unable to load subjects'
                          : impSubjects.length === 0
                            ? `No subjects configured for ${getClassLabel(impClassId)}`
                            : 'Select Subject'}
                  </option>
                  {impSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                {impSubjectsError && (
                  <small style={{ color: '#dc2626', display: 'block', marginTop: '0.3rem' }}>
                    {impSubjectsError}
                  </small>
                )}
                {!impSubjectsLoading && !impSubjectsError && impClassId && impSubjects.length === 0 && (
                  <small style={{ color: '#64748b', display: 'block', marginTop: '0.3rem' }}>
                    No subjects are assigned to {getClassLabel(impClassId)} yet. Configure them in the Subjects tab.
                  </small>
                )}
              </div>
              <div className="st-field">
                <label>Chapter *</label>
                <select
                  className="st-select"
                  value={impChapterId}
                  disabled={!impSubjectId || impChaptersLoading}
                  onChange={(e) => {
                    setImpChapterId(e.target.value);
                    setSelectedVersionId('');
                    setLastImportSummary(null);
                  }}
                >
                  <option value="">
                    {!impSubjectId
                      ? 'Select a subject first'
                      : impChaptersLoading
                        ? 'Loading chapters...'
                        : impChaptersError
                          ? 'Unable to load chapters'
                          : impChapters.length === 0
                            ? 'No chapters configured for this selection'
                            : 'Select Chapter'}
                  </option>
                  {impChapters.map((c) => (
                    <option key={c.chapterId} value={c.chapterId}>
                      {c.chapterName}
                    </option>
                  ))}
                </select>
                {impChaptersError && (
                  <small style={{ color: '#dc2626', display: 'block', marginTop: '0.3rem' }}>
                    {impChaptersError}
                  </small>
                )}
                {!impChaptersLoading && !impChaptersError && impSubjectId && impChapters.length === 0 && (
                  <small style={{ color: '#64748b', display: 'block', marginTop: '0.3rem' }}>
                    No chapters exist for {getClassLabel(impClassId)} and this subject yet. Add one in the Chapters tab.
                  </small>
                )}
              </div>
            </div>

            <div className="st-form-grid">
              <div className="st-field">
                <label>Question Bank PDF (max 15 MB) *</label>
                <input
                  ref={qFileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="st-input"
                  disabled={uploadingPdf}
                  onChange={(e) => {
                    setQPdfFile(e.target.files?.[0] || null);
                    setUploadError(null);
                    setUploadStage(null);
                  }}
                />
              </div>
              <div className="st-field">
                <label>Answer Key PDF (optional if answers are inline)</label>
                <input
                  ref={aFileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="st-input"
                  disabled={uploadingPdf}
                  onChange={(e) => {
                    setAPdfFile(e.target.files?.[0] || null);
                    setUploadError(null);
                    setUploadStage(null);
                  }}
                />
              </div>
              <div className="st-field">
                <label>Version Notes (Optional)</label>
                <input
                  className="st-input"
                  value={impNotes}
                  disabled={uploadingPdf}
                  onChange={(e) => setImpNotes(e.target.value)}
                  placeholder="e.g. Initial 100 MCQ import"
                />
              </div>
            </div>

            <div>
              <button
                type="submit"
                className="st-btn st-btn--primary"
                disabled={uploadingPdf || !impChapterId || !qPdfFile}
              >
                {uploadingPdf ? (
                  <>
                    <RefreshCw size={15} className="st-spin" /> Uploading & Processing PDFs...
                  </>
                ) : (
                  <>
                    <Upload size={15} /> Upload & Process PDFs
                  </>
                )}
              </button>
            </div>

            {uploadStage && (
              <div className={`st-alert ${uploadingPdf ? 'st-alert--info' : 'st-alert--success'}`} role="status">
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  {uploadingPdf ? <RefreshCw size={15} className="st-spin" /> : <CheckCircle2 size={15} />}
                  {uploadStage}
                </span>
              </div>
            )}

            {uploadError && (
              <div className="st-alert st-alert--error" role="alert">
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <AlertCircle size={15} /> {uploadError}
                </span>
                <button type="button" onClick={() => setUploadError(null)} aria-label="Close">
                  <X size={16} />
                </button>
              </div>
            )}

            {lastImportSummary && (
              <>
                {lastImportSummary.textQuality?.corruptedQuestionCount > 0 && (
                  <div className="st-alert st-alert--error" role="alert" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.35rem' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
                      <AlertCircle size={15} /> Hindi / Unicode Text Distortion Detected ({lastImportSummary.textQuality.corruptedQuestionCount} question(s))
                    </span>
                    <small>{lastImportSummary.textQuality.warningMessage}</small>
                  </div>
                )}
                <div className="st-alert st-alert--info" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.4rem' }}>
                  <span>
                    Extracted: <strong>{lastImportSummary.extractedQuestionCount}</strong> • Answers Mapped: <strong>{lastImportSummary.matchedCount}</strong> • Duplicates: <strong>{lastImportSummary.duplicateCount}</strong> • Issues: <strong>{lastImportSummary.issueCount}</strong>
                  </span>
                  {Array.isArray(lastImportSummary.issues) && lastImportSummary.issues.length > 0 && (
                    <small style={{ color: '#475569' }}>
                      {lastImportSummary.issues.slice(0, 3).map((i: any) => i.message).join(' | ')}
                      {lastImportSummary.issues.length > 3 ? ` (+${lastImportSummary.issues.length - 3} more in Review Questions below)` : ''}
                    </small>
                  )}
                </div>
              </>
            )}
          </form>

          {selectedImportChapter && (
            <div className="st-card">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                <h2 className="st-card__title">
                  Review Questions — {selectedImportChapter.chapterName} (Class {selectedImportChapter.className})
                </h2>
                <div className="st-actions">
                  <select className="st-select" style={{ width: 'auto' }} value={selectedVersionId} onChange={(e) => setSelectedVersionId(e.target.value)}>
                    <option value="">No versions yet</option>
                    {versions.map((v) => (
                      <option key={v.id} value={v.id}>
                        v{v.version_number} ({v.status}) — {v.verified_questions}/{v.total_questions} verified
                      </option>
                    ))}
                  </select>
                  <select className="st-select" style={{ width: 'auto' }} value={qFilter} onChange={(e) => setQFilter(e.target.value as any)}>
                    <option value="all">All</option>
                    <option value="needs_review">Needs Review</option>
                    <option value="verified">Verified</option>
                    <option value="flagged">Flagged Issues</option>
                  </select>
                  {selectedVersionId && (
                    <>
                      <button type="button" className="st-btn st-btn--ghost st-btn--sm" onClick={handleReprocessVersion} disabled={uploadingPdf} title="Re-extract questions from the archived source PDF into a new draft version">
                        <RefreshCw size={14} className={uploadingPdf ? 'st-spin' : ''} /> Reprocess PDF
                      </button>
                      <button type="button" className="st-btn st-btn--primary st-btn--sm" onClick={handleBulkVerify}>
                        <CheckCircle2 size={14} /> Verify All Valid
                      </button>
                      {selectedImportChapter.selfTestId && (
                        <button type="button" className="st-btn st-btn--success st-btn--sm" onClick={() => handlePublish(selectedImportChapter.selfTestId!, selectedVersionId)}>
                          <Globe size={14} /> Publish Version
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {questions.length === 0 ? (
                <div className="st-empty">No imported questions found for this version yet. Upload Question Bank & Answer Key PDFs when ready.</div>
              ) : (
                questions.map((q) => (
                  <div key={q.id} className="st-question-card">
                    <div className="st-question-card__header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <strong>Q{q.source_question_no ?? '?'}</strong>
                        <span className={`st-badge ${q.verification_status === 'verified' ? 'st-badge--published' : q.verification_status === 'rejected' ? 'st-badge--danger' : 'st-badge--warn'}`}>
                          {q.verification_status}
                        </span>
                        {(q.validation_flags || []).map((f) => (
                          <span key={f} className="st-badge st-badge--danger">
                            {f === 'corrupted_text' ? 'Corrupted Text (Review Required)' : f}
                          </span>
                        ))}
                      </div>
                      <button type="button" className="st-btn st-btn--ghost st-btn--sm" onClick={() => setEditingQuestion({ ...q })}>
                        <Edit3 size={13} /> Edit & Verify
                      </button>
                    </div>
                    <div>{q.question_text}</div>
                    <div className="st-options-grid">
                      {(['A', 'B', 'C', 'D'] as McqOption[]).map((opt) => {
                        const val = opt === 'A' ? q.option_a : opt === 'B' ? q.option_b : opt === 'C' ? q.option_c : q.option_d;
                        return (
                          <div key={opt} className={`st-opt-pill ${q.correct_option === opt ? 'st-opt-pill--correct' : ''}`}>
                            <strong>({opt})</strong> {val || <em>Missing</em>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}

      {/* ---------------- ANALYTICS TAB ---------------- */}
      {subTab === 'analytics' && (
        <div className="st-card">
          <h2 className="st-card__title"><BarChart3 size={18} /> Self Test System Analytics</h2>
          {!analytics ? (
            <div className="st-empty">Loading analytics...</div>
          ) : (
            <div className="st-kpi-grid">
              <div className="st-kpi"><span className="st-kpi__label">Total Chapters</span><span className="st-kpi__value">{analytics.totalChapters}</span></div>
              <div className="st-kpi"><span className="st-kpi__label">Published Tests</span><span className="st-kpi__value">{analytics.publishedTests}</span></div>
              <div className="st-kpi"><span className="st-kpi__label">Completed Attempts</span><span className="st-kpi__value">{analytics.totalCompletedAttempts}</span></div>
              <div className="st-kpi"><span className="st-kpi__label">Average Score</span><span className="st-kpi__value">{analytics.averageScore} / 20</span></div>
              <div className="st-kpi"><span className="st-kpi__label">Highest Score</span><span className="st-kpi__value">{analytics.highestScore} / 20</span></div>
            </div>
          )}
        </div>
      )}

      {/* ---------------- QUESTION EDIT MODAL ---------------- */}
      {editingQuestion && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 1000,
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem',
          }}
          onClick={() => setEditingQuestion(null)}
        >
          <div className="st-card" style={{ width: '100%', maxWidth: '680px', maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="st-card__title">Edit Question #{editingQuestion.source_question_no ?? '?'}</h3>
              <button type="button" onClick={() => setEditingQuestion(null)}><X size={18} /></button>
            </div>
            <div className="st-field">
              <label>Question Text (Hindi / English / Math)</label>
              <textarea className="st-textarea" value={editingQuestion.question_text} onChange={(e) => setEditingQuestion({ ...editingQuestion, question_text: e.target.value })} />
            </div>
            <div className="st-form-grid">
              <div className="st-field"><label>Option A</label><input className="st-input" value={editingQuestion.option_a} onChange={(e) => setEditingQuestion({ ...editingQuestion, option_a: e.target.value })} /></div>
              <div className="st-field"><label>Option B</label><input className="st-input" value={editingQuestion.option_b} onChange={(e) => setEditingQuestion({ ...editingQuestion, option_b: e.target.value })} /></div>
              <div className="st-field"><label>Option C</label><input className="st-input" value={editingQuestion.option_c} onChange={(e) => setEditingQuestion({ ...editingQuestion, option_c: e.target.value })} /></div>
              <div className="st-field"><label>Option D</label><input className="st-input" value={editingQuestion.option_d} onChange={(e) => setEditingQuestion({ ...editingQuestion, option_d: e.target.value })} /></div>
            </div>
            <div className="st-form-grid">
              <div className="st-field">
                <label>Correct Option</label>
                <select className="st-select" value={editingQuestion.correct_option || ''} onChange={(e) => setEditingQuestion({ ...editingQuestion, correct_option: (e.target.value || null) as McqOption | null })}>
                  <option value="">-- Select --</option>
                  <option value="A">A</option>
                  <option value="B">B</option>
                  <option value="C">C</option>
                  <option value="D">D</option>
                </select>
              </div>
              <div className="st-field">
                <label>Optional Diagram / Image URL</label>
                <input className="st-input" value={editingQuestion.image_url || ''} onChange={(e) => setEditingQuestion({ ...editingQuestion, image_url: e.target.value })} />
              </div>
            </div>
            <div className="st-field">
              <label>Explanation (Optional)</label>
              <textarea className="st-textarea" value={editingQuestion.explanation || ''} onChange={(e) => setEditingQuestion({ ...editingQuestion, explanation: e.target.value })} />
            </div>
            <div className="st-actions">
              <button type="button" className="st-btn st-btn--success" onClick={() => handleSaveEditedQuestion(true)}>Save & Mark Verified</button>
              <button type="button" className="st-btn st-btn--primary" onClick={() => handleSaveEditedQuestion(false)}>Save Draft</button>
              <button type="button" className="st-btn st-btn--ghost" onClick={() => setEditingQuestion(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
