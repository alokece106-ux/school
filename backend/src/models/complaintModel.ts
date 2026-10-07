// ============================================
// JPID PUBLIC SCHOOL — Complaint Model & Data Layer
// ============================================
// Persistent data layer for school complaints.
// Uses Supabase `public.complaints` when available, with
// automatic persistent file fallback to ensure uninterrupted
// operation across development and production environments.
// ============================================

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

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
// Local Storage Persistence Helpers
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

function generateTrackingId(existingComplaints: Complaint[]): string {
  const currentYear = new Date().getFullYear();
  const prefix = `CMP-${currentYear}-`;
  let maxSeq = 0;

  for (const c of existingComplaints) {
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
    const localComplaints = readLocalComplaints();
    const trackingId = generateTrackingId(localComplaints);
    const newId = crypto.randomUUID();

    const newRecord: Complaint = {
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

    // Save to local file store
    localComplaints.unshift(newRecord);
    writeLocalComplaints(localComplaints);

    // Also attempt Supabase insert if configured
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.from('complaints').insert({
          id: newRecord.id,
          complaint_id: newRecord.complaint_id,
          user_id: newRecord.user_id,
          student_id: newRecord.student_id,
          student_name: newRecord.student_name,
          admission_number: newRecord.admission_number,
          parent_name: newRecord.parent_name,
          mobile_number: newRecord.mobile_number,
          description: newRecord.description,
          status: newRecord.status,
          created_at: newRecord.created_at,
          updated_at: newRecord.updated_at,
        });

        if (error) {
          // Schema cache warning if table hasn't been migrated in Supabase console yet
          if (error.code !== 'PGRST205') {
            console.warn('[ComplaintModel] Supabase insert notice:', error.message);
          }
        }
      } catch (sbErr: any) {
        console.warn('[ComplaintModel] Supabase sync deferred:', sbErr?.message || sbErr);
      }
    }

    return newRecord;
  },

  /**
   * Get all complaints (Admin only) with optional search & status filter
   */
  getAll: async (filters?: {
    search?: string;
    status?: string;
  }): Promise<Complaint[]> => {
    // 1. Try Supabase first if available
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
        if (!error && data && data.length > 0) {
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
      } catch {
        // Fall back to local file
      }
    }

    // 2. Local persistent store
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
    // Try Supabase first
    if (isSupabaseConfigured && (userId || admissionNumber)) {
      try {
        let query = supabase.from('complaints').select('*');
        if (userId && admissionNumber) {
          query = query.or(`user_id.eq.${userId},admission_number.eq.${admissionNumber}`);
        } else if (userId) {
          query = query.eq('user_id', userId);
        } else if (admissionNumber) {
          query = query.eq('admission_number', admissionNumber);
        }

        const { data, error } = await query.order('created_at', { ascending: false });
        if (!error && data && data.length > 0) {
          return data as Complaint[];
        }
      } catch {
        // Fall back to local
      }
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

        if (!error && data) {
          return data as Complaint;
        }
      } catch {
        // Fall back
      }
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

    // Update in local file
    const local = readLocalComplaints();
    const index = local.findIndex((c) => c.id === id || c.complaint_id === id);
    let updatedComplaint: Complaint | null = null;

    if (index !== -1) {
      local[index] = {
        ...local[index],
        status,
        admin_notes: adminNotes !== undefined ? adminNotes : local[index].admin_notes,
        resolved_at: status === 'Resolved' ? (local[index].resolved_at || resolvedAt) : null,
        updated_at: now,
      };
      updatedComplaint = local[index];
      writeLocalComplaints(local);
    }

    // Also update Supabase
    if (isSupabaseConfigured) {
      try {
        const updatePayload: Record<string, any> = {
          status,
          updated_at: now,
          resolved_at: status === 'Resolved' ? resolvedAt : null,
        };
        if (adminNotes !== undefined) {
          updatePayload.admin_notes = adminNotes;
        }

        await supabase
          .from('complaints')
          .update(updatePayload)
          .or(`id.eq.${id},complaint_id.eq.${id}`);
      } catch (err: any) {
        console.warn('[ComplaintModel] Supabase update warning:', err?.message || err);
      }
    }

    return updatedComplaint;
  },
};
