// ============================================
// JPID PUBLIC SCHOOL — Student Admin Controller
// ============================================
// Administrative controller for student master data operations.
// Guarded strictly by `requireAdminAuth`.
// ============================================

import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/adminAuthMiddleware.js';
import { StudentAdminService, normalizeOptionalDate } from '../services/studentAdminService.js';

export class StudentAdminController {
  /**
   * GET /api/admin/students/academic-master
   * Retrieves active academic session, classes, sections, and fee structures.
   */
  static async getAcademicMaster(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const result = await StudentAdminService.getAcademicMaster();
      if (!result.success) {
        res.status(500).json({ success: false, message: result.error });
        return;
      }
      res.status(200).json({ success: true, data: result.data });
    } catch (err: any) {
      console.error('Error in StudentAdminController.getAcademicMaster:', err);
      res.status(500).json({ success: false, message: 'Internal server error while retrieving academic master data.' });
    }
  }

  /**
   * Parses single or repeated query parameters into trimmed non-empty strings.
   * Commas are only split for simple tokens (e.g. gender/classId), never for free-text addresses.
   */
  private static parseMultiQueryParam(raw: unknown, splitCommas: boolean): string[] {
    if (raw === undefined || raw === null) return [];
    const items = Array.isArray(raw) ? raw : [raw];
    const result: string[] = [];
    for (const item of items) {
      if (typeof item !== 'string') continue;
      if (splitCommas) {
        for (const part of item.split(',')) {
          const trimmed = part.trim();
          if (trimmed) result.push(trimmed);
        }
      } else {
        const trimmed = item.trim();
        if (trimmed) result.push(trimmed);
      }
    }
    return result;
  }

  /**
   * GET /api/admin/students
   * Lists students with pagination, search, status, and multi-facet filtering.
   */
  static async list(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const page = parseInt(req.query.page as string, 10) || 1;
      const limit = parseInt(req.query.limit as string, 10) || 20;
      const search = (req.query.search as string) || undefined;
      const accountStatus = (req.query.accountStatus as any) || undefined;
      const isActive =
        req.query.isActive === 'true'
          ? true
          : req.query.isActive === 'false'
          ? false
          : undefined;

      const genders = [
        ...StudentAdminController.parseMultiQueryParam(req.query.gender, true),
        ...StudentAdminController.parseMultiQueryParam(req.query.genders, true),
      ];
      const addresses = [
        ...StudentAdminController.parseMultiQueryParam(req.query.address, false),
        ...StudentAdminController.parseMultiQueryParam(req.query.addresses, false),
      ];
      const classIds = [
        ...StudentAdminController.parseMultiQueryParam(req.query.classId, true),
        ...StudentAdminController.parseMultiQueryParam(req.query.classIds, true),
      ];
      const classNames = [
        ...StudentAdminController.parseMultiQueryParam(req.query.class, true),
        ...StudentAdminController.parseMultiQueryParam(req.query.className, true),
      ];

      const result = await StudentAdminService.listStudents({
        page,
        limit,
        search,
        isActive,
        accountStatus,
        genders,
        addresses,
        classIds,
        classNames,
      });

      if (!result.success) {
        res.status(500).json({ success: false, message: result.error });
        return;
      }

      res.status(200).json({
        success: true,
        data: result.data,
        pagination: result.pagination,
        stats: result.stats,
        filterOptions: result.filterOptions,
      });
    } catch (err: any) {
      console.error('Error in StudentAdminController.list:', err);
      res.status(500).json({ success: false, message: 'Internal server error while listing students.' });
    }
  }

  /**
   * GET /api/admin/students/:id
   * Retrieves single student details and academic trajectory.
   */
  static async getById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = (req.params.id as string || '').trim();
      if (!id) {
        res.status(400).json({ success: false, message: 'Student ID is required.' });
        return;
      }

      const result = await StudentAdminService.getStudentById(id);
      if (!result.success) {
        res.status(result.error?.includes('not found') ? 404 : 500).json({
          success: false,
          message: result.error,
        });
        return;
      }

      res.status(200).json({ success: true, data: result.data });
    } catch (err: any) {
      console.error('Error in StudentAdminController.getById:', err);
      res.status(500).json({ success: false, message: 'Internal server error while retrieving student.' });
    }
  }

  /**
   * POST /api/admin/students
   * Creates a new student record and provisions Supabase Auth account.
   */
  static async create(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        fullName,
        dateOfBirth,
        gender,
        religion,
        caste,
        classId,
        sectionId,
        rollNumber,
        fatherGuardianName,
        contactPhone,
        address,
        dateOfAdmission,
      } = req.body || {};

      // Required fields validation (Date of Birth is optional)
      if (
        !fullName ||
        !gender ||
        !religion ||
        !classId ||
        !sectionId ||
        rollNumber === undefined ||
        rollNumber === null ||
        !fatherGuardianName ||
        !contactPhone ||
        !address
      ) {
        res.status(400).json({
          success: false,
          message: 'All required fields (Full Name, Gender, Religion, Class, Section, Roll Number, Guardian Name, Mobile Number, Full Address) must be filled.',
        });
        return;
      }

      const dobCheck = normalizeOptionalDate(dateOfBirth);
      if (!dobCheck.valid) {
        res.status(400).json({
          success: false,
          message: dobCheck.error,
        });
        return;
      }

      const cleanPhone = String(contactPhone).replace(/\D/g, '');
      if (cleanPhone.length < 10) {
        res.status(400).json({
          success: false,
          message: 'Valid 10-digit mobile number is required.',
        });
        return;
      }

      const parsedRoll = parseInt(String(rollNumber), 10);
      if (isNaN(parsedRoll) || parsedRoll <= 0) {
        res.status(400).json({
          success: false,
          message: 'Valid positive roll number is required.',
        });
        return;
      }

      const result = await StudentAdminService.createStudent({
        fullName: String(fullName),
        dateOfBirth: dobCheck.value ?? null,
        gender: gender,
        religion: String(religion),
        caste: caste ? String(caste) : undefined,
        classId: String(classId),
        sectionId: String(sectionId),
        rollNumber: parsedRoll,
        fatherGuardianName: String(fatherGuardianName),
        contactPhone: cleanPhone,
        address: String(address),
        dateOfAdmission: dateOfAdmission ? String(dateOfAdmission) : undefined,
      });

      if (!result.success) {
        res.status(result.error?.includes('already exists') ? 409 : 400).json({
          success: false,
          message: result.error,
        });
        return;
      }

      res.status(201).json({
        success: true,
        message: 'Student record and authentication account created successfully.',
        data: result.data,
      });
    } catch (err: any) {
      console.error('Error in StudentAdminController.create:', err);
      res.status(500).json({ success: false, message: 'Internal server error while creating student.' });
    }
  }

  /**
   * PUT /api/admin/students/:id
   * Updates student details without altering permanent admission number or Auth password.
   */
  static async update(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = (req.params.id as string || '').trim();
      if (!id) {
        res.status(400).json({ success: false, message: 'Student ID is required.' });
        return;
      }

      const {
        fullName,
        dateOfBirth,
        gender,
        religion,
        caste,
        classId,
        sectionId,
        rollNumber,
        fatherGuardianName,
        contactPhone,
        address,
        isActive,
      } = req.body || {};

      let parsedRoll: number | undefined;
      if (rollNumber !== undefined && rollNumber !== null && String(rollNumber).trim() !== '') {
        parsedRoll = parseInt(String(rollNumber), 10);
        if (isNaN(parsedRoll) || parsedRoll <= 0) {
          res.status(400).json({ success: false, message: 'Roll number must be a positive integer.' });
          return;
        }
      }

      let cleanPhone: string | undefined;
      if (contactPhone !== undefined && contactPhone !== null && String(contactPhone).trim() !== '') {
        cleanPhone = String(contactPhone).replace(/\D/g, '');
        if (cleanPhone.length < 10) {
          res.status(400).json({ success: false, message: 'Mobile number must be at least 10 digits.' });
          return;
        }
      }

      const dobCheck = normalizeOptionalDate(dateOfBirth);
      if (!dobCheck.valid) {
        res.status(400).json({
          success: false,
          message: dobCheck.error,
        });
        return;
      }

      const result = await StudentAdminService.updateStudent(id, {
        fullName: fullName ? String(fullName) : undefined,
        dateOfBirth: dobCheck.value,
        gender: gender,
        religion: religion !== undefined
          ? (religion === null || String(religion).trim() === '' ? null : String(religion).trim())
          : undefined,
        caste: caste !== undefined ? String(caste) : undefined,
        classId: classId ? String(classId) : undefined,
        sectionId: sectionId ? String(sectionId) : undefined,
        rollNumber: parsedRoll,
        fatherGuardianName: fatherGuardianName ? String(fatherGuardianName) : undefined,
        contactPhone: cleanPhone,
        address: address !== undefined
          ? (address === null || String(address).trim() === '' ? null : String(address).trim())
          : undefined,
        isActive: typeof isActive === 'boolean' ? isActive : undefined,
      });

      if (!result.success) {
        res.status(400).json({ success: false, message: result.error });
        return;
      }

      res.status(200).json({
        success: true,
        message: 'Student record updated successfully.',
        data: result.data,
      });
    } catch (err: any) {
      console.error('Error in StudentAdminController.update:', err);
      res.status(500).json({ success: false, message: 'Internal server error while updating student.' });
    }
  }

  /**
   * POST /api/admin/students/:id/deactivate
   * Deactivates student record without deleting historical data.
   */
  static async deactivate(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = (req.params.id as string || '').trim();
      if (!id) {
        res.status(400).json({ success: false, message: 'Student ID is required.' });
        return;
      }

      const result = await StudentAdminService.deactivateStudent(id);
      if (!result.success) {
        res.status(result.error?.includes('not found') ? 404 : 400).json({
          success: false,
          message: result.error,
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: result.message || 'Student deactivated successfully.',
      });
    } catch (err: any) {
      console.error('Error in StudentAdminController.deactivate:', err);
      res.status(500).json({ success: false, message: 'Internal server error while deactivating student.' });
    }
  }

  /**
   * DELETE /api/admin/students/:id
   * Permanently deletes a student record if no financial transactions (fee_payments) exist.
   * If payments exist, blocks deletion strictly with HTTP 409 Conflict.
   */
  static async delete(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = (req.params.id as string || '').trim();
      if (!id) {
        res.status(400).json({ success: false, message: 'Student ID is required.' });
        return;
      }

      const result = await StudentAdminService.deleteStudent(id);
      if (!result.success) {
        if (result.hasFinancialRecords) {
          res.status(409).json({
            success: false,
            message: result.error,
            hasFinancialRecords: true,
          });
          return;
        }

        if (result.error?.includes('not found')) {
          res.status(404).json({ success: false, message: result.error });
          return;
        }

        res.status(400).json({ success: false, message: result.error });
        return;
      }

      res.status(200).json({
        success: true,
        message: result.message || 'Student permanently deleted successfully.',
        data: result.deletedStudent,
      });
    } catch (err: any) {
      console.error('Error in StudentAdminController.delete:', err);
      res.status(500).json({ success: false, message: 'Internal server error while deleting student.' });
    }
  }
}
