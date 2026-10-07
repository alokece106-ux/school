// ============================================
// JPID PUBLIC SCHOOL — Student Auth Routes
// ============================================
// Student-facing authenticated endpoints for password change.
// Guarded by requireRole(['student']).
// ============================================

import { Router } from 'express';
import { requireRole } from '../middleware/adminAuthMiddleware.js';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import type { AuthenticatedRequest } from '../middleware/adminAuthMiddleware.js';
import type { Response } from 'express';

const router = Router();

/**
 * POST /api/auth/change-password
 * Allows an authenticated student to change their password.
 * Clears the must_change_password flag in auth user_metadata after success.
 */
router.post(
  '/change-password',
  requireRole(['student']),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { newPassword } = req.body || {};

      if (!newPassword || typeof newPassword !== 'string' || newPassword.trim().length < 8) {
        res.status(400).json({
          success: false,
          message: 'New password must be at least 8 characters.',
        });
        return;
      }

      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized.' });
        return;
      }

      if (!isSupabaseConfigured) {
        res.status(500).json({ success: false, message: 'Auth service not configured.' });
        return;
      }

      // Update password via admin API
      const { error: pwdErr } = await supabase.auth.admin.updateUserById(userId, {
        password: newPassword.trim(),
        user_metadata: {
          must_change_password: false,
        },
      });

      if (pwdErr) {
        console.error('[AUTH] change-password failed:', pwdErr.message);
        res.status(400).json({
          success: false,
          message: 'Failed to update password: ' + pwdErr.message,
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: 'Password changed successfully. Please log in with your new password.',
      });
    } catch (err: any) {
      console.error('[AUTH] Unexpected error in change-password:', err);
      res.status(500).json({
        success: false,
        message: 'Internal server error during password change.',
      });
    }
  }
);

export default router;
