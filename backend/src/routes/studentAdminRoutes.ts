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
import { requireAdminAuth } from '../middleware/adminAuthMiddleware.js';

const router = Router();

// Enforce admin-only authorization across all routes in this router
router.use(requireAdminAuth);

// Student master data CRUD
router.get('/academic-master', StudentAdminController.getAcademicMaster);
router.get('/', StudentAdminController.list);
router.get('/:id', StudentAdminController.getById);
router.post('/', StudentAdminController.create);
router.put('/:id', StudentAdminController.update);
router.post('/:id/deactivate', StudentAdminController.deactivate);

// Student portal account provisioning & linking
router.post('/:studentId/account', AdminAccountController.createStudentAccount);
router.post('/:studentId/link', AdminAccountController.linkStudent);

export default router;
