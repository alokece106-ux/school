// ============================================
// JPID PUBLIC SCHOOL — Teacher Controller
// ============================================
// Express HTTP controller for teacher directory queries
// and administrator management endpoints.
// ============================================

import type { Request, Response } from 'express';
import { TeacherService } from '../services/teacherService.js';

export const TeacherController = {
  /**
   * GET /api/teachers
   * Public/Authenticated: Retrieves active faculty list
   */
  getActiveTeachers: async (_req: Request, res: Response): Promise<void> => {
    try {
      const teachers = await TeacherService.getActiveTeachers();
      res.status(200).json({
        success: true,
        data: teachers,
      });
    } catch (error: any) {
      console.error('[TeacherController] getActiveTeachers error:', error?.message || error);
      res.status(500).json({
        success: false,
        message: error?.message || 'Failed to retrieve teachers.',
      });
    }
  },

  /**
   * GET /api/teachers/admin/all
   * Admin only: Retrieves all teachers (active and inactive)
   */
  getAllTeachersAdmin: async (_req: Request, res: Response): Promise<void> => {
    try {
      const teachers = await TeacherService.getAllTeachersAdmin();
      res.status(200).json({
        success: true,
        data: teachers,
      });
    } catch (error: any) {
      console.error('[TeacherController] getAllTeachersAdmin error:', error?.message || error);
      res.status(500).json({
        success: false,
        message: error?.message || 'Failed to retrieve teachers for admin.',
      });
    }
  },

  /**
   * GET /api/teachers/:id
   */
  getById: async (req: Request, res: Response): Promise<void> => {
    try {
      const id = String(req.params.id);
      const teacher = await TeacherService.getTeacherById(id);
      if (!teacher) {
        res.status(404).json({
          success: false,
          message: 'Teacher not found.',
        });
        return;
      }
      res.status(200).json({
        success: true,
        data: teacher,
      });
    } catch (error: any) {
      console.error('[TeacherController] getById error:', error?.message || error);
      res.status(500).json({
        success: false,
        message: error?.message || 'Failed to retrieve teacher details.',
      });
    }
  },

  /**
   * POST /api/teachers
   * Admin only: Creates a new teacher record
   */
  create: async (req: Request, res: Response): Promise<void> => {
    try {
      const created = await TeacherService.createTeacher(req.body);
      res.status(201).json({
        success: true,
        message: 'Teacher added successfully.',
        data: created,
      });
    } catch (error: any) {
      console.error('[TeacherController] create error:', error?.message || error);
      res.status(400).json({
        success: false,
        message: error?.message || 'Failed to create teacher record.',
      });
    }
  },

  /**
   * PUT /api/teachers/:id
   * Admin only: Updates existing teacher record
   */
  update: async (req: Request, res: Response): Promise<void> => {
    try {
      const id = String(req.params.id);
      const updated = await TeacherService.updateTeacher(id, req.body);
      res.status(200).json({
        success: true,
        message: 'Teacher details updated successfully.',
        data: updated,
      });
    } catch (error: any) {
      console.error('[TeacherController] update error:', error?.message || error);
      res.status(400).json({
        success: false,
        message: error?.message || 'Failed to update teacher record.',
      });
    }
  },

  /**
   * DELETE /api/teachers/:id
   * Admin only: Deletes teacher record
   */
  delete: async (req: Request, res: Response): Promise<void> => {
    try {
      const id = String(req.params.id);
      await TeacherService.deleteTeacher(id);
      res.status(200).json({
        success: true,
        message: 'Teacher removed successfully.',
      });
    } catch (error: any) {
      console.error('[TeacherController] delete error:', error?.message || error);
      res.status(400).json({
        success: false,
        message: error?.message || 'Failed to delete teacher record.',
      });
    }
  },
};
