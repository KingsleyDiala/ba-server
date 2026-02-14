import { jest } from "@jest/globals";

// Mock the env config
jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    EMAIL_ENCRYPTION_KEY: "test-encryption-key-for-testing",
  },
}));

// Import the module after mocking
const {
  encryptPassword,
  decryptPassword,
  isEncrypted,
} = await import("../../../../src/services/email/email-encryption-service.js");

describe("Email Encryption Service Tests", () => {
  describe("encryptPassword", () => {
    it("should encrypt a password", () => {
      const password = "my-secret-password";
      const encrypted = encryptPassword(password);

      expect(encrypted).toBeDefined();
      expect(typeof encrypted).toBe("string");
      expect(encrypted).not.toBe(password);
    });

    it("should throw error if password is empty", () => {
      expect(() => encryptPassword("")).toThrow("Password cannot be empty");
    });

    it("should produce different encrypted output each time (due to random IV)", () => {
      const password = "my-secret-password";
      const encrypted1 = encryptPassword(password);
      const encrypted2 = encryptPassword(password);

      expect(encrypted1).not.toBe(encrypted2);
    });

    it("should produce base64 encoded output", () => {
      const password = "my-secret-password";
      const encrypted = encryptPassword(password);

      // Base64 regex pattern
      const base64Regex = /^[A-Za-z0-9+/]+=*$/;
      expect(base64Regex.test(encrypted)).toBe(true);
    });

    it("should encrypt passwords with special characters", () => {
      const password = "p@ssw0rd!#$%^&*()_+{}[]|\\:;\"'<>,.?/~`";
      const encrypted = encryptPassword(password);

      expect(encrypted).toBeDefined();
      const decrypted = decryptPassword(encrypted);
      expect(decrypted).toBe(password);
    });

    it("should encrypt passwords with unicode characters", () => {
      const password = "пароль密码パスワード";
      const encrypted = encryptPassword(password);

      expect(encrypted).toBeDefined();
      const decrypted = decryptPassword(encrypted);
      expect(decrypted).toBe(password);
    });

    it("should encrypt long passwords", () => {
      const password = "a".repeat(1000);
      const encrypted = encryptPassword(password);

      expect(encrypted).toBeDefined();
      const decrypted = decryptPassword(encrypted);
      expect(decrypted).toBe(password);
    });
  });

  describe("decryptPassword", () => {
    it("should decrypt an encrypted password", () => {
      const originalPassword = "my-secret-password";
      const encrypted = encryptPassword(originalPassword);
      const decrypted = decryptPassword(encrypted);

      expect(decrypted).toBe(originalPassword);
    });

    it("should throw error if encrypted password is empty", () => {
      expect(() => decryptPassword("")).toThrow("Encrypted password cannot be empty");
    });

    it("should throw error for invalid encrypted data format", () => {
      expect(() => decryptPassword("invalid-base64")).toThrow(
        "Failed to decrypt password"
      );
    });

    it("should throw error for too short encrypted data", () => {
      const shortData = Buffer.from("short").toString("base64");
      expect(() => decryptPassword(shortData)).toThrow("Failed to decrypt password");
    });

    it("should throw error for corrupted encrypted data", () => {
      const password = "my-secret-password";
      const encrypted = encryptPassword(password);

      // Corrupt the encrypted data by modifying a character
      const corrupted = encrypted.slice(0, -5) + "XXXXX";

      expect(() => decryptPassword(corrupted)).toThrow("Failed to decrypt password");
    });

    it("should correctly decrypt passwords with different lengths", () => {
      const testPasswords = ["a", "ab", "abc", "short", "medium-length-password", "a".repeat(100)];

      for (const password of testPasswords) {
        const encrypted = encryptPassword(password);
        const decrypted = decryptPassword(encrypted);
        expect(decrypted).toBe(password);
      }
    });

    it("should correctly decrypt passwords with whitespace", () => {
      const password = "  password with spaces  ";
      const encrypted = encryptPassword(password);
      const decrypted = decryptPassword(encrypted);

      expect(decrypted).toBe(password);
    });

    it("should correctly decrypt passwords with newlines", () => {
      const password = "password\nwith\nnewlines";
      const encrypted = encryptPassword(password);
      const decrypted = decryptPassword(encrypted);

      expect(decrypted).toBe(password);
    });
  });

  describe("isEncrypted", () => {
    it("should return true for encrypted values", () => {
      const password = "my-secret-password";
      const encrypted = encryptPassword(password);

      expect(isEncrypted(encrypted)).toBe(true);
    });

    it("should return false for empty string", () => {
      expect(isEncrypted("")).toBe(false);
    });

    it("should return false for null/undefined", () => {
      expect(isEncrypted(null as any)).toBe(false);
      expect(isEncrypted(undefined as any)).toBe(false);
    });

    it("should return false for plain text", () => {
      expect(isEncrypted("my-secret-password")).toBe(false);
    });

    it("should return false for too short base64 values", () => {
      const shortValue = Buffer.from("short").toString("base64");
      expect(isEncrypted(shortValue)).toBe(false);
    });

    it("should return true for valid base64 with correct length", () => {
      const password = "test";
      const encrypted = encryptPassword(password);
      expect(isEncrypted(encrypted)).toBe(true);
    });

    it("should return false for invalid base64 strings", () => {
      expect(isEncrypted("not-base64!@#$")).toBe(false);
    });
  });

  describe("encryption-decryption roundtrip", () => {
    it("should handle multiple roundtrips correctly", () => {
      const password = "my-secret-password";

      // Multiple encrypt-decrypt cycles should work
      let current = password;
      for (let i = 0; i < 5; i++) {
        const encrypted = encryptPassword(current);
        const decrypted = decryptPassword(encrypted);
        expect(decrypted).toBe(current);
        current = decrypted;
      }
    });

    it("should handle concurrent encryptions correctly", async () => {
      const password = "concurrent-password";
      const promises = Array(10)
        .fill(null)
        .map(() => Promise.resolve(encryptPassword(password)));

      const encrypted = await Promise.all(promises);

      // All should be different due to random IVs
      const uniqueEncrypted = new Set(encrypted);
      expect(uniqueEncrypted.size).toBe(10);

      // All should decrypt to the same password
      for (const enc of encrypted) {
        expect(decryptPassword(enc)).toBe(password);
      }
    });
  });

  describe("edge cases", () => {
    it("should handle empty-looking passwords", () => {
      const passwords = [" ", "\t", "\n", "\r\n"];

      for (const password of passwords) {
        const encrypted = encryptPassword(password);
        const decrypted = decryptPassword(encrypted);
        expect(decrypted).toBe(password);
      }
    });

    it("should handle passwords with null bytes", () => {
      const password = "pass\0word";
      const encrypted = encryptPassword(password);
      const decrypted = decryptPassword(encrypted);

      expect(decrypted).toBe(password);
    });

    it("should handle passwords that look like base64", () => {
      const password = "SGVsbG8gV29ybGQh"; // "Hello World!" in base64
      const encrypted = encryptPassword(password);
      const decrypted = decryptPassword(encrypted);

      expect(decrypted).toBe(password);
    });

    it("should handle emoji in passwords", () => {
      const password = "🔐secret🔑password🔒";
      const encrypted = encryptPassword(password);
      const decrypted = decryptPassword(encrypted);

      expect(decrypted).toBe(password);
    });
  });
});
