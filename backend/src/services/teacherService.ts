// ============================================
// JPID PUBLIC SCHOOL — Teacher Service (Backend)
// ============================================
// Authoritative persistence and business logic for
// faculty and teacher management backed by Supabase `public.teachers`.
// ============================================

import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { AccountService } from './accountService.js';

export interface TeacherRow {
  id: string;
  user_id?: string | null;
  name: string;
  designation: string;
  qualification: string;
  subject: string;
  contact_email?: string | null;
  contact_phone?: string | null;
  photo_path?: string | null;
  joined_year?: number | null;
  bio?: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface CreateTeacherInput {
  name: string;
  designation: string;
  qualification: string;
  subject: string;
  contact_email: string;
  contact_phone: string;
  photo_path?: string | null;
  joined_year?: number | null;
  bio?: string | null;
  is_active?: boolean;
  sort_order?: number;
}

export interface UpdateTeacherInput {
  name?: string;
  designation?: string;
  qualification?: string;
  subject?: string;
  contact_email?: string | null;
  contact_phone?: string | null;
  photo_path?: string | null;
  joined_year?: number | null;
  bio?: string | null;
  is_active?: boolean;
  sort_order?: number;
}

export const TeacherService = {
  /**
   * Retrieves active teachers sorted by sort_order (Public/Authenticated)
   */
  async getActiveTeachers(): Promise<TeacherRow[]> {
    if (!isSupabaseConfigured) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Database service is not configured on production server.');
      }
      return [];
    }

    // NOTE: contact_email and contact_phone are intentionally excluded from the
    // public faculty listing. Only safe, non-sensitive public fields are returned.
    const { data, error } = await supabase
      .from('teachers')
      .select('id, name, designation, qualification, subject, photo_path, joined_year, bio, is_active, sort_order, created_at, updated_at')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      console.error('[TeacherService] Error fetching active teachers:', error.message);
      throw new Error(`Database error fetching teachers: ${error.message}`);
    }

    return (data as TeacherRow[]) || [];
  },

  /**
   * Retrieves all teachers including inactive (Admin only)
   */
  async getAllTeachersAdmin(): Promise<TeacherRow[]> {
    if (!isSupabaseConfigured) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Database service is not configured on production server.');
      }
      return [];
    }

    const { data, error } = await supabase
      .from('teachers')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      console.error('[TeacherService] Error fetching all teachers for admin:', error.message);
      throw new Error(`Database error fetching teachers: ${error.message}`);
    }

    const teachers = (data as TeacherRow[]) || [];

    // Verify account status and profile role for each teacher
    const userIds = teachers.map((t) => t.user_id).filter(Boolean) as string[];
    if (userIds.length > 0) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, role, is_active')
        .in('user_id', userIds);

      const profileMap = new Map((profiles || []).map((p) => [p.user_id, p]));

      for (const t of teachers) {
        if (t.user_id) {
          const prof = profileMap.get(t.user_id);
          if (!prof || prof.role !== 'teacher') {
            (t as any).is_account_verified = false;
            (t as any).account_status = 'invalid_mapping';
            (t as any).account_warning =
              prof?.role === 'admin'
                ? 'Security Warning: Linked to an administrator account. Must be re-provisioned.'
                : 'Warning: Missing or unverified teacher profile. Must be re-provisioned.';
          } else {
            (t as any).is_account_verified = true;
            (t as any).account_status = 'active';
          }
        } else {
          (t as any).is_account_verified = false;
          (t as any).account_status = 'unprovisioned';
        }
      }
    } else {
      for (const t of teachers) {
        (t as any).is_account_verified = false;
        (t as any).account_status = 'unprovisioned';
      }
    }

    return teachers;
  },

  /**
   * Retrieves single active teacher's safe public profile by ID.
   * Excludes contact_email, contact_phone, and user_id to prevent PII / initial-password exposure.
   */
  async getTeacherById(id: string): Promise<TeacherRow | null> {
    if (!isSupabaseConfigured) return null;

    const { data, error } = await supabase
      .from('teachers')
      .select('id, name, designation, qualification, subject, photo_path, joined_year, bio, is_active, sort_order, created_at, updated_at')
      .eq('id', id)
      .eq('is_active', true)
      .maybeSingle();

    if (error) {
      console.error('[TeacherService] Error fetching teacher by ID:', error.message);
      throw new Error(`Database error: ${error.message}`);
    }

    return (data as TeacherRow) || null;
  },

  /**
   * Creates a new teacher record in Supabase (Admin only)
   * Automatically provisions a login account with:
   * - Login ID = registered email address
   * - Initial password = registered mobile number
   * - Role = 'teacher', must_change_password = true
   * Rollback guarantees: If account provisioning fails, the teacher record is deleted.
   */
  async createTeacher(input: CreateTeacherInput): Promise<TeacherRow> {
    if (!isSupabaseConfigured) {
      throw new Error('Database service is not configured.');
    }

    const name = input.name?.trim();
    const designation = input.designation?.trim();
    const qualification = input.qualification?.trim();
    const subject = input.subject?.trim();

    if (!name || name.length < 2) throw new Error('Teacher name is required (min 2 characters).');
    if (!designation) throw new Error('Designation is required.');
    if (!qualification) throw new Error('Qualification is required.');
    if (!subject) throw new Error('Subject is required.');

    // 1. Mandatory Email Address & Format Validation
    const cleanEmail = (input.contact_email || '').trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('A valid email address is mandatory for creating a teacher account.');
    }

    // 2. Mandatory Mobile Number & Format Validation (serves as initial login password)
    const cleanPhone = (input.contact_phone || '').trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '');
    if (!cleanPhone || phoneDigits.length < 10) {
      throw new Error('A valid registered mobile number (at least 10 digits) is required for teacher initial password.');
    }

    // 3. Email Uniqueness Validation across teachers
    const { data: existingTeacher, error: checkTeacherErr } = await supabase
      .from('teachers')
      .select('id, name')
      .ilike('contact_email', cleanEmail)
      .maybeSingle();

    if (!checkTeacherErr && existingTeacher) {
      throw new Error(`A teacher with email address "${cleanEmail}" already exists.`);
    }

    // 4. Email Uniqueness Validation across profiles
    const { data: existingProfile, error: checkProfileErr } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (!checkProfileErr && existingProfile) {
      throw new Error(`The email address "${cleanEmail}" is already associated with another system account.`);
    }

    // 5. Insert teacher record
    const { data: createdTeacher, error: insertError } = await supabase
      .from('teachers')
      .insert({
        name,
        designation,
        qualification,
        subject,
        contact_email: cleanEmail,
        contact_phone: cleanPhone,
        photo_path: input.photo_path || null,
        joined_year: input.joined_year || null,
        bio: input.bio?.trim() || null,
        is_active: input.is_active ?? true,
        sort_order: input.sort_order ?? 0,
      })
      .select('*')
      .single();

    if (insertError || !createdTeacher) {
      console.error('[TeacherService] Error creating teacher record:', insertError?.message);
      throw new Error(`Failed to create teacher: ${insertError?.message || 'Database error'}`);
    }

    // 6. Automatic Account Creation via AccountService
    try {
      const accountResult = await AccountService.createTeacherAccount({
        teacherId: createdTeacher.id,
        email: cleanEmail,
        password: cleanPhone,
      });

      if (!accountResult.success) {
        // ROLLBACK: Delete teacher record so no orphan/inconsistent record is left in database
        console.error('[TeacherService] Account creation failed. Rolling back teacher record:', createdTeacher.id);
        await supabase.from('teachers').delete().eq('id', createdTeacher.id);
        throw new Error(accountResult.error || 'Failed to automatically create teacher login account.');
      }

      // 7. Return the teacher record with linked user_id
      const { data: linkedTeacher } = await supabase
        .from('teachers')
        .select('*')
        .eq('id', createdTeacher.id)
        .maybeSingle();

      return (linkedTeacher || createdTeacher) as TeacherRow;
    } catch (provisionErr: any) {
      // Ensure rollback on any exception
      console.error('[TeacherService] Provisioning exception. Ensuring rollback for teacher:', createdTeacher.id);
      await supabase.from('teachers').delete().eq('id', createdTeacher.id);
      throw new Error(provisionErr?.message || 'Failed to provision teacher authentication account.');
    }
  },

  /**
   * Updates an existing teacher record in Supabase (Admin only)
   * If the teacher did not previously have a login account, and now has both
   * valid email and valid mobile number, creates their login account automatically.
   */
  async updateTeacher(id: string, input: UpdateTeacherInput): Promise<TeacherRow> {
    if (!isSupabaseConfigured) {
      throw new Error('Database service is not configured.');
    }

    const updatePayload: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (input.name !== undefined) updatePayload.name = input.name.trim();
    if (input.designation !== undefined) updatePayload.designation = input.designation.trim();
    if (input.qualification !== undefined) updatePayload.qualification = input.qualification.trim();
    if (input.subject !== undefined) updatePayload.subject = input.subject.trim();

    if (input.contact_email !== undefined) {
      const trimmedEmail = input.contact_email?.trim().toLowerCase() || null;
      if (trimmedEmail) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
          throw new Error('Invalid email address format.');
        }
        // Validate email uniqueness against other teachers
        const { data: conflictTeacher } = await supabase
          .from('teachers')
          .select('id')
          .ilike('contact_email', trimmedEmail)
          .neq('id', id)
          .maybeSingle();

        if (conflictTeacher) {
          throw new Error(`The email "${trimmedEmail}" is already used by another teacher.`);
        }

        // Validate that email is not an administrator email
        const { data: adminProfile } = await supabase
          .from('profiles')
          .select('id')
          .ilike('email', trimmedEmail)
          .eq('role', 'admin')
          .maybeSingle();

        if (adminProfile) {
          throw new Error('Security Violation: A teacher cannot be assigned an administrator email address.');
        }
      }
      updatePayload.contact_email = trimmedEmail;
    }

    if (input.contact_phone !== undefined) {
      const trimmedPhone = input.contact_phone?.trim() || null;
      if (trimmedPhone) {
        const cleanDigits = trimmedPhone.replace(/\D/g, '');
        if (cleanDigits.length < 10) {
          throw new Error('Mobile number must be at least 10 digits.');
        }
      }
      updatePayload.contact_phone = trimmedPhone;
    }

    if (input.photo_path !== undefined) updatePayload.photo_path = input.photo_path;
    if (input.joined_year !== undefined) updatePayload.joined_year = input.joined_year;
    if (input.bio !== undefined) updatePayload.bio = input.bio?.trim() || null;
    if (input.is_active !== undefined) updatePayload.is_active = input.is_active;
    if (input.sort_order !== undefined) updatePayload.sort_order = input.sort_order;

    const { data, error } = await supabase
      .from('teachers')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      console.error('[TeacherService] Error updating teacher:', error.message);
      throw new Error(`Failed to update teacher: ${error.message}`);
    }

    const updatedRow = data as TeacherRow;

    // Check if teacher has no user_id and now has both valid email & mobile
    if (!updatedRow.user_id && updatedRow.contact_email && updatedRow.contact_phone) {
      const email = updatedRow.contact_email.trim().toLowerCase();
      const phoneDigits = updatedRow.contact_phone.replace(/\D/g, '');
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && phoneDigits.length >= 10) {
        try {
          const accountResult = await AccountService.createTeacherAccount({
            teacherId: id,
            email,
            password: updatedRow.contact_phone.trim(),
          });
          if (accountResult.success) {
            const { data: reloaded } = await supabase
              .from('teachers')
              .select('*')
              .eq('id', id)
              .maybeSingle();
            if (reloaded) return reloaded as TeacherRow;
          }
        } catch (autoAccountErr) {
          console.warn('[TeacherService] Auto-provisioning on update notice:', autoAccountErr);
        }
      }
    }

    return updatedRow;
  },

  /**
   * Deletes a teacher record from Supabase (Admin only)
   */
  async deleteTeacher(id: string): Promise<boolean> {
    if (!isSupabaseConfigured) {
      throw new Error('Database service is not configured.');
    }

    const { error } = await supabase
      .from('teachers')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('[TeacherService] Error deleting teacher:', error.message);
      throw new Error(`Failed to delete teacher: ${error.message}`);
    }

    return true;
  },
};
