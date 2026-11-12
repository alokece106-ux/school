// ============================================
// JPID PUBLIC SCHOOL — Frontend Attendance Service
// ============================================
// Authoritative API client for Admin & Teacher Attendance Operations
// ============================================

import { authenticatedFetch } from '../auth/authService';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

/**
 * Returns current date in Indian Standard Time (Asia/Kolkata) in YYYY-MM-DD format
 * (prevents UTC timezone shift and ensures teacher and admin dashboards are in sync).
 */
export const getLocalTodayDate = (): string => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
};

export interface SchoolAttendanceSummary {
  date: string;
  totalStudents: number;
  totalPresent: number;
  totalAbsent: number;
  attendancePercentage: number;
  totalClasses: number;
  submittedClasses: number;
}

export interface ClassAttendanceSummaryItem {
  classId: string;
  className: string;
  numericOrder: number;
  totalEnrolled: number;
  presentCount: number;
  absentCount: number;
  attendancePercentage: number | null;
  isSubmitted: boolean;
}

export interface StudentAttendanceDetailItem {
  studentId: string;
  rollNo: number;
  name: string;
  gender: string;
  status: 'present' | 'absent' | null;
  admissionNumber: string;
}

export interface ClassAttendanceDetailsResponse {
  classInfo: { id: string; name: string };
  date: string;
  isSubmitted: boolean;
  students: StudentAttendanceDetailItem[];
}

export interface StudentAttendanceSummary {
  totalClasses: number;
  present: number;
  absent: number;
  percentage: number;
}

export interface StudentAttendanceRecordItem {
  id: string;
  date: string; // YYYY-MM-DD
  dayOfWeek: string;
  dayIndex: number;
  status: 'present' | 'absent';
  remarks: string | null;
}

export interface StudentAttendanceRecordsResponse {
  summary: StudentAttendanceSummary;
  records: StudentAttendanceRecordItem[];
}

export const AttendanceService = {
  /**
   * Fetch overall school summary for a specific date
   */
  async getSchoolSummary(date: string): Promise<SchoolAttendanceSummary> {
    const res = await authenticatedFetch(`${API_BASE_URL}/admin/attendance/summary?date=${encodeURIComponent(date)}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to fetch school attendance summary.');
    }
    const json = await res.json();
    return json.data;
  },

  /**
   * Fetch class-wise attendance summaries for a specific date
   */
  async getClassSummaries(date: string): Promise<ClassAttendanceSummaryItem[]> {
    const res = await authenticatedFetch(`${API_BASE_URL}/admin/attendance/classes?date=${encodeURIComponent(date)}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to fetch class attendance summaries.');
    }
    const json = await res.json();
    return json.data;
  },

  /**
   * Fetch detailed roster and recorded attendance for a class on a date
   */
  async getClassDetails(
    classId: string,
    date: string,
    sectionId?: string,
    signal?: AbortSignal
  ): Promise<ClassAttendanceDetailsResponse> {
    const query = sectionId
      ? `?date=${encodeURIComponent(date)}&sectionId=${encodeURIComponent(sectionId)}`
      : `?date=${encodeURIComponent(date)}`;

    // Try authorized teacher attendance endpoint first, then fall back to admin attendance endpoint
    let res = await authenticatedFetch(
      `${API_BASE_URL}/teacher/attendance/class/${encodeURIComponent(classId)}${query}`,
      { signal }
    );
    if (!res.ok) {
      res = await authenticatedFetch(
        `${API_BASE_URL}/admin/attendance/class/${encodeURIComponent(classId)}${query}`,
        { signal }
      );
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to fetch class attendance details.');
    }
    const json = await res.json();
    return json.data;
  },

  /**
   * Save or update attendance records for a class on a date
   */
  async saveAttendance(payload: {
    date: string;
    classId: string;
    sectionId?: string;
    records: Array<{ studentId: string; status: 'present' | 'absent'; remarks?: string }>;
  }): Promise<{ success: boolean; message: string; count: number }> {
    // Try authorized teacher attendance endpoint first, then fall back to admin attendance endpoint
    let res = await authenticatedFetch(`${API_BASE_URL}/teacher/attendance/save`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      res = await authenticatedFetch(`${API_BASE_URL}/admin/attendance/save`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to save attendance records.');
    }

    return await res.json();
  },

  /**
   * Fetch attendance summary for the authenticated student
   */
  async getMyAttendanceSummary(): Promise<StudentAttendanceSummary> {
    const res = await authenticatedFetch(`${API_BASE_URL}/student/attendance/summary`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to fetch student attendance summary.');
    }
    const json = await res.json();
    return json.data;
  },

  /**
   * Fetch attendance history records for the authenticated student (optionally filtered by month & year)
   */
  async getMyAttendanceRecords(filters?: { month?: number; year?: number }): Promise<StudentAttendanceRecordsResponse> {
    const params = new URLSearchParams();
    if (filters?.month) params.append('month', String(filters.month));
    if (filters?.year) params.append('year', String(filters.year));
    const query = params.toString() ? `?${params.toString()}` : '';

    const res = await authenticatedFetch(`${API_BASE_URL}/student/attendance/records${query}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to fetch student attendance records.');
    }
    const json = await res.json();
    return json.data;
  },
};

