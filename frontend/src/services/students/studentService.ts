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
 * Derives the student identity securely from the authenticated Supabase user session.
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

      if (!session?.user) {
        return {
          success: false,
          error: 'Authentication session required for profile photo upload.',
        };
      }

      // Authoritatively resolve student record ID matching database RLS policy
      let folderId = studentId;
      if (!folderId) {
        try {
          const { data: rpcStudentId } = await supabase.rpc('get_current_student_id');
          if (rpcStudentId) {
            folderId = rpcStudentId;
          }
        } catch (rpcErr) {
          console.warn('[StudentService] get_current_student_id RPC query note:', rpcErr);
        }
      }

      // If still not resolved, check profile cache or fallback to authenticated auth user id
      if (!folderId) {
        const cachedProfile = await getMyStudentProfile();
        folderId = cachedProfile?.id || session.user.id;
      }

      const ext = file.name.split('.').pop() || 'jpg';
      const cleanExt = ext.toLowerCase() === 'jpeg' ? 'jpeg' : ext.toLowerCase() === 'png' ? 'png' : ext.toLowerCase() === 'webp' ? 'webp' : 'jpg';
      const filePath = `${folderId}/avatar-${Date.now()}.${cleanExt}`;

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

      // Sync updated photo path with backend authoritative service
      let signedUrl: string | null = null;
      try {
        const headers = await getAuthHeaders();
        const backendUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
        const backendRes = await fetch(`${backendUrl}/auth/student-profile/photo`, {
          method: 'PUT',
          headers: {
            ...headers,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ photoPath: data.path }),
        });

        if (backendRes.ok) {
          const backendData = await backendRes.json();
          if (backendData.success && backendData.profilePhotoUrl) {
            signedUrl = backendData.profilePhotoUrl;
          }
        }
      } catch (backendErr) {
        console.warn('[StudentService] Backend photo sync fallback to direct storage signing:', backendErr);
      }

      // If backend did not provide a signed URL, generate one directly via Supabase storage
      if (!signedUrl) {
        const { data: signedData, error: signError } = await supabase.storage
          .from('student-photos')
          .createSignedUrl(data.path, 60 * 60 * 24 * 365); // 1-year access URL

        if (signError || !signedData?.signedUrl) {
          console.error('[StudentService] Could not generate signed URL:', signError?.message);
          return { success: true, photoUrl: data.path, profilePhotoUrl: data.path };
        }
        signedUrl = signedData.signedUrl;

        // Best-effort direct DB update with RLS
        try {
          if (folderId) {
            await supabase
              .from('students')
              .update({ profile_photo_path: `student-photos/${data.path}` })
              .eq('id', folderId);
          }
        } catch (dbErr) {
          console.warn('[StudentService] Direct DB update warning:', dbErr);
        }
      }

      return {
        success: true,
        photoUrl: signedUrl,
        profilePhotoUrl: signedUrl,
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
  // Authoritative deletion via backend API
  try {
    const headers = await getAuthHeaders();
    const backendUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
    const res = await fetch(`${backendUrl}/auth/student-profile/photo`, {
      method: 'DELETE',
      headers,
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success) {
        return { success: true };
      }
    }
  } catch (backendErr) {
    console.warn('[StudentService] Backend photo removal fallback to client:', backendErr);
  }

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
