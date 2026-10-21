// ============================================
// JPID PUBLIC SCHOOL — Student Service
// ============================================
// Authoritative service for student-specific operations,
// scoped to the authenticated student's session and backed
// by private Supabase Storage (`student-photos` bucket).
// ============================================

import type { StudentRecord } from '../../types';
import { supabase, isFrontendSupabaseConfigured } from '../../lib/supabase';
import { getAuthHeaders } from '../auth/authService';

// ---------- Types ----------
export interface PhotoUploadResult {
  success: boolean;
  photoUrl?: string;
  profilePhotoUrl?: string;
  error?: string;
}

// ---------- Constants ----------
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

// ---------- Validation ----------
function validatePhotoFile(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return 'student.photo.errorInvalidType';
  }
  if (file.size > MAX_FILE_SIZE) {
    return 'student.photo.errorTooLarge';
  }
  return null;
}

// ---------- Service ----------

/**
 * Uploads a profile photo for the currently authenticated student
 * to the private Supabase Storage `student-photos` bucket.
 */
export async function uploadProfilePhoto(
  file: File,
  studentId?: string,
): Promise<PhotoUploadResult> {
  const validationError = validatePhotoFile(file);
  if (validationError) {
    return { success: false, error: validationError };
  }

  if (isFrontendSupabaseConfigured) {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const folderId = studentId || session?.user?.id;
      if (!folderId) {
        return {
          success: false,
          error: 'Authentication session required for profile photo upload.',
        };
      }

      const ext = file.name.split('.').pop() || 'jpg';
      const filePath = `${folderId}/avatar-${Date.now()}.${ext}`;

      const { data, error: uploadError } = await supabase.storage
        .from('student-photos')
        .upload(filePath, file, {
          upsert: true,
          contentType: file.type,
        });

      if (uploadError) {
        console.error('[StudentService] Supabase photo upload error:', uploadError.message);
        return { success: false, error: uploadError.message };
      }

      // Generate a signed URL for private bucket viewing
      const { data: signedData, error: signError } = await supabase.storage
        .from('student-photos')
        .createSignedUrl(data.path, 60 * 60 * 24 * 365); // 1-year access URL

      if (signError || !signedData?.signedUrl) {
        console.error('[StudentService] Could not generate signed URL:', signError?.message);
        return { success: true, photoUrl: data.path, profilePhotoUrl: data.path };
      }

      // Update student profile photo path in database if possible
      try {
        if (studentId) {
          await supabase
            .from('students')
            .update({ profile_photo_path: data.path })
            .eq('id', studentId);
        } else if (session?.user?.id) {
          await supabase
            .from('students')
            .update({ profile_photo_path: data.path })
            .eq('user_id', session.user.id);
        }
      } catch (dbErr) {
        console.warn('[StudentService] Student photo path DB sync notice:', dbErr);
      }

      return {
        success: true,
        photoUrl: signedData.signedUrl,
        profilePhotoUrl: signedData.signedUrl,
      };
    } catch (err: any) {
      console.error('[StudentService] Unexpected upload error:', err);
      if (!import.meta.env.DEV) {
        return { success: false, error: err?.message || 'Failed to upload photo.' };
      }
    }
  }

  if (!import.meta.env.DEV) {
    return {
      success: false,
      error: 'Storage service is not configured on production server.',
    };
  }

  // Development-only fallback simulation
  console.warn('[StudentService DEV] Using local blob URL for photo preview.');
  await new Promise((resolve) => setTimeout(resolve, 800));
  const photoUrl = URL.createObjectURL(file);
  return { success: true, photoUrl, profilePhotoUrl: photoUrl };
}

/**
 * Removes the profile photo for the currently authenticated student.
 */
export async function removeProfilePhoto(studentId?: string): Promise<{ success: boolean; error?: string }> {
  if (isFrontendSupabaseConfigured) {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (studentId) {
        await supabase
          .from('students')
          .update({ profile_photo_path: null })
          .eq('id', studentId);
      } else if (session?.user?.id) {
        await supabase
          .from('students')
          .update({ profile_photo_path: null })
          .eq('user_id', session.user.id);
      }

      return { success: true };
    } catch (err: any) {
      console.error('[StudentService] Error removing photo:', err);
      return { success: false, error: err?.message || 'Failed to remove photo.' };
    }
  }

  await new Promise((resolve) => setTimeout(resolve, 400));
  return { success: true };
}

/**
 * Fetches authenticated student's real profile directly from the backend.
 * Derives student identity from verified session token; never trusts arbitrary client IDs.
 */
export async function getMyStudentProfile(): Promise<StudentRecord | null> {
  try {
    const headers = await getAuthHeaders();
    const backendUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
    const response = await fetch(`${backendUrl}/auth/student-profile`, {
      method: 'GET',
      headers,
    });

    if (!response.ok) return null;
    const json = await response.json();
    if (!json.success || !json.data) return null;
    const studentData = json.data as StudentRecord;

    if (
      studentData.profilePhotoUrl &&
      !studentData.profilePhotoUrl.startsWith('http') &&
      !studentData.profilePhotoUrl.startsWith('blob:') &&
      !studentData.profilePhotoUrl.startsWith('data:') &&
      isFrontendSupabaseConfigured
    ) {
      try {
        const cleanPath = studentData.profilePhotoUrl.replace(/^student-photos\//, '');
        const { data: signedData } = await supabase.storage
          .from('student-photos')
          .createSignedUrl(cleanPath, 60 * 60 * 24 * 365);
        if (signedData?.signedUrl) {
          studentData.profilePhotoUrl = signedData.signedUrl;
        }
      } catch (signErr) {
        console.warn('[studentService] Photo signing fallback warning:', signErr);
      }
    }

    return studentData;
  } catch (err) {
    console.warn('[studentService] Failed to fetch student profile:', err);
    return null;
  }
}

/**
 * Fetches student profile record
 */
export async function getStudentProfile(
  authStudentRecord: StudentRecord,
): Promise<StudentRecord> {
  return { ...authStudentRecord };
}

export const studentService = {
  uploadProfilePhoto,
  removeProfilePhoto,
  getStudentProfile,
  getMyStudentProfile,
};
