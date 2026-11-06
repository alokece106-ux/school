// ============================================
// JPID PUBLIC SCHOOL — Teacher Service
// ============================================
// Authoritative API service for teacher operations.
// Read operations: accessible to public / authenticated users.
// Write operations: strictly guarded for administrators.
// ============================================

import type { Teacher } from '../../types';
import { supabase, isFrontendSupabaseConfigured } from '../../lib/supabase';
import { authenticatedFetch } from '../auth/authService';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// ---------- Initial Sample Data (Development Fallback Only) ----------
const INITIAL_SAMPLE_TEACHERS: Teacher[] = [
  {
    id: 'TCH001',
    name: 'Shri Ramesh Kumar',
    designation: 'Senior Teacher',
    qualification: 'M.A. (Hindi), B.Ed.',
    subject: 'Hindi',
    contactEmail: 'ramesh.kumar@jpidschool.edu.in',
    contactPhone: '9839400001',
    photoUrl: null,
    joinedYear: 2004,
    bio: 'Over 20 years of experience in teaching Hindi literature and grammar. Class teacher for Grade 10.',
    isActive: true,
    sortOrder: 1,
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
  },
  {
    id: 'TCH002',
    name: 'Smt. Priya Tripathi',
    designation: 'Teacher',
    qualification: 'M.Sc. (Mathematics), B.Ed.',
    subject: 'Mathematics',
    contactEmail: 'priya.tripathi@jpidschool.edu.in',
    contactPhone: '9839400002',
    photoUrl: null,
    joinedYear: 2010,
    bio: 'Specialises in making abstract mathematical concepts easy and engaging for students.',
    isActive: true,
    sortOrder: 2,
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
  },
  {
    id: 'TCH003',
    name: 'Shri Anil Verma',
    designation: 'Teacher',
    qualification: 'M.Sc. (Physics), B.Ed.',
    subject: 'Science (Physics)',
    contactEmail: 'anil.verma@jpidschool.edu.in',
    contactPhone: '9839400003',
    photoUrl: null,
    joinedYear: 2012,
    bio: 'Passionate about science education and practical experiments that bring classroom theory to life.',
    isActive: true,
    sortOrder: 3,
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
  },
  {
    id: 'TCH004',
    name: 'Smt. Sunita Yadav',
    designation: 'Teacher',
    qualification: 'M.A. (English), B.Ed.',
    subject: 'English',
    contactEmail: 'sunita.yadav@jpidschool.edu.in',
    contactPhone: '9839400004',
    photoUrl: null,
    joinedYear: 2015,
    bio: 'Focused on building strong reading, writing and communication skills in students.',
    isActive: true,
    sortOrder: 4,
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
  },
  {
    id: 'TCH005',
    name: 'Shri Suresh Singh',
    designation: 'Computer Teacher',
    qualification: 'B.Tech (Computer Science), M.C.A.',
    subject: 'Computer Science',
    contactEmail: 'suresh.singh@jpidschool.edu.in',
    contactPhone: '9839400005',
    photoUrl: null,
    joinedYear: 2018,
    bio: 'Brings industry experience to the classroom, teaching students programming, digital literacy and essential computer skills.',
    isActive: true,
    sortOrder: 5,
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
  },
  {
    id: 'TCH006',
    name: 'Smt. Kavita Gupta',
    designation: 'Teacher',
    qualification: 'M.A. (Social Science), B.Ed.',
    subject: 'Social Science',
    contactEmail: 'kavita.gupta@jpidschool.edu.in',
    contactPhone: '9839400006',
    photoUrl: null,
    joinedYear: 2016,
    bio: 'Inspires students to appreciate history, geography and civics through storytelling and discussion.',
    isActive: true,
    sortOrder: 6,
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
  },
];

let localDevTeachers: Teacher[] = [...INITIAL_SAMPLE_TEACHERS];

// Helper to convert backend snake_case row to frontend camelCase Teacher
function mapRowToTeacher(row: any): Teacher {
  return {
    id: row.id,
    userId: row.user_id || undefined,
    isAccountVerified: row.is_account_verified !== undefined ? Boolean(row.is_account_verified) : Boolean(row.user_id),
    accountStatus: row.account_status || (row.user_id ? 'active' : 'unprovisioned'),
    accountWarning: row.account_warning || undefined,
    name: row.name,
    designation: row.designation,
    qualification: row.qualification,
    subject: row.subject,
    contactEmail: row.contact_email || undefined,
    contactPhone: row.contact_phone || undefined,
    photoUrl: row.photo_path || null,
    joinedYear: row.joined_year || undefined,
    bio: row.bio || undefined,
    isActive: row.is_active ?? true,
    sortOrder: row.sort_order ?? 0,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

// ---------- Types ----------

export interface TeacherFormData {
  name: string;
  designation: string;
  qualification: string;
  subject: string;
  contactEmail?: string;
  contactPhone?: string;
  photoUrl?: string | null;
  joinedYear?: number;
  bio?: string;
  isActive?: boolean;
  sortOrder?: number;
}

export interface TeacherOperationResult {
  success: boolean;
  teacher?: Teacher;
  error?: string;
}

// ---------- Read Operations ----------

/**
 * Fetches all active teachers, sorted by sortOrder.
 */
export async function getActiveTeachers(): Promise<Teacher[]> {
  try {
    const res = await fetch(`${API_BASE_URL}/teachers`, {
      headers: { 'Content-Type': 'application/json' },
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.message || `Failed to load faculty directory (HTTP ${res.status})`);
    }

    const json = await res.json();
    if (json.data && Array.isArray(json.data)) {
      return json.data.map(mapRowToTeacher);
    }
    return [];
  } catch (err: any) {
    console.error('Failed to load teachers from API:', err);
    if (!import.meta.env.DEV) {
      throw err;
    }
  }

  // Development fallback
  return [...localDevTeachers]
    .filter((t) => t.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

// ---------- Admin-Only Operations ----------

/**
 * Fetches ALL teachers (including inactive), for admin management.
 */
/**
 * Fetches ALL teachers (including inactive), for admin management.
 */
export async function getAllTeachersAdmin(): Promise<Teacher[]> {
  try {
    const res = await authenticatedFetch(`${API_BASE_URL}/teachers/admin/all`);

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      if (res.status === 401) {
        throw new Error('Your session has expired or is invalid. Please log in again.');
      }
      throw new Error(errJson.message || `Failed to load teachers for administration (HTTP ${res.status})`);
    }

    const json = await res.json();
    if (json.data && Array.isArray(json.data)) {
      return json.data.map(mapRowToTeacher);
    }
    return [];
  } catch (err: any) {
    console.error('Failed to load admin teachers from API:', err);
    if (!import.meta.env.DEV) {
      throw err;
    }
  }

  // Development fallback
  return [...localDevTeachers].sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Creates a new teacher record. Admin only.
 */
export async function createTeacher(data: TeacherFormData): Promise<TeacherOperationResult> {
  try {
    const res = await authenticatedFetch(`${API_BASE_URL}/teachers`, {
      method: 'POST',
      body: JSON.stringify({
        name: data.name,
        designation: data.designation,
        qualification: data.qualification,
        subject: data.subject,
        contact_email: data.contactEmail,
        contact_phone: data.contactPhone,
        photo_path: data.photoUrl,
        joined_year: data.joinedYear,
        bio: data.bio,
        is_active: data.isActive,
        sort_order: data.sortOrder,
      }),
    });

    const json = await res.json().catch(() => ({}));
    if (res.ok && json.success && json.data) {
      const createdTeacher = mapRowToTeacher(json.data);
      localDevTeachers.push(createdTeacher);
      return { success: true, teacher: createdTeacher };
    }

    if (!import.meta.env.DEV) {
      return { success: false, error: json.message || 'teachers.errors.createFailed' };
    }
  } catch (err: any) {
    if (!import.meta.env.DEV) {
      return { success: false, error: err?.message || 'teachers.errors.createFailed' };
    }
  }

  // Development fallback
  const now = new Date().toISOString();
  const maxOrder = localDevTeachers.reduce((max, t) => Math.max(max, t.sortOrder), 0);
  const newTeacher: Teacher = {
    id: `TCH${String(Date.now()).slice(-6)}`,
    name: data.name.trim(),
    designation: data.designation.trim(),
    qualification: data.qualification.trim(),
    subject: data.subject.trim(),
    contactEmail: data.contactEmail?.trim() || undefined,
    contactPhone: data.contactPhone?.trim() || undefined,
    photoUrl: data.photoUrl ?? null,
    joinedYear: data.joinedYear,
    bio: data.bio?.trim() || undefined,
    isActive: data.isActive ?? true,
    sortOrder: data.sortOrder ?? maxOrder + 1,
    createdAt: now,
    updatedAt: now,
  };

  localDevTeachers.push(newTeacher);
  return { success: true, teacher: newTeacher };
}

/**
 * Updates an existing teacher record. Admin only.
 */
export async function updateTeacher(
  id: string,
  data: Partial<TeacherFormData>,
): Promise<TeacherOperationResult> {
  try {
    const res = await authenticatedFetch(`${API_BASE_URL}/teachers/${id}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: data.name,
        designation: data.designation,
        qualification: data.qualification,
        subject: data.subject,
        contact_email: data.contactEmail,
        contact_phone: data.contactPhone,
        photo_path: data.photoUrl,
        joined_year: data.joinedYear,
        bio: data.bio,
        is_active: data.isActive,
        sort_order: data.sortOrder,
      }),
    });

    const json = await res.json().catch(() => ({}));
    if (res.ok && json.success && json.data) {
      const updated = mapRowToTeacher(json.data);
      const idx = localDevTeachers.findIndex((t) => t.id === id);
      if (idx !== -1) localDevTeachers[idx] = updated;
      return { success: true, teacher: updated };
    }

    if (!import.meta.env.DEV) {
      return { success: false, error: json.message || 'teachers.errors.updateFailed' };
    }
  } catch (err: any) {
    if (!import.meta.env.DEV) {
      return { success: false, error: err?.message || 'teachers.errors.updateFailed' };
    }
  }

  // Development fallback
  const idx = localDevTeachers.findIndex((t) => t.id === id);
  if (idx === -1) {
    return { success: false, error: 'teachers.errors.notFound' };
  }

  const updated: Teacher = {
    ...localDevTeachers[idx],
    ...data,
    name: (data.name ?? localDevTeachers[idx].name).trim(),
    updatedAt: new Date().toISOString(),
  };

  localDevTeachers[idx] = updated;
  return { success: true, teacher: updated };
}

/**
 * Deletes a teacher record. Admin only.
 */
export async function deleteTeacher(id: string): Promise<TeacherOperationResult> {
  try {
    const res = await authenticatedFetch(`${API_BASE_URL}/teachers/${id}`, {
      method: 'DELETE',
    });

    const json = await res.json().catch(() => ({}));
    if (res.ok && json.success) {
      localDevTeachers = localDevTeachers.filter((t) => t.id !== id);
      return { success: true };
    }

    if (!import.meta.env.DEV) {
      return { success: false, error: json.message || 'teachers.errors.deleteFailed' };
    }
  } catch (err: any) {
    if (!import.meta.env.DEV) {
      return { success: false, error: err?.message || 'teachers.errors.deleteFailed' };
    }
  }

  // Development fallback
  const idx = localDevTeachers.findIndex((t) => t.id === id);
  if (idx === -1) {
    return { success: false, error: 'teachers.errors.notFound' };
  }

  localDevTeachers = localDevTeachers.filter((t) => t.id !== id);
  return { success: true };
}

/**
 * Uploads a photo for a teacher. Admin only.
 */
export async function uploadTeacherPhoto(
  teacherId: string,
  file: File,
): Promise<{ success: boolean; photoUrl?: string; error?: string }> {
  const ALLOWED = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  const MAX_SIZE = 5 * 1024 * 1024;

  if (!ALLOWED.includes(file.type)) {
    return { success: false, error: 'teachers.errors.invalidPhotoType' };
  }
  if (file.size > MAX_SIZE) {
    return { success: false, error: 'teachers.errors.photoTooLarge' };
  }

  if (isFrontendSupabaseConfigured) {
    try {
      const ext = file.name.split('.').pop() || 'jpg';
      const filePath = `${teacherId}/photo-${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('teacher-photos')
        .upload(filePath, file, { upsert: true });

      if (!uploadError) {
        const { data: signedData } = await supabase.storage
          .from('teacher-photos')
          .createSignedUrl(filePath, 60 * 60 * 24 * 365); // 1 year signed URL

        const photoUrl = signedData?.signedUrl || filePath;
        await updateTeacher(teacherId, { photoUrl });
        return { success: true, photoUrl };
      }
    } catch (e: any) {
      console.warn('[TeacherService] Supabase photo upload failed:', e?.message || e);
    }
  }

  // Development fallback
  const photoUrl = URL.createObjectURL(file);
  const idx = localDevTeachers.findIndex((t) => t.id === teacherId);
  if (idx !== -1) {
    localDevTeachers[idx] = { ...localDevTeachers[idx], photoUrl, updatedAt: new Date().toISOString() };
  }

  return { success: true, photoUrl };
}

/**
 * Provisions a login account for an existing teacher. Admin only.
 */
export async function provisionTeacherAccount(
  teacherId: string
): Promise<{ success: boolean; user?: any; error?: string }> {
  try {
    const res = await authenticatedFetch(`${API_BASE_URL}/admin/teachers/${teacherId}/account`, {
      method: 'POST',
      body: JSON.stringify({}),
    });

    const json = await res.json().catch(() => ({}));
    if (res.ok && json.success) {
      return { success: true, user: json.data };
    }
    return { success: false, error: json.message || 'Failed to create teacher account.' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error provisioning account.' };
  }
}

/**
 * Resets a teacher's password to their registered mobile number. Admin only.
 */
export async function resetTeacherPassword(
  teacherId: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const res = await authenticatedFetch(`${API_BASE_URL}/admin/teachers/${teacherId}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({}),
    });

    const json = await res.json().catch(() => ({}));
    if (res.ok && json.success) {
      return { success: true, message: json.message };
    }
    return { success: false, error: json.message || 'Failed to reset password.' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error resetting password.' };
  }
}

/**
 * Retrieves the currently authenticated teacher's profile. Teacher only.
 */
export async function getMyTeacherProfile(): Promise<Teacher | null> {
  try {
    const res = await authenticatedFetch(`${API_BASE_URL}/auth/teacher-profile`);
    if (!res.ok) return null;
    const json = await res.json().catch(() => ({}));
    if (json.success && json.data) {
      return {
        id: json.data.id,
        userId: json.data.userId,
        name: json.data.name,
        designation: json.data.designation,
        qualification: json.data.qualification,
        subject: json.data.subject,
        contactEmail: json.data.contactEmail,
        contactPhone: json.data.contactPhone,
        photoUrl: json.data.photoUrl,
        joinedYear: json.data.joinedYear,
        bio: json.data.bio,
        isActive: json.data.isActive ?? true,
        sortOrder: json.data.sortOrder ?? 0,
        createdAt: json.data.createdAt,
        updatedAt: json.data.updatedAt,
      };
    }
    return null;
  } catch (err) {
    console.warn('[TeacherService] Error fetching teacher profile:', err);
    return null;
  }
}

export const teacherService = {
  getActiveTeachers,
  getAllTeachersAdmin,
  createTeacher,
  updateTeacher,
  deleteTeacher,
  uploadTeacherPhoto,
  provisionTeacherAccount,
  resetTeacherPassword,
  getMyTeacherProfile,
};
