// ============================================
// JPID PUBLIC SCHOOL — Backend Server
// ============================================

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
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

// Render runs behind a reverse proxy; trust the first hop for accurate client IPs in rate limiting
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Security headers (API-safe configuration)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false, // CSP is enforced on the frontend host (vercel.json)
  })
);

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
const vercelProjectSlug = (process.env.CORS_VERCEL_PROJECT_SLUG || '').trim();
const vercelPreviewRegex = vercelProjectSlug
  ? new RegExp(`^https://${vercelProjectSlug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:-[a-z0-9-]+)?\\.vercel\\.app$`, 'i')
  : null;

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
        (process.env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(cleanOrigin)) ||
        (vercelPreviewRegex ? vercelPreviewRegex.test(cleanOrigin) : false)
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

// Targeted rate limiters (brute-force, spam, and DoS protection)
const authLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts. Please wait 15 minutes and try again.' },
});

const recoveryLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many recovery requests. Please try again later.' },
});

const publicAdmissionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many admission enquiries from this network. Please try again later.' },
});

const pushTestLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many test notifications requested. Please try again later.' },
});

const pdfImportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many PDF imports submitted. Please wait and try again.' },
});
// Global JSON parser for standard routes (default 100kb limit).
// Skip the global 100kb parser on the Self Test PDF import endpoint so
// multipart/form-data (Multer) and its 35mb JSON fallback work cleanly.
const defaultJsonParser = express.json();
app.use((req, res, next) => {
  if (/^\/api\/self-tests\/admin\/tests\/[^/]+\/imports\/?$/.test(req.path)) {
    return next();
  }
  return defaultJsonParser(req, res, next);
});

// Health check route
app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'healthy', school: 'JPID PUBLIC SCHOOL' });
});

// Targeted rate limits before API routes
app.post('/api/auth/student-login', authLoginLimiter);
app.post('/api/auth/teacher-login', authLoginLimiter);
app.post('/api/auth/teacher-recovery-request', recoveryLimiter);
app.post('/api/auth/change-password', authLoginLimiter);
app.post('/api/admissions', publicAdmissionLimiter);
app.post('/api/notifications/test-self', pushTestLimiter);
app.post('/api/self-tests/admin/tests/:selfTestId/imports', pdfImportLimiter);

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
app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err?.type === 'entity.too.large' || err?.code === 'LIMIT_FILE_SIZE' || err?.status === 413) {
    return res.status(413).json({
      success: false,
      message: 'Uploaded file or request payload is too large. Each PDF must be 15 MB or smaller.',
    });
  }
  if (err?.type === 'entity.parse.failed' || err?.name === 'MulterError') {
    return res.status(400).json({
      success: false,
      message: err?.message || 'Invalid request payload or multipart file upload.',
    });
  }
  if (typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 500) {
    return res.status(err.statusCode).json({
      success: false,
      message: err?.message || 'Bad request.',
    });
  }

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
  return res.status(500).json({
    success: false,
    message: 'Internal server error occurred.',
  });
});

if (process.env.NODE_ENV !== 'test') {
  // Periodic background processor for scheduled notification campaigns (every 60s)
  const schedulerTimer = setInterval(() => {
    void NotificationService.processDueScheduledCampaigns().catch((e) =>
      console.warn('[NotificationScheduler] Background check warning:', e)
    );
  }, 60_000);
  schedulerTimer.unref?.();

  const server = app.listen(PORT, HOST, () => {
    console.log(`JPID Public School Backend running on ${HOST}:${PORT}`);
  });

  // Explicit HTTP timeouts to guard against slowloris / hung uploads
  server.requestTimeout = 120_000;
  server.headersTimeout = 65_000;
  server.keepAliveTimeout = 61_000;

  server.on('error', (err) => {
    console.error('Server failed to start:', err);
    process.exit(1);
  });

  const shutdown = (signal: string) => {
    console.log(`[Server] Received ${signal}, shutting down gracefully...`);
    clearInterval(schedulerTimer);
    server.close(() => {
      console.log('[Server] HTTP server closed cleanly.');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref?.();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

export default app;
