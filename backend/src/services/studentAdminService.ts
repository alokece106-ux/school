// ============================================
// JPID PUBLIC SCHOOL — Student Admin Service
// ============================================
// Authoritative administration service for student master records.
//
// Invariants:
// - All operations run on backend with service-role Supabase client.
// - Accessible only via authorized admin controllers.
// - Permanent school identity is admission_number (Text, e.g. MOHA3214).
// - Deactivation sets is_active = false without deleting historical data.
// ============================================

import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { FeeService } from './feeService.js';

export interface ListStudentsOptions {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean;
  accountStatus?: 'all' | 'no_account' | 'active' | 'inactive' | 'no_mobile';
  genders?: string[];
  addresses?: string[];
  classIds?: string[];
  classNames?: string[];
}

export interface StudentDirectoryStats {
  total: number;
  active: number;
  provisioned: number;
  pending: number;
  inactive: number;
  noMobile: number;
}

export interface FilterFacetOption {
  value: string;
  label: string;
  count: number;
}

export interface ClassFilterOption {
  id: string;
  name: string;
  count: number;
}

export interface StudentFilterOptions {
  genders: FilterFacetOption[];
  addresses: FilterFacetOption[];
  classes: ClassFilterOption[];
}

const CLASS_ORDER_MAP: Record<string, number> = {
  NUR: 1,
  LKG: 2,
  UKG: 3,
  '1': 4,
  '2': 5,
  '3': 6,
  '4': 7,
  '5': 8,
  '6': 9,
  '7': 10,
  '8': 11,
  '9': 12,
  '10': 13,
  '11A': 14,
  '11S': 15,
  '12A': 16,
  '12S': 17,
};

function sortClassesByGrade<T extends { name: string }>(classes: T[]): T[] {
  return [...classes].sort((a, b) => {
    const orderA = CLASS_ORDER_MAP[a.name.toUpperCase()] ?? 99;
    const orderB = CLASS_ORDER_MAP[b.name.toUpperCase()] ?? 99;
    if (orderA !== orderB) return orderA - orderB;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  });
}

function normalizeAddressLabel(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/\s+/g, ' ');
}

function normalizeAddressKey(raw: string | null | undefined): string {
  return normalizeAddressLabel(raw).toLowerCase();
}

function canonicalizeGender(raw: string | null | undefined): string {
  const clean = (raw || '').trim().toLowerCase();
  if (clean === 'male') return 'Male';
  if (clean === 'female') return 'Female';
  if (clean === 'other') return 'Other';
  return raw ? raw.trim() : '';
}

function resolveCurrentEnrollment(student: any) {
  const enrollments = Array.isArray(student?.student_enrollments) ? student.student_enrollments : [];
  return enrollments.find((e: any) => e.academic_sessions?.is_current) || enrollments[0] || null;
}

/**
 * Validates and normalizes an optional date string (e.g. Date of Birth).
 * - `undefined` -> `undefined` (field omitted; callers should preserve existing DB value on update)
 * - `null` or `""` -> `null` (explicitly absent / cleared)
 * - non-empty string -> validated `YYYY-MM-DD` calendar date not in the future
 */
export function normalizeOptionalDate(
  val: unknown
): { valid: true; value: string | null | undefined } | { valid: false; error: string } {
  if (val === undefined) {
    return { valid: true, value: undefined };
  }
  if (val === null) {
    return { valid: true, value: null };
  }
  if (typeof val !== 'string') {
    return { valid: false, error: 'Date of birth must be a valid date string (YYYY-MM-DD).' };
  }

  const trimmed = val.trim();
  if (!trimmed) {
    return { valid: true, value: null };
  }

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(trimmed);
  if (!isoMatch) {
    return { valid: false, error: 'Date of birth must be a valid date in YYYY-MM-DD format.' };
  }

  const year = Number(isoMatch[1]);
  const month = Number(isoMatch[2]);
  const day = Number(isoMatch[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return { valid: false, error: 'Date of birth is not a valid calendar date.' };
  }

  const normalized = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const todayIST = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().split('T')[0];
  if (normalized > todayIST) {
    return { valid: false, error: 'Date of birth cannot be in the future.' };
  }

  return { valid: true, value: normalized };
}

export interface CreateStudentInput {
  fullName: string;
  dateOfBirth?: string | null;
  gender: 'Male' | 'Female' | 'Other';
  religion: string;
  caste?: string;
  classId: string;
  sectionId: string;
  rollNumber?: number | null;
  fatherGuardianName: string;
  motherName?: string | null;
  contactPhone: string;
  address: string;
  dateOfAdmission?: string;
  aadhaarNumberEncrypted?: any;
  aadhaarLast4?: string | null;
}

export interface UpdateStudentInput {
  fullName?: string;
  dateOfBirth?: string | null;
  gender?: 'Male' | 'Female' | 'Other';
  religion?: string | null;
  caste?: string;
  classId?: string;
  sectionId?: string;
  rollNumber?: number;
  fatherGuardianName?: string;
  motherName?: string;
  contactPhone?: string;
  address?: string | null;
  isActive?: boolean;
}

/**
 * Generates an admission number adhering strictly to school identity rules:
 * - Remove spaces from the student's name.
 * - Take first 4 alphabetic letters, converted to uppercase.
 * - If fewer than 4 alphabetic letters, safely pad with 'X'.
 * - Append last 4 digits of the registered mobile number.
 * Example: Mohammad Ali + 9876543214 -> MOHA3214.
 */
export function generateAdmissionNumber(fullName: string, mobileNumber: string): string {
  const letters = (fullName || '').replace(/[^a-zA-Z]/g, '').toUpperCase();
  let prefix = letters.slice(0, 4);
  if (prefix.length < 4) {
    prefix = prefix.padEnd(4, 'X');
  }

  const digits = (mobileNumber || '').replace(/\D/g, '');
  if (digits.length < 4) {
    throw new Error('Valid mobile number with at least 4 digits is required for admission number.');
  }
  const suffix = digits.slice(-4);

  return `${prefix}${suffix}`;
}

export class StudentAdminService {
  /**
   * Retrieves master academic metadata for class/section dropdowns and enrollment.
   */
  static async getAcademicMaster() {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Database is not configured on server.' };
    }

    try {
      const [sessionsRes, classesRes, sectionsRes, structuresRes] = await Promise.all([
        supabase
          .from('academic_sessions')
          .select('id, name, start_date, end_date, is_current')
          .order('start_date', { ascending: false }),
        supabase.from('classes').select('id, name'),
        supabase.from('sections').select('id, name, class_id'),
        supabase.from('fee_structures').select(`
          id,
          name,
          session_id,
          fee_components (
            id,
            name,
            component_type,
            amount
          )
        `),
      ]);

      if (sessionsRes.error) throw new Error(sessionsRes.error.message);
      if (classesRes.error) throw new Error(classesRes.error.message);
      if (sectionsRes.error) throw new Error(sectionsRes.error.message);

      const currentSession =
        (sessionsRes.data || []).find((s) => s.is_current) ||
        (sessionsRes.data || [])[0] ||
        null;

      const sortedClasses = sortClassesByGrade(classesRes.data || []);

      const sortedSections = [...(sectionsRes.data || [])].sort((a, b) =>
        a.name.localeCompare(b.name)
      );

      return {
        success: true,
        data: {
          currentSession,
          sessions: sessionsRes.data || [],
          classes: sortedClasses,
          sections: sortedSections,
          feeStructures: structuresRes.data || [],
        },
      };
    } catch (err: any) {
      console.error('[StudentAdminService.getAcademicMaster]', err);
      return { success: false, error: err?.message || 'Failed to fetch academic master data.' };
    }
  }

  /**
   * Fetches lightweight metadata for all students in batches of 1000 so directory
   * stats, dynamic filter options, and multi-facet filtering operate over the entire DB.
   */
  private static async fetchAllStudentMetadata(): Promise<any[]> {
    const batchSize = 1000;
    const rows: any[] = [];
    let from = 0;

    while (true) {
      const { data, error } = await supabase
        .from('students')
        .select(
          `
          id,
          admission_number,
          admission_id,
          full_name,
          contact_phone,
          gender,
          address,
          is_active,
          user_id,
          student_enrollments (
            class_id,
            classes (id, name),
            academic_sessions (id, name, is_current)
          )
        `
        )
        .order('admission_number', { ascending: true })
        .order('id', { ascending: true })
        .range(from, from + batchSize - 1);

      if (error) {
        throw new Error(error.message);
      }
      if (!data || data.length === 0) break;

      rows.push(...data);
      if (data.length < batchSize) break;
      from += batchSize;
    }

    return rows;
  }

  /**
   * Computes directory stats and unique dynamic filter facets (Gender, Address, Class)
   * across all student records in one single pass.
   */
  private static buildStatsAndFilterOptions(allMeta: any[]): {
    stats: StudentDirectoryStats;
    filterOptions: StudentFilterOptions;
  } {
    let provisioned = 0;
    let inactive = 0;
    let noMobile = 0;

    const genderCounts = new Map<string, number>([
      ['Male', 0],
      ['Female', 0],
      ['Other', 0],
    ]);

    const addressGroups = new Map<
      string,
      { total: number; labelCounts: Map<string, number> }
    >();

    const classMap = new Map<string, ClassFilterOption>();

    for (const s of allMeta) {
      if (s.user_id) {
        provisioned++;
        if (s.is_active === false) inactive++;
      }
      if (!s.contact_phone) {
        noMobile++;
      }

      const normGender = canonicalizeGender(s.gender);
      if (normGender) {
        genderCounts.set(normGender, (genderCounts.get(normGender) || 0) + 1);
      }

      const addrLabel = normalizeAddressLabel(s.address);
      if (addrLabel) {
        const key = addrLabel.toLowerCase();
        let group = addressGroups.get(key);
        if (!group) {
          group = { total: 0, labelCounts: new Map<string, number>() };
          addressGroups.set(key, group);
        }
        group.total++;
        group.labelCounts.set(addrLabel, (group.labelCounts.get(addrLabel) || 0) + 1);
      }

      const curEnrollment = resolveCurrentEnrollment(s);
      const cls = curEnrollment?.classes;
      if (cls?.id && cls?.name) {
        const existingCls = classMap.get(cls.id);
        if (existingCls) {
          existingCls.count++;
        } else {
          classMap.set(cls.id, { id: cls.id, name: String(cls.name), count: 1 });
        }
      }
    }

    const total = allMeta.length;
    const stats: StudentDirectoryStats = {
      total,
      active: Math.max(0, provisioned - inactive),
      provisioned,
      pending: Math.max(0, total - provisioned - noMobile),
      inactive,
      noMobile,
    };

    const genders: FilterFacetOption[] = Array.from(genderCounts.entries()).map(([val, count]) => ({
      value: val,
      label: val,
      count,
    }));

    const addresses: FilterFacetOption[] = Array.from(addressGroups.values())
      .map((group) => {
        // Prefer most frequent non-empty casing for display label
        let bestLabel = '';
        let bestCount = -1;
        for (const [variant, cnt] of group.labelCounts.entries()) {
          if (cnt > bestCount || (cnt === bestCount && variant.localeCompare(bestLabel) < 0)) {
            bestLabel = variant;
            bestCount = cnt;
          }
        }
        return { value: bestLabel, label: bestLabel, count: group.total };
      })
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));

    const classes = sortClassesByGrade(Array.from(classMap.values()));

    return {
      stats,
      filterOptions: { genders, addresses, classes },
    };
  }

  /**
   * Filters metadata rows using AND across facets (search, status, gender, address, class)
   * and OR within multi-selected options of the same facet.
   */
  private static filterStudentMetadata(allMeta: any[], options: ListStudentsOptions): any[] {
    const searchTerm = (options.search || '').trim().toLowerCase();
    const genderSet = new Set(
      (options.genders || []).map((g) => g.trim().toLowerCase()).filter(Boolean)
    );
    const addressKeySet = new Set(
      (options.addresses || []).map((a) => normalizeAddressKey(a)).filter(Boolean)
    );
    const classIdSet = new Set(
      (options.classIds || []).map((id) => id.trim()).filter(Boolean)
    );
    const classNameSet = new Set(
      (options.classNames || []).map((n) => n.trim().toUpperCase()).filter(Boolean)
    );
    const hasClassFilter = classIdSet.size > 0 || classNameSet.size > 0;

    return allMeta.filter((s) => {
      if (options.isActive !== undefined && s.is_active !== options.isActive) {
        return false;
      }

      if (options.accountStatus && options.accountStatus !== 'all') {
        if (options.accountStatus === 'no_account' && !(!s.user_id && s.contact_phone)) {
          return false;
        }
        if (options.accountStatus === 'active' && !(s.user_id && s.is_active === true)) {
          return false;
        }
        if (options.accountStatus === 'inactive' && !(s.user_id && s.is_active === false)) {
          return false;
        }
        if (options.accountStatus === 'no_mobile' && Boolean(s.contact_phone)) {
          return false;
        }
      }

      if (searchTerm) {
        const name = String(s.full_name || '').toLowerCase();
        const admNo = String(s.admission_number || '').toLowerCase();
        const admId = String(s.admission_id || '').toLowerCase();
        if (!name.includes(searchTerm) && !admNo.includes(searchTerm) && !admId.includes(searchTerm)) {
          return false;
        }
      }

      if (genderSet.size > 0) {
        const g = (s.gender || '').trim().toLowerCase();
        if (!g || !genderSet.has(g)) {
          return false;
        }
      }

      if (addressKeySet.size > 0) {
        const addrKey = normalizeAddressKey(s.address);
        if (!addrKey || !addressKeySet.has(addrKey)) {
          return false;
        }
      }

      if (hasClassFilter) {
        const cur = resolveCurrentEnrollment(s);
        const cls = cur?.classes;
        if (!cls) return false;
        const matchId = cls.id ? classIdSet.has(cls.id) : false;
        const matchName = cls.name ? classNameSet.has(String(cls.name).trim().toUpperCase()) : false;
        if (!matchId && !matchName) {
          return false;
        }
      }

      return true;
    });
  }

  /**
   * Lists students with pagination, search, status, and multi-facet (gender/address/class) filtering.
   */
  static async listStudents(options: ListStudentsOptions = {}) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Database is not configured on server.' };
    }

    const page = Math.max(1, options.page || 1);
    const limit = Math.min(100, Math.max(1, options.limit || 20));
    const offset = (page - 1) * limit;

    try {
      const allMeta = await this.fetchAllStudentMetadata();
      const { stats, filterOptions } = this.buildStatsAndFilterOptions(allMeta);
      const matched = this.filterStudentMetadata(allMeta, options);

      const matchedTotal = matched.length;
      const pageMeta = matched.slice(offset, offset + limit);
      const pageIds = pageMeta.map((r) => r.id);

      let pagedRows: any[] = [];
      if (pageIds.length > 0) {
        const { data: fullRows, error: pageErr } = await supabase
          .from('students')
          .select(
            `
            id,
            admission_number,
            admission_id,
            full_name,
            contact_phone,
            date_of_admission,
            date_of_birth,
            gender,
            religion,
            caste,
            father_guardian_name,
            address,
            is_active,
            created_at,
            user_id,
            student_enrollments (
              roll_number,
              enrollment_status,
              classes (id, name),
              sections (id, name),
              academic_sessions (id, name, is_current)
            )
          `
          )
          .in('id', pageIds);

        if (pageErr) {
          return { success: false, error: pageErr.message };
        }

        // Preserve exact pageIds sort order (admission_number ASC, id ASC)
        const rowById = new Map((fullRows || []).map((row: any) => [row.id, row]));
        pagedRows = pageIds.map((id) => rowById.get(id)).filter(Boolean);
      }

      return {
        success: true,
        data: pagedRows,
        pagination: {
          page,
          limit,
          total: matchedTotal,
          totalPages: Math.ceil(matchedTotal / limit),
        },
        stats,
        filterOptions,
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to list students.' };
    }
  }

  /**
   * Retrieves a single student record with complete enrollment history and profile linkage.
   */
  static async getStudentById(studentId: string) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Database is not configured.' };
    }

    try {
      const { data, error } = await supabase
        .from('students')
        .select(
          `
          id,
          admission_id,
          admission_number,
          full_name,
          date_of_birth,
          gender,
          father_guardian_name,
          mother_name,
          contact_phone,
          address,
          religion,
          caste,
          aadhaar_last4,
          date_of_admission,
          profile_photo_path,
          user_id,
          is_active,
          created_at,
          updated_at,
          student_enrollments (
            id,
            roll_number,
            enrollment_status,
            classes (id, name),
            sections (id, name),
            academic_sessions (id, name, is_current)
          )
        `
        )
        .eq('id', studentId)
        .maybeSingle();

      if (error) {
        return { success: false, error: error.message };
      }

      if (!data) {
        return { success: false, error: 'Student record not found.' };
      }

      // Fetch fee assignments separately to avoid embedding relationship ambiguity
      try {
        const { data: assignments } = await supabase
          .from('student_fee_assignments')
          .select('id, session_id, custom_discount, notes, fee_structures (id, name)')
          .eq('student_id', studentId);
        (data as any).student_fee_assignments = assignments || [];
      } catch {
        (data as any).student_fee_assignments = [];
      }

      return { success: true, data };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to retrieve student.' };
    }
  }

  /**
   * Retrieves active students enrolled in a specific class and section for attendance or roster.
   * Can be queried by classId/sectionId or className/sectionName.
   */
  static async getStudentsByClassAndSection(options: {
    classId?: string;
    className?: string;
    sectionId?: string;
    sectionName?: string;
    sessionId?: string;
  }) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Database is not configured.' };
    }

    try {
      // 1. Resolve Class
      let targetClassId = options.classId;
      let targetClassName = options.className;

      const { data: allClasses, error: classListErr } = await supabase
        .from('classes')
        .select('id, name')
        .order('name', { ascending: true });

      if (classListErr) {
        return { success: false, error: classListErr.message };
      }

      const classes = allClasses || [];

      // Find matching class
      let matchedClass = null;
      if (targetClassId) {
        matchedClass = classes.find((c) => c.id === targetClassId);
      }
      if (!matchedClass && targetClassName) {
        const cleanName = targetClassName.trim().toLowerCase();
        const stripped = cleanName.replace(/^class\s*[-_]?\s*/i, '').trim();

        matchedClass = classes.find((c) => {
          const cName = c.name.toLowerCase();
          const cStripped = cName.replace(/^class\s*[-_]?\s*/i, '').trim();
          return cName === cleanName || cStripped === stripped || cStripped === cleanName || cName === `class ${stripped}`;
        });
      }

      // If no specific class matched, return empty data
      if (!matchedClass) {
        return { success: true, data: [] };
      }

      // 2. Resolve Section for this class
      let targetSectionId = options.sectionId;
      let targetSectionName = options.sectionName;

      const { data: classSections, error: secListErr } = await supabase
        .from('sections')
        .select('id, name, class_id')
        .eq('class_id', matchedClass.id);

      if (secListErr) {
        return { success: false, error: secListErr.message };
      }

      const sections = classSections || [];
      let matchedSection = null;

      if (targetSectionId) {
        matchedSection = sections.find((s) => s.id === targetSectionId);
      }
      if (!matchedSection && targetSectionName) {
        const cleanSec = targetSectionName.trim().toLowerCase();
        const strippedSec = cleanSec.replace(/^section\s*[-_]?\s*/i, '').trim();

        matchedSection = sections.find((s) => {
          const sName = s.name.toLowerCase();
          const sStripped = sName.replace(/^section\s*[-_]?\s*/i, '').trim();
          return sName === cleanSec || sStripped === strippedSec || sStripped === cleanSec;
        });
      }

      // 3. Resolve session filter (explicit sessionId or current active session)
      let targetSessionId = options.sessionId;
      if (!targetSessionId) {
        const { data: currentSession } = await supabase
          .from('academic_sessions')
          .select('id')
          .eq('is_current', true)
          .maybeSingle();
        targetSessionId = currentSession?.id;
      }

      // 4. Query active student_enrollments for target session
      let query = supabase
        .from('student_enrollments')
        .select(`
          id,
          roll_number,
          enrollment_status,
          class_id,
          section_id,
          classes (id, name),
          sections (id, name),
          students (
            id,
            admission_number,
            admission_id,
            full_name,
            gender,
            is_active
          )
        `)
        .eq('class_id', matchedClass.id)
        .eq('enrollment_status', 'active');

      if (targetSessionId) {
        query = query.eq('session_id', targetSessionId);
      }

      if (matchedSection) {
        query = query.eq('section_id', matchedSection.id);
      }

      const { data: enrollments, error: enrollErr } = await query
        .order('roll_number', { ascending: true, nullsFirst: false });

      if (enrollErr) {
        return { success: false, error: enrollErr.message };
      }

      const seenStudentIds = new Set<string>();
      const roster = (enrollments || [])
        .map((e: any, index: number) => {
          const s = Array.isArray(e.students) ? e.students[0] : e.students;
          if (!s || !s.id || s.is_active === false) return null;
          const studentId = String(s.id);
          if (seenStudentIds.has(studentId)) return null;
          seenStudentIds.add(studentId);
          return {
            id: studentId,
            rollNumber: typeof e.roll_number === 'number' && e.roll_number > 0 ? e.roll_number : index + 1,
            name: s.full_name || '—',
            gender: s.gender || '—',
            admissionNumber: String(s.admission_number || s.admission_id || '—'),
            className: e.classes?.name || matchedClass.name,
            sectionName: e.sections?.name || matchedSection?.name || '—',
          };
        })
        .filter(Boolean);

      return { success: true, data: roster };
    } catch (err: any) {
      console.error('[StudentAdminService.getStudentsByClassAndSection]', err);
      return { success: false, error: err?.message || 'Failed to fetch student roster.' };
    }
  }

  /**
   * Creates a new student master record, academic enrollment, fee assignment,
   * and provisions Supabase Auth user. Full transactional compensation on failure.
   */
  static async createStudent(input: CreateStudentInput) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Database is not configured on server.' };
    }

    const {
      fullName,
      dateOfBirth,
      gender,
      religion,
      caste,
      classId,
      sectionId,
      rollNumber,
      fatherGuardianName,
      motherName,
      contactPhone,
      address,
      dateOfAdmission,
      aadhaarNumberEncrypted,
      aadhaarLast4,
    } = input;

    // 1. Strict Field Validations
    if (!fullName || !fullName.trim()) {
      return { success: false, error: 'Student full name is required.' };
    }
    const dobCheck = normalizeOptionalDate(dateOfBirth);
    if (!dobCheck.valid) {
      return { success: false, error: dobCheck.error };
    }
    if (!gender || !['Male', 'Female', 'Other'].includes(gender)) {
      return { success: false, error: 'Valid gender (Male, Female, or Other) is required.' };
    }
    if (!religion || !religion.trim()) {
      return { success: false, error: 'Religion is required.' };
    }
    if (!classId) {
      return { success: false, error: 'Class is required.' };
    }
    if (!sectionId) {
      return { success: false, error: 'Section is required.' };
    }
    let validatedRollNumber: number | null = null;
    if (rollNumber !== undefined && rollNumber !== null) {
      const parsed = Number(rollNumber);
      if (isNaN(parsed) || parsed <= 0) {
        return { success: false, error: 'Valid positive roll number is required.' };
      }
      validatedRollNumber = parsed;
    }
    if (!fatherGuardianName || !fatherGuardianName.trim()) {
      return { success: false, error: "Guardian's name is required." };
    }
    const cleanPhone = (contactPhone || '').replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      return { success: false, error: 'Valid 10-digit mobile number is required.' };
    }
    if (!address || !address.trim()) {
      return { success: false, error: 'Full address is required.' };
    }

    // 2. Generate Admission Number
    let admissionNumber: string;
    try {
      admissionNumber = generateAdmissionNumber(fullName, cleanPhone);
    } catch (genErr: any) {
      return { success: false, error: genErr.message || 'Failed to generate admission number.' };
    }

    const candidateEmail = `adm${admissionNumber.toLowerCase()}@jpid.school`;

    // 3. Collision Checks
    const { data: existingStudent } = await supabase
      .from('students')
      .select('id, admission_number')
      .or(`admission_number.ilike.${admissionNumber},admission_id.ilike.${admissionNumber}`)
      .maybeSingle();

    if (existingStudent) {
      return {
        success: false,
        error: `Admission number ${admissionNumber} already exists in the system. Creation rejected to prevent duplicate.`,
      };
    }

    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', candidateEmail)
      .maybeSingle();

    if (existingProfile) {
      return {
        success: false,
        error: `An authentication account with login ${admissionNumber} already exists.`,
      };
    }

    // 4. Verify Class, Section & Session
    const { data: targetClass, error: classErr } = await supabase
      .from('classes')
      .select('id, name')
      .eq('id', classId)
      .maybeSingle();

    if (classErr || !targetClass) {
      return { success: false, error: 'Selected class does not exist in the database.' };
    }

    const { data: targetSection, error: secErr } = await supabase
      .from('sections')
      .select('id, name, class_id')
      .eq('id', sectionId)
      .maybeSingle();

    if (secErr || !targetSection || targetSection.class_id !== classId) {
      return { success: false, error: 'Selected section does not belong to the selected class.' };
    }

    // Get current session
    const { data: currentSession } = await supabase
      .from('academic_sessions')
      .select('id, name')
      .eq('is_current', true)
      .maybeSingle();

    const sessionId = currentSession?.id;
    if (!sessionId) {
      return { success: false, error: 'No active academic session found in database.' };
    }

    // 5. Verify Fee Structure Configuration for this class
    const feeStructureName = `Monthly Fee - Class ${targetClass.name}`;
    const { data: feeStructure } = await supabase
      .from('fee_structures')
      .select('id, name, fee_components (id, amount, component_type)')
      .eq('session_id', sessionId)
      .eq('name', feeStructureName)
      .maybeSingle();

    if (!feeStructure) {
      return {
        success: false,
        error: `Fee configuration prerequisite missing: '${feeStructureName}' is not configured for session ${currentSession.name}.`,
      };
    }

    // Tuition component amount
    const comps = Array.isArray(feeStructure.fee_components) ? feeStructure.fee_components : [];
    const tuitionComp = comps.find((c: any) => c.component_type === 'monthly');
    const monthlyTuition = tuitionComp ? parseFloat(tuitionComp.amount) || 0 : 0;

    // 6. Transactional Execution with Compensation Rollback
    let authUserId: string | null = null;
    let createdStudentId: string | null = null;
    let createdEnrollmentId: string | null = null;
    let createdAssignmentId: string | null = null;

    try {
      // Step A: Create Supabase Auth User (Initial password = registered mobile number)
      const { data: authData, error: authErr } = await supabase.auth.admin.createUser({
        email: candidateEmail,
        password: cleanPhone,
        email_confirm: true,
        user_metadata: {
          role: 'student',
          full_name: fullName.trim(),
          admission_number: admissionNumber,
          must_change_password: true,
        },
      });

      if (authErr || !authData.user) {
        return {
          success: false,
          error: `Failed to create student authentication user: ${authErr?.message || 'Unknown Auth error'}`,
        };
      }
      authUserId = authData.user.id;

      // Step B: Create Profile in public.profiles
      const { error: profileErr } = await supabase.from('profiles').insert({
        user_id: authUserId,
        role: 'student',
        display_name: fullName.trim(),
        email: candidateEmail,
        phone: cleanPhone,
        is_active: true,
      });

      if (profileErr) {
        throw new Error(`Failed to create database profile: ${profileErr.message}`);
      }

      // Step C: Create Student Record in public.students
      const admissionDate = dateOfAdmission || new Date().toISOString().split('T')[0];
      const { data: newStudent, error: studentErr } = await supabase
        .from('students')
        .insert({
          admission_number: admissionNumber,
          admission_id: admissionNumber,
          full_name: fullName.trim(),
          date_of_birth: dobCheck.value ?? null,
          gender: gender,
          religion: religion.trim(),
          caste: caste ? caste.trim() : null,
          father_guardian_name: fatherGuardianName.trim(),
          mother_name: motherName ? motherName.trim() : null,
          contact_phone: cleanPhone,
          address: address.trim(),
          date_of_admission: admissionDate,
          is_active: true,
          user_id: authUserId,
          aadhaar_number_encrypted: aadhaarNumberEncrypted || null,
          aadhaar_last4: aadhaarLast4 || null,
        })
        .select()
        .single();

      if (studentErr || !newStudent) {
        throw new Error(`Failed to create student record: ${studentErr?.message || 'Insert returned null'}`);
      }
      createdStudentId = newStudent.id;

      // Step D: Create Academic Enrollment
      const { data: enrollment, error: enrollErr } = await supabase
        .from('student_enrollments')
        .insert({
          student_id: newStudent.id,
          session_id: sessionId,
          class_id: classId,
          section_id: sectionId,
          roll_number: validatedRollNumber,
          enrollment_status: 'active',
        })
        .select('id')
        .single();

      if (enrollErr || !enrollment) {
        throw new Error(`Failed to create academic enrollment: ${enrollErr?.message || 'Enrollment insert failed'}`);
      }
      createdEnrollmentId = enrollment.id;

      // Step E: Create Fee Assignment idempotently
      const { data: existingFeeAssignment } = await supabase
        .from('student_fee_assignments')
        .select('id')
        .eq('student_id', newStudent.id)
        .eq('session_id', sessionId)
        .maybeSingle();

      if (existingFeeAssignment) {
        createdAssignmentId = existingFeeAssignment.id;
      } else {
        const { data: feeAssignment, error: feeAssignErr } = await supabase
          .from('student_fee_assignments')
          .insert({
            student_id: newStudent.id,
            structure_id: feeStructure.id,
            session_id: sessionId,
            custom_discount: 0,
          })
          .select('id')
          .single();

        if (feeAssignErr || !feeAssignment) {
          throw new Error(`Failed to assign fee structure: ${feeAssignErr?.message || 'Fee assignment failed'}`);
        }
        createdAssignmentId = feeAssignment.id;
      }

      // Step F: Register with FeeService so Fee Portal immediately includes student
      FeeService.registerStudent({
        id: newStudent.id,
        admissionNumber,
        admissionId: admissionNumber,
        fullName: fullName.trim(),
        className: targetClass.name,
        sectionName: targetSection.name,
        rollNumber: validatedRollNumber ?? undefined,
        mobileNumber: cleanPhone,
        dateOfAdmission: admissionDate,
        structureId: feeStructure.id,
        feeStructureName: feeStructure.name,
        monthlyFee: monthlyTuition,
        userId: authUserId,
      });

      return {
        success: true,
        data: {
          id: newStudent.id,
          admissionNumber,
          fullName: newStudent.full_name,
          contactPhone: newStudent.contact_phone,
          className: targetClass.name,
          sectionName: targetSection.name,
          rollNumber: validatedRollNumber,
          authUserId,
          candidateEmail,
        },
      };
    } catch (err: any) {
      console.error('[StudentAdminService.createStudent] Error during creation, starting compensation rollback:', err);

      // Safe compensation rollback
      try {
        if (createdAssignmentId) {
          await supabase.from('student_fee_assignments').delete().eq('id', createdAssignmentId);
        }
        if (createdEnrollmentId) {
          await supabase.from('student_enrollments').delete().eq('id', createdEnrollmentId);
        }
        if (createdStudentId) {
          await supabase.from('students').delete().eq('id', createdStudentId);
        }
        if (authUserId) {
          await supabase.from('profiles').delete().eq('user_id', authUserId);
          await supabase.auth.admin.deleteUser(authUserId);
        }
      } catch (rollbackErr) {
        console.error('[CRITICAL] Compensation cleanup encountered error:', rollbackErr);
      }

      return {
        success: false,
        error: err?.message || 'Failed to complete student creation and account provisioning.',
      };
    }
  }

  /**
   * Updates an existing student record.
   * Keeps admission_number strictly immutable and preserves passwords.
   */
  static async updateStudent(studentId: string, updates: UpdateStudentInput) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Database is not configured on server.' };
    }

    try {
      // 1. Fetch current student
      const { data: currentStudent, error: fetchErr } = await supabase
        .from('students')
        .select(`
          id,
          admission_number,
          admission_id,
          user_id,
          date_of_admission,
          student_enrollments (
            id,
            session_id,
            class_id,
            section_id,
            roll_number,
            academic_sessions (id, is_current)
          )
        `)
        .eq('id', studentId)
        .maybeSingle();

      if (fetchErr || !currentStudent) {
        return { success: false, error: 'Student record not found.' };
      }

      const payload: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };

      const dobCheck = normalizeOptionalDate(updates.dateOfBirth);
      if (!dobCheck.valid) {
        return { success: false, error: dobCheck.error };
      }

      if (updates.fullName !== undefined) payload.full_name = updates.fullName.trim();
      if (dobCheck.value !== undefined) payload.date_of_birth = dobCheck.value;
      if (updates.gender !== undefined) payload.gender = updates.gender;
      if (updates.religion !== undefined) {
        payload.religion = updates.religion && updates.religion.trim() ? updates.religion.trim() : null;
      }
      if (updates.caste !== undefined) payload.caste = updates.caste ? updates.caste.trim() : null;
      if (updates.fatherGuardianName !== undefined) payload.father_guardian_name = updates.fatherGuardianName.trim();
      if (updates.motherName !== undefined) payload.mother_name = updates.motherName.trim();
      if (updates.contactPhone !== undefined) {
        payload.contact_phone = updates.contactPhone.replace(/\D/g, '');
      }
      if (updates.address !== undefined) {
        payload.address = updates.address && updates.address.trim() ? updates.address.trim() : null;
      }
      if (updates.isActive !== undefined) payload.is_active = updates.isActive;

      // Note: admission_number and admission_id are NOT in payload (strictly immutable)

      // 2. Update students table
      const { data: updatedRows, error: updateErr } = await supabase
        .from('students')
        .update(payload)
        .eq('id', studentId)
        .select();

      if (updateErr) {
        return { success: false, error: updateErr.message };
      }

      const updatedStudent = updatedRows?.[0] || { ...currentStudent, ...payload };

      // 3. If classId and sectionId provided, update enrollment and fee assignment
      let targetClassName = '';
      let targetSectionName = '';

      if (updates.classId && updates.sectionId) {
        // Validate section belongs to class
        const { data: sectionCheck } = await supabase
          .from('sections')
          .select('id, name, class_id, classes (id, name)')
          .eq('id', updates.sectionId)
          .maybeSingle();

        if (!sectionCheck || sectionCheck.class_id !== updates.classId) {
          return { success: false, error: 'Selected section does not belong to selected class.' };
        }

        targetClassName = (sectionCheck.classes as any)?.name || '';
        targetSectionName = sectionCheck.name;

        // Current session
        const { data: currentSession } = await supabase
          .from('academic_sessions')
          .select('id, name')
          .eq('is_current', true)
          .maybeSingle();

        const sessionId = currentSession?.id;

        if (sessionId) {
          // Check existing enrollment
          const enrollments = Array.isArray(currentStudent.student_enrollments) ? currentStudent.student_enrollments : [];
          const curEnrollment = enrollments.find((e: any) => e.academic_sessions?.is_current || e.session_id === sessionId);

          if (curEnrollment) {
            await supabase
              .from('student_enrollments')
              .update({
                class_id: updates.classId,
                section_id: updates.sectionId,
                roll_number: updates.rollNumber ?? curEnrollment.roll_number,
                updated_at: new Date().toISOString(),
              })
              .eq('id', curEnrollment.id);
          } else {
            await supabase.from('student_enrollments').insert({
              student_id: studentId,
              session_id: sessionId,
              class_id: updates.classId,
              section_id: updates.sectionId,
              roll_number: updates.rollNumber || null,
              enrollment_status: 'active',
            });
          }

          // If class fee structure exists, update fee assignment
          const feeStructureName = `Monthly Fee - Class ${targetClassName}`;
          const { data: feeStructure } = await supabase
            .from('fee_structures')
            .select('id, name, fee_components (amount, component_type)')
            .eq('session_id', sessionId)
            .eq('name', feeStructureName)
            .maybeSingle();

          if (feeStructure) {
            const { data: existingAssignment } = await supabase
              .from('student_fee_assignments')
              .select('id')
              .eq('student_id', studentId)
              .eq('session_id', sessionId)
              .maybeSingle();

            if (existingAssignment) {
              await supabase
                .from('student_fee_assignments')
                .update({ structure_id: feeStructure.id, updated_at: new Date().toISOString() })
                .eq('id', existingAssignment.id);
            } else {
              await supabase.from('student_fee_assignments').insert({
                student_id: studentId,
                structure_id: feeStructure.id,
                session_id: sessionId,
                custom_discount: 0,
              });
            }

            const comps = Array.isArray(feeStructure.fee_components) ? feeStructure.fee_components : [];
            const tuitionComp = comps.find((c: any) => c.component_type === 'monthly');
            const monthlyFee = tuitionComp ? parseFloat(tuitionComp.amount) || 0 : 0;

            // Sync with FeeService
            if (updatedStudent.is_active === false) {
              FeeService.unregisterStudent(studentId);
            } else {
              FeeService.registerStudent({
                id: studentId,
                admissionNumber: currentStudent.admission_number,
                admissionId: currentStudent.admission_id,
                fullName: updatedStudent.full_name,
                className: targetClassName,
                sectionName: targetSectionName,
                rollNumber: updates.rollNumber,
                mobileNumber: updatedStudent.contact_phone,
                dateOfAdmission: updatedStudent.date_of_admission,
                structureId: feeStructure.id,
                feeStructureName: feeStructure.name,
                monthlyFee,
                userId: currentStudent.user_id,
              });
              if (updates.isActive === true) {
                FeeService.invalidateStoreCache();
              }
            }
          }
        }
      } else {
        if (updatedStudent.is_active === false) {
          FeeService.unregisterStudent(studentId);
        } else {
          // Ensure fee assignment exists in DB if missing and sync profile with FeeService without blanking class/section
          await FeeService.ensureStudentFeeAssignment(studentId);
          FeeService.registerStudent({
            id: studentId,
            admissionNumber: currentStudent.admission_number,
            admissionId: currentStudent.admission_id,
            fullName: updatedStudent.full_name,
            className: targetClassName,
            sectionName: targetSectionName,
            mobileNumber: updatedStudent.contact_phone,
            dateOfAdmission: updatedStudent.date_of_admission,
            userId: currentStudent.user_id,
          });
          if (updates.isActive === true) {
            FeeService.invalidateStoreCache();
          }
        }
      }

      // 4. Update linked profile display_name and phone (Password is untouched)
      if (currentStudent.user_id) {
        await supabase
          .from('profiles')
          .update({
            display_name: updatedStudent.full_name,
            phone: updatedStudent.contact_phone || null,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', currentStudent.user_id);
      }

      return { success: true, data: updatedStudent };
    } catch (err: any) {
      console.error('[StudentAdminService.updateStudent]', err);
      return { success: false, error: err?.message || 'Failed to update student.' };
    }
  }

  /**
   * Deactivates a student record and linked authentication profile without deleting historical records.
   */
  static async deactivateStudent(studentId: string) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Database is not configured.' };
    }

    try {
      // 1. Fetch student
      const { data: student, error: fetchErr } = await supabase
        .from('students')
        .select('id, user_id, is_active')
        .eq('id', studentId)
        .maybeSingle();

      if (fetchErr || !student) {
        return { success: false, error: 'Student record not found.' };
      }

      // 2. Mark student inactive
      const { error: updateErr } = await supabase
        .from('students')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('id', studentId);

      if (updateErr) {
        return { success: false, error: updateErr.message };
      }

      FeeService.unregisterStudent(studentId);

      // 3. If linked to an auth profile, deactivate profile & ban auth user
      if (student.user_id) {
        await supabase
          .from('profiles')
          .update({ is_active: false, updated_at: new Date().toISOString() })
          .eq('user_id', student.user_id);

        try {
          await supabase.auth.admin.updateUserById(student.user_id, {
            ban_duration: '876000h',
          });
        } catch (authErr) {
          console.warn('[WARN] Could not update Auth ban for deactivated student:', authErr);
        }
      }

      return {
        success: true,
        message: 'Student record successfully deactivated. Historical enrollment and fee records preserved.',
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to deactivate student.' };
    }
  }

  /**
   * Permanently deletes a student record if safe to do so.
   *
   * FINANCIAL INTEGRITY RULE:
   * - Queries `fee_payments` for foreign key dependency.
   * - If ANY fee payment records exist for this student, deletion is strictly blocked
   *   with hasFinancialRecords: true. Fee ledger and receipts must never be orphaned or deleted.
   *
   * SAFE DELETION (when no fee payments exist):
   * - Cleans up student photos in `student-photos` storage bucket.
   * - Unlinks complaints (student_id = null) and admission_enquiries (promoted_student_id = null).
   * - Deletes dependent records: student_fee_assignments, student_opening_balances,
   *   student_enrollments, student_attendance.
   * - Deletes the student record from `public.students`.
   * - Cleans up associated Supabase Auth user & profile ONLY after verifying role === 'student'
   *   and ensuring no teacher/admin account shares the user_id.
   */
  static async deleteStudent(studentId: string): Promise<{
    success: boolean;
    error?: string;
    message?: string;
    hasFinancialRecords?: boolean;
    deletedStudent?: {
      id: string;
      admissionNumber: string;
      fullName: string;
    };
  }> {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Database is not configured.' };
    }

    const cleanId = (studentId || '').trim();
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!cleanId || !uuidRegex.test(cleanId)) {
      return { success: false, error: 'Invalid student ID format.' };
    }

    try {
      // 1. Fetch target student
      const { data: student, error: fetchErr } = await supabase
        .from('students')
        .select('id, full_name, admission_number, user_id, profile_photo_path')
        .eq('id', cleanId)
        .maybeSingle();

      if (fetchErr) {
        return { success: false, error: `Failed to find student: ${fetchErr.message}` };
      }
      if (!student) {
        return { success: false, error: 'Student record not found.' };
      }

      // 2. CRITICAL FINANCIAL CHECK: Query fee_payments
      // Foreign key constraint: fee_payments.student_id REFERENCES students(id) ON DELETE RESTRICT
      const { count: paymentCount, error: paymentCheckErr } = await supabase
        .from('fee_payments')
        .select('id', { count: 'exact', head: true })
        .eq('student_id', cleanId);

      if (paymentCheckErr) {
        return {
          success: false,
          error: `Failed to check student financial records: ${paymentCheckErr.message}`,
        };
      }

      if (paymentCount && paymentCount > 0) {
        return {
          success: false,
          hasFinancialRecords: true,
          error: `Cannot permanently delete student "${student.full_name}" (${student.admission_number}) because they have ${paymentCount} recorded fee payment${paymentCount === 1 ? '' : 's'} in the financial ledger. Financial records must be preserved for audit and accounting integrity. You can Disable the account instead.`,
        };
      }

      // 3. Storage Photo Cleanup
      try {
        const filesToRemove: string[] = [];
        if (student.profile_photo_path) {
          filesToRemove.push(student.profile_photo_path.replace(/^student-photos\//, '').trim());
        }

        // List files under student folder in student-photos bucket
        const { data: folderFiles } = await supabase.storage
          .from('student-photos')
          .list(cleanId);
        if (folderFiles && folderFiles.length > 0) {
          for (const f of folderFiles) {
            if (f.name) filesToRemove.push(`${cleanId}/${f.name}`);
          }
        }

        if (filesToRemove.length > 0) {
          const uniquePaths = Array.from(new Set(filesToRemove.filter(Boolean)));
          await supabase.storage.from('student-photos').remove(uniquePaths);
        }
      } catch (storageErr) {
        console.warn('[StudentAdminService.deleteStudent] Warning cleaning student photos:', storageErr);
      }

      // 4. Clean up / Unlink dependent relational records
      // a. Complaints (SET NULL)
      await supabase
        .from('complaints')
        .update({ student_id: null, updated_at: new Date().toISOString() })
        .eq('student_id', cleanId);

      // b. Admission Enquiries (SET NULL)
      await supabase
        .from('admission_enquiries')
        .update({ promoted_student_id: null, updated_at: new Date().toISOString() })
        .eq('promoted_student_id', cleanId);

      // c. Non-financial child tables
      await supabase
        .from('student_attendance')
        .delete()
        .eq('student_id', cleanId);

      await supabase
        .from('student_enrollments')
        .delete()
        .eq('student_id', cleanId);

      await supabase
        .from('student_fee_assignments')
        .delete()
        .eq('student_id', cleanId);

      await supabase
        .from('student_opening_balances')
        .delete()
        .eq('student_id', cleanId);

      // 5. Delete student master row
      const { error: deleteStudentErr } = await supabase
        .from('students')
        .delete()
        .eq('id', cleanId);

      if (deleteStudentErr) {
        return {
          success: false,
          error: `Failed to delete student record: ${deleteStudentErr.message}`,
        };
      }

      FeeService.unregisterStudent(cleanId);

      // 6. Auth User & Profile Cleanup (if linked)
      // Strictly verify role === 'student' and no teacher/admin account linkage
      if (student.user_id) {
        try {
          const { data: profile } = await supabase
            .from('profiles')
            .select('role')
            .eq('user_id', student.user_id)
            .maybeSingle();

          const { data: teacherRecord } = await supabase
            .from('teachers')
            .select('id')
            .eq('user_id', student.user_id)
            .maybeSingle();

          if (profile?.role === 'student' && !teacherRecord) {
            // Delete profile
            await supabase
              .from('profiles')
              .delete()
              .eq('user_id', student.user_id);

            // Delete Auth user
            await supabase.auth.admin.deleteUser(student.user_id);
          } else {
            console.warn(
              `[StudentAdminService.deleteStudent] Protected auth user ${student.user_id} from deletion (profile role: ${profile?.role}, teacherRecord: ${!!teacherRecord})`
            );
          }
        } catch (authCleanupErr) {
          console.warn('[StudentAdminService.deleteStudent] Warning deleting auth user:', authCleanupErr);
        }
      }

      return {
        success: true,
        message: `Student "${student.full_name}" (${student.admission_number}) permanently deleted successfully.`,
        deletedStudent: {
          id: student.id,
          admissionNumber: student.admission_number,
          fullName: student.full_name,
        },
      };
    } catch (err: any) {
      console.error('[StudentAdminService.deleteStudent] Unexpected error:', err);
      return { success: false, error: err?.message || 'Failed to permanently delete student.' };
    }
  }
}
