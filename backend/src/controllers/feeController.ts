// ============================================
// JPID PUBLIC SCHOOL — Fee Management Controller
// ============================================
// Handles HTTP request validation, authentication context,
// and delegation to FeeService.
// ============================================

import type { Response } from 'express';
import { FeeService } from '../services/feeService.js';
import type { AuthenticatedRequest } from '../middleware/adminAuthMiddleware.js';

export class FeeController {
  /**
   * GET /api/fees/dashboard
   * Returns aggregated fee metrics, class-wise, and month-wise summaries.
   */
  static async getDashboard(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const result = await FeeService.getDashboardMetrics();
      res.status(200).json(result);
    } catch (error) {
      console.error('Error fetching fee dashboard metrics:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve fee dashboard metrics.',
      });
    }
  }

  /**
   * GET /api/fees/students
   * Searches students with fee summaries, filtering, and pagination.
   */
  static async searchStudents(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { search, class: className, section, feeStatus, page, limit } = req.query;

      const result = await FeeService.searchStudents({
        search: typeof search === 'string' ? search : undefined,
        class: typeof className === 'string' ? className : undefined,
        section: typeof section === 'string' ? section : undefined,
        feeStatus: typeof feeStatus === 'string' ? (feeStatus as any) : undefined,
        page: typeof page === 'string' ? parseInt(page, 10) : undefined,
        limit: typeof limit === 'string' ? parseInt(limit, 10) : undefined,
      });

      res.status(200).json(result);
    } catch (error) {
      console.error('Error searching student fees:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to search student fee directory.',
      });
    }
  }

  /**
   * GET /api/fees/students/:id
   * Retrieves complete student fee profile (summary, structure, month-wise ledger, payments).
   */
  static async getStudentProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const paramId = req.params.id;
      const studentIdOrAdm = Array.isArray(paramId) ? paramId[0] : paramId;
      if (!studentIdOrAdm) {
        res.status(400).json({ success: false, message: 'Student ID or admission number is required.' });
        return;
      }

      const result = await FeeService.getStudentFeeProfile(studentIdOrAdm);

      if (!result.success) {
        res.status(404).json({ success: false, message: result.error });
        return;
      }

      res.status(200).json(result);
    } catch (error) {
      console.error('Error fetching student fee profile:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve student fee profile.',
      });
    }
  }

  /**
   * GET /api/fees/me & GET /api/fees/students/me
   * Retrieves the authenticated student's OWN fee profile.
   * Student identity is derived strictly server-side from auth.uid() -> profiles.user_id -> students.user_id.
   * Client-supplied student ID / admission number is completely ignored.
   */
  static async getMyStudentProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({
          success: false,
          message: 'Unauthorized. Authenticated session token is required.',
        });
        return;
      }

      const result = await FeeService.getStudentProfileByUserId(userId);

      if (!result.success) {
        res.status(404).json({
          success: false,
          message: result.error || 'No student profile is currently linked to your account.',
        });
        return;
      }

      res.status(200).json(result);
    } catch (error) {
      console.error('Error fetching student own fee profile:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve fee profile.',
      });
    }
  }

  /**
   * GET /api/fees/payments
   * Returns recent payment records with itemized allocations (Admin ONLY).
   */
  static async getRecentPayments(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const limit = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : 20;
      const result = await FeeService.getRecentPayments(limit);
      res.status(200).json(result);
    } catch (error) {
      console.error('Error fetching recent payments:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve recent payments.',
      });
    }
  }

  /**
   * GET /api/fees/next-receipt
   * Returns the next auto-generated receipt number (Admin ONLY).
   * Atomically computed from existing payment store to avoid duplicates.
   */
  static async getNextReceiptNumber(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const receiptNumber = await FeeService.generateNextReceiptNumber();
      res.status(200).json({ success: true, receiptNumber });
    } catch (error) {
      console.error('Error generating next receipt number:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to generate receipt number.',
      });
    }
  }

  /**
   * GET /api/fees/payments/:id
   * Retrieves itemized payment receipt details by receipt number or payment ID.
   * Strictly authorized:
   * - Admin: Can access any receipt.
   * - Student: Can access ONLY their own receipt.
   * - Teacher / Others: 403 Forbidden.
   */
  static async getPaymentDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const paramId = req.params.id;
      const paymentIdOrReceipt = Array.isArray(paramId) ? paramId[0] : paramId;
      if (!paymentIdOrReceipt) {
        res.status(400).json({ success: false, message: 'Payment ID or receipt number is required.' });
        return;
      }

      const result = await FeeService.getPaymentDetails(paymentIdOrReceipt);

      if (!result.success || !result.data) {
        res.status(404).json({ success: false, message: result.error || 'Payment receipt not found.' });
        return;
      }

      const role = req.profile?.role;

      // 1. Admin has authorized access to all receipts
      if (role === 'admin') {
        res.status(200).json(result);
        return;
      }

      // 2. Student has access ONLY to receipts belonging to their own student profile
      if (role === 'student') {
        const userId = req.user?.id;
        if (!userId) {
          res.status(401).json({ success: false, message: 'Unauthorized. Authenticated session required.' });
          return;
        }

        const student = await FeeService.getStudentByUserId(userId);
        if (
          !student ||
          (student.id !== result.data.studentId &&
            student.admissionNumber !== result.data.admissionNumber)
        ) {
          res.status(403).json({
            success: false,
            message: 'Forbidden. You are not authorized to view this receipt.',
          });
          return;
        }

        res.status(200).json(result);
        return;
      }

      // 3. Teachers and any other unauthorized roles are rejected
      res.status(403).json({
        success: false,
        message: 'Forbidden. Role not authorized to view financial receipts.',
      });
    } catch (error) {
      console.error('Error fetching payment details:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve payment receipt details.',
      });
    }
  }

  /**
   * GET /api/fees/defaulters
   * Retrieves list of students with outstanding balances and overdue months.
   */
  static async getDefaulters(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const result = await FeeService.getDefaulters();
      res.status(200).json(result);
    } catch (error) {
      console.error('Error fetching defaulters list:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve defaulters list.',
      });
    }
  }

  /**
   * POST /api/fees/payments
   * Records a new fee payment transaction with verified allocations.
   * Receipt number is auto-generated by the backend if not supplied.
   */
  static async recordPayment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { studentId, amount, paymentDate, paymentMode, receiptNumber, transactionReference, notes, allocations } =
        req.body;

      if (!studentId || !amount || !paymentMode) {
        res.status(400).json({
          success: false,
          message: 'Missing required payment fields (studentId, amount, paymentMode).',
        });
        return;
      }

      const parsedAmount = parseFloat(amount);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        res.status(400).json({
          success: false,
          message: 'Invalid payment amount.',
        });
        return;
      }

      const result = await FeeService.recordPayment({
        studentId,
        amount: parsedAmount,
        paymentDate,
        paymentMode,
        receiptNumber,
        transactionReference,
        notes,
        allocations,
      });

      if (!result.success) {
        res.status(400).json({ success: false, message: result.error });
        return;
      }

      res.status(201).json(result);
    } catch (error) {
      console.error('Error recording payment:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to record fee payment transaction.',
      });
    }
  }

  /**
   * POST /api/fees/sync
   * Admin-only endpoint to reconcile any missing active student fee assignments
   * and force a fresh sync of the fee engine store from Supabase.
   */
  static async syncAndReconcile(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const reconcileResult = await FeeService.reconcileMissingFeeRecords();
      await FeeService.ensureDatabaseSynced(true);
      res.status(200).json({
        success: true,
        message: 'Fee management synchronized with active student database.',
        data: reconcileResult,
      });
    } catch (error) {
      console.error('Error syncing fee records:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to synchronize fee management records.',
      });
    }
  }
}
