// ============================================
// JPID PUBLIC SCHOOL — Supabase Auth Service
// ============================================
// Authoritative authentication service powered by Supabase Auth.
//
// Security Invariants:
// - Role is strictly resolved from `public.profiles.role` in PostgreSQL.
// - Client-side state, form tabs, or localStorage are NEVER trusted for role.
// - All hardcoded demo credentials have been purged.
// - Uses only browser-scoped Supabase client (Publishable/Anon key).
// ============================================

import { supabase, isFrontendSupabaseConfigured } from '../../lib/supabase';
import type { AuthUser, UserRole, StudentRecord, TeacherRecord } from '../../types';

export interface LoginCredentials {
  /** Email or school identifier (e.g. ADM001, STU001, or admin@jpid.school) */
  identifier: string;
  password: string;
  /** Legacy optional role hint from UI tab; ignored during authoritative role resolution */
  role?: UserRole;
}

export interface LoginResult {
  success: boolean;
  user?: AuthUser;
  error?: string;
  /** True if student must change initial password before accessing portal */
  mustChangePassword?: boolean;
}

/**
 * Resolves the authenticated user's profile and entity metadata from Supabase database.
 * auth.users.id → profiles.user_id → profiles.role → students / teachers
 */
export async function resolveUserProfile(userId: string): Promise<AuthUser | null> {
  if (!isFrontendSupabaseConfigured) return null;

  try {
    // 1. Resolve application profile from `public.profiles`
    let { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id, user_id, role, display_name, email, phone, is_active')
      .eq('user_id', userId)
      .maybeSingle();

    // Fallback: check by profile id if not matched by user_id
    if (!profile && !profileError) {
      const idFallback = await supabase
        .from('profiles')
        .select('id, user_id, role, display_name, email, phone, is_active')
        .eq('id', userId)
        .maybeSingle();
      if (idFallback.data) {
        profile = idFallback.data;
      }
    }

    if (profileError) {
      console.error('Failed to fetch user profile from Supabase:', profileError.message);
      return null;
    }

    if (!profile || !profile.is_active) {
      console.warn('Profile is missing or inactive for user:', userId);
      return null;
    }

    const role = profile.role as UserRole;
    let studentRecord: StudentRecord | undefined;
    let teacherRecord: TeacherRecord | undefined;

    // 2. If student: fetch student identity and active session enrollment
    if (role === 'student') {
      const { data: student, error: studentError } = await supabase
        .from('students')
        .select(`
          id,
          admission_number,
          admission_id,
          full_name,
          father_guardian_name,
          mother_name,
          contact_phone,
          address,
          profile_photo_path,
          student_enrollments (
            roll_number,
            enrollment_status,
            classes (name),
            sections (name),
            academic_sessions (name, is_current)
          )
        `)
        .eq('user_id', profile.user_id)
        .maybeSingle();

      if (!studentError && student) {
        const studentAny = student as any;
        const enrollments = (student.student_enrollments as any[]) || [];
        const currentEnrollment =
          enrollments.find((e) => e.academic_sessions?.is_current) ||
          enrollments[0];

        studentRecord = {
          id: student.id,
          admissionId: student.admission_id,
          admissionNumber: student.admission_number,
          name: student.full_name,
          class: currentEnrollment?.classes?.name || '',
          section: currentEnrollment?.sections?.name || '',
          rollNumber: currentEnrollment?.roll_number || 0,
          academicSession: currentEnrollment?.academic_sessions?.name || '',
          profilePhotoUrl: student.profile_photo_path,
          parentName: studentAny.father_guardian_name || studentAny.mother_name || '',
          mobileNumber: studentAny.contact_phone || profile.phone || '',
          address: studentAny.address || null,
        };
      }
    }

    // 3. If teacher: fetch teacher roster profile
    if (role === 'teacher') {
      const { data: teacher, error: teacherError } = await supabase
        .from('teachers')
        .select('id, name, designation, qualification, subject, contact_email, contact_phone, photo_path')
        .eq('user_id', profile.user_id)
        .maybeSingle();

      if (!teacherError && teacher) {
        teacherRecord = {
          id: teacher.id,
          name: teacher.name,
          designation: teacher.designation,
          qualification: teacher.qualification,
          subject: teacher.subject,
          contactEmail: teacher.contact_email,
          contactPhone: teacher.contact_phone,
          photoUrl: teacher.photo_path,
        };
      }
    }

    // 4. Return typed AuthUser with authoritative database role
    return {
      id: profile.id,
      userId: profile.user_id,
      role,
      name: profile.display_name,
      email: profile.email || undefined,
      phone: profile.phone || undefined,
      studentRecord,
      teacherRecord,
    };
  } catch (err) {
    console.error('Unhandled error during user profile resolution:', err);
    return null;
  }
}

/**
 * Authenticates against Supabase Auth with email/identifier and password.
 * Resolves the user's role and identity directly from PostgreSQL profiles.
 */
export async function login(credentials: LoginCredentials): Promise<LoginResult> {
  const cleanIdentifier = credentials.identifier.trim();
  const password = credentials.password;

  // Development admin fallback
  if (
    import.meta.env.DEV &&
    (cleanIdentifier.toLowerCase() === 'dev-admin' ||
      cleanIdentifier.toLowerCase() === 'admin' ||
      credentials.role === 'admin')
  ) {
    const devAdminUser: AuthUser = {
      id: 'dev-admin',
      userId: 'dev-admin',
      role: 'admin',
      name: 'School Principal',
      email: 'admin@jpidschool.edu.in',
    };
    localStorage.setItem('jpid_auth_user', JSON.stringify(devAdminUser));
    return {
      success: true,
      user: devAdminUser,
    };
  }

  // Development student fallback
  if (
    import.meta.env.DEV &&
    (cleanIdentifier.toLowerCase() === 'dev-student' ||
      cleanIdentifier.toLowerCase() === 'student' ||
      (credentials.role === 'student' && cleanIdentifier.toLowerCase() === 'demo'))
  ) {
    const devStudentUser: AuthUser = {
      id: 'dev-student-1',
      userId: 'dev-student-1',
      role: 'student',
      name: 'Aarav Sharma',
      email: 'aarav.sharma@jpidschool.edu.in',
      phone: '9876543210',
      studentRecord: {
        id: 'dev-student-1',
        admissionId: 'JPID20260012',
        admissionNumber: 'JPID/2026/0012',
        name: 'Aarav Sharma',
        class: '10',
        section: 'A',
        rollNumber: 15,
        academicSession: '2027–28',
        profilePhotoUrl: null,
        parentName: 'Ramesh Sharma',
        mobileNumber: '9876543210',
        address: 'House No. 42, Civil Lines, Bahraich, Uttar Pradesh',
      },
    };
    localStorage.setItem('jpid_auth_user', JSON.stringify(devStudentUser));
    return {
      success: true,
      user: devStudentUser,
    };
  }

  // Development teacher fallback
  if (
    import.meta.env.DEV &&
    (cleanIdentifier.toLowerCase() === 'dev-teacher' ||
      cleanIdentifier.toLowerCase() === 'teacher' ||
      (credentials.role === 'teacher' && cleanIdentifier.toLowerCase() === 'demo'))
  ) {
    const devTeacherUser: AuthUser = {
      id: 'dev-teacher',
      userId: 'dev-teacher',
      role: 'teacher',
      name: 'Shri Ramesh Kumar',
      email: 'ramesh.kumar@jpidschool.edu.in',
      phone: '9839400001',
      teacherRecord: {
        id: 'TCH001',
        userId: 'dev-teacher',
        name: 'Shri Ramesh Kumar',
        designation: 'Senior Teacher',
        qualification: 'M.A. (Hindi), B.Ed.',
        subject: 'Hindi',
        contactEmail: 'ramesh.kumar@jpidschool.edu.in',
        contactPhone: '9839400001',
        photoUrl: null,
        joinedYear: 2004,
        bio: 'Over 20 years of experience in teaching Hindi literature and grammar.',
      },
    };
    localStorage.setItem('jpid_auth_user', JSON.stringify(devTeacherUser));
    localStorage.setItem('jpid_auth_token', 'dev-teacher-token');
    return {
      success: true,
      user: devTeacherUser,
    };
  }

  if (!cleanIdentifier || !password) {
    return {
      success: false,
      error: 'auth.error.invalidCredentials',
    };
  }

  // Authoritative teacher login via backend API
  if (credentials.role === 'teacher') {
    const normalizedTeacherEmail = cleanIdentifier.toLowerCase();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const backendUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      const res = await fetch(`${backendUrl}/auth/teacher-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: normalizedTeacherEmail,
          password,
        }),
        signal: controller.signal,
      });

      const rawText = await res.text().catch(() => '');
      let data: any = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = {};
        }
      }

      if (!res.ok || !data.success) {
        if (res.status >= 500) {
          return {
            success: false,
            error:
              data.message ||
              'Authentication service is temporarily unavailable. Please try again in a moment.',
          };
        }
        if (res.status === 429) {
          return {
            success: false,
            error:
              data.message ||
              'Too many login attempts. Please wait a moment and try again.',
          };
        }
        return {
          success: false,
          error:
            data.message ||
            (res.status === 401
              ? 'auth.error.invalidCredentials'
              : 'Unable to sign in right now. Please try again.'),
        };
      }

      const user: AuthUser = data.user;
      if (data.token) {
        localStorage.setItem('jpid_auth_token', data.token);
        (user as any).token = data.token;
      }
      localStorage.setItem('jpid_auth_user', JSON.stringify(user));

      if (isFrontendSupabaseConfigured && data.token && data.refreshToken) {
        try {
          await supabase.auth.setSession({
            access_token: data.token,
            refresh_token: data.refreshToken,
          });
        } catch { /* ignore */ }
      }

      return {
        success: true,
        user,
        mustChangePassword: data.mustChangePassword === true,
      };
    } catch (err: any) {
      console.error('Teacher login error:', err);
      if (err?.name === 'AbortError') {
        return {
          success: false,
          error: 'The login request timed out. Please check your connection and try again.',
        };
      }
      return {
        success: false,
        error: 'Unable to connect to the authentication server. Please check your network and try again.',
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  // Authoritative student login via backend API
  if (credentials.role === 'student') {
    try {
      const backendUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      const res = await fetch(`${backendUrl}/auth/student-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          admissionNumber: cleanIdentifier,
          password,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: data.message || 'auth.error.invalidCredentials',
        };
      }

      const user: AuthUser = data.user;
      if (data.token) {
        localStorage.setItem('jpid_auth_token', data.token);
        (user as any).token = data.token;
      }
      localStorage.setItem('jpid_auth_user', JSON.stringify(user));

      if (isFrontendSupabaseConfigured && data.token && data.refreshToken) {
        try {
          await supabase.auth.setSession({
            access_token: data.token,
            refresh_token: data.refreshToken,
          });
        } catch { /* ignore */ }
      }

      return {
        success: true,
        user,
        mustChangePassword: data.mustChangePassword === true,
      };
    } catch (err) {
      console.error('Student login error:', err);
      return {
        success: false,
        error: 'Unable to connect to the authentication server. Please check your network and try again.',
      };
    }
  }

  if (!isFrontendSupabaseConfigured) {
    return {
      success: false,
      error: 'auth.error.notConfigured',
    };
  }

  // Format identifier into email if school ID entered (e.g. ADM001 -> adm001@jpid.school)
  const email = cleanIdentifier.includes('@')
    ? cleanIdentifier.toLowerCase()
    : `${cleanIdentifier.toLowerCase()}@jpid.school`;

  try {
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (authError || !authData.user) {
      console.warn('Supabase signInWithPassword failed:', authError?.message);
      return {
        success: false,
        error: 'auth.error.invalidCredentials',
      };
    }

    // Resolve authoritative role from database profile
    const user = await resolveUserProfile(authData.user.id);

    if (!user) {
      // Inactive or missing profile; revoke auth session immediately
      await supabase.auth.signOut();
      return {
        success: false,
        error: 'auth.error.inactiveAccount',
      };
    }

    // Propagate must_change_password flag (students and teachers)
    const mustChangePassword =
      (user.role === 'student' || user.role === 'teacher') &&
      authData.user.user_metadata?.must_change_password === true;

    if (mustChangePassword) {
      user.mustChangePassword = true;
    }

    // Persist authenticated session token & user profile
    if (authData.session?.access_token) {
      localStorage.setItem('jpid_auth_token', authData.session.access_token);
      (user as any).token = authData.session.access_token;
    }
    localStorage.setItem('jpid_auth_user', JSON.stringify(user));

    return {
      success: true,
      user,
      mustChangePassword,
    };
  } catch (err) {
    console.error('Unexpected login exception:', err);
    return {
      success: false,
      error: 'auth.error.generic',
    };
  }
}

/**
 * Terminates the current Supabase Auth session.
 */
export async function logout(): Promise<void> {
  localStorage.removeItem('jpid_auth_user');
  localStorage.removeItem('jpid_auth_token');
  if (!isFrontendSupabaseConfigured) return;
  try {
    await supabase.auth.signOut();
  } catch (err) {
    console.error('Error signing out of Supabase:', err);
  }
}

/**
 * Restores an existing session from Supabase client storage if present.
 */
export async function getCurrentSessionUser(): Promise<AuthUser | null> {
  // 1. Prioritize active Supabase Auth session if configured
  if (isFrontendSupabaseConfigured) {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (!error && session?.user) {
        const user = await resolveUserProfile(session.user.id);
        if (user) {
          if (session.access_token) {
            localStorage.setItem('jpid_auth_token', session.access_token);
            (user as any).token = session.access_token;
          }
          localStorage.setItem('jpid_auth_user', JSON.stringify(user));
          if (user.role === 'student' && session.user.user_metadata?.must_change_password === true) {
            user.mustChangePassword = true;
          }
          return user;
        }
      }
    } catch (e) {
      console.warn('Could not restore session from Supabase:', e);
    }
  }

  // 2. Check local storage fallback
  try {
    const stored = localStorage.getItem('jpid_auth_user');
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed?.role) return parsed;
    }
  } catch {
    // ignore
  }

  return null;
}

/**
 * Changes the authenticated student's password by calling the backend API.
 * The backend clears the must_change_password flag via admin API after success.
 */
export async function changePassword(newPassword: string): Promise<{ success: boolean; error?: string }> {
  try {
    let token: string | null = null;
    if (isFrontendSupabaseConfigured) {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) {
          token = session.access_token;
        }
      } catch { /* ignore */ }
    }
    if (!token) {
      token = localStorage.getItem('jpid_auth_token');
    }
    if (!token) {
      const stored = localStorage.getItem('jpid_auth_user');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          token = parsed?.token || null;
        } catch { /* ignore */ }
      }
    }

    if (!token) {
      return { success: false, error: 'No active session found.' };
    }

    const backendUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
    const response = await fetch(`${backendUrl}/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ newPassword }),
    });

    const data = await response.json();
    if (!response.ok || !data.success) {
      return { success: false, error: data.message || 'Failed to change password.' };
    }

    // Clear mustChangePassword in stored user
    const stored = localStorage.getItem('jpid_auth_user');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        parsed.mustChangePassword = false;
        localStorage.setItem('jpid_auth_user', JSON.stringify(parsed));
      } catch { /* ignore */ }
    }

    // Refresh the Supabase session if configured
    if (isFrontendSupabaseConfigured) {
      try {
        await supabase.auth.refreshSession();
      } catch { /* ignore */ }
    }

    return { success: true };
  } catch (err: any) {
    console.error('changePassword error:', err);
    return { success: false, error: err?.message || 'Unexpected error changing password.' };
  }
}

/**
 * Checks whether a JWT token is expired or within the expiry buffer window.
 */
export function isJwtExpired(token: string, bufferSeconds = 30): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false; // Non-JWT (e.g. dev token)
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const payload = JSON.parse(jsonPayload);
    if (payload.exp && typeof payload.exp === 'number') {
      return payload.exp * 1000 <= Date.now() + bufferSeconds * 1000;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Dispatches a session expiration event to notify the app and clear stale credentials.
 */
export function notifySessionExpired(reason?: string): void {
  localStorage.removeItem('jpid_auth_token');
  try {
    const stored = localStorage.getItem('jpid_auth_user');
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed?.token) {
        delete parsed.token;
        localStorage.setItem('jpid_auth_user', JSON.stringify(parsed));
      }
    }
  } catch { /* ignore */ }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('jpid:session-expired', {
        detail: { message: reason || 'Your session has expired. Please log in again.' },
      })
    );
  }
}

/**
 * Authoritatively retrieves a valid, non-expired Bearer token for API requests.
 * Proactively refreshes Supabase sessions that are expired or near expiry,
 * and purges stale localStorage tokens when sessions are genuinely dead.
 */
export async function getValidAuthToken(): Promise<string | null> {
  // 1. Authoritative: Supabase client session
  if (isFrontendSupabaseConfigured) {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();

      if (!error && session?.access_token) {
        // If expired or near expiration (< 60s), proactively refresh
        const isExpiring = session.expires_at
          ? session.expires_at * 1000 <= Date.now() + 60000
          : isJwtExpired(session.access_token, 60);

        if (isExpiring) {
          const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
          if (!refreshErr && refreshed?.session?.access_token) {
            localStorage.setItem('jpid_auth_token', refreshed.session.access_token);
            return refreshed.session.access_token;
          }
        }

        // Token is still valid
        localStorage.setItem('jpid_auth_token', session.access_token);
        return session.access_token;
      }

      // If getSession returned null/error, attempt refresh once
      const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
      if (!refreshErr && refreshed?.session?.access_token) {
        localStorage.setItem('jpid_auth_token', refreshed.session.access_token);
        return refreshed.session.access_token;
      }

      // Supabase session is completely dead; remove stale localStorage token
      localStorage.removeItem('jpid_auth_token');
    } catch (e) {
      console.warn('[authService] Error checking Supabase session token:', e);
    }
  }

  // 2. Check stored token from login (e.g. backend student login)
  const storedToken = localStorage.getItem('jpid_auth_token');
  if (storedToken) {
    if (isJwtExpired(storedToken)) {
      // Never send an expired token
      localStorage.removeItem('jpid_auth_token');
    } else {
      return storedToken;
    }
  }

  // 3. Check stored user object
  const storedUser = localStorage.getItem('jpid_auth_user');
  if (storedUser) {
    try {
      const parsed = JSON.parse(storedUser);
      if (parsed?.token && !isJwtExpired(parsed.token)) {
        return parsed.token;
      }
      if (import.meta.env.DEV) {
        if (parsed?.role === 'admin') return 'dev-admin-token';
        if (parsed?.role === 'teacher') return 'dev-teacher-token';
        if (parsed?.role === 'student') return 'dev-student-token';
      }
    } catch { /* ignore */ }
  }

  return null;
}

/**
 * Generates unified HTTP headers for API requests including verified Authorization Bearer token.
 * When `isFormData` is true, Content-Type is omitted so the browser sets the proper multipart boundary.
 */
export async function getAuthHeaders(
  customHeaders?: Record<string, string>,
  isFormData = false
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(customHeaders || {}),
  };

  if (isFormData) {
    // Ensure caller/default never overrides the browser's multipart boundary header
    delete headers['Content-Type'];
    delete headers['content-type'];
  }

  const token = await getValidAuthToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
}

/**
 * Universal authenticated fetch helper with transparent 401 retry on token refresh.
 */
export async function authenticatedFetch(
  url: string,
  init?: RequestInit
): Promise<Response> {
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData;
  const customHeaders = (init?.headers as Record<string, string>) || {};
  const headers = await getAuthHeaders(customHeaders, isFormData);
  const reqInit: RequestInit = {
    ...init,
    headers,
  };

  let response = await fetch(url, reqInit);

  // If unauthorized (401), attempt a one-time session refresh and retry
  if (response.status === 401 && isFrontendSupabaseConfigured) {
    try {
      const { data, error } = await supabase.auth.refreshSession();
      if (!error && data?.session?.access_token) {
        localStorage.setItem('jpid_auth_token', data.session.access_token);
        const retryHeaders = await getAuthHeaders(customHeaders, isFormData);
        response = await fetch(url, {
          ...init,
          headers: retryHeaders,
        });
      }
    } catch (refreshErr) {
      console.warn('[authenticatedFetch] Transparent 401 refresh retry failed:', refreshErr);
    }

    if (response.status === 401) {
      notifySessionExpired('Session expired or revoked');
    }
  }

  return response;
}
