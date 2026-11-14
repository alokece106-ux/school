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

// Student master data queries — accessible to school administrators and authenticated teachers
router.get('/academic-master', requireRole(['admin', 'teacher']), StudentAdminController.getAcademicMaster);
router.get('/', requireRole(['admin', 'teacher']), StudentAdminController.list);
router.get('/:id', requireRole(['admin', 'teacher']), StudentAdminController.getById);

// State-altering administrative endpoints — strictly require school administrator role
router.post('/', requireAdminAuth, StudentAdminController.create);
router.put('/:id', requireAdminAuth, StudentAdminController.update);
router.post('/:id/deactivate', requireAdminAuth, StudentAdminController.deactivate);
router.delete('/:id', requireAdminAuth, StudentAdminController.delete);

// Student portal account provisioning & linking — strictly require school administrator role
router.post('/:studentId/account', requireAdminAuth, AdminAccountController.createStudentAccount);
router.post('/:studentId/link', requireAdminAuth, AdminAccountController.linkStudent);

export default router;
