// ============================================
// JPID PUBLIC SCHOOL — Web Push Delivery Service
// ============================================
// Handles VAPID configuration, subscription validation,
// multi-device storage, privacy-safe push payload formatting,
// Web Push delivery, and automatic cleanup of expired endpoints.
// ============================================

import dns from 'node:dns/promises';
import { setVapidDetails, sendNotification } from 'web-push';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import type {
  NotificationCategory,
  PushSubscriptionInput,
  SanitizedPushSubscription,
} from '../types/notificationTypes.js';

interface InternalSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  device_label: string | null;
  platform: string;
  is_active: boolean;
  failure_count: number;
  last_error: string | null;
  last_used_at: string | null;
  created_at: string;
  updated_at: string;
}

// In-memory store strictly for offline unit tests when Supabase isn't configured
const testPushSubscriptions = new Map<string, InternalSubscriptionRow>();
const isDbEnabled = () => isSupabaseConfigured && process.env.NOTIFICATION_OFFLINE_TEST !== 'true';

let vapidInitialized = false;
let vapidConfigured = false;
let lastFailureAlertTimestamp = 0;
let pushSender: typeof sendNotification = sendNotification;

function ensureVapidConfigured(): boolean {
  if (vapidInitialized) return vapidConfigured;
  vapidInitialized = true;

  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim().replace(/^["']|["']$/g, '');
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim().replace(/^["']|["']$/g, '');
  const subject = (process.env.VAPID_SUBJECT || 'mailto:admin@jpidpublicschool.com')
    .trim()
    .replace(/^["']|["']$/g, '');

  if (publicKey && privateKey) {
    try {
      setVapidDetails(subject, publicKey, privateKey);
      vapidConfigured = true;
    } catch (err: any) {
      console.error('[PushService] Invalid VAPID key configuration:', err?.message || err);
      vapidConfigured = false;
    }
  } else {
    console.warn(
      '[PushService] VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY not configured. Browser push delivery is paused while in-app notifications remain active.'
    );
    vapidConfigured = false;
  }

  return vapidConfigured;
}

// Strict allowlist of legitimate browser Web Push service hostnames (SSRF protection)
const ALLOWED_PUSH_HOST_SUFFIXES = [
  '.push.services.mozilla.com',
  '.notify.windows.com',
  '.push.apple.com',
  '.googleapis.com',
];

const ALLOWED_PUSH_EXACT_HOSTS = new Set([
  'fcm.googleapis.com',
  'android.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
  'jmt17.google.com',
  'web.push.apple.com',
  'push.apple.com',
  'push.sandbox.apple.com',
]);

function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase();
  const m = clean.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (clean === '::1' || clean === '::' || clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80:')) {
    return true;
  }
  if (clean.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(clean.slice(7));
  }
  return false;
}

export async function assertSafeOutboundPushUrl(endpoint: string): Promise<void> {
  const parsed = new URL(endpoint);
  if (parsed.protocol !== 'https:' || (parsed.port && parsed.port !== '443') || !isAllowedPushHost(parsed.hostname)) {
    throw new Error('Blocked outbound push request to disallowed endpoint host.');
  }
  if (pushSender !== sendNotification) return;
  const records = await dns.lookup(parsed.hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Push service hostname could not be resolved.');
  }
  for (const r of records) {
    if (isPrivateOrReservedIp(r.address)) {
      throw new Error('Blocked outbound push request resolving to a private/reserved IP address.');
    }
  }
}

function isAllowedPushHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host) return false;
  // Block raw IPv4 / IPv6 literals and localhost
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':') || host === 'localhost') {
    return false;
  }
  if (ALLOWED_PUSH_EXACT_HOSTS.has(host)) return true;
  if (host.endsWith('.googleapis.com')) {
    return host === 'fcm.googleapis.com' || host === 'android.googleapis.com';
  }
  return ALLOWED_PUSH_HOST_SUFFIXES.some(
    (suffix) => suffix !== '.googleapis.com' && host.endsWith(suffix)
  );
}

/**
 * Validates that a Web Push subscription object has a legitimate HTTPS endpoint
 * hosted by a recognized browser push service and non-empty cryptographic keys.
 */
export function validatePushSubscriptionInput(
  input: any
): { valid: true; normalized: PushSubscriptionInput } | { valid: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { valid: false, error: 'Push subscription payload is required.' };
  }

  const endpoint = typeof input.endpoint === 'string' ? input.endpoint.trim() : '';
  if (!endpoint || endpoint.length > 2048) {
    return { valid: false, error: 'Valid push subscription endpoint is required.' };
  }

  try {
    const parsedUrl = new URL(endpoint);
    if (parsedUrl.protocol !== 'https:') {
      return { valid: false, error: 'Push subscription endpoint must use HTTPS.' };
    }
    if (parsedUrl.username || parsedUrl.password) {
      return { valid: false, error: 'Push subscription endpoint must not contain credentials.' };
    }
    if (parsedUrl.port && parsedUrl.port !== '443') {
      return { valid: false, error: 'Push subscription endpoint must use default HTTPS port 443.' };
    }
    if (!isAllowedPushHost(parsedUrl.hostname)) {
      return {
        valid: false,
        error: 'Push subscription endpoint hostname is not a recognized browser push service.',
      };
    }
  } catch {
    return { valid: false, error: 'Malformed push subscription endpoint URL.' };
  }

  const p256dh = typeof input.keys?.p256dh === 'string' ? input.keys.p256dh.trim() : '';
  const auth = typeof input.keys?.auth === 'string' ? input.keys.auth.trim() : '';

  if (p256dh.length < 16 || auth.length < 8) {
    return { valid: false, error: 'Valid Web Push encryption keys (p256dh and auth) are required.' };
  }

  const platformRaw = typeof input.platform === 'string' ? input.platform.trim().toLowerCase() : 'unknown';
  const allowedPlatforms = ['desktop', 'android', 'ios', 'mobile', 'unknown'];
  const platform = allowedPlatforms.includes(platformRaw) ? platformRaw : 'unknown';

  return {
    valid: true,
    normalized: {
      endpoint,
      keys: { p256dh, auth },
      deviceLabel: typeof input.deviceLabel === 'string' ? input.deviceLabel.trim().slice(0, 120) : undefined,
      platform,
      userAgent: typeof input.userAgent === 'string' ? input.userAgent.trim().slice(0, 300) : undefined,
    },
  };
}

/**
 * Detects device platform cleanly from user agent when not explicitly supplied.
 */
function inferDeviceMeta(
  userAgent: string | undefined,
  explicitPlatform?: string,
  explicitLabel?: string
): { platform: string; deviceLabel: string } {
  const ua = (userAgent || '').toLowerCase();
  let platform = explicitPlatform && explicitPlatform !== 'unknown' ? explicitPlatform : 'unknown';

  if (platform === 'unknown') {
    if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) {
      platform = 'ios';
    } else if (ua.includes('android')) {
      platform = 'android';
    } else if (ua.includes('windows') || ua.includes('macintosh') || ua.includes('linux')) {
      platform = 'desktop';
    }
  }

  let deviceLabel = explicitLabel || '';
  if (!deviceLabel) {
    const browser = ua.includes('edg')
      ? 'Edge'
      : ua.includes('chrome')
      ? 'Chrome'
      : ua.includes('firefox')
      ? 'Firefox'
      : ua.includes('safari')
      ? 'Safari'
      : 'Browser';

    const osLabel =
      platform === 'android'
        ? 'Android'
        : platform === 'ios'
        ? 'iOS'
        : platform === 'desktop'
        ? 'Desktop'
        : 'Device';

    deviceLabel = `${osLabel} (${browser})`;
  }

  return { platform, deviceLabel };
}

/**
 * Strips or abstracts sensitive personal/financial/academic details before
 * creating an OS lock-screen Web Push payload.
 * Full details always remain inside the authenticated in-app notification record.
 */
export function buildPrivacySafePushPayload(params: {
  notificationId?: string;
  title: string;
  message: string;
  category: NotificationCategory;
  redirectUrl?: string | null;
  lockScreenTitle?: string;
  lockScreenBody?: string;
}): {
  notificationId?: string;
  title: string;
  body: string;
  category: NotificationCategory;
  url: string;
  icon: string;
  badge: string;
  tag: string;
  timestamp: number;
} {
  const { notificationId, title, message, category, redirectUrl, lockScreenTitle, lockScreenBody } = params;

  let safeTitle = (lockScreenTitle || title).trim();
  let safeBody = (lockScreenBody || message).trim();

  // Scrub common sensitive patterns (Aadhaar 12-digits, phone numbers, rupee figures in sensitive categories)
  if (!lockScreenBody) {
    if (category === 'fees') {
      safeBody = 'Your JPID Public School fee update is ready. Tap to view details securely.';
    } else if (category === 'attendance') {
      safeBody = 'An attendance update has been posted. Tap to check your portal.';
    } else if (category === 'security') {
      safeBody = 'An account security update occurred. Tap to review your account.';
    } else if (category === 'complaints') {
      safeBody = 'A new school portal complaint update is available for review.';
    } else if (category === 'admissions') {
      safeBody = 'A new admission update is available in the Admin Portal.';
    } else {
      // Mask any accidental 10-12 digit numbers (phones / Aadhaar) from lock-screen copy
      safeBody = safeBody
        .replace(/\b\d{10,12}\b/g, '••••••')
        .slice(0, 140);
    }
  }

  let resolvedUrl = redirectUrl && redirectUrl.startsWith('/') ? redirectUrl : '';
  if (!resolvedUrl || resolvedUrl === '/') {
    if (category === 'fees') resolvedUrl = '/fee-portal';
    else if (category === 'attendance') resolvedUrl = '/student/attendance';
    else if (category === 'complaints') resolvedUrl = '/complaints';
    else if (category === 'admissions') resolvedUrl = '/admin/admissions';
    else if (category === 'system') resolvedUrl = '/admin/notifications';
    else resolvedUrl = '/student/dashboard';
  }

  return {
    notificationId,
    title: safeTitle.slice(0, 90),
    body: safeBody.slice(0, 180),
    category,
    url: resolvedUrl,
    icon: '/favicon.png',
    badge: '/favicon.png',
    tag: notificationId ? `jpid-notif-${notificationId}` : `jpid-${category}-${Date.now()}`,
    timestamp: Date.now(),
  };
}

export class PushService {
  /**
   * Returns only the public VAPID key (never exposes private key).
   */
  static getPublicVapidKey(): string {
    return (process.env.VAPID_PUBLIC_KEY || '').trim().replace(/^["']|["']$/g, '');
  }

  static isPushReady(): boolean {
    return ensureVapidConfigured();
  }

  /**
   * Registers or refreshes a Web Push subscription for an authenticated user.
   */
  static async registerSubscription(
    userId: string,
    rawSubscription: any,
    userAgent?: string
  ): Promise<{ success: boolean; subscription?: SanitizedPushSubscription; error?: string }> {
    const validation = validatePushSubscriptionInput(rawSubscription);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    const { normalized } = validation;
    const { platform, deviceLabel } = inferDeviceMeta(
      normalized.userAgent || userAgent,
      normalized.platform,
      normalized.deviceLabel
    );
    const now = new Date().toISOString();

    if (!isDbEnabled()) {
      const existing = testPushSubscriptions.get(normalized.endpoint);
      const row: InternalSubscriptionRow = {
        id: existing?.id || `sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        user_id: userId,
        endpoint: normalized.endpoint,
        p256dh: normalized.keys.p256dh,
        auth: normalized.keys.auth,
        user_agent: normalized.userAgent || userAgent || null,
        device_label: deviceLabel,
        platform,
        is_active: true,
        failure_count: 0,
        last_error: null,
        last_used_at: now,
        created_at: existing?.created_at || now,
        updated_at: now,
      };
      testPushSubscriptions.set(normalized.endpoint, row);
      return { success: true, subscription: this.sanitizeRow(row) };
    }

    // Ownership check: prevent one user from overwriting/hijacking another user's push subscription
    const { data: existingSub } = await supabase
      .from('push_subscriptions')
      .select('id, user_id')
      .eq('endpoint', normalized.endpoint)
      .maybeSingle();

    if (existingSub && existingSub.user_id && existingSub.user_id !== userId) {
      return {
        success: false,
        error: 'This push subscription endpoint is already registered to another account.',
      };
    }

    const { data, error } = await supabase
      .from('push_subscriptions')
      .upsert(
        {
          user_id: userId,
          endpoint: normalized.endpoint,
          p256dh: normalized.keys.p256dh,
          auth: normalized.keys.auth,
          user_agent: normalized.userAgent || userAgent || null,
          device_label: deviceLabel,
          platform,
          is_active: true,
          failure_count: 0,
          last_error: null,
          last_used_at: now,
          updated_at: now,
        },
        { onConflict: 'endpoint' }
      )
      .select('id, endpoint, device_label, platform, is_active, failure_count, last_used_at, created_at')
      .single();

    if (error || !data) {
      console.error('[PushService] Error saving subscription:', error?.message);
      return { success: false, error: 'Failed to save push subscription.' };
    }

    return {
      success: true,
      subscription: {
        id: data.id,
        endpoint: data.endpoint,
        deviceLabel: data.device_label || deviceLabel,
        platform: data.platform || platform,
        isActive: data.is_active,
        failureCount: data.failure_count || 0,
        lastUsedAt: data.last_used_at,
        createdAt: data.created_at,
      },
    };
  }

  /**
   * Unregisters (removes) a specific device subscription for the authenticated user.
   */
  static async unregisterSubscription(
    userId: string,
    endpoint?: string
  ): Promise<{ success: boolean; removedCount: number }> {
    if (!isDbEnabled()) {
      let removed = 0;
      for (const [key, row] of testPushSubscriptions.entries()) {
        if (row.user_id === userId && (!endpoint || row.endpoint === endpoint)) {
          testPushSubscriptions.delete(key);
          removed++;
        }
      }
      return { success: true, removedCount: removed };
    }

    let query = supabase
      .from('push_subscriptions')
      .delete()
      .eq('user_id', userId);

    if (endpoint && endpoint.trim()) {
      query = query.eq('endpoint', endpoint.trim());
    }

    const { data, error } = await query.select('id');
    if (error) {
      console.error('[PushService] Error removing subscription:', error.message);
      return { success: false, removedCount: 0 };
    }

    return { success: true, removedCount: data?.length || 0 };
  }

  /**
   * Returns sanitized active subscriptions for a single user (never leaks cryptographic keys).
   */
  static async getUserSubscriptions(userId: string): Promise<SanitizedPushSubscription[]> {
    if (!isDbEnabled()) {
      return Array.from(testPushSubscriptions.values())
        .filter((r) => r.user_id === userId && r.is_active)
        .map((r) => this.sanitizeRow(r));
    }

    const { data, error } = await supabase
      .from('push_subscriptions')
      .select('id, endpoint, device_label, platform, is_active, failure_count, last_used_at, created_at')
      .eq('user_id', userId)
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (error || !data) {
      return [];
    }

    return data.map((row: any) => ({
      id: row.id,
      endpoint: row.endpoint,
      deviceLabel: row.device_label || 'Browser Device',
      platform: row.platform || 'unknown',
      isActive: Boolean(row.is_active),
      failureCount: Number(row.failure_count || 0),
      lastUsedAt: row.last_used_at || null,
      createdAt: row.created_at,
    }));
  }

  /**
   * Sends a Web Push notification to all active devices of a target user.
   * Automatically cleans up expired/invalid subscriptions (HTTP 404/410) and
   * tracks delivery outcomes gracefully.
   */
  static async sendPushToUser(
    userId: string,
    payload: ReturnType<typeof buildPrivacySafePushPayload>,
    options?: {
      urgency?: 'very-low' | 'low' | 'normal' | 'high';
      onDeliveryFailure?: (details: { userId: string; endpoint: string; statusCode?: number; error: string }) => void;
    }
  ): Promise<{
    attempted: number;
    sent: number;
    failed: number;
    expiredCleaned: number;
  }> {
    let subs: InternalSubscriptionRow[] = [];

    if (!isDbEnabled()) {
      subs = Array.from(testPushSubscriptions.values()).filter(
        (r) => r.user_id === userId && r.is_active
      );
    } else {
      const { data, error } = await supabase
        .from('push_subscriptions')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true);

      if (!error && Array.isArray(data)) {
        subs = data as InternalSubscriptionRow[];
      }
    }

    if (subs.length === 0) {
      return { attempted: 0, sent: 0, failed: 0, expiredCleaned: 0 };
    }

    if (!ensureVapidConfigured()) {
      return { attempted: subs.length, sent: 0, failed: subs.length, expiredCleaned: 0 };
    }

    const serializedPayload = JSON.stringify(payload);
    let sent = 0;
    let failed = 0;
    let expiredCleaned = 0;

    await Promise.all(
      subs.map(async (sub) => {
        try {
          await assertSafeOutboundPushUrl(sub.endpoint);
          await pushSender(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            serializedPayload,
            {
              TTL: 60 * 60 * 24, // 24 hours
              urgency: options?.urgency || 'normal',
            }
          );

          sent++;
          await this.markSubscriptionSuccess(sub.id);
        } catch (err: any) {
          const statusCode = typeof err?.statusCode === 'number' ? err.statusCode : undefined;
          const errMsg = err?.body || err?.message || 'Push delivery error';

          // HTTP 404 or 410 means the browser subscription has expired or been revoked
          if (statusCode === 404 || statusCode === 410) {
            expiredCleaned++;
            await this.removeExpiredSubscription(sub.id, sub.endpoint);
            return;
          }

          failed++;
          await this.recordSubscriptionFailure(sub, String(errMsg).slice(0, 250));

          // Avoid noisy duplicate failure alerts by throttling to at most 1 per 15 minutes
          const nowMs = Date.now();
          if (options?.onDeliveryFailure && nowMs - lastFailureAlertTimestamp > 15 * 60 * 1000) {
            lastFailureAlertTimestamp = nowMs;
            options.onDeliveryFailure({
              userId,
              endpoint: sub.endpoint,
              statusCode,
              error: String(errMsg).slice(0, 180),
            });
          }
        }
      })
    );

    return {
      attempted: subs.length,
      sent,
      failed,
      expiredCleaned,
    };
  }

  /**
   * Exposed for testing & cleanup verification.
   */
  static async removeExpiredSubscription(subscriptionId: string, endpoint?: string): Promise<void> {
    if (!isDbEnabled()) {
      if (endpoint) testPushSubscriptions.delete(endpoint);
      return;
    }

    try {
      await supabase.from('push_subscriptions').delete().eq('id', subscriptionId);
    } catch (err) {
      console.warn('[PushService] Failed to delete expired subscription:', err);
    }
  }

  private static async markSubscriptionSuccess(subscriptionId: string): Promise<void> {
    const now = new Date().toISOString();
    if (!isDbEnabled()) {
      for (const row of testPushSubscriptions.values()) {
        if (row.id === subscriptionId) {
          row.failure_count = 0;
          row.last_error = null;
          row.last_used_at = now;
          row.updated_at = now;
        }
      }
      return;
    }

    try {
      await supabase
        .from('push_subscriptions')
        .update({
          failure_count: 0,
          last_error: null,
          last_used_at: now,
          updated_at: now,
        })
        .eq('id', subscriptionId);
    } catch {
      // Non-fatal telemetry update
    }
  }

  private static async recordSubscriptionFailure(
    sub: InternalSubscriptionRow,
    errMsg: string
  ): Promise<void> {
    const nextFailures = (sub.failure_count || 0) + 1;
    const stillActive = nextFailures < 5;
    const now = new Date().toISOString();

    if (!isDbEnabled()) {
      sub.failure_count = nextFailures;
      sub.is_active = stillActive;
      sub.last_error = errMsg;
      sub.updated_at = now;
      return;
    }

    try {
      await supabase
        .from('push_subscriptions')
        .update({
          failure_count: nextFailures,
          is_active: stillActive,
          last_error: errMsg,
          updated_at: now,
        })
        .eq('id', sub.id);
    } catch {
      // Non-fatal telemetry update
    }
  }

  private static sanitizeRow(row: InternalSubscriptionRow): SanitizedPushSubscription {
    return {
      id: row.id,
      endpoint: row.endpoint,
      deviceLabel: row.device_label || 'Browser Device',
      platform: row.platform || 'unknown',
      isActive: row.is_active,
      failureCount: row.failure_count,
      lastUsedAt: row.last_used_at,
      createdAt: row.created_at,
    };
  }

  /**
   * Test helper to seed or inspect offline subscriptions during unit tests.
   */
  static _getTestStore(): Map<string, InternalSubscriptionRow> {
    return testPushSubscriptions;
  }

  static _setSendNotificationForTest(fn?: typeof sendNotification): void {
    pushSender = fn || sendNotification;
  }
}
