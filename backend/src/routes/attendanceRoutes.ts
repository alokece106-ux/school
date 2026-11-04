// ============================================
// JPID PUBLIC SCHOOL — Attendance Routes
// ============================================

import { Router } from 'express';
import { AttendanceController } from '../controllers/attendanceController.js';
import { requireAdminAuth, requireRole } from '../middleware/adminAuthMiddleware.js';

const router = Router();

// Administrative Attendance Overview Endpoints
router.get('/summary', requireAdminAuth, AttendanceController.getSummary);
router.get('/classes', requireAdminAuth, AttendanceController.getClassSummaries);

// Detailed Class Attendance & Editing (Admin & Teacher authorized)
router.get('/class/:classId', requireRole(['admin', 'teacher']), AttendanceController.getClassDetails);
router.post('/save', requireRole(['admin', 'teacher']), AttendanceController.saveAttendance);

export default router;

