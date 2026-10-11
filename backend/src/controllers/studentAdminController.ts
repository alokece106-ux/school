// ============================================
// JPID PUBLIC SCHOOL — Student Admin Controller
// ============================================
// Administrative controller for student master data operations.
// Guarded strictly by `requireAdminAuth`.
// ============================================

import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/adminAuthMiddleware.js';
import { StudentAdminService } from '../services/studentAdminService.js';

export class StudentAdminController {
  /**
   * GET /api/admin/students
   * Lists students with pagination, search, and active filtering.
   */
  static async list(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const page = parseInt(req.query.page as string, 10) || 1;
      const limit = parseInt(req.query.limit as string, 10) || 20;
      const search = (req.query.search as string) || undefined;
      const accountStatus = (req.query.accountStatus as any) || undefined;
      const isActive =
        req.query.isActive === 'true'
          ? true
          : req.query.isActive === 'false'
          ? false
          : undefined;

      const result = await StudentAdminService.listStudents({
        page,
        limit,
        search,
        isActive,
        accountStatus,
      });

      if (!result.success) {
        res.status(500).json({ success: false, message: result.error });
        return;
      }

      res.status(200).json({
        success: true,
        data: result.data,
        pagination: result.pagination,
        stats: result.stats,
      });
    } catch (err: any) {
      console.error('Error in StudentAdminController.list:', err);
      res.status(500).json({ success: false, message: 'Internal server error while listing students.' });
    }
  }

  /**
   * GET /api/admin/students/:id
   * Retrieves single student details and academic trajectory.
   */
  static async getById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = (req.params.id as string || '').trim();
      if (!id) {
        res.status(400).json({ success: false, message: 'Student ID is required.' });
        return;
      }

      const result = await StudentAdminService.getStudentById(id);
      if (!result.success) {
        res.status(result.error?.includes('not found') ? 404 : 500).json({
          success: false,
          message: result.error,
        });
        return;
      }

      res.status(200).json({ success: true, data: result.data });
    } catch (err: any) {
      console.error('Error in StudentAdminController.getById:', err);
      res.status(500).json({ success: false, message: 'Internal server error while retrieving student.' });
    }
  }

  /**
   * POST /api/admin/students
   * Creates a new student master record.
   */
  static async create(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        admissionNumber,
        fullName,
        dateOfBirth,
        gender,
        fatherGuardianName,
        motherName,
        contactPhone,
        address,
        religion,
        caste,
        dateOfAdmission,
        sessionId,
        classId,
        sectionId,
        rollNumber,
      } = req.body || {};

      if (!admissionNumber || !fullName) {
        res.status(400).json({
          success: false,
          message: 'Both admissionNumber and fullName are required.',
        });
        return;
      }

      const result = await StudentAdminService.createStudent({
        admissionNumber: parseInt(admissionNumber, 10),
        fullName: String(fullName),
        dateOfBirth,
        gender,
        fatherGuardianName,
        motherName,
        contactPhone,
        address,
        religion,
        caste,
        dateOfAdmission,
        sessionId,
        classId,
        sectionId,
        rollNumber: rollNumber ? parseInt(rollNumber, 10) : undefined,
      });

      if (!result.success) {
        res.status(result.error?.includes('already belongs') ? 409 : 400).json({
          success: false,
          message: result.error,
        });
        return;
      }

      res.status(201).json({
        success: true,
        message: 'Student record created successfully.',
        data: result.data,
      });
    } catch (err: any) {
      console.error('Error in StudentAdminController.create:', err);
      res.status(500).json({ success: false, message: 'Internal server error while creating student.' });
    }
  }

  /**
   * PUT /api/admin/students/:id
   * Updates student details.
   */
  static async update(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = (req.params.id as string || '').trim();
      if (!id) {
        res.status(400).json({ success: false, message: 'Student ID is required.' });
        return;
      }

      const result = await StudentAdminService.updateStudent(id, req.body || {});
      if (!result.success) {
        res.status(400).json({ success: false, message: result.error });
        return;
      }

      res.status(200).json({
        success: true,
        message: 'Student record updated successfully.',
        data: result.data,
      });
    } catch (err: any) {
      console.error('Error in StudentAdminController.update:', err);
      res.status(500).json({ success: false, message: 'Internal server error while updating student.' });
    }
  }

  /**
   * POST /api/admin/students/:id/deactivate
   * Deactivates student record without deleting historical data.
   */
  static async deactivate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = (req.params.id as string || '').trim();
      if (!id) {
        res.status(400).json({ success: false, message: 'Student ID is required.' });
        return;
      }

      const result = await StudentAdminService.deactivateStudent(id);
      if (!result.success) {
        res.status(result.error?.includes('not found') ? 404 : 400).json({
          success: false,
          message: result.error,
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: result.message || 'Student deactivated successfully.',
      });
    } catch (err: any) {
      console.error('Error in StudentAdminController.deactivate:', err);
      res.status(500).json({ success: false, message: 'Internal server error while deactivating student.' });
    }
  }
}
