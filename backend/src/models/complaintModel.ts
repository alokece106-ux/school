// ============================================
// JPID PUBLIC SCHOOL — Complaint Model & Data Layer
// ============================================
// Authoritative PostgreSQL persistence layer for school complaints
// backed by Supabase `public.complaints`.
//
// Invariants:
// - All production queries target Supabase PostgreSQL directly.
// - Database failures in production are returned as explicit errors.
// - Safe development fallback is provided only when NODE_ENV !== 'production'
//   and Supabase credentials have not yet been linked.
// ============================================

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { isValidUuid } from '../lib/dateAndFilterUtils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../database/data');
const DATA_FILE = path.join(DATA_DIR, 'complaints.json');

export type ComplaintStatus = 'New' | 'In Progress' | 'Resolved';

export interface Complaint {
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

export interface CreateComplaintInput {
  student_name: string;
  admission_number: string;
  parent_name: string;
  mobile_number: string;
  description: string;
  user_id?: string | null;
  student_id?: string | null;
}

// ----------------------------------------------------------------------------
// Local Storage Persistence Helpers (Development Fallback Only)
// ----------------------------------------------------------------------------
function ensureDataFile(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify([], null, 2), 'utf-8');
  }
}

function readLocalComplaints(): Complaint[] {
  try {
    ensureDataFile();
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    return JSON.parse(raw) as Complaint[];
  } catch (err) {
    console.error('Failed to read local complaints store:', err);
    return [];
  }
}

function writeLocalComplaints(complaints: Complaint[]): void {
  try {
    ensureDataFile();
    const tempFile = `${DATA_FILE}.tmp.${Date.now()}`;
    fs.writeFileSync(tempFile, JSON.stringify(complaints, null, 2), 'utf-8');
    fs.renameSync(tempFile, DATA_FILE);
  } catch (err) {
    console.error('Failed to save to local complaints store:', err);
  }
}

/**
 * Resolves the next tracking ID (CMP-YYYY-XXXX).
 * Queries Supabase when configured, otherwise scans local store.
 */
async function generateTrackingId(): Promise<string> {
  const currentYear = new Date().getFullYear();
  const prefix = `CMP-${currentYear}-`;

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('complaints')
        .select('complaint_id')
        .like('complaint_id', `${prefix}%`)
        .order('complaint_id', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error && data?.complaint_id) {
        const numPart = parseInt(data.complaint_id.replace(prefix, ''), 10);
        if (!isNaN(numPart)) {
          const nextSeq = String(numPart + 1).padStart(4, '0');
          return `${prefix}${nextSeq}`;
        }
      }
    } catch (err) {
      console.warn('[ComplaintModel] Could not query latest tracking ID from Supabase:', err);
    }
  }

  // Fallback to local scan
  const localComplaints = readLocalComplaints();
  let maxSeq = 0;
  for (const c of localComplaints) {
    if (c.complaint_id?.startsWith(prefix)) {
      const numPart = parseInt(c.complaint_id.replace(prefix, ''), 10);
      if (!isNaN(numPart) && numPart > maxSeq) {
        maxSeq = numPart;
      }
    }
  }

  const nextSeq = String(maxSeq + 1).padStart(4, '0');
  return `${prefix}${nextSeq}`;
}

export const ComplaintModel = {
  /**
   * Submit a new complaint
   */
  create: async (input: CreateComplaintInput): Promise<Complaint> => {
    const now = new Date().toISOString();
    const trackingId = await generateTrackingId();
    const newId = crypto.randomUUID();

    const record: Complaint = {
      id: newId,
      complaint_id: trackingId,
      user_id: input.user_id || null,
      student_id: input.student_id || null,
      student_name: input.student_name.trim(),
      admission_number: input.admission_number.trim(),
      parent_name: input.parent_name.trim(),
      mobile_number: input.mobile_number.trim(),
      description: input.description.trim(),
      status: 'New',
      admin_notes: null,
      resolved_at: null,
      created_at: now,
      updated_at: now,
    };

    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('complaints')
        .insert({
          id: record.id,
          complaint_id: record.complaint_id,
          user_id: record.user_id,
          student_id: record.student_id,
          student_name: record.student_name,
          admission_number: record.admission_number,
          parent_name: record.parent_name,
          mobile_number: record.mobile_number,
          description: record.description,
          status: record.status,
          admin_notes: record.admin_notes,
          created_at: record.created_at,
          updated_at: record.updated_at,
        })
        .select('*')
        .single();

      if (error) {
        console.error('[ComplaintModel] Supabase insert error:', error.message);
        if (process.env.NODE_ENV === 'production') {
          throw new Error(`Database error saving complaint: ${error.message}`);
        }
      } else if (data) {
        return data as Complaint;
      }
    }

    if (process.env.NODE_ENV === 'production') {
      throw new Error('Database service is not configured. Complaint cannot be persisted.');
    }

    // Development only: save to local file
    console.warn('[ComplaintModel] Saving complaint to local file in development mode.');
    const localComplaints = readLocalComplaints();
    localComplaints.unshift(record);
    writeLocalComplaints(localComplaints);
    return record;
  },

  /**
   * Get all complaints (Admin only) with optional search & status filter
   */
  getAll: async (filters?: {
    search?: string;
    status?: string;
  }): Promise<Complaint[]> => {
    if (isSupabaseConfigured) {
      try {
        let query = supabase
          .from('complaints')
          .select('*')
          .order('created_at', { ascending: false });

        if (filters?.status && filters.status !== 'all') {
          query = query.eq('status', filters.status);
        }

        const { data, error } = await query;
        if (error) {
          console.error('[ComplaintModel] Supabase query error:', error.message);
          if (process.env.NODE_ENV === 'production') {
            throw new Error(`Database query failed: ${error.message}`);
          }
        } else if (data) {
          let results = data as Complaint[];
          if (filters?.search && filters.search.trim()) {
            const q = filters.search.toLowerCase().trim();
            results = results.filter(
              (c) =>
                c.student_name?.toLowerCase().includes(q) ||
                c.admission_number?.toLowerCase().includes(q) ||
                c.parent_name?.toLowerCase().includes(q) ||
                c.mobile_number?.toLowerCase().includes(q) ||
                c.complaint_id?.toLowerCase().includes(q) ||
                c.description?.toLowerCase().includes(q)
            );
          }
          return results;
        }
      } catch (err: any) {
        if (process.env.NODE_ENV === 'production') throw err;
      }
    }

    if (process.env.NODE_ENV === 'production') {
      throw new Error('Database service is not configured on production server.');
    }

    // Development fallback
    let complaints = readLocalComplaints();
    if (filters?.status && filters.status !== 'all') {
      complaints = complaints.filter(
        (c) => c.status.toLowerCase() === filters.status?.toLowerCase()
      );
    }
    if (filters?.search && filters.search.trim()) {
      const q = filters.search.toLowerCase().trim();
      complaints = complaints.filter(
        (c) =>
          c.student_name?.toLowerCase().includes(q) ||
          c.admission_number?.toLowerCase().includes(q) ||
          c.parent_name?.toLowerCase().includes(q) ||
          c.mobile_number?.toLowerCase().includes(q) ||
          c.complaint_id?.toLowerCase().includes(q) ||
          c.description?.toLowerCase().includes(q)
      );
    }

    return complaints.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  },

  /**
   * Get complaints submitted by or belonging to a specific student/user
   */
  getByUser: async (
    userId?: string,
    admissionNumber?: string
  ): Promise<Complaint[]> => {
    if (isSupabaseConfigured && (userId || admissionNumber)) {
      try {
        const safeUserId = isValidUuid(userId) ? userId.trim() : null;
        const safeAdm =
          typeof admissionNumber === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(admissionNumber.trim())
            ? admissionNumber.trim()
            : null;

        let query = supabase.from('complaints').select('*');
        if (safeUserId && safeAdm) {
          query = query.or(`user_id.eq.${safeUserId},admission_number.eq.${safeAdm}`);
        } else if (safeUserId) {
          query = query.eq('user_id', safeUserId);
        } else if (safeAdm) {
          query = query.eq('admission_number', safeAdm);
        } else {
          return [];
        }

        const { data, error } = await query.order('created_at', { ascending: false });
        if (error) {
          console.error('[ComplaintModel] Supabase query error:', error.message);
          if (process.env.NODE_ENV === 'production') {
            throw new Error(`Database query failed: ${error.message}`);
          }
        } else if (data) {
          return data as Complaint[];
        }
      } catch (err: any) {
        if (process.env.NODE_ENV === 'production') throw err;
      }
    }

    if (process.env.NODE_ENV === 'production') {
      throw new Error('Database service is not configured on production server.');
    }

    const local = readLocalComplaints();
    return local
      .filter((c) => {
        if (userId && c.user_id === userId) return true;
        if (
          admissionNumber &&
          c.admission_number?.toLowerCase() === admissionNumber.toLowerCase()
        ) {
          return true;
        }
        return false;
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  },

  /**
   * Get single complaint by ID
   */
  getById: async (id: string): Promise<Complaint | null> => {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('complaints')
          .select('*')
          .or(`id.eq.${id},complaint_id.eq.${id}`)
          .maybeSingle();

        if (error) {
          console.error('[ComplaintModel] Supabase query error:', error.message);
          if (process.env.NODE_ENV === 'production') {
            throw new Error(`Database query failed: ${error.message}`);
          }
        } else if (data) {
          return data as Complaint;
        }
      } catch (err: any) {
        if (process.env.NODE_ENV === 'production') throw err;
      }
    }

    if (process.env.NODE_ENV === 'production') {
      throw new Error('Database service is not configured on production server.');
    }

    const local = readLocalComplaints();
    return local.find((c) => c.id === id || c.complaint_id === id) || null;
  },

  /**
   * Update complaint status and optional admin notes (Admin only)
   */
  updateStatus: async (
    id: string,
    status: ComplaintStatus,
    adminNotes?: string | null
  ): Promise<Complaint | null> => {
    const now = new Date().toISOString();
    const resolvedAt = status === 'Resolved' ? now : null;

    if (isSupabaseConfigured) {
      const updatePayload: Record<string, any> = {
        status,
        updated_at: now,
        resolved_at: resolvedAt,
      };
      if (adminNotes !== undefined) {
        updatePayload.admin_notes = adminNotes;
      }

      const { data, error } = await supabase
        .from('complaints')
        .update(updatePayload)
        .or(`id.eq.${id},complaint_id.eq.${id}`)
        .select('*')
        .maybeSingle();

      if (error) {
        console.error('[ComplaintModel] Supabase update error:', error.message);
        throw new Error(`Database update failed: ${error.message}`);
      }

      if (data) {
        return data as Complaint;
      }
    }

    if (process.env.NODE_ENV === 'production') {
      throw new Error('Database service is not configured on production server.');
    }

    // Development only fallback
    const local = readLocalComplaints();
    const index = local.findIndex((c) => c.id === id || c.complaint_id === id);
    if (index !== -1) {
      local[index] = {
        ...local[index],
        status,
        admin_notes: adminNotes !== undefined ? adminNotes : local[index].admin_notes,
        resolved_at: status === 'Resolved' ? (local[index].resolved_at || resolvedAt) : null,
        updated_at: now,
      };
      writeLocalComplaints(local);
      return local[index];
    }

    return null;
  },
};
