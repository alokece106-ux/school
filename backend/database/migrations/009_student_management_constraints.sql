-- ============================================================================
-- JPID PUBLIC SCHOOL — MIGRATION 009: STUDENT MANAGEMENT & FIELD CONSTRAINTS
-- ============================================================================
-- Description: Ensures safe schema definitions, nullable columns, and indexes
--              for the Add Student and Edit Student administrative workflows.
--
-- Safety Guarantees:
-- - All columns for personal, academic, guardian, and address info already exist.
-- - Existing student records (283 rows) remain completely intact and untouched.
-- - Nullable constraints preserved for optional fields (e.g., caste, mother_name).
-- - Non-destructive: idempotent execution with IF EXISTS / IF NOT EXISTS.
-- ============================================================================

-- 1. Ensure students columns have appropriate indexes for fast lookup
CREATE INDEX IF NOT EXISTS idx_students_admission_number_lower 
ON students (LOWER(admission_number));

CREATE INDEX IF NOT EXISTS idx_students_contact_phone 
ON students (contact_phone);

CREATE INDEX IF NOT EXISTS idx_students_user_id 
ON students (user_id);

CREATE INDEX IF NOT EXISTS idx_students_full_name 
ON students (full_name);

-- 2. Ensure student_enrollments has index for active session lookups
CREATE INDEX IF NOT EXISTS idx_student_enrollments_student_session 
ON student_enrollments (student_id, session_id);

-- 3. Document column definitions
COMMENT ON COLUMN students.admission_number IS 'Alphanumeric school admission ID (e.g. MOHA3214, HEEN3032). Permanent login identity.';
COMMENT ON COLUMN students.full_name IS 'Student full name as per official school registration.';
COMMENT ON COLUMN students.date_of_birth IS 'Student date of birth.';
COMMENT ON COLUMN students.gender IS 'Student gender (Male, Female, Other).';
COMMENT ON COLUMN students.religion IS 'Student religion.';
COMMENT ON COLUMN students.caste IS 'Student social category/caste (optional).';
COMMENT ON COLUMN students.father_guardian_name IS 'Father or legal guardian name.';
COMMENT ON COLUMN students.contact_phone IS 'Registered primary contact mobile number (10 digits).';
COMMENT ON COLUMN students.address IS 'Full residential address.';
COMMENT ON COLUMN students.date_of_admission IS 'Official admission date. Used to determine monthly fee billing commencement.';
