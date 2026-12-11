// ============================================
// JPID PUBLIC SCHOOL — Admin Account Controller
// ============================================
// Handles administrative account provisioning requests.
//
// Security Constraints:
// - All routes in this controller MUST be guarded by `requireAdminAuth`.
// - The requester's verified role ('admin') is confirmed by JWT token verification.
// - Client-supplied role escalation is strictly impossible.
// - Passwords and server-side secret keys are NEVER logged or leaked.
// ============================================

import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/adminAuthMiddleware.js';
import { AccountService } from '../services/accountService.js';
import { NotificationService } from '../services/notificationService.js';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

export class AdminAccountController {
  /**
   * Provision an authentication account for an existing student.
   * POST /api/admin/students/:studentId/account
   */
  static async createStudentAccount(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const studentId = (req.params.studentId as string || '').trim();
      const { email, password, sendInvite } = req.body || {};

      if (!studentId) {
        res.status(400).json({
          success: false,
          message: 'Student ID parameter is required.',
        });
        return;
      }

      const result = await AccountService.createStudentAccount({
        studentId,
        email: typeof email === 'string' ? email : undefined,
        password: typeof password === 'string' ? password : undefined,
        sendInvite: Boolean(sendInvite),
      });

      if (!result.success) {
        const statusCode =
          result.error?.includes('not found') ? 404 :
          result.error?.includes('already linked') || result.error?.includes('already associated') ? 409 :
          400;

        res.status(statusCode).json({
          success: false,
          message: result.error || 'Failed to provision student account.',
          details: result.details,
        });
        return;
      }

      res.status(201).json({
        success: true,
        message: 'Student authentication account provisioned successfully.',
        data: result.user,
      });
    } catch (err: any) {
      console.error('Error in AdminAccountController.createStudentAccount:', err);
      res.status(500).json({
        success: false,
        message: 'Internal server error during student account provisioning.',
      });
    }
  }

  /**
   * Provision an authentication account for an existing teacher.
   * POST /api/admin/teachers/:teacherId/account
   */
  static async createTeacherAccount(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const teacherId = (req.params.teacherId as string || '').trim();
      const { email, password, sendInvite } = req.body || {};

      if (!teacherId) {
        res.status(400).json({
          success: false,
          message: 'Teacher ID parameter is required.',
        });
        return;
      }

      const result = await AccountService.createTeacherAccount({
        teacherId,
        email: typeof email === 'string' ? email : undefined,
        password: typeof password === 'string' ? password : undefined,
        sendInvite: Boolean(sendInvite),
      });

      if (!result.success) {
        const statusCode =
          result.error?.includes('not found') ? 404 :
          result.error?.includes('already linked') || result.error?.includes('already associated') ? 409 :
          400;

        res.status(statusCode).json({
          success: false,
          message: result.error || 'Failed to provision teacher account.',
          details: result.details,
        });
        return;
      }

      res.status(201).json({
        success: true,
        message: 'Teacher authentication account provisioned successfully.',
        data: result.user,
      });
    } catch (err: any) {
      console.error('Error in AdminAccountController.createTeacherAccount:', err);
      res.status(500).json({
        success: false,
        message: 'Internal server error during teacher account provisioning.',
      });
    }
  }

  /**
   * Provision a new administrator account.
   * POST /api/admin/account
   * Strictly requires an existing verified admin session.
   */
  static async createAdminAccount(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { email, displayName, password, sendInvite } = req.body || {};

      if (!email || typeof email !== 'string' || !email.includes('@')) {
        res.status(400).json({
          success: false,
          message: 'Valid email is required for admin account.',
        });
        return;
      }

      if (!displayName || typeof displayName !== 'string' || displayName.trim().length === 0) {
        res.status(400).json({
          success: false,
          message: 'Display name is required for admin account.',
        });
        return;
      }

      const result = await AccountService.createAdminAccount({
        email,
        displayName,
        password: typeof password === 'string' ? password : undefined,
        sendInvite: Boolean(sendInvite),
      });

      if (!result.success) {
        const statusCode = result.error?.includes('already associated') ? 409 : 400;
        res.status(statusCode).json({
          success: false,
          message: result.error || 'Failed to provision admin account.',
          details: result.details,
        });
        return;
      }

      res.status(201).json({
        success: true,
        message: 'Administrator account provisioned successfully.',
        data: result.user,
      });
    } catch (err: any) {
      console.error('Error in AdminAccountController.createAdminAccount:', err);
      res.status(500).json({
        success: false,
        message: 'Internal server error during admin account provisioning.',
      });
    }
  }

  /**
   * Link an existing student record to an existing Auth user.
   * POST /api/admin/students/:studentId/link
   */
  static async linkStudent(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const studentId = (req.params.studentId as string || '').trim();
      const { authUserId } = req.body || {};

      if (!studentId || !authUserId) {
        res.status(400).json({
          success: false,
          message: 'Both studentId and authUserId are required.',
        });
        return;
      }

      const result = await AccountService.linkStudentToAuthUser(studentId, authUserId);
      if (!result.success) {
        res.status(400).json({
          success: false,
          message: result.error || 'Failed to link student account.',
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: 'Student successfully linked to authentication user.',
      });
    } catch (err: any) {
      console.error('Error in AdminAccountController.linkStudent:', err);
      res.status(500).json({
        success: false,
        message: 'Internal server error during student linking.',
      });
    }
  }

  /**
   * Link an existing teacher record to an existing Auth user.
   * POST /api/admin/teachers/:teacherId/link
   */
  static async linkTeacher(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const teacherId = (req.params.teacherId as string || '').trim();
      const { authUserId } = req.body || {};

      if (!teacherId || !authUserId) {
        res.status(400).json({
          success: false,
          message: 'Both teacherId and authUserId are required.',
        });
        return;
      }

      const result = await AccountService.linkTeacherToAuthUser(teacherId, authUserId);
      if (!result.success) {
        res.status(400).json({
          success: false,
          message: result.error || 'Failed to link teacher account.',
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: 'Teacher successfully linked to authentication user.',
      });
    } catch (err: any) {
      console.error('Error in AdminAccountController.linkTeacher:', err);
      res.status(500).json({
        success: false,
        message: 'Internal server error during teacher linking.',
      });
    }
  }

  /**
   * Deactivate an application account.
   * POST /api/admin/users/:userId/deactivate
   */
  static async deactivateUser(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = (req.params.userId as string || '').trim();

      if (!userId) {
        res.status(400).json({
          success: false,
          message: 'User ID parameter is required.',
        });
        return;
      }

      // Safeguard: Prevent admin from locking out their own active session
      if (req.user?.id === userId) {
        res.status(400).json({
          success: false,
          message: 'Action rejected: An administrator cannot deactivate their own active session.',
        });
        return;
      }

      const result = await AccountService.deactivateAccount(userId);
      if (!result.success) {
        res.status(result.error?.includes('not found') ? 404 : 400).json({
          success: false,
          message: result.error || 'Failed to deactivate account.',
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: result.message || 'Account successfully deactivated.',
      });
    } catch (err: any) {
      console.error('Error in AdminAccountController.deactivateUser:', err);
      res.status(500).json({
        success: false,
        message: 'Internal server error during account deactivation.',
      });
    }
  }

  /**
   * Reactivate a previously deactivated account.
   * POST /api/admin/users/:userId/reactivate
   */
  static async reactivateUser(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = (req.params.userId as string || '').trim();

      if (!userId) {
        res.status(400).json({
          success: false,
          message: 'User ID parameter is required.',
        });
        return;
      }

      const result = await AccountService.reactivateAccount(userId);
      if (!result.success) {
        res.status(result.error?.includes('not found') ? 404 : 400).json({
          success: false,
          message: result.error || 'Failed to reactivate account.',
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: result.message || 'Account successfully reactivated.',
      });
    } catch (err: any) {
      console.error('Error in AdminAccountController.reactivateUser:', err);
      res.status(500).json({
        success: false,
        message: 'Internal server error during account reactivation.',
      });
    }
  }

  // ======================================================
  // PHASE 3 — Student Account Management Endpoints
  // ======================================================

  /**
   * Bulk-provisions student Auth accounts for all unprovisioned students.
   * POST /api/admin/students/bulk-provision
   */
  static async bulkProvisionStudents(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const result = await AccountService.bulkProvisionStudents();

      if (!result.success) {
        res.status(500).json({
          success: false,
          message: result.error || 'Bulk provisioning failed.',
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: `Bulk provisioning complete. Provisioned: ${result.provisioned}, Skipped: ${result.skipped}, Failed: ${result.failed.length}, No Mobile: ${result.noMobile.length}`,
        data: {
          total: result.total,
          provisioned: result.provisioned,
          skipped: result.skipped,
          failed: result.failed,
          noMobile: result.noMobile,
        },
      });
    } catch (err: any) {
      console.error('Error in AdminAccountController.bulkProvisionStudents:', err);
      res.status(500).json({
        success: false,
        message: 'Internal server error during bulk provisioning.',
      });
    }
  }

  /**
   * Resets a student's password to their registered mobile number.
   * POST /api/admin/students/:studentId/reset-password
   */
  static async resetStudentPassword(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const studentId = (req.params.studentId as string || '').trim();

      if (!studentId) {
        res.status(400).json({
          success: false,
          message: 'Student ID parameter is required.',
        });
        return;
      }

      const result = await AccountService.resetStudentPassword(studentId);

      if (!result.success) {
        const statusCode =
          result.error?.includes('not found') ? 404 :
          result.error?.includes('no provisioned') ? 409 :
          400;
        res.status(statusCode).json({
          success: false,
          message: result.error || 'Failed to reset student password.',
        });
        return;
      }

      if (isSupabaseConfigured) {
        void supabase
          .from('students')
          .select('user_id')
          .eq('id', studentId)
          .maybeSingle()
          .then(({ data }) => {
            if (data?.user_id) {
              void NotificationService.notifyAccountSecurityUpdate({
                userId: data.user_id,
                role: 'student',
                title: 'Student Password Reset by Admin',
                message:
                  'Your portal password was reset to your registered mobile number by the school administrator. Please set a new password soon.',
                eventKey: `pwd_reset_student:${data.user_id}:${Date.now()}`,
              });
            }
          });
      }

      res.status(200).json({
        success: true,
        message: result.message || 'Password reset successfully.',
      });
    } catch (err: any) {
      console.error('Error in AdminAccountController.resetStudentPassword:', err);
      res.status(500).json({
        success: false,
        message: 'Internal server error during password reset.',
      });
    }
  }

  /**
   * Resets a teacher's password to their registered mobile number.
   * POST /api/admin/teachers/:teacherId/reset-password
   */
  static async resetTeacherPassword(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const teacherId = (req.params.teacherId as string || '').trim();

      if (!teacherId) {
        res.status(400).json({
          success: false,
          message: 'Teacher ID parameter is required.',
        });
        return;
      }

      const result = await AccountService.resetTeacherPassword(teacherId);

      if (!result.success) {
        const statusCode =
          result.error?.includes('not found') ? 404 :
          result.error?.includes('no provisioned') ? 409 :
          400;
        res.status(statusCode).json({
          success: false,
          message: result.error || 'Failed to reset teacher password.',
        });
        return;
      }

      if (isSupabaseConfigured) {
        void supabase
          .from('teachers')
          .select('user_id')
          .eq('id', teacherId)
          .maybeSingle()
          .then(({ data }) => {
            if (data?.user_id) {
              void NotificationService.notifyAccountSecurityUpdate({
                userId: data.user_id,
                role: 'teacher',
                title: 'Teacher Password Reset by Admin',
                message:
                  'Your portal password was reset by the school administrator. Please update your password in your Teacher Profile.',
                eventKey: `pwd_reset_teacher:${data.user_id}:${Date.now()}`,
              });
            }
          });
      }

      res.status(200).json({
        success: true,
        message: result.message || 'Teacher password reset successfully.',
      });
    } catch (err: any) {
      console.error('Error in AdminAccountController.resetTeacherPassword:', err);
      res.status(500).json({
        success: false,
        message: 'Internal server error during teacher password reset.',
      });
    }
  }

  /**
   * Returns account status for a single student.
   * GET /api/admin/students/:studentId/account-status
   */
  static async getStudentAccountStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const studentId = (req.params.studentId as string || '').trim();

      if (!studentId) {
        res.status(400).json({
          success: false,
          message: 'Student ID parameter is required.',
        });
        return;
      }

      const result = await AccountService.getStudentAccountStatus(studentId);

      if (!result.success) {
        res.status(result.error?.includes('not found') ? 404 : 500).json({
          success: false,
          message: result.error || 'Failed to retrieve account status.',
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: result.data,
      });
    } catch (err: any) {
      console.error('Error in AdminAccountController.getStudentAccountStatus:', err);
      res.status(500).json({
        success: false,
        message: 'Internal server error while fetching account status.',
      });
    }
  }
}
