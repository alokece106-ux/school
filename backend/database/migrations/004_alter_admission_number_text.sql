-- ============================================================================
-- JPID PUBLIC SCHOOL — MIGRATION 004: ALPHANUMERIC ADMISSION NUMBERS
-- ============================================================================
-- Description: Alters students.admission_number from INTEGER to TEXT
--              to accommodate existing school admission numbers (e.g., ABHI2168,
--              FAIZ8006, ALTA5435) verbatim without truncation or synthetic IDs.
--
-- Safety Guarantees:
-- - Preserves NOT NULL constraint.
-- - Preserves UNIQUE constraint (and existing unique index).
-- - Table currently contains 0 rows so conversion executes instantly with zero lock contention.
-- ============================================================================

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'students' AND column_name = 'admission_number' AND data_type <> 'text'
    ) THEN
        ALTER TABLE students ALTER COLUMN admission_number TYPE text;
    END IF;
END $$;

COMMENT ON COLUMN students.admission_number IS 'Permanent school admission number preserved verbatim as alphanumeric string (e.g. ABHI2168).';
