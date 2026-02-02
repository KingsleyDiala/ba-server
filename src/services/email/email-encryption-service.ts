/**
 * Email Encryption Service
 * Handles encrypting/decrypting IMAP and SMTP passwords using AES-256-GCM
 */

import crypto from "crypto";
import { env } from "../../config/env.js";
import { logger } from "../../utils/logger.js";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;

/**
 * Get the encryption key from environment variable
 * In development, falls back to a derived key with a warning
 */
const getEncryptionKey = (): Buffer => {
  const key = env.EMAIL_ENCRYPTION_KEY || process.env.EMAIL_ENCRYPTION_KEY;
  if (!key) {
    // For development only - in production, this should be set
    logger.warn("EMAIL_ENCRYPTION_KEY not set, using default key (NOT SECURE FOR PRODUCTION)");
    return crypto.scryptSync("default-dev-key", "salt", 32);
  }
  // If key is provided, derive a 32-byte key using scrypt
  return crypto.scryptSync(key, "email-salt", 32);
};

/**
 * Encrypt a password using AES-256-GCM
 * @param password - The plaintext password to encrypt
 * @returns Base64 encoded string containing IV + encrypted data + auth tag
 */
export const encryptPassword = (password: string): string => {
  if (!password) {
    throw new Error("Password cannot be empty");
  }

  try {
    const key = getEncryptionKey();
    const iv = crypto.randomBytes(IV_LENGTH);

    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
    const authTag = cipher.getAuthTag();

    // Combine IV + encrypted data + auth tag
    const combined = Buffer.concat([iv, encrypted, authTag]);
    return combined.toString("base64");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    throw new Error(`Failed to encrypt password: ${message}`);
  }
};

/**
 * Decrypt an encrypted password
 * @param encryptedPassword - Base64 encoded string containing IV + encrypted data + auth tag
 * @returns The decrypted plaintext password
 */
export const decryptPassword = (encryptedPassword: string): string => {
  if (!encryptedPassword) {
    throw new Error("Encrypted password cannot be empty");
  }

  try {
    const key = getEncryptionKey();
    const combined = Buffer.from(encryptedPassword, "base64");

    // Validate minimum length (IV + at least 1 byte + auth tag)
    const minLength = IV_LENGTH + 1 + AUTH_TAG_LENGTH;
    if (combined.length < minLength) {
      throw new Error("Invalid encrypted data format");
    }

    // Extract IV, encrypted data, and auth tag
    const iv = combined.subarray(0, IV_LENGTH);
    const authTag = combined.subarray(combined.length - AUTH_TAG_LENGTH);
    const encrypted = combined.subarray(IV_LENGTH, combined.length - AUTH_TAG_LENGTH);

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);

    return decrypted.toString("utf8");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    throw new Error(`Failed to decrypt password: ${message}`);
  }
};

/**
 * Check if a string appears to be encrypted (base64 with correct length)
 * Useful for migration scenarios where you need to detect unencrypted passwords
 * @param value - The string to check
 * @returns true if the value appears to be encrypted
 */
export const isEncrypted = (value: string): boolean => {
  if (!value) {
    return false;
  }

  try {
    const decoded = Buffer.from(value, "base64");
    // Check if the decoded length is valid (IV + at least 1 byte + auth tag)
    const minLength = IV_LENGTH + 1 + AUTH_TAG_LENGTH;
    return decoded.length >= minLength;
  } catch {
    return false;
  }
};
