// ============================================
// JPID PUBLIC SCHOOL — Fee Management Routes
// ============================================
// Protected endpoints for fee management, student ledger,
// payment history, itemized allocations, and financial dashboards.
// ============================================

import { Router } from 'express';
import { FeeController } from '../controllers/feeController.js';
import { requireAuth, requireAdminAuth, requireRole } from '../middleware/adminAuthMiddleware.js';

const router = Router();

// 1. Admin Dashboard, Directory Search & Defaulter Reports (Admin ONLY)
router.get('/dashboard', requireAdminAuth, FeeController.getDashboard);
router.get('/students', requireAdminAuth, FeeController.searchStudents);
router.get('/defaulters', requireAdminAuth, FeeController.getDefaulters);

// 2. Student Own Fee Profile (Authenticated Student ONLY — identity derived server-side from auth.uid())
router.get('/me', requireRole(['student']), FeeController.getMyStudentProfile);
router.get('/students/me', requireRole(['student']), FeeController.getMyStudentProfile);

// 3. Admin Student Fee Profile Lookup by ID or Admission Number (Admin ONLY)
router.get('/students/:id', requireAdminAuth, FeeController.getStudentProfile);

// 4. Receipt Number Auto-Generation (Admin ONLY)
router.get('/next-receipt', requireAdminAuth, FeeController.getNextReceiptNumber);

// 5. Payment Transactions & Receipt Details
router.get('/payments', requireAdminAuth, FeeController.getRecentPayments);
router.get('/payments/:id', requireAuth, FeeController.getPaymentDetails);

// 5. Admin Payment Recording
router.post('/payments', requireAdminAuth, FeeController.recordPayment);

// 6. Admin Database Synchronization & Fee Assignment Reconciliation
router.post('/sync', requireAdminAuth, FeeController.syncAndReconcile);

export default router;
