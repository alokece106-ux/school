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
import { StudentAdminService } from './studentAdminService.js';
import { NotificationService } from './notificationService.js';
import { supabase } from '../lib/supabase.js';

export interface AdmissionListItem extends Omit<AdmissionEnquiry, 'aadhaar_last4'> {
  aadhaar_last4: string;
  aadhaar_masked: string;
  aadhaar_number: string;
  admission_number?: string | null;
}

function extractAdmissionNumber(item: any): string | null {
  if (item.admission_number) return item.admission_number;
  if (item.admin_notes) {
    const match = /Admission No:\s*([A-Za-z0-9]+)/i.exec(item.admin_notes);
    if (match) return match[1];
  }
  return null;
}

export function resolveClassFromAcademicMaster(
  classApplyingFor: string,
  classes: { id: string; name: string }[]
): { id: string; name: string } | null {
  if (!classApplyingFor || !classes || classes.length === 0) return null;

  const raw = classApplyingFor.trim().toUpperCase();
  const stripped = raw.replace(/^CLASS\s*[-_]?\s*/i, '').trim();

  // 1. Direct exact name match (e.g. "5" -> "5", "NUR" -> "NUR")
  let matched = classes.find((c) => c.name.toUpperCase() === raw);
  if (matched) return matched;

  // 2. Direct stripped match (e.g. "Class 5" -> "5")
  matched = classes.find((c) => c.name.toUpperCase() === stripped);
  if (matched) return matched;

  // 3. Known school aliases
  if (raw === 'NURSERY' || stripped === 'NURSERY' || raw === 'PRE-NURSERY') {
    matched = classes.find((c) => c.name.toUpperCase() === 'NUR');
    if (matched) return matched;
  }
  if (raw === 'KG' || stripped === 'KG') {
    matched = classes.find((c) => c.name.toUpperCase() === 'UKG' || c.name.toUpperCase() === 'LKG');
    if (matched) return matched;
  }
  if (raw === 'CLASS 11' || stripped === '11') {
    matched = classes.find((c) => c.name.toUpperCase() === '11A' || c.name.toUpperCase() === '11S');
    if (matched) return matched;
  }
  if (raw === 'CLASS 12' || stripped === '12') {
    matched = classes.find((c) => c.name.toUpperCase() === '12A' || c.name.toUpperCase() === '12S');
    if (matched) return matched;
  }

  // 4. Starts with / prefix
  matched = classes.find(
    (c) =>
      c.name.toUpperCase().startsWith(stripped) ||
      stripped.startsWith(c.name.toUpperCase())
  );
  if (matched) return matched;

  return null;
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

        void NotificationService.notifyAdmissionEnquiry({
          enquiryId: record.id,
          publicEnquiryCode: record.enquiry_id,
          studentName: record.student_name,
          classApplyingFor: record.class_applying_for,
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
        admission_number: extractAdmissionNumber(item),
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
      admission_number: extractAdmissionNumber(record),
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
      admission_number: extractAdmissionNumber(updated),
    };
  },

  /**
   * Deletes an enquiry record (Admin only).
   */
  deleteEnquiry: async (id: string): Promise<boolean> => {
    return await AdmissionModel.delete(id);
  },

  /**
   * Converts an admission enquiry into a full regular student master record,
   * creates academic enrollment with default section (roll number unassigned/null),
   * assigns fee structure, provisions Supabase Auth student login account
   * with initial password set to registered mobile number, and marks enquiry 'Admitted'.
   *
   * Includes complete duplicate prevention, verification, and transactional rollback.
   */
  admitStudentFromEnquiry: async (
    enquiryId: string,
    adminUserId: string
  ): Promise<{
    success: boolean;
    message?: string;
    error?: string;
    status?: number;
    data?: {
      studentId: string;
      admissionNumber: string;
      fullName: string;
      className: string;
      sectionName: string;
      enquiryId: string;
    };
  }> => {
    // 1. Fetch raw enquiry (with encrypted Aadhaar payload)
    const rawEnquiry = await AdmissionModel.getRawById(enquiryId);
    if (!rawEnquiry) {
      return {
        success: false,
        error: 'Admission enquiry not found.',
        status: 404,
      };
    }

    // 2. Duplicate Check: Is enquiry already converted?
    if (rawEnquiry.status === 'Admitted' || rawEnquiry.promoted_student_id) {
      const existingAdmNo = extractAdmissionNumber(rawEnquiry);
      return {
        success: false,
        error: `This admission enquiry has already been converted to a student${
          existingAdmNo ? ` (Admission No: ${existingAdmNo})` : ''
        }.`,
        status: 409,
      };
    }

    const cleanName = (rawEnquiry.student_name || '').trim();
    const cleanPhone = (rawEnquiry.mobile_number || '').replace(/\D/g, '');

    if (!cleanName) {
      return {
        success: false,
        error: 'Student name is missing from this enquiry.',
        status: 400,
      };
    }

    if (cleanPhone.length < 10) {
      return {
        success: false,
        error: 'A valid 10-digit mobile number is required for student admission and portal account creation.',
        status: 400,
      };
    }

    // 3. Duplicate Check: Check if a student with the exact same name and parent mobile already exists
    const { data: existingStudentWithPhone } = await supabase
      .from('students')
      .select('id, full_name, admission_number, is_active')
      .eq('contact_phone', cleanPhone)
      .ilike('full_name', cleanName)
      .maybeSingle();

    if (existingStudentWithPhone) {
      return {
        success: false,
        error: `A student named "${cleanName}" is already registered with mobile number ${cleanPhone} (Admission No: ${existingStudentWithPhone.admission_number}).`,
        status: 409,
      };
    }

    // 4. Duplicate Check: Check if Aadhaar is already registered for this student
    if (rawEnquiry.aadhaar_last4) {
      const { data: existingStudentWithAadhaar } = await supabase
        .from('students')
        .select('id, full_name, admission_number')
        .eq('aadhaar_last4', rawEnquiry.aadhaar_last4)
        .ilike('full_name', cleanName)
        .maybeSingle();

      if (existingStudentWithAadhaar) {
        return {
          success: false,
          error: `A student with matching Aadhaar and name is already enrolled (Admission No: ${existingStudentWithAadhaar.admission_number}).`,
          status: 409,
        };
      }
    }

    // 5. Academic Master & Class/Section Resolution
    const masterRes = await StudentAdminService.getAcademicMaster();
    if (!masterRes.success || !masterRes.data) {
      return {
        success: false,
        error: masterRes.error || 'Failed to load school academic metadata.',
        status: 500,
      };
    }

    const { classes, sections } = masterRes.data;
    const targetClass = resolveClassFromAcademicMaster(rawEnquiry.class_applying_for, classes);

    if (!targetClass) {
      return {
        success: false,
        error: `Unable to match applied class "${rawEnquiry.class_applying_for}" to an active class in the school. Available classes: ${classes.map((c) => c.name).join(', ')}.`,
        status: 400,
      };
    }

    // Default section for this class (same logic as manual student creation: first section for class)
    const classSections = sections.filter((s) => s.class_id === targetClass.id);
    const defaultSection = classSections[0];

    if (!defaultSection) {
      return {
        success: false,
        error: `No section configured for class "${targetClass.name}". Please configure a section in school settings first.`,
        status: 400,
      };
    }

    // 6. Execute Student Creation & Account Provisioning
    const createResult = await StudentAdminService.createStudent({
      fullName: cleanName,
      dateOfBirth: rawEnquiry.date_of_birth || null,
      gender: rawEnquiry.gender as 'Male' | 'Female' | 'Other',
      religion: rawEnquiry.religion || 'General',
      caste: rawEnquiry.caste || undefined,
      classId: targetClass.id,
      sectionId: defaultSection.id,
      rollNumber: null, // Left unassigned/blank per specification
      fatherGuardianName: (rawEnquiry.father_guardian_name || '').trim(),
      motherName: (rawEnquiry.mother_name || '').trim() || undefined,
      contactPhone: cleanPhone,
      address: (rawEnquiry.address || '').trim(),
      dateOfAdmission: new Date().toISOString().split('T')[0],
      aadhaarNumberEncrypted: rawEnquiry.aadhaar_number_encrypted || null,
      aadhaarLast4: rawEnquiry.aadhaar_last4 || null,
    });

    if (!createResult.success || !createResult.data) {
      return {
        success: false,
        error: createResult.error || 'Failed to create student master record.',
        status: 400,
      };
    }

    const createdStudent = createResult.data;

    // 7. Update Admission Enquiry Status & Linkage
    try {
      const notesUpdate = rawEnquiry.admin_notes
        ? `${rawEnquiry.admin_notes}\n[Admitted on ${new Date().toISOString()} by admin ${adminUserId}. Admission No: ${createdStudent.admissionNumber}]`
        : `Admitted on ${new Date().toISOString()} by admin ${adminUserId}. Admission No: ${createdStudent.admissionNumber}`;

      await AdmissionModel.markAdmitted(rawEnquiry.id, {
        promotedStudentId: createdStudent.id,
        admissionNumber: createdStudent.admissionNumber,
        adminUserId,
        adminNotes: notesUpdate,
      });
    } catch (enquiryUpdateErr: any) {
      console.error('[CRITICAL] Failed to update admission enquiry status, rolling back student record:', enquiryUpdateErr);

      // Safe compensation rollback: remove newly created student and auth account
      try {
        await StudentAdminService.deleteStudent(createdStudent.id);
      } catch (rollbackErr) {
        console.error('[CRITICAL] Compensation cleanup failed during rollback:', rollbackErr);
      }

      return {
        success: false,
        error: 'Failed to record admission in the enquiry system. Student record creation was safely cancelled.',
        status: 500,
      };
    }

    void NotificationService.notifyStudentAdmitted({
      studentId: createdStudent.id,
      studentName: createdStudent.fullName,
      admissionNumber: createdStudent.admissionNumber,
      className: createdStudent.className,
      sectionName: createdStudent.sectionName,
      enquiryId: rawEnquiry.enquiry_id,
    });

    return {
      success: true,
      message: 'Admission Successful! Student has been added to the regular student database.',
      data: {
        studentId: createdStudent.id,
        admissionNumber: createdStudent.admissionNumber,
        fullName: createdStudent.fullName,
        className: createdStudent.className,
        sectionName: createdStudent.sectionName,
        enquiryId: rawEnquiry.enquiry_id,
      },
    };
  },
};
