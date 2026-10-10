// ============================================
// JPID PUBLIC SCHOOL — Teacher Service (Backend)
// ============================================
// Authoritative persistence and business logic for
// faculty and teacher management backed by Supabase `public.teachers`.
// ============================================

import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

export interface TeacherRow {
  id: string;
  user_id?: string | null;
  name: string;
  designation: string;
  qualification: string;
  subject: string;
  contact_email?: string | null;
  contact_phone?: string | null;
  photo_path?: string | null;
  joined_year?: number | null;
  bio?: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface CreateTeacherInput {
  name: string;
  designation: string;
  qualification: string;
  subject: string;
  contact_email?: string | null;
  contact_phone?: string | null;
  photo_path?: string | null;
  joined_year?: number | null;
  bio?: string | null;
  is_active?: boolean;
  sort_order?: number;
}

export interface UpdateTeacherInput {
  name?: string;
  designation?: string;
  qualification?: string;
  subject?: string;
  contact_email?: string | null;
  contact_phone?: string | null;
  photo_path?: string | null;
  joined_year?: number | null;
  bio?: string | null;
  is_active?: boolean;
  sort_order?: number;
}

export const TeacherService = {
  /**
   * Retrieves active teachers sorted by sort_order (Public/Authenticated)
   */
  async getActiveTeachers(): Promise<TeacherRow[]> {
    if (!isSupabaseConfigured) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Database service is not configured on production server.');
      }
      return [];
    }

    // NOTE: contact_email and contact_phone are intentionally excluded from the
    // public faculty listing. Only safe, non-sensitive public fields are returned.
    const { data, error } = await supabase
      .from('teachers')
      .select('id, name, designation, qualification, subject, photo_path, joined_year, bio, is_active, sort_order, created_at, updated_at')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      console.error('[TeacherService] Error fetching active teachers:', error.message);
      throw new Error(`Database error fetching teachers: ${error.message}`);
    }

    return (data as TeacherRow[]) || [];
  },

  /**
   * Retrieves all teachers including inactive (Admin only)
   */
  async getAllTeachersAdmin(): Promise<TeacherRow[]> {
    if (!isSupabaseConfigured) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Database service is not configured on production server.');
      }
      return [];
    }

    const { data, error } = await supabase
      .from('teachers')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      console.error('[TeacherService] Error fetching all teachers for admin:', error.message);
      throw new Error(`Database error fetching teachers: ${error.message}`);
    }

    return (data as TeacherRow[]) || [];
  },

  /**
   * Retrieves single teacher by ID
   */
  async getTeacherById(id: string): Promise<TeacherRow | null> {
    if (!isSupabaseConfigured) return null;

    const { data, error } = await supabase
      .from('teachers')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      console.error('[TeacherService] Error fetching teacher by ID:', error.message);
      throw new Error(`Database error: ${error.message}`);
    }

    return (data as TeacherRow) || null;
  },

  /**
   * Creates a new teacher record in Supabase (Admin only)
   */
  async createTeacher(input: CreateTeacherInput): Promise<TeacherRow> {
    if (!isSupabaseConfigured) {
      throw new Error('Database service is not configured.');
    }

    const name = input.name?.trim();
    const designation = input.designation?.trim();
    const qualification = input.qualification?.trim();
    const subject = input.subject?.trim();

    if (!name || name.length < 2) throw new Error('Teacher name is required (min 2 characters).');
    if (!designation) throw new Error('Designation is required.');
    if (!qualification) throw new Error('Qualification is required.');
    if (!subject) throw new Error('Subject is required.');

    const { data, error } = await supabase
      .from('teachers')
      .insert({
        name,
        designation,
        qualification,
        subject,
        contact_email: input.contact_email?.trim() || null,
        contact_phone: input.contact_phone?.trim() || null,
        photo_path: input.photo_path || null,
        joined_year: input.joined_year || null,
        bio: input.bio?.trim() || null,
        is_active: input.is_active ?? true,
        sort_order: input.sort_order ?? 0,
      })
      .select('*')
      .single();

    if (error) {
      console.error('[TeacherService] Error creating teacher:', error.message);
      throw new Error(`Failed to create teacher: ${error.message}`);
    }

    return data as TeacherRow;
  },

  /**
   * Updates an existing teacher record in Supabase (Admin only)
   */
  async updateTeacher(id: string, input: UpdateTeacherInput): Promise<TeacherRow> {
    if (!isSupabaseConfigured) {
      throw new Error('Database service is not configured.');
    }

    const updatePayload: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (input.name !== undefined) updatePayload.name = input.name.trim();
    if (input.designation !== undefined) updatePayload.designation = input.designation.trim();
    if (input.qualification !== undefined) updatePayload.qualification = input.qualification.trim();
    if (input.subject !== undefined) updatePayload.subject = input.subject.trim();
    if (input.contact_email !== undefined) updatePayload.contact_email = input.contact_email?.trim() || null;
    if (input.contact_phone !== undefined) updatePayload.contact_phone = input.contact_phone?.trim() || null;
    if (input.photo_path !== undefined) updatePayload.photo_path = input.photo_path;
    if (input.joined_year !== undefined) updatePayload.joined_year = input.joined_year;
    if (input.bio !== undefined) updatePayload.bio = input.bio?.trim() || null;
    if (input.is_active !== undefined) updatePayload.is_active = input.is_active;
    if (input.sort_order !== undefined) updatePayload.sort_order = input.sort_order;

    const { data, error } = await supabase
      .from('teachers')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      console.error('[TeacherService] Error updating teacher:', error.message);
      throw new Error(`Failed to update teacher: ${error.message}`);
    }

    return data as TeacherRow;
  },

  /**
   * Deletes a teacher record from Supabase (Admin only)
   */
  async deleteTeacher(id: string): Promise<boolean> {
    if (!isSupabaseConfigured) {
      throw new Error('Database service is not configured.');
    }

    const { error } = await supabase
      .from('teachers')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('[TeacherService] Error deleting teacher:', error.message);
      throw new Error(`Failed to delete teacher: ${error.message}`);
    }

    return true;
  },
};
