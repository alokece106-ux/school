// ============================================
// JPID PUBLIC SCHOOL — Attendance Service
// ============================================
// Authoritative single-source attendance management capabilities:
// - Daily overall school attendance summary
// - Class-wise attendance overview with 'Not Submitted' detection
// - Detailed class roster with current attendance statuses
// - Single-source upsert persistence (strictly one record per student per date)
// - Exclusively Supabase-backed persistence (no local file fallback)
// ============================================

import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { StudentAdminService } from './studentAdminService.js';
import { NotificationService } from './notificationService.js';

// Canonical Grade Sequence & IDs from Supabase schema
const CANONICAL_CLASSES = [
  { id: 'e5d09cca-a536-41df-bf97-bc5c8e5c27f2', name: 'NUR', numeric_order: 1 },
  { id: '0472b8b7-6a72-48bf-957c-b27d788f36f1', name: 'LKG', numeric_order: 2 },
  { id: 'f1c2dc98-6b8f-48e5-b2ae-0b2931213b4f', name: 'UKG', numeric_order: 3 },
  { id: '74e83e48-2514-4685-b9f9-419e83edde44', name: '1', numeric_order: 4 },
  { id: '09e95a7e-616b-4456-b945-61ee7c4e6fed', name: '2', numeric_order: 5 },
  { id: 'c5a921eb-dfc4-4f63-902f-bc82666a76b0', name: '3', numeric_order: 6 },
  { id: 'fbe9764e-a07a-4a43-9aaf-edca77f8de00', name: '4', numeric_order: 7 },
  { id: '3e2ae1df-f501-47af-b310-cbb796f6f429', name: '5', numeric_order: 8 },
  { id: '57be0565-47be-4676-a0e5-3c4363e6db5d', name: '6', numeric_order: 9 },
  { id: '9fe2df7a-4a83-4792-964b-a8193694c1fe', name: '7', numeric_order: 10 },
  { id: 'e1ff4e62-a335-4f8a-8023-a55d492fab4e', name: '8', numeric_order: 11 },
  { id: 'e760c682-838c-407a-ba2f-fbd0c46fab8d', name: '9', numeric_order: 12 },
  { id: '7db1fb9e-a19b-40a5-8de5-6a7c4e4462a3', name: '10', numeric_order: 13 },
  { id: '7eff4d51-e79e-469f-acd5-a6575593443e', name: '11A', numeric_order: 14 },
  { id: 'd666f45a-24d2-4a9a-ba72-af57b4189d54', name: '11S', numeric_order: 15 },
  { id: '94922636-9974-486e-9e32-d57e95c0fe3d', name: '12A', numeric_order: 16 },
  { id: 'a1785f93-c520-4d8c-8b16-2f2919073f95', name: '12S', numeric_order: 17 },
];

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

export interface StudentAttendanceSummary {
  totalClasses: number;
  present: number;
  absent: number;
  percentage: number;
}

export interface StudentAttendanceRecordItem {
  id: string;
  date: string;
  dayOfWeek: string;
  dayIndex: number;
  status: 'present' | 'absent';
  remarks?: string | null;
}

export class AttendanceService {
  /**
   * Resolves a class parameter (UUID or display name) to canonical database class record
   */
  private static async resolveCanonicalClass(classParam: string): Promise<{ id: string; name: string } | null> {
    if (!classParam) return null;
    const cleanParam = classParam.trim();

    if (isSupabaseConfigured) {
      try {
        const { data: classes } = await supabase.from('classes').select('id, name, numeric_order').order('numeric_order');
        if (classes && classes.length > 0) {
          // 1. Direct ID match
          const byId = classes.find((c) => c.id === cleanParam);
          if (byId) return { id: byId.id, name: byId.name };

          // 2. Name match (case-insensitive, handles "1", "Class 1", "class-1")
          const cleanName = cleanParam.toLowerCase().replace(/^class\s*[-_]?\s*/i, '').trim();
          const byName = classes.find((c) => {
            const cName = c.name.toLowerCase().replace(/^class\s*[-_]?\s*/i, '').trim();
            return cName === cleanName || c.name.toLowerCase() === cleanParam.toLowerCase();
          });
          if (byName) return { id: byName.id, name: byName.name };
        }
      } catch (err) {
        console.warn('[AttendanceService] Could not resolve class from Supabase:', err);
      }
    }

    // 3. Fallback to canonical classes catalog
    const cleanName = cleanParam.toLowerCase().replace(/^class\s*[-_]?\s*/i, '').trim();
    const fallbackMatch = CANONICAL_CLASSES.find((c) => {
      const cName = c.name.toLowerCase().replace(/^class\s*[-_]?\s*/i, '').trim();
      return (
        c.id === cleanParam ||
        cName === cleanName ||
        c.name.toLowerCase() === cleanParam.toLowerCase() ||
        `class-${c.name.toLowerCase()}` === cleanParam.toLowerCase()
      );
    });
    if (fallbackMatch) {
      return { id: fallbackMatch.id, name: fallbackMatch.name };
    }

    return { id: cleanParam, name: cleanParam };
  }

  /**
   * Resolves a section parameter (UUID or name) for a class to section ID
   */
  private static async resolveCanonicalSectionId(classId: string, sectionParam?: string): Promise<string | null> {
    if (!sectionParam) return null;
    const cleanSec = sectionParam.trim();

    if (/^[0-9a-fA-F-]{36}$/.test(cleanSec)) {
      return cleanSec;
    }

    if (isSupabaseConfigured) {
      try {
        const { data: sections } = await supabase
          .from('sections')
          .select('id, name, class_id')
          .eq('class_id', classId);

        if (sections && sections.length > 0) {
          const cleanName = cleanSec.toLowerCase().replace(/^section\s*[-_]?\s*/i, '').trim();
          const matched = sections.find((s) => {
            const sName = s.name.toLowerCase().replace(/^section\s*[-_]?\s*/i, '').trim();
            return sName === cleanName || s.name.toLowerCase() === cleanSec.toLowerCase();
          });
          if (matched) return matched.id;
        }
      } catch (err) {
        console.warn('[AttendanceService] Could not resolve section from Supabase:', err);
      }
    }

    return null;
  }

  /**
   * Resolves the academic session that covers a given YYYY-MM-DD attendance date
   * using configured start_date and end_date bounds.
   * Falls back to earliest session if date precedes all sessions, or current/latest session.
   */
  private static async resolveSessionForDate(
    date: string
  ): Promise<{ id: string; name: string } | null> {
    if (!isSupabaseConfigured) return null;
    try {
      const { data: sessions, error } = await supabase
        .from('academic_sessions')
        .select('id, name, start_date, end_date, is_current')
        .order('start_date', { ascending: true });

      if (error || !sessions || sessions.length === 0) {
        return null;
      }

      const cleanDate = (date || '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
        const matched = sessions.find(
          (s) =>
            s.start_date &&
            s.end_date &&
            cleanDate >= String(s.start_date).slice(0, 10) &&
            cleanDate <= String(s.end_date).slice(0, 10)
        );
        if (matched) {
          return { id: matched.id, name: matched.name };
        }

        if (sessions[0].start_date && cleanDate < String(sessions[0].start_date).slice(0, 10)) {
          return { id: sessions[0].id, name: sessions[0].name };
        }
      }

      const current = sessions.find((s) => s.is_current) || sessions[sessions.length - 1];
      return current ? { id: current.id, name: current.name } : null;
    } catch {
      return null;
    }
  }

  /**
   * Fetches distinct active student enrollments for a specific academic session,
   * ensuring each eligible active student is counted at most once.
   */
  private static async getEligibleSessionEnrollments(
    sessionId: string | null
  ): Promise<Array<{ student_id: string; class_id: string; section_id: string }>> {
    if (!isSupabaseConfigured) return [];

    const PAGE_SIZE = 1000;
    const rawRows: any[] = [];
    let from = 0;

    while (true) {
      let query = supabase
        .from('student_enrollments')
        .select('student_id, class_id, section_id, students!inner(id, is_active)')
        .eq('enrollment_status', 'active')
        .eq('students.is_active', true);

      if (sessionId) {
        query = query.eq('session_id', sessionId);
      }

      const { data, error } = await query.range(from, from + PAGE_SIZE - 1);
      if (error) {
        throw new Error(`Failed to fetch eligible enrollments: ${error.message}`);
      }
      if (!data || data.length === 0) break;
      rawRows.push(...data);
      if (data.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }

    // Deduplicate strictly by student_id so multi-row joins or duplicate enrollments never double-count
    const seen = new Set<string>();
    const uniqueEnrollments: Array<{ student_id: string; class_id: string; section_id: string }> = [];
    for (const row of rawRows) {
      if (!row.student_id || seen.has(row.student_id)) continue;
      seen.add(row.student_id);
      uniqueEnrollments.push({
        student_id: row.student_id,
        class_id: row.class_id,
        section_id: row.section_id,
      });
    }

    return uniqueEnrollments;
  }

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
   * Fetch attendance records for a specific date from Supabase.
   *
   * Note: Supabase is the single authoritative source of truth.
   * If database query fails, an explicit error is thrown. No local JSON fallback.
   */
  private static async getRecordsForDate(date: string, classId?: string): Promise<AttendanceRecord[]> {
    if (!isSupabaseConfigured) {
      throw new Error('[AttendanceService] Supabase credentials are not configured in backend/.env.');
    }

    let resolvedClassId: string | undefined = undefined;
    if (classId) {
      const canonical = await this.resolveCanonicalClass(classId);
      resolvedClassId = canonical?.id || classId;
    }

    let query = supabase
      .from('student_attendance')
      .select('*')
      .eq('attendance_date', date);

    if (resolvedClassId) {
      query = query.eq('class_id', resolvedClassId);
    }

    const { data, error } = await query;
    if (error) {
      console.error('[AttendanceService.getRecordsForDate] Supabase read failed:', error.message);
      throw new Error(`Database error reading attendance: ${error.message}`);
    }

    return (data || []) as AttendanceRecord[];
  }

  /**
   * 1. Overall School Attendance Summary for a Given Date
   *
   * Invariants:
   * - Total enrolled students: All active enrolled students.
   * - Total Present & Total Absent: ONLY counts students who have a recorded
   *   'present' or 'absent' status for that date in Supabase.
   * - Students with NO attendance record are NEVER counted as Present or Absent.
   * - Percentage: (totalPresent / (totalPresent + totalAbsent)) * 100.
   */
  static async getSchoolSummary(date: string): Promise<SchoolAttendanceSummary> {
    // 1. Resolve the academic session for the selected date and count eligible active students once
    let totalStudents = 0;
    let classesCount = 0;

    if (isSupabaseConfigured) {
      try {
        const targetSession = await this.resolveSessionForDate(date);
        const eligibleEnrollments = await this.getEligibleSessionEnrollments(targetSession?.id || null);
        totalStudents = eligibleEnrollments.length;

        const { count: classCount } = await supabase
          .from('classes')
          .select('id', { count: 'exact', head: true });
        classesCount = classCount || 0;
      } catch (err) {
        console.warn('[AttendanceService] Failed to query student/class count from Supabase:', err);
      }
    }

    if (classesCount === 0) {
      classesCount = CANONICAL_CLASSES.length;
    }

    // 2. Fetch recorded attendance for this date directly from Supabase (deduplicated by student_id)
    const rawRecords = await this.getRecordsForDate(date);
    const recordsByStudent = new Map<string, AttendanceRecord>();
    for (const r of rawRecords) {
      if (r.student_id && !recordsByStudent.has(r.student_id)) {
        recordsByStudent.set(r.student_id, r);
      }
    }

    let totalPresent = 0;
    let totalAbsent = 0;
    const submittedClassIds = new Set<string>();

    for (const r of recordsByStudent.values()) {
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
      classes = CANONICAL_CLASSES;
    }

    // 2. Query date-session-scoped eligible active enrolled counts per class
    const targetSession = await this.resolveSessionForDate(date);
    const enrolledByClass: Record<string, number> = {};
    if (isSupabaseConfigured) {
      try {
        const eligibleEnrollments = await this.getEligibleSessionEnrollments(targetSession?.id || null);
        for (const e of eligibleEnrollments) {
          enrolledByClass[e.class_id] = (enrolledByClass[e.class_id] || 0) + 1;
        }
      } catch (err) {
        console.warn('[AttendanceService] Failed to query enrollment counts:', err);
      }
    }

    // 3. Query all attendance records for this date from Supabase (deduplicated by student_id)
    const rawDateRecords = await this.getRecordsForDate(date);
    const dedupRecordsByStudent = new Map<string, AttendanceRecord>();
    for (const r of rawDateRecords) {
      if (r.student_id && !dedupRecordsByStudent.has(r.student_id)) {
        dedupRecordsByStudent.set(r.student_id, r);
      }
    }

    const recordsByClass: Record<string, { present: number; absent: number }> = {};

    for (const r of dedupRecordsByStudent.values()) {
      let targetClassId = r.class_id;
      const matched = classes.find(
        (c) =>
          c.id === r.class_id ||
          c.name.toLowerCase() === r.class_id.toLowerCase() ||
          `class-${c.name.toLowerCase()}` === r.class_id.toLowerCase() ||
          `class ${c.name.toLowerCase()}` === r.class_id.toLowerCase()
      );
      if (matched) {
        targetClassId = matched.id;
      }

      if (!recordsByClass[targetClassId]) {
        recordsByClass[targetClassId] = { present: 0, absent: 0 };
      }
      if (r.status === 'present') {
        recordsByClass[targetClassId].present += 1;
      } else if (r.status === 'absent') {
        recordsByClass[targetClassId].absent += 1;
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
    const canonicalClass = await this.resolveCanonicalClass(classId);
    const resolvedClassId = canonicalClass?.id || classId;
    const resolvedClassName = canonicalClass?.name || 'Class';
    const resolvedSectionId = sectionId
      ? (await this.resolveCanonicalSectionId(resolvedClassId, sectionId)) || sectionId
      : undefined;

    const classInfo = { id: resolvedClassId, name: resolvedClassName };

    // 2. Fetch enrolled active students for this class using StudentAdminService
    let enrolledStudents: Array<{
      id: string;
      rollNumber: number;
      name: string;
      gender: string;
      admissionNumber: string;
    }> = [];

    const targetSession = await this.resolveSessionForDate(date);

    try {
      const studentResult = await StudentAdminService.getStudentsByClassAndSection({
        classId: resolvedClassId,
        sectionId: resolvedSectionId,
        sessionId: targetSession?.id,
      });

      if (studentResult.success && Array.isArray(studentResult.data) && studentResult.data.length > 0) {
        enrolledStudents = studentResult.data.map((s: any) => ({
          id: s.id,
          rollNumber: s.rollNumber,
          name: s.name,
          gender: s.gender,
          admissionNumber: s.admissionNumber,
        }));
      }
    } catch (err) {
      console.warn('[AttendanceService] StudentAdminService lookup error, falling back to direct query:', err);
    }

    if (enrolledStudents.length === 0 && isSupabaseConfigured) {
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
          .eq('class_id', resolvedClassId)
          .eq('enrollment_status', 'active');

        if (targetSession?.id) {
          query = query.eq('session_id', targetSession.id);
        }
        if (resolvedSectionId) {
          query = query.eq('section_id', resolvedSectionId);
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

    // 3. Fetch existing attendance records from Supabase for (resolvedClassId, date)
    const existingRecords = await this.getRecordsForDate(date, resolvedClassId);
    const statusMap = new Map<string, 'present' | 'absent'>();
    for (const r of existingRecords) {
      statusMap.set(r.student_id, r.status);
    }

    if (enrolledStudents.length === 0 && existingRecords.length > 0) {
      enrolledStudents = existingRecords.map((r, idx) => ({
        id: r.student_id,
        rollNumber: idx + 1,
        name: `Student #${idx + 1}`,
        gender: '—',
        admissionNumber: r.student_id.substring(0, 8),
      }));
    }

    const isSubmitted = enrolledStudents.some((st) => statusMap.has(st.id)) || existingRecords.length > 0;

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
   * - Upserts matching records in Supabase by (student_id, attendance_date).
   * - Preserves teacher-submitted or admin-edited records in the authoritative table.
   * - Updates updated_at timestamp.
   * - Throws explicit database error if write fails. Zero silent fallback to local files.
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

    if (!isSupabaseConfigured) {
      throw new Error('[AttendanceService] Supabase database credentials are not configured in backend/.env.');
    }

    const canonicalClass = await this.resolveCanonicalClass(classId);
    const resolvedClassId = canonicalClass?.id || classId;
    const resolvedSectionId = sectionId
      ? (await this.resolveCanonicalSectionId(resolvedClassId, sectionId)) || sectionId
      : null;

    const targetSession = await this.resolveSessionForDate(date);
    const sessionId = targetSession?.id || (await this.getActiveSessionId());
    const now = new Date().toISOString();

    // Ensure markedByUserId is a valid UUID before inserting into marked_by foreign key
    const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
    const safeMarkedBy = (markedByUserId && UUID_REGEX.test(markedByUserId.trim()))
      ? markedByUserId.trim()
      : null;

    const rowsToUpsert = records.map((r) => ({
      student_id: r.studentId,
      session_id: sessionId,
      class_id: resolvedClassId,
      section_id: resolvedSectionId,
      attendance_date: date,
      status: r.status,
      remarks: r.remarks || null,
      marked_by: safeMarkedBy,
      updated_at: now,
    }));

    // Authoritative Supabase Upsert
    const { error } = await supabase
      .from('student_attendance')
      .upsert(rowsToUpsert, {
        onConflict: 'student_id,attendance_date',
      });

    if (error) {
      console.error('[AttendanceService.saveAttendance] Supabase upsert error:', error.message);
      throw new Error(`Database error saving attendance: ${error.message}`);
    }

    // Emit attendance notifications (absent students, marking teacher confirmation, admin summary)
    void NotificationService.notifyAttendanceSaved({
      classId: resolvedClassId,
      sectionId: resolvedSectionId,
      date,
      records,
      markedByUserId: safeMarkedBy || undefined,
    });

    return {
      success: true,
      count: records.length,
      message: `Successfully saved ${records.length} attendance records for ${date}.`,
    };
  }

  /**
   * 5. Resolves a student's domain record from their authenticated profile user_id
   */
  static async resolveStudentIdFromUserId(userId: string): Promise<{ id: string; name: string } | null> {
    if (!userId) return null;

    if (!isSupabaseConfigured) {
      throw new Error('[AttendanceService] Supabase database credentials are not configured in backend/.env.');
    }

    // Development fallback for 'dev-student' token
    if (process.env.NODE_ENV !== 'production' && userId === 'dev-student') {
      const { data: devStudent } = await supabase
        .from('students')
        .select('id, full_name')
        .limit(1)
        .maybeSingle();
      if (devStudent) {
        return { id: devStudent.id, name: devStudent.full_name };
      }
    }

    // 1. Direct user_id lookup in public.students
    const { data: student, error } = await supabase
      .from('students')
      .select('id, full_name')
      .eq('user_id', userId)
      .maybeSingle();

    if (!error && student) {
      return { id: student.id, name: student.full_name };
    }

    // 2. Secondary fallback: check if userId directly matches students.id
    const { data: byId } = await supabase
      .from('students')
      .select('id, full_name')
      .eq('id', userId)
      .maybeSingle();

    if (byId) {
      return { id: byId.id, name: byId.full_name };
    }

    return null;
  }

  /**
   * 6. Student Attendance Summary
   *
   * Invariants:
   * - Total Classes = Total actual attendance records belonging to that student.
   * - Present = Number of records with status 'present'.
   * - Absent = Number of records with status 'absent'.
   * - Percentage = (Present / (Present + Absent)) * 100.
   * - If no attendance records exist, show 0% and handle empty state gracefully.
   * - NEVER treat a missing attendance record as Absent.
   * - NEVER calculate attendance using calendar days, school working days, or dates on which attendance was not submitted.
   * - Only actual saved student attendance records contribute.
   */
  static async getStudentAttendanceSummary(studentId: string): Promise<StudentAttendanceSummary> {
    if (!studentId) {
      throw new Error('Student ID is required.');
    }

    if (!isSupabaseConfigured) {
      throw new Error('[AttendanceService] Supabase database credentials are not configured in backend/.env.');
    }

    const { data: records, error } = await supabase
      .from('student_attendance')
      .select('status')
      .eq('student_id', studentId);

    if (error) {
      console.error('[AttendanceService.getStudentAttendanceSummary] Supabase read failed:', error.message);
      throw new Error(`Database error retrieving student attendance: ${error.message}`);
    }

    const list = records || [];
    let present = 0;
    let absent = 0;

    for (const r of list) {
      if (r.status === 'present') {
        present += 1;
      } else if (r.status === 'absent') {
        absent += 1;
      }
    }

    const totalClasses = present + absent;
    const percentage = totalClasses > 0 ? Math.round((present / totalClasses) * 100) : 0;

    return {
      totalClasses,
      present,
      absent,
      percentage,
    };
  }

  /**
   * 7. Detailed Student Attendance Records (Newest First)
   *
   * Optionally filtered by month (1-12) and year (e.g. 2026).
   * Dates with no saved attendance records are never synthesized or marked absent.
   */
  static async getStudentAttendanceRecords(params: {
    studentId: string;
    month?: number;
    year?: number;
  }): Promise<{
    summary: StudentAttendanceSummary;
    records: StudentAttendanceRecordItem[];
  }> {
    const { studentId, month, year } = params;

    if (!studentId) {
      throw new Error('Student ID is required.');
    }

    if (!isSupabaseConfigured) {
      throw new Error('[AttendanceService] Supabase database credentials are not configured in backend/.env.');
    }

    let query = supabase
      .from('student_attendance')
      .select('id, attendance_date, status, remarks')
      .eq('student_id', studentId);

    // Apply month/year filter if provided
    if (year && month && month >= 1 && month <= 12) {
      const monthStr = String(month).padStart(2, '0');
      const startDate = `${year}-${monthStr}-01`;
      const lastDay = new Date(year, month, 0).getDate();
      const endDate = `${year}-${monthStr}-${String(lastDay).padStart(2, '0')}`;
      query = query.gte('attendance_date', startDate).lte('attendance_date', endDate);
    } else if (year && (!month || month < 1 || month > 12)) {
      const startDate = `${year}-01-01`;
      const endDate = `${year}-12-31`;
      query = query.gte('attendance_date', startDate).lte('attendance_date', endDate);
    }

    const { data: rows, error } = await query.order('attendance_date', { ascending: false });

    if (error) {
      console.error('[AttendanceService.getStudentAttendanceRecords] Supabase read failed:', error.message);
      throw new Error(`Database error retrieving student attendance records: ${error.message}`);
    }

    const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    const rawRows = rows || [];
    let present = 0;
    let absent = 0;

    const records: StudentAttendanceRecordItem[] = rawRows.map((r: any) => {
      if (r.status === 'present') present += 1;
      else if (r.status === 'absent') absent += 1;

      const dateParts = r.attendance_date.split('-');
      const y = parseInt(dateParts[0], 10);
      const m = parseInt(dateParts[1], 10) - 1;
      const d = parseInt(dateParts[2], 10);
      const dayIndex = new Date(y, m, d).getDay();

      return {
        id: r.id,
        date: r.attendance_date,
        dayOfWeek: DAY_NAMES[dayIndex] || '',
        dayIndex,
        status: r.status as 'present' | 'absent',
        remarks: r.remarks || null,
      };
    });

    const totalClasses = present + absent;
    const percentage = totalClasses > 0 ? Math.round((present / totalClasses) * 100) : 0;

    return {
      summary: {
        totalClasses,
        present,
        absent,
        percentage,
      },
      records,
    };
  }
}
