// ============================================
// JPID PUBLIC SCHOOL — Backend Server
// ============================================

import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import admissionRoutes from './routes/admissionRoutes.js';
import adminAccountRoutes from './routes/adminAccountRoutes.js';
import studentAdminRoutes from './routes/studentAdminRoutes.js';
import feeRoutes from './routes/feeRoutes.js';
import authRoutes from './routes/authRoutes.js';
import complaintRoutes from './routes/complaintRoutes.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middlewares
app.use(
  cors({
    origin: ['http://localhost:5173', 'http://localhost:3000', 'http://127.0.0.1:5173'],
    credentials: true,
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
app.use('/api/admin', adminAccountRoutes);
app.use('/api/fees', feeRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/complaints', complaintRoutes);

// Global Error Handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled Server Error:', err);
  res.status(500).json({
    success: false,
    message: 'Internal server error occurred.',
  });
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`JPID Public School Backend running on http://localhost:${PORT}`);
  });
}

export default app;
