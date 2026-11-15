// ============================================
// JPID PUBLIC SCHOOL — Admission Service (Frontend)
// ============================================
// Connects to backend API (/api/admissions) with
// seamless offline/local persistence fallback.
// Enforces proper sanitization, validation, and
// human-friendly Enquiry ID generation (ADM-2026-XXXX).
// ============================================

import type { AdmissionEnquiry, AdmissionFormData, AdmissionStatus } from '../../types';
import { getAuthHeaders } from '../auth/authService';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const LOCAL_STORAGE_KEY = 'jpid_admission_enquiries';

// Pre-seeded enquiries if localStorage is empty
const INITIAL_SAMPLE_ENQUIRIES: AdmissionEnquiry[] = [
  {
    id: 'enq-sample-1',
    enquiry_id: 'ADM-2026-0001',
    student_name: 'Aarav Sharma',
    date_of_birth: '2016-05-14',
    gender: 'Male',
    class_applying_for: 'Class 5',
    father_guardian_name: 'Rajesh Sharma',
    mother_name: 'Sunita Sharma',
    mobile_number: '9839401122',
    address: 'Tarapur Khurd, Bahraich, Uttar Pradesh',
    religion: 'Hinduism',
    caste: 'General',
    aadhaar_number: '234567891234',
    status: 'New',
    created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
    updated_at: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: 'enq-sample-2',
    enquiry_id: 'ADM-2026-0002',
    student_name: 'Ananya Verma',
    date_of_birth: '2019-09-21',
    gender: 'Female',
    class_applying_for: 'Class 2',
    father_guardian_name: 'Manoj Verma',
    mother_name: 'Kavita Verma',
    mobile_number: '9839403344',
    address: 'Metukaha Chauraha, Bahraich, Uttar Pradesh',
    religion: 'Hinduism',
    caste: 'OBC',
    aadhaar_number: '345678912345',
    status: 'Contacted',
    created_at: new Date(Date.now() - 86400000).toISOString(),
    updated_at: new Date(Date.now() - 86400000).toISOString(),
  },
];

function getStoredEnquiries(): AdmissionEnquiry[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(INITIAL_SAMPLE_ENQUIRIES));
      return INITIAL_SAMPLE_ENQUIRIES;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_SAMPLE_ENQUIRIES;
  }
}

function saveStoredEnquiries(data: AdmissionEnquiry[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('Failed to persist to localStorage:', err);
  }
}

export interface AdmissionSubmitResult {
  success: boolean;
  message: string;
  enquiry?: {
    id: string;
    enquiry_id: string;
    student_name: string;
    class_applying_for: string;
  };
  errors?: Record<string, string>;
}

export const admissionService = {
  /**
   * Submit a new Admission Enquiry
   */
  submitEnquiry: async (formData: AdmissionFormData): Promise<AdmissionSubmitResult> => {
    // 1. Client-Side Validation
    const cleanStudentName = formData.studentName.trim();
    const cleanFatherName = formData.fatherGuardianName.trim();
    const cleanMotherName = formData.motherName.trim();
    const cleanMobile = formData.mobileNumber.trim();
    const cleanAddress = formData.address.trim();
    const cleanReligion = formData.religion.trim();
    const cleanCaste = (formData.caste || '').trim();
    const cleanAadhaar = formData.aadhaarNumber.replace(/\s+/g, '').trim();

    const errors: Record<string, string> = {};

    if (!cleanStudentName) errors.studentName = "Please enter the student's name.";
    if (!formData.dateOfBirth) errors.dateOfBirth = 'Please enter a valid date of birth.';
    else {
      const dob = new Date(formData.dateOfBirth);
      const today = new Date();
      today.setHours(23, 59, 59, 999);
      if (isNaN(dob.getTime()) || dob > today) {
        errors.dateOfBirth = 'Please enter a valid date of birth.';
      }
    }

    if (!formData.gender) errors.gender = "Please select the student's gender.";
    if (!formData.classApplyingFor) errors.classApplyingFor = 'Please select the class you are applying for.';
    if (!cleanFatherName) errors.fatherGuardianName = "Please enter the father's or guardian's name.";
    if (!cleanMotherName) errors.motherName = "Please enter the mother's name.";

    // Indian 10-digit mobile number check
    if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
      errors.mobileNumber = 'Please enter a valid 10-digit mobile number.';
    }

    if (!cleanAddress) errors.address = 'Please enter the address.';
    if (!cleanReligion) errors.religion = 'Please enter/select the religion.';

    // 12-digit Aadhaar check
    if (!/^\d{12}$/.test(cleanAadhaar)) {
      errors.aadhaarNumber = 'Please enter a valid 12-digit Aadhaar number.';
    }

    if (Object.keys(errors).length > 0) {
      return {
        success: false,
        message: "We couldn't submit your enquiry right now. Please check your details and try again.",
        errors,
      };
    }

    // 2. Try Backend API first
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);

      const response = await fetch(`${API_BASE_URL}/admissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_name: cleanStudentName,
          date_of_birth: formData.dateOfBirth,
          gender: formData.gender,
          class_applying_for: formData.classApplyingFor,
          father_guardian_name: cleanFatherName,
          mother_name: cleanMotherName,
          mobile_number: cleanMobile,
          address: cleanAddress,
          religion: cleanReligion,
          caste: cleanCaste,
          aadhaar_number: cleanAadhaar,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        const result = await response.json();
        // Also sync to local backup
        if (result.enquiry) {
          const stored = getStoredEnquiries();
          stored.unshift({
            id: result.enquiry.id,
            enquiry_id: result.enquiry.enquiry_id,
            student_name: cleanStudentName,
            date_of_birth: formData.dateOfBirth,
            gender: formData.gender,
            class_applying_for: formData.classApplyingFor,
            father_guardian_name: cleanFatherName,
            mother_name: cleanMotherName,
            mobile_number: cleanMobile,
            address: cleanAddress,
            religion: cleanReligion,
            caste: cleanCaste,
            aadhaar_number: cleanAadhaar,
            status: 'New',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });
          saveStoredEnquiries(stored);
        }
        return result;
      } else {
        const errJson = await response.json().catch(() => null);
        if (!import.meta.env.DEV) {
          return {
            success: false,
            message: errJson?.message || 'Server error occurred while submitting enquiry. Please contact the admissions office.',
          };
        }
      }
    } catch (err: any) {
      if (!import.meta.env.DEV) {
        console.error('Admission API request failed in production:', err);
        return {
          success: false,
          message: 'Unable to connect to the admission portal server. Please check your internet connection or call the school office directly.',
        };
      }
      console.warn('[AdmissionService DEV] Backend unavailable; simulating local submission for dev preview.');
    }

    // 3. Fallback Local Execution (Simulates server persistence for local dev ONLY)
    await new Promise((r) => setTimeout(r, 600));

    const stored = getStoredEnquiries();
    const nextNumber = stored.length + 1;
    const year = new Date().getFullYear();
    const enquiryId = `ADM-${year}-${String(nextNumber).padStart(4, '0')}`;

    const newRecord: AdmissionEnquiry = {
      id: `enq-${Date.now()}`,
      enquiry_id: enquiryId,
      student_name: cleanStudentName,
      date_of_birth: formData.dateOfBirth,
      gender: formData.gender,
      class_applying_for: formData.classApplyingFor,
      father_guardian_name: cleanFatherName,
      mother_name: cleanMotherName,
      mobile_number: cleanMobile,
      address: cleanAddress,
      religion: cleanReligion,
      caste: cleanCaste,
      aadhaar_number: cleanAadhaar,
      status: 'New',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    stored.unshift(newRecord);
    saveStoredEnquiries(stored);

    return {
      success: true,
      message:
        'Thank you for your interest in JPID Public School! Your admission enquiry has been submitted successfully (Development Simulation). Our school representative will contact you shortly.',
      enquiry: {
        id: newRecord.id,
        enquiry_id: newRecord.enquiry_id,
        student_name: newRecord.student_name,
        class_applying_for: newRecord.class_applying_for,
      },
    };
  },

  /**
   * Get all admission enquiries (Admin)
   */
  getEnquiries: async (filters?: {
    search?: string;
    classApplying?: string;
    status?: string;
  }): Promise<AdmissionEnquiry[]> => {
    try {
      const params = new URLSearchParams();
      if (filters?.search) params.append('search', filters.search);
      if (filters?.classApplying && filters.classApplying !== 'all') params.append('classApplying', filters.classApplying);
      if (filters?.status && filters.status !== 'all') params.append('status', filters.status);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      const headers = await getAuthHeaders();

      const response = await fetch(`${API_BASE_URL}/admissions?${params.toString()}`, {
        headers,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (response.ok) {
        const json = await response.json();
        if (json.data) return json.data;
      } else if (!import.meta.env.DEV) {
        throw new Error('Failed to retrieve admission enquiries from server.');
      }
    } catch (err: any) {
      if (!import.meta.env.DEV) {
        throw err;
      }
      // Fallback to local storage for dev preview only
    }

    let list = getStoredEnquiries();

    if (filters?.search) {
      const q = filters.search.toLowerCase().trim();
      list = list.filter(
        (e) =>
          e.student_name.toLowerCase().includes(q) ||
          e.mobile_number.includes(q) ||
          e.enquiry_id.toLowerCase().includes(q)
      );
    }

    if (filters?.classApplying && filters.classApplying !== 'all') {
      list = list.filter((e) => e.class_applying_for === filters.classApplying);
    }

    if (filters?.status && filters.status !== 'all') {
      list = list.filter((e) => e.status === filters.status);
    }

    return list.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  },

  /**
   * Update status of an enquiry (Admin)
   */
  updateStatus: async (id: string, status: AdmissionStatus): Promise<boolean> => {
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/admissions/${id}/status`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status }),
      });
      if (response.ok) return true;
    } catch {
      // Local fallback
    }

    const stored = getStoredEnquiries();
    const index = stored.findIndex((e) => e.id === id || e.enquiry_id === id);
    if (index !== -1) {
      stored[index].status = status;
      stored[index].updated_at = new Date().toISOString();
      saveStoredEnquiries(stored);
      return true;
    }
    return false;
  },

  /**
   * Delete an enquiry (Admin)
   */
  deleteEnquiry: async (id: string): Promise<boolean> => {
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/admissions/${id}`, {
        method: 'DELETE',
        headers,
      });
      if (response.ok) return true;
    } catch {
      // Local fallback
    }

    const stored = getStoredEnquiries();
    const filtered = stored.filter((e) => e.id !== id && e.enquiry_id !== id);
    saveStoredEnquiries(filtered);
    return true;
  },

  /**
   * Convert an admission enquiry into a regular student (Admin)
   */
  admitStudent: async (
    id: string
  ): Promise<{
    success: boolean;
    message: string;
    data?: {
      studentId: string;
      admissionNumber: string;
      fullName: string;
      className: string;
      sectionName: string;
      enquiryId: string;
    };
  }> => {
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(`${API_BASE_URL}/admissions/${id}/admit`, {
        method: 'POST',
        headers,
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to convert admission enquiry.');
      }

      // Also update local storage cache if present
      const stored = getStoredEnquiries();
      const index = stored.findIndex((e) => e.id === id || e.enquiry_id === id);
      if (index !== -1) {
        stored[index].status = 'Admitted';
        stored[index].admission_number = result.data?.admissionNumber;
        stored[index].promoted_student_id = result.data?.studentId;
        stored[index].updated_at = new Date().toISOString();
        saveStoredEnquiries(stored);
      }

      return result;
    } catch (err: any) {
      if (!import.meta.env.DEV) {
        throw err;
      }

      // Local fallback for dev simulation only if backend request failed
      console.warn('[AdmissionService DEV] Simulating admission conversion locally:', err);
      const stored = getStoredEnquiries();
      const index = stored.findIndex((e) => e.id === id || e.enquiry_id === id);
      if (index !== -1) {
        const item = stored[index];
        if (item.status === 'Admitted') {
          throw new Error('This admission enquiry has already been admitted.');
        }

        const letters = (item.student_name || '').replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 4).padEnd(4, 'X');
        const digits = (item.mobile_number || '').replace(/\D/g, '').slice(-4);
        const simAdmNo = `${letters}${digits}`;

        stored[index].status = 'Admitted';
        stored[index].admission_number = simAdmNo;
        stored[index].promoted_student_id = `stu-${Date.now()}`;
        stored[index].updated_at = new Date().toISOString();
        saveStoredEnquiries(stored);

        return {
          success: true,
          message: 'Admission Successful! Student has been added to the regular student database (Simulation).',
          data: {
            studentId: stored[index].promoted_student_id!,
            admissionNumber: simAdmNo,
            fullName: item.student_name,
            className: item.class_applying_for,
            sectionName: 'A',
            enquiryId: item.enquiry_id,
          },
        };
      }

      throw err;
    }
  },
};
