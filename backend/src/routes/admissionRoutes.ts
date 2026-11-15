// ============================================
// JPID PUBLIC SCHOOL — Admission Routes
// ============================================
// Public endpoints allow prospective parents/students
// to submit admission enquiries.
//
// Administrative endpoints (list, detail, status update, deletion)
// are strictly protected behind Supabase Auth admin authorization.
// ============================================

import { Router } from 'express';
import { AdmissionController } from '../controllers/admissionController.js';
import { validateAdmissionEnquiry } from '../middleware/validationMiddleware.js';
import { requireAdminAuth } from '../middleware/adminAuthMiddleware.js';

const router = Router();

// Public route: submit a new admission enquiry
router.post('/', validateAdmissionEnquiry, AdmissionController.create);

// Admin routes: require authenticated Supabase admin session
router.get('/', requireAdminAuth, AdmissionController.getAll);
router.get('/:id', requireAdminAuth, AdmissionController.getById);
router.patch('/:id/status', requireAdminAuth, AdmissionController.updateStatus);
router.post('/:id/admit', requireAdminAuth, AdmissionController.admitStudent);
router.delete('/:id', requireAdminAuth, AdmissionController.delete);

export default router;
