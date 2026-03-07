import { jest } from "@jest/globals";

// Mock Resend
const mockSend = jest.fn() as jest.Mock<any>;
jest.unstable_mockModule("resend", () => ({
  __esModule: true,
  Resend: class MockResend {
    emails = {
      send: mockSend,
    };
  },
}));

// Mock config/env
jest.unstable_mockModule("../../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    RESEND_API_KEY: "test-resend-key",
    RESEND_FROM_EMAIL: "test@test.de",
    CLIENT_URL: "http://localhost:3000",
  },
}));

// Mock email utilities
jest.unstable_mockModule("../../../../../src/utils/email-utils.js", () => ({
  __esModule: true,
  getRecipientEmail: jest.fn().mockImplementation((email: string) => email),
  getFahrschuleRecipientEmail: jest.fn(async (email: string) => ({
    email,
    overridden: false,
    originalEmail: email,
  })),
}));

// Mock email service helper
jest.unstable_mockModule("../../../../../src/templates/email/email-service.js", () => ({
  __esModule: true,
  getEmailCompanyData: jest.fn().mockResolvedValue({
    companyName: "Test Fahrschule",
    companyEmail: "info@test.de",
    companyPhoneOne: "+49123456789",
    logoUrl: "https://test.de/logo.png",
  }),
}));

// Mock email templates
jest.unstable_mockModule("../../../../../src/templates/email/index.js", () => ({
  __esModule: true,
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

// Import service functions
const {
  sendWelcomeEmailService,
  sendSetPasswordEmailService,
  sendEmailVerifiedEmailService,
  sendPasswordChangedEmailService,
  sendDatenschutzEmailService,
  sendInvoiceEmailService,
  sendReceiptEmailService,
  sendGutschriftEmailService,
  sendPaymentFailedEmailService,
  sendStudentOnboardingEmails,
} = await import("../../../../../src/services/db/fahrschule/studentEmailService.js");

describe("Student Email Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSend.mockResolvedValue({ data: { id: "mock-email-id" }, error: null });
  });

  describe("sendWelcomeEmailService", () => {
    it("should send welcome email successfully", async () => {
      const result = await sendWelcomeEmailService({
        email: "test@student.de",
        firstName: "Max",
        verificationToken: "verify-token-123",
      });

      expect(result.status).toBe("sent");
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "test@student.de",
          subject: "Willkommen! Bitte verifiziere deine E-Mail",
        })
      );
    });

    it("should include verification URL in email", async () => {
      await sendWelcomeEmailService({
        email: "test@student.de",
        verificationToken: "test-token",
      });

      const { studentWelcomeEmail } = await import(
        "../../../../../src/templates/email/index.js"
      );
      expect(studentWelcomeEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          verificationUrl: expect.stringContaining("verify-email?token=test-token"),
        }),
        expect.any(Object)
      );
    });

    it("should return sent status even on error (prevent enumeration)", async () => {
      mockSend.mockRejectedValue(new Error("Network error"));

      const result = await sendWelcomeEmailService({
        email: "test@student.de",
        firstName: "Max",
        verificationToken: "token",
      });

      expect(result.status).toBe("sent");
    });
  });

  describe("sendSetPasswordEmailService", () => {
    it("should send set password email successfully", async () => {
      const result = await sendSetPasswordEmailService({
        email: "test@student.de",
        firstName: "Max",
        setupToken: "setup-token-123",
      });

      expect(result.status).toBe("sent");
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "test@student.de",
          subject: "Passwort festlegen",
        })
      );
    });

    it("should include set password URL in email", async () => {
      await sendSetPasswordEmailService({
        email: "test@student.de",
        setupToken: "setup-token",
      });

      const { setPasswordEmail } = await import("../../../../../src/templates/email/index.js");
      expect(setPasswordEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          setPasswordUrl: expect.stringContaining("set-password?token=setup-token"),
        }),
        expect.any(Object)
      );
    });
  });

  describe("sendEmailVerifiedEmailService", () => {
    it("should send email verified confirmation", async () => {
      const result = await sendEmailVerifiedEmailService({
        email: "test@student.de",
        firstName: "Max",
      });

      expect(result.status).toBe("sent");
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: "E-Mail erfolgreich verifiziert",
        })
      );
    });
  });

  describe("sendPasswordChangedEmailService", () => {
    it("should send password changed confirmation", async () => {
      const result = await sendPasswordChangedEmailService({
        email: "test@student.de",
        firstName: "Max",
      });

      expect(result.status).toBe("sent");
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: "Passwort wurde geändert",
        })
      );
    });
  });

  describe("sendDatenschutzEmailService", () => {
    it("should send datenschutz email", async () => {
      const result = await sendDatenschutzEmailService({
        email: "test@student.de",
        firstName: "Max",
      });

      expect(result.status).toBe("sent");
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: "Datenschutzerklärung",
        })
      );
    });

    it("should use custom privacy policy URL if provided", async () => {
      await sendDatenschutzEmailService({
        email: "test@student.de",
        privacyPolicyUrl: "https://custom.de/privacy",
      });

      const { datenschutzEmail } = await import("../../../../../src/templates/email/index.js");
      expect(datenschutzEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          privacyPolicyUrl: "https://custom.de/privacy",
        }),
        expect.any(Object)
      );
    });
  });

  describe("sendInvoiceEmailService", () => {
    it("should send invoice email with PDF attachment", async () => {
      const pdfBuffer = Buffer.from("test-pdf-content");

      const result = await sendInvoiceEmailService({
        email: "test@student.de",
        firstName: "Max",
        invoiceNumber: "RE-2024-0001",
        pdfBuffer,
      });

      expect(result.status).toBe("sent");
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: "Rechnung RE-2024-0001",
          attachments: expect.arrayContaining([
            expect.objectContaining({
              filename: "RE-2024-0001.pdf",
            }),
          ]),
        })
      );
    });

    it("should include invoice number in email body", async () => {
      const pdfBuffer = Buffer.from("test-pdf");

      await sendInvoiceEmailService({
        email: "test@student.de",
        invoiceNumber: "RE-2024-0001",
        pdfBuffer,
      });

      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          html: expect.stringContaining("RE-2024-0001"),
        })
      );
    });
  });

  describe("sendReceiptEmailService", () => {
    it("should send receipt email with PDF attachment", async () => {
      const pdfBuffer = Buffer.from("test-pdf");

      const result = await sendReceiptEmailService({
        email: "test@student.de",
        firstName: "Max",
        receiptNumber: "QU-2024-0001",
        amount: "50,00",
        paymentMethod: "SEPA",
        paymentDate: "15.06.2024",
        newBalance: "100,00",
        branchName: "Hauptfiliale",
        pdfBuffer,
      });

      expect(result.status).toBe("sent");
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: "Zahlungsbestätigung - QU-2024-0001",
          attachments: expect.arrayContaining([
            expect.objectContaining({
              filename: "QU-2024-0001.pdf",
            }),
          ]),
        })
      );
    });
  });

  describe("sendGutschriftEmailService", () => {
    it("should send gutschrift (credit note) email with PDF", async () => {
      const pdfBuffer = Buffer.from("test-pdf");

      const result = await sendGutschriftEmailService({
        email: "test@student.de",
        firstName: "Max",
        creditNoteNumber: "GS-2024-0001",
        amount: "25,00",
        reason: "Stornierung",
        refundDate: "15.06.2024",
        newBalance: "75,00",
        branchName: "Hauptfiliale",
        pdfBuffer,
      });

      expect(result.status).toBe("sent");
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: "Gutschrift - GS-2024-0001",
          attachments: expect.arrayContaining([
            expect.objectContaining({
              filename: "GS-2024-0001.pdf",
            }),
          ]),
        })
      );
    });
  });

  describe("sendPaymentFailedEmailService", () => {
    it("should send payment failed notification", async () => {
      const result = await sendPaymentFailedEmailService({
        email: "test@student.de",
        firstName: "Max",
        amount: "50,00",
        paymentMethod: "SEPA",
        paymentDate: "15.06.2024",
        errorCode: "insufficient_funds",
        branchName: "Hauptfiliale",
      });

      expect(result.status).toBe("sent");
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: "Zahlung fehlgeschlagen - 50,00 €",
        })
      );
    });

    it("should handle null error code", async () => {
      const result = await sendPaymentFailedEmailService({
        email: "test@student.de",
        firstName: "Max",
        amount: "50,00",
        paymentMethod: "CARD",
        paymentDate: "15.06.2024",
        errorCode: null,
        branchName: "Hauptfiliale",
      });

      expect(result.status).toBe("sent");
    });
  });

  describe("sendStudentOnboardingEmails", () => {
    it("should send welcome email", async () => {
      // Use jest timers
      jest.useFakeTimers();

      await sendStudentOnboardingEmails({
        email: "test@student.de",
        firstName: "Max",
        verificationToken: "token-123",
      });

      // Welcome email should be sent immediately
      expect(mockSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: "Willkommen! Bitte verifiziere deine E-Mail",
        })
      );

      jest.useRealTimers();
    });

    it("should use German language by default", async () => {
      jest.useFakeTimers();

      await sendStudentOnboardingEmails({
        email: "test@student.de",
        verificationToken: "token",
      });

      const { studentWelcomeEmail } = await import(
        "../../../../../src/templates/email/index.js"
      );
      expect(studentWelcomeEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          language: "de",
        }),
        expect.any(Object)
      );

      jest.useRealTimers();
    });
  });

  describe("Error handling", () => {
    it("should return sent status when Resend returns error (prevent enumeration)", async () => {
      mockSend.mockResolvedValue({ data: null, error: { message: "Invalid email" } });

      const result = await sendWelcomeEmailService({
        email: "invalid",
        firstName: "Max",
        verificationToken: "token",
      });

      // Should still return sent to prevent email enumeration
      expect(result.status).toBe("sent");
    });
  });
});
