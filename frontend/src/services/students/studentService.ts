// ============================================
// JPID PUBLIC SCHOOL — Student Service
// ============================================
// Mock API service for student-specific operations.
// All operations are scoped to the authenticated
// student's identity (resolved from session, NOT
// from frontend-supplied parameters).
//
// In production, replace with real API calls.
// ============================================

import type { StudentRecord } from '../../types';

// ---------- Types ----------
export interface PhotoUploadResult {
  success: boolean;
  photoUrl?: string;
  profilePhotoUrl?: string;
  error?: string;
}

// ---------- Constants ----------
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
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
 * Uploads a profile photo for the currently authenticated student.
 *
 * In production, this sends the file to a server endpoint that
 * resolves the student from the session — never from a URL parameter.
 */
export async function uploadProfilePhoto(file: File): Promise<PhotoUploadResult> {
  // Validate file
  const validationError = validatePhotoFile(file);
  if (validationError) {
    return { success: false, error: validationError };
  }

  // Simulate upload delay
  await new Promise((resolve) => setTimeout(resolve, 1200));

  // In mock mode, create a local object URL
  // In production, the server would return a CDN URL
  const photoUrl = URL.createObjectURL(file);

  return { success: true, photoUrl, profilePhotoUrl: photoUrl };
}

/**
 * Removes the profile photo for the currently authenticated student.
 *
 * In production, this calls a server endpoint that resolves the
 * student from the session.
 */
export async function removeProfilePhoto(): Promise<{ success: boolean; error?: string }> {
  // Simulate network delay
  await new Promise((resolve) => setTimeout(resolve, 600));
  return { success: true };
}

/**
 * Fetches the student profile for the currently authenticated student.
 * The student is resolved from the session, NOT from a URL parameter.
 *
 * In production, this would call GET /api/student/profile
 * (no student ID in the URL — server resolves from auth token).
 */
export async function getStudentProfile(
  _authStudentRecord: StudentRecord,
): Promise<StudentRecord> {
  // Simulate network delay
  await new Promise((resolve) => setTimeout(resolve, 300));

  // In mock mode, return the record passed from auth context.
  // In production, server returns the record for the authenticated user.
  return { ..._authStudentRecord };
}

export const studentService = {
  uploadProfilePhoto,
  removeProfilePhoto,
  getStudentProfile,
};
