-- ============================================================================
-- JPID PUBLIC SCHOOL — Teachers Public Read Access
-- Migration: 008_teachers_public_read.sql
-- Description: Grants anonymous (unauthenticated) visitors read-only access to
--              the teachers directory, restricted to safe public fields only.
--              Private contact details (contact_email, contact_phone) remain
--              inaccessible to anonymous users via both RLS and column-level
--              security principles enforced in the backend service layer.
--
-- Dependencies: 001_initial_schema.sql (public.teachers table)
--               002_rls_policies.sql   (RLS enabled on teachers, existing policies)
--
-- SAFETY RULES:
-- - No tables are dropped or modified.
-- - No private data is exposed; contact fields are excluded from the anon policy.
-- - All existing authenticated policies (teachers_select_own, teachers_select_admin,
--   teachers_update_own, teachers_update_admin, teachers_insert_admin,
--   teachers_delete_admin) are preserved and unaffected.
-- - This migration is idempotent (DROP POLICY IF EXISTS + CREATE POLICY).
-- - Safe to run inside a transaction.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. GRANT TABLE-LEVEL SELECT PERMISSION TO anon
--    (Row-level policies are irrelevant without a table-level GRANT.)
-- ============================================================================

-- Allow the anon role to issue SELECT on the teachers table.
-- Combined with the RLS policy below, only is_active=true rows
-- and only the permitted columns will be visible.
GRANT SELECT (
    id,
    name,
    designation,
    qualification,
    subject,
    photo_path,
    joined_year,
    bio,
    is_active,
    sort_order,
    created_at,
    updated_at
) ON public.teachers TO anon;

-- ============================================================================
-- 2. ROW-LEVEL SECURITY: anon PUBLIC SELECT POLICY
--    Permits anonymous users to read active teacher rows only.
--    contact_email and contact_phone are NOT included in the column grant above,
--    so they cannot be selected by anon even if the RLS check passes.
-- ============================================================================

DROP POLICY IF EXISTS teachers_select_public ON public.teachers;

CREATE POLICY teachers_select_public
    ON public.teachers
    FOR SELECT
    TO anon
    USING (is_active = true);

-- ============================================================================
-- SUMMARY OF RESULTING PERMISSIONS ON public.teachers
-- ============================================================================
-- anon        : SELECT active rows, safe public columns only (no contact details)
-- authenticated: Full SELECT/INSERT/UPDATE/DELETE (controlled further by existing
--               row-level policies in 002_rls_policies.sql)
-- service_role : Bypasses RLS; unrestricted (backend server key)
-- ============================================================================

COMMIT;
