// ============================================
// JPID PUBLIC SCHOOL — Self Test Routes
// ============================================
// Strictly protected:
// - /admin/*   -> requireAdminAuth (Admin ONLY)
// - /student/* -> requireRole(['student']) (Authenticated Student ONLY; identity from JWT)
// ============================================

import express, { Router } from 'express';
import multer from 'multer';
import { SelfTestController } from '../controllers/selfTestController.js';
import { requireAdminAuth, requireRole } from '../middleware/adminAuthMiddleware.js';

const router = Router();
const pdfBodyParser = express.json({ limit: '35mb' });

const MAX_PDF_BYTES = 15 * 1024 * 1024;
const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PDF_BYTES,
    files: 2,
    fields: 12,
  },
  fileFilter: (_req, file, cb) => {
    const isPdfMime = file.mimetype === 'application/pdf' || file.mimetype === 'application/x-pdf';
    const isPdfExt = /\.pdf$/i.test(file.originalname || '');
    if (!isPdfMime && !isPdfExt) {
      cb(
        Object.assign(new Error(`Invalid file type for "${file.originalname}". Only PDF files are allowed.`), {
          statusCode: 400,
        })
      );
      return;
    }
    cb(null, true);
  },
});

const parsePdfImportRequest: express.RequestHandler = (req, res, next) => {
  if (req.is('multipart/form-data')) {
    pdfUpload.fields([
      { name: 'questionPdf', maxCount: 1 },
      { name: 'answerPdf', maxCount: 1 },
    ])(req, res, (err: any) => {
      if (!err) {
        next();
        return;
      }
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({
            success: false,
            message: 'PDF file exceeds the maximum allowed size of 15 MB per file.',
          });
          return;
        }
        res.status(400).json({
          success: false,
          message: `Upload error: ${err.message}`,
        });
        return;
      }
      res.status(typeof err?.statusCode === 'number' ? err.statusCode : 400).json({
        success: false,
        message: err?.message || 'Invalid PDF upload request.',
      });
    });
    return;
  }
  pdfBodyParser(req, res, next);
};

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
  parsePdfImportRequest,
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
  '/admin/versions/:versionId/reprocess',
  requireAdminAuth,
  SelfTestController.reprocessVersion
);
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
