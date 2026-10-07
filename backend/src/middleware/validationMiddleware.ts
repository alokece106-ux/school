// ============================================
// JPID PUBLIC SCHOOL — Validation Middleware
// ============================================

import type { Request, Response, NextFunction } from 'express';

export function validateAdmissionEnquiry(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const {
    student_name,
    date_of_birth,
    gender,
    class_applying_for,
    father_guardian_name,
    mother_name,
    mobile_number,
    address,
    religion,
    aadhaar_number,
  } = req.body;

  const errors: Record<string, string> = {};

  // 1. Student Name
  if (!student_name || typeof student_name !== 'string' || !student_name.trim()) {
    errors.student_name = "Please enter the student's name.";
  }

  // 2. Date of Birth
  if (!date_of_birth || typeof date_of_birth !== 'string') {
    errors.date_of_birth = 'Please enter a valid date of birth.';
  } else {
    const dob = new Date(date_of_birth);
    if (isNaN(dob.getTime())) {
      errors.date_of_birth = 'Please enter a valid date of birth.';
    } else {
      const today = new Date();
      today.setHours(23, 59, 59, 999);
      if (dob > today) {
        errors.date_of_birth = 'Date of birth cannot be in the future.';
      }
    }
  }

  // 3. Gender
  const validGenders = ['Male', 'Female', 'Other'];
  if (!gender || !validGenders.includes(gender)) {
    errors.gender = "Please select the student's gender.";
  }

  // 4. Class Applying For
  if (!class_applying_for || typeof class_applying_for !== 'string' || !class_applying_for.trim()) {
    errors.class_applying_for = 'Please select the class you are applying for.';
  }

  // 5. Father's / Guardian's Name
  if (!father_guardian_name || typeof father_guardian_name !== 'string' || !father_guardian_name.trim()) {
    errors.father_guardian_name = "Please enter the father's or guardian's name.";
  }

  // 6. Mother's Name
  if (!mother_name || typeof mother_name !== 'string' || !mother_name.trim()) {
    errors.mother_name = "Please enter the mother's name.";
  }

  // 7. Mobile Number (Indian 10-digit mobile number)
  const mobileClean = String(mobile_number || '').trim();
  const mobileRegex = /^[6-9]\d{9}$/;
  if (!mobileClean || !mobileRegex.test(mobileClean)) {
    errors.mobile_number = 'Please enter a valid 10-digit mobile number.';
  }

  // 8. Address
  if (!address || typeof address !== 'string' || !address.trim()) {
    errors.address = 'Please enter the address.';
  }

  // 9. Religion
  if (!religion || typeof religion !== 'string' || !religion.trim()) {
    errors.religion = 'Please enter/select the religion.';
  }

  // 10. Aadhaar Number (12 digits required)
  const aadhaarClean = String(aadhaar_number || '').replace(/\s+/g, '').trim();
  const aadhaarRegex = /^\d{12}$/;
  if (!aadhaarClean || !aadhaarRegex.test(aadhaarClean)) {
    errors.aadhaar_number = 'Please enter a valid 12-digit Aadhaar number.';
  }

  // Note: Caste is explicitly optional!

  if (Object.keys(errors).length > 0) {
    res.status(400).json({
      success: false,
      message: "We couldn't submit your enquiry right now. Please check your details and try again.",
      errors,
    });
    return;
  }

  // Normalize sanitized values back to req.body
  req.body.student_name = student_name.trim();
  req.body.father_guardian_name = father_guardian_name.trim();
  req.body.mother_name = mother_name.trim();
  req.body.mobile_number = mobileClean;
  req.body.address = address.trim();
  req.body.religion = religion.trim();
  req.body.caste = (req.body.caste || '').trim();
  req.body.aadhaar_number = aadhaarClean;

  next();
}
