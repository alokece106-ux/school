// ============================================
// JPID PUBLIC SCHOOL — Admission Service
// ============================================
// Orchestrates business logic, server-side encryption,
// collision-safe Enquiry ID generation, and data sanitization
// between the HTTP controller and Supabase persistence layer.
//
// Critical Security Principles:
// - Aadhaar is encrypted at rest using AES-256-GCM before DB insertion.
// - Plaintext Aadhaar is NEVER stored or returned by list/detail queries.
// - `enquiry_id` is generated strictly server-side (ADM-YYYY-XXXX).
// - Status for public submissions is strictly enforced as 'New'.
// ============================================

import {
  AdmissionModel,
  type AdmissionEnquiry,
  type AdmissionStatus,
} from '../models/admissionModel.js';
import {
  encryptAadhaar,
  maskAadhaar,
} from '../lib/aadhaarCrypto.js';

export interface AdmissionListItem extends Omit<AdmissionEnquiry, 'aadhaar_last4'> {
  aadhaar_last4: string;
  aadhaar_masked: string;
  aadhaar_number: string;
}

/**
 * Generates a collision-safe, human-readable enquiry ID.
 * Format: ADM-YYYY-XXXX (e.g. ADM-2026-0001)
 */
async function generateEnquiryId(year: number, attemptOffset = 0): Promise<string> {
  const latestId = await AdmissionModel.getLatestEnquiryForYear(year);

  let nextSequence = 1;
  if (latestId) {
    const parts = latestId.split('-');
    if (parts.length >= 3) {
      const parsed = parseInt(parts[2], 10);
      if (!isNaN(parsed) && parsed > 0) {
        nextSequence = parsed + 1;
      }
    }
  }

  const finalSequence = nextSequence + attemptOffset;
  return `ADM-${year}-${String(finalSequence).padStart(4, '0')}`;
}

export const AdmissionService = {
  /**
   * Processes a public admission form submission:
   * 1. Validates gender enum.
   * 2. Encrypts Aadhaar at rest with AES-256-GCM and extracts last 4 digits.
   * 3. Generates server-side collision-safe enquiry_id.
   * 4. Enforces status = 'New' (untrusted client status is ignored).
   * 5. Inserts into Supabase PostgreSQL.
   */
  submitEnquiry: async (data: {
    student_name: string;
    date_of_birth: string;
    gender: string;
    class_applying_for: string;
    father_guardian_name: string;
    mother_name: string;
    mobile_number: string;
    address: string;
    religion: string;
    caste?: string;
    aadhaar_number: string;
  }): Promise<AdmissionEnquiry> => {
    // 1. Validate gender domain
    const validGenders = ['Male', 'Female', 'Other'] as const;
    const gender = validGenders.includes(data.gender as any)
      ? (data.gender as 'Male' | 'Female' | 'Other')
      : 'Other';

    // 2. Encrypt Aadhaar using server-side AES-256-GCM
    const { encryptedHex, last4 } = encryptAadhaar(data.aadhaar_number);

    // 3. Collision-safe insert with retry loop
    const year = new Date().getFullYear();
    const maxRetries = 5;
    let lastError: any = null;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const enquiryId = await generateEnquiryId(year, attempt);

        const record = await AdmissionModel.create({
          enquiry_id: enquiryId,
          student_name: data.student_name.trim(),
          date_of_birth: data.date_of_birth.trim(),
          gender,
          class_applying_for: data.class_applying_for.trim(),
          father_guardian_name: data.father_guardian_name.trim(),
          mother_name: data.mother_name.trim(),
          mobile_number: data.mobile_number.trim(),
          address: data.address.trim(),
          religion: data.religion.trim(),
          caste: (data.caste || '').trim(),
          aadhaar_number_encrypted: encryptedHex,
          aadhaar_last4: last4,
          status: 'New', // Strictly enforced default for public submissions
        });

        return record;
      } catch (err: any) {
        lastError = err;
        // Check for unique key constraint violation on enquiry_id (PostgreSQL error code 23505)
        const isCollision =
          err?.code === '23505' ||
          (typeof err?.message === 'string' && err.message.includes('enquiry_id'));

        if (isCollision && attempt < maxRetries - 1) {
          // Retry next sequence
          continue;
        }
        throw err;
      }
    }

    throw lastError || new Error('Failed to generate a unique admission enquiry ID.');
  },

  /**
   * Retrieves admission enquiries for administrative view.
   * Aadhaar is never decrypted; masked format is derived from `aadhaar_last4`.
   */
  getEnquiries: async (filters?: {
    search?: string;
    classApplying?: string;
    status?: string;
  }): Promise<AdmissionListItem[]> => {
    const list = await AdmissionModel.getAll(filters);

    return list.map((item) => {
      const masked = maskAadhaar(item.aadhaar_last4);
      return {
        ...item,
        aadhaar_masked: masked,
        aadhaar_number: masked, // Frontend compatibility: provides masked string
      };
    });
  },

  /**
   * Retrieves a single enquiry record by UUID or enquiry_id for admin inspection.
   * Plaintext Aadhaar and encrypted bytea are withheld.
   */
  getEnquiryById: async (id: string): Promise<AdmissionListItem | null> => {
    const record = await AdmissionModel.getById(id);
    if (!record) return null;

    const masked = maskAadhaar(record.aadhaar_last4);
    return {
      ...record,
      aadhaar_masked: masked,
      aadhaar_number: masked,
    };
  },

  /**
   * Updates enquiry status (Admin workflow: Contacted, Under Review, Admitted, Rejected, Closed).
   */
  updateStatus: async (
    id: string,
    status: AdmissionStatus
  ): Promise<AdmissionListItem | null> => {
    const updated = await AdmissionModel.updateStatus(id, status);
    if (!updated) return null;

    const masked = maskAadhaar(updated.aadhaar_last4);
    return {
      ...updated,
      aadhaar_masked: masked,
      aadhaar_number: masked,
    };
  },

  /**
   * Deletes an enquiry record (Admin only).
   */
  deleteEnquiry: async (id: string): Promise<boolean> => {
    return await AdmissionModel.delete(id);
  },
};
