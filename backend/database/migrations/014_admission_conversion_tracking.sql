-- ============================================================================
-- Migration 014: Admission Conversion Tracking
-- ============================================================================
-- Adds columns to track converted admission enquiries:
-- 1. admission_number: text column storing the permanent student admission number (e.g. MOHA3214).
-- 2. admitted_at: timestamptz timestamp recording when the conversion occurred.
-- 3. admitted_by: uuid reference to the admin user profile who authorized the admission.
--
-- Note: promoted_student_id UUID REFERENCES students(id) was already created
-- in 001_initial_schema.sql. This migration ensures additional tracking columns
-- are present and indexed.
-- ============================================================================

ALTER TABLE public.admission_enquiries
ADD COLUMN IF NOT EXISTS admission_number text,
ADD COLUMN IF NOT EXISTS admitted_at timestamptz,
ADD COLUMN IF NOT EXISTS admitted_by uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_enquiries_promoted_student_id
ON public.admission_enquiries(promoted_student_id);

CREATE INDEX IF NOT EXISTS idx_enquiries_admission_number
ON public.admission_enquiries(admission_number);

COMMENT ON COLUMN public.admission_enquiries.admission_number IS 'Permanent student admission number assigned upon conversion.';
COMMENT ON COLUMN public.admission_enquiries.admitted_at IS 'Timestamp when the admission enquiry was converted to a regular student.';
COMMENT ON COLUMN public.admission_enquiries.admitted_by IS 'Admin profile user_id who authorized and performed the admission conversion.';

