import { jest } from "@jest/globals";

// Mock environment config
jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  env: {
    RESEND_API_KEY: "test-api-key",
    RESEND_FROM_EMAIL: "test@fahrschule.de",
    CLIENT_URL: "https://app.fahrschule.de",
  },
}));

// Mock Resend
const mockSend = jest.fn();
jest.unstable_mockModule("resend", () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: {
      send: mockSend,
    },
  })),
}));

// Mock email utilities
jest.unstable_mockModule("../../../../src/utils/email-utils.js", () => ({
  getRecipientEmail: jest.fn().mockImplementation((email: string) => email),
  getFahrschuleRecipientEmail: jest.fn(async (email: string) => ({
    email,
    overridden: false,
    originalEmail: email,
  })),
}));

// Mock email service (company data)
jest.unstable_mockModule("../../../../src/templates/email/email-service.js", () => ({
  getEmailCompanyData: jest.fn().mockResolvedValue({
    companyName: "Test Fahrschule",
    companyEmail: "info@fahrschule.de",
    companyPhoneOne: "0361 12345",
    companyWebsite: "www.fahrschule.de",
    primaryColor: "#1a73e8",
  }),
}));

// Mock email templates
jest.unstable_mockModule("../../../../src/templates/email/index.js", () => ({
  studentWelcomeEmail: jest.fn().mockReturnValue("<html>Welcome</html>"),
  studentWelcomeEmailPlainText: jest.fn().mockReturnValue("Welcome"),
  setPasswordEmail: jest.fn().mockReturnValue("<html>Set Password</html>"),
  setPasswordEmailPlainText: jest.fn().mockReturnValue("Set Password"),
  emailVerifiedEmail: jest.fn().mockReturnValue("<html>Email Verified</html>"),
  emailVerifiedEmailPlainText: jest.fn().mockReturnValue("Email Verified"),
  datenschutzEmail: jest.fn().mockReturnValue("<html>Datenschutz</html>"),
  datenschutzEmailPlainText: jest.fn().mockReturnValue("Datenschutz"),
  passwordChangedEmail: jest.fn().mockReturnValue("<html>Password Changed</html>"),
  passwordChangedEmailPlainText: jest.fn().mockReturnValue("Password Changed"),
  receiptEmail: jest.fn().mockReturnValue("<html>Receipt</html>"),
  receiptEmailPlainText: jest.fn().mockReturnValue("Receipt"),
  gutschriftEmail: jest.fn().mockReturnValue("<html>Gutschrift</html>"),
  gutschriftEmailPlainText: jest.fn().mockReturnValue("Gutschrift"),
  paymentFailedEmail: jest.fn().mockReturnValue("<html>Payment Failed</html>"),
  paymentFailedEmailPlainText: jest.fn().mockReturnValue("Payment Failed"),
  userWelcomeEmail: jest.fn().mockReturnValue("<html>User Welcome</html>"),
  userWelcomeEmailPlainText: jest.fn().mockReturnValue("User Welcome"),
}));

// Import after mocking
const {
  sendWelcomeEmailService,
  sendSetPasswordEmailService,
  sendEmailVerifiedEmailService,
  sendDatenschutzEmailService,
  sendInvoiceEmailService,
  sendPasswordChangedEmailService,
  sendStudentOnboardingEmails,
} = await import("../../../../src/services/db/fahrschule/studentEmailService.js");

const { getEmailCompanyData } = (await import(
  "../../../../src/templates/email/email-service.js"
)) as any;

const { studentWelcomeEmail, setPasswordEmail, datenschutzEmail } = (await import(
  "../../../../src/templates/email/index.js"
)) as any;

describe("Student Email Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSend.mockResolvedValue({ data: { id: "msg-123" }, error: null });
  });

  describe("sendWelcomeEmailService", () => {
    it("should send welcome email with verification link", async () => {
      const result = await sendWelcomeEmailService({
        email: "student@example.com",
        firstName: "Max",
        verificationToken: "token123",
        language: "de",
      });

      expect(getEmailCompanyData).toHaveBeenCalled();
      expect(studentWelcomeEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          firstName: "Max",
          verificationUrl: expect.stringContaining("token123"),
          expiryHours: 48,
          language: "de",
        }),
        expect.any(Object)
      );
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "student@example.com",
          subject: "Willkommen! Bitte verifiziere deine E-Mail",
        })
      );
      expect(result.status).toBe("sent");
    });

    it("should return sent status even on error (prevent enumeration)", async () => {
      mockSend.mockRejectedValue(new Error("Network error"));

      const result = await sendWelcomeEmailService({
        email: "student@example.com",
        firstName: "Max",
        verificationToken: "token123",
      });

      expect(result.status).toBe("sent");
    });
  });

  describe("sendSetPasswordEmailService", () => {
    it("should send set password email after verification", async () => {
      const result = await sendSetPasswordEmailService({
        email: "student@example.com",
        firstName: "Max",
        setupToken: "setup-token-123",
        language: "de",
      });

      expect(setPasswordEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          firstName: "Max",
          setPasswordUrl: expect.stringContaining("setup-token-123"),
          expiryHours: 24,
          language: "de",
        }),
        expect.any(Object)
      );
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "student@example.com",
          subject: "Passwort festlegen",
        })
      );
      expect(result.status).toBe("sent");
    });
  });

  describe("sendEmailVerifiedEmailService", () => {
    it("should send email verified confirmation", async () => {
      const result = await sendEmailVerifiedEmailService({
        email: "student@example.com",
        firstName: "Max",
        language: "de",
      });

      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "student@example.com",
          subject: "E-Mail erfolgreich verifiziert",
        })
      );
      expect(result.status).toBe("sent");
    });
  });

  describe("sendDatenschutzEmailService", () => {
    it("should send datenschutz email with privacy policy link", async () => {
      const result = await sendDatenschutzEmailService({
        email: "student@example.com",
        firstName: "Max",
        language: "de",
      });

      expect(datenschutzEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          firstName: "Max",
          privacyPolicyUrl: expect.stringContaining("privacy-policy"),
          language: "de",
        }),
        expect.any(Object)
      );
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "student@example.com",
          subject: "Datenschutzerklärung",
        })
      );
      expect(result.status).toBe("sent");
    });

    it("should use custom privacy URL if provided", async () => {
      await sendDatenschutzEmailService({
        email: "student@example.com",
        firstName: "Max",
        privacyPolicyUrl: "https://custom.url/privacy",
        language: "de",
      });

      expect(datenschutzEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          privacyPolicyUrl: "https://custom.url/privacy",
        }),
        expect.any(Object)
      );
    });
  });

  describe("sendPasswordChangedEmailService", () => {
    it("should send password changed confirmation", async () => {
      const result = await sendPasswordChangedEmailService({
        email: "student@example.com",
        firstName: "Max",
        language: "de",
      });

      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "student@example.com",
          subject: "Passwort wurde geändert",
        })
      );
      expect(result.status).toBe("sent");
    });
  });

  describe("sendInvoiceEmailService", () => {
    it("should send invoice email with PDF attachment", async () => {
      const pdfBuffer = Buffer.from("fake pdf content");

      const result = await sendInvoiceEmailService({
        email: "student@example.com",
        firstName: "Max",
        invoiceNumber: "RE-2025-00001",
        pdfBuffer,
        language: "de",
      });

      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "student@example.com",
          subject: "Rechnung RE-2025-00001",
          attachments: expect.arrayContaining([
            expect.objectContaining({
              filename: "RE-2025-00001.pdf",
              content: pdfBuffer,
            }),
          ]),
        })
      );
      expect(result.status).toBe("sent");
    });
  });

  describe("sendStudentOnboardingEmails", () => {
    it("should send welcome and datenschutz emails", async () => {
      // Use fake timers to control setTimeout
      jest.useFakeTimers();

      const promise = sendStudentOnboardingEmails({
        email: "student@example.com",
        firstName: "Max",
        verificationToken: "token123",
        language: "de",
      });

      // Welcome email should be sent immediately
      await promise;

      // Run timers for datenschutz email
      jest.runAllTimers();

      // Verify welcome email was called
      expect(studentWelcomeEmail).toHaveBeenCalled();

      jest.useRealTimers();
    });
  });

  describe("Email enumeration prevention", () => {
    it("should return sent status on Resend API error", async () => {
      mockSend.mockResolvedValue({
        data: null,
        error: { message: "Invalid email" },
      });

      const result = await sendWelcomeEmailService({
        email: "invalid@example.com",
        firstName: "Max",
        verificationToken: "token123",
      });

      expect(result.status).toBe("sent");
    });

    it("should return sent status on network exception", async () => {
      mockSend.mockRejectedValue(new Error("Connection refused"));

      const result = await sendSetPasswordEmailService({
        email: "student@example.com",
        firstName: "Max",
        setupToken: "token123",
      });

      expect(result.status).toBe("sent");
    });
  });
});
