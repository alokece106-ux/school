# Supabase Authentication & Role Resolution Architecture

## 1. Executive Summary

This document specifies the authoritative authentication and role-based access control (RBAC) architecture for the JPID Public School management system. 

All mock demo accounts (`DEMO_ACCOUNTS`, `demo123`, `ADM001`) have been replaced by a database-driven architecture powered by **Supabase Auth** (`auth.users`) linked directly to PostgreSQL application profiles (`public.profiles`).

---

## 2. Security Boundaries & Credential Isolation

To guarantee strict credential isolation between the browser client and the backend server:

| Environment | Keys Used | Security Scope | Rule |
|---|---|---|---|
| **Frontend** (`frontend/.env`) | `VITE_SUPABASE_URL`<br>`VITE_SUPABASE_PUBLISHABLE_KEY` | Browser Client (Safe for Public) | **NEVER** expose `SUPABASE_SECRET_KEY` here. Subject to RLS policies. |
| **Backend** (`backend/.env`) | `SUPABASE_URL`<br>`SUPABASE_SECRET_KEY`<br>`AADHAAR_ENCRYPTION_KEY` | Server-Side Only (Trusted) | Bypasses table RLS for administrative jobs. **NEVER** expose to browser. |

Frontend `.gitignore` explicitly excludes `.env`, `.env.local`, and `.env.*.local`.

---

## 3. Database Linkage & Role Resolution

### 3.1 Relational Chain

```
Supabase Auth Subject
   auth.users (id: UUID)
         │
         ▼  (1:1 Foreign Key on user_id)
   public.profiles
      ├── id: UUID (PK)
      ├── user_id: UUID (FK auth.users.id)
      ├── role: text ('student' | 'teacher' | 'admin')
      ├── display_name: text
      ├── email: text
      ├── phone: text
      └── is_active: boolean
         │
         ├── If role = 'student' ──────────► public.students (user_id = profiles.user_id)
         │                                       │
         │                                       ▼
         │                                   public.student_enrollments (active session)
         │
         └── If role = 'teacher' ──────────► public.teachers (user_id = profiles.user_id)
```

### 3.2 Invariants
1. **No Client Role Authority:** The client form selection (e.g. clicking "Student", "Teacher", or "Admin" tab) is purely a UI hint. After `supabase.auth.signInWithPassword` succeeds, the application resolves the user's role **strictly from `public.profiles.role`**.
2. **Account Inactivity:** If `profiles.is_active = false`, the session is immediately invalidated via `supabase.auth.signOut()` and rejected.
3. **Identity Spoofing Prevention:** Neither `localStorage`, request bodies, nor user parameters can alter the user's role or assigned student/teacher identity.

---

## 4. Frontend Session Lifecycle (`AuthProvider.tsx`)

1. **Initialization:**
   - On application mount, `AuthProvider` checks `supabase.auth.getSession()`.
   - If an active session exists, it queries `public.profiles` and resolves the corresponding `AuthUser` object (including `studentRecord` or `teacherRecord`).
2. **State Listener (`onAuthStateChange`):**
   - `SIGNED_IN` / `USER_UPDATED`: Resolves profile and populates context.
   - `SIGNED_OUT`: Clears context to `null`.
   - `TOKEN_REFRESHED`: Supabase client automatically updates JWT in `localStorage`.
3. **Session Persistence:**
   - Tokens reside securely in browser `localStorage` under Supabase client custody.
   - Auto-refresh occurs in the background prior to token expiry.

---

## 5. Protected Route Access Model

### 5.1 Route Visibility Matrix

| Route | Classification | Access Requirement | Failure Behavior |
|---|---|---|---|
| `/`, `/about`, `/academics`, `/admission`, `/gallery`, `/games`, `/contact` | **Public** | None (Visitors freely browse) | Accessible to everyone. |
| `/login` | **Public** | Shows Home with Login modal opened | Accessible to everyone. |
| `/teachers` | **Protected** | Any authenticated user (`student`, `teacher`, `admin`) | Opens Login Modal with `intendedPath = '/teachers'`. |
| `/fee-portal` | **Protected** | Authenticated user | Opens Login Modal with `intendedPath = '/fee-portal'`. |
| `/student/*` | **Role-Protected** | `role === 'student'` | If unauthenticated: opens Login Modal.<br>If wrong role: displays unauthorized gate. |
| `/admin/*` | **Role-Protected** | `role === 'admin'` | If unauthenticated: opens Login Modal.<br>If wrong role: displays unauthorized gate. |

### 5.2 Post-Login Routing
Once authentication completes and `profiles.role` is verified:
- If `intendedPath` was stored: navigates to `intendedPath`.
- Else if `role === 'admin'`: navigates to `/admin/teachers`.
- Else if `role === 'teacher'`: navigates to `/teachers`.
- Else: navigates to `/student/dashboard`.

---

## 6. Backend Token Validation & API Authorization

Protected backend routes (such as administrative admission management in `/api/admissions`) require real token validation:

1. **Header Extraction:** Request must supply `Authorization: Bearer <supabase_access_token>`.
2. **Cryptographic Validation:** `backend/src/middleware/adminAuthMiddleware.ts` verifies the token via `supabase.auth.getUser(token)`.
3. **Profile Verification:** The middleware queries `public.profiles` for `user_id = user.id` and verifies:
   - `profile.is_active === true`
   - `profile.role === 'admin'` (or required role)
4. **Context Attachment:** Attaches `req.user` and `req.profile` to the Express `Request` context.
5. **Rejection:** Requests without a valid token receive `401 Unauthorized`. Valid users without the necessary role receive `403 Forbidden`.

---

## 7. Next Phase: Account Provisioning Roadmap

When ready to create initial user accounts:
1. **Admin Account:**
   - Provision initial admin user via Supabase Auth Dashboard or backend admin script.
   - Insert corresponding record into `public.profiles` with `role = 'admin'`.
2. **Teacher Accounts:**
   - Create Supabase Auth user.
   - Insert `public.profiles` (`role = 'teacher'`).
   - Link `public.teachers.user_id = profiles.user_id`.
3. **Student Accounts:**
   - Create Supabase Auth user.
   - Insert `public.profiles` (`role = 'student'`).
   - Link `public.students.user_id = profiles.user_id`.
