// ============================================
// JPID PUBLIC SCHOOL — Historical Attendance Importer & Migration Tool
// ============================================
// Safely reads verified historical records from backend/database/data/attendance.json
// and imports them into public.student_attendance in Supabase.
// ============================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ATTENDANCE_FILE = path.resolve(__dirname, '../../database/data/attendance.json');

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

interface RawAttendanceRecord {
  id: string;
  student_id: string;
  session_id?: string | null;
  class_id: string;
  section_id?: string | null;
  attendance_date: string;
  status: 'present' | 'absent';
  remarks?: string | null;
  marked_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export async function importHistoricalAttendance(): Promise<{
  totalInFile: number;
  validRecords: number;
  upsertedCount: number;
  skippedCount: number;
  errors: string[];
}> {
  console.log('--- STARTING HISTORICAL ATTENDANCE IMPORT ---');

  if (!isSupabaseConfigured) {
    throw new Error('Supabase credentials are not configured in backend/.env.');
  }

  if (!fs.existsSync(ATTENDANCE_FILE)) {
    console.log(`No attendance.json file found at ${ATTENDANCE_FILE}. Nothing to import.`);
    return { totalInFile: 0, validRecords: 0, upsertedCount: 0, skippedCount: 0, errors: [] };
  }

  const rawContent = fs.readFileSync(ATTENDANCE_FILE, 'utf-8');
  let records: RawAttendanceRecord[] = [];
  try {
    records = JSON.parse(rawContent);
  } catch (err: any) {
    throw new Error(`Failed to parse attendance.json: ${err.message}`);
  }

  console.log(`Loaded ${records.length} records from ${ATTENDANCE_FILE}`);

  if (records.length === 0) {
    return { totalInFile: 0, validRecords: 0, upsertedCount: 0, skippedCount: 0, errors: [] };
  }

  // 1. Verify student_attendance table is present in database
  const { error: pingErr } = await supabase.from('student_attendance').select('id').limit(1);
  if (pingErr) {
    throw new Error(`Target table public.student_attendance is not accessible in Supabase: ${pingErr.message}`);
  }

  // 2. Resolve Active Academic Session
  const { data: session } = await supabase
    .from('academic_sessions')
    .select('id')
    .eq('is_current', true)
    .maybeSingle();

  const defaultSessionId = session?.id || null;

  // 3. Audit each record
  const validRows: Array<{
    student_id: string;
    session_id: string | null;
    class_id: string;
    section_id: string | null;
    attendance_date: string;
    status: 'present' | 'absent';
    remarks: string | null;
    marked_by: string | null;
    created_at: string;
    updated_at: string;
  }> = [];

  const errors: string[] = [];

  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    if (!r.student_id || !UUID_REGEX.test(r.student_id)) {
      errors.push(`Row ${i + 1}: Invalid student_id "${r.student_id}"`);
      continue;
    }

    if (!r.class_id || !UUID_REGEX.test(r.class_id)) {
      errors.push(`Row ${i + 1}: Invalid class_id "${r.class_id}"`);
      continue;
    }

    if (!r.attendance_date || !/^\d{4}-\d{2}-\d{2}$/.test(r.attendance_date)) {
      errors.push(`Row ${i + 1}: Invalid attendance_date "${r.attendance_date}"`);
      continue;
    }

    if (r.status !== 'present' && r.status !== 'absent') {
      errors.push(`Row ${i + 1}: Invalid status "${r.status}" (must be 'present' or 'absent')`);
      continue;
    }

    // Sanitize foreign keys
    const sessionId = (r.session_id && UUID_REGEX.test(r.session_id)) ? r.session_id : defaultSessionId;
    const sectionId = (r.section_id && UUID_REGEX.test(r.section_id)) ? r.section_id : null;
    const markedBy = (r.marked_by && UUID_REGEX.test(r.marked_by)) ? r.marked_by : null;
    const now = new Date().toISOString();

    validRows.push({
      student_id: r.student_id,
      session_id: sessionId,
      class_id: r.class_id,
      section_id: sectionId,
      attendance_date: r.attendance_date,
      status: r.status,
      remarks: r.remarks || 'Migrated historical record',
      marked_by: markedBy,
      created_at: r.created_at || now,
      updated_at: r.updated_at || now,
    });
  }

  console.log(`Audited ${records.length} records: ${validRows.length} valid, ${errors.length} issues.`);

  if (validRows.length === 0) {
    return {
      totalInFile: records.length,
      validRecords: 0,
      upsertedCount: 0,
      skippedCount: records.length,
      errors,
    };
  }

  // 4. Upsert valid records into Supabase in batches of 50
  const BATCH_SIZE = 50;
  let upsertedCount = 0;

  for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
    const batch = validRows.slice(i, i + BATCH_SIZE);
    const { error: upsertErr } = await supabase
      .from('student_attendance')
      .upsert(batch, {
        onConflict: 'student_id,attendance_date',
      });

    if (upsertErr) {
      console.error(`Batch [${i} - ${i + batch.length}] upsert error:`, upsertErr.message);
      errors.push(`Batch upsert error: ${upsertErr.message}`);
    } else {
      upsertedCount += batch.length;
    }
  }

  console.log(`Successfully migrated ${upsertedCount} / ${validRows.length} records into Supabase!`);

  return {
    totalInFile: records.length,
    validRecords: validRows.length,
    upsertedCount,
    skippedCount: records.length - upsertedCount,
    errors,
  };
}

// Allow direct CLI invocation
if (process.argv[1] && process.argv[1].endsWith('importHistoricalAttendance.ts')) {
  importHistoricalAttendance()
    .then((result) => {
      console.log('Result:', JSON.stringify(result, null, 2));
      process.exit(result.errors.length > 0 && result.upsertedCount === 0 ? 1 : 0);
    })
    .catch((err) => {
      console.error('Fatal import error:', err);
      process.exit(1);
    });
}

