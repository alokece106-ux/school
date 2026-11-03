// ============================================
// JPID PUBLIC SCHOOL — Admin Account Management Routes
// ============================================
// Administrative endpoints for account provisioning,
// auth linking, deactivation, and reactivation.
//
// Security Constraints:
// - All routes are guarded by `requireAdminAuth`.
// - Requester must present a valid Supabase Bearer token.
// - Database profile must exist with role = 'admin' and is_active = true.
// ============================================

import { Router } from 'express';
import { AdminAccountController } from '../controllers/adminAccountController.js';
import { requireAdminAuth } from '../middleware/adminAuthMiddleware.js';

const router = Router();

// Enforce admin-only authorization across all routes in this router
router.use(requireAdminAuth);

// Student account provisioning & linking
router.post('/students/:studentId/account', AdminAccountController.createStudentAccount);
router.post('/students/:studentId/link', AdminAccountController.linkStudent);

// Teacher account provisioning, linking & reset
router.post('/teachers/:teacherId/account', AdminAccountController.createTeacherAccount);
router.post('/teachers/:teacherId/link', AdminAccountController.linkTeacher);
router.post('/teachers/:teacherId/reset-password', AdminAccountController.resetTeacherPassword);

// Privileged admin account creation
router.post('/account', AdminAccountController.createAdminAccount);

// Account lifecycle: deactivate & reactivate
router.post('/users/:userId/deactivate', AdminAccountController.deactivateUser);
router.post('/users/:userId/reactivate', AdminAccountController.reactivateUser);

// Phase 3 — Student account management
router.post('/students/bulk-provision', AdminAccountController.bulkProvisionStudents);
router.post('/students/:studentId/reset-password', AdminAccountController.resetStudentPassword);
router.get('/students/:studentId/account-status', AdminAccountController.getStudentAccountStatus);

export default router;
