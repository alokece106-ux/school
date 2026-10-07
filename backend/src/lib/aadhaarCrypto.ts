// ============================================
// JPID PUBLIC SCHOOL — Aadhaar Cryptographic Engine
// ============================================
// Provides AES-256-GCM authenticated encryption and
// decryption for sensitive Aadhaar numbers at rest.
// Outputs PostgREST-compatible bytea hex format (\x...).
//
// Key is retrieved server-side from AADHAAR_ENCRYPTION_KEY.
// Never exposes encryption keys or plaintext in logs or errors.
// ============================================

import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Resolves and validates the 32-byte (256-bit) encryption key from environment.
 */
function getEncryptionKey(): Buffer {
  const rawKey = process.env.AADHAAR_ENCRYPTION_KEY;
  if (!rawKey || !rawKey.trim()) {
    throw new Error(
      'Missing AADHAAR_ENCRYPTION_KEY environment variable. ' +
      'Set it in backend/.env before performing Aadhaar encryption/decryption operations.'
    );
  }

  const trimmed = rawKey.trim();
  // If provided as a 64-character hex string, parse directly
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }

  // Otherwise derive a deterministic 32-byte key via SHA-256
  return crypto.createHash('sha256').update(trimmed).digest();
}

/**
 * Encrypts a 12-digit Aadhaar number using AES-256-GCM.
 * Packed binary layout: [12-byte IV][16-byte Auth Tag][Ciphertext]
 * Returns PostgREST bytea hex string ('\\x...') and verified 4-digit suffix.
 */
export function encryptAadhaar(aadhaar: string): { encryptedHex: string; last4: string } {
  const clean = String(aadhaar || '').replace(/\s+/g, '').trim();
  if (!/^\d{12}$/.test(clean)) {
    throw new Error('Invalid Aadhaar format. Aadhaar number must contain exactly 12 digits.');
  }

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12); // Standard 96-bit IV for AES-GCM
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

  const ciphertext = Buffer.concat([
    cipher.update(clean, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag(); // 16-byte authentication tag

  const packed = Buffer.concat([iv, authTag, ciphertext]);
  const encryptedHex = `\\x${packed.toString('hex')}`;
  const last4 = clean.slice(-4);

  return { encryptedHex, last4 };
}

/**
 * Decrypts an AES-256-GCM encrypted bytea payload back to the 12-digit Aadhaar.
 * Supports '\\x' prefixed hex strings returned from PostgreSQL / PostgREST.
 * For authorized, server-side-only workflows.
 */
export function decryptAadhaar(byteaHex: string | Buffer): string {
  const key = getEncryptionKey();

  let packed: Buffer;
  if (Buffer.isBuffer(byteaHex)) {
    packed = byteaHex;
  } else if (typeof byteaHex === 'string') {
    const raw = byteaHex.startsWith('\\x') ? byteaHex.slice(2) : byteaHex.startsWith('0x') ? byteaHex.slice(2) : byteaHex;
    packed = Buffer.from(raw, 'hex');
  } else {
    throw new Error('Unsupported bytea payload type for Aadhaar decryption.');
  }

  if (packed.length < 28) {
    throw new Error('Invalid encrypted Aadhaar payload length.');
  }

  const iv = packed.subarray(0, 12);
  const authTag = packed.subarray(12, 28);
  const ciphertext = packed.subarray(28);

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return decrypted.toString('utf8');
}

/**
 * Returns an appropriately masked Aadhaar representation for UI/API display.
 * Format: "•••• •••• 1234"
 */
export function maskAadhaar(last4: string): string {
  const clean = String(last4 || '').trim();
  if (/^\d{4}$/.test(clean)) {
    return `•••• •••• ${clean}`;
  }
  return '•••• •••• ••••';
}
