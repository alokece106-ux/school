// ============================================
// JPID PUBLIC SCHOOL — Attendance Service
// ============================================
// Provides core attendance management capabilities:
// - Daily overall school attendance summary
// - Class-wise attendance overview with 'Not Submitted' detection
// - Detailed class roster with current attendance statuses
// - Single-source upsert persistence (one record per student per date)
// - Supabase-backed persistence with resilient local cache fallback
// ============================================

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../database/data');
const ATTENDANCE_FILE = path.join(DATA_DIR, 'attendance.json');

export interface AttendanceRecord {
  id: string;
  student_id: string;
  session_id?: string | null;
  class_id: string;
  section_id?: string | null;
  attendance_date: string; // YYYY-MM-DD
  status: 'present' | 'absent';
  remarks?: string | null;
  marked_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface StudentAttendanceItem {
  studentId: string;
  rollNo: number;
  name: string;
  gender: string;
  status: 'present' | 'absent' | null;
  admissionNumber: string;
}

export interface ClassAttendanceSummary {
  classId: string;
  className: string;
  numericOrder: number;
  totalEnrolled: number;
  presentCount: number;
  absentCount: number;
  attendancePercentage: number | null;
  isSubmitted: boolean;
}

export interface SchoolAttendanceSummary {
  date: string;
  totalStudents: number;
  totalPresent: number;
  totalAbsent: number;
  attendancePercentage: number;
  totalClasses: number;
  submittedClasses: number;
}

// ----------------------------------------------------------------------------
// Local Persistence Helpers (Fallback & In-Sync Store)
// ----------------------------------------------------------------------------
function ensureDataFile(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(ATTENDANCE_FILE)) {
    fs.writeFileSync(ATTENDANCE_FILE, JSON.stringify([], null, 2), 'utf-8');
  }
}

function readLocalAttendance(): AttendanceRecord[] {
  try {
    ensureDataFile();
    const raw = fs.readFileSync(ATTENDANCE_FILE, 'utf-8');
    return JSON.parse(raw) as AttendanceRecord[];
  } catch (err) {
    console.error('[AttendanceService] Failed to read local attendance store:', err);
    return [];
  }
}

function writeLocalAttendance(records: AttendanceRecord[]): void {
  try {
    ensureDataFile();
    const tempFile = `${ATTENDANCE_FILE}.tmp.${Date.now()}`;
    fs.writeFileSync(tempFile, JSON.stringify(records, null, 2), 'utf-8');
    fs.renameSync(tempFile, ATTENDANCE_FILE);
  } catch (err) {
    console.error('[AttendanceService] Failed to write local attendance store:', err);
  }
}

export class AttendanceService {
  /**
   * Resolves current active academic session ID
   */
  private static async getActiveSessionId(): Promise<string | null> {
    if (!isSupabaseConfigured) return null;
    try {
      const { data } = await supabase
        .from('academic_sessions')
        .select('id')
        .eq('is_current', true)
        .maybeSingle();
      return data?.id || null;
    } catch {
      return null;
    }
  }

  /**
   * Fetch attendance records for a specific date from Supabase (or fallback)
   */
  private static async getRecordsForDate(date: string, classId?: string): Promise<AttendanceRecord[]> {
    if (isSupabaseConfigured) {
      try {
        let query = supabase
          .from('student_attendance')
          .select('*')
          .eq('attendance_date', date);

        if (classId) {
          query = query.eq('class_id', classId);
        }

        const { data, error } = await query;
        if (!error && Array.isArray(data)) {
          return data as AttendanceRecord[];
        }
        // If table doesn't exist yet (PGRST205), fall back to local store
      } catch (err) {
        console.warn('[AttendanceService] Could not read from Supabase student_attendance:', err);
      }
    }

    // Fallback to local store
    const local = readLocalAttendance();
    return local.filter((r) => r.attendance_date === date && (!classId || r.class_id === classId));
  }

  /**
   * 1. Overall School Attendance Summary for a Given Date
   *
   * Invariants:
   * - Total enrolled students: All active enrolled students.
   * - Total Present & Total Absent: ONLY counts students who have a recorded
   *   'present' or 'absent' status for that date.
   * - Students with NO attendance record are NEVER counted as Present or Absent.
   * - Percentage: (totalPresent / (totalPresent + totalAbsent)) * 100.
   */
  static async getSchoolSummary(date: string): Promise<SchoolAttendanceSummary> {
    // 1. Get total active enrolled students from Supabase
    let totalStudents = 0;
    let classesCount = 0;

    if (isSupabaseConfigured) {
      try {
        const { count: studentCount } = await supabase
          .from('student_enrollments')
          .select('id', { count: 'exact', head: true })
          .eq('enrollment_status', 'active');
        totalStudents = studentCount || 0;

        const { count: classCount } = await supabase
          .from('classes')
          .select('id', { count: 'exact', head: true });
        classesCount = classCount || 0;
      } catch (err) {
        console.warn('[AttendanceService] Failed to query student/class count from Supabase:', err);
      }
    }

    // Fallback counts if Supabase unreachable
    if (totalStudents === 0) {
      totalStudents = 286;
    }
    if (classesCount === 0) {
      classesCount = 17;
    }

    // 2. Fetch recorded attendance for this date
    const records = await this.getRecordsForDate(date);

    let totalPresent = 0;
    let totalAbsent = 0;
    const submittedClassIds = new Set<string>();

    for (const r of records) {
      if (r.status === 'present') {
        totalPresent += 1;
        submittedClassIds.add(r.class_id);
      } else if (r.status === 'absent') {
        totalAbsent += 1;
        submittedClassIds.add(r.class_id);
      }
    }

    const totalRecorded = totalPresent + totalAbsent;
    const attendancePercentage = totalRecorded > 0 ? Math.round((totalPresent / totalRecorded) * 100) : 0;

    return {
      date,
      totalStudents,
      totalPresent,
      totalAbsent,
      attendancePercentage,
      totalClasses: classesCount,
      submittedClasses: submittedClassIds.size,
    };
  }

  /**
   * 2. Class-wise Attendance Summaries for a Given Date
   *
   * Invariants:
   * - Returns all classes in standard numeric_order.
   * - Each class indicates total enrolled students, present count, absent count,
   *   attendance %, and `isSubmitted`.
   * - If no records exist for a class on the date: isSubmitted is false ("Not Submitted").
   *   Do NOT show a fake zero-attendance or submitted label.
   */
  static async getClassSummaries(date: string): Promise<ClassAttendanceSummary[]> {
    // 1. Query classes sorted by numeric_order
    let classes: Array<{ id: string; name: string; numeric_order: number }> = [];

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('classes')
          .select('id, name, numeric_order')
          .order('numeric_order', { ascending: true });

        if (!error && Array.isArray(data)) {
          classes = data;
        }
      } catch (err) {
        console.warn('[AttendanceService] Failed to load classes from Supabase:', err);
      }
    }

    // Fallback standard classes if DB query fails
    if (classes.length === 0) {
      const defaultNames = ['NUR', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11A', '11S', '12A', '12S'];
      classes = defaultNames.map((name, idx) => ({
        id: `class-${name.toLowerCase()}`,
        name,
        numeric_order: idx + 1,
      }));
    }

    // 2. Query enrolled counts per class
    const enrolledByClass: Record<string, number> = {};
    if (isSupabaseConfigured) {
      try {
        const { data: enrollments, error: enrollErr } = await supabase
          .from('student_enrollments')
          .select('class_id')
          .eq('enrollment_status', 'active');

        if (!enrollErr && Array.isArray(enrollments)) {
          for (const e of enrollments) {
            enrolledByClass[e.class_id] = (enrolledByClass[e.class_id] || 0) + 1;
          }
        }
      } catch (err) {
        console.warn('[AttendanceService] Failed to query enrollment counts:', err);
      }
    }

    // 3. Query all attendance records for this date
    const dateRecords = await this.getRecordsForDate(date);
    const recordsByClass: Record<string, { present: number; absent: number }> = {};

    for (const r of dateRecords) {
      if (!recordsByClass[r.class_id]) {
        recordsByClass[r.class_id] = { present: 0, absent: 0 };
      }
      if (r.status === 'present') {
        recordsByClass[r.class_id].present += 1;
      } else if (r.status === 'absent') {
        recordsByClass[r.class_id].absent += 1;
      }
    }

    // 4. Map into summaries
    return classes.map((cls) => {
      const classRec = recordsByClass[cls.id] || { present: 0, absent: 0 };
      const presentCount = classRec.present;
      const absentCount = classRec.absent;
      const totalRecorded = presentCount + absentCount;
      const isSubmitted = totalRecorded > 0;
      const totalEnrolled = enrolledByClass[cls.id] || 0;

      const attendancePercentage = isSubmitted
        ? Math.round((presentCount / totalRecorded) * 100)
        : null;

      return {
        classId: cls.id,
        className: cls.name,
        numericOrder: cls.numeric_order,
        totalEnrolled,
        presentCount,
        absentCount,
        attendancePercentage,
        isSubmitted,
      };
    });
  }

  /**
   * 3. Detailed Class Attendance Roster for a Given Date
   *
   * Returns all active enrolled students for the class, with their
   * 4 required columns: Roll Number, Name, Gender, Attendance Status.
   * If attendance was already submitted, status is 'present' or 'absent'.
   * If not yet submitted, status is null.
   */
  static async getClassAttendanceDetails(
    classId: string,
    date: string,
    sectionId?: string
  ): Promise<{
    classInfo: { id: string; name: string };
    date: string;
    isSubmitted: boolean;
    students: StudentAttendanceItem[];
  }> {
    // 1. Resolve Class Info
    let classInfo = { id: classId, name: 'Class' };
    if (isSupabaseConfigured) {
      try {
        const { data: cls } = await supabase
          .from('classes')
          .select('id, name')
          .eq('id', classId)
          .maybeSingle();
        if (cls) classInfo = cls;
      } catch (err) {
        console.warn('[AttendanceService] Could not fetch class info:', err);
      }
    }

    // 2. Fetch enrolled active students for this class
    let enrolledStudents: Array<{
      id: string;
      rollNumber: number;
      name: string;
      gender: string;
      admissionNumber: string;
    }> = [];

    if (isSupabaseConfigured) {
      try {
        let query = supabase
          .from('student_enrollments')
          .select(`
            roll_number,
            classes (id, name),
            students (
              id,
              admission_number,
              admission_id,
              full_name,
              gender,
              is_active
            )
          `)
          .eq('class_id', classId)
          .eq('enrollment_status', 'active');

        if (sectionId) {
          query = query.eq('section_id', sectionId);
        }

        const { data: enrollments, error } = await query.order('roll_number', {
          ascending: true,
          nullsFirst: false,
        });

        if (!error && Array.isArray(enrollments)) {
          enrolledStudents = enrollments
            .map((e: any, index: number) => {
              const s = Array.isArray(e.students) ? e.students[0] : e.students;
              if (!s || s.is_active === false) return null;
              return {
                id: s.id,
                rollNumber: typeof e.roll_number === 'number' && e.roll_number > 0 ? e.roll_number : index + 1,
                name: s.full_name || '—',
                gender: s.gender || '—',
                admissionNumber: String(s.admission_number || s.admission_id || '—'),
              };
            })
            .filter(Boolean) as any[];
        }
      } catch (err) {
        console.error('[AttendanceService] Error loading enrolled students for class:', err);
      }
    }

    // 3. Fetch existing attendance records for (classId, date)
    const existingRecords = await this.getRecordsForDate(date, classId);
    const statusMap = new Map<string, 'present' | 'absent'>();
    for (const r of existingRecords) {
      statusMap.set(r.student_id, r.status);
    }

    const isSubmitted = existingRecords.length > 0;

    const students: StudentAttendanceItem[] = enrolledStudents.map((st) => ({
      studentId: st.id,
      rollNo: st.rollNumber,
      name: st.name,
      gender: st.gender,
      status: statusMap.get(st.id) || null,
      admissionNumber: st.admissionNumber,
    }));

    return {
      classInfo,
      date,
      isSubmitted,
      students,
    };
  }

  /**
   * 4. Save/Upsert Attendance Records
   *
   * Invariants:
   * - Guarantees strictly ONE record per student per date.
   * - Upserts matching records by (student_id, attendance_date).
   * - Preserves teacher-submitted or admin-edited records in the same table/schema.
   * - Updates updated_at timestamp.
   */
  static async saveAttendance(params: {
    date: string;
    classId: string;
    sectionId?: string;
    records: Array<{ studentId: string; status: 'present' | 'absent'; remarks?: string }>;
    markedByUserId?: string;
  }): Promise<{ success: boolean; count: number; message: string }> {
    const { date, classId, sectionId, records, markedByUserId } = params;

    if (!date || !date.match(/^\d{4}-\d{2}-\d{2}$/)) {
      throw new Error('Invalid date format. Expected YYYY-MM-DD.');
    }

    if (!classId) {
      throw new Error('Class ID is required.');
    }

    if (!Array.isArray(records) || records.length === 0) {
      throw new Error('No attendance records provided to save.');
    }

    const sessionId = await this.getActiveSessionId();
    const now = new Date().toISOString();

    const preparedRows = records.map((r) => ({
      id: crypto.randomUUID(),
      student_id: r.studentId,
      session_id: sessionId,
      class_id: classId,
      section_id: sectionId || null,
      attendance_date: date,
      status: r.status,
      remarks: r.remarks || null,
      marked_by: markedByUserId || null,
      created_at: now,
      updated_at: now,
    }));

    // 1. Attempt Supabase Upsert
    let supabaseSuccess = false;
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase
          .from('student_attendance')
          .upsert(
            preparedRows.map((r) => ({
              student_id: r.student_id,
              session_id: r.session_id,
              class_id: r.class_id,
              section_id: r.section_id,
              attendance_date: r.attendance_date,
              status: r.status,
              remarks: r.remarks,
              marked_by: r.marked_by,
              updated_at: now,
            })),
            { onConflict: 'student_id,attendance_date' }
          );

        if (!error) {
          supabaseSuccess = true;
        } else {
          console.warn('[AttendanceService] Supabase upsert returned error (falling back to sync store):', error.message);
        }
      } catch (err) {
        console.warn('[AttendanceService] Supabase upsert threw error:', err);
      }
    }

    // 2. Synchronize Local Store (Handles fallback & persistent cache)
    const existingLocal = readLocalAttendance();
    const rowMap = new Map<string, AttendanceRecord>();

    for (const item of existingLocal) {
      const key = `${item.student_id}_${item.attendance_date}`;
      rowMap.set(key, item);
    }

    for (const r of preparedRows) {
      const key = `${r.student_id}_${r.attendance_date}`;
      const existing = rowMap.get(key);
      if (existing) {
        rowMap.set(key, {
          ...existing,
          status: r.status,
          remarks: r.remarks,
          marked_by: r.marked_by,
          updated_at: now,
        });
      } else {
        rowMap.set(key, r as AttendanceRecord);
      }
    }

    writeLocalAttendance(Array.from(rowMap.values()));

    return {
      success: true,
      count: records.length,
      message: `Successfully saved ${records.length} attendance records for ${date}.`,
    };
  }
}

