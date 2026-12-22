import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Users, FileText, Shield, CreditCard, UserCog, MessageSquareWarning, CalendarCheck, BellRing, ClipboardList } from 'lucide-react';
import { TeacherManagement } from './TeacherManagement';
import { AdmissionEnquiries } from './AdmissionEnquiries/AdmissionEnquiries';
import { FeeManagement } from './FeeManagement/FeeManagement';
import { StudentAccountManagement } from './StudentAccountManagement/StudentAccountManagement';
import { ComplaintManagement } from './ComplaintManagement/ComplaintManagement';
import { AttendanceManagement } from './AttendanceManagement/AttendanceManagement';
import { NotificationManagement } from './NotificationManagement/NotificationManagement';
import { SelfTestManagement } from './SelfTestManagement/SelfTestManagement';
import './AdminPortal.css';

type AdminTab = 'teachers' | 'admissions' | 'fees' | 'attendance' | 'student-accounts' | 'complaints' | 'notifications' | 'self-tests';

export function AdminPortal() {
  const location = useLocation();
  const navigate = useNavigate();

  // Determine active tab from URL path
  const getInitialTab = (): AdminTab => {
    if (location.pathname.includes('/self-tests')) return 'self-tests';
    if (location.pathname.includes('/notifications')) return 'notifications';
    if (location.pathname.includes('/attendance')) return 'attendance';
    if (location.pathname.includes('/complaints')) return 'complaints';
    if (location.pathname.includes('/fees')) return 'fees';
    if (location.pathname.includes('/admissions')) return 'admissions';
    if (location.pathname.includes('/students')) return 'student-accounts';
    return 'teachers';
  };

  const [activeTab, setActiveTab] = useState<AdminTab>(getInitialTab);
  const tabRefs = useRef<Record<AdminTab, HTMLButtonElement | null>>({
    teachers: null,
    admissions: null,
    fees: null,
    attendance: null,
    complaints: null,
    'student-accounts': null,
    notifications: null,
    'self-tests': null,
  });

  useEffect(() => {
    const currentTab = getInitialTab();
    setActiveTab(currentTab);
    const activeBtn = tabRefs.current[currentTab];
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [location.pathname]);

  const handleTabChange = (tab: AdminTab) => {
    setActiveTab(tab);
    const activeBtn = tabRefs.current[tab];
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
    if (tab === 'teachers') {
      navigate('/admin/teachers', { replace: true });
    } else if (tab === 'admissions') {
      navigate('/admin/admissions', { replace: true });
    } else if (tab === 'fees') {
      navigate('/admin/fees', { replace: true });
    } else if (tab === 'attendance') {
      navigate('/admin/attendance', { replace: true });
    } else if (tab === 'complaints') {
      navigate('/admin/complaints', { replace: true });
    } else if (tab === 'notifications') {
      navigate('/admin/notifications', { replace: true });
    } else if (tab === 'self-tests') {
      navigate('/admin/self-tests', { replace: true });
    } else {
      navigate('/admin/students', { replace: true });
    }
  };

  return (
    <div className="admin-portal-dashboard">
      {/* Top Portal Navigation Tabs */}
      <div className="admin-portal-tabs">
        <div className="admin-portal-tabs__brand">
          <Shield size={20} className="admin-portal-tabs__brand-icon" />
          <span>Admin Portal</span>
        </div>

        <div className="admin-portal-tabs__nav-wrap">
          <div className="admin-portal-tabs__nav" role="tablist">
            <button
              ref={(el) => { tabRefs.current['teachers'] = el; }}
              type="button"
              role="tab"
              aria-selected={activeTab === 'teachers'}
              className={`admin-portal-tab ${
                activeTab === 'teachers' ? 'admin-portal-tab--active' : ''
              }`}
              onClick={() => handleTabChange('teachers')}
            >
              <Users size={18} />
              <span>Teacher Management</span>
            </button>

            <button
              ref={(el) => { tabRefs.current['admissions'] = el; }}
              type="button"
              role="tab"
              aria-selected={activeTab === 'admissions'}
              className={`admin-portal-tab ${
                activeTab === 'admissions' ? 'admin-portal-tab--active' : ''
              }`}
              onClick={() => handleTabChange('admissions')}
            >
              <FileText size={18} />
              <span>Admission Enquiries</span>
            </button>

            <button
              ref={(el) => { tabRefs.current['fees'] = el; }}
              type="button"
              role="tab"
              aria-selected={activeTab === 'fees'}
              className={`admin-portal-tab ${
                activeTab === 'fees' ? 'admin-portal-tab--active' : ''
              }`}
              onClick={() => handleTabChange('fees')}
            >
              <CreditCard size={18} />
              <span>Fee Management</span>
            </button>

            <button
              ref={(el) => { tabRefs.current['attendance'] = el; }}
              type="button"
              role="tab"
              aria-selected={activeTab === 'attendance'}
              className={`admin-portal-tab ${
                activeTab === 'attendance' ? 'admin-portal-tab--active' : ''
              }`}
              onClick={() => handleTabChange('attendance')}
            >
              <CalendarCheck size={18} />
              <span>Attendance Management</span>
            </button>

            <button
              ref={(el) => { tabRefs.current['complaints'] = el; }}
              type="button"
              role="tab"
              aria-selected={activeTab === 'complaints'}
              className={`admin-portal-tab ${
                activeTab === 'complaints' ? 'admin-portal-tab--active' : ''
              }`}
              onClick={() => handleTabChange('complaints')}
            >
              <MessageSquareWarning size={18} />
              <span>Complaints</span>
            </button>

            <button
              ref={(el) => { tabRefs.current['student-accounts'] = el; }}
              type="button"
              role="tab"
              aria-selected={activeTab === 'student-accounts'}
              className={`admin-portal-tab ${
                activeTab === 'student-accounts' ? 'admin-portal-tab--active' : ''
              }`}
              onClick={() => handleTabChange('student-accounts')}
            >
              <UserCog size={18} />
              <span>Student Accounts</span>
            </button>

            <button
              ref={(el) => { tabRefs.current['notifications'] = el; }}
              type="button"
              role="tab"
              aria-selected={activeTab === 'notifications'}
              className={`admin-portal-tab ${
                activeTab === 'notifications' ? 'admin-portal-tab--active' : ''
              }`}
              onClick={() => handleTabChange('notifications')}
            >
              <BellRing size={18} />
              <span>Notifications</span>
            </button>

            <button
              ref={(el) => { tabRefs.current['self-tests'] = el; }}
              type="button"
              role="tab"
              aria-selected={activeTab === 'self-tests'}
              className={`admin-portal-tab ${
                activeTab === 'self-tests' ? 'admin-portal-tab--active' : ''
              }`}
              onClick={() => handleTabChange('self-tests')}
            >
              <ClipboardList size={18} />
              <span>Self Test Management</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tab Panels */}
      <div className="admin-portal-content">
        {activeTab === 'teachers' ? (
          <TeacherManagement />
        ) : activeTab === 'admissions' ? (
          <AdmissionEnquiries />
        ) : activeTab === 'fees' ? (
          <FeeManagement />
        ) : activeTab === 'attendance' ? (
          <AttendanceManagement />
        ) : activeTab === 'complaints' ? (
          <ComplaintManagement />
        ) : activeTab === 'notifications' ? (
          <NotificationManagement />
        ) : activeTab === 'self-tests' ? (
          <SelfTestManagement />
        ) : (
          <StudentAccountManagement />
        )}
      </div>
    </div>
  );
}
