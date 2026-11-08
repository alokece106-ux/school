// ============================================
// JPID PUBLIC SCHOOL — Attendance Controller
// ============================================

import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/adminAuthMiddleware.js';
import { AttendanceService } from '../services/attendanceService.js';

/**
 * Resolves current date in Indian Standard Time (Asia/Kolkata) as YYYY-MM-DD
 */
function getIndiaTodayDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export class AttendanceController {
  /**
   * GET /api/admin/attendance/summary?date=YYYY-MM-DD
   * Overall school attendance summary for selected date.
   */
  static async getSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const today = getIndiaTodayDate();
      const date = (req.query.date as string) || today;

      const summary = await AttendanceService.getSchoolSummary(date);
      res.status(200).json({
        success: true,
        data: summary,
      });
    } catch (err: any) {
      console.error('[AttendanceController.getSummary]', err);
      res.status(500).json({
        success: false,
        message: err?.message || 'Failed to retrieve attendance summary.',
      });
    }
  }

  /**
   * GET /api/admin/attendance/classes?date=YYYY-MM-DD
   * Class-wise attendance summary cards for selected date.
   */
  static async getClassSummaries(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const today = getIndiaTodayDate();
      const date = (req.query.date as string) || today;

      const summaries = await AttendanceService.getClassSummaries(date);
      res.status(200).json({
        success: true,
        data: summaries,
      });
    } catch (err: any) {
      console.error('[AttendanceController.getClassSummaries]', err);
      res.status(500).json({
        success: false,
        message: err?.message || 'Failed to retrieve class attendance summaries.',
      });
    }
  }

  /**
   * GET /api/admin/attendance/class/:classId?date=YYYY-MM-DD&sectionId=...
   * Detailed roster for a specific class on selected date.
   */
  static async getClassDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const classId = String(req.params.classId);
      const today = getIndiaTodayDate();
      const date = (req.query.date as string) || today;
      const sectionId = req.query.sectionId as string | undefined;

      if (!classId || classId === 'undefined') {
        res.status(400).json({
          success: false,
          message: 'Class ID is required.',
        });
        return;
      }

      const details = await AttendanceService.getClassAttendanceDetails(classId, date, sectionId);
      res.status(200).json({
        success: true,
        data: details,
      });
    } catch (err: any) {
      console.error('[AttendanceController.getClassDetails]', err);
      res.status(500).json({
        success: false,
        message: err?.message || 'Failed to retrieve class attendance details.',
      });
    }
  }

  /**
   * POST /api/admin/attendance/save
   * Save or update attendance records for a class on a date.
   * Can be submitted by Admin or Teacher.
   */
  static async saveAttendance(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { date, classId, sectionId, records } = req.body;

      if (!date || !classId || !Array.isArray(records)) {
        res.status(400).json({
          success: false,
          message: 'Missing required parameters: date, classId, and records array.',
        });
        return;
      }

      // Validate records
      for (const r of records) {
        if (!r.studentId || !['present', 'absent'].includes(r.status)) {
          res.status(400).json({
            success: false,
            message: `Invalid attendance item for student ${r.studentId}. Status must be 'present' or 'absent'.`,
          });
          return;
        }
      }

      const markedByUserId = req.user?.id || req.profile?.user_id || undefined;

      const result = await AttendanceService.saveAttendance({
        date,
        classId,
        sectionId,
        records,
        markedByUserId,
      });

      res.status(200).json(result);
    } catch (err: any) {
      console.error('[AttendanceController.saveAttendance]', err);
      res.status(500).json({
        success: false,
        message: err?.message || 'Failed to save attendance records.',
      });
    }
  }
}
