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
import { FeePortal } from '../pages/public/FeePortal/FeePortal';
import { Contact } from '../pages/public/Contact/Contact';
import { LoginPage } from '../pages/public/Login/LoginPage';
import { NotFound } from '../pages/public/NotFound/NotFound';

// Protected Student & Teacher Pages
import { StudentDashboard } from '../pages/student/StudentDashboard';
import { StudentProfile } from '../pages/student/StudentProfile';
import { ChangePassword } from '../pages/student/ChangePassword';
import { Teachers } from '../pages/student/Teachers';
import { AdminPortal } from '../pages/admin/AdminPortal';
import { ComplaintPage } from '../pages/public/Complaint/ComplaintPage';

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
      { path: '/contact', element: <Contact /> },

      // Login route — shows homepage with modal auto-opened
      { path: '/login', element: <LoginPage /> },

      // Protected routes — require authentication (Student/Teacher/Admin)
      {
        path: '/teachers',
        element: (
          <ProtectedRoute>
            <Teachers />
          </ProtectedRoute>
        ),
      },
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
        path: '/student/profile',
        element: (
          <ProtectedRoute allowedRoles={['student']}>
            <StudentProfile />
          </ProtectedRoute>
        ),
      },
      {
        // Mandatory first-login password change — ProtectedRoute enforces
        // redirect here when mustChangePassword = true.
        // Student is NOT allowed to skip this page if flag is set.
        path: '/student/change-password',
        element: (
          <ProtectedRoute allowedRoles={['student']}>
            <ChangePassword />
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
