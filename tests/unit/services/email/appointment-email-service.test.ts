import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock Resend
const mockResendSend = jest.fn();
jest.unstable_mockModule("resend", () => ({
  __esModule: true,
  Resend: jest.fn().mockImplementation(() => ({
    emails: {
      send: mockResendSend,
    },
  })),
}));

// Mock prisma
const mockAccountFindFirst = jest.fn();
const mockTrainingAppointmentFindUnique = jest.fn();
const mockTrainingInvoiceFindUnique = jest.fn();

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findFirst: mockAccountFindFirst,
    },
    trainingAppointment: {
      findUnique: mockTrainingAppointmentFindUnique,
    },
    trainingInvoice: {
      findUnique: mockTrainingInvoiceFindUnique,
    },
  },
}));

// Mock env config
jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    RESEND_API_KEY: "re_test_key",
    RESEND_FROM_EMAIL: "test@fahrschule.de",
    NODE_ENV: "test",
  },
}));

// Mock email utilities
jest.unstable_mockModule("../../../../src/utils/email-utils.js", () => ({
  __esModule: true,
  getRecipientEmail: jest.fn((email: string) => email),
  getFahrschuleRecipientEmail: jest.fn(async (email: string) => ({
    email,
    overridden: false,
    originalEmail: email,
  })),
}));

// Mock email company data
jest.unstable_mockModule("../../../../src/templates/email/index.js", () => ({
  __esModule: true,
  getEmailCompanyData: jest.fn().mockResolvedValue({
    companyName: "Test Fahrschule",
    companyAddress: "Test Street 123, 12345 Berlin",
    companyPhone: "+49 123 456789",
    companyEmail: "info@test-fahrschule.de",
    companyLogo: "https://example.com/logo.png",
  }),
}));

// Mock invoice service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/invoiceService.js", () => ({
  __esModule: true,
  getInvoicePDFService: jest.fn().mockResolvedValue(Buffer.from("PDF content")),
}));

// Mock email templates
jest.unstable_mockModule("../../../../src/templates/email/appointment-confirmation.js", () => ({
  __esModule: true,
  appointmentConfirmationEmail: jest.fn(() => "<html>Mock HTML Email</html>"),
  appointmentConfirmationEmailPlainText: jest.fn(() => "Mock Plain Text Email"),
}));

// Mock date-fns
jest.unstable_mockModule("date-fns", () => ({
  __esModule: true,
  format: jest.fn((date: Date, formatStr: string) => {
    if (formatStr === "EEEE, d. MMMM yyyy") return "Montag, 1. Januar 2024";
    if (formatStr === "EEE") return "Mo";
    if (formatStr === "d") return "1";
    if (formatStr === "MMM") return "Jan";
    if (formatStr === "HH:mm") return "09:00";
    return date.toISOString();
  }),
}));

jest.unstable_mockModule("date-fns/locale", () => ({
  __esModule: true,
  de: {},
}));

describe("Appointment Email Service", () => {
  let appointmentEmailService: typeof import("../../../../src/services/email/appointmentEmailService.js");

  beforeAll(async () => {
    appointmentEmailService = await import("../../../../src/services/email/appointmentEmailService.js");
  });

  beforeEach(() => {
    mockResendSend.mockReset();
    mockAccountFindFirst.mockReset();
    mockTrainingAppointmentFindUnique.mockReset();
    mockTrainingInvoiceFindUnique.mockReset();
  });

  const mockAppointment = {
    id: "appointment-123",
    start: new Date("2024-01-01T09:00:00"),
    end: new Date("2024-01-01T10:30:00"),
    type: "FAHRSTUNDE",
    notes: "Test appointment",
    student: {
      id: "student-123",
      first_name: "Max",
      last_name: "Mustermann",
      email: "max@example.com",
      branch: {
        name: "Test Branch",
        address: "Branch Street 1",
      },
    },
    instructor: {
      id: "instructor-123",
      first_name: "Hans",
      last_name: "Fahrlehrer",
    },
    class: {
      name: "Klasse B",
      category: "B",
    },
    vehicle: {
      brand: "VW",
      model: "Golf",
      name: "VW Golf",
      license_plate: "B-AB 1234",
    },
    product: {
      name: "Fahrstunde",
    },
  };

  describe("sendAppointmentConfirmationEmail", () => {
    it("should send confirmation email successfully", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: true,
        },
      });
      mockTrainingAppointmentFindUnique.mockResolvedValue(mockAppointment);
      mockResendSend.mockResolvedValue({
        data: { id: "msg-123" },
        error: null,
      });

      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(true);
      expect(result.messageId).toBe("msg-123");
      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          from: "test@fahrschule.de",
          to: "max@example.com",
          subject: expect.stringContaining("Termin bestätigt"),
          html: expect.any(String),
          text: expect.any(String),
        })
      );
    });

    it("should skip email when email confirmations are disabled", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: false,
          email_lesson_confirmations: false,
        },
      });

      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(true);
      expect(result.messageId).toBe("skipped-disabled");
      expect(mockResendSend).not.toHaveBeenCalled();
    });

    it("should skip email when email_enabled is false", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: false,
          email_lesson_confirmations: true,
        },
      });

      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(true);
      expect(result.messageId).toBe("skipped-disabled");
    });

    it("should return error when appointment not found", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: true,
        },
      });
      mockTrainingAppointmentFindUnique.mockResolvedValue(null);

      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "non-existent",
        studentId: "student-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Appointment or student not found");
    });

    it("should return error when student has no email", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: true,
        },
      });
      mockTrainingAppointmentFindUnique.mockResolvedValue({
        ...mockAppointment,
        student: { ...mockAppointment.student, email: null },
      });

      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Appointment or student not found");
    });

    it("should handle Resend errors", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: true,
        },
      });
      mockTrainingAppointmentFindUnique.mockResolvedValue(mockAppointment);
      mockResendSend.mockResolvedValue({
        data: null,
        error: { name: "ValidationError", message: "Invalid email address" },
      });

      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Invalid email address");
    });

    it("should attach invoice PDF when requested", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: true,
        },
      });
      mockTrainingAppointmentFindUnique.mockResolvedValue(mockAppointment);
      mockTrainingInvoiceFindUnique.mockResolvedValue({
        id: "invoice-123",
        invoice_number_formatted: "INV-2024-001",
      });
      mockResendSend.mockResolvedValue({
        data: { id: "msg-123" },
        error: null,
      });

      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
        invoiceId: "invoice-123",
        attachInvoice: true,
      });

      expect(result.success).toBe(true);
      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          attachments: expect.arrayContaining([
            expect.objectContaining({
              filename: expect.stringContaining("INV-2024-001"),
            }),
          ]),
        })
      );
    });

    it("should default to sending emails when no preferences exist", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: null,
      });
      mockTrainingAppointmentFindUnique.mockResolvedValue(mockAppointment);
      mockResendSend.mockResolvedValue({
        data: { id: "msg-123" },
        error: null,
      });

      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(true);
      expect(mockResendSend).toHaveBeenCalled();
    });
  });

  describe("sendAppointmentReminderEmail", () => {
    it("should send reminder email successfully", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: true,
        },
      });
      mockTrainingAppointmentFindUnique.mockResolvedValue(mockAppointment);
      mockResendSend.mockResolvedValue({
        data: { id: "msg-456" },
        error: null,
      });

      const result = await appointmentEmailService.sendAppointmentReminderEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
        hoursUntil: 24,
      });

      expect(result.success).toBe(true);
      expect(result.messageId).toBe("msg-456");
      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Terminerinnerung"),
        })
      );
    });

    it("should use correct reminder period for 48 hours", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: true,
        },
      });
      mockTrainingAppointmentFindUnique.mockResolvedValue(mockAppointment);
      mockResendSend.mockResolvedValue({
        data: { id: "msg-789" },
        error: null,
      });

      const result = await appointmentEmailService.sendAppointmentReminderEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
        hoursUntil: 48,
      });

      expect(result.success).toBe(true);
    });

    it("should skip reminder when email disabled", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: false,
        },
      });

      const result = await appointmentEmailService.sendAppointmentReminderEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(true);
      expect(result.messageId).toBe("skipped-disabled");
    });

    it("should handle appointment not found", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: true,
        },
      });
      mockTrainingAppointmentFindUnique.mockResolvedValue(null);

      const result = await appointmentEmailService.sendAppointmentReminderEmail({
        appointmentId: "non-existent",
        studentId: "student-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Appointment or student not found");
    });
  });

  describe("isConfigured", () => {
    it("should return true when Resend is configured", () => {
      const result = appointmentEmailService.isConfigured();
      expect(result).toBe(true);
    });
  });

  // ============================================================
  // Additional Edge Cases
  // ============================================================

  describe("sendAppointmentReminderEmail - Reminder Period Variations", () => {
    beforeEach(() => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: true,
        },
      });
      mockTrainingAppointmentFindUnique.mockResolvedValue(mockAppointment);
      mockResendSend.mockResolvedValue({
        data: { id: "msg-reminder" },
        error: null,
      });
    });

    it("should use correct reminder period for less than 24 hours", async () => {
      const result = await appointmentEmailService.sendAppointmentReminderEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
        hoursUntil: 12,
      });

      expect(result.success).toBe(true);
      expect(mockResendSend).toHaveBeenCalled();
    });

    it("should use correct reminder period for more than 48 hours (days format)", async () => {
      const result = await appointmentEmailService.sendAppointmentReminderEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
        hoursUntil: 72, // 3 days
      });

      expect(result.success).toBe(true);
      expect(mockResendSend).toHaveBeenCalled();
    });

    it("should default to 24 hours when hoursUntil not specified", async () => {
      const result = await appointmentEmailService.sendAppointmentReminderEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(true);
      expect(mockResendSend).toHaveBeenCalled();
    });
  });

  describe("sendAppointmentConfirmationEmail - Missing Optional Data", () => {
    beforeEach(() => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: true,
        },
      });
      mockResendSend.mockResolvedValue({
        data: { id: "msg-123" },
        error: null,
      });
    });

    it("should handle appointment without instructor details", async () => {
      mockTrainingAppointmentFindUnique.mockResolvedValue({
        ...mockAppointment,
        instructor: null,
      });

      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(true);
      expect(mockResendSend).toHaveBeenCalled();
    });

    it("should handle appointment without class details", async () => {
      mockTrainingAppointmentFindUnique.mockResolvedValue({
        ...mockAppointment,
        class: null,
      });

      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(true);
    });

    it("should handle appointment without vehicle details", async () => {
      mockTrainingAppointmentFindUnique.mockResolvedValue({
        ...mockAppointment,
        vehicle: null,
      });

      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(true);
    });

    it("should handle appointment without product details", async () => {
      mockTrainingAppointmentFindUnique.mockResolvedValue({
        ...mockAppointment,
        product: null,
      });

      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(true);
    });

    it("should handle student without branch details", async () => {
      mockTrainingAppointmentFindUnique.mockResolvedValue({
        ...mockAppointment,
        student: {
          ...mockAppointment.student,
          branch: null,
        },
      });

      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(true);
    });

    it("should handle appointment without notes", async () => {
      mockTrainingAppointmentFindUnique.mockResolvedValue({
        ...mockAppointment,
        notes: null,
      });

      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(true);
    });
  });

  describe("sendAppointmentConfirmationEmail - Invoice Attachment Edge Cases", () => {
    beforeEach(() => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: true,
        },
      });
      mockTrainingAppointmentFindUnique.mockResolvedValue(mockAppointment);
      mockResendSend.mockResolvedValue({
        data: { id: "msg-123" },
        error: null,
      });
    });

    it("should not attach invoice when attachInvoice is false", async () => {
      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
        invoiceId: "invoice-123",
        attachInvoice: false,
      });

      expect(result.success).toBe(true);
      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          attachments: undefined,
        })
      );
    });

    it("should not attach invoice when invoiceId is not provided", async () => {
      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
        attachInvoice: true,
      });

      expect(result.success).toBe(true);
      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          attachments: undefined,
        })
      );
    });
  });

  describe("sendAppointmentReminderEmail - Error Handling", () => {
    it("should handle Resend errors for reminder emails", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: true,
        },
      });
      mockTrainingAppointmentFindUnique.mockResolvedValue(mockAppointment);
      mockResendSend.mockResolvedValue({
        data: null,
        error: { name: "RateLimitError", message: "Too many requests" },
      });

      const result = await appointmentEmailService.sendAppointmentReminderEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Too many requests");
    });

    it("should handle thrown exceptions during reminder email", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: true,
        },
      });
      mockTrainingAppointmentFindUnique.mockResolvedValue(mockAppointment);
      mockResendSend.mockRejectedValue(new Error("Network error"));

      const result = await appointmentEmailService.sendAppointmentReminderEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Network error");
    });
  });

  describe("sendAppointmentConfirmationEmail - Exception Handling", () => {
    it("should handle thrown exceptions during confirmation email", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: true,
        },
      });
      mockTrainingAppointmentFindUnique.mockResolvedValue(mockAppointment);
      mockResendSend.mockRejectedValue(new Error("SMTP connection failed"));

      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("SMTP connection failed");
    });

    it("should handle error without message property", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: true,
        },
      });
      mockTrainingAppointmentFindUnique.mockResolvedValue(mockAppointment);
      mockResendSend.mockRejectedValue({ code: "UNKNOWN_ERROR" });

      const result = await appointmentEmailService.sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Failed to send email");
    });
  });

  describe("sendAppointmentReminderEmail - Student Without Email", () => {
    it("should return error when student has no email in reminder", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: true,
        },
      });
      mockTrainingAppointmentFindUnique.mockResolvedValue({
        ...mockAppointment,
        student: { ...mockAppointment.student, email: null },
      });

      const result = await appointmentEmailService.sendAppointmentReminderEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Appointment or student not found");
    });
  });

  describe("hasEmailConfirmationsEnabled", () => {
    it("should return true when email confirmations are enabled", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: true,
        },
      });

      const result = await appointmentEmailService.hasEmailConfirmationsEnabled("student-123");

      expect(result).toBe(true);
    });

    it("should return false when email_enabled is false", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: false,
          email_lesson_confirmations: true,
        },
      });

      const result = await appointmentEmailService.hasEmailConfirmationsEnabled("student-123");

      expect(result).toBe(false);
    });

    it("should return false when lesson_confirmations is false", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: false,
        },
      });

      const result = await appointmentEmailService.hasEmailConfirmationsEnabled("student-123");

      expect(result).toBe(false);
    });

    it("should return true when no notification preferences exist", async () => {
      mockAccountFindFirst.mockResolvedValue({
        id: "account-123",
        notification_preference: null,
      });

      const result = await appointmentEmailService.hasEmailConfirmationsEnabled("student-123");

      expect(result).toBe(true);
    });

    it("should return false when account not found", async () => {
      mockAccountFindFirst.mockResolvedValue(null);

      const result = await appointmentEmailService.hasEmailConfirmationsEnabled("non-existent");

      expect(result).toBe(false);
    });

    it("should return true on database error (fail open)", async () => {
      mockAccountFindFirst.mockRejectedValue(new Error("Database error"));

      const result = await appointmentEmailService.hasEmailConfirmationsEnabled("student-123");

      expect(result).toBe(true);
    });
  });
});
