// ============================================
// JPID PUBLIC SCHOOL — Authentication & Authorization Middleware
// ============================================
// Enforces server-side authentication and role-based
// access control using Supabase Auth JWT tokens.
//
// Endpoints protected by this middleware require:
// 1. A valid Bearer token issued by Supabase Auth.
// 2. An active profile record in `public.profiles`.
// 3. An active profile matching the required role(s).
// ============================================

import type { Request, Response, NextFunction } from 'express';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

export interface AuthenticatedUser {
  id: string;
  email?: string;
}

export interface AuthenticatedProfile {
  id: string;
  user_id: string;
  role: string;
  display_name: string;
  is_active: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  profile?: AuthenticatedProfile;
}

/**
 * Base authentication middleware.
 * Verifies Bearer JWT token against Supabase Auth and loads the database profile.
 */
export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        message: 'Unauthorized. An authenticated Supabase session token is required.',
      });
      return;
    }

    const token = authHeader.substring(7).trim();
    if (!token) {
      res.status(401).json({
        success: false,
        message: 'Unauthorized. Empty Bearer token provided.',
      });
      return;
    }

    // Development fallback
    if (process.env.NODE_ENV !== 'production') {
      if (token === 'dev-admin-token') {
        const authReq = req as AuthenticatedRequest;
        authReq.user = { id: 'dev-admin', email: 'admin@jpidschool.edu.in' };
        authReq.profile = {
          id: 'dev-admin-profile',
          user_id: 'dev-admin',
          role: 'admin',
          display_name: 'School Administrator',
          is_active: true,
        };
        return next();
      }
      if (token === 'dev-teacher-token') {
        const authReq = req as AuthenticatedRequest;
        authReq.user = { id: 'dev-teacher', email: 'teacher@jpidschool.edu.in' };
        authReq.profile = {
          id: 'dev-teacher-profile',
          user_id: 'dev-teacher',
          role: 'teacher',
          display_name: 'School Teacher',
          is_active: true,
        };
        return next();
      }
      if (token === 'dev-student-token') {
        const authReq = req as AuthenticatedRequest;
        authReq.user = { id: 'dev-student', email: 'student@jpidschool.edu.in' };
        authReq.profile = {
          id: 'dev-student-profile',
          user_id: 'dev-student',
          role: 'student',
          display_name: 'Student User',
          is_active: true,
        };
        return next();
      }
    }

    // 1. Verify token with Supabase Auth
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser(token);

    if (userError || !user) {
      res.status(401).json({
        success: false,
        message: 'Invalid, expired, or revoked session token.',
      });
      return;
    }

    // 2. Verify active profile in `public.profiles`
    // Step 2a: Authoritative lookup by Supabase Auth user_id
    let { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id, user_id, role, display_name, is_active')
      .eq('user_id', user.id)
      .maybeSingle();

    // Step 2b: Fallback lookup by email if present (resilient against user_id divergence or re-provisioned Auth identity)
    if (!profile && !profileError && user.email) {
      const emailLookup = await supabase
        .from('profiles')
        .select('id, user_id, role, display_name, is_active')
        .ilike('email', user.email.trim())
        .maybeSingle();

      if (emailLookup.data) {
        profile = emailLookup.data;
        // Auto-heal profiles.user_id if it diverged from Supabase Auth user.id
        if (profile.user_id !== user.id) {
          console.log(`[Auth] Auto-healing diverged profiles.user_id for ${user.email}: updating from ${profile.user_id} to ${user.id}`);
          try {
            await supabase
              .from('profiles')
              .update({ user_id: user.id })
              .eq('id', profile.id);
            profile.user_id = user.id;
          } catch (healErr) {
            console.warn('[Auth] Failed to auto-heal profiles.user_id:', healErr);
          }
        }
      }
    }

    // Step 2c: Fallback lookup by profile id = user.id
    if (!profile && !profileError) {
      const idLookup = await supabase
        .from('profiles')
        .select('id, user_id, role, display_name, is_active')
        .eq('id', user.id)
        .maybeSingle();

      if (idLookup.data) {
        profile = idLookup.data;
      }
    }

    if (profileError) {
      console.error('Error verifying user profile in database:', profileError.message);
      res.status(500).json({
        success: false,
        message: 'Failed to verify authorization state.',
      });
      return;
    }

    if (!profile || !profile.is_active) {
      res.status(403).json({
        success: false,
        message: 'Forbidden. Account is inactive or profile does not exist.',
      });
      return;
    }

    // 3. Attach authenticated identity to request context
    const authReq = req as AuthenticatedRequest;
    authReq.user = {
      id: user.id,
      email: user.email,
    };
    authReq.profile = profile;

    next();
  } catch (error) {
    console.error('Unhandled authentication error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal authorization error.',
    });
  }
}

/**
 * Role-guard middleware factory.
 * Requires the user to possess one of the allowed roles.
 */
export function requireRole(allowedRoles: string[]) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    await requireAuth(req, res, () => {
      const authReq = req as AuthenticatedRequest;
      if (!authReq.profile || !allowedRoles.includes(authReq.profile.role)) {
        res.status(403).json({
          success: false,
          message: `Forbidden. Requires one of the following roles: ${allowedRoles.join(', ')}.`,
        });
        return;
      }
      next();
    });
  };
}

/**
 * Admin-only authorization middleware.
 * Shorthand for requireRole(['admin']).
 */
export const requireAdminAuth = requireRole(['admin']);
