// ============================================
// JPID PUBLIC SCHOOL — Notification API Routes
// ============================================

import { Router } from 'express';
import { requireAuth, requireAdminAuth } from '../middleware/adminAuthMiddleware.js';
import { NotificationController } from '../controllers/notificationController.js';

const router = Router();

// Public VAPID key endpoint (exposes ONLY public key)
router.get('/vapid-public-key', NotificationController.getVapidPublicKey);

// Authenticated User Routes (Student, Teacher, Admin — strictly scoped to req.user.id)
router.get('/', requireAuth, NotificationController.listMyNotifications);
router.get('/unread-count', requireAuth, NotificationController.getUnreadCount);
router.patch('/read-all', requireAuth, NotificationController.markAllAsRead);
router.patch('/:id/read', requireAuth, NotificationController.markAsRead);
router.delete('/:id', requireAuth, NotificationController.deleteNotification);

router.get('/preferences', requireAuth, NotificationController.getPreferences);
router.put('/preferences', requireAuth, NotificationController.updatePreferences);
router.post('/prompt-dismissed', requireAuth, NotificationController.dismissPrompt);

router.post('/push-subscriptions', requireAuth, NotificationController.subscribePush);
router.delete('/push-subscriptions', requireAuth, NotificationController.unsubscribePush);
router.post('/test-self', requireAuth, NotificationController.sendSelfTest);

// Admin-Only Notification Management & Telemetry Routes
router.post('/admin/send', requireAdminAuth, NotificationController.adminSendNotification);
router.get('/admin/campaigns', requireAdminAuth, NotificationController.getAdminCampaigns);
router.get('/admin/stats', requireAdminAuth, NotificationController.getAdminStats);
router.get('/admin/targets', requireAdminAuth, NotificationController.getAdminTargets);
router.patch('/admin/campaigns/:id/archive', requireAdminAuth, NotificationController.archiveOrCancelCampaign);
router.delete('/admin/campaigns/:id', requireAdminAuth, NotificationController.deleteCampaign);
router.post('/admin/process-scheduled', requireAdminAuth, NotificationController.processScheduled);

export default router;
