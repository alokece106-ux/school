// ============================================
// JPID PUBLIC SCHOOL — Router Configuration
// ============================================

import { createBrowserRouter, RouterProvider, Navigate } from 'react-router-dom';
import { PageLayout } from '../components/layout/PageLayout/PageLayout';
import { ProtectedRoute } from '../components/common/auth/ProtectedRoute';

// Public Pages
import { Home } from '../pages/public/Home/Home';
import { About } from '../pages/public/About/About';
import { Academics } from '../pages/public/Academics/Academics';
import { Admission } from '../pages/public/Admission/Admission';
import { Gallery } from '../pages/public/Gallery/Gallery';
import { Games } from '../pages/public/Games/Games';
import { QuickMaths } from '../pages/public/Games/QuickMaths/QuickMaths';
import { GkQuiz } from '../pages/public/Games/GkQuiz/GkQuiz';
import { Reasoning } from '../pages/public/Games/Reasoning/Reasoning';
import { FeePortal } from '../pages/public/FeePortal/FeePortal';
import { Contact } from '../pages/public/Contact/Contact';
import { LoginPage } from '../pages/public/Login/LoginPage';
import { NotFound } from '../pages/public/NotFound/NotFound';

// Public faculty page (no login required)
import { Teachers } from '../pages/student/Teachers';

// Protected Student & Teacher Pages
import { StudentDashboard } from '../pages/student/StudentDashboard';
import { StudentAttendance } from '../pages/student/StudentAttendance';
import { ChangePassword } from '../pages/student/ChangePassword';
import { SelfTestPortal } from '../pages/student/SelfTest/SelfTestPortal';
import { SelfTestRunner } from '../pages/student/SelfTest/SelfTestRunner';
import { SelfTestResult } from '../pages/student/SelfTest/SelfTestResult';
import { AdminPortal } from '../pages/admin/AdminPortal';
import { ComplaintPage } from '../pages/public/Complaint/ComplaintPage';

// Protected Teacher Pages (Mark Attendance, Salary Dashboard, My Profile)
import { MarkAttendance } from '../pages/teacher/MarkAttendance';
import { SalaryDashboard } from '../pages/teacher/SalaryDashboard';
import { TeacherProfile } from '../pages/teacher/TeacherProfile';
import { TeacherChangePassword } from '../pages/teacher/TeacherChangePassword';
import { NotificationsPage } from '../pages/notifications/NotificationsPage';
import { NotificationSettingsPage } from '../pages/notifications/NotificationSettingsPage';

const router = createBrowserRouter([
  {
    // Pages with shared layout (Navbar + Footer)
    element: <PageLayout />,
    children: [
      // Public routes — accessible to everyone
      { path: '/', element: <Home /> },
      { path: '/about', element: <About /> },
      { path: '/academics', element: <Academics /> },
      { path: '/admission', element: <Admission /> },
      { path: '/gallery', element: <Gallery /> },
      { path: '/games', element: <Games /> },
      { path: '/games/quick-maths', element: <QuickMaths /> },
      { path: '/games/gk-quiz', element: <GkQuiz /> },
      { path: '/games/reasoning', element: <Reasoning /> },
      { path: '/contact', element: <Contact /> },
      // Faculty directory is public — no login required
      { path: '/teachers', element: <Teachers /> },

      // Login route — shows homepage with modal auto-opened
      { path: '/login', element: <LoginPage /> },

      // Protected routes — require authentication (Student/Teacher/Admin)
      {
        path: '/fee-portal',
        element: (
          <ProtectedRoute allowedRoles={['student', 'admin']}>
            <FeePortal />
          </ProtectedRoute>
        ),
      },
      {
        path: '/complaints',
        element: (
          <ProtectedRoute allowedRoles={['student', 'teacher', 'admin']}>
            <ComplaintPage />
          </ProtectedRoute>
        ),
      },

      // Student Protected Routes
      {
        path: '/student',
        element: <Navigate to="/student/dashboard" replace />,
      },
      {
        path: '/student/dashboard',
        element: (
          <ProtectedRoute allowedRoles={['student']}>
            <StudentDashboard />
          </ProtectedRoute>
        ),
      },
      {
        path: '/student/attendance',
        element: (
          <ProtectedRoute allowedRoles={['student']}>
            <StudentAttendance />
          </ProtectedRoute>
        ),
      },
      {
        path: '/student/self-test',
        element: (
          <ProtectedRoute allowedRoles={['student']}>
            <SelfTestPortal />
          </ProtectedRoute>
        ),
      },
      {
        path: '/student/self-test/attempt/:attemptId',
        element: (
          <ProtectedRoute allowedRoles={['student']}>
            <SelfTestRunner />
          </ProtectedRoute>
        ),
      },
      {
        path: '/student/self-test/result/:attemptId',
        element: (
          <ProtectedRoute allowedRoles={['student']}>
            <SelfTestResult />
          </ProtectedRoute>
        ),
      },
      {
        path: '/student/profile',
        element: <Navigate to="/student/dashboard" replace />,
      },
      {
        // Student Change Password route — accessible via Student Dashboard & Navbar.
        path: '/student/change-password',
        element: (
          <ProtectedRoute allowedRoles={['student']}>
            <ChangePassword />
          </ProtectedRoute>
        ),
      },

      // Teacher Protected Routes
      // Simple 3-section navbar navigation: Mark Attendance, Salary Dashboard, My Profile
      {
        path: '/teacher',
        element: <Navigate to="/teacher/profile" replace />,
      },
      {
        path: '/teacher/dashboard',
        element: <Navigate to="/teacher/profile" replace />,
      },
      {
        path: '/teacher/attendance',
        element: (
          <ProtectedRoute allowedRoles={['teacher']}>
            <MarkAttendance />
          </ProtectedRoute>
        ),
      },
      {
        path: '/teacher/salary',
        element: (
          <ProtectedRoute allowedRoles={['teacher']}>
            <SalaryDashboard />
          </ProtectedRoute>
        ),
      },
      {
        path: '/teacher/profile',
        element: (
          <ProtectedRoute allowedRoles={['teacher']}>
            <TeacherProfile />
          </ProtectedRoute>
        ),
      },
      {
        path: '/teacher/change-password',
        element: (
          <ProtectedRoute allowedRoles={['teacher']}>
            <TeacherChangePassword />
          </ProtectedRoute>
        ),
      },

      // Admin Protected Routes
      {
        path: '/admin',
        element: (
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminPortal />
          </ProtectedRoute>
        ),
      },
      {
        path: '/admin/teachers',
        element: (
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminPortal />
          </ProtectedRoute>
        ),
      },
      {
        path: '/admin/admissions',
        element: (
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminPortal />
          </ProtectedRoute>
        ),
      },
      {
        path: '/admin/fees',
        element: (
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminPortal />
          </ProtectedRoute>
        ),
      },
      {
        path: '/admin/attendance',
        element: (
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminPortal />
          </ProtectedRoute>
        ),
      },
      {
        path: '/admin/complaints',
        element: (
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminPortal />
          </ProtectedRoute>
        ),
      },
      {
        path: '/admin/students',
        element: (
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminPortal />
          </ProtectedRoute>
        ),
      },
      {
        path: '/admin/notifications',
        element: (
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminPortal />
          </ProtectedRoute>
        ),
      },
      {
        path: '/admin/self-tests',
        element: (
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminPortal />
          </ProtectedRoute>
        ),
      },

      // Authenticated Notifications Inbox & Settings (Student, Teacher, Admin)
      {
        path: '/notifications',
        element: (
          <ProtectedRoute allowedRoles={['student', 'teacher', 'admin']}>
            <NotificationsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: '/notifications/settings',
        element: (
          <ProtectedRoute allowedRoles={['student', 'teacher', 'admin']}>
            <NotificationSettingsPage />
          </ProtectedRoute>
        ),
      },

      // 404 Catch-All Route
      {
        path: '*',
        element: <NotFound />,
      },
    ],
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
