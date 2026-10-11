// ============================================
// JPID PUBLIC SCHOOL — Student Admin Service
// ============================================
// Authoritative administration service for student master records.
//
// Invariants:
// - All operations run on backend with service-role Supabase client.
// - Accessible only via authorized admin controllers.
// - Permanent school identity is admission_number (Integer) & admission_id (Text).
// - Deactivation sets is_active = false without deleting historical data.
// ============================================

import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

export interface ListStudentsOptions {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean;
  accountStatus?: 'all' | 'no_account' | 'active' | 'inactive' | 'no_mobile';
}

export interface StudentDirectoryStats {
  total: number;
  active: number;
  provisioned: number;
  pending: number;
  inactive: number;
  noMobile: number;
}

export interface CreateStudentInput {
  admissionNumber: number;
  fullName: string;
  dateOfBirth?: string;
  gender?: 'Male' | 'Female' | 'Other';
  fatherGuardianName?: string;
  motherName?: string;
  contactPhone?: string;
  address?: string;
  religion?: string;
  caste?: string;
  dateOfAdmission?: string;
  sessionId?: string;
  classId?: string;
  sectionId?: string;
  rollNumber?: number;
}

export interface UpdateStudentInput {
  fullName?: string;
  dateOfBirth?: string;
  gender?: 'Male' | 'Female' | 'Other';
  fatherGuardianName?: string;
  motherName?: string;
  contactPhone?: string;
  address?: string;
  religion?: string;
  caste?: string;
  isActive?: boolean;
}

export class StudentAdminService {
  /**
   * Lists students with pagination, search, and status filtering.
   */
  static async listStudents(options: ListStudentsOptions = {}) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Database is not configured on server.' };
    }

    const page = Math.max(1, options.page || 1);
    const limit = Math.min(100, Math.max(1, options.limit || 20));
    const offset = (page - 1) * limit;

    try {
      let query = supabase
        .from('students')
        .select(
          `
          id,
          admission_number,
          admission_id,
          full_name,
          contact_phone,
          date_of_admission,
          is_active,
          created_at,
          user_id,
          student_enrollments (
            roll_number,
            enrollment_status,
            classes (id, name),
            sections (id, name),
            academic_sessions (id, name, is_current)
          )
        `,
          { count: 'exact' }
        );

      if (options.isActive !== undefined) {
        query = query.eq('is_active', options.isActive);
      }

      if (options.accountStatus) {
        if (options.accountStatus === 'no_account') {
          query = query.is('user_id', null).not('contact_phone', 'is', null);
        } else if (options.accountStatus === 'active') {
          query = query.not('user_id', 'is', null).eq('is_active', true);
        } else if (options.accountStatus === 'inactive') {
          query = query.not('user_id', 'is', null).eq('is_active', false);
        } else if (options.accountStatus === 'no_mobile') {
          query = query.is('contact_phone', null);
        }
      }

      if (options.search && options.search.trim()) {
        const term = options.search.trim();
        query = query.or(`full_name.ilike.%${term}%,admission_number.ilike.%${term}%`);
      }

      query = query
        .order('admission_number', { ascending: true })
        .range(offset, offset + limit - 1);

      const [queryResult, allRes, provRes, inactRes, noMobRes] = await Promise.all([
        query,
        supabase.from('students').select('id', { count: 'exact', head: true }),
        supabase.from('students').select('id', { count: 'exact', head: true }).not('user_id', 'is', null),
        supabase.from('students').select('id', { count: 'exact', head: true }).not('user_id', 'is', null).eq('is_active', false),
        supabase.from('students').select('id', { count: 'exact', head: true }).is('contact_phone', null),
      ]);

      if (queryResult.error) {
        return { success: false, error: queryResult.error.message };
      }

      const total = allRes.count || 0;
      const provisioned = provRes.count || 0;
      const inactive = inactRes.count || 0;
      const noMobile = noMobRes.count || 0;
      const active = Math.max(0, provisioned - inactive);
      const pending = Math.max(0, total - provisioned - noMobile);

      const stats: StudentDirectoryStats = {
        total,
        active,
        provisioned,
        pending,
        inactive,
        noMobile,
      };

      return {
        success: true,
        data: queryResult.data || [],
        pagination: {
          page,
          limit,
          total: queryResult.count || 0,
          totalPages: Math.ceil((queryResult.count || 0) / limit),
        },
        stats,
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to list students.' };
    }
  }

  /**
   * Retrieves a single student record with complete enrollment history and profile linkage.
   */
  static async getStudentById(studentId: string) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Database is not configured.' };
    }

    try {
      const { data, error } = await supabase
        .from('students')
        .select(
          `
          *,
          student_enrollments (
            id,
            roll_number,
            enrollment_status,
            classes (id, name),
            sections (id, name),
            academic_sessions (id, name, is_current)
          ),
          student_fee_assignments (
            id,
            session_id,
            custom_discount,
            notes,
            fee_structures (id, name)
          ),
          student_opening_balances (
            id,
            amount,
            balance_type,
            source_reference,
            notes
          )
        `
        )
        .eq('id', studentId)
        .maybeSingle();

      if (error) {
        return { success: false, error: error.message };
      }

      if (!data) {
        return { success: false, error: 'Student record not found.' };
      }

      return { success: true, data };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to retrieve student.' };
    }
  }

  /**
   * Creates a new student master record.
   */
  static async createStudent(input: CreateStudentInput) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Database is not configured.' };
    }

    const { admissionNumber, fullName } = input;
    if (!admissionNumber || admissionNumber <= 0) {
      return { success: false, error: 'Valid positive admission number is required.' };
    }
    if (!fullName || !fullName.trim()) {
      return { success: false, error: 'Student full name is required.' };
    }

    const admissionId = `ADM-${admissionNumber}`;

    try {
      // 1. Check for collision on admission_number
      const { data: existing } = await supabase
        .from('students')
        .select('id')
        .eq('admission_number', admissionNumber)
        .maybeSingle();

      if (existing) {
        return {
          success: false,
          error: `Admission number ${admissionNumber} already belongs to an existing student.`,
        };
      }

      // 2. Insert student record
      const { data: student, error: insertErr } = await supabase
        .from('students')
        .insert({
          admission_number: admissionNumber,
          admission_id: admissionId,
          full_name: fullName.trim(),
          date_of_birth: input.dateOfBirth || null,
          gender: input.gender || null,
          father_guardian_name: input.fatherGuardianName?.trim() || null,
          mother_name: input.motherName?.trim() || null,
          contact_phone: input.contactPhone?.trim() || null,
          address: input.address?.trim() || null,
          religion: input.religion?.trim() || null,
          caste: input.caste?.trim() || null,
          date_of_admission: input.dateOfAdmission || new Date().toISOString().split('T')[0],
          is_active: true,
          user_id: null,
        })
        .select()
        .single();

      if (insertErr || !student) {
        return { success: false, error: insertErr?.message || 'Failed to create student record.' };
      }

      // 3. Optionally create enrollment record if session, class, and section provided
      if (input.sessionId && input.classId && input.sectionId) {
        await supabase.from('student_enrollments').insert({
          student_id: student.id,
          session_id: input.sessionId,
          class_id: input.classId,
          section_id: input.sectionId,
          roll_number: input.rollNumber || null,
          enrollment_status: 'active',
        });
      }

      return { success: true, data: student };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to create student.' };
    }
  }

  /**
   * Updates an existing student record.
   */
  static async updateStudent(studentId: string, updates: UpdateStudentInput) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Database is not configured.' };
    }

    try {
      const payload: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };

      if (updates.fullName !== undefined) payload.full_name = updates.fullName.trim();
      if (updates.dateOfBirth !== undefined) payload.date_of_birth = updates.dateOfBirth;
      if (updates.gender !== undefined) payload.gender = updates.gender;
      if (updates.fatherGuardianName !== undefined) payload.father_guardian_name = updates.fatherGuardianName.trim();
      if (updates.motherName !== undefined) payload.mother_name = updates.motherName.trim();
      if (updates.contactPhone !== undefined) payload.contact_phone = updates.contactPhone.trim();
      if (updates.address !== undefined) payload.address = updates.address.trim();
      if (updates.religion !== undefined) payload.religion = updates.religion.trim();
      if (updates.caste !== undefined) payload.caste = updates.caste.trim();
      if (updates.isActive !== undefined) payload.is_active = updates.isActive;

      const { data, error } = await supabase
        .from('students')
        .update(payload)
        .eq('id', studentId)
        .select()
        .single();

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true, data };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to update student.' };
    }
  }

  /**
   * Deactivates a student record and linked authentication profile without deleting historical records.
   */
  static async deactivateStudent(studentId: string) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Database is not configured.' };
    }

    try {
      // 1. Fetch student
      const { data: student, error: fetchErr } = await supabase
        .from('students')
        .select('id, user_id, is_active')
        .eq('id', studentId)
        .maybeSingle();

      if (fetchErr || !student) {
        return { success: false, error: 'Student record not found.' };
      }

      // 2. Mark student inactive
      const { error: updateErr } = await supabase
        .from('students')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('id', studentId);

      if (updateErr) {
        return { success: false, error: updateErr.message };
      }

      // 3. If linked to an auth profile, deactivate profile & ban auth user
      if (student.user_id) {
        await supabase
          .from('profiles')
          .update({ is_active: false, updated_at: new Date().toISOString() })
          .eq('user_id', student.user_id);

        try {
          await supabase.auth.admin.updateUserById(student.user_id, {
            ban_duration: '876000h',
          });
        } catch (authErr) {
          console.warn('[WARN] Could not update Auth ban for deactivated student:', authErr);
        }
      }

      return {
        success: true,
        message: 'Student record successfully deactivated. Historical enrollment and fee records preserved.',
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to deactivate student.' };
    }
  }
}
