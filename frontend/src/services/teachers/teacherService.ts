// ============================================
// JPID PUBLIC SCHOOL — Teacher Service
// ============================================
// Mock service for teacher data operations.
// Read operations: any authenticated user.
// Write operations: admin only.
//
// In production, replace with real API / Supabase calls.
// ============================================

import type { Teacher } from '../../types';

// ---------- Mock Data ----------

let MOCK_TEACHERS: Teacher[] = [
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

// ---------- Read Operations (authenticated users) ----------

/**
 * Fetches all active teachers, sorted by sortOrder.
 */
export async function getActiveTeachers(): Promise<Teacher[]> {
  await new Promise((r) => setTimeout(r, 400));
  return [...MOCK_TEACHERS]
    .filter((t) => t.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

// ---------- Admin-Only Operations ----------

/**
 * Fetches ALL teachers (including inactive), for admin management.
 */
export async function getAllTeachersAdmin(): Promise<Teacher[]> {
  await new Promise((r) => setTimeout(r, 400));
  return [...MOCK_TEACHERS].sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Creates a new teacher record. Admin only.
 */
export async function createTeacher(data: TeacherFormData): Promise<TeacherOperationResult> {
  await new Promise((r) => setTimeout(r, 600));

  const now = new Date().toISOString();
  const maxOrder = MOCK_TEACHERS.reduce((max, t) => Math.max(max, t.sortOrder), 0);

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

  MOCK_TEACHERS.push(newTeacher);
  return { success: true, teacher: newTeacher };
}

/**
 * Updates an existing teacher record. Admin only.
 */
export async function updateTeacher(
  id: string,
  data: Partial<TeacherFormData>,
): Promise<TeacherOperationResult> {
  await new Promise((r) => setTimeout(r, 600));

  const idx = MOCK_TEACHERS.findIndex((t) => t.id === id);
  if (idx === -1) {
    return { success: false, error: 'teachers.errors.notFound' };
  }

  const updated: Teacher = {
    ...MOCK_TEACHERS[idx],
    ...data,
    name: (data.name ?? MOCK_TEACHERS[idx].name).trim(),
    updatedAt: new Date().toISOString(),
  };

  MOCK_TEACHERS[idx] = updated;
  return { success: true, teacher: updated };
}

/**
 * Deletes a teacher record. Admin only.
 */
export async function deleteTeacher(id: string): Promise<TeacherOperationResult> {
  await new Promise((r) => setTimeout(r, 500));

  const idx = MOCK_TEACHERS.findIndex((t) => t.id === id);
  if (idx === -1) {
    return { success: false, error: 'teachers.errors.notFound' };
  }

  MOCK_TEACHERS = MOCK_TEACHERS.filter((t) => t.id !== id);
  return { success: true };
}

/**
 * Uploads a photo for a teacher. Admin only.
 */
export async function uploadTeacherPhoto(
  teacherId: string,
  file: File,
): Promise<{ success: boolean; photoUrl?: string; error?: string }> {
  const ALLOWED = ['image/jpeg', 'image/jpg', 'image/png'];
  const MAX_SIZE = 5 * 1024 * 1024;

  if (!ALLOWED.includes(file.type)) {
    return { success: false, error: 'teachers.errors.invalidPhotoType' };
  }
  if (file.size > MAX_SIZE) {
    return { success: false, error: 'teachers.errors.photoTooLarge' };
  }

  await new Promise((r) => setTimeout(r, 1000));
  const photoUrl = URL.createObjectURL(file);

  const idx = MOCK_TEACHERS.findIndex((t) => t.id === teacherId);
  if (idx !== -1) {
    MOCK_TEACHERS[idx] = { ...MOCK_TEACHERS[idx], photoUrl, updatedAt: new Date().toISOString() };
  }

  return { success: true, photoUrl };
}

export const teacherService = {
  getActiveTeachers,
  getAllTeachersAdmin,
  createTeacher,
  updateTeacher,
  deleteTeacher,
  uploadTeacherPhoto,
};
