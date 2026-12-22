// ============================================
// JPID PUBLIC SCHOOL — Backend Server
// ============================================

import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import admissionRoutes from './routes/admissionRoutes.js';
import adminAccountRoutes from './routes/adminAccountRoutes.js';
import studentAdminRoutes from './routes/studentAdminRoutes.js';
import feeRoutes from './routes/feeRoutes.js';
import authRoutes from './routes/authRoutes.js';
import complaintRoutes from './routes/complaintRoutes.js';
import teacherRoutes from './routes/teacherRoutes.js';
import attendanceRoutes from './routes/attendanceRoutes.js';
import studentAttendanceRoutes from './routes/studentAttendanceRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import selfTestRoutes from './routes/selfTestRoutes.js';
import { NotificationService } from './services/notificationService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
const PORT = Number(process.env.PORT) || 10000;
const HOST = '0.0.0.0';

// Determine allowed origins for CORS
const defaultLocalOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
];

const envOrigins = process.env.CORS_ALLOWED_ORIGINS
  ? process.env.CORS_ALLOWED_ORIGINS.split(',').map((origin) => origin.trim().replace(/\/$/, '')).filter(Boolean)
  : [];

const allowedOrigins = Array.from(new Set([...defaultLocalOrigins, ...envOrigins]));

// Middlewares
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g., mobile apps, curl, server-to-server)
      if (!origin) {
        return callback(null, true);
      }
      const cleanOrigin = origin.replace(/\/$/, '');
      if (
        allowedOrigins.includes(cleanOrigin) ||
        (process.env.NODE_ENV !== 'production' && cleanOrigin.startsWith('http://localhost:')) ||
        // Support Vercel production & preview deployments
        cleanOrigin.endsWith('.vercel.app')
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With'],
  })
);
app.use(express.json());

// Health check route
app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'healthy', school: 'JPID PUBLIC SCHOOL' });
});

// API Routes
app.use('/api/admissions', admissionRoutes);
app.use('/api/admin/students', studentAdminRoutes);
app.use('/api/admin/attendance', attendanceRoutes);
app.use('/api/teacher/attendance', attendanceRoutes);
app.use('/api/student/attendance', studentAttendanceRoutes);
app.use('/api/admin', adminAccountRoutes);
app.use('/api/fees', feeRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/teachers', teacherRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/self-tests', selfTestRoutes);

// Global Error Handler
app.use((err: Error, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled Server Error:', err);
  const hourBucket = new Date().toISOString().slice(0, 13);
  void NotificationService.dispatchNotification({
    title: 'Server Error Alert',
    message: `Unhandled server exception on ${req.method} ${req.path}: ${err?.message || 'Unknown error'}`.slice(0, 220),
    category: 'system',
    targetType: 'all_admins',
    redirectUrl: '/admin/notifications',
    priority: 'urgent',
    eventKey: `system_error:${req.path}:${hourBucket}`,
    skipAdminErrorAlert: true,
  });
  res.status(500).json({
    success: false,
    message: 'Internal server error occurred.',
  });
});

if (process.env.NODE_ENV !== 'test') {
  // Periodic background processor for scheduled notification campaigns (every 60s)
  setInterval(() => {
    void NotificationService.processDueScheduledCampaigns().catch((e) =>
      console.warn('[NotificationScheduler] Background check warning:', e)
    );
  }, 60_000);

  const server = app.listen(PORT, HOST, () => {
    console.log(`JPID Public School Backend running on ${HOST}:${PORT}`);
  });

  server.on('error', (err) => {
    console.error('Server failed to start:', err);
    process.exit(1);
  });
}

export default app;
