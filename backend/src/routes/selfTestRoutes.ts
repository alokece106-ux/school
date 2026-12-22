// ============================================
// JPID PUBLIC SCHOOL — Self Test Routes
// ============================================
// Strictly protected:
// - /admin/*   -> requireAdminAuth (Admin ONLY)
// - /student/* -> requireRole(['student']) (Authenticated Student ONLY; identity from JWT)
// ============================================

import express, { Router } from 'express';
import { SelfTestController } from '../controllers/selfTestController.js';
import { requireAdminAuth, requireRole } from '../middleware/adminAuthMiddleware.js';

const router = Router();
const pdfBodyParser = express.json({ limit: '35mb' });

// ---- Admin Routes ----
router.get('/admin/classes', requireAdminAuth, SelfTestController.listClasses);
router.get('/admin/classes/:classId/subjects', requireAdminAuth, SelfTestController.getSubjectsForClass);
router.get(
  '/admin/classes/:classId/subjects/:subjectId/chapters',
  requireAdminAuth,
  SelfTestController.getChaptersForClassAndSubject
);
router.get('/admin/subjects', requireAdminAuth, SelfTestController.listSubjects);
router.post('/admin/subjects', requireAdminAuth, SelfTestController.createSubject);
router.put('/admin/subjects/:subjectId', requireAdminAuth, SelfTestController.updateSubject);

router.get('/admin/chapters', requireAdminAuth, SelfTestController.listChapters);
router.post('/admin/chapters', requireAdminAuth, SelfTestController.createChapter);
router.put('/admin/chapters/reorder', requireAdminAuth, SelfTestController.reorderChapters);
router.put('/admin/chapters/:chapterId', requireAdminAuth, SelfTestController.updateChapter);
router.delete('/admin/chapters/:chapterId', requireAdminAuth, SelfTestController.deleteChapter);

router.get('/admin/overview', requireAdminAuth, SelfTestController.getOverview);
router.get('/admin/analytics', requireAdminAuth, SelfTestController.getAdminAnalytics);
router.put('/admin/tests/:selfTestId', requireAdminAuth, SelfTestController.updateTestConfig);
router.post('/admin/tests/:selfTestId/unpublish', requireAdminAuth, SelfTestController.unpublishTest);
router.post(
  '/admin/tests/:selfTestId/imports',
  requireAdminAuth,
  pdfBodyParser,
  SelfTestController.uploadImport
);
router.get('/admin/tests/:selfTestId/imports', requireAdminAuth, SelfTestController.listImports);
router.get('/admin/tests/:selfTestId/versions', requireAdminAuth, SelfTestController.listVersions);
router.post(
  '/admin/tests/:selfTestId/versions/:versionId/publish',
  requireAdminAuth,
  SelfTestController.publishVersion
);

router.get('/admin/versions/:versionId/questions', requireAdminAuth, SelfTestController.listQuestions);
router.post(
  '/admin/versions/:versionId/questions/verify',
  requireAdminAuth,
  SelfTestController.bulkVerifyQuestions
);
router.put('/admin/questions/:questionId', requireAdminAuth, SelfTestController.updateQuestion);

// ---- Student Routes (Strictly Authenticated Student Only) ----
const requireStudent = requireRole(['student']);

router.get('/student/catalog', requireStudent, SelfTestController.getStudentCatalog);
router.get('/student/performance', requireStudent, SelfTestController.getStudentPerformance);
router.post('/student/chapters/:chapterId/start', requireStudent, SelfTestController.startOrResumeAttempt);
router.get('/student/attempts/:attemptId', requireStudent, SelfTestController.getAttemptQuestions);
router.put('/student/attempts/:attemptId/answer', requireStudent, SelfTestController.saveAnswer);
router.post('/student/attempts/:attemptId/submit', requireStudent, SelfTestController.submitAttempt);
router.get('/student/attempts/:attemptId/result', requireStudent, SelfTestController.getAttemptResult);

export default router;
