# Database Migrations & Security Specification

## Overview

This directory contains database migrations, relational integrity constraints, Row-Level Security (RLS) policies, storage access controls, execution instructions, and architectural guidelines for the JPID Public School management system on Supabase (PostgreSQL).

---

## 1. Migration Files & Execution Order

| File | Purpose | Status |
|------|---------|--------|
| `migrations/001_initial_schema.sql` | Core schema establishing all 15 tables, UUID primary keys, composite foreign keys for relational consistency, check constraints, indexes, triggers, and the ledger-based fee engine. | **Executed in Supabase** |
| `migrations/002_rls_policies.sql` | Row-Level Security (RLS) policies and least-privilege table grants for all 15 public tables, defining student, teacher, admin, and anon access. | **Executed in Supabase** |
| `migrations/003_storage_policies.sql` | Private Supabase Storage bucket configurations (`student-photos`, `teacher-photos`) and strict folder-scoped RLS policies on `storage.objects`. | **Executed in Supabase** |
| `migrations/004_alter_admission_number_text.sql` | Admission number alphanumeric string migration. | **Executed in Supabase** |
| `migrations/005_complaints_schema.sql` | Schema for student/parent grievances and tracking. | **Executed in Supabase** |
| `migrations/006_complaints_rls_policies.sql` | RLS access rules for complaint submission and review. | **Executed in Supabase** |
| `migrations/007_complaints_consolidated.sql` | Consolidated complaints workflow. | **Executed in Supabase** |
| `migrations/008_teachers_public_read.sql` | Public read access for faculty directory. | **Executed in Supabase** |
| `migrations/009_student_management_constraints.sql` | Student management constraints. | **Executed in Supabase** |
| `migrations/010_student_profile_photo_rls.sql` | Adds `students_update_own_photo` policy and enhances storage RLS for dual folder-key isolation. | **Pending Execution in Supabase SQL Editor** |

---

## 2. Complete Table Catalog (15 Tables)

### Authentication & Profiles
1. **`profiles`**: Application-level profile linking to `auth.users` via `user_id`. Roles: `'student'`, `'teacher'`, `'admin'`.

### Academic Structure
2. **`academic_sessions`**: Academic years (e.g., `"2026-27"`). Partial unique index ensures only one session is active (`is_current = true`). Academic & fee cycle: April → March.
3. **`classes`**: Master list of grades (Nursery through Class 12) ordered by `numeric_order`.
4. **`sections`**: Class sections (A, B, C). Has unique constraint `(class_id, name)` and `(id, class_id)` for composite FK enforcement.

### Student Identity & Trajectory
5. **`students`**: Permanent identity table. Contains admission number, admission ID, demographic info, photo storage path, and Aadhaar encrypted at rest via `pgcrypto` (`bytea`) with plaintext `aadhaar_last4` for UI display/masking.
6. **`student_enrollments`**: Historical academic junction table. Preserves year-by-year class, section, roll number, and status without overwriting past sessions.
   - **Composite FK:** `(section_id, class_id) REFERENCES sections(id, class_id)` guarantees `enrollments.class_id = sections.class_id`.

### Teachers & Staff
7. **`teachers`**: Faculty roster containing designation, qualifications, subjects, and private photo storage path.

### Admissions
8. **`admission_enquiries`**: Standalone public enquiry forms with enquiry IDs (`ADM-2026-XXXX`), review status workflow, and optional promotion to student (`promoted_student_id`). Aadhaar encrypted at rest.

### Opening Balances & Historical Dues
9. **`student_opening_balances`**: Represents historical arrears or opening advance credits brought forward from the legacy fee system or previous sessions.
   - **Fields:** `student_id`, `session_id`, `amount`, `balance_type ('due' | 'advance')`, `source_reference`, `notes`, timestamps.
   - **Zero Fake Payments:** Old pending dues are stored directly as liabilities, never masqueraded as synthetic payment transactions.

### Fee Management (Hierarchical Consistency)
10. **`fee_structures`**: Named fee plans tied to an academic session. Unique constraint on `(id, session_id)` for composite FK validation.
11. **`fee_components`**: Line items (monthly, one-time, annual) with `applicable_months` referencing the April–March cycle (4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3).
    - **Composite FK:** `(structure_id, session_id) REFERENCES fee_structures(id, session_id)` guarantees session consistency.
12. **`student_fee_assignments`**: Links a student to their fee structure for a session + optional base discount.
    - **Composite FK:** `(structure_id, session_id) REFERENCES fee_structures(id, session_id)` guarantees student cannot be assigned a fee structure belonging to a different session.
13. **`student_fee_component_overrides`**: Per-student overrides of individual components (e.g. customized tuition, special scholarships, route variations) without cloning structures.
    - **Composite FKs:**
      - `(assignment_id, structure_id) REFERENCES student_fee_assignments(id, structure_id)`
      - `(component_id, structure_id) REFERENCES fee_components(id, structure_id)`
      - This guarantees at the database level that the overridden component belongs to the exact fee structure assigned to that student!

### Payments, Receipts & Financial Ledger
14. **`fee_payments`**: Financial transactions / receipts. Stores original receipt numbers (preserved verbatim for migrated payments), payment amount, mode, and migration metadata (`is_migrated`, `migration_source`, `migration_notes`).
    - Unique constraint on `(id, session_id)` for composite FK enforcement.
15. **`payment_allocations`**: The single source-of-truth financial ledger.
    - **Composite FK:** `(payment_id, session_id) REFERENCES fee_payments(id, session_id)`.
    - **Composite FK:** `(component_id, session_id) REFERENCES fee_components(id, session_id)` (when `component_id` is not null).

---

## 3. Row-Level Security (RLS) Access Model (`002_rls_policies.sql`)

### Access Matrix by Actor

| Table | Anon (Public) | Student (Authenticated) | Teacher (Authenticated) | Admin (Authenticated) |
|-------|:-------------:|:-----------------------:|:-----------------------:|:---------------------:|
| `profiles` | ❌ None | SELECT (own), UPDATE (own contact info) | SELECT (own), UPDATE (own contact info) | Full CRUD |
| `academic_sessions` | ❌ None | SELECT only | SELECT only | Full CRUD |
| `classes` | ❌ None | SELECT only | SELECT only | Full CRUD |
| `sections` | ❌ None | SELECT only | SELECT only | Full CRUD |
| `students` | ❌ None | SELECT (own row only) | ❌ None | Full CRUD |
| `student_enrollments` | ❌ None | SELECT (own enrollments only) | ❌ None | Full CRUD |
| `teachers` | ❌ None | ❌ None | SELECT (own), UPDATE (own bio/phone/email) | Full CRUD |
| `admission_enquiries` | INSERT (status='New' only) | ❌ None | ❌ None | Full CRUD |
| `student_opening_balances`| ❌ None | SELECT (own dues/advances only) | ❌ None | Full CRUD |
| `fee_structures` | ❌ None | SELECT (own assigned structure only) | ❌ None | Full CRUD |
| `fee_components` | ❌ None | SELECT (own structure components only) | ❌ None | Full CRUD |
| `student_fee_assignments`| ❌ None | SELECT (own assignment only) | ❌ None | Full CRUD |
| `student_fee_component_overrides`| ❌ None | SELECT (own overrides only) | ❌ None | Full CRUD |
| `fee_payments` | ❌ None | SELECT (own payments only) | ❌ None | Full CRUD |
| `payment_allocations` | ❌ None | SELECT (own payment allocations only) | ❌ None | Full CRUD |

---

## 4. Storage Architecture & Policies (`003_storage_policies.sql`)

### Storage Buckets Configured

| Bucket ID | Privacy | Size Limit | Allowed MIME Types | Object Path Convention |
|-----------|:-------:|:----------:|:------------------:|:-----------------------|
| `student-photos` | **PRIVATE** (`public = false`) | 5 MB (5,242,880 B) | `image/jpeg`, `image/png`, `image/webp` | `{student_id}/profile.jpg` |
| `teacher-photos` | **PRIVATE** (`public = false`) | 5 MB (5,242,880 B) | `image/jpeg`, `image/png`, `image/webp` | `{teacher_id}/profile.jpg` |

### Architectural Decision on School Documents
- The `documents` bucket is **NOT created** in this migration.
- **Rationale:** The current website, admissions workflow, and fee receipt views do not require permanent raw document file uploads. Admissions submit structured forms; receipts are rendered dynamically. In accordance with least-privilege principles, unused storage attack surfaces are omitted until a document management feature is formally developed.

### Storage Access Matrix

| Bucket / Operation | Anon | Student | Teacher | Admin |
|--------------------|:----:|:-------:|:-------:|:-----:|
| `student-photos` SELECT | ❌ None | ✅ Own photo only (`split_part(name,'/',1) = student_id`) | ❌ None | ✅ All |
| `student-photos` INSERT | ❌ None | ✅ Own folder only (regex validated) | ❌ None | ✅ All |
| `student-photos` UPDATE | ❌ None | ✅ Own photo only | ❌ None | ✅ All |
| `student-photos` DELETE | ❌ None | ✅ Own photo only | ❌ None | ✅ All |
| `teacher-photos` SELECT | ❌ None | ❌ None | ✅ Own photo only (`split_part(name,'/',1) = teacher_id`) | ✅ All |
| `teacher-photos` INSERT | ❌ None | ❌ None | ✅ Own folder only (regex validated) | ✅ All |
| `teacher-photos` UPDATE | ❌ None | ❌ None | ✅ Own photo only | ✅ All |
| `teacher-photos` DELETE | ❌ None | ❌ None | ✅ Own photo only | ✅ All |

### Security & Path Validation Rules
1. **Server-Side Identity Verification:**
   - Student folder ownership is resolved via `public.get_current_student_id()`.
   - Teacher folder ownership is resolved via `public.get_current_teacher_id()`.
   - Client-supplied folder parameters cannot spoof ownership.
2. **Strict Regex Path Enforcement:**
   - Files must follow: `^[0-9a-fA-F-]{36}/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$`
   - Blocks path traversal (`../`), special characters, and non-whitelisted extensions.
3. **Signed URL Strategy for Public Website:**
   - Because `teacher-photos` is private, the public website displays teacher photos via **backend-generated signed URLs** (time-limited, e.g., 60 minutes) created by the Node.js backend using the trusted `SUPABASE_SECRET_KEY`. The bucket remains 100% private.

---

## 5. Automated Testing Suite (`supabase/tests/database/rls_policies.test.sql`)

A pgTAP automated test suite is provided in `supabase/tests/database/rls_policies.test.sql`.

### Tested Security Invariants:
1. **Anon Lockdown:** Anonymous users cannot read `students`, `profiles`, `fee_payments`, or `admission_enquiries`.
2. **Public Enquiry Submission:** Anon can submit enquiries with `status = 'New'`, but cannot forge `status = 'Admitted'`.
3. **Student Isolation:** Student A can read only their own identity, cannot view Student B, and cannot update Student B.
4. **Self-Modification Prevention:** Student cannot alter their own permanent admission data.
5. **Payment Write Protection:** Student cannot insert, alter, or delete `fee_payments`.
6. **Enquiry Confidentiality:** Student has zero read access to `admission_enquiries`.
7. **Teacher Confidentiality:** Teacher has zero access to student financial records (`fee_payments`, `payment_allocations`, `student_opening_balances`) or Aadhaar.
8. **Admin Privileges:** Admin has full visibility and management capabilities across all 15 tables.
9. **ID Spoofing Prevention:** Passing another student's UUID in a `WHERE` clause returns 0 rows for unauthorized students.

---

## 6. Month Representation (April → March Cycle)

Standard Indian academic calendar numbering is strictly enforced:
- **April = 4**
- **May = 5**
- **June = 6**
- **July = 7**
- **August = 8**
- **September = 9**
- **October = 10**
- **November = 11**
- **December = 12**
- **January = 1**
- **February = 2**
- **March = 3**

---

## 7. Admission Persistence & Security Architecture

### 7.1 Architecture Overview
The backend admission persistence layer has transitioned from an in-memory development store to **Supabase PostgreSQL** (`admission_enquiries` table):

```
Frontend (React)
    ↓  POST /api/admissions (Public) | GET/PATCH/DELETE (Admin)
Express Route Layer (`backend/src/routes/admissionRoutes.ts`)
    ↓  Validation Middleware / Admin Auth Middleware
Controller Layer (`backend/src/controllers/admissionController.ts`)
    ↓  Status validation & clean error formatting
Service Layer (`backend/src/services/admissionService.ts`)
    ↓  AES-256 Aadhaar encryption & collision-safe ADM-YYYY-XXXX generation
Data Model Layer (`backend/src/models/admissionModel.ts`)
    ↓  Parameterized query execution (excludes raw Aadhaar)
Supabase Client (`backend/src/lib/supabase.ts`)
    ↓  Server-only service-role connection (SUPABASE_SECRET_KEY)
PostgreSQL Database (`admission_enquiries` table)
```

### 7.2 Field Mapping Specification

| Frontend Form Field (camelCase) | Database Column (snake_case) | Type / Storage Format | Security & Handling Rule |
|---------------------------------|------------------------------|-----------------------|--------------------------|
| `studentName` | `student_name` | `text NOT NULL` | Trimmed & validated |
| `dateOfBirth` | `date_of_birth` | `date NOT NULL` | Past date validation |
| `gender` | `gender` | `text NOT NULL` | Checked: `'Male'`, `'Female'`, `'Other'` |
| `classApplyingFor` | `class_applying_for` | `text NOT NULL` | Nursery to Class 12 |
| `fatherGuardianName` | `father_guardian_name` | `text NOT NULL` | Trimmed & validated |
| `motherName` | `mother_name` | `text NOT NULL` | Trimmed & validated |
| `mobileNumber` | `mobile_number` | `text NOT NULL` | Validated Indian 10-digit format |
| `address` | `address` | `text NOT NULL` | Trimmed & validated |
| `religion` | `religion` | `text NOT NULL` | Trimmed & validated |
| `caste` | `caste` | `text DEFAULT ''` | Optional demographic field |
| `aadhaarNumber` | `aadhaar_number_encrypted` | `bytea NOT NULL` | **AES-256-GCM encrypted** at rest |
| *(Derived)* | `aadhaar_last4` | `char(4) NOT NULL` | Regex checked: `^[0-9]{4}$` |
| `status` | `status` | `text NOT NULL DEFAULT 'New'` | Enforced as `'New'` on public submissions |
| *(Server generated)* | `enquiry_id` | `text NOT NULL UNIQUE` | Format: `ADM-YYYY-XXXX` |
| *(Internal Admin)* | `admin_notes` | `text` | Withheld from public submissions |
| *(Internal Admin)* | `promoted_student_id` | `uuid REFERENCES students(id)` | Linked upon formal student admission |

### 7.3 Aadhaar Protection & Encryption at Rest
- **Algorithm:** Authenticated AES-256-GCM symmetric encryption using `node:crypto`.
- **Key Management:** Encrypted using `AADHAAR_ENCRYPTION_KEY` stored exclusively in `backend/.env`. Key is NEVER committed to git, embedded in SQL, exposed to frontend, or output in logs.
- **Binary Format:** Packed layout `[12-byte IV][16-byte AuthTag][Ciphertext]` passed to PostgREST as a `bytea` hex string (`\x...`).
- **UI & API Masking:**
  - `GET /api/admissions` and `GET /api/admissions/:id` return `aadhaar_masked: "•••• •••• 1234"` and `aadhaar_number: "•••• •••• 1234"`.
  - Plaintext Aadhaar is NEVER returned by the API.
  - Decryption is restricted to authorized server-side administrative workflows.

### 7.4 Collision-Safe Enquiry ID Generation
- Format: `ADM-YYYY-XXXX` (e.g. `ADM-2026-0001`).
- Generation algorithm queries the highest sequence in `admission_enquiries` for the current calendar year.
- A 5-attempt retry loop catches concurrent PostgreSQL unique key collisions (`error.code === '23505'`) and automatically advances the sequence offset.

### 7.5 Admin Authorization & Supabase Auth Roadmap
- **Protected Routes:** `GET /api/admissions`, `GET /api/admissions/:id`, `PATCH /api/admissions/:id/status`, `DELETE /api/admissions/:id`.
- **Middleware:** `backend/src/middleware/adminAuthMiddleware.ts` extracts `Authorization: Bearer <token>`, validates the token against Supabase Auth (`supabase.auth.getUser`), and verifies that `public.profiles` contains an active profile with `role = 'admin'`.

---

## 8. Real Supabase Authentication & Role Resolution

The system has transitioned from client-side mock credentials to **authoritative Supabase Authentication**:

1. **Frontend Client (`frontend/src/lib/supabase.ts`):** Uses exclusively `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Token refresh and session persistence are managed in `localStorage`.
2. **Authoritative Role Resolution (`frontend/src/services/auth/authService.ts`):** Application roles (`student`, `teacher`, `admin`) are resolved strictly from `public.profiles.role` in PostgreSQL. Neither client input nor localStorage is trusted.
3. **Session Lifecycle (`frontend/src/contexts/AuthProvider.tsx`):** Listens to `onAuthStateChange`, restores active sessions on application boot, and maps student and teacher entity records dynamically.
4. **Backend Token Validation (`backend/src/middleware/adminAuthMiddleware.ts`):** Validates Bearer access tokens via `supabase.auth.getUser` and ensures `is_active = true` before allowing privileged operations.
5. **Complete Technical Specification:** See [AUTHENTICATION_ARCHITECTURE.md](file:///d:/school%20website/backend/database/AUTHENTICATION_ARCHITECTURE.md) and [AUTH_ACCOUNT_ARCHITECTURE.md](file:///d:/school%20website/backend/AUTH_ACCOUNT_ARCHITECTURE.md) for the full architecture, lifecycle, and account provisioning roadmap.

---

## 9. User Identity & Account Provisioning Engine

The backend account provisioning service (`backend/src/services/accountService.ts`) and administrative API endpoints (`backend/src/routes/adminAccountRoutes.ts`) enforce strict separation of authentication identity from school records:

1. **Identity Decoupling:** `auth.users(id)` is solely the authentication authority. The school record remains identified by `students.admission_number` (integer) and `teachers.id` (UUID). The school identity is never replaced by an Auth UUID.
2. **Transactional Compensation Pattern:** Because cross-system transactions between Supabase Auth (GoTrue) and PostgreSQL are non-atomic, any failure during profile creation or student/teacher linking triggers automatic rollback via `supabase.auth.admin.deleteUser(authUserId)` to eliminate orphan authentication records.
3. **Account Deactivation Invariant:** Disabling an account updates `profiles.is_active = false` and applies a ban in Supabase Auth. It **never cascades** to delete student records, fee assignments, payments, or enrollment histories.
4. **Zero Password Exposure:** Passwords are never stored in school tables or application logs. Admin user creation either utilizes Supabase email invitation links or high-entropy temporary credentials with mandatory initial reset.
5. **Detailed Architecture Guide:** Complete documentation is available in [backend/AUTH_ACCOUNT_ARCHITECTURE.md](file:///d:/school%20website/backend/AUTH_ACCOUNT_ARCHITECTURE.md).


