# JPID PUBLIC SCHOOL — Complete Database Architecture

> **Status:** DESIGN ONLY — No tables, migrations, RLS policies, or database objects have been created.
>
> **Database:** Supabase / PostgreSQL
>
> **Last Updated:** 2026-09-21 (v2 — finalized decisions)

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Entity Relationship Diagram](#2-entity-relationship-diagram)
3. [Authentication Architecture](#3-authentication-architecture)
4. [Academic Structure](#4-academic-structure)
5. [Student System](#5-student-system)
6. [Teacher System](#6-teacher-system)
7. [Admin System](#7-admin-system)
8. [Admission Enquiries](#8-admission-enquiries)
9. [Fee Management](#9-fee-management)
10. [Payments & Receipts](#10-payments--receipts)
11. [Storage Architecture](#11-storage-architecture)
12. [RLS Security Strategy](#12-rls-security-strategy)
13. [Data Integrity & Indexing](#13-data-integrity--indexing)
14. [Old Fee Data Migration Strategy](#14-old-fee-data-migration-strategy)
15. [Differences from Current Mock Structures](#15-differences-from-current-mock-structures)
16. [Future Extensibility](#16-future-extensibility)
17. [Complete Table Reference](#17-complete-table-reference)

---

## 1. Architecture Overview

The database is organized into these domains:

| Domain | Tables | Purpose |
|--------|--------|---------|
| **Auth & Profiles** | `profiles` | Links Supabase Auth to application roles |
| **Academic Structure** | `academic_sessions`, `classes`, `sections` | Session/class/section master data |
| **Students** | `students`, `student_enrollments` | Student identity and per-session enrollment |
| **Teachers** | `teachers` | Teacher profiles and metadata |
| **Admins** | (via `profiles` table) | Admin user identification |
| **Admissions** | `admission_enquiries` | Public admission enquiry tracking |
| **Fee Management** | `fee_structures`, `fee_components`, `student_fee_assignments`, `student_fee_component_overrides` | Fee configuration and per-student billing |
| **Payments & Receipts** | `fee_payments`, `payment_allocations` | Payment recording and ledger allocation |
| **Audit** | `activity_log` | Optional audit trail |

### Design Principles

- **Normalized relational design** — no unnecessary duplication.
- **UUIDs** for all primary keys (leveraging `gen_random_uuid()`).
- **Historical preservation** — enrollment and fee records are per-session; past data is never overwritten.
- **Soft deletes** — `is_active` flags where appropriate instead of hard deletes.
- **Timestamps** — `created_at` and `updated_at` on every table.
- **Server-side authority** — the backend secret key (service role) is the only Supabase client; the frontend never talks to Supabase directly.
- **Sensitive data encrypted at rest** — Aadhaar numbers are stored encrypted using `pgcrypto` and decrypted only by authorized server-side operations.
- **April → March billing cycle** — all monthly fee references use the Indian academic year (April=4 through March=3).

---

## 2. Entity Relationship Diagram

```
auth.users                          (Supabase-managed)
    │
    │  id (UUID)
    ▼
profiles                            (1:1 with auth.users)
    │  user_id → auth.users.id
    │  role: 'student' | 'teacher' | 'admin'
    │
    ├──────────────────┐────────────────────┐
    ▼                  ▼                    ▼
students           teachers             (admins — no
    │                                    separate table;
    │                                    role='admin' in
    │                                    profiles suffices)
    │
    │  user_id → profiles.user_id
    │
    ▼
student_enrollments
    │  student_id   → students.id
    │  session_id   → academic_sessions.id
    │  class_id     → classes.id
    │  section_id   → sections.id
    │
    ▼
academic_sessions ◄── classes ◄── sections
                      (class_id → classes.id)

students
    │
    ▼
student_fee_assignments
    │  student_id     → students.id
    │  structure_id   → fee_structures.id
    │  session_id     → academic_sessions.id
    │
    ▼
fee_structures
    │
    ▼
fee_components
    │  structure_id → fee_structures.id
    │
    ▼
student_fee_component_overrides    (optional per-student amount overrides)
    │  assignment_id → student_fee_assignments.id
    │  component_id  → fee_components.id
    │

students
    │
    ▼
fee_payments
    │  student_id → students.id
    │  session_id → academic_sessions.id
    │
    ▼
payment_allocations
    │  payment_id   → fee_payments.id
    │  component_id → fee_components.id
    │

admission_enquiries               (standalone — not linked to students
                                   until manually promoted by admin)
```

---

## 3. Authentication Architecture

### 3.1 How It Works

1. **Supabase Auth** handles user registration, login, password hashing, and JWT issuance via `auth.users`.
2. On signup/creation, a corresponding row is inserted into the `profiles` table that stores the application-level `role`.
3. Based on the role, the corresponding domain table (`students` or `teachers`) is populated by an admin.
4. The backend reads the JWT from the request, validates it, extracts `user_id`, and looks up the profile + role.

### 3.2 `profiles` Table

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Profile ID |
| `user_id` | `uuid` | UNIQUE, NOT NULL, FK → `auth.users(id)` ON DELETE CASCADE | Links to Supabase Auth |
| `role` | `text` | NOT NULL, CHECK (`role` IN ('student', 'teacher', 'admin')) | Application role |
| `display_name` | `text` | NOT NULL | Human-readable name for the user |
| `email` | `text` | | Optional contact email |
| `phone` | `text` | | Optional contact phone |
| `is_active` | `boolean` | NOT NULL, DEFAULT `true` | Whether the account is enabled |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |

**Indexes:**
- UNIQUE on `user_id`
- Index on `role`

### 3.3 Role Handling

| Role | Login Identifier | Profile Lookup |
|------|-----------------|----------------|
| `student` | Admission ID (e.g. `JPID20260125`) or email | `profiles` → `students` (via `user_id`) |
| `teacher` | Teacher ID or email | `profiles` → `teachers` (via `user_id`) |
| `admin` | Email or admin ID | `profiles` only (no additional domain table needed) |

### 3.4 Why No Separate `admins` Table?

Admins don't have domain-specific data (unlike students who have enrollment/fees, or teachers who have qualifications). The `profiles` table with `role = 'admin'` is sufficient. If admin-specific metadata is ever needed, an `admins` table can be added later without schema changes.

---

## 4. Academic Structure

### 4.1 `academic_sessions`

Represents an academic year (e.g. "2026–27"). All enrollment and fee records reference a session.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | |
| `name` | `text` | NOT NULL, UNIQUE | Display name, e.g. `"2026–27"` |
| `start_date` | `date` | NOT NULL | Session start (e.g. `2026-04-01`) |
| `end_date` | `date` | NOT NULL | Session end (e.g. `2027-03-31`) |
| `is_current` | `boolean` | NOT NULL, DEFAULT `false` | Exactly one session should be current |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |

**Constraint:** Only one row should have `is_current = true` at a time. This can be enforced via a partial unique index: `CREATE UNIQUE INDEX ON academic_sessions (is_current) WHERE is_current = true;`

### 4.2 `classes`

Master list of classes offered by the school.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | |
| `name` | `text` | NOT NULL, UNIQUE | e.g. `"Nursery"`, `"LKG"`, `"1"`, `"2"`, … `"12"` |
| `numeric_order` | `smallint` | NOT NULL, UNIQUE | For sorting: Nursery=0, LKG=1, UKG=2, 1=3, 2=4 … 12=14 |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |

**Notes:**
- Classes are master data; they don't change per session.
- The `name` is the display label. `numeric_order` is for sorting/filtering only.

### 4.3 `sections`

Sections within a class (e.g. A, B, C). Sections are class-specific.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | |
| `class_id` | `uuid` | NOT NULL, FK → `classes(id)` | Which class this section belongs to |
| `name` | `text` | NOT NULL | e.g. `"A"`, `"B"` |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |

**Unique constraint:** `(class_id, name)` — no duplicate section names per class.

---

## 5. Student System

### 5.1 `students`

The **identity** table for students. Contains permanent information that doesn't change across sessions.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Internal DB identity |
| `user_id` | `uuid` | UNIQUE, FK → `profiles(user_id)` ON DELETE SET NULL | Link to auth (nullable — student may exist before login is created) |
| `admission_number` | `integer` | NOT NULL, UNIQUE | School-assigned admission number (e.g. `125`) |
| `admission_id` | `text` | NOT NULL, UNIQUE | Human-readable ID (e.g. `"JPID20260125"`) |
| `full_name` | `text` | NOT NULL | Student's full name |
| `date_of_birth` | `date` | | Date of birth |
| `gender` | `text` | CHECK (`gender` IN ('Male', 'Female', 'Other')) | |
| `father_guardian_name` | `text` | | Father's or guardian's name |
| `mother_name` | `text` | | Mother's name |
| `contact_phone` | `text` | | Primary contact phone |
| `address` | `text` | | Residential address |
| `religion` | `text` | | |
| `caste` | `text` | | |
| `aadhaar_number_encrypted` | `bytea` | | **Encrypted at rest** using `pgcrypto`. See §8.2 Security. |
| `profile_photo_path` | `text` | | Storage path (not a public URL) |
| `date_of_admission` | `date` | | Date when the student was admitted |
| `is_active` | `boolean` | NOT NULL, DEFAULT `true` | Whether the student is currently enrolled |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |

**Why `user_id` is nullable:** A student record may be created by admin before the student has a login account. Once a login is created, `user_id` is linked.

**Key indexes:**
- UNIQUE on `admission_number`
- UNIQUE on `admission_id`
- UNIQUE on `user_id` (where NOT NULL)
- Index on `is_active`

### 5.2 `student_enrollments`

Tracks which class/section a student is in for each academic session. This is the key table that preserves **historical academic records**.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | |
| `student_id` | `uuid` | NOT NULL, FK → `students(id)` | |
| `session_id` | `uuid` | NOT NULL, FK → `academic_sessions(id)` | |
| `class_id` | `uuid` | NOT NULL, FK → `classes(id)` | |
| `section_id` | `uuid` | NOT NULL, FK → `sections(id)` | |
| `roll_number` | `integer` | | Roll number within the section |
| `enrollment_status` | `text` | NOT NULL, DEFAULT `'active'`, CHECK IN ('active', 'promoted', 'detained', 'transferred', 'withdrawn') | |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |

**Unique constraint:** `(student_id, session_id)` — a student can only be enrolled once per session.

**Design rationale:** Instead of storing `class`, `section`, and `roll_number` directly on the `students` table (which would overwrite history), enrollment is a separate table. To get a student's *current* class, query enrollments for the current session.

### 5.3 How the Frontend `StudentRecord` Maps

The current frontend `StudentRecord` type:

```typescript
interface StudentRecord {
  id: string;             // → students.id (or students.admission_id)
  admissionId: string;    // → students.admission_id
  admissionNumber: number; // → students.admission_number
  name: string;           // → students.full_name
  class: string;          // → classes.name (via student_enrollments → classes)
  section: string;        // → sections.name (via student_enrollments → sections)
  rollNumber: number;     // → student_enrollments.roll_number
  academicSession: string; // → academic_sessions.name (via student_enrollments)
  profilePhotoUrl: string | null; // → Supabase Storage signed URL from students.profile_photo_path
}
```

The API endpoint will JOIN `students` → `student_enrollments` → `academic_sessions` / `classes` / `sections` to construct this response.

---

## 6. Teacher System

### 6.1 `teachers`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | |
| `user_id` | `uuid` | UNIQUE, FK → `profiles(user_id)` ON DELETE SET NULL | Link to auth (nullable — teacher may exist before login is created) |
| `name` | `text` | NOT NULL | Full name |
| `designation` | `text` | NOT NULL | e.g. `"Senior Teacher"`, `"Computer Teacher"` |
| `qualification` | `text` | NOT NULL | e.g. `"M.A. (Hindi), B.Ed."` |
| `subject` | `text` | NOT NULL | Primary subject |
| `contact_email` | `text` | | Admin-controlled visibility |
| `contact_phone` | `text` | | Admin-controlled visibility |
| `photo_path` | `text` | | Storage path |
| `joined_year` | `smallint` | | Year of joining |
| `bio` | `text` | | Short biography |
| `is_active` | `boolean` | NOT NULL, DEFAULT `true` | |
| `sort_order` | `integer` | NOT NULL, DEFAULT `0` | Display ordering |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |

**Key indexes:**
- UNIQUE on `user_id` (where NOT NULL)
- Index on `is_active`
- Index on `sort_order`

### 6.2 Frontend `Teacher` Type Mapping

```typescript
interface Teacher {
  id: string;           // → teachers.id
  name: string;         // → teachers.name
  designation: string;  // → teachers.designation
  qualification: string; // → teachers.qualification
  subject: string;      // → teachers.subject
  contactEmail?: string; // → teachers.contact_email
  contactPhone?: string; // → teachers.contact_phone
  photoUrl: string | null; // → Signed URL from teachers.photo_path
  joinedYear?: number;  // → teachers.joined_year
  bio?: string;         // → teachers.bio
  isActive: boolean;    // → teachers.is_active
  sortOrder: number;    // → teachers.sort_order
  createdAt: string;    // → teachers.created_at
  updatedAt: string;    // → teachers.updated_at
}
```

### 6.3 Future: Teacher-Class-Subject Relationships

Not needed for the current website, but if class/subject assignments are required later, a `teacher_assignments` junction table can be added:

```
teacher_assignments (teacher_id, session_id, class_id, section_id, subject)
```

This does not need to exist now.

---

## 7. Admin System

Admins are identified by `profiles.role = 'admin'`. No separate `admins` table is needed because:

- Admins don't have domain-specific structured data like students (enrollment, fees) or teachers (qualifications, subjects).
- The `profiles` table already stores `display_name`, `email`, `phone`, and `is_active`.
- If admin-specific metadata is needed in the future (e.g., admin permissions/levels), an `admins` table can be added without changing existing schema.

---

## 8. Admission Enquiries

### 8.1 `admission_enquiries`

This is a **standalone** table. Admission enquiries are public submissions that are NOT linked to `students` or `auth.users` until an admin manually promotes an enquiry to an admitted student.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Internal DB identity |
| `enquiry_id` | `text` | NOT NULL, UNIQUE | Human-readable ID (`"ADM-2026-0001"`) |
| `student_name` | `text` | NOT NULL | |
| `date_of_birth` | `date` | NOT NULL | |
| `gender` | `text` | NOT NULL, CHECK IN ('Male', 'Female', 'Other') | |
| `class_applying_for` | `text` | NOT NULL | Free text (e.g. `"Class 5"`) — not FK to classes since these are pre-admission |
| `father_guardian_name` | `text` | NOT NULL | |
| `mother_name` | `text` | NOT NULL | |
| `mobile_number` | `text` | NOT NULL | |
| `address` | `text` | NOT NULL | |
| `religion` | `text` | NOT NULL | |
| `caste` | `text` | DEFAULT `''` | Optional |
| `aadhaar_number_encrypted` | `bytea` | NOT NULL | **Encrypted at rest** using `pgcrypto`. See §8.2 Security. |
| `status` | `text` | NOT NULL, DEFAULT `'New'`, CHECK IN ('New', 'Contacted', 'Under Review', 'Admitted', 'Rejected', 'Closed') | |
| `admin_notes` | `text` | | Internal admin notes (not exposed to public) |
| `promoted_student_id` | `uuid` | FK → `students(id)` | Set when enquiry is promoted to an admitted student |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |

**Key indexes:**
- UNIQUE on `enquiry_id`
- Index on `status`
- Index on `created_at DESC`

### 8.2 Security: Aadhaar Handling (FINALIZED)

Aadhaar numbers are sensitive PII (Personally Identifiable Information) under Indian law.

**Decision:** Aadhaar is **encrypted at rest** from day one using PostgreSQL `pgcrypto`.

**Implementation approach:**
1. **Column type:** `aadhaar_number_encrypted bytea` — stores the AES-256 encrypted value.
2. **Encryption:** `pgp_sym_encrypt(aadhaar_plaintext, server_encryption_key)` — the encryption key is a server-side secret stored in environment variables, NOT in the database.
3. **Decryption:** `pgp_sym_decrypt(aadhaar_number_encrypted, server_encryption_key)` — performed ONLY by authorized backend operations.
4. **List APIs** never decrypt or return Aadhaar. The backend stores the **last 4 digits as a separate non-sensitive column** (`aadhaar_last4 char(4)`) for display masking (`•••• •••• 1234`) without decryption.
5. **Detail APIs** return masked Aadhaar by default. Full decrypted Aadhaar is returned only for admin requests with explicit intent.
6. **RLS policies** will prevent students/teachers from reading `admission_enquiries` at all.
7. **The encryption key** must be added to `backend/.env` as `AADHAAR_ENCRYPTION_KEY` (to be generated before table creation).

**Additional columns for Aadhaar masking (on both `students` and `admission_enquiries`):**

| Column | Type | Description |
|--------|------|-------------|
| `aadhaar_last4` | `char(4)` | Last 4 digits stored in plaintext for masking display |

### 8.3 API Contract Preservation

The existing admission API contract is fully preserved:

| Current field | Database column | Notes |
|---------------|----------------|-------|
| `id` | `id` | Changes from `"enq-001"` to UUID |
| `enquiry_id` | `enquiry_id` | Same format: `"ADM-2026-XXXX"` |
| `student_name` | `student_name` | Same |
| `date_of_birth` | `date_of_birth` | Same |
| `gender` | `gender` | Same |
| `class_applying_for` | `class_applying_for` | Same |
| `father_guardian_name` | `father_guardian_name` | Same |
| `mother_name` | `mother_name` | Same |
| `mobile_number` | `mobile_number` | Same |
| `address` | `address` | Same |
| `religion` | `religion` | Same |
| `caste` | `caste` | Same |
| `aadhaar_number` | `aadhaar_number_encrypted` + `aadhaar_last4` | Encrypted at rest; API returns masked value via `aadhaar_last4` |
| `status` | `status` | Same enum values |
| `created_at` | `created_at` | Same |
| `updated_at` | `updated_at` | Same |

---

## 9. Fee Management

### 9.1 Overview

The fee system is a **ledger-based architecture**. A single payment can cover multiple months, old dues, admission fee, and advance — so the relationship is:

```
fee_structures
    │
    ▼
fee_components          (what makes up a fee: tuition, admission, transport, etc.)
    │
    ▼
student_fee_assignments (which structure a student is on, for which session)
    │
    ▼
fee_payments            (a payment transaction)
    │
    ▼
payment_allocations     (how a payment is distributed across components/months)
```

### 9.2 `fee_structures`

A fee structure is a named fee plan (e.g. "Standard Monthly Fee - Class 1-5", "Senior Classes Fee").

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | |
| `name` | `text` | NOT NULL | e.g. `"Standard Fee - Class 1-5 (2026-27)"` |
| `session_id` | `uuid` | NOT NULL, FK → `academic_sessions(id)` | Which session this structure applies to |
| `description` | `text` | | Optional description |
| `is_active` | `boolean` | NOT NULL, DEFAULT `true` | |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |

**Unique constraint:** `(name, session_id)` — no duplicate structure names within a session.

### 9.3 `fee_components`

Individual fee items that make up a structure.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | |
| `structure_id` | `uuid` | NOT NULL, FK → `fee_structures(id)` ON DELETE CASCADE | |
| `name` | `text` | NOT NULL | e.g. `"Monthly Tuition"`, `"Admission Fee"`, `"Computer Fee"`, `"Transport Fee"` |
| `component_type` | `text` | NOT NULL, CHECK IN ('monthly', 'one_time', 'annual') | Billing frequency |
| `amount` | `numeric(12,2)` | NOT NULL, CHECK (`amount` >= 0) | **Default** amount for this component (can be overridden per-student) |
| `applicable_months` | `smallint[]` | | For `monthly` type: which months apply. Uses calendar numbering (4=Apr, 5=May, …, 12=Dec, 1=Jan, 2=Feb, 3=Mar). NULL = all 12 months (April–March). |
| `sort_order` | `integer` | NOT NULL, DEFAULT `0` | Display ordering |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |

**Unique constraint:** `(structure_id, name)` — no duplicate component names within a structure.

**`component_type` explanation:**
- `monthly` — Charged every month (e.g. tuition, transport). `applicable_months` can restrict which months.
- `one_time` — Charged once (e.g. admission fee, registration fee).
- `annual` — Charged once per year (e.g. annual exam fee, development fund).

**Billing cycle:** The school's academic/fee year runs **April → March**. Month numbers use standard calendar values: April=4, May=5, June=6, July=7, August=8, September=9, October=10, November=11, December=12, January=1, February=2, March=3.

### 9.4 `student_fee_assignments`

Links a student to a fee structure for a given session. This allows:
- Different students to have different fee structures (e.g. scholarship students, sibling discount).
- A student to have one fee structure per session.
- Historical tracking: past session assignments remain intact.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | |
| `student_id` | `uuid` | NOT NULL, FK → `students(id)` | |
| `structure_id` | `uuid` | NOT NULL, FK → `fee_structures(id)` | |
| `session_id` | `uuid` | NOT NULL, FK → `academic_sessions(id)` | |
| `custom_discount` | `numeric(12,2)` | DEFAULT `0` | Per-student monthly discount (if any) |
| `notes` | `text` | | Admin notes (e.g. "Scholarship recipient") |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |

**Unique constraint:** `(student_id, session_id)` — one fee assignment per student per session.

### 9.5 `student_fee_component_overrides` (NEW)

Allows **per-student overrides** of individual fee component amounts without duplicating the entire fee structure.

A class may have a default fee structure where tuition is ₹1,500/month, but a specific student on scholarship pays ₹1,000/month. Instead of creating a separate fee structure for that one student, an override row is inserted here.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | |
| `assignment_id` | `uuid` | NOT NULL, FK → `student_fee_assignments(id)` ON DELETE CASCADE | Which student-session assignment |
| `component_id` | `uuid` | NOT NULL, FK → `fee_components(id)` | Which component is overridden |
| `override_amount` | `numeric(12,2)` | NOT NULL, CHECK (`override_amount` >= 0) | The student-specific amount (replaces `fee_components.amount`) |
| `reason` | `text` | | Why this student has a different amount (e.g. "Sibling discount", "Transport Route B") |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |

**Unique constraint:** `(assignment_id, component_id)` — one override per component per student-session.

**How it works:**
- If a student has NO override for a component → use `fee_components.amount`.
- If a student HAS an override → use `student_fee_component_overrides.override_amount` instead.
- This supports variable transport fees, individual scholarships, sibling discounts, etc.
- The `custom_discount` on `student_fee_assignments` remains for flat monthly discounts that apply across all components.

### 9.6 How Fee Calculation Works

To calculate what a student owes for a given session:

1. Look up `student_fee_assignments` for the student + session → get `structure_id` and `assignment_id`.
2. Look up `fee_components` for that structure.
3. For each component, check `student_fee_component_overrides` for this `assignment_id` + `component_id`. If an override exists, use `override_amount`; otherwise use `fee_components.amount`.
4. For `monthly` components: effective amount × number of applicable months (April–March).
5. For `one_time` / `annual` components: effective amount × 1.
6. Subtract `custom_discount` × applicable months (if set).
7. Sum = total due for the session.
8. Subtract total allocated payments (from `payment_allocations` WHERE `fee_payments.status = 'completed'`) = outstanding balance.

---

## 10. Payments & Receipts

### 10.1 `fee_payments`

Each row represents **one payment transaction** (a single deposit made by a student/guardian).

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | |
| `receipt_number` | `text` | NOT NULL, UNIQUE | Human-readable receipt number. For new payments: e.g. `"REC-2026-0001"`. For migrated data: **preserves the original historical receipt number** from the old system. |
| `student_id` | `uuid` | NOT NULL, FK → `students(id)` | |
| `session_id` | `uuid` | NOT NULL, FK → `academic_sessions(id)` | Which session this payment is for |
| `amount` | `numeric(12,2)` | NOT NULL, CHECK (`amount` > 0) | Total amount paid in this transaction |
| `payment_date` | `date` | NOT NULL | Date the payment was made |
| `payment_mode` | `text` | NOT NULL, CHECK IN ('cash', 'upi', 'bank_transfer', 'cheque', 'online', 'other') | |
| `transaction_reference` | `text` | | UPI reference / cheque number / bank ref |
| `received_by` | `uuid` | FK → `profiles(user_id)` | Admin who recorded the payment |
| `notes` | `text` | | Optional remarks |
| `status` | `text` | NOT NULL, DEFAULT `'completed'`, CHECK IN ('completed', 'cancelled', 'void') | |
| `cancelled_at` | `timestamptz` | | When/if the payment was cancelled |
| `cancelled_reason` | `text` | | Why it was cancelled |
| `is_migrated` | `boolean` | NOT NULL, DEFAULT `false` | `true` if this record was imported from the old system |
| `migration_source` | `text` | | Identifies the source system or migration batch (e.g. `"legacy-fee-system-2025"`, `"manual-import-batch-1"`) |
| `migration_notes` | `text` | | Any migration-specific context about this payment |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |

**Key indexes:**
- UNIQUE on `receipt_number`
- Index on `(student_id, session_id)`
- Index on `payment_date`
- Index on `status`

### 10.2 `payment_allocations`

This is the **ledger** — how each payment is distributed across fee components and months.

One payment may have multiple allocation rows. For example:

> Student pays ₹3,000. This covers:
> - ₹800 → Monthly Tuition (April)
> - ₹800 → Monthly Tuition (May)
> - ₹200 → Computer Fee (April)
> - ₹200 → Computer Fee (May)
> - ₹500 → Admission Fee (one-time)
> - ₹500 → Advance (unallocated)

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | |
| `payment_id` | `uuid` | NOT NULL, FK → `fee_payments(id)` ON DELETE CASCADE | |
| `component_id` | `uuid` | FK → `fee_components(id)` | Which fee component this allocation covers. NULL for advance/unallocated. |
| `for_month` | `smallint` | CHECK (`for_month` BETWEEN 1 AND 12) | Which month this allocation covers. Uses calendar numbering: **4=Apr, 5=May, …, 12=Dec, 1=Jan, 2=Feb, 3=Mar** (April→March academic year). NULL for one-time/annual/advance. |
| `amount` | `numeric(12,2)` | NOT NULL, CHECK (`amount` > 0) | Amount allocated |
| `allocation_type` | `text` | NOT NULL, DEFAULT `'fee'`, CHECK IN ('fee', 'old_dues', 'advance', 'admission_fee', 'adjustment') | What kind of allocation this is |
| `notes` | `text` | | |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | |

**Key indexes:**
- Index on `payment_id`
- Index on `component_id`
- Index on `(component_id, for_month)` for balance lookups

### 10.3 Payment Flow Example

**Scenario:** Student pays ₹5,000 covering April + May tuition (₹1,500/mo) + old dues (₹2,000).

```
fee_payments
┌─────────────────────────────────────────────┐
│ id: abc-123                                 │
│ receipt_number: REC-2026-0042               │
│ student_id: stu-456                         │
│ amount: 5000.00                             │
│ payment_mode: cash                          │
│ payment_date: 2026-04-15                    │
│ status: completed                           │
└─────────────────────────────────────────────┘

payment_allocations
┌────────────┬──────────────────┬───────────┬──────────┬──────────────────┐
│ payment_id │ component_id     │ for_month │ amount   │ allocation_type  │
├────────────┼──────────────────┼───────────┼──────────┼──────────────────┤
│ abc-123    │ tuition-comp-id  │ 4 (Apr)   │ 1500.00  │ fee              │
│ abc-123    │ tuition-comp-id  │ 5 (May)   │ 1500.00  │ fee              │
│ abc-123    │ NULL             │ NULL      │ 2000.00  │ old_dues         │
└────────────┴──────────────────┴───────────┴──────────┴──────────────────┘

Sum of allocations (5000) = payment amount (5000) ✓
```

### 10.4 Balance Calculation

To determine a student's outstanding balance for a session:

1. **Total due** = Sum of all applicable fee components from the student's assigned fee structure.
2. **Total paid** = Sum of `payment_allocations.amount` WHERE `allocation_type = 'fee'` for the student's payments in that session.
3. **Old dues paid** = Sum of allocations WHERE `allocation_type = 'old_dues'`.
4. **Advance balance** = Sum of allocations WHERE `allocation_type = 'advance'` (not yet applied to future months).
5. **Outstanding** = Total due - Total paid.

### 10.5 Receipts

Receipts are **not a separate table**. Each `fee_payments` row IS a receipt (identified by `receipt_number`). The receipt view joins:

```
fee_payments
  + student info (name, class, admission_id)
  + payment_allocations (itemized breakdown)
```

**PDF Receipts:** Generated on-demand by the backend. If pre-generated PDFs need to be stored, they go to Supabase Storage under `receipts/{student_id}/{receipt_number}.pdf`. A `receipt_pdf_path` column can be added to `fee_payments` later if needed.

### 10.6 Advance Payments

When a student pays more than what's currently due:

1. Allocate the exact amount due to fee components.
2. Allocate the remaining amount as `allocation_type = 'advance'`.
3. When the next month's fee is due, the admin can create a new payment that "consumes" the advance by adjusting the allocation.

### 10.7 Cancelled/Void Payments

When a payment is cancelled:

1. Set `fee_payments.status = 'cancelled'`.
2. Set `cancelled_at` and `cancelled_reason`.
3. The `payment_allocations` rows remain for audit purposes but are excluded from balance calculations (filter by `fee_payments.status = 'completed'`).

---

## 11. Storage Architecture

### 11.1 Bucket Design

| Bucket Name | Access | Purpose |
|-------------|--------|---------|
| `student-photos` | **Private** | Student profile photos |
| `teacher-photos` | **Private** | Teacher profile photos |
| `documents` | **Private** | Future document uploads |

### 11.2 Path Conventions

```
student-photos/
  {student_id}/
    profile.jpg           ← Current profile photo
    profile_{timestamp}.jpg ← Historical (if versioning is needed)

teacher-photos/
  {teacher_id}/
    profile.jpg

documents/
  receipts/
    {student_id}/
      {receipt_number}.pdf
  admissions/
    {enquiry_id}/
      {document_name}.pdf
```

### 11.3 Access Model

- All buckets are **private by default**.
- The backend generates **signed URLs** (time-limited) when serving photo URLs to the frontend.
- Students can only get signed URLs for their own photos.
- Teachers can only get signed URLs for their own photos.
- Admins can get signed URLs for any photos.
- The frontend never talks to Supabase Storage directly.

### 11.4 Database References

- `students.profile_photo_path` stores the **storage path** (e.g. `"student-photos/{id}/profile.jpg"`), NOT a URL.
- `teachers.photo_path` stores the **storage path**.
- The API layer generates signed URLs at response time.

---

## 12. RLS Security Strategy

> **Note:** RLS policies will NOT be created yet. This documents the intended policy model.

### 12.1 General Approach

Since the backend uses the **service_role key** (which bypasses RLS by default), RLS serves as a **defense-in-depth** measure. Even if a future mistake exposes the anon key or if direct client access is added, RLS prevents unauthorized access.

### 12.2 Intended Policies

#### `profiles`
| Role | Access |
|------|--------|
| Owner | SELECT own row |
| Admin | SELECT, UPDATE all rows |
| Service role | Full access |

#### `students`
| Role | Access |
|------|--------|
| Student | SELECT own row only (where `user_id = auth.uid()`) |
| Admin | SELECT, INSERT, UPDATE, DELETE |
| Teacher | SELECT (limited columns — no Aadhaar, no address) |
| Service role | Full access |

#### `student_enrollments`
| Role | Access |
|------|--------|
| Student | SELECT own enrollments only (JOIN through student → user_id) |
| Admin | Full CRUD |
| Service role | Full access |

#### `teachers`
| Role | Access |
|------|--------|
| Public | SELECT active teachers only (limited columns: name, designation, qualification, subject, photo_path, bio) |
| Teacher (owner) | SELECT own row |
| Admin | Full CRUD |
| Service role | Full access |

#### `admission_enquiries`
| Role | Access |
|------|--------|
| Public | INSERT only (submit enquiry) |
| Student | No access |
| Teacher | No access |
| Admin | Full CRUD |
| Service role | Full access |

**Aadhaar protection:** Even for admin SELECT, the application layer masks Aadhaar in list views. RLS alone cannot mask individual columns — this is an application-level concern.

#### `fee_payments` & `payment_allocations`
| Role | Access |
|------|--------|
| Student | SELECT own payments only |
| Admin | Full CRUD |
| Service role | Full access |

#### `fee_structures` & `fee_components`
| Role | Access |
|------|--------|
| Student | SELECT only (to understand their fee breakdown) |
| Admin | Full CRUD |
| Service role | Full access |

#### `student_fee_assignments`
| Role | Access |
|------|--------|
| Student | SELECT own assignment only |
| Admin | Full CRUD |
| Service role | Full access |

#### `academic_sessions`, `classes`, `sections`
| Role | Access |
|------|--------|
| All authenticated | SELECT (read-only reference data) |
| Admin | Full CRUD |
| Service role | Full access |

---

## 13. Data Integrity & Indexing

### 13.1 Summary of Constraints

| Table | Primary Key | Unique Constraints | Foreign Keys |
|-------|------------|-------------------|--------------|
| `profiles` | `id` (uuid) | `user_id` | `user_id → auth.users(id)` |
| `academic_sessions` | `id` (uuid) | `name`; partial unique on `is_current WHERE true` | — |
| `classes` | `id` (uuid) | `name`; `numeric_order` | — |
| `sections` | `id` (uuid) | `(class_id, name)` | `class_id → classes(id)` |
| `students` | `id` (uuid) | `admission_number`; `admission_id`; `user_id` | `user_id → profiles(user_id)` |
| `student_enrollments` | `id` (uuid) | `(student_id, session_id)` | `student_id → students(id)`, `session_id → academic_sessions(id)`, `class_id → classes(id)`, `section_id → sections(id)` |
| `teachers` | `id` (uuid) | `user_id` | `user_id → profiles(user_id)` |
| `admission_enquiries` | `id` (uuid) | `enquiry_id` | `promoted_student_id → students(id)` |
| `fee_structures` | `id` (uuid) | `(name, session_id)` | `session_id → academic_sessions(id)` |
| `fee_components` | `id` (uuid) | `(structure_id, name)` | `structure_id → fee_structures(id)` |
| `student_fee_assignments` | `id` (uuid) | `(student_id, session_id)` | `student_id → students(id)`, `structure_id → fee_structures(id)`, `session_id → academic_sessions(id)` |
| `student_fee_component_overrides` | `id` (uuid) | `(assignment_id, component_id)` | `assignment_id → student_fee_assignments(id)`, `component_id → fee_components(id)` |
| `fee_payments` | `id` (uuid) | `receipt_number` | `student_id → students(id)`, `session_id → academic_sessions(id)`, `received_by → profiles(user_id)` |
| `payment_allocations` | `id` (uuid) | — | `payment_id → fee_payments(id)`, `component_id → fee_components(id)` |

### 13.2 Cascading Behavior

| FK Relationship | ON DELETE |
|----------------|-----------|
| `profiles.user_id → auth.users(id)` | CASCADE (delete profile when auth user deleted) |
| `students.user_id → profiles(user_id)` | SET NULL (preserve student record if login deleted) |
| `teachers.user_id → profiles(user_id)` | SET NULL (preserve teacher record if login deleted) |
| `student_enrollments → students` | CASCADE |
| `student_enrollments → academic_sessions/classes/sections` | RESTRICT (prevent deleting session/class with enrollments) |
| `fee_components → fee_structures` | CASCADE (delete components when structure deleted) |
| `payment_allocations → fee_payments` | CASCADE |
| `payment_allocations → fee_components` | RESTRICT (prevent deleting a component that has payments) |
| `student_fee_assignments → students` | CASCADE |
| `student_fee_component_overrides → student_fee_assignments` | CASCADE (delete overrides when assignment deleted) |
| `student_fee_component_overrides → fee_components` | RESTRICT (prevent deleting a component that has overrides) |
| `fee_payments → students` | RESTRICT (prevent deleting a student with payment history) |

### 13.3 Key Indexes (Beyond PKs and Unique Constraints)

| Table | Index | Purpose |
|-------|-------|---------|
| `profiles` | `role` | Filter users by role |
| `students` | `is_active` | Filter active/inactive students |
| `students` | `full_name` | Search by name |
| `student_enrollments` | `(session_id, class_id)` | Class roster queries |
| `teachers` | `(is_active, sort_order)` | Active teacher list sorted |
| `admission_enquiries` | `status` | Filter by status |
| `admission_enquiries` | `created_at DESC` | Chronological listing |
| `fee_payments` | `(student_id, session_id)` | Student payment history |
| `fee_payments` | `payment_date` | Date range queries |
| `payment_allocations` | `(component_id, for_month)` | Balance calculation |

### 13.4 Timestamps

Every table has:
- `created_at timestamptz NOT NULL DEFAULT now()` — set once on insert.
- `updated_at timestamptz NOT NULL DEFAULT now()` — updated via a trigger: `CREATE TRIGGER set_updated_at BEFORE UPDATE ON {table} FOR EACH ROW EXECUTE FUNCTION moddatetime(updated_at);` (using the `moddatetime` extension, or a custom function).

---

## 14. Old Fee Data Migration Strategy

> **⚠️ MIGRATION STATUS: PENDING**
>
> The exact source-to-target field mapping CANNOT be finalized until the old fee data/export is inspected.
> The schema is designed to be flexible enough to accommodate migration once the old data format is known.

### 14.1 Challenge

The old fee system contains real historical data including:
- Student identities (old student IDs / admission numbers)
- Outstanding amounts (unpaid fees from prior sessions)
- Historical payments (dates, amounts, modes)
- Advance amounts
- Admission/composite fees
- Receipt information

### 14.2 What Is Needed Before Migration Can Be Designed

The following information/file must be provided from the old fee system:

| # | Requirement | Why It Matters |
|---|------------|----------------|
| 1 | **Export file or database dump** of the old fee data (spreadsheet, CSV, SQL dump, or screenshots of the old system) | Determines available fields, data types, and completeness |
| 2 | **Student identifier format** used in the old system (admission number, name, roll number, etc.) | Required to map old students → new `students` table |
| 3 | **Fee structure** from the old system (what fee components existed, amounts per class) | Required to create historical `fee_structures` and `fee_components` |
| 4 | **Payment record format** (what fields are stored per payment: date, amount, receipt number, mode, etc.) | Determines how to populate `fee_payments` and `payment_allocations` |
| 5 | **Receipt number format** from the old system | Needed to preserve original receipt numbers in `fee_payments.receipt_number` |
| 6 | **Academic session labels** used historically (e.g. "2024-25", "2025-26") | Required to create `academic_sessions` rows for historical data |
| 7 | **Outstanding dues / advance balances** per student (current state) | Required to set correct opening balances |
| 8 | **Whether per-component breakdowns exist** in old payment records, or only lump-sum totals | Determines how detailed `payment_allocations` can be |

### 14.3 Migration Approach (General — PENDING exact field mapping)

#### Step 1: Map Old Students to New Records

- Use `admission_number` or `admission_id` as the mapping key.
- If a student already exists in the new system, link by `admission_number`.
- If a student only exists in the old system, create a new `students` row and populate from old data.
- **⚠️ PENDING:** Exact mapping from old student identifier → `students.admission_number` / `students.admission_id`.

#### Step 2: Create Historical Academic Sessions

- Create `academic_sessions` rows for each past session in the old data (e.g. "2024–25", "2025–26").
- These are NOT set as `is_current`.
- **⚠️ PENDING:** List of historical session names/dates from old system.

#### Step 3: Import Fee Structures

- Create `fee_structures` for past sessions based on the old fee configuration.
- Create corresponding `fee_components`.
- Assign students to structures via `student_fee_assignments`.
- **⚠️ PENDING:** Old fee component names, types, and amounts per class.

#### Step 4: Import Payments (FINALIZED: Preserve Original Receipt Numbers)

- For each historical payment, create a `fee_payments` row with `is_migrated = true`.
- **`receipt_number` preserves the original historical receipt number** from the old system.
- `migration_source` identifies which system/batch the data came from (e.g. `"legacy-fee-system-2025"`).
- `migration_notes` captures any per-record context needed.
- If a receipt number collision occurs (old number conflicts with a new-system number), it will be resolved case-by-case — but the default is to keep the original.
- Create `payment_allocations` based on whatever breakdown data is available from the old system.
- **⚠️ PENDING:** Exact payment fields available in old data.

#### Step 5: Handle Outstanding Dues / Opening Balances (FINALIZED)

Outstanding dues and opening credits from the old system are captured in `student_opening_balances`:
- For each student with pending dues from the legacy system: create a `student_opening_balances` row with `balance_type = 'due'`, `amount = pending_amount`, `source_reference = 'legacy-fee-system'`.
- For each student with unconsumed advance from the legacy system: create a row with `balance_type = 'advance'`.
- When payments are made towards these old dues, `payment_allocations` records `allocation_type = 'old_dues'` to reduce the balance.
- **This guarantees old pending amounts are never misrepresented as fake payments.**

#### Step 6: Validation

- After migration, verify that the sum of all payment allocations matches expected payment amounts.
- Verify outstanding balances match old system records.
- Run reconciliation queries comparing old and new totals.

### 14.4 Migration-Support Columns

These columns exist specifically for migration:

| Table | Column | Purpose |
|-------|--------|---------|
| `fee_payments` | `is_migrated` | Flag old data (`true` for imported records) |
| `fee_payments` | `receipt_number` | **Preserves the original historical receipt number** |
| `fee_payments` | `migration_source` | Identifies source system or migration batch |
| `fee_payments` | `migration_notes` | Per-record migration context |

### 14.5 Data Preservation Guarantee

- No old payment data is lost — every historical payment becomes a `fee_payments` + `payment_allocations` record.
- **Original receipt numbers are preserved** in `fee_payments.receipt_number`.
- Old student identities are preserved via `admission_number` and `admission_id`.
- Old session information is preserved via `academic_sessions`.
- If the old system doesn't have detailed per-component breakdowns, allocations can be created with a single `allocation_type = 'old_dues'` entry for the total amount.

### 14.6 Source-to-Target Field Mapping

> **⚠️ STATUS: PENDING** — Cannot be completed until old fee data export is inspected.

| Old System Field | New System Target | Status |
|-----------------|-------------------|--------|
| Student ID / Name | `students.admission_number` or `students.admission_id` | ⚠️ PENDING |
| Fee amount | `fee_components.amount` | ⚠️ PENDING |
| Payment amount | `fee_payments.amount` | ⚠️ PENDING |
| Payment date | `fee_payments.payment_date` | ⚠️ PENDING |
| Receipt number | `fee_payments.receipt_number` (preserved as-is) | ✅ DECIDED |
| Payment mode | `fee_payments.payment_mode` | ⚠️ PENDING |
| Month paid for | `payment_allocations.for_month` | ⚠️ PENDING |
| Outstanding balance | Derived or carry-forward entry | ⚠️ PENDING |
| Academic session | `academic_sessions.name` | ⚠️ PENDING |

---

## 15. Differences from Current Mock Structures

| Area | Current Mock | Database Design | Reason |
|------|-------------|----------------|--------|
| Student `class`/`section` | Stored directly on `StudentRecord` | Stored via `student_enrollments` junction table | Preserves historical class/section per session |
| Student `id` | String like `"STU001"` | UUID | Database-generated, globally unique |
| Student `admissionId` | Frontend-generated format | `students.admission_id` remains same format | Preserved |
| Teacher `id` | String like `"TCH001"` | UUID | Database-generated |
| Teacher `photoUrl` | Direct URL or `null` | `photo_path` (storage path) → signed URL in API | Security: photos are private |
| Admission `id` | `"enq-001"` / `"enq-{timestamp}"` | UUID | Database-generated |
| Auth | Frontend mock with hardcoded demo accounts | Supabase Auth + `profiles` table | Real authentication |
| Fee system | Doesn't exist yet | Full ledger-based architecture | New feature |

---

## 16. Future Extensibility

The schema is designed to accommodate these future features **without structural changes**:

| Feature | How It Fits |
|---------|------------|
| **Attendance tracking** | New `attendance` table referencing `student_enrollments` |
| **Exam results** | New `exams` + `exam_results` tables referencing `student_enrollments` |
| **Homework/assignments** | New tables referencing `classes`/`sections` + `teachers` |
| **Notices/announcements** | New `notices` table with audience targeting (class, section, all) |
| **Teacher-class assignments** | New `teacher_assignments` junction table |
| **Parent accounts** | New `parents` table with FK to `students` + Supabase Auth |
| **Online payments** | Add payment gateway reference to `fee_payments.transaction_reference` |
| **SMS/email notifications** | Queue table referencing relevant entities |
| **Student documents** | Storage bucket paths in a `student_documents` table |
| **Aadhaar encryption** | Already implemented as `aadhaar_number_encrypted bytea` using `pgcrypto` |

---

## 17. Complete Table Reference

### Summary

| # | Table | Row Count Expectation | Domain |
|---|-------|-----------------------|--------|
| 1 | `profiles` | Hundreds | Auth |
| 2 | `academic_sessions` | Tens | Academic |
| 3 | `classes` | ~15 | Academic |
| 4 | `sections` | ~30-50 | Academic |
| 5 | `students` | Hundreds–Thousands | Students |
| 6 | `student_enrollments` | Thousands (students × sessions) | Students |
| 7 | `teachers` | Tens | Teachers |
| 8 | `admission_enquiries` | Hundreds per year | Admissions |
| 9 | `student_opening_balances` | Hundreds (migrated arrears/advances) | Fees |
| 10 | `fee_structures` | Tens | Fees |
| 11 | `fee_components` | Tens–Hundreds | Fees |
| 12 | `student_fee_assignments` | Thousands | Fees |
| 13 | `student_fee_component_overrides` | Hundreds (only where students differ from default) | Fees |
| 14 | `fee_payments` | Thousands per year | Payments |
| 15 | `payment_allocations` | Thousands–Tens of thousands | Payments |

### Optional Future Tables (NOT created now)

| Table | Purpose |
|-------|---------|
| `activity_log` | Audit trail for admin actions |
| `teacher_assignments` | Teacher-class-subject mapping |
| `attendance` | Daily attendance records |
| `exams` + `exam_results` | Exam scores and grades |
| `notices` | School announcements |
| `student_documents` | Document metadata/storage refs |

---

## Appendix: Complete Column Quick Reference

<details>
<summary>Click to expand full column listing for all 15 tables</summary>

### profiles
`id` uuid PK · `user_id` uuid UNIQUE FK · `role` text NOT NULL · `display_name` text NOT NULL · `email` text · `phone` text · `is_active` boolean NOT NULL · `created_at` timestamptz · `updated_at` timestamptz

### academic_sessions
`id` uuid PK · `name` text UNIQUE NOT NULL · `start_date` date NOT NULL · `end_date` date NOT NULL · `is_current` boolean NOT NULL · `created_at` timestamptz · `updated_at` timestamptz

### classes
`id` uuid PK · `name` text UNIQUE NOT NULL · `numeric_order` smallint UNIQUE NOT NULL · `created_at` timestamptz

### sections
`id` uuid PK · `class_id` uuid FK NOT NULL · `name` text NOT NULL · `created_at` timestamptz · **UQ:** (class_id, name)

### students
`id` uuid PK · `user_id` uuid UNIQUE FK · `admission_number` integer UNIQUE NOT NULL · `admission_id` text UNIQUE NOT NULL · `full_name` text NOT NULL · `date_of_birth` date · `gender` text · `father_guardian_name` text · `mother_name` text · `contact_phone` text · `address` text · `religion` text · `caste` text · `aadhaar_number_encrypted` bytea · `aadhaar_last4` char(4) · `profile_photo_path` text · `date_of_admission` date · `is_active` boolean NOT NULL · `created_at` timestamptz · `updated_at` timestamptz

### student_enrollments
`id` uuid PK · `student_id` uuid FK NOT NULL · `session_id` uuid FK NOT NULL · `class_id` uuid FK NOT NULL · `section_id` uuid FK NOT NULL · `roll_number` integer · `enrollment_status` text NOT NULL · `created_at` timestamptz · `updated_at` timestamptz · **UQ:** (student_id, session_id)

### teachers
`id` uuid PK · `user_id` uuid UNIQUE FK · `name` text NOT NULL · `designation` text NOT NULL · `qualification` text NOT NULL · `subject` text NOT NULL · `contact_email` text · `contact_phone` text · `photo_path` text · `joined_year` smallint · `bio` text · `is_active` boolean NOT NULL · `sort_order` integer NOT NULL · `created_at` timestamptz · `updated_at` timestamptz

### admission_enquiries
`id` uuid PK · `enquiry_id` text UNIQUE NOT NULL · `student_name` text NOT NULL · `date_of_birth` date NOT NULL · `gender` text NOT NULL · `class_applying_for` text NOT NULL · `father_guardian_name` text NOT NULL · `mother_name` text NOT NULL · `mobile_number` text NOT NULL · `address` text NOT NULL · `religion` text NOT NULL · `caste` text · `aadhaar_number_encrypted` bytea NOT NULL · `aadhaar_last4` char(4) NOT NULL · `status` text NOT NULL · `admin_notes` text · `promoted_student_id` uuid FK · `created_at` timestamptz · `updated_at` timestamptz

### fee_structures
`id` uuid PK · `name` text NOT NULL · `session_id` uuid FK NOT NULL · `description` text · `is_active` boolean NOT NULL · `created_at` timestamptz · `updated_at` timestamptz · **UQ:** (name, session_id)

### fee_components
`id` uuid PK · `structure_id` uuid FK NOT NULL · `name` text NOT NULL · `component_type` text NOT NULL · `amount` numeric(12,2) NOT NULL · `applicable_months` smallint[] · `sort_order` integer NOT NULL · `created_at` timestamptz · **UQ:** (structure_id, name)

### student_fee_assignments
`id` uuid PK · `student_id` uuid FK NOT NULL · `structure_id` uuid FK NOT NULL · `session_id` uuid FK NOT NULL · `custom_discount` numeric(12,2) · `notes` text · `created_at` timestamptz · `updated_at` timestamptz · **UQ:** (student_id, session_id)

### student_fee_component_overrides
`id` uuid PK · `assignment_id` uuid FK NOT NULL · `component_id` uuid FK NOT NULL · `override_amount` numeric(12,2) NOT NULL · `reason` text · `created_at` timestamptz · `updated_at` timestamptz · **UQ:** (assignment_id, component_id)

### fee_payments
`id` uuid PK · `receipt_number` text UNIQUE NOT NULL · `student_id` uuid FK NOT NULL · `session_id` uuid FK NOT NULL · `amount` numeric(12,2) NOT NULL · `payment_date` date NOT NULL · `payment_mode` text NOT NULL · `transaction_reference` text · `received_by` uuid FK · `notes` text · `status` text NOT NULL · `cancelled_at` timestamptz · `cancelled_reason` text · `is_migrated` boolean NOT NULL · `migration_source` text · `migration_notes` text · `created_at` timestamptz · `updated_at` timestamptz

### payment_allocations
`id` uuid PK · `payment_id` uuid FK NOT NULL · `component_id` uuid FK · `for_month` smallint · `amount` numeric(12,2) NOT NULL · `allocation_type` text NOT NULL · `notes` text · `created_at` timestamptz

</details>
