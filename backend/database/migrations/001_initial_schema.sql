-- ============================================================================
-- JPID PUBLIC SCHOOL — INITIAL DATABASE SCHEMA MIGRATION
-- Migration: 001_initial_schema.sql (v2 — Enhanced Relational Integrity)
-- Description: Complete production-ready database schema (15 tables)
--              covering Auth Profiles, Academic Structure, Students, Teachers,
--              Admission Enquiries, Opening Balances, and the Ledger-Based Fee Engine.
--
-- REVISION HIGHLIGHTS (v2):
-- 1. Composite FK: student_fee_assignments.session_id = fee_structures.session_id
-- 2. Composite FK: student_fee_component_overrides guaranteed to match assignment structure
-- 3. Composite FK: student_enrollments.class_id guaranteed to match section class_id
-- 4. Dedicated student_opening_balances table for historical arrears & opening advances
-- 5. Advance balance consumption without double counting or fake payments
-- 6. Trigger-enforced payment allocation integrity (allocations <= payment.amount)
-- 7. Composite FK + Trigger: payment allocations restricted to payment session & student structure
-- 8. Explicit April-March billing cycle (4=Apr ... 3=Mar) with strict month constraints
-- 9. Aadhaar AES encryption at rest via pgcrypto with plaintext last-4 for UI masking
-- 10. Historical receipt numbers preserved verbatim; zero real/fake seed data
--
-- IMPORTANT SAFETY & EXECUTION RULES:
-- - DO NOT execute this file directly without administrative review.
-- - No RLS policies or Storage buckets are created in this file (handled separately).
-- - No real or mock student/teacher/fee data is inserted by this file.
-- - No encryption secrets are embedded in this file. Secrets reside in backend/.env.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. EXTENSIONS
-- ----------------------------------------------------------------------------
-- pgcrypto provides gen_random_uuid() and pgp_sym_encrypt/pgp_sym_decrypt for Aadhaar protection.
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- TRIGGER HELPER FUNCTION: auto-update updated_at timestamp
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;


-- ============================================================================
-- 1. AUTHENTICATION & USER PROFILES
-- ============================================================================

-- Table 1: profiles
-- Links Supabase Auth (auth.users) to application-level roles.
CREATE TABLE IF NOT EXISTS profiles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    role text NOT NULL CHECK (role IN ('student', 'teacher', 'admin')),
    display_name text NOT NULL,
    email text,
    phone text,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON profiles(user_id);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON profiles;
CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON profiles
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE profiles IS 'Application user profiles extending Supabase auth.users with roles and contact info.';
COMMENT ON COLUMN profiles.role IS 'User role: student, teacher, or admin.';


-- ============================================================================
-- 2. ACADEMIC STRUCTURE
-- ============================================================================

-- Table 2: academic_sessions
-- Academic year master records (e.g. "2026-27").
-- Billing & academic cycle runs April to March.
CREATE TABLE IF NOT EXISTS academic_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL UNIQUE,
    start_date date NOT NULL,
    end_date date NOT NULL,
    is_current boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chk_academic_sessions_dates CHECK (start_date < end_date)
);

-- Ensure only one active session at a time
CREATE UNIQUE INDEX IF NOT EXISTS idx_academic_sessions_single_current
    ON academic_sessions (is_current)
    WHERE is_current = true;

DROP TRIGGER IF EXISTS trg_academic_sessions_updated_at ON academic_sessions;
CREATE TRIGGER trg_academic_sessions_updated_at
    BEFORE UPDATE ON academic_sessions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE academic_sessions IS 'Master academic session records (e.g. 2026-27). Standard cycle is April to March.';


-- Table 3: classes
-- Master list of classes offered (Nursery through 12).
CREATE TABLE IF NOT EXISTS classes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL UNIQUE,
    numeric_order smallint NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_classes_numeric_order ON classes(numeric_order);

COMMENT ON TABLE classes IS 'Master list of classes. numeric_order defines the grade progression.';


-- Table 4: sections
-- Class sections (e.g., A, B, C per class).
CREATE TABLE IF NOT EXISTS sections (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    name text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_sections_class_name UNIQUE (class_id, name),
    CONSTRAINT uq_sections_id_class UNIQUE (id, class_id)
);

CREATE INDEX IF NOT EXISTS idx_sections_class_id ON sections(class_id);

COMMENT ON TABLE sections IS 'Sections belonging to a class. (id, class_id) unique for composite FK validation.';


-- ============================================================================
-- 3. STUDENTS & ENROLLMENT
-- ============================================================================

-- Table 5: students
-- Core student identity table. Contains permanent student profile data across years.
-- Aadhaar encrypted at rest via pgcrypto (bytea).
-- aadhaar_last4 stores the final 4 digits in plaintext for UI display/masking without decryption.
CREATE TABLE IF NOT EXISTS students (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid UNIQUE REFERENCES profiles(user_id) ON DELETE SET NULL,
    admission_number integer NOT NULL UNIQUE,
    admission_id text NOT NULL UNIQUE,
    full_name text NOT NULL,
    date_of_birth date,
    gender text CHECK (gender IN ('Male', 'Female', 'Other')),
    father_guardian_name text,
    mother_name text,
    contact_phone text,
    address text,
    religion text,
    caste text,
    aadhaar_number_encrypted bytea,
    aadhaar_last4 char(4),
    profile_photo_path text,
    date_of_admission date,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chk_students_aadhaar_last4 CHECK (aadhaar_last4 IS NULL OR aadhaar_last4 ~ '^[0-9]{4}$')
);

CREATE INDEX IF NOT EXISTS idx_students_is_active ON students(is_active);
CREATE INDEX IF NOT EXISTS idx_students_full_name ON students(full_name);
CREATE INDEX IF NOT EXISTS idx_students_admission_number ON students(admission_number);

DROP TRIGGER IF EXISTS trg_students_updated_at ON students;
CREATE TRIGGER trg_students_updated_at
    BEFORE UPDATE ON students
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE students IS 'Permanent identity of enrolled students. user_id links to auth when portal account is created.';
COMMENT ON COLUMN students.aadhaar_number_encrypted IS 'AES encrypted binary payload. Decrypted server-side only via pgcrypto.';
COMMENT ON COLUMN students.aadhaar_last4 IS 'Last 4 digits for UI masking (e.g. •••• •••• 1234) without decrypting.';
COMMENT ON COLUMN students.profile_photo_path IS 'Storage object path in private bucket student-photos (e.g. student-photos/{id}/profile.jpg).';


-- Table 6: student_enrollments
-- Historical enrollment junction. Tracks class, section, and roll number per session.
-- COMPOSITE FK GUARANTEE: (section_id, class_id) references sections(id, class_id)
-- ensuring that student_enrollments.class_id MUST match sections.class_id.
CREATE TABLE IF NOT EXISTS student_enrollments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    session_id uuid NOT NULL REFERENCES academic_sessions(id) ON DELETE RESTRICT,
    class_id uuid NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    section_id uuid NOT NULL,
    roll_number integer,
    enrollment_status text NOT NULL DEFAULT 'active' CHECK (enrollment_status IN ('active', 'promoted', 'detained', 'transferred', 'withdrawn')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_student_enrollments_student_session UNIQUE (student_id, session_id),
    CONSTRAINT fk_enrollments_section_class
        FOREIGN KEY (section_id, class_id)
        REFERENCES sections(id, class_id)
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_enrollments_class_section ON student_enrollments(session_id, class_id, section_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_student_id ON student_enrollments(student_id);

DROP TRIGGER IF EXISTS trg_student_enrollments_updated_at ON student_enrollments;
CREATE TRIGGER trg_student_enrollments_updated_at
    BEFORE UPDATE ON student_enrollments
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE student_enrollments IS 'Student session enrollment records. Preserves academic history across multiple years with class-section relational integrity.';


-- ============================================================================
-- 4. TEACHERS
-- ============================================================================

-- Table 7: teachers
-- Faculty and staff profiles.
CREATE TABLE IF NOT EXISTS teachers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid UNIQUE REFERENCES profiles(user_id) ON DELETE SET NULL,
    name text NOT NULL,
    designation text NOT NULL,
    qualification text NOT NULL,
    subject text NOT NULL,
    contact_email text,
    contact_phone text,
    photo_path text,
    joined_year smallint,
    bio text,
    is_active boolean NOT NULL DEFAULT true,
    sort_order integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_teachers_active_sort ON teachers(is_active, sort_order);
CREATE INDEX IF NOT EXISTS idx_teachers_user_id ON teachers(user_id);

DROP TRIGGER IF EXISTS trg_teachers_updated_at ON teachers;
CREATE TRIGGER trg_teachers_updated_at
    BEFORE UPDATE ON teachers
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE teachers IS 'Faculty records. photo_path references object in private teacher-photos bucket.';


-- ============================================================================
-- 5. ADMISSION ENQUIRIES
-- ============================================================================

-- Table 8: admission_enquiries
-- Standalone public admission form submissions.
CREATE TABLE IF NOT EXISTS admission_enquiries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    enquiry_id text NOT NULL UNIQUE,
    student_name text NOT NULL,
    date_of_birth date NOT NULL,
    gender text NOT NULL CHECK (gender IN ('Male', 'Female', 'Other')),
    class_applying_for text NOT NULL,
    father_guardian_name text NOT NULL,
    mother_name text NOT NULL,
    mobile_number text NOT NULL,
    address text NOT NULL,
    religion text NOT NULL,
    caste text DEFAULT '',
    aadhaar_number_encrypted bytea NOT NULL,
    aadhaar_last4 char(4) NOT NULL,
    status text NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Contacted', 'Under Review', 'Admitted', 'Rejected', 'Closed')),
    admin_notes text,
    promoted_student_id uuid REFERENCES students(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chk_enquiries_aadhaar_last4 CHECK (aadhaar_last4 ~ '^[0-9]{4}$')
);

CREATE INDEX IF NOT EXISTS idx_enquiries_status ON admission_enquiries(status);
CREATE INDEX IF NOT EXISTS idx_enquiries_created_at ON admission_enquiries(created_at DESC);

DROP TRIGGER IF EXISTS trg_admission_enquiries_updated_at ON admission_enquiries;
CREATE TRIGGER trg_admission_enquiries_updated_at
    BEFORE UPDATE ON admission_enquiries
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE admission_enquiries IS 'Public enquiries submitted through admissions portal. Unlinked to students until promoted by admin.';


-- ============================================================================
-- 6. OPENING BALANCES / MIGRATED ARREARS & CREDITS
-- ============================================================================

-- Table 9: student_opening_balances
-- Represents historical outstanding arrears or advance credits brought forward
-- from the legacy fee system or previous academic sessions.
-- NEVER treated as a fake payment. Recorded as an opening financial position.
CREATE TABLE IF NOT EXISTS student_opening_balances (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    session_id uuid NOT NULL REFERENCES academic_sessions(id) ON DELETE RESTRICT,
    amount numeric(12,2) NOT NULL CHECK (amount > 0),
    balance_type text NOT NULL DEFAULT 'due' CHECK (balance_type IN ('due', 'advance')),
    source_reference text,
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_student_opening_balances UNIQUE (student_id, session_id, balance_type)
);

CREATE INDEX IF NOT EXISTS idx_opening_balances_student ON student_opening_balances(student_id, session_id);

DROP TRIGGER IF EXISTS trg_opening_balances_updated_at ON student_opening_balances;
CREATE TRIGGER trg_opening_balances_updated_at
    BEFORE UPDATE ON student_opening_balances
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE student_opening_balances IS 'Opening balances (arrears due or advance credits) carried over from legacy systems or past sessions.';
COMMENT ON COLUMN student_opening_balances.balance_type IS 'due = outstanding arrears owed by student; advance = credit balance owed to student.';
COMMENT ON COLUMN student_opening_balances.source_reference IS 'Legacy fee register reference, migration batch, or old system student ID.';


-- ============================================================================
-- 7. FEE MANAGEMENT & STRUCTURES
-- ============================================================================

-- Table 10: fee_structures
-- Named fee templates associated with an academic session (e.g. "Primary 2026-27").
-- (id, session_id) is UNIQUE to support composite foreign key enforcement.
CREATE TABLE IF NOT EXISTS fee_structures (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    session_id uuid NOT NULL REFERENCES academic_sessions(id) ON DELETE RESTRICT,
    description text,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_fee_structures_name_session UNIQUE (name, session_id),
    CONSTRAINT uq_fee_structures_id_session UNIQUE (id, session_id)
);

CREATE INDEX IF NOT EXISTS idx_fee_structures_session_id ON fee_structures(session_id);

DROP TRIGGER IF EXISTS trg_fee_structures_updated_at ON fee_structures;
CREATE TRIGGER trg_fee_structures_updated_at
    BEFORE UPDATE ON fee_structures
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE fee_structures IS 'Fee master plans per academic session. (id, session_id) is unique for composite FK validation.';


-- Table 11: fee_components
-- Itemized fee breakdown within a fee structure (tuition, transport, admission, exam).
-- Billing cycle: April=4, May=5 ... Dec=12, Jan=1, Feb=2, Mar=3.
-- COMPOSITE FK: (structure_id, session_id) references fee_structures(id, session_id)
-- ensuring component is tied to the structure's exact session.
CREATE TABLE IF NOT EXISTS fee_components (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    structure_id uuid NOT NULL,
    session_id uuid NOT NULL REFERENCES academic_sessions(id) ON DELETE RESTRICT,
    name text NOT NULL,
    component_type text NOT NULL CHECK (component_type IN ('monthly', 'one_time', 'annual')),
    amount numeric(12,2) NOT NULL CHECK (amount >= 0),
    applicable_months smallint[],
    sort_order integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_fee_components_structure_session
        FOREIGN KEY (structure_id, session_id)
        REFERENCES fee_structures(id, session_id)
        ON DELETE CASCADE,
    CONSTRAINT uq_fee_components_structure_name UNIQUE (structure_id, name),
    CONSTRAINT uq_fee_components_id_structure UNIQUE (id, structure_id),
    CONSTRAINT uq_fee_components_id_session UNIQUE (id, session_id),
    CONSTRAINT chk_fee_components_months CHECK (
        applicable_months IS NULL OR 
        applicable_months <@ ARRAY[1,2,3,4,5,6,7,8,9,10,11,12]::smallint[]
    ),
    CONSTRAINT chk_fee_components_months_type CHECK (
        component_type = 'monthly' OR 
        applicable_months IS NULL OR 
        array_length(applicable_months, 1) = 1
    )
);

CREATE INDEX IF NOT EXISTS idx_fee_components_structure_id ON fee_components(structure_id);
CREATE INDEX IF NOT EXISTS idx_fee_components_session_id ON fee_components(session_id);

COMMENT ON TABLE fee_components IS 'Components under a fee structure. applicable_months uses calendar numbers (4=Apr ... 3=Mar).';
COMMENT ON COLUMN fee_components.applicable_months IS 'Array of month numbers [4,5,6,7,8,9,10,11,12,1,2,3]. NULL for monthly means all 12 months.';


-- Table 12: student_fee_assignments
-- Assigns a student to a fee structure for a specific academic session.
-- COMPOSITE FK GUARANTEE: (structure_id, session_id) references fee_structures(id, session_id)
-- strictly preventing a student from being assigned a structure from another academic session.
CREATE TABLE IF NOT EXISTS student_fee_assignments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    structure_id uuid NOT NULL,
    session_id uuid NOT NULL,
    custom_discount numeric(12,2) DEFAULT 0 CHECK (custom_discount >= 0),
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_fee_assignments_structure_session
        FOREIGN KEY (structure_id, session_id)
        REFERENCES fee_structures(id, session_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_fee_assignments_student
        FOREIGN KEY (student_id)
        REFERENCES students(id)
        ON DELETE CASCADE,
    CONSTRAINT uq_student_fee_assignments_student_session UNIQUE (student_id, session_id),
    CONSTRAINT uq_fee_assignments_id_structure UNIQUE (id, structure_id)
);

CREATE INDEX IF NOT EXISTS idx_fee_assignments_student_session ON student_fee_assignments(student_id, session_id);
CREATE INDEX IF NOT EXISTS idx_fee_assignments_structure_id ON student_fee_assignments(structure_id);

DROP TRIGGER IF EXISTS trg_student_fee_assignments_updated_at ON student_fee_assignments;
CREATE TRIGGER trg_student_fee_assignments_updated_at
    BEFORE UPDATE ON student_fee_assignments
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE student_fee_assignments IS 'Assigns student to a fee structure. Guaranteed to match fee_structures.session_id.';


-- Table 13: student_fee_component_overrides
-- Allows student-specific overrides of individual fee components.
-- COMPOSITE FK GUARANTEE:
-- 1. (assignment_id, structure_id) references student_fee_assignments(id, structure_id)
-- 2. (component_id, structure_id) references fee_components(id, structure_id)
-- This guarantees that the overridden component belongs to the exact fee structure assigned to the student!
CREATE TABLE IF NOT EXISTS student_fee_component_overrides (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    assignment_id uuid NOT NULL,
    component_id uuid NOT NULL,
    structure_id uuid NOT NULL,
    override_amount numeric(12,2) NOT NULL CHECK (override_amount >= 0),
    reason text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_fee_overrides_assignment
        FOREIGN KEY (assignment_id, structure_id)
        REFERENCES student_fee_assignments(id, structure_id)
        ON DELETE CASCADE,
    CONSTRAINT fk_fee_overrides_component
        FOREIGN KEY (component_id, structure_id)
        REFERENCES fee_components(id, structure_id)
        ON DELETE RESTRICT,
    CONSTRAINT uq_fee_overrides_assignment_component UNIQUE (assignment_id, component_id)
);

CREATE INDEX IF NOT EXISTS idx_fee_overrides_assignment_id ON student_fee_component_overrides(assignment_id);
CREATE INDEX IF NOT EXISTS idx_fee_overrides_component_id ON student_fee_component_overrides(component_id);

DROP TRIGGER IF EXISTS trg_student_fee_component_overrides_updated_at ON student_fee_component_overrides;
CREATE TRIGGER trg_student_fee_component_overrides_updated_at
    BEFORE UPDATE ON student_fee_component_overrides
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE student_fee_component_overrides IS 'Per-student component overrides. Relational integrity guarantees component matches assignment structure.';


-- ============================================================================
-- 8. PAYMENTS, RECEIPTS & LEDGER ALLOCATION
-- ============================================================================

-- Table 14: fee_payments
-- Represents a financial transaction / receipt.
-- (id, session_id) is UNIQUE to enforce session consistency on allocations.
CREATE TABLE IF NOT EXISTS fee_payments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    receipt_number text NOT NULL UNIQUE,
    student_id uuid NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
    session_id uuid NOT NULL REFERENCES academic_sessions(id) ON DELETE RESTRICT,
    amount numeric(12,2) NOT NULL CHECK (amount > 0),
    payment_date date NOT NULL,
    payment_mode text NOT NULL CHECK (payment_mode IN ('cash', 'upi', 'bank_transfer', 'cheque', 'online', 'other')),
    transaction_reference text,
    received_by uuid REFERENCES profiles(user_id) ON DELETE SET NULL,
    notes text,
    status text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'cancelled', 'void')),
    cancelled_at timestamptz,
    cancelled_reason text,
    is_migrated boolean NOT NULL DEFAULT false,
    migration_source text,
    migration_notes text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_fee_payments_id_session UNIQUE (id, session_id)
);

CREATE INDEX IF NOT EXISTS idx_fee_payments_student_session ON fee_payments(student_id, session_id);
CREATE INDEX IF NOT EXISTS idx_fee_payments_payment_date ON fee_payments(payment_date);
CREATE INDEX IF NOT EXISTS idx_fee_payments_status ON fee_payments(status);
CREATE INDEX IF NOT EXISTS idx_fee_payments_is_migrated ON fee_payments(is_migrated) WHERE is_migrated = true;

DROP TRIGGER IF EXISTS trg_fee_payments_updated_at ON fee_payments;
CREATE TRIGGER trg_fee_payments_updated_at
    BEFORE UPDATE ON fee_payments
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE fee_payments IS 'Payment transactions. receipt_number is preserved for migrated records; migration metadata kept separate.';


-- Table 15: payment_allocations
-- The core financial ledger.
-- Maps a single payment across multiple components, months, old dues, or advance credits.
-- COMPOSITE FKs:
-- 1. (payment_id, session_id) references fee_payments(id, session_id)
-- 2. (component_id, session_id) references fee_components(id, session_id) (when component_id is not null)
-- ADVANCE HANDLING:
-- - Initial advance created as allocation_type = 'advance' (positive amount).
-- - Later advance consumption is recorded with allocation_type = 'advance_consumed' (negative contra amount)
--   linking via source_allocation_id to the original advance allocation.
-- - The consumed amount is simultaneously credited to the applicable fee component (positive amount).
--   This ensures zero double-counting, preserves exact payment totals, and requires zero fake payments!
CREATE TABLE IF NOT EXISTS payment_allocations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id uuid NOT NULL,
    session_id uuid NOT NULL,
    component_id uuid,
    source_allocation_id uuid REFERENCES payment_allocations(id) ON DELETE RESTRICT,
    for_month smallint CHECK (for_month IS NULL OR (for_month >= 1 AND for_month <= 12)),
    amount numeric(12,2) NOT NULL,
    allocation_type text NOT NULL DEFAULT 'fee' CHECK (
        allocation_type IN ('fee', 'old_dues', 'advance', 'advance_consumed', 'admission_fee', 'adjustment')
    ),
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_allocations_payment_session
        FOREIGN KEY (payment_id, session_id)
        REFERENCES fee_payments(id, session_id)
        ON DELETE CASCADE,
    CONSTRAINT fk_allocations_component_session
        FOREIGN KEY (component_id, session_id)
        REFERENCES fee_components(id, session_id)
        ON DELETE RESTRICT,
    CONSTRAINT chk_allocations_amount CHECK (
        (allocation_type = 'advance_consumed' AND amount < 0) OR
        (allocation_type <> 'advance_consumed' AND amount > 0)
    )
);

CREATE INDEX IF NOT EXISTS idx_payment_allocations_payment_id ON payment_allocations(payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_component_id ON payment_allocations(component_id);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_comp_month ON payment_allocations(component_id, for_month);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_type ON payment_allocations(allocation_type);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_source ON payment_allocations(source_allocation_id);

COMMENT ON TABLE payment_allocations IS 'Financial ledger distributing payments across components, months, old dues, or advance credits.';
COMMENT ON COLUMN payment_allocations.source_allocation_id IS 'Points to the original advance allocation when advance is consumed.';


-- ============================================================================
-- 9. PAYMENT ALLOCATION INTEGRITY TRIGGERS
-- ============================================================================

-- Trigger 1: Validate Total Allocation Does Not Exceed Payment Amount
-- Enforces: SUM(payment_allocations.amount) <= fee_payments.amount for any payment.
CREATE OR REPLACE FUNCTION validate_payment_allocation_amount()
RETURNS TRIGGER AS $$
DECLARE
    v_payment_amount numeric(12,2);
    v_total_allocated numeric(12,2);
    v_target_payment_id uuid;
BEGIN
    v_target_payment_id := COALESCE(NEW.payment_id, OLD.payment_id);

    SELECT amount INTO v_payment_amount
    FROM fee_payments
    WHERE id = v_target_payment_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Referenced fee_payment % does not exist.', v_target_payment_id;
    END IF;

    SELECT COALESCE(SUM(amount), 0) INTO v_total_allocated
    FROM payment_allocations
    WHERE payment_id = v_target_payment_id;

    IF v_total_allocated > v_payment_amount THEN
        RAISE EXCEPTION 'Total allocated amount (%) exceeds payment amount (%) for fee_payment %',
            v_total_allocated, v_payment_amount, v_target_payment_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_payment_allocation ON payment_allocations;
CREATE TRIGGER trg_validate_payment_allocation
    AFTER INSERT OR UPDATE OR DELETE ON payment_allocations
    FOR EACH ROW
    EXECUTE FUNCTION validate_payment_allocation_amount();


-- Trigger 2: Prevent Reducing Payment Amount Below Currently Allocated Sum
CREATE OR REPLACE FUNCTION validate_fee_payment_amount_reduction()
RETURNS TRIGGER AS $$
DECLARE
    v_total_allocated numeric(12,2);
BEGIN
    IF NEW.amount < OLD.amount THEN
        SELECT COALESCE(SUM(amount), 0) INTO v_total_allocated
        FROM payment_allocations
        WHERE payment_id = NEW.id;

        IF NEW.amount < v_total_allocated THEN
            RAISE EXCEPTION 'Cannot reduce fee_payment amount to % because % is already allocated in payment_allocations.',
                NEW.amount, v_total_allocated;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_payment_reduction ON fee_payments;
CREATE TRIGGER trg_validate_payment_reduction
    BEFORE UPDATE ON fee_payments
    FOR EACH ROW
    EXECUTE FUNCTION validate_fee_payment_amount_reduction();


-- Trigger 3: Verify Allocated Component Matches Student Assigned Fee Structure
-- Ensures that if a student has an assigned structure for the session,
-- the allocated component belongs to that student's assigned fee structure.
CREATE OR REPLACE FUNCTION validate_payment_allocation_student_component()
RETURNS TRIGGER AS $$
DECLARE
    v_student_id uuid;
    v_session_id uuid;
    v_component_structure_id uuid;
    v_assigned_structure_id uuid;
BEGIN
    IF NEW.component_id IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT student_id, session_id INTO v_student_id, v_session_id
    FROM fee_payments
    WHERE id = NEW.payment_id;

    SELECT structure_id INTO v_component_structure_id
    FROM fee_components
    WHERE id = NEW.component_id;

    SELECT structure_id INTO v_assigned_structure_id
    FROM student_fee_assignments
    WHERE student_id = v_student_id AND session_id = v_session_id;

    IF v_assigned_structure_id IS NOT NULL AND v_assigned_structure_id != v_component_structure_id THEN
        RAISE EXCEPTION 'Fee component % (structure %) does not match student assigned structure % for session %',
            NEW.component_id, v_component_structure_id, v_assigned_structure_id, v_session_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_payment_allocation_student_component ON payment_allocations;
CREATE TRIGGER trg_validate_payment_allocation_student_component
    BEFORE INSERT OR UPDATE ON payment_allocations
    FOR EACH ROW
    EXECUTE FUNCTION validate_payment_allocation_student_component();
