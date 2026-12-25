// ============================================
// JPID PUBLIC SCHOOL — Complaint Service
// ============================================
// Business logic and authorization guards for
// complaint submissions and status lifecycle.
// ============================================

import {
  ComplaintModel,
  type Complaint,
  type ComplaintStatus,
  type CreateComplaintInput,
} from '../models/complaintModel.js';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { NotificationService } from './notificationService.js';

const VALID_STATUSES: ComplaintStatus[] = ['New', 'In Progress', 'Resolved'];

export interface SubmitComplaintDto {
  student_name: string;
  admission_number: string;
  parent_name: string;
  mobile_number: string;
  description: string;
}

export const ComplaintService = {
  /**
   * Fetch authenticated student's database profile to prefill complaint form
   */
  getStudentProfileForUser: async (
    userId: string
  ): Promise<{
    student_name: string;
    admission_number: string;
    parent_name: string;
    mobile_number: string;
  } | null> => {
    if (!isSupabaseConfigured) return null;

    try {
      // 1. Fetch student record linked to user_id
      const { data: student, error: studentError } = await supabase
        .from('students')
        .select('id, full_name, admission_number, father_guardian_name, mother_name, contact_phone')
        .eq('user_id', userId)
        .maybeSingle();

      if (!studentError && student) {
        return {
          student_name: student.full_name || '',
          admission_number: String(student.admission_number || ''),
          parent_name: student.father_guardian_name || student.mother_name || '',
          mobile_number: student.contact_phone || '',
        };
      }

      // 2. Fallback to profile
      const { data: profile } = await supabase
        .from('profiles')
        .select('display_name, phone')
        .eq('user_id', userId)
        .maybeSingle();

      if (profile) {
        return {
          student_name: profile.display_name || '',
          admission_number: '',
          parent_name: '',
          mobile_number: profile.phone || '',
        };
      }
    } catch (err) {
      console.warn('[ComplaintService] Could not load student profile:', err);
    }

    return null;
  },

  /**
   * Submit a complaint
   */
  submitComplaint: async (
    dto: SubmitComplaintDto,
    authenticatedUserId?: string,
    authenticatedRole?: string
  ): Promise<Complaint> => {
    let studentName = dto.student_name?.trim();
    let admissionNumber = dto.admission_number?.trim();
    let parentName = dto.parent_name?.trim();
    let mobileNumber = dto.mobile_number?.trim().replace(/\D/g, '');
    const description = dto.description?.trim();
    let studentId: string | null = null;

    // For authenticated students, derive authoritative identity from DB (prevents spoofing other students)
    if (authenticatedRole === 'student' && authenticatedUserId && isSupabaseConfigured) {
      const { data: ownStudent } = await supabase
        .from('students')
        .select('id, full_name, admission_number, father_guardian_name, mother_name, contact_phone')
        .eq('user_id', authenticatedUserId)
        .eq('is_active', true)
        .maybeSingle();

      if (ownStudent) {
        studentId = ownStudent.id;
        studentName = ownStudent.full_name;
        admissionNumber = ownStudent.admission_number;
        parentName = parentName || ownStudent.father_guardian_name || ownStudent.mother_name || 'Guardian';
        mobileNumber = ownStudent.contact_phone ? ownStudent.contact_phone.replace(/\D/g, '') : mobileNumber;
      }
    } else if (isSupabaseConfigured && admissionNumber) {
      // Safe separate parameterized lookup (no PostgREST .or() string interpolation)
      const { data: studentRecord } = await supabase
        .from('students')
        .select('id')
        .eq('admission_number', admissionNumber)
        .maybeSingle();
      if (studentRecord) {
        studentId = studentRecord.id;
      }
    }

    if (!studentName || studentName.length < 2) {
      throw new Error('Student name is required (minimum 2 characters).');
    }
    if (!admissionNumber) {
      throw new Error('Admission number is required.');
    }
    if (!parentName || parentName.length < 2) {
      throw new Error('Parent/guardian name is required.');
    }
    if (!mobileNumber || mobileNumber.length < 10) {
      throw new Error('A valid 10-digit mobile number is required.');
    }
    if (!description || description.length < 5) {
      throw new Error('Please describe your issue or concern in detail (minimum 5 characters).');
    }

    // 3. Create record in data layer
    const input: CreateComplaintInput = {
      student_name: studentName,
      admission_number: admissionNumber,
      parent_name: parentName,
      mobile_number: mobileNumber,
      description,
      user_id: authenticatedUserId || null,
      student_id: studentId,
    };

    const created = await ComplaintModel.create(input);
    void NotificationService.notifyNewComplaint({
      complaintDbId: created.id,
      complaintCode: created.complaint_id,
      studentName,
      admissionNumber,
    });
    return created;
  },

  /**
   * Get all complaints (Admin only)
   */
  getAllComplaints: async (filters?: {
    search?: string;
    status?: string;
  }): Promise<Complaint[]> => {
    return await ComplaintModel.getAll(filters);
  },

  /**
   * Get complaints for authenticated user / student
   */
  getUserComplaints: async (
    userId: string,
    admissionNumber?: string
  ): Promise<Complaint[]> => {
    return await ComplaintModel.getByUser(userId, admissionNumber);
  },

  /**
   * Get complaint by ID with ownership check
   */
  getComplaintById: async (
    id: string,
    requester: { role: string; userId: string; admissionNumber?: string }
  ): Promise<Complaint | null> => {
    const complaint = await ComplaintModel.getById(id);
    if (!complaint) return null;

    // Admin can view any complaint
    if (requester.role === 'admin') {
      return complaint;
    }

    // Students / Teachers can only view their own
    const isOwner =
      complaint.user_id === requester.userId ||
      (requester.admissionNumber &&
        complaint.admission_number?.toLowerCase() === requester.admissionNumber.toLowerCase());

    if (!isOwner) {
      throw new Error('Forbidden: You are not authorized to view this complaint.');
    }

    return complaint;
  },

  /**
   * Update complaint status (Admin only)
   */
  updateComplaintStatus: async (
    id: string,
    status: ComplaintStatus,
    adminNotes?: string | null
  ): Promise<Complaint> => {
    if (!VALID_STATUSES.includes(status)) {
      throw new Error(
        `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}`
      );
    }

    const updated = await ComplaintModel.updateStatus(id, status, adminNotes);
    if (!updated) {
      throw new Error('Complaint not found.');
    }

    void NotificationService.notifyComplaintStatusUpdated({
      complaintDbId: updated.id,
      complaintCode: updated.complaint_id,
      status: updated.status,
      userId: updated.user_id,
      studentId: updated.student_id,
    });

    return updated;
  },
};
