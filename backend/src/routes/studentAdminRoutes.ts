// ============================================
// JPID PUBLIC SCHOOL — Student Admin Routes
// ============================================
// Admin endpoints for student directory, profile creation,
// updates, deactivation, and authentication account provisioning.
// Guarded strictly by `requireAdminAuth`.
// ============================================

import { Router } from 'express';
import { StudentAdminController } from '../controllers/studentAdminController.js';
import { AdminAccountController } from '../controllers/adminAccountController.js';
import { requireAdminAuth, requireRole } from '../middleware/adminAuthMiddleware.js';

const router = Router();

// Academic master (class/section metadata) — accessible to school administrators and teachers
router.get('/academic-master', requireRole(['admin', 'teacher']), StudentAdminController.getAcademicMaster);
// Full student records & PII — strictly require school administrator role
router.get('/', requireAdminAuth, StudentAdminController.list);
router.get('/:id', requireAdminAuth, StudentAdminController.getById);

// State-altering administrative endpoints — strictly require school administrator role
router.post('/', requireAdminAuth, StudentAdminController.create);
router.put('/:id', requireAdminAuth, StudentAdminController.update);
router.post('/:id/deactivate', requireAdminAuth, StudentAdminController.deactivate);
router.delete('/:id', requireAdminAuth, StudentAdminController.delete);

// Student portal account provisioning & linking — strictly require school administrator role
router.post('/:studentId/account', requireAdminAuth, AdminAccountController.createStudentAccount);
router.post('/:studentId/link', requireAdminAuth, AdminAccountController.linkStudent);

export default router;
