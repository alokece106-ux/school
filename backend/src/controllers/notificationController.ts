// ============================================
// JPID PUBLIC SCHOOL — Notification Controller
// ============================================
// Strict role-based authorization & validation for:
// - User notification inbox, mark-read, delete
// - Web Push subscription registration & management
// - User notification category/push preferences
// - Admin manual/scheduled broadcasts, history & analytics
// ============================================

import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/adminAuthMiddleware.js';
import { NotificationService } from '../services/notificationService.js';
import { PushService } from '../services/pushService.js';
import {
  ALL_NOTIFICATION_CATEGORIES,
  type NotificationCategory,
  type NotificationTargetType,
} from '../types/notificationTypes.js';

const VALID_TARGET_TYPES: NotificationTargetType[] = [
  'individual',
  'all_students',
  'all_teachers',
  'all_admins',
  'class',
  'student',
  'teacher',
  'admin',
  'all',
];

export class NotificationController {
  /**
   * GET /api/notifications/vapid-public-key
   * Returns only the public VAPID key safe for browser subscription.
   */
  static getVapidPublicKey(_req: Request, res: Response): void {
    const publicKey = PushService.getPublicVapidKey();
    res.status(200).json({
      success: true,
      publicKey,
      configured: Boolean(publicKey),
    });
  }

  /**
   * GET /api/notifications
   * Lists authenticated user's own notifications.
   */
  static async listMyNotifications(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id || req.profile?.user_id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized.' });
        return;
      }

      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const unreadOnly = req.query.unreadOnly === 'true';
      const includeArchived = req.query.includeArchived === 'true';
      const page = req.query.page ? parseInt(String(req.query.page), 10) : 1;
      const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 30;

      const result = await NotificationService.getUserNotifications(userId, {
        category,
        unreadOnly,
        includeArchived,
        page: isNaN(page) ? 1 : page,
        limit: isNaN(limit) ? 30 : limit,
      });

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err: any) {
      console.error('[NotificationController.listMyNotifications]', err);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve notifications.',
      });
    }
  }

  /**
   * GET /api/notifications/unread-count
   */
  static async getUnreadCount(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id || req.profile?.user_id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized.' });
        return;
      }

      const unreadCount = await NotificationService.getUnreadCount(userId);
      res.status(200).json({ success: true, unreadCount });
    } catch (err: any) {
      console.error('[NotificationController.getUnreadCount]', err);
      res.status(500).json({ success: false, message: 'Failed to retrieve unread count.' });
    }
  }

  /**
   * PATCH /api/notifications/:id/read
   */
  static async markAsRead(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id || req.profile?.user_id;
      const notificationId = String(req.params.id || '').trim();
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized.' });
        return;
      }
      if (!notificationId) {
        res.status(400).json({ success: false, message: 'Notification ID is required.' });
        return;
      }

      const updated = await NotificationService.markAsRead(userId, notificationId);
      if (!updated) {
        res.status(404).json({ success: false, message: 'Notification not found.' });
        return;
      }

      res.status(200).json({ success: true, message: 'Notification marked as read.' });
    } catch (err: any) {
      console.error('[NotificationController.markAsRead]', err);
      res.status(500).json({ success: false, message: 'Failed to mark notification as read.' });
    }
  }

  /**
   * PATCH /api/notifications/read-all
   */
  static async markAllAsRead(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id || req.profile?.user_id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized.' });
        return;
      }

      const updatedCount = await NotificationService.markAllAsRead(userId);
      res.status(200).json({
        success: true,
        updatedCount,
        message: 'All notifications marked as read.',
      });
    } catch (err: any) {
      console.error('[NotificationController.markAllAsRead]', err);
      res.status(500).json({ success: false, message: 'Failed to mark notifications as read.' });
    }
  }

  /**
   * DELETE /api/notifications/:id
   */
  static async deleteNotification(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id || req.profile?.user_id;
      const notificationId = String(req.params.id || '').trim();
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized.' });
        return;
      }
      if (!notificationId) {
        res.status(400).json({ success: false, message: 'Notification ID is required.' });
        return;
      }

      const deleted = await NotificationService.deleteNotification(userId, notificationId);
      if (!deleted) {
        res.status(404).json({ success: false, message: 'Notification not found.' });
        return;
      }

      res.status(200).json({ success: true, message: 'Notification deleted.' });
    } catch (err: any) {
      console.error('[NotificationController.deleteNotification]', err);
      res.status(500).json({ success: false, message: 'Failed to delete notification.' });
    }
  }

  /**
   * GET /api/notifications/preferences
   */
  static async getPreferences(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id || req.profile?.user_id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized.' });
        return;
      }

      const [preferences, subscriptions] = await Promise.all([
        NotificationService.getPreferences(userId),
        PushService.getUserSubscriptions(userId),
      ]);

      res.status(200).json({
        success: true,
        data: {
          preferences,
          subscriptions,
        },
      });
    } catch (err: any) {
      console.error('[NotificationController.getPreferences]', err);
      res.status(500).json({ success: false, message: 'Failed to retrieve notification preferences.' });
    }
  }

  /**
   * PUT /api/notifications/preferences
   */
  static async updatePreferences(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id || req.profile?.user_id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized.' });
        return;
      }

      const { pushEnabled, categoryPreferences } = req.body || {};
      const updated = await NotificationService.updatePreferences(userId, {
        pushEnabled,
        categoryPreferences,
      });

      res.status(200).json({
        success: true,
        data: updated,
        message: 'Notification preferences saved.',
      });
    } catch (err: any) {
      console.error('[NotificationController.updatePreferences]', err);
      res.status(500).json({ success: false, message: 'Failed to update notification preferences.' });
    }
  }

  /**
   * POST /api/notifications/prompt-dismissed
   */
  static async dismissPrompt(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id || req.profile?.user_id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized.' });
        return;
      }

      const updated = await NotificationService.recordPromptDismissal(userId);
      res.status(200).json({ success: true, data: updated });
    } catch (err: any) {
      console.error('[NotificationController.dismissPrompt]', err);
      res.status(500).json({ success: false, message: 'Failed to save prompt dismissal.' });
    }
  }

  /**
   * POST /api/notifications/push-subscriptions
   */
  static async subscribePush(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id || req.profile?.user_id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized.' });
        return;
      }

      const userAgent = req.headers['user-agent'] || undefined;
      const result = await PushService.registerSubscription(userId, req.body, userAgent);

      if (!result.success) {
        res.status(400).json({ success: false, message: result.error });
        return;
      }

      res.status(201).json({
        success: true,
        data: result.subscription,
        message: 'Push notification subscription active.',
      });
    } catch (err: any) {
      console.error('[NotificationController.subscribePush]', err);
      res.status(500).json({ success: false, message: 'Failed to register push subscription.' });
    }
  }

  /**
   * DELETE /api/notifications/push-subscriptions
   */
  static async unsubscribePush(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id || req.profile?.user_id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized.' });
        return;
      }

      const endpoint =
        typeof req.body?.endpoint === 'string'
          ? req.body.endpoint
          : typeof req.query.endpoint === 'string'
          ? req.query.endpoint
          : undefined;

      const result = await PushService.unregisterSubscription(userId, endpoint);
      res.status(200).json({
        success: result.success,
        removedCount: result.removedCount,
        message: 'Push subscription removed.',
      });
    } catch (err: any) {
      console.error('[NotificationController.unsubscribePush]', err);
      res.status(500).json({ success: false, message: 'Failed to remove push subscription.' });
    }
  }

  /**
   * POST /api/notifications/test-self
   * Sends a harmless test notification strictly to the authenticated user's own account.
   */
  static async sendSelfTest(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id || req.profile?.user_id;
      const role = req.profile?.role;
      if (!userId || !role) {
        res.status(401).json({ success: false, message: 'Unauthorized.' });
        return;
      }

      const redirectUrl =
        role === 'admin'
          ? '/admin/notifications'
          : role === 'teacher'
          ? '/teacher/profile'
          : '/student/dashboard';

      const result = await NotificationService.dispatchNotification({
        title: 'Test Notification — JPID Public School',
        message: 'Your in-app and browser push notifications are working properly on this device.',
        category: 'announcements',
        targetType: 'individual',
        recipientUserIds: [userId],
        redirectUrl,
        priority: 'normal',
      });

      res.status(200).json({
        success: true,
        data: result,
        message: 'Test notification dispatched to your account.',
      });
    } catch (err: any) {
      console.error('[NotificationController.sendSelfTest]', err);
      res.status(500).json({ success: false, message: 'Failed to dispatch test notification.' });
    }
  }

  // ============================================
  // ADMIN-ONLY ENDPOINTS
  // ============================================

  /**
   * POST /api/notifications/admin/send
   */
  static async adminSendNotification(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        title,
        message,
        category,
        targetType,
        recipientId,
        recipientUserIds,
        targetClassId,
        targetSectionId,
        redirectUrl,
        priority,
        scheduledFor,
      } = req.body || {};

      if (!title || typeof title !== 'string' || !title.trim()) {
        res.status(400).json({ success: false, message: 'Notification title is required.' });
        return;
      }
      if (!message || typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ success: false, message: 'Notification message is required.' });
        return;
      }
      if (!ALL_NOTIFICATION_CATEGORIES.includes(category as NotificationCategory)) {
        res.status(400).json({ success: false, message: 'Invalid notification category.' });
        return;
      }
      if (!VALID_TARGET_TYPES.includes(targetType as NotificationTargetType)) {
        res.status(400).json({ success: false, message: 'Invalid target audience type.' });
        return;
      }

      const targetIds: string[] = Array.isArray(recipientUserIds)
        ? recipientUserIds
        : typeof recipientId === 'string' && recipientId.trim()
        ? [recipientId.trim()]
        : [];

      if (['student', 'teacher', 'admin', 'individual'].includes(targetType) && targetIds.length === 0) {
        res.status(400).json({
          success: false,
          message: 'Please select a specific target recipient.',
        });
        return;
      }

      if (targetType === 'class' && (!targetClassId || typeof targetClassId !== 'string')) {
        res.status(400).json({
          success: false,
          message: 'Please select a target class.',
        });
        return;
      }

      const result = await NotificationService.dispatchNotification(
        {
          title: title.trim(),
          message: message.trim(),
          category,
          targetType,
          recipientUserIds: targetIds,
          targetClassId,
          targetSectionId,
          redirectUrl: typeof redirectUrl === 'string' ? redirectUrl.trim() : undefined,
          priority: priority || 'normal',
          scheduledFor: typeof scheduledFor === 'string' && scheduledFor.trim() ? scheduledFor.trim() : undefined,
          createdByUserId: req.user?.id || req.profile?.user_id,
        },
        { createCampaignRecord: true }
      );

      if (!result.success) {
        res.status(400).json({ success: false, message: result.error });
        return;
      }

      res.status(201).json({
        success: true,
        data: result,
        message: result.scheduled
          ? 'Notification scheduled successfully.'
          : result.totalRecipients === 0
          ? 'No active portal accounts found for the selected target audience.'
          : `Notification sent to ${result.inAppCreated} recipient(s) (${result.pushSent} push delivered).`,
      });
    } catch (err: any) {
      console.error('[NotificationController.adminSendNotification]', err);
      res.status(500).json({ success: false, message: 'Failed to send administrative notification.' });
    }
  }

  /**
   * GET /api/notifications/admin/campaigns
   */
  static async getAdminCampaigns(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const includeArchived = req.query.includeArchived === 'true';
      const page = req.query.page ? parseInt(String(req.query.page), 10) : 1;
      const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 25;

      const result = await NotificationService.getAdminCampaigns({
        status,
        category,
        includeArchived,
        page: isNaN(page) ? 1 : page,
        limit: isNaN(limit) ? 25 : limit,
      });

      res.status(200).json({ success: true, data: result });
    } catch (err: any) {
      console.error('[NotificationController.getAdminCampaigns]', err);
      res.status(500).json({ success: false, message: 'Failed to retrieve notification history.' });
    }
  }

  /**
   * GET /api/notifications/admin/stats
   */
  static async getAdminStats(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const stats = await NotificationService.getAdminStats();
      res.status(200).json({ success: true, data: stats });
    } catch (err: any) {
      console.error('[NotificationController.getAdminStats]', err);
      res.status(500).json({ success: false, message: 'Failed to retrieve notification statistics.' });
    }
  }

  /**
   * GET /api/notifications/admin/targets
   */
  static async getAdminTargets(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const targets = await NotificationService.getAdminTargetOptions();
      res.status(200).json({ success: true, data: targets });
    } catch (err: any) {
      console.error('[NotificationController.getAdminTargets]', err);
      res.status(500).json({ success: false, message: 'Failed to load recipient directory.' });
    }
  }

  /**
   * PATCH /api/notifications/admin/campaigns/:id/archive
   */
  static async archiveOrCancelCampaign(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = String(req.params.id || '').trim();
      const action = req.body?.action === 'cancel' ? 'cancel' : 'archive';
      if (!id) {
        res.status(400).json({ success: false, message: 'Campaign ID is required.' });
        return;
      }

      const result = await NotificationService.updateCampaignStatus(id, action);
      if (!result.success) {
        res.status(400).json({ success: false, message: result.error });
        return;
      }

      res.status(200).json({
        success: true,
        message: action === 'cancel' ? 'Scheduled notification cancelled.' : 'Notification archived.',
      });
    } catch (err: any) {
      console.error('[NotificationController.archiveOrCancelCampaign]', err);
      res.status(500).json({ success: false, message: 'Failed to update notification campaign.' });
    }
  }

  /**
   * DELETE /api/notifications/admin/campaigns/:id
   */
  static async deleteCampaign(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = String(req.params.id || '').trim();
      if (!id) {
        res.status(400).json({ success: false, message: 'Campaign ID is required.' });
        return;
      }

      const result = await NotificationService.updateCampaignStatus(id, 'delete');
      if (!result.success) {
        res.status(400).json({ success: false, message: result.error });
        return;
      }

      res.status(200).json({
        success: true,
        message: 'Notification campaign and associated inbox entries deleted.',
      });
    } catch (err: any) {
      console.error('[NotificationController.deleteCampaign]', err);
      res.status(500).json({ success: false, message: 'Failed to delete notification campaign.' });
    }
  }

  /**
   * POST /api/notifications/admin/process-scheduled
   */
  static async processScheduled(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const processedCount = await NotificationService.processDueScheduledCampaigns();
      res.status(200).json({
        success: true,
        processedCount,
        message: `Processed ${processedCount} scheduled notification(s).`,
      });
    } catch (err: any) {
      console.error('[NotificationController.processScheduled]', err);
      res.status(500).json({ success: false, message: 'Failed to process scheduled notifications.' });
    }
  }
}
