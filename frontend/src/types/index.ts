// ============================================
// JPID PUBLIC SCHOOL — Type Definitions
// ============================================

export type Theme = 'light' | 'dark' | 'system';

export interface NavLink {
  labelKey: string;
  path: string;
  isExternal?: boolean;
  isCTA?: boolean;
}

export interface FooterSection {
  titleKey: string;
  links: FooterLink[];
}

export interface FooterLink {
  labelKey: string;
  path: string;
  isExternal?: boolean;
  isPlaceholder?: boolean;
}

export interface SchoolInfo {
  name: string;
  tagline: string;
  coreValues: string[];
  established: number;
  address: {
    line1: string;
    line2: string;
    city: string;
    state: string;
    country: string;
  };
}

export interface SectionBlock {
  id: string;
  titleKey: string;
  descriptionKey?: string;
  icon?: string;
}

export interface GameCategory {
  id: string;
  nameKey: string;
  descriptionKey: string;
  icon: string;
  accessLevel?: GameAccessLevel;
}

// ---------- Auth ----------
export type UserRole = 'student' | 'teacher' | 'admin';
export type GameAccessLevel = 'public' | 'student';

// ---------- Teacher Record ----------
export interface Teacher {
  id: string;
  userId?: string | null;     // Linked auth.users.id when portal login account is provisioned
  isAccountVerified?: boolean;
  accountStatus?: 'active' | 'unprovisioned' | 'invalid_mapping';
  accountWarning?: string;
  name: string;
  designation: string;        // e.g. "Senior Teacher"
  qualification: string;      // e.g. "M.Sc., B.Ed."
  subject: string;            // e.g. "Mathematics"
  contactEmail?: string;      // Teacher email address (serves as Portal Login ID)
  contactPhone?: string;      // Teacher mobile phone (serves as initial temporary password)
  photoUrl: string | null;
  joinedYear?: number;
  bio?: string;
  isActive: boolean;
  sortOrder: number;          // for display ordering
  createdAt: string;
  updatedAt: string;
}

// ---------- Student Record (school-provided, read-only for students) ----------
export interface StudentRecord {
  id: string;
  admissionId: string;         // e.g. "JPID20260125"
  admissionNumber: string;     // e.g. "ABHI2168" (TEXT in DB)
  name: string;
  class: string;               // e.g. "10"
  section: string;             // e.g. "A"
  rollNumber: number;          // e.g. 25
  academicSession: string;     // e.g. "2026–27"
  profilePhotoUrl: string | null;
  parentName?: string;
  mobileNumber?: string;
  address?: string | null;
}

export interface TeacherRecord {
  id: string;
  userId?: string | null;
  name: string;
  designation: string;
  qualification: string;
  subject: string;
  contactEmail?: string;
  contactPhone?: string;
  photoUrl: string | null;
  joinedYear?: number;
  bio?: string;
}

export interface AuthUser {
  id: string;
  userId?: string;
  role: UserRole;
  name: string;
  email?: string;
  phone?: string;
  /** True when the student must change their password before accessing the portal */
  mustChangePassword?: boolean;
  studentRecord?: StudentRecord;
  teacherRecord?: TeacherRecord;
}

// ---------- Admission Enquiry ----------
export type AdmissionStatus = 'New' | 'Contacted' | 'Under Review' | 'Admitted' | 'Rejected' | 'Closed';

export interface AdmissionFormData {
  studentName: string;
  dateOfBirth: string;
  gender: 'Male' | 'Female' | 'Other' | '';
  classApplyingFor: string;
  fatherGuardianName: string;
  motherName: string;
  mobileNumber: string;
  address: string;
  religion: string;
  caste?: string;
  aadhaarNumber: string;
}

export interface AdmissionEnquiry {
  id: string;
  enquiry_id: string;
  student_name: string;
  date_of_birth: string;
  gender: string;
  class_applying_for: string;
  father_guardian_name: string;
  mother_name: string;
  mobile_number: string;
  address: string;
  religion: string;
  caste: string;
  aadhaar_number: string;
  status: AdmissionStatus;
  admin_notes?: string | null;
  promoted_student_id?: string | null;
  admission_number?: string | null;
  admitted_at?: string | null;
  admitted_by?: string | null;
  created_at: string;
  updated_at: string;
}

// ---------- Complaint Management ----------
export type ComplaintStatus = 'New' | 'In Progress' | 'Resolved';

export interface ComplaintRecord {
  id: string;
  complaint_id: string;
  user_id?: string | null;
  student_id?: string | null;
  student_name: string;
  admission_number: string;
  parent_name: string;
  mobile_number: string;
  description: string;
  status: ComplaintStatus;
  admin_notes?: string | null;
  resolved_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SubmitComplaintPayload {
  student_name: string;
  admission_number: string;
  parent_name: string;
  mobile_number: string;
  description: string;
}

