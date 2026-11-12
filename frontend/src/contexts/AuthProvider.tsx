// ============================================
// JPID PUBLIC SCHOOL — Auth Provider
// ============================================
// Real Supabase Auth context provider.
// Automatically restores sessions, listens to auth state changes,
// resolves database roles, and provides seamless authentication state.
// ============================================

import {
  createContext,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { AuthUser, UserRole, StudentRecord } from '../types';
import { supabase, isFrontendSupabaseConfigured } from '../lib/supabase';
import {
  login as authLogin,
  logout as authLogout,
  getCurrentSessionUser,
  resolveUserProfile,
  type LoginResult,
} from '../services/auth/authService';

// ---------- Context Value ----------
interface AuthContextValue {
  /** Current authenticated user, or null for guest */
  user: AuthUser | null;
  /** Whether the user is authenticated */
  isAuthenticated: boolean;
  /** Whether the initial session is being restored */
  isLoading: boolean;
  /** True when the authenticated student must change their password */
  mustChangePassword: boolean;
  /** Login with credentials. Returns result from auth service. */
  login: (role: UserRole, identifier: string, password: string) => Promise<LoginResult>;
  /** Log out the current user */
  logout: () => Promise<void>;
  /** Open the login modal. Optionally set intendedPath for return-to-destination. */
  openLoginModal: (intendedPath?: string) => void;
  /** Close the login modal */
  closeLoginModal: () => void;
  /** Whether the login modal is currently open */
  isLoginModalOpen: boolean;
  /** The path the user was trying to reach before being asked to log in */
  intendedPath: string | null;
  /** Update the student record (e.g. after photo upload). Scoped to current user. */
  updateStudentRecord: (updates: Partial<StudentRecord>) => void;
  /** Clear the mustChangePassword flag after student has changed their password */
  clearMustChangePassword: () => void;
}

export const AuthContext = createContext<AuthContextValue>({
  user: null,
  isAuthenticated: false,
  isLoading: true,
  mustChangePassword: false,
  login: async () => ({ success: false, error: 'auth.error.noProvider' }),
  logout: async () => {},
  openLoginModal: () => {},
  closeLoginModal: () => {},
  isLoginModalOpen: false,
  intendedPath: null,
  updateStudentRecord: () => {},
  clearMustChangePassword: () => {},
});

// ---------- Provider ----------
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [intendedPath, setIntendedPath] = useState<string | null>(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);

  const isAuthenticated = user !== null;

  // Restore session & listen for Supabase auth state changes
  useEffect(() => {
    let isMounted = true;

    async function initSession() {
      try {
        const sessionUser = await getCurrentSessionUser();
        if (isMounted && sessionUser) {
          setUser(sessionUser);
          if (sessionUser.mustChangePassword) {
            setMustChangePassword(true);
          }
        }
      } catch (err) {
        console.error('Failed to restore initial Supabase session:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    initSession();

    if (!isFrontendSupabaseConfigured) return;

    // Listen for sign in, sign out, token refresh
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!isMounted) return;

      if (event === 'TOKEN_REFRESHED' && session?.access_token) {
        localStorage.setItem('jpid_auth_token', session.access_token);
      } else if ((event === 'SIGNED_IN' || event === 'USER_UPDATED') && session?.user) {
        if (session.access_token) {
          localStorage.setItem('jpid_auth_token', session.access_token);
        }
        const profileUser = await resolveUserProfile(session.user.id);
        if (isMounted) {
          setUser((prev) => {
            if (!profileUser) {
              // Preserve existing authoritative session user (e.g. from backend teacher-login)
              // if anon RLS profile lookup fails during setSession synchronization.
              if (prev && prev.userId === session.user.id) {
                return prev;
              }
              try {
                const cachedRaw = localStorage.getItem('jpid_auth_user');
                if (cachedRaw) {
                  const cached = JSON.parse(cachedRaw);
                  if (cached?.userId === session.user.id) {
                    return cached;
                  }
                }
              } catch { /* ignore parse errors */ }
              return null;
            }
            if (prev && prev.userId === profileUser.userId && prev.teacherRecord && profileUser.teacherRecord) {
              return {
                ...profileUser,
                teacherRecord: {
                  ...prev.teacherRecord,
                  ...profileUser.teacherRecord,
                },
              };
            }
            return profileUser;
          });
        }
      } else if (event === 'SIGNED_OUT') {
        localStorage.removeItem('jpid_auth_token');
        localStorage.removeItem('jpid_auth_user');
        if (isMounted) {
          setUser(null);
        }
      }
    });

    const handleSessionExpired = () => {
      if (!isMounted) return;
      localStorage.removeItem('jpid_auth_token');
      localStorage.removeItem('jpid_auth_user');
      setUser(null);
    };

    window.addEventListener('jpid:session-expired', handleSessionExpired);

    return () => {
      isMounted = false;
      subscription.unsubscribe();
      window.removeEventListener('jpid:session-expired', handleSessionExpired);
    };
  }, []);

  const login = useCallback(
    async (role: UserRole, identifier: string, password: string): Promise<LoginResult> => {
      const result = await authLogin({ role, identifier, password });
      if (result.success && result.user) {
        setUser(result.user);
        setMustChangePassword(result.mustChangePassword === true);
      }
      return result;
    },
    [],
  );

  const logout = useCallback(async () => {
    await authLogout();
    setUser(null);
  }, []);

  const openLoginModal = useCallback((path?: string) => {
    if (path) setIntendedPath(path);
    setIsLoginModalOpen(true);
  }, []);

  const closeLoginModal = useCallback(() => {
    setIsLoginModalOpen(false);
    setIntendedPath(null);
  }, []);

  const updateStudentRecord = useCallback((updates: Partial<StudentRecord>) => {
    setUser((prev) => {
      if (!prev || !prev.studentRecord) return prev;
      return {
        ...prev,
        studentRecord: { ...prev.studentRecord, ...updates },
      };
    });
  }, []);

  const clearMustChangePassword = useCallback(() => {
    setMustChangePassword(false);
    setUser((prev) => prev ? { ...prev, mustChangePassword: false } : prev);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isLoading,
        mustChangePassword,
        login,
        logout,
        openLoginModal,
        closeLoginModal,
        isLoginModalOpen,
        intendedPath,
        updateStudentRecord,
        clearMustChangePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
