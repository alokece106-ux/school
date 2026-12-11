// ============================================
// JPID PUBLIC SCHOOL — Notification Bell UI
// ============================================

import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Settings,
  Trash2,
  Megaphone,
  CreditCard,
  CalendarCheck,
  GraduationCap,
  BookOpen,
  Calendar,
  ShieldAlert,
  Briefcase,
  MessageSquareWarning,
  UserPlus,
  ServerCrash,
  ChevronRight,
  Inbox,
} from 'lucide-react';
import { useAuth } from '../../../hooks/useAuth';
import { useNotifications } from '../../../hooks/useNotifications';
import type { NotificationCategory, NotificationRecord } from '../../../types/notification';
import './NotificationBell.css';

export function getCategoryMeta(category: NotificationCategory) {
  switch (category) {
    case 'fees':
      return { Icon: CreditCard, label: 'Fees & Receipts', tone: 'green' };
    case 'attendance':
      return { Icon: CalendarCheck, label: 'Attendance', tone: 'amber' };
    case 'examinations':
      return { Icon: GraduationCap, label: 'Examinations', tone: 'blue' };
    case 'academics':
      return { Icon: BookOpen, label: 'Academics', tone: 'indigo' };
    case 'events':
      return { Icon: Calendar, label: 'Events & Holidays', tone: 'purple' };
    case 'security':
      return { Icon: ShieldAlert, label: 'Security', tone: 'red' };
    case 'administrative':
      return { Icon: Briefcase, label: 'Administrative', tone: 'slate' };
    case 'complaints':
      return { Icon: MessageSquareWarning, label: 'Complaints', tone: 'orange' };
    case 'admissions':
      return { Icon: UserPlus, label: 'Admissions', tone: 'teal' };
    case 'system':
      return { Icon: ServerCrash, label: 'System Alert', tone: 'red' };
    case 'announcements':
    default:
      return { Icon: Megaphone, label: 'Announcement', tone: 'gold' };
  }
}

export function formatRelativeTime(isoDate: string): string {
  const ms = Date.now() - new Date(isoDate).getTime();
  if (isNaN(ms) || ms < 0) return 'Just now';
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return 'Just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return new Date(isoDate).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export function NotificationBell() {
  const { isAuthenticated } = useAuth();
  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
  } = useNotifications();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  if (!isAuthenticated) return null;

  const recentNotifications = notifications.slice(0, 8);

  const handleNotificationClick = async (notif: NotificationRecord) => {
    if (!notif.isRead) {
      void markAsRead(notif.id);
    }
    setIsOpen(false);
    if (notif.redirectUrl && notif.redirectUrl.startsWith('/')) {
      navigate(notif.redirectUrl);
    } else {
      navigate('/notifications');
    }
  };

  return (
    <div className="notif-bell-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`navbar__control-btn notif-bell__trigger ${isOpen ? 'notif-bell__trigger--open' : ''}`}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={isOpen}
        aria-haspopup="true"
        id="navbar-notification-bell-btn"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="notif-bell__badge" aria-hidden="true">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          className="notif-bell__dropdown"
          role="dialog"
          aria-label="Notifications panel"
        >
          {/* Header */}
          <div className="notif-bell__header">
            <div className="notif-bell__header-left">
              <span className="notif-bell__title">Notifications</span>
              {unreadCount > 0 && (
                <span className="notif-bell__unread-pill">{unreadCount} new</span>
              )}
            </div>
            <div className="notif-bell__header-actions">
              {unreadCount > 0 && (
                <button
                  type="button"
                  className="notif-bell__action-btn"
                  onClick={() => void markAllAsRead()}
                  title="Mark all as read"
                >
                  <CheckCheck size={15} />
                  <span>Mark all</span>
                </button>
              )}
              <button
                type="button"
                className="notif-bell__icon-btn"
                onClick={() => {
                  setIsOpen(false);
                  navigate('/notifications/settings');
                }}
                title="Notification Settings"
                aria-label="Notification Settings"
              >
                <Settings size={15} />
              </button>
            </div>
          </div>

          {/* Notification Items */}
          <div className="notif-bell__list">
            {recentNotifications.length === 0 ? (
              <div className="notif-bell__empty">
                <Inbox size={28} className="notif-bell__empty-icon" />
                <p>No notifications yet</p>
                <span>School updates, attendance alerts & fee receipts will appear here.</span>
              </div>
            ) : (
              recentNotifications.map((item) => {
                const { Icon, label, tone } = getCategoryMeta(item.category);
                return (
                  <div
                    key={item.id}
                    className={`notif-bell__item ${!item.isRead ? 'notif-bell__item--unread' : ''}`}
                  >
                    <button
                      type="button"
                      className="notif-bell__item-btn"
                      onClick={() => void handleNotificationClick(item)}
                    >
                      <span className={`notif-bell__cat-icon notif-bell__cat-icon--${tone}`}>
                        <Icon size={15} />
                      </span>
                      <div className="notif-bell__item-content">
                        <div className="notif-bell__item-top">
                          <span className="notif-bell__item-cat">{label}</span>
                          <span className="notif-bell__item-time">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        </div>
                        <div className="notif-bell__item-title">{item.title}</div>
                        <p className="notif-bell__item-msg">{item.message}</p>
                      </div>
                      {!item.isRead && <span className="notif-bell__unread-dot" aria-label="Unread" />}
                    </button>

                    <button
                      type="button"
                      className="notif-bell__delete-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        void deleteNotification(item.id);
                      }}
                      title="Delete notification"
                      aria-label="Delete notification"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="notif-bell__footer">
            <button
              type="button"
              className="notif-bell__view-all"
              onClick={() => {
                setIsOpen(false);
                navigate('/notifications');
              }}
            >
              <span>View all notifications</span>
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
