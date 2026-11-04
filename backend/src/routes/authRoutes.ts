// ============================================
// JPID PUBLIC SCHOOL — Student Auth Routes
// ============================================
// Student-facing authenticated endpoints for password change.
// Guarded by requireRole(['student']).
// ============================================

import { Router } from 'express';
import { requireRole } from '../middleware/adminAuthMiddleware.js';
import { supabase, isSupabaseConfigured, createEphemeralAuthClient } from '../lib/supabase.js';
import type { AuthenticatedRequest } from '../middleware/adminAuthMiddleware.js';
import type { Response } from 'express';

const router = Router();

/**
 * Resolves a storage path in the private 'student-photos' bucket to a signed URL.
 */
async function resolveStudentPhotoUrl(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('blob:') || path.startsWith('data:')) {
    return path;
  }
  if (!isSupabaseConfigured) return path;
  try {
    const cleanPath = path.replace(/^student-photos\//, '');
    const { data, error } = await supabase.storage
      .from('student-photos')
      .createSignedUrl(cleanPath, 60 * 60 * 24 * 365);
    if (!error && data?.signedUrl) {
      return data.signedUrl;
    }
  } catch (err) {
    console.warn('[AUTH] Error resolving student photo signed URL:', err);
  }
  return path;
}

/**
 * POST /api/auth/student-login
 * Authenticates a student using their admission number and password.
 * Resolves the student record in Supabase, validates that an Auth account exists,
 * and verifies the password via Supabase Auth without trusting arbitrary client inputs.
 */
router.post('/student-login', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { admissionNumber, password } = req.body || {};
    const cleanAdm = typeof admissionNumber === 'string' ? admissionNumber.trim() : '';
    const cleanPwd = typeof password === 'string' ? password.trim() : '';

    if (!cleanAdm || !cleanPwd) {
      res.status(400).json({
        success: false,
        message: 'Admission number and password are required.',
      });
      return;
    }

    if (!isSupabaseConfigured) {
      res.status(500).json({
        success: false,
        message: 'Authentication service is not configured on the server.',
      });
      return;
    }

    // 1. Resolve student record in database by admission number or admission ID
    const { data: student, error: studentErr } = await supabase
      .from('students')
      .select(`
        id,
        admission_number,
        admission_id,
        full_name,
        contact_phone,
        father_guardian_name,
        mother_name,
        address,
        profile_photo_path,
        user_id,
        is_active,
        student_enrollments (
          roll_number,
          enrollment_status,
          classes (id, name),
          sections (id, name),
          academic_sessions (id, name, is_current)
        )
      `)
      .or(`admission_number.ilike.${cleanAdm},admission_id.ilike.${cleanAdm}`)
      .maybeSingle();

    if (studentErr || !student) {
      res.status(401).json({
        success: false,
        message: 'Invalid admission number or password.',
      });
      return;
    }

    // 2. Check if student account has been provisioned
    if (!student.user_id) {
      res.status(403).json({
        success: false,
        notProvisioned: true,
        message: 'Your student authentication account has not been activated yet. Please contact the school administration to provision your portal account.',
      });
      return;
    }

    // 3. Check if student is active
    if (student.is_active === false) {
      res.status(403).json({
        success: false,
        message: 'This student account has been deactivated. Please contact the school administration.',
      });
      return;
    }

    // 4. Authenticate securely with Supabase Auth using an isolated client
    const candidateEmail = `adm${String(student.admission_number).toLowerCase()}@jpid.school`;
    const authClient = createEphemeralAuthClient();
    const { data: authData, error: authErr } = await authClient.auth.signInWithPassword({
      email: candidateEmail,
      password: cleanPwd,
    });

    if (authErr || !authData.session || !authData.user) {
      res.status(401).json({
        success: false,
        message: 'Invalid admission number or password.',
      });
      return;
    }

    // 5. Fetch profile from public.profiles
    const { data: profile } = await supabase
      .from('profiles')
      .select('id, user_id, role, display_name, email, phone, is_active')
      .eq('user_id', authData.user.id)
      .maybeSingle();

    if (profile && !profile.is_active) {
      res.status(403).json({
        success: false,
        message: 'Your account is currently inactive. Please contact school administration.',
      });
      return;
    }

    // 6. Build student details and enrollment
    const enrollments = Array.isArray(student.student_enrollments) ? student.student_enrollments : [];
    const currentEnrollment =
      enrollments.find((e: any) => e.academic_sessions?.is_current) ||
      enrollments[0] ||
      null;

    const enrollmentAny = currentEnrollment as any;
    const profilePhotoUrl = await resolveStudentPhotoUrl(student.profile_photo_path);
    const studentRecord = {
      id: student.id,
      admissionId: student.admission_id,
      admissionNumber: student.admission_number,
      name: student.full_name,
      class: (Array.isArray(enrollmentAny?.classes) ? enrollmentAny?.classes[0]?.name : enrollmentAny?.classes?.name) || '',
      section: (Array.isArray(enrollmentAny?.sections) ? enrollmentAny?.sections[0]?.name : enrollmentAny?.sections?.name) || '',
      rollNumber: enrollmentAny?.roll_number || 0,
      academicSession: (Array.isArray(enrollmentAny?.academic_sessions) ? enrollmentAny?.academic_sessions[0]?.name : enrollmentAny?.academic_sessions?.name) || '',
      profilePhotoUrl,
      parentName: student.father_guardian_name || student.mother_name || '',
      mobileNumber: student.contact_phone || profile?.phone || '',
      address: student.address || null,
    };

    const mustChangePassword = authData.user.user_metadata?.must_change_password === true;

    const user = {
      id: profile?.id || student.id,
      userId: authData.user.id,
      role: 'student',
      name: student.full_name,
      email: profile?.email || candidateEmail,
      phone: student.contact_phone || undefined,
      studentRecord,
      mustChangePassword,
    };

    res.status(200).json({
      success: true,
      message: 'Student authenticated successfully.',
      user,
      token: authData.session.access_token,
      refreshToken: authData.session.refresh_token,
      mustChangePassword,
    });
  } catch (err: any) {
    console.error('[AUTH] Unexpected error in student-login:', err);
    res.status(500).json({
      success: false,
      message: 'Internal server error during student login.',
    });
  }
});

/**
 * POST /api/auth/teacher-login
 * Authenticates a teacher using their registered email address and password.
 * Resolves teacher record in Supabase, validates provisioned Auth account,
 * verifies password via Supabase Auth, and checks must_change_password flag.
 */
router.post('/teacher-login', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body || {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanPwd = typeof password === 'string' ? password.trim() : '';

    if (!cleanEmail || !cleanPwd) {
      res.status(400).json({
        success: false,
        message: 'Registered email address and password are required.',
      });
      return;
    }

    if (!isSupabaseConfigured) {
      res.status(500).json({
        success: false,
        message: 'Authentication service is not configured on the server.',
      });
      return;
    }

    // 1. Resolve teacher record by registered contact_email (case-insensitive)
    const { data: teacher, error: teacherErr } = await supabase
      .from('teachers')
      .select('id, user_id, name, designation, qualification, subject, contact_email, contact_phone, photo_path, joined_year, bio, is_active')
      .ilike('contact_email', cleanEmail)
      .maybeSingle();

    if (teacherErr || !teacher) {
      res.status(401).json({
        success: false,
        message: 'Invalid email address or password.',
      });
      return;
    }

    // 2. Check if portal login account is provisioned
    if (!teacher.user_id) {
      res.status(403).json({
        success: false,
        notProvisioned: true,
        message: 'Your teacher portal account has not been activated yet. Please contact the school administration.',
      });
      return;
    }

    // 3. Check if teacher account is active
    if (teacher.is_active === false) {
      res.status(403).json({
        success: false,
        message: 'This teacher account has been deactivated. Please contact the school administration.',
      });
      return;
    }

    // 4. Authenticate securely with Supabase Auth
    const authClient = createEphemeralAuthClient();
    const { data: authData, error: authErr } = await authClient.auth.signInWithPassword({
      email: cleanEmail,
      password: cleanPwd,
    });

    if (authErr || !authData.session || !authData.user) {
      res.status(401).json({
        success: false,
        message: 'Invalid email address or password.',
      });
      return;
    }

    // 5. Fetch profile from public.profiles
    const { data: profile } = await supabase
      .from('profiles')
      .select('id, user_id, role, display_name, email, phone, is_active')
      .eq('user_id', authData.user.id)
      .maybeSingle();

    if (profile && !profile.is_active) {
      res.status(403).json({
        success: false,
        message: 'Your account is currently inactive. Please contact school administration.',
      });
      return;
    }

    const mustChangePassword = authData.user.user_metadata?.must_change_password === true;

    const teacherRecord = {
      id: teacher.id,
      name: teacher.name,
      designation: teacher.designation,
      qualification: teacher.qualification,
      subject: teacher.subject,
      contactEmail: teacher.contact_email,
      contactPhone: teacher.contact_phone,
      photoUrl: teacher.photo_path,
      joinedYear: teacher.joined_year,
      bio: teacher.bio,
    };

    const user = {
      id: profile?.id || teacher.id,
      userId: authData.user.id,
      role: 'teacher',
      name: teacher.name,
      email: profile?.email || teacher.contact_email || cleanEmail,
      phone: teacher.contact_phone || undefined,
      teacherRecord,
      mustChangePassword,
    };

    res.status(200).json({
      success: true,
      message: 'Teacher authenticated successfully.',
      user,
      token: authData.session.access_token,
      refreshToken: authData.session.refresh_token,
      mustChangePassword,
    });
  } catch (err: any) {
    console.error('[AUTH] Unexpected error in teacher-login:', err);
    res.status(500).json({
      success: false,
      message: 'Internal server error during teacher login.',
    });
  }
});

/**
 * POST /api/auth/change-password
 * Allows an authenticated student or teacher to change their password.
 * Clears the must_change_password flag in auth user_metadata after success.
 */
router.post(
  '/change-password',
  requireRole(['student', 'teacher']),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { newPassword } = req.body || {};

      if (!newPassword || typeof newPassword !== 'string' || newPassword.trim().length < 8) {
        res.status(400).json({
          success: false,
          message: 'New password must be at least 8 characters.',
        });
        return;
      }

      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized.' });
        return;
      }

      if (!isSupabaseConfigured) {
        res.status(500).json({ success: false, message: 'Auth service not configured.' });
        return;
      }

      // Update password via admin API
      const { error: pwdErr } = await supabase.auth.admin.updateUserById(userId, {
        password: newPassword.trim(),
        user_metadata: {
          must_change_password: false,
        },
      });

      if (pwdErr) {
        console.error('[AUTH] change-password failed:', pwdErr.message);
        res.status(400).json({
          success: false,
          message: 'Failed to update password: ' + pwdErr.message,
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: 'Password changed successfully. Please log in with your new password.',
      });
    } catch (err: any) {
      console.error('[AUTH] Unexpected error in change-password:', err);
      res.status(500).json({
        success: false,
        message: 'Internal server error during password change.',
      });
    }
  }
);

/**
 * GET /api/auth/student-profile
 * Retrieves the authenticated student's real profile from database.
 * Derives student identity strictly from the verified session (req.user.id).
 */
router.get(
  '/student-profile',
  requireRole(['student']),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized session.' });
        return;
      }

      if (!isSupabaseConfigured) {
        res.status(500).json({ success: false, message: 'Database service not configured.' });
        return;
      }

      // Fetch student linked to the authenticated user ID
      const { data: student, error: studentErr } = await supabase
        .from('students')
        .select(`
          id,
          admission_number,
          admission_id,
          full_name,
          contact_phone,
          father_guardian_name,
          mother_name,
          address,
          profile_photo_path,
          user_id,
          is_active,
          student_enrollments (
            roll_number,
            enrollment_status,
            classes (id, name),
            sections (id, name),
            academic_sessions (id, name, is_current)
          )
        `)
        .eq('user_id', userId)
        .maybeSingle();

      if (studentErr || !student) {
        res.status(404).json({ success: false, message: 'Student profile not found.' });
        return;
      }

      const enrollments = Array.isArray(student.student_enrollments) ? student.student_enrollments : [];
      const currentEnrollment =
        enrollments.find((e: any) => e.academic_sessions?.is_current) ||
        enrollments[0] ||
        null;

      const enrollmentAny = currentEnrollment as any;
      const profilePhotoUrl = await resolveStudentPhotoUrl(student.profile_photo_path);
      const studentData = {
        id: student.id,
        admissionId: student.admission_id,
        admissionNumber: student.admission_number,
        name: student.full_name,
        class: (Array.isArray(enrollmentAny?.classes) ? enrollmentAny?.classes[0]?.name : enrollmentAny?.classes?.name) || null,
        section: (Array.isArray(enrollmentAny?.sections) ? enrollmentAny?.sections[0]?.name : enrollmentAny?.sections?.name) || null,
        rollNumber: enrollmentAny?.roll_number ?? null,
        academicSession: (Array.isArray(enrollmentAny?.academic_sessions) ? enrollmentAny?.academic_sessions[0]?.name : enrollmentAny?.academic_sessions?.name) || null,
        profilePhotoUrl,
        parentName: student.father_guardian_name || student.mother_name || null,
        mobileNumber: student.contact_phone || null,
        address: student.address || null,
      };

      res.status(200).json({ success: true, data: studentData });
    } catch (err: any) {
      console.error('[AUTH] Failed to fetch student profile:', err);
      res.status(500).json({
        success: false,
        message: 'Internal server error retrieving student profile.',
      });
    }
  }
);

/**
 * PUT /api/auth/student-profile/photo
 * Updates the authenticated student's profile photo reference in the database.
 * Strictly verifies student identity from req.user.id (JWT session) and validates
 * that the photo path belongs exclusively to the student's permitted storage folder.
 */
router.put(
  '/student-profile/photo',
  requireRole(['student']),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized session.' });
        return;
      }

      if (!isSupabaseConfigured) {
        res.status(500).json({ success: false, message: 'Database service not configured.' });
        return;
      }

      const { photoPath } = req.body || {};
      if (!photoPath || typeof photoPath !== 'string') {
        res.status(400).json({ success: false, message: 'photoPath string is required.' });
        return;
      }

      // Fetch student linked to the authenticated user ID
      const { data: student, error: studentErr } = await supabase
        .from('students')
        .select('id, user_id, is_active, profile_photo_path')
        .eq('user_id', userId)
        .maybeSingle();

      if (studentErr || !student) {
        res.status(404).json({ success: false, message: 'Student profile not found.' });
        return;
      }

      if (student.is_active === false) {
        res.status(403).json({ success: false, message: 'Student account is inactive.' });
        return;
      }

      // Clean path: strip leading bucket name if present
      const cleanPath = photoPath.replace(/^student-photos\//, '').trim();

      // Path format validation:
      // Must be {UUID}/[filename].{ext} where UUID matches either student.id or userId
      const pathPattern = /^([0-9a-fA-F-]{36})\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp)$/;
      const match = cleanPath.match(pathPattern);

      if (!match) {
        res.status(400).json({
          success: false,
          message: 'Invalid photo storage path or unsupported format. Allowed: JPG, PNG, WEBP.',
        });
        return;
      }

      const folderId = match[1].toLowerCase();
      const validStudentId = student.id.toLowerCase();
      const validUserId = userId.toLowerCase();

      // Authorization check: Verify folder belongs to THIS student only
      if (folderId !== validStudentId && folderId !== validUserId) {
        res.status(403).json({
          success: false,
          message: 'Access denied. You may only update photos within your own student folder.',
        });
        return;
      }

      // Canonical storage path
      const canonicalPath = `student-photos/${cleanPath}`;

      // Update database record using authoritative server client
      const { error: updateErr } = await supabase
        .from('students')
        .update({
          profile_photo_path: canonicalPath,
          updated_at: new Date().toISOString(),
        })
        .eq('id', student.id);

      if (updateErr) {
        console.error('[AUTH] Failed to update student profile photo path in DB:', updateErr);
        res.status(500).json({ success: false, message: 'Failed to save profile photo in database.' });
        return;
      }

      // Generate signed URL for immediate frontend display
      const signedUrl = await resolveStudentPhotoUrl(canonicalPath);

      res.status(200).json({
        success: true,
        message: 'Profile photo updated successfully.',
        photoPath: canonicalPath,
        profilePhotoUrl: signedUrl,
      });
    } catch (err: any) {
      console.error('[AUTH] Unexpected error in student photo update:', err);
      res.status(500).json({ success: false, message: 'Internal server error updating photo.' });
    }
  }
);

/**
 * DELETE /api/auth/student-profile/photo
 * Removes the authenticated student's profile photo.
 * Resets profile_photo_path in database and removes the file from storage if present.
 */
router.delete(
  '/student-profile/photo',
  requireRole(['student']),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized session.' });
        return;
      }

      if (!isSupabaseConfigured) {
        res.status(500).json({ success: false, message: 'Database service not configured.' });
        return;
      }

      const { data: student, error: studentErr } = await supabase
        .from('students')
        .select('id, user_id, profile_photo_path')
        .eq('user_id', userId)
        .maybeSingle();

      if (studentErr || !student) {
        res.status(404).json({ success: false, message: 'Student profile not found.' });
        return;
      }

      const oldPath = student.profile_photo_path;

      // Update database
      const { error: updateErr } = await supabase
        .from('students')
        .update({
          profile_photo_path: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', student.id);

      if (updateErr) {
        console.error('[AUTH] Failed to remove student profile photo path:', updateErr);
        res.status(500).json({ success: false, message: 'Failed to remove photo in database.' });
        return;
      }

      // Best-effort cleanup of storage object
      if (oldPath) {
        try {
          const cleanOld = oldPath.replace(/^student-photos\//, '');
          await supabase.storage.from('student-photos').remove([cleanOld]);
        } catch (storageErr) {
          console.warn('[AUTH] Notice: Could not remove old storage file:', storageErr);
        }
      }

      res.status(200).json({
        success: true,
        message: 'Profile photo removed successfully.',
      });
    } catch (err: any) {
      console.error('[AUTH] Unexpected error removing student photo:', err);
      res.status(500).json({ success: false, message: 'Internal server error removing photo.' });
    }
  }
);

/**
 * GET /api/auth/teacher-profile
 * Retrieves the authenticated teacher's profile from database.
 * Derives teacher identity strictly from the verified session (req.user.id).
 */
router.get(
  '/teacher-profile',
  requireRole(['teacher']),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized session.' });
        return;
      }

      if (!isSupabaseConfigured) {
        res.status(500).json({ success: false, message: 'Database service not configured.' });
        return;
      }

      const { data: teacher, error: teacherErr } = await supabase
        .from('teachers')
        .select(`
          id,
          user_id,
          name,
          designation,
          qualification,
          subject,
          contact_email,
          contact_phone,
          photo_path,
          joined_year,
          bio,
          is_active,
          sort_order,
          created_at,
          updated_at
        `)
        .eq('user_id', userId)
        .maybeSingle();

      if (teacherErr || !teacher) {
        res.status(404).json({ success: false, message: 'Teacher profile not found.' });
        return;
      }

      const teacherData = {
        id: teacher.id,
        userId: teacher.user_id,
        name: teacher.name,
        designation: teacher.designation,
        qualification: teacher.qualification,
        subject: teacher.subject,
        contactEmail: teacher.contact_email || null,
        contactPhone: teacher.contact_phone || null,
        photoUrl: teacher.photo_path || null,
        joinedYear: teacher.joined_year || null,
        bio: teacher.bio || null,
        isActive: teacher.is_active,
        createdAt: teacher.created_at,
        updatedAt: teacher.updated_at,
      };

      res.status(200).json({ success: true, data: teacherData });
    } catch (err: any) {
      console.error('[AUTH] Failed to fetch teacher profile:', err);
      res.status(500).json({
        success: false,
        message: 'Internal server error retrieving teacher profile.',
      });
    }
  }
);

/**
 * GET /api/auth/teacher/students?class=5&section=A
 * Allows an authenticated teacher to fetch the student roster for a given
 * class and section. Returns roll number, name, and gender for attendance marking.
 */
router.get(
  '/teacher/students',
  requireRole(['teacher']),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const className = typeof req.query.class === 'string' ? req.query.class.trim() : '';
      const sectionName = typeof req.query.section === 'string' ? req.query.section.trim() : '';

      if (!className || !sectionName) {
        res.status(400).json({ success: false, message: 'Query parameters "class" and "section" are required.' });
        return;
      }

      if (!isSupabaseConfigured) {
        res.status(500).json({ success: false, message: 'Database service not configured.' });
        return;
      }

      // Resolve class record by name
      const { data: classRecord, error: classErr } = await supabase
        .from('classes')
        .select('id, name')
        .ilike('name', className)
        .maybeSingle();

      if (classErr || !classRecord) {
        res.status(200).json({ success: true, data: [] });
        return;
      }

      // Resolve section record by name
      const { data: sectionRecord, error: sectionErr } = await supabase
        .from('sections')
        .select('id, name')
        .ilike('name', sectionName)
        .maybeSingle();

      if (sectionErr || !sectionRecord) {
        res.status(200).json({ success: true, data: [] });
        return;
      }

      // Fetch current active enrollments for class+section, joining student data
      const { data: enrollments, error: enrollErr } = await supabase
        .from('student_enrollments')
        .select(`
          roll_number,
          enrollment_status,
          students (
            id,
            full_name,
            gender,
            is_active
          )
        `)
        .eq('class_id', classRecord.id)
        .eq('section_id', sectionRecord.id)
        .eq('enrollment_status', 'active')
        .order('roll_number', { ascending: true });

      if (enrollErr) {
        console.error('[AUTH] teacher/students fetch error:', enrollErr.message);
        res.status(500).json({ success: false, message: 'Failed to fetch student roster.' });
        return;
      }

      const students = (enrollments || [])
        .map((e: any) => {
          const student = Array.isArray(e.students) ? e.students[0] : e.students;
          if (!student || student.is_active === false) return null;
          return {
            rollNumber: e.roll_number,
            name: student.full_name || '—',
            gender: student.gender || '—',
          };
        })
        .filter(Boolean);

      res.status(200).json({ success: true, data: students });
    } catch (err: any) {
      console.error('[AUTH] Unexpected error in teacher/students:', err);
      res.status(500).json({ success: false, message: 'Internal server error retrieving student roster.' });
    }
  }
);

export default router;