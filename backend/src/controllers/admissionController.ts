// ============================================
// JPID PUBLIC SCHOOL — Admission Controller
// ============================================
// Express HTTP controller for public admission submissions
// and protected administrative enquiry management.
// ============================================

import type { Request, Response } from 'express';
import { AdmissionService } from '../services/admissionService.js';
import type { AdmissionStatus } from '../models/admissionModel.js';
import type { AuthenticatedRequest } from '../middleware/adminAuthMiddleware.js';

const VALID_STATUSES: AdmissionStatus[] = [
  'New',
  'Contacted',
  'Under Review',
  'Admitted',
  'Rejected',
  'Closed',
];

export const AdmissionController = {
  /**
   * POST /api/admissions
   * Public submission endpoint. Validates input, encrypts Aadhaar,
   * generates server-side enquiry ID, and stores record in Supabase.
   */
  create: async (req: Request, res: Response): Promise<void> => {
    try {
      const enquiry = await AdmissionService.submitEnquiry(req.body);

      res.status(201).json({
        success: true,
        message:
          'Thank you for your interest in JPID Public School! Your admission enquiry has been submitted successfully. Our school representative will contact you shortly regarding the admission process.',
        enquiry: {
          id: enquiry.id,
          enquiry_id: enquiry.enquiry_id,
          student_name: enquiry.student_name,
          class_applying_for: enquiry.class_applying_for,
          status: enquiry.status,
          created_at: enquiry.created_at,
        },
      });
    } catch (error: any) {
      console.error('Error creating admission enquiry:', error?.message || error);
      res.status(500).json({
        success: false,
        message:
          "We couldn't submit your enquiry right now. Please check your details and try again.",
      });
    }
  },

  /**
   * GET /api/admissions
   * Protected Admin endpoint. Returns list of enquiries with masked Aadhaar numbers.
   */
  getAll: async (req: Request, res: Response): Promise<void> => {
    try {
      const { search, classApplying, status } = req.query;

      const enquiries = await AdmissionService.getEnquiries({
        search: typeof search === 'string' ? search : undefined,
        classApplying: typeof classApplying === 'string' ? classApplying : undefined,
        status: typeof status === 'string' ? status : undefined,
      });

      res.status(200).json({
        success: true,
        count: enquiries.length,
        data: enquiries,
      });
    } catch (error: any) {
      console.error('Error fetching admission enquiries:', error?.message || error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve admission enquiries.',
      });
    }
  },

  /**
   * GET /api/admissions/:id
   * Protected Admin endpoint. Returns detail of a single enquiry.
   */
  getById: async (req: Request, res: Response): Promise<void> => {
    try {
      const id = (req.params.id as string || '').trim();
      if (!id) {
        res.status(400).json({
          success: false,
          message: 'Missing or invalid admission enquiry ID.',
        });
        return;
      }

      const enquiry = await AdmissionService.getEnquiryById(id);

      if (!enquiry) {
        res.status(404).json({
          success: false,
          message: 'Admission enquiry not found.',
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: enquiry,
      });
    } catch (error: any) {
      console.error('Error retrieving admission enquiry:', error?.message || error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve admission enquiry details.',
      });
    }
  },

  /**
   * PATCH /api/admissions/:id/status
   * Protected Admin endpoint. Updates workflow status.
   */
  updateStatus: async (req: Request, res: Response): Promise<void> => {
    try {
      const { status } = req.body as { status: AdmissionStatus };

      if (!status || !VALID_STATUSES.includes(status)) {
        res.status(400).json({
          success: false,
          message: `Invalid admission status value. Must be one of: ${VALID_STATUSES.join(', ')}`,
        });
        return;
      }

      const id = (req.params.id as string || '').trim();
      if (!id) {
        res.status(400).json({
          success: false,
          message: 'Missing or invalid admission enquiry ID.',
        });
        return;
      }

      const updated = await AdmissionService.updateStatus(id, status);

      if (!updated) {
        res.status(404).json({
          success: false,
          message: 'Admission enquiry not found.',
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: `Status updated to ${status}`,
        data: updated,
      });
    } catch (error: any) {
      console.error('Error updating status:', error?.message || error);
      res.status(500).json({
        success: false,
        message: 'Failed to update admission enquiry status.',
      });
    }
  },

  /**
   * DELETE /api/admissions/:id
   * Protected Admin endpoint. Removes an enquiry from the database.
   */
  delete: async (req: Request, res: Response): Promise<void> => {
    try {
      const id = (req.params.id as string || '').trim();
      if (!id) {
        res.status(400).json({
          success: false,
          message: 'Missing or invalid admission enquiry ID.',
        });
        return;
      }

      const deleted = await AdmissionService.deleteEnquiry(id);

      if (!deleted) {
        res.status(404).json({
          success: false,
          message: 'Admission enquiry not found.',
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: 'Admission enquiry deleted successfully.',
      });
    } catch (error: any) {
      console.error('Error deleting enquiry:', error?.message || error);
      res.status(500).json({
        success: false,
        message: 'Failed to delete admission enquiry.',
      });
    }
  },

  /**
   * POST /api/admissions/:id/admit
   * Protected Admin endpoint. Converts an enquiry into a regular student record,
   * creates academic enrollment with default section, fee assignment, provisions
   * student login account, and updates enquiry status to 'Admitted'.
   */
  admitStudent: async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const id = (req.params.id as string || '').trim();
      if (!id) {
        res.status(400).json({
          success: false,
          message: 'Missing or invalid admission enquiry ID.',
        });
        return;
      }

      const adminUserId = req.user?.id || req.profile?.user_id || 'system-admin';
      const result = await AdmissionService.admitStudentFromEnquiry(id, adminUserId);

      if (!result.success) {
        res.status(result.status || 400).json({
          success: false,
          message: result.error,
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: result.message,
        data: result.data,
      });
    } catch (error: any) {
      console.error('Error in AdmissionController.admitStudent:', error?.message || error);
      res.status(500).json({
        success: false,
        message: 'Internal server error while converting admission enquiry.',
      });
    }
  },
};
