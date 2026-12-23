// ============================================
// JPID PUBLIC SCHOOL — Self Test Controller
// ============================================

import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/adminAuthMiddleware.js';
import { SelfTestService } from '../services/selfTestService.js';

function handleErr(res: Response, err: any, fallback: string) {
  const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
  if (status >= 500) {
    console.error(`[SelfTestController] ${fallback}:`, err);
  }
  res.status(status).json({
    success: false,
    message: err?.message || fallback,
  });
}

export class SelfTestController {
  // ---------------- ADMIN ----------------

  static async listClasses(_req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.listClasses();
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to fetch classes.');
    }
  }

  static async getSubjectsForClass(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.getSubjectsForClass(String(req.params.classId));
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to fetch subjects for selected class.');
    }
  }

  static async getChaptersForClassAndSubject(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.getChaptersForClassAndSubject(
        String(req.params.classId),
        String(req.params.subjectId)
      );
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to fetch chapters for selected class and subject.');
    }
  }

  static async listSubjects(_req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.listSubjects();
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to fetch subjects.');
    }
  }

  static async createSubject(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.createSubject(req.body || {}, req.user?.id);
      res.status(201).json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to create subject.');
    }
  }

  static async updateSubject(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.updateSubject(String(req.params.subjectId), req.body || {});
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to update subject.');
    }
  }

  static async listChapters(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.listChapters({
        classId: typeof req.query.classId === 'string' ? req.query.classId : undefined,
        subjectId: typeof req.query.subjectId === 'string' ? req.query.subjectId : undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to fetch chapters.');
    }
  }

  static async createChapter(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.createChapter(req.body || {}, req.user?.id);
      res.status(201).json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to create chapter.');
    }
  }

  static async updateChapter(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.updateChapter(String(req.params.chapterId), req.body || {});
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to update chapter.');
    }
  }

  static async reorderChapters(req: AuthenticatedRequest, res: Response) {
    try {
      const orders = Array.isArray(req.body?.orders) ? req.body.orders : [];
      const data = await SelfTestService.reorderChapters(orders);
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to reorder chapters.');
    }
  }

  static async deleteChapter(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.deleteChapter(String(req.params.chapterId));
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to delete chapter.');
    }
  }

  static async getOverview(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.getChapterTestOverview({
        classId: typeof req.query.classId === 'string' ? req.query.classId : undefined,
        subjectId: typeof req.query.subjectId === 'string' ? req.query.subjectId : undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to load chapter test overview.');
    }
  }

  static async updateTestConfig(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.updateChapterTestConfig(
        String(req.params.selfTestId),
        req.body || {}
      );
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to update test configuration.');
    }
  }

  static async uploadImport(req: AuthenticatedRequest, res: Response) {
    try {
      const selfTestId = String(req.params.selfTestId);
      const files = (req.files || {}) as Record<string, Express.Multer.File[] | undefined>;
      const qFile = files.questionPdf?.[0];
      const aFile = files.answerPdf?.[0];
      const body = req.body || {};

      const forceReimport = body.forceReimport === true || body.forceReimport === 'true';

      const data = await SelfTestService.uploadAndProcessImport({
        selfTestId,
        classId: typeof body.classId === 'string' ? body.classId : undefined,
        subjectId: typeof body.subjectId === 'string' ? body.subjectId : undefined,
        chapterId: typeof body.chapterId === 'string' ? body.chapterId : undefined,
        questionPdfName: qFile?.originalname || body.questionPdfName,
        questionPdfBuffer: qFile?.buffer,
        questionPdfBase64: qFile ? undefined : body.questionPdfBase64,
        answerPdfName: aFile?.originalname || body.answerPdfName,
        answerPdfBuffer: aFile?.buffer,
        answerPdfBase64: aFile ? undefined : body.answerPdfBase64,
        notes: typeof body.notes === 'string' ? body.notes : undefined,
        forceReimport,
        adminUserId: req.user?.id,
      });
      res.status(201).json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to upload and process Question Bank PDF.');
    }
  }

  static async reprocessVersion(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.reprocessVersion(
        String(req.params.versionId),
        req.user?.id
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to reprocess Question Bank PDF.');
    }
  }

  static async listVersions(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.listVersions(String(req.params.selfTestId));
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to fetch Question Bank versions.');
    }
  }

  static async listImports(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.listImports(String(req.params.selfTestId));
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to fetch PDF import history.');
    }
  }

  static async listQuestions(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.listQuestions(String(req.params.versionId), {
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        onlyFlagged: req.query.onlyFlagged === 'true',
      });
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to fetch questions.');
    }
  }

  static async updateQuestion(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.updateQuestion(
        String(req.params.questionId),
        req.body || {},
        req.user?.id
      );
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to update question.');
    }
  }

  static async bulkVerifyQuestions(req: AuthenticatedRequest, res: Response) {
    try {
      const versionId = String(req.params.versionId);
      const questionIds = Array.isArray(req.body?.questionIds) ? req.body.questionIds : [];
      const status = req.body?.status === 'rejected' ? 'rejected' : 'verified';
      const data = await SelfTestService.bulkVerifyQuestions(
        versionId,
        questionIds,
        status,
        req.user?.id
      );
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to verify questions.');
    }
  }

  static async publishVersion(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.publishVersion(
        String(req.params.selfTestId),
        String(req.params.versionId),
        req.user?.id
      );
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to publish Question Bank version.');
    }
  }

  static async unpublishTest(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.unpublishTest(String(req.params.selfTestId));
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to unpublish chapter test.');
    }
  }

  static async getAdminAnalytics(_req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.getAdminAnalytics();
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to fetch Self Test analytics.');
    }
  }

  // ---------------- STUDENT ----------------

  static async getStudentCatalog(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.getStudentCatalog(req.user!.id);
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to fetch available self tests.');
    }
  }

  static async startOrResumeAttempt(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.startOrResumeAttempt(
        req.user!.id,
        String(req.params.chapterId)
      );
      res.status(data.resumed ? 200 : 201).json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to start self test attempt.');
    }
  }

  static async getAttemptQuestions(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.getAttemptQuestions(
        req.user!.id,
        String(req.params.attemptId)
      );
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to load attempt questions.');
    }
  }

  static async saveAnswer(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.saveAttemptAnswer(
        req.user!.id,
        String(req.params.attemptId),
        req.body || {}
      );
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to save answer.');
    }
  }

  static async submitAttempt(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.submitAttempt(
        req.user!.id,
        String(req.params.attemptId)
      );
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to submit self test.');
    }
  }

  static async getAttemptResult(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.getAttemptResultAndReview(
        req.user!.id,
        String(req.params.attemptId)
      );
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to load test result and answer review.');
    }
  }

  static async getStudentPerformance(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await SelfTestService.getStudentPerformance(req.user!.id);
      res.json({ success: true, data });
    } catch (err) {
      handleErr(res, err, 'Failed to load performance analytics.');
    }
  }
}
