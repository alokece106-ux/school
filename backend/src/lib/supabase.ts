// ============================================
// JPID PUBLIC SCHOOL — Supabase Client (Server-Only)
// ============================================
// This module initialises a Supabase client using the
// backend service-role (secret) key. It must NEVER be
// imported from frontend code or exposed via API responses.
// ============================================

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const supabaseUrl = process.env.SUPABASE_URL?.trim() || '';
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY?.trim() || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseSecretKey);

if (!isSupabaseConfigured && process.env.NODE_ENV === 'production') {
  throw new Error(
    'Missing SUPABASE_URL or SUPABASE_SECRET_KEY environment variable. ' +
    'Set them in backend/.env before starting the production server.'
  );
}

if (!isSupabaseConfigured) {
  console.warn(
    '[WARN] SUPABASE_URL and/or SUPABASE_SECRET_KEY are not configured in backend/.env. ' +
    'Database operations will fail safely until valid Supabase credentials are provided.'
  );
}

export const supabase: SupabaseClient = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseSecretKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    })
  : createClient('https://placeholder.supabase.co', 'placeholder-key', {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

/**
 * Creates an isolated, non-persisting Supabase client for one-off operations
 * such as verifying user credentials without mutating the server singleton.
 * Prefers the least-privileged anon/publishable key when configured.
 */
export function createEphemeralAuthClient(): SupabaseClient {
  const authKey =
    process.env.SUPABASE_ANON_KEY?.trim() ||
    process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
    supabaseSecretKey ||
    'placeholder-key';

  return createClient(supabaseUrl || 'https://placeholder.supabase.co', authKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
