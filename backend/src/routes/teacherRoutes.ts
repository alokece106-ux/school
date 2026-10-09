// ============================================
// JPID PUBLIC SCHOOL — Teacher Routes
// ============================================
// Endpoints for teacher directory queries and admin CRUD.
// Guarded with requireAdminAuth for state changes.
// ============================================

import { Router } from 'express';
import { TeacherController } from '../controllers/teacherController.js';
import { requireAdminAuth } from '../middleware/adminAuthMiddleware.js';

const router = Router();

// Public / Authenticated read endpoints
router.get('/', TeacherController.getActiveTeachers);
router.get('/admin/all', requireAdminAuth, TeacherController.getAllTeachersAdmin);
router.get('/:id', TeacherController.getById);

// Admin-only management endpoints
router.post('/', requireAdminAuth, TeacherController.create);
router.put('/:id', requireAdminAuth, TeacherController.update);
router.delete('/:id', requireAdminAuth, TeacherController.delete);

export default router;
