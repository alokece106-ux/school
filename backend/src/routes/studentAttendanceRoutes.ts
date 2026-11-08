// ============================================
// JPID PUBLIC SCHOOL — Student Attendance Routes
// ============================================

import { Router } from 'express';
import { AttendanceController } from '../controllers/attendanceController.js';
import { requireRole } from '../middleware/adminAuthMiddleware.js';

const router = Router();

// Student-scoped attendance endpoints
router.get('/summary', requireRole(['student']), AttendanceController.getMyAttendanceSummary);
router.get('/records', requireRole(['student']), AttendanceController.getMyAttendanceRecords);

export default router;

