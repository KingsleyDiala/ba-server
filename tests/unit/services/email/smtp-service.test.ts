import { jest } from "@jest/globals";

// Mock nodemailer
const mockTransporter = {
  verify: jest.fn(),
  sendMail: jest.fn(),
};

jest.unstable_mockModule("nodemailer", () => ({
  __esModule: true,
  default: {
    createTransport: jest.fn(() => mockTransporter),
  },
}));

// Mock email encryption service
jest.unstable_mockModule("../../../../src/services/email/email-encryption-service.js", () => ({
  __esModule: true,
  decryptPassword: jest.fn((encrypted: string) => `decrypted_${encrypted}`),
}));

// Mock environment utility to enable external services in tests
jest.unstable_mockModule("../../../../src/utils/environment.js", () => ({
  __esModule: true,
  isExternalServicesEnabled: jest.fn(() => true),
  getEnvironment: jest.fn(() => "test"),
  isTestEnvironment: jest.fn(() => true),
  isProductionEnvironment: jest.fn(() => false),
}));

// Mock Prisma client
const mockPrisma = {
  emailAccount: {
    findFirst: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Import modules after mocking
const nodemailer = (await import("nodemailer")).default as any;
const encryptionService = (await import(
  "../../../../src/services/email/email-encryption-service.js"
)) as any;

const {
  testSmtpConnection,
  sendEmail,
  testSmtpConnectionByAccountId,
  clearTransporterCache,
  clearAllTransporterCache,
} = await import("../../../../src/services/email/smtp-service.js");

describe("SMTP Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTransporter.verify.mockResolvedValue(true);
    mockTransporter.sendMail.mockResolvedValue({ messageId: "test-message-id" });
    clearAllTransporterCache();
    // Reset decryptPassword mock to its default implementation
    encryptionService.decryptPassword.mockImplementation(
      (encrypted: string) => `decrypted_${encrypted}`
    );
  });

  describe("testSmtpConnection", () => {
    const validConfig = {
      host: "smtp.example.com",
      port: 587,
      secure: false,
      username: "user@example.com",
      password: "password",
    };

    it("should return success for valid configuration", async () => {
      const result = await testSmtpConnection(validConfig);

      expect(nodemailer.createTransport).toHaveBeenCalledWith({
        host: "smtp.example.com",
        port: 587,
        secure: false,
        auth: {
          user: "user@example.com",
          pass: "password",
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 30000,
      });
      expect(mockTransporter.verify).toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    it("should return failure when verification fails", async () => {
      mockTransporter.verify.mockRejectedValue(new Error("Connection refused"));

      const result = await testSmtpConnection(validConfig);

      expect(result.success).toBe(false);
      expect(result.error).toBe("Connection refused");
    });

    it("should handle unknown error types", async () => {
      mockTransporter.verify.mockRejectedValue("Unknown error");

      const result = await testSmtpConnection(validConfig);

      expect(result.success).toBe(false);
      expect(result.error).toBe("Unknown error");
    });

    it("should work with secure connection (port 465)", async () => {
      const secureConfig = {
        ...validConfig,
        port: 465,
        secure: true,
      };

      const result = await testSmtpConnection(secureConfig);

      expect(nodemailer.createTransport).toHaveBeenCalledWith(
        expect.objectContaining({
          port: 465,
          secure: true,
        })
      );
      expect(result.success).toBe(true);
    });
  });

  describe("sendEmail", () => {
    const mockEmailAccount = {
      id: "account-1",
      email_address: "sender@example.com",
      name: "Sender Name",
      smtp_host: "smtp.example.com",
      smtp_port: 587,
      smtp_secure: false,
      smtp_username: "user@example.com",
      smtp_password_encrypted: "encrypted_password",
    };

    const validEmailOptions = {
      emailAccountId: "account-1",
      to: ["recipient@example.com"],
      subject: "Test Subject",
      html: "<p>Test body</p>",
    };

    beforeEach(() => {
      mockPrisma.emailAccount.findFirst.mockResolvedValue(mockEmailAccount);
    });

    it("should send email successfully", async () => {
      const result = await sendEmail(validEmailOptions);

      expect(mockPrisma.emailAccount.findFirst).toHaveBeenCalledWith({
        where: {
          id: "account-1",
          deleted_at: null,
          is_active: true,
        },
        select: expect.any(Object),
      });
      expect(encryptionService.decryptPassword).toHaveBeenCalledWith(
        "encrypted_password"
      );
      expect(mockTransporter.sendMail).toHaveBeenCalledWith({
        from: '"Sender Name" <sender@example.com>',
        to: "recipient@example.com",
        cc: undefined,
        bcc: undefined,
        subject: "Test Subject",
        html: "<p>Test body</p>",
        text: undefined,
        attachments: undefined,
      });
      expect(result.success).toBe(true);
      expect(result.messageId).toBe("test-message-id");
    });

    it("should return failure when email account not found", async () => {
      mockPrisma.emailAccount.findFirst.mockResolvedValue(null);

      const result = await sendEmail(validEmailOptions);

      expect(result.success).toBe(false);
      expect(result.error).toContain("EmailAccount");
    });

    it("should return failure when password decryption fails", async () => {
      encryptionService.decryptPassword.mockImplementation(() => {
        throw new Error("Decryption failed");
      });

      const result = await sendEmail(validEmailOptions);

      expect(result.success).toBe(false);
      expect(result.error).toContain("Failed to decrypt SMTP credentials");
    });

    it("should send email to multiple recipients", async () => {
      const options = {
        ...validEmailOptions,
        to: ["recipient1@example.com", "recipient2@example.com"],
      };

      await sendEmail(options);

      expect(mockTransporter.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "recipient1@example.com, recipient2@example.com",
        })
      );
    });

    it("should include CC recipients", async () => {
      const options = {
        ...validEmailOptions,
        cc: ["cc1@example.com", "cc2@example.com"],
      };

      await sendEmail(options);

      expect(mockTransporter.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          cc: "cc1@example.com, cc2@example.com",
        })
      );
    });

    it("should include BCC recipients", async () => {
      const options = {
        ...validEmailOptions,
        bcc: ["bcc@example.com"],
      };

      await sendEmail(options);

      expect(mockTransporter.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          bcc: "bcc@example.com",
        })
      );
    });

    it("should include text version", async () => {
      const options = {
        ...validEmailOptions,
        text: "Plain text version",
      };

      await sendEmail(options);

      expect(mockTransporter.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          text: "Plain text version",
        })
      );
    });

    it("should include attachments", async () => {
      const options = {
        ...validEmailOptions,
        attachments: [
          {
            filename: "test.pdf",
            content: Buffer.from("test content"),
            contentType: "application/pdf",
          },
        ],
      };

      await sendEmail(options);

      expect(mockTransporter.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          attachments: [
            {
              filename: "test.pdf",
              content: Buffer.from("test content"),
              contentType: "application/pdf",
            },
          ],
        })
      );
    });

    it("should use email address only when name is not set", async () => {
      mockPrisma.emailAccount.findFirst.mockResolvedValue({
        ...mockEmailAccount,
        name: null,
      });

      await sendEmail(validEmailOptions);

      expect(mockTransporter.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          from: "sender@example.com",
        })
      );
    });

    it("should return failure when sendMail fails", async () => {
      mockTransporter.sendMail.mockRejectedValue(new Error("SMTP error"));

      const result = await sendEmail(validEmailOptions);

      expect(result.success).toBe(false);
      expect(result.error).toBe("SMTP error");
    });

    it("should clear transporter cache on connection errors", async () => {
      mockTransporter.sendMail.mockRejectedValue(new Error("ECONNREFUSED"));

      await sendEmail(validEmailOptions);

      // Subsequent call should create new transporter
      await sendEmail(validEmailOptions);

      // createTransport should be called for new transporter
      expect(nodemailer.createTransport).toHaveBeenCalledTimes(2);
    });

    it("should clear transporter cache on auth errors", async () => {
      mockTransporter.sendMail.mockRejectedValue(new Error("AUTH failed"));

      await sendEmail(validEmailOptions);

      // Verify cache was cleared
      await sendEmail(validEmailOptions);

      expect(nodemailer.createTransport).toHaveBeenCalledTimes(2);
    });
  });

  describe("testSmtpConnectionByAccountId", () => {
    const mockEmailAccount = {
      smtp_host: "smtp.example.com",
      smtp_port: 587,
      smtp_secure: false,
      smtp_username: "user@example.com",
      smtp_password_encrypted: "encrypted_password",
    };

    beforeEach(() => {
      mockPrisma.emailAccount.findFirst.mockResolvedValue(mockEmailAccount);
    });

    it("should return success for valid account", async () => {
      const result = await testSmtpConnectionByAccountId("account-1");

      expect(mockPrisma.emailAccount.findFirst).toHaveBeenCalledWith({
        where: {
          id: "account-1",
          deleted_at: null,
        },
        select: expect.any(Object),
      });
      expect(result.success).toBe(true);
    });

    it("should return failure when account not found", async () => {
      mockPrisma.emailAccount.findFirst.mockResolvedValue(null);

      const result = await testSmtpConnectionByAccountId("nonexistent");

      expect(result.success).toBe(false);
      expect(result.error).toContain("EmailAccount");
    });

    it("should return failure when password decryption fails", async () => {
      encryptionService.decryptPassword.mockImplementation(() => {
        throw new Error("Decryption failed");
      });

      const result = await testSmtpConnectionByAccountId("account-1");

      expect(result.success).toBe(false);
      expect(result.error).toContain("Failed to decrypt SMTP credentials");
    });

    it("should return failure when verification fails", async () => {
      mockTransporter.verify.mockRejectedValue(new Error("Connection timeout"));

      const result = await testSmtpConnectionByAccountId("account-1");

      expect(result.success).toBe(false);
      expect(result.error).toBe("Connection timeout");
    });
  });

  describe("clearTransporterCache", () => {
    it("should clear cache for specific email account", async () => {
      // Create a cached transporter by sending an email
      const mockEmailAccount = {
        id: "account-1",
        email_address: "sender@example.com",
        name: "Sender",
        smtp_host: "smtp.example.com",
        smtp_port: 587,
        smtp_secure: false,
        smtp_username: "user@example.com",
        smtp_password_encrypted: "encrypted_password",
      };

      mockPrisma.emailAccount.findFirst.mockResolvedValue(mockEmailAccount);

      await sendEmail({
        emailAccountId: "account-1",
        to: ["recipient@example.com"],
        subject: "Test",
        html: "<p>Test</p>",
      });

      // Clear cache
      clearTransporterCache("account-1");

      // Next send should create new transporter
      await sendEmail({
        emailAccountId: "account-1",
        to: ["recipient@example.com"],
        subject: "Test",
        html: "<p>Test</p>",
      });

      expect(nodemailer.createTransport).toHaveBeenCalledTimes(2);
    });
  });

  describe("clearAllTransporterCache", () => {
    it("should clear all cached transporters", async () => {
      const mockEmailAccount = {
        id: "account-1",
        email_address: "sender@example.com",
        name: "Sender",
        smtp_host: "smtp.example.com",
        smtp_port: 587,
        smtp_secure: false,
        smtp_username: "user@example.com",
        smtp_password_encrypted: "encrypted_password",
      };

      mockPrisma.emailAccount.findFirst.mockResolvedValue(mockEmailAccount);

      // Create cached transporters
      await sendEmail({
        emailAccountId: "account-1",
        to: ["recipient@example.com"],
        subject: "Test",
        html: "<p>Test</p>",
      });

      // Clear all caches
      clearAllTransporterCache();

      // Next send should create new transporter
      await sendEmail({
        emailAccountId: "account-1",
        to: ["recipient@example.com"],
        subject: "Test",
        html: "<p>Test</p>",
      });

      expect(nodemailer.createTransport).toHaveBeenCalledTimes(2);
    });
  });

  describe("transporter caching", () => {
    it("should reuse cached transporter for same account", async () => {
      const mockEmailAccount = {
        id: "account-1",
        email_address: "sender@example.com",
        name: "Sender",
        smtp_host: "smtp.example.com",
        smtp_port: 587,
        smtp_secure: false,
        smtp_username: "user@example.com",
        smtp_password_encrypted: "encrypted_password",
      };

      mockPrisma.emailAccount.findFirst.mockResolvedValue(mockEmailAccount);

      // Send multiple emails
      await sendEmail({
        emailAccountId: "account-1",
        to: ["recipient@example.com"],
        subject: "Test 1",
        html: "<p>Test 1</p>",
      });

      await sendEmail({
        emailAccountId: "account-1",
        to: ["recipient@example.com"],
        subject: "Test 2",
        html: "<p>Test 2</p>",
      });

      // Should reuse the same transporter
      expect(nodemailer.createTransport).toHaveBeenCalledTimes(1);
    });
  });
});
