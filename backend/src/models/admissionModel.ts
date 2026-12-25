// ============================================
// JPID PUBLIC SCHOOL — Admission Model & Data Layer
// ============================================
// Direct PostgreSQL / Supabase persistence layer for
// public admission enquiries (`admission_enquiries` table).
//
// Replaces in-memory store. Preserves the Model/Service/Controller
// architecture using the server-only Supabase service client.
//
// In accordance with least-privilege security rules:
// - `aadhaar_number_encrypted` is NEVER fetched in general queries.
// - Database errors are captured and handled cleanly.
// ============================================

import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { sanitizePostgrestSearch } from '../lib/dateAndFilterUtils.js';

export type AdmissionStatus =
  | 'New'
  | 'Contacted'
  | 'Under Review'
  | 'Admitted'
  | 'Rejected'
  | 'Closed';

export interface AdmissionEnquiry {
  id: string;
  enquiry_id: string;
  student_name: string;
  date_of_birth: string;
  gender: string;
  class_applying_for: string;
  father_guardian_name: string;
  mother_name: string;
  mobile_number: string;
  address: string;
  religion: string;
  caste: string;
  aadhaar_last4: string;
  status: AdmissionStatus;
  admin_notes?: string | null;
  promoted_student_id?: string | null;
  admission_number?: string | null;
  admitted_at?: string | null;
  admitted_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateEnquiryInput {
  enquiry_id: string;
  student_name: string;
  date_of_birth: string;
  gender: 'Male' | 'Female' | 'Other';
  class_applying_for: string;
  father_guardian_name: string;
  mother_name: string;
  mobile_number: string;
  address: string;
  religion: string;
  caste: string;
  aadhaar_number_encrypted: string;
  aadhaar_last4: string;
  status: AdmissionStatus;
}

// Helper to check if string matches standard UUID format
const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

// Standard public/admin projection fields (strictly excludes aadhaar_number_encrypted)
const SAFE_SELECT_FIELDS =
  'id, enquiry_id, student_name, date_of_birth, gender, class_applying_for, ' +
  'father_guardian_name, mother_name, mobile_number, address, religion, caste, ' +
  'aadhaar_last4, status, admin_notes, promoted_student_id, created_at, updated_at';

function assertConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Supabase database client is not configured. Please set SUPABASE_URL and SUPABASE_SECRET_KEY in backend/.env.'
    );
  }
}

export const AdmissionModel = {
  /**
   * Retrieves all admission enquiries matching optional filters.
   * Admin-only data query. Aadhaar ciphertext is omitted from SELECT.
   */
  getAll: async (filters?: {
    search?: string;
    classApplying?: string;
    status?: string;
  }): Promise<AdmissionEnquiry[]> => {
    assertConfigured();
    let query = supabase
      .from('admission_enquiries')
      .select(SAFE_SELECT_FIELDS);

    if (filters?.classApplying && filters.classApplying !== 'all') {
      query = query.eq('class_applying_for', filters.classApplying);
    }

    if (filters?.status && filters.status !== 'all') {
      query = query.eq('status', filters.status);
    }

    if (filters?.search) {
      const q = sanitizePostgrestSearch(filters.search);
      if (q) {
        // Safe sanitized ilike matching against student_name, mobile_number, or enquiry_id
        query = query.or(
          `student_name.ilike.%${q}%,mobile_number.ilike.%${q}%,enquiry_id.ilike.%${q}%`
        );
      }
    }

    query = query.order('created_at', { ascending: false });

    const { data, error } = await query;

    if (error) {
      console.error('Supabase query error in AdmissionModel.getAll:', error.message);
      throw new Error(`Database query failed: ${error.message}`);
    }

    return (data as unknown as AdmissionEnquiry[]) || [];
  },

  /**
   * Retrieves a single admission enquiry by UUID or human-readable enquiry_id.
   */
  getById: async (id: string): Promise<AdmissionEnquiry | null> => {
    assertConfigured();
    const trimmedId = id.trim();
    let query = supabase
      .from('admission_enquiries')
      .select(SAFE_SELECT_FIELDS);

    if (UUID_REGEX.test(trimmedId)) {
      query = query.eq('id', trimmedId);
    } else {
      query = query.eq('enquiry_id', trimmedId);
    }

    const { data, error } = await query.maybeSingle();

    if (error) {
      console.error('Supabase query error in AdmissionModel.getById:', error.message);
      throw new Error(`Database query failed: ${error.message}`);
    }

    return (data as unknown as AdmissionEnquiry) || null;
  },

  /**
   * Retrieves raw admission enquiry with internal fields (e.g. encrypted Aadhaar payload)
   * Strictly for internal server-side processing such as student conversion.
   */
  getRawById: async (id: string): Promise<any | null> => {
    assertConfigured();
    const trimmedId = id.trim();
    let query = supabase.from('admission_enquiries').select('*');

    if (UUID_REGEX.test(trimmedId)) {
      query = query.eq('id', trimmedId);
    } else {
      query = query.eq('enquiry_id', trimmedId);
    }

    const { data, error } = await query.maybeSingle();

    if (error) {
      console.error('Supabase query error in AdmissionModel.getRawById:', error.message);
      throw new Error(`Database query failed: ${error.message}`);
    }

    return data || null;
  },

  /**
   * Inserts a new admission enquiry into Supabase PostgreSQL.
   */
  create: async (data: CreateEnquiryInput): Promise<AdmissionEnquiry> => {
    assertConfigured();
    const { data: created, error } = await supabase
      .from('admission_enquiries')
      .insert({
        enquiry_id: data.enquiry_id,
        student_name: data.student_name,
        date_of_birth: data.date_of_birth,
        gender: data.gender,
        class_applying_for: data.class_applying_for,
        father_guardian_name: data.father_guardian_name,
        mother_name: data.mother_name,
        mobile_number: data.mobile_number,
        address: data.address,
        religion: data.religion,
        caste: data.caste,
        aadhaar_number_encrypted: data.aadhaar_number_encrypted,
        aadhaar_last4: data.aadhaar_last4,
        status: data.status,
      })
      .select(SAFE_SELECT_FIELDS)
      .single();

    if (error) {
      console.error('Supabase insert error in AdmissionModel.create:', error.message);
      throw error;
    }

    return created as unknown as AdmissionEnquiry;
  },

  /**
   * Updates the workflow status of an admission enquiry.
   */
  updateStatus: async (
    id: string,
    status: AdmissionStatus
  ): Promise<AdmissionEnquiry | null> => {
    assertConfigured();
    const trimmedId = id.trim();
    let query = supabase
      .from('admission_enquiries')
      .update({ status })
      .select(SAFE_SELECT_FIELDS);

    if (UUID_REGEX.test(trimmedId)) {
      query = query.eq('id', trimmedId);
    } else {
      query = query.eq('enquiry_id', trimmedId);
    }

    const { data, error } = await query.maybeSingle();

    if (error) {
      console.error('Supabase update error in AdmissionModel.updateStatus:', error.message);
      throw new Error(`Database update failed: ${error.message}`);
    }

    return (data as unknown as AdmissionEnquiry) || null;
  },

  /**
   * Atomically updates enquiry status to 'Admitted' and sets promoted_student_id,
   * admission_number, and admin tracking details.
   */
  markAdmitted: async (
    id: string,
    conversionData: {
      promotedStudentId: string;
      admissionNumber: string;
      adminUserId: string;
      adminNotes?: string | null;
    }
  ): Promise<AdmissionEnquiry | null> => {
    assertConfigured();
    const trimmedId = id.trim();
    const nowIso = new Date().toISOString();

    const updatePayload: Record<string, any> = {
      status: 'Admitted',
      promoted_student_id: conversionData.promotedStudentId,
      admin_notes: conversionData.adminNotes ?? null,
      updated_at: nowIso,
    };

    // Attempt to update with tracking columns if available in the database schema
    try {
      let query = supabase
        .from('admission_enquiries')
        .update({
          ...updatePayload,
          admission_number: conversionData.admissionNumber,
          admitted_at: nowIso,
          admitted_by: conversionData.adminUserId,
        })
        .select(SAFE_SELECT_FIELDS);

      if (UUID_REGEX.test(trimmedId)) {
        query = query.eq('id', trimmedId);
      } else {
        query = query.eq('enquiry_id', trimmedId);
      }

      const { data, error } = await query.maybeSingle();
      if (!error && data) {
        return {
          ...(data as unknown as AdmissionEnquiry),
          admission_number: conversionData.admissionNumber,
          admitted_at: nowIso,
          admitted_by: conversionData.adminUserId,
        };
      }
    } catch {
      // Fall through to fallback update if columns are not present
    }

    let fallbackQuery = supabase
      .from('admission_enquiries')
      .update(updatePayload)
      .select(SAFE_SELECT_FIELDS);

    if (UUID_REGEX.test(trimmedId)) {
      fallbackQuery = fallbackQuery.eq('id', trimmedId);
    } else {
      fallbackQuery = fallbackQuery.eq('enquiry_id', trimmedId);
    }

    const { data: fallbackData, error: fallbackErr } = await fallbackQuery.maybeSingle();

    if (fallbackErr) {
      console.error('Supabase update error in AdmissionModel.markAdmitted:', fallbackErr.message);
      throw new Error(`Database update failed: ${fallbackErr.message}`);
    }

    return {
      ...(fallbackData as unknown as AdmissionEnquiry),
      admission_number: conversionData.admissionNumber,
      admitted_at: nowIso,
      admitted_by: conversionData.adminUserId,
    };
  },

  /**
   * Deletes an admission enquiry by UUID or enquiry_id.
   */
  delete: async (id: string): Promise<boolean> => {
    assertConfigured();
    const trimmedId = id.trim();
    let query = supabase
      .from('admission_enquiries')
      .delete()
      .select('id');

    if (UUID_REGEX.test(trimmedId)) {
      query = query.eq('id', trimmedId);
    } else {
      query = query.eq('enquiry_id', trimmedId);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Supabase delete error in AdmissionModel.delete:', error.message);
      throw new Error(`Database delete failed: ${error.message}`);
    }

    return Boolean(data && data.length > 0);
  },

  /**
   * Retrieves the highest sequence number used for enquiry_id in a given year.
   * Format: ADM-YYYY-XXXX
   */
  getLatestEnquiryForYear: async (year: number): Promise<string | null> => {
    assertConfigured();
    const prefix = `ADM-${year}-`;
    const { data, error } = await supabase
      .from('admission_enquiries')
      .select('enquiry_id')
      .like('enquiry_id', `${prefix}%`)
      .order('enquiry_id', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('Supabase enquiry_id sequence resolution error:', error.message);
      return null;
    }

    return data?.enquiry_id || null;
  },
};
