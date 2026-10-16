// ============================================
// JPID PUBLIC SCHOOL — Pre-Deployment Verification Test Suite
// ============================================

import assert from 'node:assert';
import { encryptAadhaar, decryptAadhaar, maskAadhaar } from '../lib/aadhaarCrypto.js';
import { FeeService } from '../services/feeService.js';
import { ComplaintModel } from '../models/complaintModel.js';

async function runTests() {
  console.log('--- STARTING PRE-DEPLOYMENT VERIFICATION TESTS ---');

  // 1. Aadhaar Encryption, Decryption & Masking Tests
  console.log('[Test 1] Aadhaar Cryptographic Engine:');
  const validAadhaar = '987654321098';
  const encrypted = encryptAadhaar(validAadhaar);
  assert(encrypted.encryptedHex.startsWith('\\x'), 'Encrypted hex must have PostgREST \\x prefix');
  assert.strictEqual(encrypted.last4, '1098', 'Last 4 digits must match');

  const decrypted = decryptAadhaar(encrypted.encryptedHex);
  assert.strictEqual(decrypted, validAadhaar, 'Decrypted Aadhaar must match original plaintext');

  const masked = maskAadhaar(encrypted.last4);
  assert.strictEqual(masked, '•••• •••• 1098', 'Masked format must be "•••• •••• 1098"');

  // Test invalid Aadhaar length rejection
  assert.throws(
    () => encryptAadhaar('12345'),
    /Invalid Aadhaar format/,
    'Must reject invalid Aadhaar number length'
  );
  console.log('  ✓ Aadhaar AES-256-GCM encryption, decryption, and masking verified.');

  // 2. Fee Calculation & Allocation Consistency Tests
  console.log('[Test 2] Fee Ledger Allocation & Receipt Integrity:');
  const nextReceipt = await FeeService.generateNextReceiptNumber();
  assert(/^RCP-\d{6}$/.test(nextReceipt), `Receipt number must match RCP-XXXXXX format, got ${nextReceipt}`);
  const seqNum = parseInt(nextReceipt.replace('RCP-', ''), 10);
  assert(seqNum >= 444, `Receipt number sequence must be >= 444 to avoid existing receipts in DB, got ${seqNum}`);

  // Test allocation sum mismatch validation
  const invalidPaymentResult = await FeeService.recordPayment({
    studentId: '781218dd-2e84-49f1-a4f7-7b6c51c5d8f4',
    amount: 1500,
    paymentDate: '2026-10-10',
    paymentMode: 'cash',
    allocations: [
      {
        allocationType: 'monthly_fee',
        amount: 1000, // Sum = 1000, but payment is 1500 -> Mismatch!
        billingMonth: 4,
        billingYear: 2026,
      },
    ],
  });
  assert.strictEqual(invalidPaymentResult.success, false, 'Must reject payment with allocation sum mismatch');
  assert(invalidPaymentResult.error?.includes('Sum of allocations'), 'Must return allocation sum error message');

  // Test auto-allocation for manual amount without selecting months
  const autoAllocations = FeeService.computeAutoAllocations('781218dd-2e84-49f1-a4f7-7b6c51c5d8f4', 2500);
  const totalAllocated = autoAllocations.reduce((sum, a) => sum + a.amount, 0);
  assert.strictEqual(Math.round(totalAllocated), 2500, 'Auto allocations must total exact payment amount');
  console.log('  ✓ Fee payment allocation validation, receipt generation, and auto-allocation verified.');

  // 3. Complaint Model Format & Validation Tests
  console.log('[Test 3] Complaint Lifecycle & Validation:');
  const devComplaint = await ComplaintModel.create({
    student_name: 'Test Student',
    admission_number: 'ABHI2168',
    parent_name: 'Test Parent',
    mobile_number: '9839401234',
    description: 'Pre-deployment verification test complaint description.',
  });
  assert(devComplaint.id, 'Complaint must have a valid ID');
  assert(/^CMP-\d{4}-\d{4}$/.test(devComplaint.complaint_id), `Complaint tracking ID must match CMP-YYYY-XXXX, got ${devComplaint.complaint_id}`);
  assert.strictEqual(devComplaint.status, 'New', 'Initial status must be New');
  console.log('  ✓ Complaint tracking ID generation and creation verified.');

  console.log('\n======================================================');
  console.log('ALL PRE-DEPLOYMENT VERIFICATION TESTS PASSED CLEANLY!');
  console.log('======================================================');
}

runTests().catch((err) => {
  console.error('VERIFICATION TEST FAILED:', err);
  process.exit(1);
});
