// ============================================
// JPID PUBLIC SCHOOL — Complaint Controller
// ============================================
// Express HTTP controller for complaint submissions,
// student-scoped lookups, and administrative management.
// ============================================

import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/adminAuthMiddleware.js';
import { ComplaintService } from '../services/complaintService.js';
import type { ComplaintStatus } from '../models/complaintModel.js';

export const ComplaintController = {
  /**
   * POST /api/complaints
   * Authenticated submission endpoint (Student, Teacher, Admin).
   */
  submit: async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user?.id;
      const role = req.profile?.role;
      const complaint = await ComplaintService.submitComplaint(req.body, userId, role);

      res.status(201).json({
        success: true,
        message: 'Your complaint has been submitted successfully. Our school team will review your concern and take the necessary action.',
        complaint,
      });
    } catch (error: any) {
      console.error('Error submitting complaint:', error?.message || error);
      res.status(400).json({
        success: false,
        message: error?.message || 'Failed to submit complaint. Please check your details and try again.',
      });
    }
  },

  /**
   * GET /api/complaints/student-profile
   * Returns authenticated student's database profile to prefill form fields.
   */
  getStudentProfile: async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized.' });
        return;
      }

      const profile = await ComplaintService.getStudentProfileForUser(userId);
      res.status(200).json({
        success: true,
        profile,
      });
    } catch (error: any) {
      console.error('Error fetching student profile for complaint:', error?.message || error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve student profile.',
      });
    }
  },

  /**
   * GET /api/complaints/my
   * Returns complaints submitted by or belonging to current authenticated user.
   */
  getMyComplaints: async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized.' });
        return;
      }

      // If student, also resolve their admission number
      let admissionNumber: string | undefined;
      const studentProfile = await ComplaintService.getStudentProfileForUser(userId);
      if (studentProfile?.admission_number) {
        admissionNumber = studentProfile.admission_number;
      }

      const complaints = await ComplaintService.getUserComplaints(userId, admissionNumber);
      res.status(200).json({
        success: true,
        complaints,
      });
    } catch (error: any) {
      console.error('Error loading user complaints:', error?.message || error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve your complaints.',
      });
    }
  },

  /**
   * GET /api/complaints
   * Admin-only: list all complaints with optional filtering.
   */
  getAll: async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { search, status } = req.query;
      const complaints = await ComplaintService.getAllComplaints({
        search: typeof search === 'string' ? search : undefined,
        status: typeof status === 'string' ? status : undefined,
      });

      res.status(200).json({
        success: true,
        count: complaints.length,
        complaints,
      });
    } catch (error: any) {
      console.error('Error listing complaints:', error?.message || error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve complaints list.',
      });
    }
  },

  /**
   * GET /api/complaints/:id
   * Get single complaint with strict ownership/admin check.
   */
  getById: async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const id = String(req.params.id);
      const role = req.profile?.role || 'student';
      const userId = req.user?.id || '';

      const complaint = await ComplaintService.getComplaintById(id, {
        role,
        userId,
      });

      if (!complaint) {
        res.status(404).json({
          success: false,
          message: 'Complaint not found.',
        });
        return;
      }

      res.status(200).json({
        success: true,
        complaint,
      });
    } catch (error: any) {
      const isForbidden = error?.message?.includes('Forbidden');
      res.status(isForbidden ? 403 : 500).json({
        success: false,
        message: error?.message || 'Failed to retrieve complaint details.',
      });
    }
  },

  /**
   * PATCH /api/complaints/:id/status
   * Admin-only: update complaint status and optional admin notes.
   */
  updateStatus: async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const id = String(req.params.id);
      const { status, admin_notes } = req.body;

      if (!status) {
        res.status(400).json({
          success: false,
          message: 'Status field is required.',
        });
        return;
      }

      const updated = await ComplaintService.updateComplaintStatus(
        id,
        status as ComplaintStatus,
        admin_notes
      );

      res.status(200).json({
        success: true,
        message: `Complaint status updated to "${status}".`,
        complaint: updated,
      });
    } catch (error: any) {
      console.error('Error updating complaint status:', error?.message || error);
      res.status(400).json({
        success: false,
        message: error?.message || 'Failed to update complaint status.',
      });
    }
  },
};
