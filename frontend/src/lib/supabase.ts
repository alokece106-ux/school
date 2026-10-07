// ============================================
// JPID PUBLIC SCHOOL — Frontend Supabase Client
// ============================================
// Browser-scoped Supabase client configured with
// session persistence and token auto-refresh.
//
// USES ONLY THE PUBLISHABLE / ANON KEY.
// NEVER IMPORT OR EXPOSE SUPABASE_SECRET_KEY HERE!
// ============================================

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();

export const isFrontendSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  !supabaseUrl.includes('placeholder') &&
  supabaseUrl.startsWith('http')
);

if (!isFrontendSupabaseConfigured && import.meta.env.DEV) {
  console.warn(
    '[JPID School] Supabase frontend credentials are not yet configured in frontend/.env. ' +
    'Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to enable live authentication.'
  );
}

export const supabase: SupabaseClient = isFrontendSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : createClient('https://placeholder.supabase.co', 'placeholder-anon-key', {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
