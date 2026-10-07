# JPID Public School — User Identity & Account Provisioning Architecture

This document defines the complete production identity, authentication, authorization, and account provisioning architecture for the JPID Public School system.

---

## 1. Identity Model: Auth Authority vs. School Identity

The system strictly decouples **Authentication Identity** from **School Domain Identity**. They serve separate architectural concerns and must never be conflated:

| Attribute | Authentication Identity | School Domain Identity |
| :--- | :--- | :--- |
| **Authority** | Supabase Auth (`auth.users`) | PostgreSQL Domain Tables (`students`, `teachers`) |
| **Identifier** | Supabase Auth UUID (`auth.users.id`) | Student `admission_number` (Integer) & `admission_id` (Text); Teacher `id` (UUID) |
| **Lifecycle** | Transient credential container (login, token refresh, multi-factor auth) | Permanent academic/institutional record |
| **Permanence** | Can be reset, invited, or deactivated | Permanent across academic sessions, billing cycles, and fee ledgers |

### The Identity Resolution Hierarchy

```
                      +-------------------+
                      |   auth.users      |
                      |   (Auth UUID)     |
                      +-------------------+
                                |
                                v
                      +-------------------+
                      |  public.profiles  |
                      | (user_id = Auth)  |
                      +-------------------+
                                |
             +------------------+------------------+
             | role = 'student' | role = 'teacher' | role = 'admin'
             v                  v                  v
     +---------------+  +---------------+  +---------------+
     |public.students|  |public.teachers|  | Full Platform |
     |(user_id=Auth) |  |(user_id=Auth) |  | Administration|
     +---------------+  +---------------+  +---------------+
```

### Critical Rules
1. **Permanent Keys:** `students.admission_number` is never replaced with a UUID.
2. **One-to-One Linkage:** `students.user_id` and `teachers.user_id` are unique foreign keys referencing `profiles(user_id) ON DELETE SET NULL`.
3. **No Credential Ownership:** Domain tables never store passwords, password hashes, or token secrets.

---

## 2. Backend Account Provisioning Service (`AccountService`)

All account provisioning is orchestrated solely by `backend/src/services/accountService.ts`. It executes privileged operations using the server-side Supabase Secret Key (`SUPABASE_SECRET_KEY`), which is strictly restricted to backend server memory.

### 2.1 Student Account Provisioning Flow

```
Admin / Authorized Service
           │
           ▼
[1] Validate Student Record
    - Query `public.students` by studentId
    - Verify student exists and `user_id` is NULL (prevents duplicate accounts)
           │
           ▼
[2] Resolve Candidate Email
    - Explicit email OR derived standard: `adm{admission_number}@jpid.school`
    - Verify email does not already exist in `public.profiles`
           │
           ▼
[3] Create Supabase Auth User
    - Via `supabase.auth.admin.createUser` (with cryptographically random temporary password)
      OR `supabase.auth.admin.inviteUserByEmail`
           │
           ▼
[4] Insert Profile Record
    - `public.profiles` with `role = 'student'`, `display_name`, `email`, `is_active = true`
    - COMPENSATION TRIGGER: If insert fails → Delete Auth user immediately
           │
           ▼
[5] Link Student Domain Record
    - `public.students.user_id = authUserId`
    - COMPENSATION TRIGGER: If link fails → Delete profile AND delete Auth user
           │
           ▼
[6] Return Safe Account Result
    - Returns `{ userId, email, role, displayName, isActive }`
    - Zero passwords persisted in school database tables or application logs
```

### 2.2 Teacher Account Provisioning Flow

```
Admin / Authorized Service
           │
           ▼
[1] Validate Teacher Record
    - Query `public.teachers` by teacherId
    - Verify teacher exists and `user_id` is NULL
           │
           ▼
[2] Resolve Candidate Email
    - Teacher `contact_email` OR `teacher.{id_prefix}@jpid.school`
    - Verify email does not already exist in `public.profiles`
           │
           ▼
[3] Create Supabase Auth User
    - Via `supabase.auth.admin.createUser` OR `supabase.auth.admin.inviteUserByEmail`
           │
           ▼
[4] Insert Profile Record
    - `public.profiles` with `role = 'teacher'`, `display_name`, `email`, `is_active = true`
    - COMPENSATION TRIGGER: If insert fails → Delete Auth user immediately
           │
           ▼
[5] Link Teacher Domain Record
    - `public.teachers.user_id = authUserId`
    - COMPENSATION TRIGGER: If link fails → Delete profile AND delete Auth user
           │
           ▼
[6] Return Safe Account Result
```

### 2.3 Administrator Account Creation & Bootstrap

1. **Strict Authorization Gate:** Creating an administrator account is restricted to existing verified administrators via `POST /api/admin/account` or a dedicated server bootstrap script.
2. **Zero Client Escalation:** A client cannot supply `{"role": "admin"}` to any student or teacher endpoint.
3. **Bootstrap Procedure:**
   - On a fresh deployment without any existing admins, an administrator account is provisioned via the backend CLI bootstrap task:
     ```bash
     node dist/scripts/bootstrapAdmin.js --email="admin@jpid.school" --name="Head Administrator"
     ```
   - This script creates the initial Auth user, inserts the corresponding `profiles` row with `role = 'admin'`, and outputs a one-time invitation or temporary activation key.
   - Once the primary administrator is established, all subsequent admin accounts must be provisioned through the authenticated `POST /api/admin/account` API endpoint.

---

## 3. Transactional Compensation & Rollback Pattern

Supabase Auth (`auth.users`) and PostgreSQL application tables (`public.profiles`, `public.students`, `public.teachers`) reside across two distinct logical layers (GoTrue API vs Postgres). True distributed two-phase commit is not available via HTTP REST calls.

To prevent orphaned Auth users or broken partial linkages, `AccountService` implements an explicit **Compensating Rollback Pattern**:

| Failure Point | Compensating Action | Resulting State |
| :--- | :--- | :--- |
| Auth user creation fails | No compensation needed | Zero records created |
| `public.profiles` insert fails | `supabase.auth.admin.deleteUser(authUserId)` | Auth user eradicated, clean error returned |
| `students.user_id` or `teachers.user_id` update fails | `supabase.from('profiles').delete().eq('user_id', authUserId)`<br>`supabase.auth.admin.deleteUser(authUserId)` | Profile eradicated, Auth user eradicated, zero partial links |

---

## 4. Role Authorization & Security Invariants

### 4.1 Valid Application Roles
The system recognizes exactly three mutually exclusive roles:
- `student`
- `teacher`
- `admin`

### 4.2 Zero Trust Invariants
1. **Never Trust Client Claims:** The server NEVER reads `role` from HTTP request bodies, query params, cookies, localStorage, or headers.
2. **Never Trust Unsigned Tokens:** Authentication strictly requires a cryptographically valid Supabase Bearer JWT.
3. **Database Role Authority:** The user's role is extracted exclusively from `public.profiles` in PostgreSQL by verifying the cryptographic `user.id` against `profiles.user_id`.
4. **Active Status Verification:** In addition to matching the role, the profile must have `is_active = true`. Deactivated accounts are rejected with `403 Forbidden` on every protected route.

---

## 5. Password Handling & Credential Standards

1. **Sole Custody:** Passwords are exclusively handled, salted, and hashed by Supabase Auth (using bcrypt).
2. **Zero Database Storage:** Passwords and password hashes are **NEVER** stored in `students`, `teachers`, `profiles`, or custom tables.
3. **No Predictable Defaults:** Default passwords like `student123`, `teacher123`, or `password` are **strictly banned**.
4. **Temporary Password Generator:** When temporary passwords are generated for offline distribution, they use Node.js `node:crypto.randomBytes` (20 bytes, high-entropy character mix, 128+ bits of entropy).
5. **No Password Exposure:** Passwords are never returned in audit logs, standard GET endpoints, or error messages.

---

## 6. Account Lifecycle: Deactivation & Historical Data Preservation

When a student leaves or an account is suspended, the administrator executes:
`POST /api/admin/users/:userId/deactivate`

### Deactivation Operations:
1. `public.profiles.is_active` is updated to `false`.
2. The linked entity (`students.is_active` or `teachers.is_active`) is set to `false`.
3. Supabase Auth user is banned (`ban_duration: '876000h'`), immediately invalidating existing refresh tokens.

### Data Preservation Guarantee:
Deactivation **DOES NOT CASCADE** to historical data. The following records remain completely intact:
- `students` permanent record & admission details
- `student_enrollments` academic trajectory across all past sessions
- `student_opening_balances` historical arrears and credits
- `student_fee_assignments` past fee structures and discounts
- `fee_payments` all past transactions, receipt numbers, and modes
- `payment_allocations` detailed ledger breakdown of all past payments

---

## 7. Admin API Endpoints

All administrative endpoints are mounted under `/api/admin` and require `requireAdminAuth` middleware:

| Method | Endpoint | Description | Guard |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/admin/students/:studentId/account` | Provision Supabase Auth account for existing student | `requireAdminAuth` |
| `POST` | `/api/admin/students/:studentId/link` | Link existing student to existing Auth user ID | `requireAdminAuth` |
| `POST` | `/api/admin/teachers/:teacherId/account` | Provision Supabase Auth account for existing teacher | `requireAdminAuth` |
| `POST` | `/api/admin/teachers/:teacherId/link` | Link existing teacher to existing Auth user ID | `requireAdminAuth` |
| `POST` | `/api/admin/account` | Provision a new administrator account | `requireAdminAuth` |
| `POST` | `/api/admin/users/:userId/deactivate` | Deactivate an application account (preserves data) | `requireAdminAuth` |
| `POST` | `/api/admin/users/:userId/reactivate` | Reactivate a deactivated account | `requireAdminAuth` |

---

## 8. Frontend Authentication & Routing Invariants

### 8.1 Public Pages
Public website routes remain 100% accessible to anonymous visitors without requiring login:
- `/` (Home)
- `/about` (About Us)
- `/academics` (Academic Programs)
- `/admission` (Public Admission Enquiry Form)
- `/gallery` (School Media Gallery)
- `/games` (Sports & Activities)
- `/contact` (Contact & Location)
- `/login` (Direct Login URL)

### 8.2 Protected Pages & Route Guards
Protected pages are wrapped in `ProtectedRoute`:
- `/teachers` → Requires authenticated session
- `/fee-portal` → Requires authenticated session
- `/student/*` → Requires authenticated session with `role = 'student'`
- `/admin/*` → Requires authenticated session with `role = 'admin'`

### 8.3 Session Hydration & Guard State
To prevent flickering or false unauthorized redirects on page refresh, `ProtectedRoute` inspects `isLoading` from `AuthProvider`. While the session is restoring from Supabase, a clean loading indicator is displayed. Only after session resolution does the component decide whether to grant access or prompt for authentication.

---

## 9. Future Student Data Migration Mapping

When historical student and fee records are migrated into the new platform, the stable anchor of identity is the student's **Admission Number**:

```
Legacy System Data
[admission_no, student_name, mobile_no, monthly_fee, deposit_history, pending_dues]
                               │
                               ▼
[Step 1: Domain Import]
- Insert into `public.students`:
    admission_number = legacy.admission_no (Integer, UNIQUE)
    admission_id     = "ADM-" || legacy.admission_no (Text, UNIQUE)
    full_name        = legacy.student_name
    contact_phone    = legacy.mobile_no
    user_id          = NULL (No Auth account yet)
- Insert into `public.student_opening_balances`:
    amount           = legacy.pending_dues
    balance_type     = 'due'
    source_reference = 'Legacy Migration 2026'

                               │
                               ▼
[Step 2: On-Demand Portal Activation]
When student registers or administrator enables student portal:
- Call `AccountService.createStudentAccount({ studentId })`
- Creates Supabase Auth user
- Creates `profiles` with role = 'student'
- Sets `students.user_id = auth.users.id`
- Admission number and historical fee allocations remain unchanged!
```

---

## 10. Security Boundaries & Key Isolation

| Credential | Location | Purpose | Client-Facing? |
| :--- | :--- | :--- | :--- |
| `VITE_SUPABASE_URL` | `frontend/.env` | Supabase endpoint for client SDK | Yes |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `frontend/.env` | Anon publishable key (enforces RLS) | Yes |
| `SUPABASE_SECRET_KEY` | `backend/.env` | Service-role key for admin provisioning & backend storage URLs | **NO (Strictly Backend)** |
| `AADHAAR_ENCRYPTION_KEY` | `backend/.env` | AES-256-GCM 32-byte master encryption key for sensitive data at rest | **NO (Strictly Backend)** |
