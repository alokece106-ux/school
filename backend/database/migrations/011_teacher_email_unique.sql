-- ============================================================================
-- JPID PUBLIC SCHOOL — Teacher Email & Account Linkage Constraints
-- Migration: 011_teacher_email_unique.sql
-- ============================================================================
-- Ensures:
-- 1. Unique index on LOWER(contact_email) for non-null email values.
-- 2. Index on contact_phone for fast credential resolution.
-- 3. Validation helper for teacher authentication accounts.
-- ============================================================================

-- 1. Unique case-insensitive index on teacher contact_email
CREATE UNIQUE INDEX IF NOT EXISTS idx_teachers_contact_email_unique
    ON public.teachers (LOWER(contact_email))
    WHERE contact_email IS NOT NULL;

-- 2. Index on teacher contact_phone
CREATE INDEX IF NOT EXISTS idx_teachers_contact_phone
    ON public.teachers (contact_phone)
    WHERE contact_phone IS NOT NULL;

-- 3. Document table updates
COMMENT ON COLUMN public.teachers.contact_email IS 'Registered teacher email address. Serves as Portal Login ID. Must be unique.';
COMMENT ON COLUMN public.teachers.contact_phone IS 'Registered teacher mobile phone. Serves as initial temporary portal password.';

