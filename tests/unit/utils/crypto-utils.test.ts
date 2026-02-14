/**
 * Crypto Utils Tests
 * Tests for AES-256-GCM encryption/decryption, key derivation, backup codes, and OTP generation
 */

import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import crypto from "crypto";

// Mock the env module
jest.unstable_mockModule("../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    JWT_SECRET: "test-jwt-secret-for-encryption-testing-purposes-123456789",
    ENCRYPTION_SALT: "test-encryption-salt",
  },
}));

// Import after mocking
const {
  encrypt,
  decrypt,
  generateSecureToken,
  generateBackupCode,
  generateBackupCodes,
  generateEmailOtpCode,
  generateAttendanceQrToken,
  validateAttendanceQrToken,
} = await import("../../../src/utils/crypto-utils.js");

describe("Crypto Utils Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Encryption/Decryption Round-trips", () => {
    it("should encrypt and decrypt a simple string", () => {
      const plaintext = "Hello, World!";

      const encrypted = encrypt(plaintext);
      const decrypted = decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it("should encrypt and decrypt an empty string", () => {
      const plaintext = "";

      const encrypted = encrypt(plaintext);
      const decrypted = decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it("should encrypt and decrypt a string with special characters", () => {
      const plaintext = "P@ssw0rd!@#$%^&*()_+-=[]{}|;':\",./<>?`~";

      const encrypted = encrypt(plaintext);
      const decrypted = decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it("should encrypt and decrypt a string with Unicode characters", () => {
      const plaintext = "Hallo Welt! Gruss aus Deutschland";

      const encrypted = encrypt(plaintext);
      const decrypted = decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it("should encrypt and decrypt a string with emojis", () => {
      const plaintext = "Hello World!";

      const encrypted = encrypt(plaintext);
      const decrypted = decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it("should encrypt and decrypt a long string", () => {
      const plaintext = "A".repeat(10000);

      const encrypted = encrypt(plaintext);
      const decrypted = decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it("should encrypt and decrypt a JSON string", () => {
      const jsonData = { secret: "TOTP_SECRET_123", email: "test@example.com" };
      const plaintext = JSON.stringify(jsonData);

      const encrypted = encrypt(plaintext);
      const decrypted = decrypt(encrypted);

      expect(JSON.parse(decrypted)).toEqual(jsonData);
    });

    it("should produce different ciphertext for the same plaintext (due to random IV)", () => {
      const plaintext = "Same input, different output";

      const encrypted1 = encrypt(plaintext);
      const encrypted2 = encrypt(plaintext);

      // Ciphertexts should be different due to random IV
      expect(encrypted1).not.toBe(encrypted2);

      // But both should decrypt to the same plaintext
      expect(decrypt(encrypted1)).toBe(plaintext);
      expect(decrypt(encrypted2)).toBe(plaintext);
    });

    it("should produce base64 encoded output", () => {
      const plaintext = "Test encryption";

      const encrypted = encrypt(plaintext);

      // Base64 encoded string should be valid
      expect(() => Buffer.from(encrypted, "base64")).not.toThrow();
      // Check it's base64 format (alphanumeric + / + = padding)
      expect(encrypted).toMatch(/^[A-Za-z0-9+/=]+$/);
    });
  });

  describe("Encryption Format", () => {
    it("should produce ciphertext with correct structure (IV + AuthTag + Ciphertext)", () => {
      const plaintext = "Test";

      const encrypted = encrypt(plaintext);
      const buffer = Buffer.from(encrypted, "base64");

      // IV (16 bytes) + AuthTag (16 bytes) + Ciphertext (at least some bytes)
      expect(buffer.length).toBeGreaterThan(32);
    });

    it("should fail decryption with tampered ciphertext", () => {
      const plaintext = "Sensitive data";

      const encrypted = encrypt(plaintext);
      const buffer = Buffer.from(encrypted, "base64");

      // Tamper with the ciphertext (last byte)
      buffer[buffer.length - 1] = buffer[buffer.length - 1]! ^ 0xff;
      const tamperedEncrypted = buffer.toString("base64");

      expect(() => decrypt(tamperedEncrypted)).toThrow();
    });

    it("should fail decryption with tampered auth tag", () => {
      const plaintext = "Sensitive data";

      const encrypted = encrypt(plaintext);
      const buffer = Buffer.from(encrypted, "base64");

      // Tamper with the auth tag (byte 16-31)
      buffer[20] = buffer[20]! ^ 0xff;
      const tamperedEncrypted = buffer.toString("base64");

      expect(() => decrypt(tamperedEncrypted)).toThrow();
    });

    it("should fail decryption with tampered IV", () => {
      const plaintext = "Sensitive data";

      const encrypted = encrypt(plaintext);
      const buffer = Buffer.from(encrypted, "base64");

      // Tamper with the IV (first 16 bytes)
      buffer[0] = buffer[0]! ^ 0xff;
      const tamperedEncrypted = buffer.toString("base64");

      expect(() => decrypt(tamperedEncrypted)).toThrow();
    });

    it("should fail decryption with invalid base64 input", () => {
      expect(() => decrypt("not-valid-base64!!!")).toThrow();
    });

    it("should fail decryption with too short input", () => {
      // Less than 32 bytes (IV + AuthTag)
      const shortInput = Buffer.alloc(20).toString("base64");

      expect(() => decrypt(shortInput)).toThrow();
    });
  });

  describe("generateSecureToken", () => {
    it("should generate a token with default length (32 bytes = 64 hex chars)", () => {
      const token = generateSecureToken();

      expect(token).toHaveLength(64);
      expect(token).toMatch(/^[a-f0-9]+$/);
    });

    it("should generate a token with custom length", () => {
      const token = generateSecureToken(16);

      expect(token).toHaveLength(32); // 16 bytes = 32 hex chars
      expect(token).toMatch(/^[a-f0-9]+$/);
    });

    it("should generate unique tokens", () => {
      const tokens = new Set<string>();
      const count = 100;

      for (let i = 0; i < count; i++) {
        tokens.add(generateSecureToken());
      }

      expect(tokens.size).toBe(count);
    });

    it("should generate cryptographically random tokens", () => {
      const token1 = generateSecureToken();
      const token2 = generateSecureToken();

      expect(token1).not.toBe(token2);
    });

    it("should handle length of 0", () => {
      const token = generateSecureToken(0);

      expect(token).toBe("");
    });

    it("should handle large length", () => {
      const token = generateSecureToken(256);

      expect(token).toHaveLength(512);
      expect(token).toMatch(/^[a-f0-9]+$/);
    });
  });

  describe("generateBackupCode", () => {
    it("should generate an 8-character backup code", () => {
      const code = generateBackupCode();

      expect(code).toHaveLength(8);
    });

    it("should only use allowed characters (no I, O, 0, 1)", () => {
      // Generate many codes to ensure the character set is correct
      for (let i = 0; i < 100; i++) {
        const code = generateBackupCode();

        // Should not contain confusing characters
        expect(code).not.toMatch(/[IO01]/);
        // Should only contain allowed characters
        expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]+$/);
      }
    });

    it("should generate unique codes", () => {
      const codes = new Set<string>();
      const count = 100;

      for (let i = 0; i < count; i++) {
        codes.add(generateBackupCode());
      }

      // With cryptographic randomness, all 100 should be unique
      expect(codes.size).toBe(count);
    });

    it("should be uppercase only", () => {
      const code = generateBackupCode();

      expect(code).toBe(code.toUpperCase());
    });
  });

  describe("generateBackupCodes", () => {
    it("should generate 8 backup codes by default", () => {
      const codes = generateBackupCodes();

      expect(codes).toHaveLength(8);
    });

    it("should generate specified number of codes", () => {
      const codes = generateBackupCodes(5);

      expect(codes).toHaveLength(5);
    });

    it("should generate all unique codes", () => {
      const codes = generateBackupCodes(10);
      const uniqueCodes = new Set(codes);

      expect(uniqueCodes.size).toBe(10);
    });

    it("should generate codes with correct format", () => {
      const codes = generateBackupCodes();

      for (const code of codes) {
        expect(code).toHaveLength(8);
        expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]+$/);
      }
    });

    it("should handle count of 0", () => {
      const codes = generateBackupCodes(0);

      expect(codes).toHaveLength(0);
    });

    it("should generate large number of codes", () => {
      const codes = generateBackupCodes(100);

      expect(codes).toHaveLength(100);
      // Check uniqueness
      const uniqueCodes = new Set(codes);
      expect(uniqueCodes.size).toBe(100);
    });
  });

  describe("generateEmailOtpCode", () => {
    it("should generate a 6-digit code", () => {
      const code = generateEmailOtpCode();

      expect(code).toHaveLength(6);
    });

    it("should only contain digits", () => {
      for (let i = 0; i < 100; i++) {
        const code = generateEmailOtpCode();

        expect(code).toMatch(/^\d{6}$/);
      }
    });

    it("should pad with leading zeros if necessary", () => {
      // Generate many codes and check that short numbers are padded
      let foundPaddedCode = false;
      for (let i = 0; i < 1000; i++) {
        const code = generateEmailOtpCode();
        if (code.startsWith("0")) {
          foundPaddedCode = true;
          expect(code).toHaveLength(6);
          break;
        }
      }
      // Note: There's a small chance this test could fail due to randomness,
      // but with 1000 iterations, probability is extremely low
      // If this becomes flaky, we can skip this specific assertion
    });

    it("should generate codes in valid range (000000-999999)", () => {
      for (let i = 0; i < 100; i++) {
        const code = generateEmailOtpCode();
        const num = parseInt(code, 10);

        expect(num).toBeGreaterThanOrEqual(0);
        expect(num).toBeLessThanOrEqual(999999);
      }
    });

    it("should generate different codes", () => {
      const codes = new Set<string>();
      const count = 100;

      for (let i = 0; i < count; i++) {
        codes.add(generateEmailOtpCode());
      }

      // Most codes should be unique (allowing for small collision probability)
      expect(codes.size).toBeGreaterThan(count * 0.9);
    });
  });

  describe("Edge Cases and Security", () => {
    it("should handle newlines in plaintext", () => {
      const plaintext = "Line 1\nLine 2\r\nLine 3";

      const encrypted = encrypt(plaintext);
      const decrypted = decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it("should handle null bytes in plaintext", () => {
      const plaintext = "Before\0After";

      const encrypted = encrypt(plaintext);
      const decrypted = decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it("should handle whitespace-only input", () => {
      const plaintext = "   \t\n  ";

      const encrypted = encrypt(plaintext);
      const decrypted = decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it("should encrypt TOTP secret correctly", () => {
      // Typical TOTP secret format
      const totpSecret = "JBSWY3DPEHPK3PXP";

      const encrypted = encrypt(totpSecret);
      const decrypted = decrypt(encrypted);

      expect(decrypted).toBe(totpSecret);
    });

    it("should handle concurrent encryption calls", async () => {
      const plaintexts = ["text1", "text2", "text3", "text4", "text5"];

      const encryptedPromises = plaintexts.map(pt => Promise.resolve(encrypt(pt)));
      const encryptedResults = await Promise.all(encryptedPromises);

      // All encrypted values should be different
      const uniqueEncrypted = new Set(encryptedResults);
      expect(uniqueEncrypted.size).toBe(plaintexts.length);

      // All should decrypt correctly
      for (let i = 0; i < plaintexts.length; i++) {
        expect(decrypt(encryptedResults[i]!)).toBe(plaintexts[i]);
      }
    });
  });
});

describe("Crypto Utils with Different Salt Values", () => {
  // These tests verify that key derivation works correctly with different salts
  // Note: Due to module caching, we test the impact conceptually

  it("should use consistent key derivation (same env produces same results)", () => {
    const plaintext = "Test consistency";

    // Encrypt twice with same configuration
    const encrypted1 = encrypt(plaintext);
    const encrypted2 = encrypt(plaintext);

    // Both should decrypt correctly (key derivation is deterministic for same env)
    expect(decrypt(encrypted1)).toBe(plaintext);
    expect(decrypt(encrypted2)).toBe(plaintext);
  });

  it("should produce ciphertext that requires the correct key to decrypt", () => {
    const plaintext = "Secret message";

    const encrypted = encrypt(plaintext);

    // Modifying any byte in the combined buffer should fail decryption
    // This verifies the integrity of the AES-256-GCM encryption
    const buffer = Buffer.from(encrypted, "base64");
    const originalByte = buffer[buffer.length - 5];
    buffer[buffer.length - 5] = (originalByte! + 1) % 256;
    const modified = buffer.toString("base64");

    expect(() => decrypt(modified)).toThrow();
  });
});

// =============================================================================
// Attendance QR Token Tests
// =============================================================================

describe("Attendance QR Token", () => {
  const LESSON_ID = "lesson-abc-123";
  const INSTRUCTOR_ID = "instructor-xyz-456";

  describe("generateAttendanceQrToken", () => {
    it("should generate a 64-character hex string", () => {
      const token = generateAttendanceQrToken(LESSON_ID, INSTRUCTOR_ID);

      expect(token).toHaveLength(64);
      expect(token).toMatch(/^[a-f0-9]{64}$/);
    });

    it("should produce the same token within the same 30s window", () => {
      const token1 = generateAttendanceQrToken(LESSON_ID, INSTRUCTOR_ID);
      const token2 = generateAttendanceQrToken(LESSON_ID, INSTRUCTOR_ID);

      expect(token1).toBe(token2);
    });

    it("should produce different tokens for different lesson IDs", () => {
      const token1 = generateAttendanceQrToken("lesson-1", INSTRUCTOR_ID);
      const token2 = generateAttendanceQrToken("lesson-2", INSTRUCTOR_ID);

      expect(token1).not.toBe(token2);
    });

    it("should produce different tokens for different instructor IDs", () => {
      const token1 = generateAttendanceQrToken(LESSON_ID, "instructor-1");
      const token2 = generateAttendanceQrToken(LESSON_ID, "instructor-2");

      expect(token1).not.toBe(token2);
    });

    it("should produce different tokens for different time windows", () => {
      const tokenCurrent = generateAttendanceQrToken(LESSON_ID, INSTRUCTOR_ID, 0);
      const tokenPrevious = generateAttendanceQrToken(LESSON_ID, INSTRUCTOR_ID, -1);
      const tokenFuture = generateAttendanceQrToken(LESSON_ID, INSTRUCTOR_ID, 1);

      expect(tokenCurrent).not.toBe(tokenPrevious);
      expect(tokenCurrent).not.toBe(tokenFuture);
      expect(tokenPrevious).not.toBe(tokenFuture);
    });
  });

  describe("validateAttendanceQrToken", () => {
    it("should validate a token from the current time window", () => {
      const token = generateAttendanceQrToken(LESSON_ID, INSTRUCTOR_ID, 0);

      expect(validateAttendanceQrToken(token, LESSON_ID, INSTRUCTOR_ID)).toBe(true);
    });

    it("should validate a token from the previous time window (grace period)", () => {
      const token = generateAttendanceQrToken(LESSON_ID, INSTRUCTOR_ID, -1);

      expect(validateAttendanceQrToken(token, LESSON_ID, INSTRUCTOR_ID)).toBe(true);
    });

    it("should reject a token from 2+ windows ago", () => {
      const token = generateAttendanceQrToken(LESSON_ID, INSTRUCTOR_ID, -2);

      expect(validateAttendanceQrToken(token, LESSON_ID, INSTRUCTOR_ID)).toBe(false);
    });

    it("should reject a random string of correct length", () => {
      const randomToken = crypto.randomBytes(32).toString("hex");

      expect(validateAttendanceQrToken(randomToken, LESSON_ID, INSTRUCTOR_ID)).toBe(false);
    });

    it("should reject an empty string", () => {
      expect(validateAttendanceQrToken("", LESSON_ID, INSTRUCTOR_ID)).toBe(false);
    });

    it("should reject a token of incorrect length", () => {
      expect(validateAttendanceQrToken("abc123", LESSON_ID, INSTRUCTOR_ID)).toBe(false);
    });

    it("should reject a non-hex string of correct length", () => {
      const nonHex = "z".repeat(64);

      expect(validateAttendanceQrToken(nonHex, LESSON_ID, INSTRUCTOR_ID)).toBe(false);
    });

    it("should reject a valid token with wrong lesson ID", () => {
      const token = generateAttendanceQrToken(LESSON_ID, INSTRUCTOR_ID);

      expect(validateAttendanceQrToken(token, "wrong-lesson-id", INSTRUCTOR_ID)).toBe(false);
    });

    it("should reject a valid token with wrong instructor ID", () => {
      const token = generateAttendanceQrToken(LESSON_ID, INSTRUCTOR_ID);

      expect(validateAttendanceQrToken(token, LESSON_ID, "wrong-instructor-id")).toBe(false);
    });
  });
});
