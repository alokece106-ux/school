// ============================================
// JPID PUBLIC SCHOOL — All Notifications Inbox Page
// ============================================

import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Settings,
  Trash2,
  Check,
  RefreshCw,
  Inbox,
  ArrowUpRight,
} from 'lucide-react';
import { useNotifications } from '../../hooks/useNotifications';
import { Button } from '../../components/common/ui/Button';
import {
  formatRelativeTime,
  getCategoryMeta,
} from '../../components/common/notifications/NotificationBell';
import type { NotificationCategory, NotificationRecord } from '../../types/notification';
import './NotificationsPages.css';

const CATEGORY_FILTER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All Categories' },
  { value: 'announcements', label: 'Announcements' },
  { value: 'fees', label: 'Fees & Receipts' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'examinations', label: 'Examinations' },
  { value: 'academics', label: 'Academics & Homework' },
  { value: 'events', label: 'Holidays & Events' },
  { value: 'administrative', label: 'Administrative' },
  { value: 'security', label: 'Security' },
  { value: 'admissions', label: 'Admissions' },
  { value: 'complaints', label: 'Complaints' },
  { value: 'system', label: 'System Alerts' },
];

export function NotificationsPage() {
  const navigate = useNavigate();
  const {
    notifications,
    unreadCount,
    isLoading,
    refreshNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
  } = useNotifications();

  const [readFilter, setReadFilter] = useState<'all' | 'unread'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const filtered = notifications.filter((item) => {
    if (readFilter === 'unread' && item.isRead) return false;
    if (categoryFilter !== 'all' && item.category !== (categoryFilter as NotificationCategory)) {
      return false;
    }
    return true;
  });

  const handleOpenNotification = (notif: NotificationRecord) => {
    if (!notif.isRead) {
      void markAsRead(notif.id);
    }
    if (notif.redirectUrl && notif.redirectUrl.startsWith('/')) {
      navigate(notif.redirectUrl);
    }
  };

  return (
    <div className="notif-page page-container">
      {/* Header */}
      <header className="notif-page__header">
        <div>
          <div className="notif-page__badge">
            <Bell size={14} />
            <span>Notification Center</span>
          </div>
          <h1 className="notif-page__title">Your Notifications</h1>
          <p className="notif-page__subtitle">
            Stay updated with school notices, attendance alerts, fee receipts, and account activity.
          </p>
        </div>

        <div className="notif-page__header-actions">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refreshNotifications()}
            disabled={isLoading}
          >
            <RefreshCw size={15} className={isLoading ? 'notif-spin' : ''} />
            <span>Refresh</span>
          </Button>

          {unreadCount > 0 && (
            <Button variant="secondary" size="sm" onClick={() => void markAllAsRead()}>
              <CheckCheck size={15} />
              <span>Mark All Read ({unreadCount})</span>
            </Button>
          )}

          <Link to="/notifications/settings">
            <Button variant="accent" size="sm">
              <Settings size={15} />
              <span>Preferences</span>
            </Button>
          </Link>
        </div>
      </header>

      {/* Filters */}
      <div className="notif-filters">
        <div className="notif-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={readFilter === 'all'}
            className={`notif-tab ${readFilter === 'all' ? 'notif-tab--active' : ''}`}
            onClick={() => setReadFilter('all')}
          >
            All ({notifications.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={readFilter === 'unread'}
            className={`notif-tab ${readFilter === 'unread' ? 'notif-tab--active' : ''}`}
            onClick={() => setReadFilter('unread')}
          >
            Unread ({unreadCount})
          </button>
        </div>

        <select
          className="notif-select"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter notifications by category"
        >
          {CATEGORY_FILTER_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Inbox List */}
      <div className="notif-inbox-card">
        {filtered.length === 0 ? (
          <div className="notif-inbox-empty">
            <Inbox size={36} />
            <h3>No matching notifications</h3>
            <p>
              {readFilter === 'unread'
                ? 'You have read all of your notifications.'
                : 'New notifications will appear here in real time.'}
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            const { Icon, label, tone } = getCategoryMeta(item.category);
            return (
              <div
                key={item.id}
                className={`notif-inbox-item ${!item.isRead ? 'notif-inbox-item--unread' : ''}`}
              >
                <div
                  className="notif-inbox-item__main"
                  role="button"
                  tabIndex={0}
                  onClick={() => handleOpenNotification(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleOpenNotification(item);
                    }
                  }}
                >
                  <span className={`notif-bell__cat-icon notif-bell__cat-icon--${tone}`}>
                    <Icon size={17} />
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="notif-inbox-item__meta">
                      <span className="notif-inbox-item__cat">{label}</span>
                      {item.priority !== 'normal' && (
                        <span
                          className={`notif-inbox-item__priority notif-inbox-item__priority--${item.priority}`}
                        >
                          {item.priority}
                        </span>
                      )}
                      <span className="notif-inbox-item__time">
                        {formatRelativeTime(item.createdAt)} •{' '}
                        {new Date(item.createdAt).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                    </div>

                    <h3 className="notif-inbox-item__title">{item.title}</h3>
                    <p className="notif-inbox-item__msg">{item.message}</p>
                    {item.redirectUrl && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          marginTop: 6,
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          color: 'var(--color-secondary)',
                        }}
                      >
                        <span>Open destination</span>
                        <ArrowUpRight size={13} />
                      </span>
                    )}
                  </div>
                </div>

                <div className="notif-inbox-item__actions">
                  {!item.isRead && (
                    <button
                      type="button"
                      className="notif-icon-action"
                      onClick={() => void markAsRead(item.id)}
                      title="Mark as read"
                      aria-label="Mark notification as read"
                    >
                      <Check size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="notif-icon-action notif-icon-action--danger"
                    onClick={() => void deleteNotification(item.id)}
                    title="Delete notification"
                    aria-label="Delete notification"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
