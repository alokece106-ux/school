// ============================================
// JPID PUBLIC SCHOOL — Complete Notification System Test Suite
// ============================================
// Tests:
// 1. Public VAPID key safety (no private key leak)
// 2. Role-based authorization (401 unauth, 403 student/teacher on admin routes)
// 3. Push subscription validation & multi-device registration per user
// 4. Privacy-safe lock-screen payload scrubbing
// 5. Event deduplication via eventKey
// 6. Category preferences vs mandatory security/admin categories + in-app preservation
// 7. Inbox read, mark-all-read, delete & cross-user isolation
// 8. Admin scheduling, campaign lifecycle & event workflow triggers
// ============================================

process.env.NODE_ENV = 'test';
process.env.NOTIFICATION_OFFLINE_TEST = 'true';

import assert from 'node:assert';
import { EventEmitter } from 'node:events';
import app from '../server.js';
import { NotificationService } from '../services/notificationService.js';
import { PushService, buildPrivacySafePushPayload } from '../services/pushService.js';

function request(
  appInstance: any,
  options: {
    method: string;
    url: string;
    headers?: Record<string, string>;
    body?: any;
  }
): Promise<{ status: number; headers: Record<string, any>; body: any }> {
  return new Promise((resolve) => {
    const req: any = new EventEmitter();
    req.method = options.method.toUpperCase();
    const parsedUrl = new URL(options.url, 'http://localhost');
    req.url = options.url;
    req.headers = {
      host: 'localhost',
      'content-type': 'application/json',
      ...Object.fromEntries(
        Object.entries(options.headers || {}).map(([k, v]) => [k.toLowerCase(), v])
      ),
    };
    req.query = Object.fromEntries(parsedUrl.searchParams.entries());
    req.body = options.body;
    req.connection = { remoteAddress: '127.0.0.1' };
    req.socket = req.connection;

    let resBody = '';
    const resHeaders: Record<string, any> = {};
    const res: any = new EventEmitter();
    res.statusCode = 200;
    res.setHeader = (key: string, value: any) => {
      resHeaders[key.toLowerCase()] = value;
    };
    res.getHeader = (key: string) => resHeaders[key.toLowerCase()];
    res.status = (code: number) => {
      res.statusCode = code;
      return res;
    };
    res.json = (data: any) => {
      res.setHeader('content-type', 'application/json');
      resBody = JSON.stringify(data);
      res.emit('finish');
      resolve({ status: res.statusCode, headers: resHeaders, body: data });
    };
    res.send = (data: any) => {
      if (typeof data === 'object') return res.json(data);
      resBody = String(data);
      res.emit('finish');
      resolve({ status: res.statusCode, headers: resHeaders, body: resBody });
    };
    res.end = (chunk: any) => {
      if (chunk) resBody += chunk;
      res.emit('finish');
      try {
        resolve({ status: res.statusCode, headers: resHeaders, body: JSON.parse(resBody) });
      } catch {
        resolve({ status: res.statusCode, headers: resHeaders, body: resBody });
      }
    };

    appInstance.handle(req, res);
  });
}

const ADMIN_HEADERS = { Authorization: 'Bearer dev-admin-token' };
const TEACHER_HEADERS = { Authorization: 'Bearer dev-teacher-token' };
const STUDENT_HEADERS = { Authorization: 'Bearer dev-student-token' };

async function runNotificationTests() {
  console.log('================================================================');
  console.log('🔔 JPID PUBLIC SCHOOL — NOTIFICATION SYSTEM VERIFICATION SUITE');
  console.log('================================================================\n');

  NotificationService._resetTestState();
  PushService._getTestStore().clear();

  // 1. Public VAPID Key Check
  console.log('[1] Testing VAPID public key endpoint...');
  const vapidRes = await request(app, {
    method: 'GET',
    url: '/api/notifications/vapid-public-key',
  });
  assert.strictEqual(vapidRes.status, 200);
  assert.strictEqual(vapidRes.body.success, true);
  assert.strictEqual(
    JSON.stringify(vapidRes.body).includes('privateKey'),
    false,
    'Private VAPID key must never appear in API response'
  );
  console.log('  ✓ VAPID endpoint returns public key only (zero private key leakage)');

  // 2. Authorization & Role-Based Access Control
  console.log('[2] Testing authentication and RBAC enforcement...');
  const unauthRes = await request(app, { method: 'GET', url: '/api/notifications' });
  assert.strictEqual(unauthRes.status, 401, 'Unauthenticated inbox request must return 401');

  const studentAdminSend = await request(app, {
    method: 'POST',
    url: '/api/notifications/admin/send',
    headers: STUDENT_HEADERS,
    body: {
      title: 'Unauthorized',
      message: 'Should fail',
      category: 'announcements',
      targetType: 'all_students',
    },
  });
  assert.strictEqual(studentAdminSend.status, 403, 'Student must get 403 on admin send');

  const teacherAdminStats = await request(app, {
    method: 'GET',
    url: '/api/notifications/admin/stats',
    headers: TEACHER_HEADERS,
  });
  assert.strictEqual(teacherAdminStats.status, 403, 'Teacher must get 403 on admin stats');
  console.log('  ✓ 401/403 guards strictly enforced for unauthenticated, student & teacher requests');

  // 3. Push Subscription Validation & Multi-Device Support
  console.log('[3] Testing Web Push subscription validation & multi-device registration...');
  const badSubRes = await request(app, {
    method: 'POST',
    url: '/api/notifications/push-subscriptions',
    headers: STUDENT_HEADERS,
    body: {
      endpoint: 'http://insecure.example.com/push',
      keys: { p256dh: 'validlengthcryptokey123456', auth: 'authkey123' },
    },
  });
  assert.strictEqual(badSubRes.status, 400, 'Non-HTTPS subscription endpoint must be rejected');

  // Device 1: Desktop Chrome
  const subDesktop = await request(app, {
    method: 'POST',
    url: '/api/notifications/push-subscriptions',
    headers: STUDENT_HEADERS,
    body: {
      endpoint: 'https://fcm.googleapis.com/fcm/send/desktop-device-token',
      keys: { p256dh: 'BDesktopKey1234567890abcdef', auth: 'authDesktop123' },
      platform: 'desktop',
      deviceLabel: 'Desktop Chrome',
    },
  });
  assert.strictEqual(subDesktop.status, 201);

  // Device 2: Android Chrome
  const subAndroid = await request(app, {
    method: 'POST',
    url: '/api/notifications/push-subscriptions',
    headers: STUDENT_HEADERS,
    body: {
      endpoint: 'https://fcm.googleapis.com/fcm/send/android-device-token',
      keys: { p256dh: 'BAndroidKey1234567890abcdef', auth: 'authAndroid123' },
      platform: 'android',
      deviceLabel: 'Android Chrome',
    },
  });
  assert.strictEqual(subAndroid.status, 201);

  // Device 3: iOS Home Screen PWA
  const subIos = await request(app, {
    method: 'POST',
    url: '/api/notifications/push-subscriptions',
    headers: STUDENT_HEADERS,
    body: {
      endpoint: 'https://web.push.apple.com/Qios-device-token',
      keys: { p256dh: 'BIosKey1234567890abcdef123', auth: 'authIos123' },
      platform: 'ios',
      deviceLabel: 'iOS Home Screen',
    },
  });
  assert.strictEqual(subIos.status, 201);

  const prefRes = await request(app, {
    method: 'GET',
    url: '/api/notifications/preferences',
    headers: STUDENT_HEADERS,
  });
  assert.strictEqual(prefRes.status, 200);
  assert.strictEqual(prefRes.body.data.subscriptions.length, 3, 'Student must support 3 active devices');
  assert.strictEqual(
    JSON.stringify(prefRes.body.data.subscriptions).includes('p256dh'),
    false,
    'Raw p256dh cryptographic keys must not be leaked in preferences API'
  );
  console.log('  ✓ Multi-device registration (Desktop, Android, iOS) verified with key sanitization');

  // 4. Privacy-Safe Lock-Screen Push Payload Check
  console.log('[4] Testing privacy-safe lock-screen Web Push payload filtering...');
  const feePush = buildPrivacySafePushPayload({
    notificationId: 'n-fee',
    title: 'Fee Payment Recorded',
    message: 'Aarav Sharma Aadhaar 987654321012 paid ₹4500 via phone 9876543210.',
    category: 'fees',
    redirectUrl: '/fee-portal',
  });
  assert.strictEqual(feePush.body.includes('987654321012'), false);
  assert.strictEqual(feePush.body.includes('4500'), false);
  assert.strictEqual(feePush.url, '/fee-portal');

  const announcementPush = buildPrivacySafePushPayload({
    notificationId: 'n-ann',
    title: 'Annual Sports Day',
    message: 'Contact 9876543210 for registration.',
    category: 'announcements',
    redirectUrl: '/student/dashboard',
  });
  assert.strictEqual(announcementPush.body.includes('9876543210'), false, 'Long digits must be scrubbed');
  console.log('  ✓ Sensitive PII & financial details scrubbed from lock-screen push payloads');

  // 5. Expired Push Subscription Auto-Cleanup Simulation (410 Gone)
  console.log('[5] Testing automatic cleanup of expired push subscriptions (410 Gone)...');
  PushService._setSendNotificationForTest(async (sub: any) => {
    if (sub.endpoint.includes('android-device-token')) {
      const err: any = new Error('Subscription expired');
      err.statusCode = 410;
      throw err;
    }
    return { statusCode: 201, body: '', headers: {} };
  });

  try {
    const expiredCheck = await PushService.sendPushToUser('dev-student', feePush);
    assert.strictEqual(expiredCheck.attempted, 3);
    assert.strictEqual(expiredCheck.sent, 2);
    assert.strictEqual(expiredCheck.expiredCleaned, 1);

    const remainingSubs = await PushService.getUserSubscriptions('dev-student');
    assert.strictEqual(remainingSubs.length, 2, 'Expired 410 subscription must be removed automatically');
  } finally {
    PushService._setSendNotificationForTest(undefined);
  }
  console.log('  ✓ Expired 410 push endpoint automatically removed while valid devices succeeded');

  // 6. Deduplication & Admin Dispatch + Preferences Enforcement
  console.log('[6] Testing deduplication, preference toggles & mandatory category enforcement...');
  const dupFirst = await NotificationService.dispatchNotification({
    title: 'Marked Absent Alert',
    message: 'Marked absent on 2026-12-12',
    category: 'attendance',
    targetType: 'student',
    recipientUserIds: ['dev-student'],
    redirectUrl: '/student/attendance',
    eventKey: 'attendance_absent:dev-student:2026-12-12',
  });
  assert.strictEqual(dupFirst.inAppCreated, 1);

  const dupSecond = await NotificationService.dispatchNotification({
    title: 'Marked Absent Alert',
    message: 'Marked absent on 2026-12-12',
    category: 'attendance',
    targetType: 'student',
    recipientUserIds: ['dev-student'],
    redirectUrl: '/student/attendance',
    eventKey: 'attendance_absent:dev-student:2026-12-12',
  });
  assert.strictEqual(dupSecond.inAppCreated, 0);
  assert.strictEqual(dupSecond.duplicateSkipped, 1, 'Duplicate eventKey must be blocked');

  // Disable optional 'events' category + disable push delivery
  await request(app, {
    method: 'PUT',
    url: '/api/notifications/preferences',
    headers: STUDENT_HEADERS,
    body: {
      pushEnabled: false,
      categoryPreferences: {
        events: false,
        security: false, // Mandatory category must stay forced true!
      },
    },
  });

  const optSkipped = await NotificationService.dispatchNotification({
    title: 'Winter Carnival',
    message: 'Holiday on Friday',
    category: 'events',
    targetType: 'all_students',
  });
  assert.strictEqual(optSkipped.inAppCreated, 0, 'Disabled optional category must be muted');

  const mandatoryKept = await NotificationService.dispatchNotification({
    title: 'Password Updated',
    message: 'Your password was updated.',
    category: 'security',
    targetType: 'student',
    recipientUserIds: ['dev-student'],
  });
  assert.strictEqual(mandatoryKept.inAppCreated, 1, 'Mandatory security notification must stay in-app even with push disabled');

  const feesWhilePushOff = await NotificationService.dispatchNotification({
    title: 'Monthly Fee Reminder',
    message: 'December fee due soon.',
    category: 'fees',
    targetType: 'student',
    recipientUserIds: ['dev-student'],
    redirectUrl: '/fee-portal',
  });
  assert.strictEqual(feesWhilePushOff.inAppCreated, 1, 'In-app history must be preserved when push is disabled');
  assert.strictEqual(feesWhilePushOff.pushAttempted, 0, 'Push must NOT be sent when pushEnabled is false');
  console.log('  ✓ Deduplication, optional muting, mandatory security & in-app preservation verified');

  // 7. Inbox Read, Mark-All-Read, Delete & Isolation
  console.log('[7] Testing inbox read status, cross-user isolation & delete...');
  const inboxRes = await request(app, {
    method: 'GET',
    url: '/api/notifications',
    headers: STUDENT_HEADERS,
  });
  assert.strictEqual(inboxRes.status, 200);
  assert.strictEqual(inboxRes.body.data.unreadCount, 3);
  const firstId = inboxRes.body.data.notifications[0].id;

  // Teacher cannot delete student's notification
  const crossDelete = await request(app, {
    method: 'DELETE',
    url: `/api/notifications/${firstId}`,
    headers: TEACHER_HEADERS,
  });
  assert.strictEqual(crossDelete.status, 404, 'Teacher must not delete another user notification');

  const markOne = await request(app, {
    method: 'PATCH',
    url: `/api/notifications/${firstId}/read`,
    headers: STUDENT_HEADERS,
  });
  assert.strictEqual(markOne.status, 200);

  const unreadAfterOne = await request(app, {
    method: 'GET',
    url: '/api/notifications/unread-count',
    headers: STUDENT_HEADERS,
  });
  assert.strictEqual(unreadAfterOne.body.unreadCount, 2);

  await request(app, {
    method: 'PATCH',
    url: '/api/notifications/read-all',
    headers: STUDENT_HEADERS,
  });
  const unreadAfterAll = await request(app, {
    method: 'GET',
    url: '/api/notifications/unread-count',
    headers: STUDENT_HEADERS,
  });
  assert.strictEqual(unreadAfterAll.body.unreadCount, 0);

  const delOne = await request(app, {
    method: 'DELETE',
    url: `/api/notifications/${firstId}`,
    headers: STUDENT_HEADERS,
  });
  assert.strictEqual(delOne.status, 200);
  console.log('  ✓ Inbox lifecycle & strict ownership isolation verified');

  // 8. Admin Broadcast, Scheduling & Event Hooks
  console.log('[8] Testing admin broadcast, scheduling, archive & automatic school event triggers...');
  const futureIso = new Date(Date.now() + 3600_000).toISOString();
  const schedRes = await request(app, {
    method: 'POST',
    url: '/api/notifications/admin/send',
    headers: ADMIN_HEADERS,
    body: {
      title: 'Scheduled Exam Alert',
      message: 'Final exam starts next Monday.',
      category: 'examinations',
      targetType: 'all_students',
      redirectUrl: '/student/dashboard',
      scheduledFor: futureIso,
    },
  });
  assert.strictEqual(schedRes.status, 201);
  assert.strictEqual(schedRes.body.data.scheduled, true);

  const campaignsRes = await request(app, {
    method: 'GET',
    url: '/api/notifications/admin/campaigns',
    headers: ADMIN_HEADERS,
  });
  assert.strictEqual(campaignsRes.status, 200);
  assert.strictEqual(campaignsRes.body.data.campaigns[0].status, 'scheduled');

  const cancelRes = await request(app, {
    method: 'PATCH',
    url: `/api/notifications/admin/campaigns/${schedRes.body.data.campaignId}/archive`,
    headers: ADMIN_HEADERS,
    body: { action: 'cancel' },
  });
  assert.strictEqual(cancelRes.status, 200);

  // Trigger workflow helpers directly
  await NotificationService.notifyFeePaymentSuccess({
    studentId: 'dev-student',
    studentName: 'Student User',
    admissionNumber: 'JPID001',
    amount: 1500,
    receiptNumber: 'RCP-999999',
    paymentId: 'pay-test-1',
  });
  await NotificationService.notifyNewComplaint({
    complaintDbId: 'cmp-db-1',
    complaintCode: 'CMP-2026-0001',
    studentName: 'Student User',
    admissionNumber: 'JPID001',
  });
  await NotificationService.notifyTeacherRecoveryRequest({
    teacherId: 'tch-1',
    teacherName: 'Shri Ramesh Kumar',
    identifier: 'ramesh@jpid.school',
  });

  const adminInbox = await request(app, {
    method: 'GET',
    url: '/api/notifications',
    headers: ADMIN_HEADERS,
  });
  assert(
    adminInbox.body.data.notifications.some((n: any) => n.category === 'complaints'),
    'Admin must receive new complaint notification'
  );
  assert(
    adminInbox.body.data.notifications.some((n: any) => n.category === 'security'),
    'Admin must receive teacher recovery notification'
  );
  assert(
    adminInbox.body.data.notifications.some((n: any) => n.category === 'fees'),
    'Admin must receive student fee payment notification'
  );

  const statsRes = await request(app, {
    method: 'GET',
    url: '/api/notifications/admin/stats',
    headers: ADMIN_HEADERS,
  });
  assert.strictEqual(statsRes.status, 200);
  assert(statsRes.body.data.totalNotificationsSent > 0);
  console.log('  ✓ Admin scheduling, telemetry stats & automatic school event notifications verified');

  console.log('\n🎉 ALL NOTIFICATION SYSTEM VERIFICATION TESTS PASSED SUCCESSFULLY!\n');
}

runNotificationTests().catch((err) => {
  console.error('\n❌ NOTIFICATION SYSTEM TEST FAILED:', err);
  process.exit(1);
});
