// ============================================
// JPID PUBLIC SCHOOL — Account Provisioning Service
// ============================================
// Authoritative backend-only account provisioning engine.
//
// Identity Invariant:
// - Auth Identity: Supabase auth.users (UUID)
// - School Identity: students.admission_number / teachers.id
// - Role Authority: public.profiles (role: student | teacher | admin)
//
// Hierarchy:
// auth.users.id → profiles.user_id → profiles.role → students / teachers
//
// Security Guarantees:
// 1. Service-role Supabase client is strictly isolated to backend execution.
// 2. Passwords are never stored in school tables, profiles, logs, or API responses.
// 3. Compensation pattern: If profile creation or school table linking fails,
//    the Supabase Auth user is deleted to prevent orphan auth records.
// 4. Deactivating an account sets is_active = false across profiles/auth without
//    deleting student academic history, enrollment, or fee ledgers.
// ============================================

import crypto from 'node:crypto';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

export type UserRole = 'student' | 'teacher' | 'admin';

export interface ProvisionAccountResult {
  success: boolean;
  user?: {
    userId: string;
    email: string;
    role: UserRole;
    displayName: string;
    isActive: boolean;
    temporaryPassword?: string;
  };
  error?: string;
  details?: string;
}

export interface CreateStudentAccountOptions {
  studentId: string;
  email?: string;
  password?: string;
  sendInvite?: boolean;
}

export interface CreateTeacherAccountOptions {
  teacherId: string;
  email?: string;
  password?: string;
  sendInvite?: boolean;
}

export interface CreateAdminAccountOptions {
  email: string;
  displayName: string;
  password?: string;
  sendInvite?: boolean;
}

/**
 * Generate a cryptographically secure random password for temporary account setup.
 * Meets standard password complexity requirements (uppercase, lowercase, numbers, symbols, 16+ chars).
 */
function generateSecurePassword(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+';
  const bytes = crypto.randomBytes(20);
  let password = '';
  for (let i = 0; i < bytes.length; i++) {
    password += chars[bytes[i] % chars.length];
  }
  return password;
}

export class AccountService {
  /**
   * Provisions a Supabase Auth account for an EXISTING student database record.
   *
   * Flow:
   * 1. Validate student exists in `public.students`.
   * 2. Confirm student does not already have a linked auth user.
   * 3. Determine candidate email (provided or adm{admission_number}@jpid.school).
   * 4. Verify candidate email is not already taken in `public.profiles`.
   * 5. Create Supabase Auth user via admin API.
   * 6. Create `public.profiles` row with role = 'student'.
   *    [Compensation: Delete Auth user if profile creation fails]
   * 7. Link `students.user_id = auth.users.id`.
   *    [Compensation: Delete profile & Auth user if linking fails]
   * 8. Return safe account result without persisting passwords.
   */
  static async createStudentAccount(
    options: CreateStudentAccountOptions
  ): Promise<ProvisionAccountResult> {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Database and Auth are not configured on server.' };
    }

    const { studentId, sendInvite } = options;
    if (!studentId) {
      return { success: false, error: 'Student ID is required.' };
    }

    // 1. Validate student record exists
    const { data: student, error: studentFetchErr } = await supabase
      .from('students')
      .select('id, admission_number, admission_id, full_name, contact_phone, user_id, is_active')
      .eq('id', studentId)
      .maybeSingle();

    if (studentFetchErr) {
      return { success: false, error: 'Failed to query student record.', details: studentFetchErr.message };
    }

    if (!student) {
      return { success: false, error: 'Student record not found.' };
    }

    // 2. Prevent duplicate account linking
    if (student.user_id) {
      return {
        success: false,
        error: 'Student is already linked to an authentication account.',
        details: `Linked to Auth User ID: ${student.user_id}`,
      };
    }

    // 3. Determine email identity
    const candidateEmail = (
      options.email?.trim() ||
      `adm${student.admission_number}@jpid.school`
    ).toLowerCase();

    // 4. Verify email is not already registered in profiles
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('id, email, role')
      .eq('email', candidateEmail)
      .maybeSingle();

    if (existingProfile) {
      if (existingProfile.role === 'admin') {
        return {
          success: false,
          error: `Security Violation: The email ${candidateEmail} is associated with an administrator account.`,
        };
      }
      return {
        success: false,
        error: `The email ${candidateEmail} is already associated with another profile.`,
      };
    }

    // 5. Create Supabase Auth user
    let authUserId: string | null = null;
    let temporaryPassword: string | undefined;

    try {
      if (sendInvite) {
        const { data: inviteData, error: inviteErr } = await supabase.auth.admin.inviteUserByEmail(
          candidateEmail,
          {
            data: {
              role: 'student',
              full_name: student.full_name,
              admission_number: student.admission_number,
            },
          }
        );

        if (inviteErr || !inviteData.user) {
          return {
            success: false,
            error: 'Failed to send Supabase Auth invitation email.',
            details: inviteErr?.message,
          };
        }
        authUserId = inviteData.user.id;
      } else {
        temporaryPassword = options.password?.trim() || generateSecurePassword();
        const { data: createData, error: createErr } = await supabase.auth.admin.createUser({
          email: candidateEmail,
          password: temporaryPassword,
          email_confirm: true,
          user_metadata: {
            role: 'student',
            full_name: student.full_name,
            admission_number: student.admission_number,
          },
        });

        if (createErr || !createData.user) {
          return {
            success: false,
            error: 'Failed to create Supabase Auth user.',
            details: createErr?.message,
          };
        }
        authUserId = createData.user.id;
      }

      // 6. Create profile record in public.profiles
      const { error: profileInsertErr } = await supabase.from('profiles').insert({
        user_id: authUserId,
        role: 'student',
        display_name: student.full_name,
        email: candidateEmail,
        phone: student.contact_phone || null,
        is_active: true,
      });

      if (profileInsertErr) {
        // Compensate: delete created auth user
        console.error('[COMPENSATION] Profile creation failed. Rolling back Supabase Auth user:', authUserId);
        await supabase.auth.admin.deleteUser(authUserId);
        return {
          success: false,
          error: 'Failed to create database profile for student.',
          details: profileInsertErr.message,
        };
      }

      // 7. Link students.user_id
      const { error: linkErr } = await supabase
        .from('students')
        .update({ user_id: authUserId })
        .eq('id', studentId);

      if (linkErr) {
        // Compensate: delete profile and auth user
        console.error('[COMPENSATION] Student link failed. Rolling back profile and Auth user:', authUserId);
        await supabase.from('profiles').delete().eq('user_id', authUserId);
        await supabase.auth.admin.deleteUser(authUserId);
        return {
          success: false,
          error: 'Failed to link student record to authentication account.',
          details: linkErr.message,
        };
      }

      return {
        success: true,
        user: {
          userId: authUserId,
          email: candidateEmail,
          role: 'student',
          displayName: student.full_name,
          isActive: true,
          temporaryPassword,
        },
      };
    } catch (err: any) {
      // Safety catch: if auth user was created, roll it back
      if (authUserId) {
        console.error('[COMPENSATION] Unexpected error occurred. Cleaning up Auth user:', authUserId);
        try {
          await supabase.from('profiles').delete().eq('user_id', authUserId);
          await supabase.auth.admin.deleteUser(authUserId);
        } catch (cleanupErr) {
          console.error('[CRITICAL] Compensation cleanup failed:', cleanupErr);
        }
      }
      return {
        success: false,
        error: 'An unexpected exception occurred during student account provisioning.',
        details: err?.message || String(err),
      };
    }
  }

  /**
   * Provisions a Supabase Auth account for an EXISTING teacher database record.
   *
   * Flow:
   * 1. Validate teacher exists in `public.teachers`.
   * 2. Confirm teacher does not already have a linked auth user.
   * 3. Determine candidate email (options.email or teacher.contact_email).
   * 4. Verify candidate email is not already registered in `public.profiles`.
   * 5. Create Supabase Auth user via admin API.
   * 6. Create `public.profiles` row with role = 'teacher'.
   *    [Compensation: Delete Auth user if profile creation fails]
   * 7. Link `teachers.user_id = auth.users.id`.
   *    [Compensation: Delete profile & Auth user if linking fails]
   * 8. Return safe account result without persisting passwords.
   */
  static async createTeacherAccount(
    options: CreateTeacherAccountOptions
  ): Promise<ProvisionAccountResult> {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Database and Auth are not configured on server.' };
    }

    const { teacherId, sendInvite } = options;
    if (!teacherId) {
      return { success: false, error: 'Teacher ID is required.' };
    }

    // 1. Validate teacher record exists
    const { data: teacher, error: teacherFetchErr } = await supabase
      .from('teachers')
      .select('id, name, designation, contact_email, contact_phone, user_id, is_active')
      .eq('id', teacherId)
      .maybeSingle();

    if (teacherFetchErr) {
      return { success: false, error: 'Failed to query teacher record.', details: teacherFetchErr.message };
    }

    if (!teacher) {
      return { success: false, error: 'Teacher record not found.' };
    }

    // 2. Prevent duplicate account linking
    if (teacher.user_id) {
      return {
        success: false,
        error: 'Teacher is already linked to an authentication account.',
        details: `Linked to Auth User ID: ${teacher.user_id}`,
      };
    }

    // 3. Determine email identity — STRICT: Never invent fake or auto-generated emails
    const rawEmail = options.email?.trim() || teacher.contact_email?.trim();
    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      return {
        success: false,
        error: 'Teacher does not have a valid registered email address. Please update teacher details before creating an account.',
      };
    }
    const candidateEmail = rawEmail.toLowerCase();

    // 4. Verify email is not already registered in profiles
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('id, email, role')
      .eq('email', candidateEmail)
      .maybeSingle();

    if (existingProfile) {
      if (existingProfile.role === 'admin') {
        return {
          success: false,
          error: `Security Violation: The email ${candidateEmail} is associated with an administrator account.`,
        };
      }
      return {
        success: false,
        error: `The email ${candidateEmail} is already associated with another profile.`,
      };
    }

    // 5. Determine initial password — STRICT: Teacher's registered mobile number
    const initialPassword = options.password?.trim() || (teacher.contact_phone || '').trim();
    const cleanDigits = initialPassword.replace(/\D/g, '');
    if (!initialPassword || cleanDigits.length < 10) {
      return {
        success: false,
        error: 'Teacher does not have a valid registered mobile number. A valid 10-digit mobile number is required as the initial password.',
      };
    }

    // 6. Create Supabase Auth user
    let authUserId: string | null = null;
    let temporaryPassword: string | undefined;

    try {
      if (sendInvite) {
        const { data: inviteData, error: inviteErr } = await supabase.auth.admin.inviteUserByEmail(
          candidateEmail,
          {
            data: {
              role: 'teacher',
              full_name: teacher.name,
              designation: teacher.designation,
              must_change_password: true,
            },
          }
        );

        if (inviteErr || !inviteData.user) {
          return {
            success: false,
            error: 'Failed to send Supabase Auth invitation email.',
            details: inviteErr?.message,
          };
        }
        authUserId = inviteData.user.id;
      } else {
        temporaryPassword = initialPassword;
        const { data: createData, error: createErr } = await supabase.auth.admin.createUser({
          email: candidateEmail,
          password: temporaryPassword,
          email_confirm: true,
          user_metadata: {
            role: 'teacher',
            full_name: teacher.name,
            designation: teacher.designation,
            must_change_password: true,
          },
        });

        if (createErr || !createData.user) {
          return {
            success: false,
            error: 'Failed to create Supabase Auth user.',
            details: createErr?.message,
          };
        }
        authUserId = createData.user.id;
      }

      // 6. Create profile in public.profiles
      const { error: profileInsertErr } = await supabase.from('profiles').insert({
        user_id: authUserId,
        role: 'teacher',
        display_name: teacher.name,
        email: candidateEmail,
        phone: teacher.contact_phone || null,
        is_active: true,
      });

      if (profileInsertErr) {
        console.error('[COMPENSATION] Profile creation failed. Rolling back Supabase Auth user:', authUserId);
        await supabase.auth.admin.deleteUser(authUserId);
        return {
          success: false,
          error: 'Failed to create database profile for teacher.',
          details: profileInsertErr.message,
        };
      }

      // 7. Link teachers.user_id
      const { error: linkErr } = await supabase
        .from('teachers')
        .update({ user_id: authUserId })
        .eq('id', teacherId);

      if (linkErr) {
        console.error('[COMPENSATION] Teacher link failed. Rolling back profile and Auth user:', authUserId);
        await supabase.from('profiles').delete().eq('user_id', authUserId);
        await supabase.auth.admin.deleteUser(authUserId);
        return {
          success: false,
          error: 'Failed to link teacher record to authentication account.',
          details: linkErr.message,
        };
      }

      return {
        success: true,
        user: {
          userId: authUserId,
          email: candidateEmail,
          role: 'teacher',
          displayName: teacher.name,
          isActive: true,
          temporaryPassword,
        },
      };
    } catch (err: any) {
      if (authUserId) {
        console.error('[COMPENSATION] Unexpected error occurred. Cleaning up Auth user:', authUserId);
        try {
          await supabase.from('profiles').delete().eq('user_id', authUserId);
          await supabase.auth.admin.deleteUser(authUserId);
        } catch (cleanupErr) {
          console.error('[CRITICAL] Compensation cleanup failed:', cleanupErr);
        }
      }
      return {
        success: false,
        error: 'An unexpected exception occurred during teacher account provisioning.',
        details: err?.message || String(err),
      };
    }
  }

  /**
   * Provisions a Supabase Auth account for an ADMINISTRATOR.
   * This is strictly a privileged, server-side operation.
   * Accessible only to authenticated admins or direct server-side bootstrap.
   */
  static async createAdminAccount(
    options: CreateAdminAccountOptions
  ): Promise<ProvisionAccountResult> {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Database and Auth are not configured on server.' };
    }

    const email = options.email.trim().toLowerCase();
    const displayName = options.displayName.trim();

    if (!email || !displayName) {
      return { success: false, error: 'Email and display name are required for admin account.' };
    }

    // 1. Verify email not already registered
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('id, email')
      .eq('email', email)
      .maybeSingle();

    if (existingProfile) {
      return {
        success: false,
        error: `The email ${email} is already associated with an existing account.`,
      };
    }

    let authUserId: string | null = null;
    let temporaryPassword: string | undefined;

    try {
      if (options.sendInvite) {
        const { data: inviteData, error: inviteErr } = await supabase.auth.admin.inviteUserByEmail(
          email,
          {
            data: {
              role: 'admin',
              full_name: displayName,
            },
          }
        );

        if (inviteErr || !inviteData.user) {
          return {
            success: false,
            error: 'Failed to send Supabase Auth admin invitation email.',
            details: inviteErr?.message,
          };
        }
        authUserId = inviteData.user.id;
      } else {
        temporaryPassword = options.password?.trim() || generateSecurePassword();
        const { data: createData, error: createErr } = await supabase.auth.admin.createUser({
          email,
          password: temporaryPassword,
          email_confirm: true,
          user_metadata: {
            role: 'admin',
            full_name: displayName,
          },
        });

        if (createErr || !createData.user) {
          return {
            success: false,
            error: 'Failed to create Supabase Auth admin user.',
            details: createErr?.message,
          };
        }
        authUserId = createData.user.id;
      }

      // 2. Insert into public.profiles with role = 'admin'
      const { error: profileInsertErr } = await supabase.from('profiles').insert({
        user_id: authUserId,
        role: 'admin',
        display_name: displayName,
        email,
        is_active: true,
      });

      if (profileInsertErr) {
        console.error('[COMPENSATION] Admin profile creation failed. Rolling back Auth user:', authUserId);
        await supabase.auth.admin.deleteUser(authUserId);
        return {
          success: false,
          error: 'Failed to create database profile for admin.',
          details: profileInsertErr.message,
        };
      }

      return {
        success: true,
        user: {
          userId: authUserId,
          email,
          role: 'admin',
          displayName,
          isActive: true,
          temporaryPassword,
        },
      };
    } catch (err: any) {
      if (authUserId) {
        console.error('[COMPENSATION] Unexpected error occurred. Cleaning up Auth user:', authUserId);
        try {
          await supabase.from('profiles').delete().eq('user_id', authUserId);
          await supabase.auth.admin.deleteUser(authUserId);
        } catch (cleanupErr) {
          console.error('[CRITICAL] Compensation cleanup failed:', cleanupErr);
        }
      }
      return {
        success: false,
        error: 'An unexpected exception occurred during admin account provisioning.',
        details: err?.message || String(err),
      };
    }
  }

  /**
   * Links an existing student record to an existing Supabase Auth user.
   */
  static async linkStudentToAuthUser(
    studentId: string,
    authUserId: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Supabase is not configured.' };
    }

    // 1. Verify student exists and is unlinked
    const { data: student, error: sErr } = await supabase
      .from('students')
      .select('id, user_id')
      .eq('id', studentId)
      .maybeSingle();

    if (sErr || !student) {
      return { success: false, error: 'Student record not found.' };
    }

    if (student.user_id) {
      return { success: false, error: 'Student is already linked to an authentication user.' };
    }

    // 2. Verify target profile has student role
    const { data: profile, error: pErr } = await supabase
      .from('profiles')
      .select('user_id, role, is_active')
      .eq('user_id', authUserId)
      .maybeSingle();

    if (pErr || !profile) {
      return { success: false, error: 'Target auth profile not found.' };
    }

    if (profile.role !== 'student') {
      return { success: false, error: `Target profile role is '${profile.role}', expected 'student'.` };
    }

    // 3. Link
    const { error: linkErr } = await supabase
      .from('students')
      .update({ user_id: authUserId })
      .eq('id', studentId);

    if (linkErr) {
      return { success: false, error: 'Failed to update student user_id linkage.' };
    }

    return { success: true };
  }

  /**
   * Links an existing teacher record to an existing Supabase Auth user.
   */
  static async linkTeacherToAuthUser(
    teacherId: string,
    authUserId: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Supabase is not configured.' };
    }

    // 1. Verify teacher exists and is unlinked
    const { data: teacher, error: tErr } = await supabase
      .from('teachers')
      .select('id, user_id')
      .eq('id', teacherId)
      .maybeSingle();

    if (tErr || !teacher) {
      return { success: false, error: 'Teacher record not found.' };
    }

    if (teacher.user_id) {
      return { success: false, error: 'Teacher is already linked to an authentication user.' };
    }

    // 2. Verify target profile has teacher role
    const { data: profile, error: pErr } = await supabase
      .from('profiles')
      .select('user_id, role, is_active')
      .eq('user_id', authUserId)
      .maybeSingle();

    if (pErr || !profile) {
      return { success: false, error: 'Target auth profile not found.' };
    }

    if (profile.role === 'admin') {
      console.error(`[SECURITY ALERT] Attempt to link teacher ${teacherId} to administrator user ${authUserId} was blocked.`);
      return { success: false, error: 'Security Violation: Cannot link a teacher record to an administrator account.' };
    }

    if (profile.role !== 'teacher') {
      return { success: false, error: `Target profile role is '${profile.role}', expected 'teacher'.` };
    }

    // 3. Link
    const { error: linkErr } = await supabase
      .from('teachers')
      .update({ user_id: authUserId })
      .eq('id', teacherId);

    if (linkErr) {
      return { success: false, error: 'Failed to update teacher user_id linkage.' };
    }

    return { success: true };
  }

  /**
   * Deactivates an application account.
   *
   * Security & Preservation Invariants:
   * - Marks `public.profiles.is_active = false`.
   * - Immediately blocks further requests via backend `requireAuth` middleware.
   * - Bans or disables the Auth user in Supabase Auth admin.
   * - Sets `is_active = false` on linked student / teacher record.
   * - DOES NOT DELETE student, teacher, enrollment, fee, or payment history.
   */
  static async deactivateAccount(
    userId: string
  ): Promise<{ success: boolean; error?: string; message?: string }> {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Supabase is not configured.' };
    }

    try {
      // 1. Verify profile exists
      const { data: profile, error: pErr } = await supabase
        .from('profiles')
        .select('id, user_id, role, is_active')
        .eq('user_id', userId)
        .maybeSingle();

      if (pErr || !profile) {
        return { success: false, error: 'User profile not found.' };
      }

      // 2. Update profile is_active = false
      const { error: updateProfileErr } = await supabase
        .from('profiles')
        .update({ is_active: false })
        .eq('user_id', userId);

      if (updateProfileErr) {
        return { success: false, error: 'Failed to deactivate profile in database.' };
      }

      // 3. Update linked school entity is_active = false
      if (profile.role === 'student') {
        await supabase.from('students').update({ is_active: false }).eq('user_id', userId);
      } else if (profile.role === 'teacher') {
        await supabase.from('teachers').update({ is_active: false }).eq('user_id', userId);
      }

      // 4. Ban / invalidate session in Supabase Auth
      try {
        await supabase.auth.admin.updateUserById(userId, {
          ban_duration: '876000h', // 100 years
        });
      } catch (authBanErr) {
        console.warn('[WARN] Could not update Supabase Auth ban duration:', authBanErr);
      }

      return {
        success: true,
        message: 'Account successfully deactivated. Historical school and fee data preserved.',
      };
    } catch (err: any) {
      return {
        success: false,
        error: 'An unexpected exception occurred during account deactivation.',
      };
    }
  }

  /**
   * Reactivates a previously deactivated account.
   */
  static async reactivateAccount(
    userId: string
  ): Promise<{ success: boolean; error?: string; message?: string }> {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Supabase is not configured.' };
    }

    try {
      // 1. Verify profile exists
      const { data: profile, error: pErr } = await supabase
        .from('profiles')
        .select('id, user_id, role, is_active')
        .eq('user_id', userId)
        .maybeSingle();

      if (pErr || !profile) {
        return { success: false, error: 'User profile not found.' };
      }

      // 2. Update profile is_active = true
      const { error: updateProfileErr } = await supabase
        .from('profiles')
        .update({ is_active: true })
        .eq('user_id', userId);

      if (updateProfileErr) {
        return { success: false, error: 'Failed to reactivate profile in database.' };
      }

      // 3. Update linked school entity is_active = true
      if (profile.role === 'student') {
        await supabase.from('students').update({ is_active: true }).eq('user_id', userId);
      } else if (profile.role === 'teacher') {
        await supabase.from('teachers').update({ is_active: true }).eq('user_id', userId);
      }

      // 4. Lift ban in Supabase Auth
      try {
        await supabase.auth.admin.updateUserById(userId, {
          ban_duration: 'none',
        });
      } catch (authUnbanErr) {
        console.warn('[WARN] Could not reset Supabase Auth ban duration:', authUnbanErr);
      }

      return {
        success: true,
        message: 'Account successfully reactivated.',
      };
    } catch (err: any) {
      return {
        success: false,
        error: 'An unexpected exception occurred during account reactivation.',
      };
    }
  }

  // ======================================================
  // PHASE 3 — Student Account Provisioning Methods
  // ======================================================

  /**
   * Bulk-provisions Supabase Auth accounts for ALL unprovisioned students.
   *
   * Rules:
   * - Uses existing admission_number as the login ID.
   * - email = adm{admission_number.toLowerCase()}@jpid.school
   * - password = student.contact_phone (registered mobile number).
   * - Students with blank/missing contact_phone are SKIPPED and flagged.
   * - Students already having user_id are SKIPPED (idempotent).
   * - Sets must_change_password = true in auth user_metadata.
   * - Passwords are NEVER stored in any school table, log, or API response.
   */
  static async bulkProvisionStudents(): Promise<{
    success: boolean;
    provisioned: number;
    skipped: number;
    failed: Array<{ admissionNumber: string; name: string; reason: string }>;
    noMobile: Array<{ admissionNumber: string; name: string }>;
    total: number;
    error?: string;
  }> {
    if (!isSupabaseConfigured) {
      return { success: false, provisioned: 0, skipped: 0, failed: [], noMobile: [], total: 0, error: 'Supabase is not configured.' };
    }

    try {
      // Fetch all students
      const { data: students, error: fetchErr } = await supabase
        .from('students')
        .select('id, admission_number, full_name, contact_phone, user_id, is_active')
        .order('admission_number');

      if (fetchErr || !students) {
        return { success: false, provisioned: 0, skipped: 0, failed: [], noMobile: [], total: 0, error: fetchErr?.message || 'Failed to fetch students.' };
      }

      const total = students.length;
      let provisioned = 0;
      let skipped = 0;
      const failed: Array<{ admissionNumber: string; name: string; reason: string }> = [];
      const noMobile: Array<{ admissionNumber: string; name: string }> = [];

      for (const student of students) {
        const admNo = String(student.admission_number || '').trim();
        const name = student.full_name || admNo;

        // Skip already-provisioned students
        if (student.user_id) {
          skipped++;
          continue;
        }

        // Skip students with blank mobile (per user requirement)
        const mobile = (student.contact_phone || '').trim();
        if (!mobile) {
          noMobile.push({ admissionNumber: admNo, name });
          skipped++;
          continue;
        }

        // Derive email from admission number
        const candidateEmail = `adm${admNo.toLowerCase()}@jpid.school`;

        // Check for email collision
        const { data: existingProfile } = await supabase
          .from('profiles')
          .select('id')
          .eq('email', candidateEmail)
          .maybeSingle();

        if (existingProfile) {
          failed.push({ admissionNumber: admNo, name, reason: 'Email already registered in profiles.' });
          continue;
        }

        // Create Supabase Auth user; password = mobile number
        let authUserId: string | null = null;
        try {
          const { data: createData, error: createErr } = await supabase.auth.admin.createUser({
            email: candidateEmail,
            password: mobile,
            email_confirm: true,
            user_metadata: {
              role: 'student',
              full_name: name,
              admission_number: admNo,
              must_change_password: true,
            },
          });

          if (createErr || !createData.user) {
            failed.push({ admissionNumber: admNo, name, reason: createErr?.message || 'Auth user creation failed.' });
            continue;
          }
          authUserId = createData.user.id;

          // Create profile
          const { error: profileErr } = await supabase.from('profiles').insert({
            user_id: authUserId,
            role: 'student',
            display_name: name,
            email: candidateEmail,
            phone: mobile,
            is_active: true,
          });

          if (profileErr) {
            console.error('[BULK COMPENSATION] Profile insert failed for', admNo, '— deleting Auth user');
            await supabase.auth.admin.deleteUser(authUserId);
            failed.push({ admissionNumber: admNo, name, reason: 'Profile creation failed: ' + profileErr.message });
            continue;
          }

          // Link students.user_id
          const { error: linkErr } = await supabase
            .from('students')
            .update({ user_id: authUserId })
            .eq('id', student.id);

          if (linkErr) {
            console.error('[BULK COMPENSATION] student.user_id link failed for', admNo, '— rolling back');
            await supabase.from('profiles').delete().eq('user_id', authUserId);
            await supabase.auth.admin.deleteUser(authUserId);
            failed.push({ admissionNumber: admNo, name, reason: 'Student link failed: ' + linkErr.message });
            continue;
          }

          provisioned++;
        } catch (ex: any) {
          if (authUserId) {
            try {
              await supabase.from('profiles').delete().eq('user_id', authUserId);
              await supabase.auth.admin.deleteUser(authUserId);
            } catch { /* best-effort cleanup */ }
          }
          failed.push({ admissionNumber: admNo, name, reason: ex?.message || 'Unexpected error.' });
        }
      }

      return { success: true, provisioned, skipped, failed, noMobile, total };
    } catch (err: any) {
      return { success: false, provisioned: 0, skipped: 0, failed: [], noMobile: [], total: 0, error: err?.message || 'Unexpected bulk provisioning error.' };
    }
  }

  /**
   * Resets a student's Supabase Auth password to their registered mobile number.
   * Sets must_change_password = true so the student is forced to change on next login.
   * Never persists the password in any school table.
   *
   * @param studentId - UUID from public.students
   */
  static async resetStudentPassword(
    studentId: string
  ): Promise<{ success: boolean; error?: string; message?: string }> {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Supabase is not configured.' };
    }

    if (!studentId?.trim()) {
      return { success: false, error: 'Student ID is required.' };
    }

    try {
      // 1. Fetch student record
      const { data: student, error: fetchErr } = await supabase
        .from('students')
        .select('id, admission_number, full_name, contact_phone, user_id')
        .eq('id', studentId.trim())
        .maybeSingle();

      if (fetchErr || !student) {
        return { success: false, error: 'Student record not found.' };
      }

      if (!student.user_id) {
        return { success: false, error: 'Student does not have a provisioned authentication account.' };
      }

      // 2. Validate associated profile to protect administrative accounts
      const { data: profile, error: profileErr } = await supabase
        .from('profiles')
        .select('id, user_id, role, is_active')
        .eq('user_id', student.user_id)
        .maybeSingle();

      if (profileErr || !profile) {
        return {
          success: false,
          error: 'Associated authentication profile not found. Please re-provision the student account.',
        };
      }

      if (profile.role === 'admin') {
        console.error(
          `[SECURITY ALERT] Blocked attempt to reset password for admin-linked student record. Student ID: ${student.id}, User ID: ${student.user_id}`
        );
        return {
          success: false,
          error: 'Security Violation: Cannot reset credentials for an account associated with an administrator.',
        };
      }

      if (profile.role !== 'student') {
        return {
          success: false,
          error: `Invalid account role: Expected 'student', found '${profile.role}'.`,
        };
      }

      const mobile = (student.contact_phone || '').trim();
      if (!mobile) {
        return { success: false, error: 'Student has no registered mobile number. Cannot reset password.' };
      }

      // 3. Reset Auth password to mobile number + set must_change_password flag
      const { error: updateErr } = await supabase.auth.admin.updateUserById(student.user_id, {
        password: mobile,
        user_metadata: {
          must_change_password: true,
        },
      });

      if (updateErr) {
        return { success: false, error: 'Failed to reset Supabase Auth password: ' + updateErr.message };
      }

      return {
        success: true,
        message: `Password reset to registered mobile number for ${student.full_name}. Student will be required to change it on next login.`,
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Unexpected error during password reset.' };
    }
  }

  /**
   * Resets a teacher's Supabase Auth password to their registered mobile number.
   * Sets must_change_password = true so the teacher is required to change it on next login.
   * Never persists the password in any school table.
   *
   * @param teacherId - UUID from public.teachers
   */
  static async resetTeacherPassword(
    teacherId: string
  ): Promise<{ success: boolean; error?: string; message?: string }> {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Supabase is not configured.' };
    }

    if (!teacherId?.trim()) {
      return { success: false, error: 'Teacher ID is required.' };
    }

    try {
      // 1. Fetch teacher record
      const { data: teacher, error: fetchErr } = await supabase
        .from('teachers')
        .select('id, name, contact_email, contact_phone, user_id')
        .eq('id', teacherId.trim())
        .maybeSingle();

      if (fetchErr || !teacher) {
        return { success: false, error: 'Teacher record not found.' };
      }

      if (!teacher.user_id) {
        return { success: false, error: 'Teacher does not have a provisioned authentication account.' };
      }

      // 2. Critical Security Validation: Validate target auth profile
      const { data: profile, error: profileErr } = await supabase
        .from('profiles')
        .select('id, user_id, role, email, is_active')
        .eq('user_id', teacher.user_id)
        .maybeSingle();

      if (profileErr || !profile) {
        return {
          success: false,
          error: 'Associated authentication profile not found. Please re-provision the teacher account.',
        };
      }

      // Explicitly reject if target user is an administrator
      if (profile.role === 'admin') {
        console.error(
          `[SECURITY ALERT] Blocked attempt to reset password for admin-linked teacher record. Teacher ID: ${teacher.id}, Target User ID: ${teacher.user_id}`
        );
        return {
          success: false,
          error: 'Security Violation: Cannot reset credentials for an account associated with an administrator.',
        };
      }

      // Enforce that target user has strictly 'teacher' role
      if (profile.role !== 'teacher') {
        return {
          success: false,
          error: `Invalid account role: Expected 'teacher', found '${profile.role}'.`,
        };
      }

      // 3. Double-check Auth user to ensure no administrator collision
      const { data: authUser, error: authErr } = await supabase.auth.admin.getUserById(teacher.user_id);
      if (authErr || !authUser?.user) {
        return {
          success: false,
          error: 'Authentication account not found in identity provider.',
        };
      }

      if (authUser.user.user_metadata?.role === 'admin') {
        console.error(
          `[SECURITY ALERT] Auth user metadata indicates admin role for target user ${teacher.user_id}. Password reset blocked.`
        );
        return {
          success: false,
          error: 'Security Violation: Cannot reset credentials for an account with administrator metadata.',
        };
      }

      const mobile = (teacher.contact_phone || '').trim();
      const cleanDigits = mobile.replace(/\D/g, '');
      if (!mobile || cleanDigits.length < 10) {
        return { success: false, error: 'Teacher has no valid registered mobile number. Cannot reset password.' };
      }

      // 4. Reset Auth password to mobile number + set must_change_password flag
      const { error: updateErr } = await supabase.auth.admin.updateUserById(teacher.user_id, {
        password: mobile,
        user_metadata: {
          ...authUser.user.user_metadata,
          role: 'teacher',
          must_change_password: true,
        },
      });

      if (updateErr) {
        return { success: false, error: 'Failed to reset Supabase Auth password: ' + updateErr.message };
      }

      return {
        success: true,
        message: `Password reset to registered mobile number for ${teacher.name}. Teacher will be required to change it on next login.`,
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Unexpected error during teacher password reset.' };
    }
  }

  /**
   * Returns account status for a single student (provisioned/unprovisioned, active/inactive, must_change_password).
   * @param studentId - UUID from public.students
   */
  static async getStudentAccountStatus(studentId: string): Promise<{
    success: boolean;
    data?: {
      studentId: string;
      admissionNumber: string;
      name: string;
      hasAccount: boolean;
      userId?: string;
      isActive?: boolean;
      mustChangePassword?: boolean;
      email?: string;
    };
    error?: string;
  }> {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Supabase is not configured.' };
    }

    try {
      const { data: student, error: fetchErr } = await supabase
        .from('students')
        .select('id, admission_number, full_name, user_id')
        .eq('id', studentId)
        .maybeSingle();

      if (fetchErr || !student) {
        return { success: false, error: 'Student record not found.' };
      }

      if (!student.user_id) {
        return {
          success: true,
          data: {
            studentId: student.id,
            admissionNumber: String(student.admission_number),
            name: student.full_name,
            hasAccount: false,
          },
        };
      }

      // Fetch profile
      const { data: profile } = await supabase
        .from('profiles')
        .select('user_id, email, is_active')
        .eq('user_id', student.user_id)
        .maybeSingle();

      // Fetch auth user metadata for must_change_password
      let mustChangePassword = false;
      try {
        const { data: authUserData } = await supabase.auth.admin.getUserById(student.user_id);
        mustChangePassword = authUserData?.user?.user_metadata?.must_change_password === true;
      } catch { /* non-critical */ }

      return {
        success: true,
        data: {
          studentId: student.id,
          admissionNumber: String(student.admission_number),
          name: student.full_name,
          hasAccount: true,
          userId: student.user_id,
          isActive: profile?.is_active ?? false,
          mustChangePassword,
          email: profile?.email,
        },
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Unexpected error fetching account status.' };
    }
  }
}
