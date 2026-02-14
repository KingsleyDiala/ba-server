/**
 * Crypto Utilities
 * AES-256-GCM encryption/decryption for sensitive data like TOTP secrets
 */

import crypto from "crypto";
import { env } from "../config/env.js";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16; // 128 bits
const AUTH_TAG_LENGTH = 16; // 128 bits
const KEY_LENGTH = 32; // 256 bits

// Default salt value (used if ENCRYPTION_SALT not set in environment)
const DEFAULT_ENCRYPTION_SALT = "ba-2fa-encryption-salt";

/**
 * Derives a 256-bit encryption key from the JWT secret
 * Uses PBKDF2 with a configurable salt for deterministic key derivation
 * Salt can be configured via ENCRYPTION_SALT environment variable
 */
function deriveKey(): Buffer {
  const saltValue = env.ENCRYPTION_SALT || DEFAULT_ENCRYPTION_SALT;
  const salt = Buffer.from(saltValue, "utf-8");
  return crypto.pbkdf2Sync(env.JWT_SECRET, salt, 100000, KEY_LENGTH, "sha256");
}

/**
 * Encrypts a string using AES-256-GCM
 * Returns a base64 string containing: IV + AuthTag + Ciphertext
 */
export function encrypt(plaintext: string): string {
  const key = deriveKey();
  const iv = crypto.randomBytes(IV_LENGTH);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(plaintext, "utf8");
  encrypted = Buffer.concat([encrypted, cipher.final()]);

  const authTag = cipher.getAuthTag();

  // Combine IV + AuthTag + Ciphertext
  const combined = Buffer.concat([iv, authTag, encrypted]);
  return combined.toString("base64");
}

/**
 * Decrypts a base64 string encrypted with encrypt()
 * Expects format: IV (16 bytes) + AuthTag (16 bytes) + Ciphertext
 */
export function decrypt(encryptedBase64: string): string {
  const key = deriveKey();
  const combined = Buffer.from(encryptedBase64, "base64");

  // Extract components
  const iv = combined.subarray(0, IV_LENGTH);
  const authTag = combined.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
  const ciphertext = combined.subarray(IV_LENGTH + AUTH_TAG_LENGTH);

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(ciphertext);
  decrypted = Buffer.concat([decrypted, decipher.final()]);

  return decrypted.toString("utf8");
}

/**
 * Generates cryptographically secure random bytes as hex string
 */
export function generateSecureToken(length: number = 32): string {
  return crypto.randomBytes(length).toString("hex");
}

/**
 * Generates a random backup code (8 alphanumeric characters)
 */
export function generateBackupCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Excludes I, O, 0, 1 for readability
  let code = "";
  const randomBytes = crypto.randomBytes(8);
  for (let i = 0; i < 8; i++) {
    code += chars[randomBytes[i]! % chars.length];
  }
  return code;
}

/**
 * Generates a set of backup codes
 */
export function generateBackupCodes(count: number = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    codes.push(generateBackupCode());
  }
  return codes;
}

/**
 * Generates a 6-digit numeric OTP code
 */
export function generateEmailOtpCode(): string {
  const randomBytes = crypto.randomBytes(4);
  const num = randomBytes.readUInt32BE(0) % 1000000;
  return num.toString().padStart(6, "0");
}

// =============================================================================
// Attendance QR Token (HMAC-SHA256, rotating 30-second windows)
// =============================================================================

const QR_TOKEN_WINDOW_SECONDS = 30;

/**
 * Generates an HMAC-SHA256 attendance QR token for a specific time window.
 * Tokens are stateless and rotate every 30 seconds.
 *
 * @param lessonId - The lesson ID
 * @param instructorEntityId - The instructor's entity ID (binds token to instructor)
 * @param windowOffset - Offset from current time window (0 = current, -1 = previous)
 * @returns 64-character hex string
 */
export function generateAttendanceQrToken(
  lessonId: string,
  instructorEntityId: string,
  windowOffset: number = 0
): string {
  const timeWindow = Math.floor(Date.now() / (QR_TOKEN_WINDOW_SECONDS * 1000)) + windowOffset;
  const payload = `attendance:${lessonId}:${instructorEntityId}:${timeWindow}`;
  return crypto.createHmac("sha256", env.JWT_SECRET).update(payload).digest("hex");
}

/**
 * Validates an attendance QR token against the current and previous time windows.
 * Uses timing-safe comparison to prevent timing attacks.
 *
 * @param token - The 64-char hex token to validate
 * @param lessonId - The lesson ID
 * @param instructorEntityId - The instructor's entity ID
 * @returns true if token matches current or previous window
 */
export function validateAttendanceQrToken(
  token: string,
  lessonId: string,
  instructorEntityId: string
): boolean {
  if (!token || token.length !== 64) {
    return false;
  }

  const tokenBuffer = Buffer.from(token, "hex");
  if (tokenBuffer.length !== 32) {
    return false;
  }

  // Check current window and previous window (grace period for clock skew)
  for (const offset of [0, -1]) {
    const expected = generateAttendanceQrToken(lessonId, instructorEntityId, offset);
    const expectedBuffer = Buffer.from(expected, "hex");
    if (crypto.timingSafeEqual(tokenBuffer, expectedBuffer)) {
      return true;
    }
  }

  return false;
}
