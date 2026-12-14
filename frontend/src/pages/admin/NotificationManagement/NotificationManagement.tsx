// ============================================
// JPID PUBLIC SCHOOL — Admin Notification Management
// ============================================

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BellRing,
  Send,
  Users,
  Smartphone,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Archive,
  Trash2,
  RefreshCw,
  Loader2,
  XCircle,
  BarChart3,
} from 'lucide-react';
import { notificationService } from '../../../services/notifications/notificationService';
import { Button } from '../../../components/common/ui/Button';
import type {
  AdminNotificationStats,
  AdminNotificationTargets,
  NotificationCampaign,
  NotificationCategory,
  NotificationPriority,
  NotificationTargetType,
} from '../../../types/notification';
import './NotificationManagement.css';

const CATEGORY_OPTIONS: Array<{ value: NotificationCategory; label: string }> = [
  { value: 'announcements', label: 'School Announcement' },
  { value: 'fees', label: 'Fee Reminder / Receipt Notice' },
  { value: 'attendance', label: 'Attendance Notice' },
  { value: 'examinations', label: 'Examination Timetable / Result' },
  { value: 'academics', label: 'Homework / Academic Assignment' },
  { value: 'events', label: 'School Holiday / Event' },
  { value: 'administrative', label: 'Administrative Instruction / Staff Meeting' },
  { value: 'security', label: 'Account Security Update' },
];

const QUICK_REDIRECT_LINKS = [
  { label: 'Student Dashboard', url: '/student/dashboard' },
  { label: 'Fee Portal', url: '/fee-portal' },
  { label: 'Attendance', url: '/student/attendance' },
  { label: 'Teacher Attendance', url: '/teacher/attendance' },
  { label: 'Teacher Profile', url: '/teacher/profile' },
  { label: 'Admissions', url: '/admission' },
];

export function NotificationManagement() {
  const [stats, setStats] = useState<AdminNotificationStats | null>(null);
  const [campaigns, setCampaigns] = useState<NotificationCampaign[]>([]);
  const [targets, setTargets] = useState<AdminNotificationTargets>({
    classes: [],
    students: [],
    teachers: [],
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Compose state
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState<NotificationCategory>('announcements');
  const [priority, setPriority] = useState<NotificationPriority>('normal');
  const [targetType, setTargetType] = useState<NotificationTargetType>('all_students');
  const [targetClassId, setTargetClassId] = useState('');
  const [selectedStudentUserId, setSelectedStudentUserId] = useState('');
  const [selectedTeacherUserId, setSelectedTeacherUserId] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [redirectUrl, setRedirectUrl] = useState('');
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduledFor, setScheduledFor] = useState('');

  // History filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [includeArchived, setIncludeArchived] = useState(false);

  // Bulk confirmation modal
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const loadAllData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [statsRes, campaignsRes, targetsRes] = await Promise.all([
        notificationService.adminGetStats(),
        notificationService.adminGetCampaigns({
          status: statusFilter,
          includeArchived,
        }),
        notificationService.adminGetTargets(),
      ]);
      setStats(statsRes);
      setCampaigns(campaignsRes.campaigns);
      setTargets(targetsRes);

      if (!targetClassId && targetsRes.classes.length > 0) {
        setTargetClassId(targetsRes.classes[0].id);
      }
      if (!selectedStudentUserId && targetsRes.students.length > 0) {
        setSelectedStudentUserId(targetsRes.students[0].userId);
      }
      if (!selectedTeacherUserId && targetsRes.teachers.length > 0) {
        setSelectedTeacherUserId(targetsRes.teachers[0].userId);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load notification management data.');
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, includeArchived]);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData]);

  const isBulkTarget = ['all_students', 'all_teachers', 'all_admins', 'class', 'all'].includes(
    targetType
  );

  const describeTargetAudience = () => {
    if (targetType === 'all_students') return 'All Active Students';
    if (targetType === 'all_teachers') return 'All Active Teachers';
    if (targetType === 'all_admins') return 'All School Administrators';
    if (targetType === 'all') return 'Everyone (Students, Teachers & Admins)';
    if (targetType === 'class') {
      const cls = targets.classes.find((c) => c.id === targetClassId);
      return cls ? `Class ${cls.name}` : 'Selected Class';
    }
    if (targetType === 'student') {
      const st = targets.students.find((s) => s.userId === selectedStudentUserId);
      return st ? `${st.name} (${st.admissionNumber})` : 'Selected Student';
    }
    if (targetType === 'teacher') {
      const tch = targets.teachers.find((t) => t.userId === selectedTeacherUserId);
      return tch ? `${tch.name}` : 'Selected Teacher';
    }
    return targetType;
  };

  const executeSend = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    setShowConfirmModal(false);

    try {
      const recipientId =
        targetType === 'student'
          ? selectedStudentUserId
          : targetType === 'teacher'
          ? selectedTeacherUserId
          : undefined;

      const scheduledIso =
        isScheduled && scheduledFor ? new Date(scheduledFor).toISOString() : undefined;

      const res = await notificationService.adminSendNotification({
        title: title.trim(),
        message: message.trim(),
        category,
        priority,
        targetType,
        targetClassId: targetType === 'class' ? targetClassId : undefined,
        recipientId,
        redirectUrl: redirectUrl.trim() || undefined,
        scheduledFor: scheduledIso,
      });

      const statsSummary = res.data?.scheduled
        ? 'Notification scheduled successfully.'
        : `Sent to ${res.data?.totalRecipients ?? 0} recipient(s): ${res.data?.inAppCreated ?? 0} in-app created, ${res.data?.pushAttempted ?? 0} push attempted, ${res.data?.pushSent ?? 0} push delivered, ${res.data?.pushFailed ?? 0} push failed.`;

      setSuccessMsg(statsSummary || res.message || 'Notification processed successfully.');
      setTitle('');
      setMessage('');
      setRedirectUrl('');
      setIsScheduled(false);
      setScheduledFor('');
      await loadAllData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to dispatch notification.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!title.trim() || !message.trim()) {
      setErrorMsg('Please enter both a notification title and message.');
      return;
    }

    if (isScheduled) {
      if (!scheduledFor || new Date(scheduledFor).getTime() <= Date.now()) {
        setErrorMsg('Please select a valid future date and time for scheduling.');
        return;
      }
    }

    if (isBulkTarget) {
      setShowConfirmModal(true);
    } else {
      void executeSend();
    }
  };

  const handleCampaignAction = async (
    id: string,
    action: 'archive' | 'cancel' | 'delete'
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      if (action === 'delete') {
        await notificationService.adminDeleteCampaign(id);
        setSuccessMsg('Notification record deleted.');
      } else {
        await notificationService.adminArchiveOrCancelCampaign(id, action);
        setSuccessMsg(
          action === 'cancel' ? 'Scheduled notification cancelled.' : 'Notification archived.'
        );
      }
      await loadAllData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update notification record.');
    }
  };

  const handleProcessScheduledNow = async () => {
    try {
      const processed = await notificationService.adminProcessScheduled();
      setSuccessMsg(`Processed ${processed} due scheduled notification(s).`);
      await loadAllData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to process scheduled queue.');
    }
  };

  const filteredStudents = targets.students.filter((s) => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.admissionNumber.toLowerCase().includes(q) ||
      s.className.toLowerCase().includes(q)
    );
  });

  // Keep selectedStudentUserId synchronized with filtered search results so searching never submits a hidden student
  useEffect(() => {
    if (targetType !== 'student') return;
    if (
      filteredStudents.length > 0 &&
      !filteredStudents.some((s) => s.userId === selectedStudentUserId)
    ) {
      setSelectedStudentUserId(filteredStudents[0].userId);
    }
  }, [targetType, studentSearch, targets.students]);

  return (
    <div className="admin-notif">
      {/* Header */}
      <div className="admin-notif__header">
        <div>
          <h1 className="admin-notif__title">Notification Management &amp; Push Broadcasts</h1>
          <p className="admin-notif__subtitle">
            Send real-time in-app and Web Push notifications to students, teachers, classes, or individuals.
          </p>
        </div>

        <div className="admin-notif__header-actions">
          {(stats?.scheduledCampaigns || 0) > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleProcessScheduledNow()}
            >
              <Clock size={15} />
              <span>Run Scheduled Due Now</span>
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadAllData()}
            disabled={isLoading}
          >
            <RefreshCw size={15} className={isLoading ? 'notif-spin' : ''} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {successMsg && (
        <div className="notif-alert notif-alert--success" role="status">
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="notif-alert notif-alert--error" role="alert">
          <AlertTriangle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Telemetry & Subscription Stats */}
      <div className="admin-notif__kpi-grid">
        <div className="admin-notif__kpi-card">
          <div className="admin-notif__kpi-top">
            <span>Total Sent Notifications</span>
            <BellRing size={16} />
          </div>
          <div className="admin-notif__kpi-val">{stats?.totalNotificationsSent ?? '—'}</div>
          <div className="admin-notif__kpi-meta">
            Unread: {stats?.unreadNotifications ?? 0} • Read Rate: {stats?.readRatePercent ?? 0}%
          </div>
        </div>

        <div className="admin-notif__kpi-card">
          <div className="admin-notif__kpi-top">
            <span>Active Push Subscriptions</span>
            <Smartphone size={16} />
          </div>
          <div className="admin-notif__kpi-val">{stats?.activeSubscriptions ?? '—'}</div>
          <div className="admin-notif__kpi-meta">
            {stats?.uniqueSubscribedUsers ?? 0} users • Students {stats?.subscriptionsByRole.student ?? 0} / Teachers {stats?.subscriptionsByRole.teacher ?? 0} / Admins {stats?.subscriptionsByRole.admin ?? 0}
          </div>
        </div>

        <div className="admin-notif__kpi-card">
          <div className="admin-notif__kpi-top">
            <span>Push Delivery Status</span>
            <BarChart3 size={16} />
          </div>
          <div className="admin-notif__kpi-val">{stats?.pushDeliverySummary.sent ?? '—'}</div>
          <div className="admin-notif__kpi-meta">
            Sent: {stats?.pushDeliverySummary.sent ?? 0} • Failed: {stats?.pushDeliverySummary.failed ?? 0}
          </div>
        </div>

        <div className="admin-notif__kpi-card">
          <div className="admin-notif__kpi-top">
            <span>Scheduled Queue</span>
            <Clock size={16} />
          </div>
          <div className="admin-notif__kpi-val">{stats?.scheduledCampaigns ?? '—'}</div>
          <div className="admin-notif__kpi-meta">
            Total Campaigns: {stats?.totalCampaigns ?? 0}
          </div>
        </div>
      </div>

      {/* Compose Notification Form */}
      <section className="admin-notif__card">
        <h2 className="admin-notif__card-title">
          <Send size={18} />
          <span>Compose New Notification</span>
        </h2>

        <form onSubmit={handleFormSubmit}>
          <div className="admin-notif__form-grid">
            <div className="admin-notif__field">
              <label className="admin-notif__label" htmlFor="notif-title">
                Notification Title *
              </label>
              <input
                id="notif-title"
                type="text"
                className="admin-notif__input"
                placeholder="e.g., Half-Yearly Exam Timetable Released"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                maxLength={120}
              />
            </div>

            <div className="admin-notif__field">
              <label className="admin-notif__label" htmlFor="notif-category">
                Category *
              </label>
              <select
                id="notif-category"
                className="admin-notif__select"
                value={category}
                onChange={(e) => setCategory(e.target.value as NotificationCategory)}
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-notif__field">
              <label className="admin-notif__label" htmlFor="notif-target">
                Target Audience *
              </label>
              <select
                id="notif-target"
                className="admin-notif__select"
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as NotificationTargetType)}
              >
                <option value="all_students">All Students</option>
                <option value="all_teachers">All Teachers</option>
                <option value="class">Specific Class (Nursery – Class 12)</option>
                <option value="student">Individual Student</option>
                <option value="teacher">Individual Teacher</option>
                <option value="all_admins">All Administrators</option>
                <option value="all">Everyone (Students + Teachers + Admins)</option>
              </select>
            </div>

            <div className="admin-notif__field">
              <label className="admin-notif__label" htmlFor="notif-priority">
                Priority Level
              </label>
              <select
                id="notif-priority"
                className="admin-notif__select"
                value={priority}
                onChange={(e) => setPriority(e.target.value as NotificationPriority)}
              >
                <option value="normal">Normal</option>
                <option value="important">Important</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            {/* Dynamic Audience Sub-Selectors */}
            {targetType === 'class' && (
              <div className="admin-notif__field admin-notif__field--full">
                <label className="admin-notif__label" htmlFor="notif-target-class">
                  Select Class *
                </label>
                <select
                  id="notif-target-class"
                  className="admin-notif__select"
                  value={targetClassId}
                  onChange={(e) => setTargetClassId(e.target.value)}
                  required
                >
                  {targets.classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name.toLowerCase().startsWith('class') ? cls.name : `Class ${cls.name}`}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {targetType === 'student' && (
              <div className="admin-notif__field admin-notif__field--full">
                <label className="admin-notif__label" htmlFor="notif-target-student">
                  Select Individual Student *
                </label>
                <input
                  type="text"
                  className="admin-notif__input"
                  placeholder="Search student by name, admission no, or class..."
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  style={{ marginBottom: 6 }}
                />
                <select
                  id="notif-target-student"
                  className="admin-notif__select"
                  value={selectedStudentUserId}
                  onChange={(e) => setSelectedStudentUserId(e.target.value)}
                  required
                >
                  {filteredStudents.map((st) => (
                    <option key={st.userId} value={st.userId}>
                      {st.name} — {st.admissionNumber} {st.className ? `(Class ${st.className})` : ''} {st.hasPushSubscription ? '[Push Ready]' : '[In-App Only]'}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {targetType === 'teacher' && (
              <div className="admin-notif__field admin-notif__field--full">
                <label className="admin-notif__label" htmlFor="notif-target-teacher">
                  Select Individual Teacher *
                </label>
                <select
                  id="notif-target-teacher"
                  className="admin-notif__select"
                  value={selectedTeacherUserId}
                  onChange={(e) => setSelectedTeacherUserId(e.target.value)}
                  required
                >
                  {targets.teachers.map((tch) => (
                    <option key={tch.userId} value={tch.userId}>
                      {tch.name} ({tch.designation}) {tch.hasPushSubscription ? '[Push Ready]' : '[In-App Only]'}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="admin-notif__field admin-notif__field--full">
              <label className="admin-notif__label" htmlFor="notif-message">
                Message Body *
              </label>
              <textarea
                id="notif-message"
                rows={3}
                className="admin-notif__textarea"
                placeholder="Write a clear, helpful message for recipients..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
                maxLength={600}
              />
            </div>

            <div className="admin-notif__field admin-notif__field--full">
              <label className="admin-notif__label" htmlFor="notif-redirect">
                Optional Destination Path (Redirect URL when clicked)
              </label>
              <input
                id="notif-redirect"
                type="text"
                className="admin-notif__input"
                placeholder="e.g., /student/dashboard or /fee-portal"
                value={redirectUrl}
                onChange={(e) => setRedirectUrl(e.target.value)}
              />
              <div className="admin-notif__quick-urls">
                {QUICK_REDIRECT_LINKS.map((item) => (
                  <button
                    key={item.url}
                    type="button"
                    className="admin-notif__quick-chip"
                    onClick={() => setRedirectUrl(item.url)}
                  >
                    {item.label} ({item.url})
                  </button>
                ))}
              </div>
            </div>

            <div className="admin-notif__field admin-notif__field--full">
              <div className="admin-notif__schedule-row">
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: '0.88rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={isScheduled}
                    onChange={(e) => setIsScheduled(e.target.checked)}
                  />
                  <span>Schedule for a future date/time</span>
                </label>

                {isScheduled && (
                  <input
                    type="datetime-local"
                    className="admin-notif__input"
                    style={{ maxWidth: 260 }}
                    value={scheduledFor}
                    onChange={(e) => setScheduledFor(e.target.value)}
                    required
                  />
                )}
              </div>
            </div>
          </div>

          <div className="admin-notif__form-footer">
            <Button type="submit" variant="accent" size="md" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 size={16} className="notif-spin" />
                  <span>Sending...</span>
                </>
              ) : isScheduled ? (
                <>
                  <Clock size={16} />
                  <span>Schedule Notification</span>
                </>
              ) : (
                <>
                  <Send size={16} />
                  <span>Send Notification</span>
                </>
              )}
            </Button>
          </div>
        </form>
      </section>

      {/* Campaign History & Scheduled Notifications */}
      <section className="admin-notif__card">
        <div className="admin-notif__history-toolbar">
          <h2 className="admin-notif__card-title" style={{ marginBottom: 0 }}>
            <Users size={18} />
            <span>Notification History &amp; Scheduled Campaigns</span>
          </h2>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
              />
              <span>Show archived</span>
            </label>

            <select
              className="admin-notif__select"
              style={{ width: 'auto', padding: '6px 10px' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="sent">Sent</option>
              <option value="scheduled">Scheduled</option>
              <option value="cancelled">Cancelled</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>

        <div className="admin-notif__table-wrap">
          {campaigns.length === 0 ? (
            <p style={{ padding: '24px 0', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
              No notification campaigns recorded yet.
            </p>
          ) : (
            <table className="admin-notif__table">
              <thead>
                <tr>
                  <th>Title &amp; Message</th>
                  <th>Category</th>
                  <th>Audience</th>
                  <th>Status</th>
                  <th>Delivery Stats</th>
                  <th>Date / Schedule</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((cmp) => (
                  <tr key={cmp.id}>
                    <td style={{ minWidth: 220 }}>
                      <strong>{cmp.title}</strong>
                      <div style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)', marginTop: 2 }}>
                        {cmp.message}
                      </div>
                    </td>
                    <td style={{ textTransform: 'capitalize' }}>{cmp.category}</td>
                    <td>
                      {cmp.targetType === 'class' && cmp.targetClassName
                        ? `Class ${cmp.targetClassName}`
                        : cmp.targetType.replace('_', ' ')}
                    </td>
                    <td>
                      <span className={`admin-notif__status-pill admin-notif__status-pill--${cmp.status}`}>
                        {cmp.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ fontSize: '0.78rem' }}>
                        <div>Recipients: <strong>{cmp.inAppCreatedCount}</strong></div>
                        <div>Push Sent: <strong>{cmp.pushSentCount}</strong> / Fail: {cmp.pushFailedCount}</div>
                      </div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap', fontSize: '0.78rem' }}>
                      {cmp.status === 'scheduled' && cmp.scheduledFor
                        ? `Scheduled: ${new Date(cmp.scheduledFor).toLocaleString('en-IN')}`
                        : new Date(cmp.sentAt || cmp.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td>
                      <div className="admin-notif__row-actions">
                        {cmp.status === 'scheduled' && (
                          <button
                            type="button"
                            className="notif-icon-action"
                            title="Cancel scheduled notification"
                            onClick={() => void handleCampaignAction(cmp.id, 'cancel')}
                          >
                            <XCircle size={15} />
                          </button>
                        )}
                        {!cmp.isArchived && (
                          <button
                            type="button"
                            className="notif-icon-action"
                            title="Archive notification"
                            onClick={() => void handleCampaignAction(cmp.id, 'archive')}
                          >
                            <Archive size={15} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="notif-icon-action notif-icon-action--danger"
                          title="Delete campaign & inbox messages"
                          onClick={() => void handleCampaignAction(cmp.id, 'delete')}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Bulk Send Confirmation Modal */}
      {showConfirmModal && (
        <div
          className="admin-notif-modal-backdrop"
          onClick={() => setShowConfirmModal(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-bulk-notif-title"
        >
          <div className="admin-notif-modal" onClick={(e) => e.stopPropagation()}>
            <h3 id="confirm-bulk-notif-title" className="admin-notif-modal__title">
              <AlertTriangle size={20} style={{ color: 'var(--color-accent)' }} />
              <span>Confirm Bulk Notification</span>
            </h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--color-text-secondary)' }}>
              You are about to {isScheduled ? 'schedule' : 'broadcast'} a notification to multiple portal users.
            </p>
            <div className="admin-notif-modal__summary">
              <div><strong>Title:</strong> {title}</div>
              <div><strong>Audience:</strong> {describeTargetAudience()}</div>
              <div><strong>Category:</strong> {category}</div>
              <div>
                <strong>Timing:</strong>{' '}
                {isScheduled && scheduledFor
                  ? new Date(scheduledFor).toLocaleString('en-IN')
                  : 'Immediate delivery (In-App + Web Push)'}
              </div>
            </div>
            <div className="admin-notif-modal__actions">
              <Button variant="ghost" size="sm" onClick={() => setShowConfirmModal(false)}>
                Cancel
              </Button>
              <Button variant="accent" size="sm" onClick={() => void executeSend()} disabled={isSubmitting}>
                {isScheduled ? 'Confirm Schedule' : 'Confirm & Send'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
