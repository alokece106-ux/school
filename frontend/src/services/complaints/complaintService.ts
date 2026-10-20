// ============================================
// JPID PUBLIC SCHOOL — Complaint Service (Frontend)
// ============================================
// Handles authenticated API communication for
// complaint submissions, student tracking, and
// admin lifecycle management.
// ============================================

import type { ComplaintRecord, ComplaintStatus, SubmitComplaintPayload } from '../../types';
import { getAuthHeaders } from '../auth/authService';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export const ComplaintService = {
  /**
   * Fetch authenticated student profile details for autofill
   */
  getStudentProfile: async (): Promise<{
    student_name: string;
    admission_number: string;
    parent_name: string;
    mobile_number: string;
  } | null> => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`${API_BASE_URL}/complaints/student-profile`, {
        headers,
      });

      if (!res.ok) return null;
      const data = await res.json();
      return data.profile || null;
    } catch (err) {
      console.warn('Failed to fetch student profile for complaint form:', err);
      return null;
    }
  },

  /**
   * Submit a new complaint
   */
  submitComplaint: async (payload: SubmitComplaintPayload): Promise<ComplaintRecord> => {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE_URL}/complaints`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to submit complaint. Please try again.');
    }

    return data.complaint;
  },

  /**
   * Get user's own submitted complaints
   */
  getMyComplaints: async (): Promise<ComplaintRecord[]> => {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE_URL}/complaints/my`, {
      headers,
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to load your complaints.');
    }

    return data.complaints || [];
  },

  /**
   * Admin: Get all submitted complaints with optional filters
   */
  getAllComplaints: async (filters?: {
    search?: string;
    status?: string;
  }): Promise<ComplaintRecord[]> => {
    const headers = await getAuthHeaders();
    const params = new URLSearchParams();
    if (filters?.search) params.append('search', filters.search);
    if (filters?.status && filters.status !== 'all') params.append('status', filters.status);

    const queryStr = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE_URL}/complaints${queryStr}`, {
      headers,
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to load complaints.');
    }

    return data.complaints || [];
  },

  /**
   * Get complaint by ID
   */
  getComplaintDetails: async (id: string): Promise<ComplaintRecord> => {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE_URL}/complaints/${encodeURIComponent(id)}`, {
      headers,
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to load complaint details.');
    }

    return data.complaint;
  },

  /**
   * Admin: Update complaint status
   */
  updateComplaintStatus: async (
    id: string,
    status: ComplaintStatus,
    adminNotes?: string
  ): Promise<ComplaintRecord> => {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE_URL}/complaints/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status, admin_notes: adminNotes }),
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to update complaint status.');
    }

    return data.complaint;
  },
};
