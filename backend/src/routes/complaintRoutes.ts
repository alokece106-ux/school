// ============================================
// JPID PUBLIC SCHOOL — Complaint Routes
// ============================================
// Protected endpoints for complaint submissions,
// user tracking, and administrative resolution.
// ============================================

import { Router } from 'express';
import { ComplaintController } from '../controllers/complaintController.js';
import {
  requireRole,
  requireAdminAuth,
} from '../middleware/adminAuthMiddleware.js';

const router = Router();

// Allowed roles for submitting/viewing complaints: Student, Teacher, Admin
const requireComplaintAuth = requireRole(['student', 'teacher', 'admin']);

// 1. Fetch authenticated student's profile for form autofill
router.get('/student-profile', requireComplaintAuth, ComplaintController.getStudentProfile);

// 2. Fetch authenticated user's own submitted complaints
router.get('/my', requireComplaintAuth, ComplaintController.getMyComplaints);

// 3. Submit a new complaint (Student, Teacher, Admin)
router.post('/', requireComplaintAuth, ComplaintController.submit);

// 4. Admin Complaint Management (Admin ONLY)
router.get('/', requireAdminAuth, ComplaintController.getAll);

// 5. Get single complaint details (Admin or owner)
router.get('/:id', requireComplaintAuth, ComplaintController.getById);

// 6. Update complaint status (Admin ONLY)
router.patch('/:id/status', requireAdminAuth, ComplaintController.updateStatus);

export default router;
