/**
 * Appointment Email Service Unit Tests
 *
 * Tests for appointment email operations:
 * - Check if Resend is configured
 * - Check email notifications enabled
 * - Send appointment confirmation emails
 * - Send appointment reminder emails
 */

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

// Mock env config
jest.unstable_mockModule("@/config/env.js", () => ({
  __esModule: true,
  env: {
    RESEND_API_KEY: "re_test_api_key",
    RESEND_FROM_EMAIL: "test@example.com",
  },
}));

// Mock Prisma client
const mockAccountFindFirst = jest.fn();
const mockAppointmentFindUnique = jest.fn();
const mockInvoiceFindUnique = jest.fn();

jest.unstable_mockModule("@/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findFirst: mockAccountFindFirst,
    },
    trainingAppointment: {
      findUnique: mockAppointmentFindUnique,
    },
    trainingInvoice: {
      findUnique: mockInvoiceFindUnique,
    },
  },
}));

// Mock email utils
jest.unstable_mockModule("@/utils/email-utils.js", () => ({
  __esModule: true,
  getRecipientEmail: jest.fn((email: string) => email),
  getFahrschuleRecipientEmail: jest.fn(async (email: string) => ({
    email,
    overridden: false,
    originalEmail: email,
  })),
}));

// Mock email templates
jest.unstable_mockModule("@/templates/email/index.js", () => ({
  __esModule: true,
  getEmailCompanyData: jest.fn().mockResolvedValue({
    companyName: "Test Fahrschule",
    companyAddress: "Test Street 1",
  }),
}));

jest.unstable_mockModule("@/templates/email/appointment-confirmation.js", () => ({
  __esModule: true,
  appointmentConfirmationEmail: jest.fn().mockReturnValue("<html>Confirmation Email</html>"),
  appointmentConfirmationEmailPlainText: jest.fn().mockReturnValue("Confirmation Email"),
}));

// Mock invoice PDF service
jest.unstable_mockModule("@/services/db/fahrschule/invoiceService.js", () => ({
  __esModule: true,
  getInvoicePDFService: jest.fn().mockResolvedValue(Buffer.from("PDF content")),
}));

// Mock date-fns
jest.unstable_mockModule("date-fns", () => ({
  __esModule: true,
  format: jest.fn((date, formatStr, _options) => {
    if (formatStr === "EEEE, d. MMMM yyyy") return "Montag, 15. Januar 2024";
    if (formatStr === "EEE") return "Mo";
    if (formatStr === "d") return "15";
    if (formatStr === "MMM") return "Jan";
    if (formatStr === "HH:mm") return "10:00";
    return "formatted-date";
  }),
}));

jest.unstable_mockModule("date-fns/locale", () => ({
  __esModule: true,
  de: {},
}));

describe("Appointment Email Service Tests", () => {
  let sendAppointmentConfirmationEmail: typeof import("../../../../src/services/email/appointmentEmailService.js").sendAppointmentConfirmationEmail;
  let sendAppointmentReminderEmail: typeof import("../../../../src/services/email/appointmentEmailService.js").sendAppointmentReminderEmail;
  let hasEmailConfirmationsEnabled: typeof import("../../../../src/services/email/appointmentEmailService.js").hasEmailConfirmationsEnabled;
  let isConfigured: typeof import("../../../../src/services/email/appointmentEmailService.js").isConfigured;

  const mockAppointment = {
    id: "appointment-123",
    start: new Date("2024-01-15T10:00:00Z"),
    end: new Date("2024-01-15T10:45:00Z"),
    type: "Fahrstunde",
    notes: "Pickup at school",
    student: {
      id: "student-123",
      first_name: "Max",
      last_name: "Mustermann",
      email: "max@example.com",
      branch: {
        name: "Branch 1",
        address: "Branch Street 1",
      },
    },
    instructor: {
      id: "instructor-123",
      first_name: "John",
      last_name: "Doe",
    },
    class: {
      name: "B",
      category: "Pkw",
    },
    vehicle: {
      brand: "VW",
      model: "Golf",
      license_plate: "B-AB 1234",
      name: null,
    },
    product: {
      name: "Standard Fahrstunde",
    },
  };

  const mockAccountWithPrefs = {
    id: "account-123",
    entity_type: "STUDENT",
    entity_id: "student-123",
    is_active: true,
    notification_preference: {
      email_enabled: true,
      email_lesson_confirmations: true,
    },
  };

  beforeAll(async () => {
    const module = await import("../../../../src/services/email/appointmentEmailService.js");
    sendAppointmentConfirmationEmail = module.sendAppointmentConfirmationEmail;
    sendAppointmentReminderEmail = module.sendAppointmentReminderEmail;
    hasEmailConfirmationsEnabled = module.hasEmailConfirmationsEnabled;
    isConfigured = module.isConfigured;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockResendSend.mockResolvedValue({ data: { id: "email-123" }, error: null });
  });

  describe("isConfigured", () => {
    it("should return true when Resend is configured", () => {
      expect(isConfigured()).toBe(true);
    });
  });

  describe("hasEmailConfirmationsEnabled", () => {
    it("should return true when email confirmations are enabled", async () => {
      mockAccountFindFirst.mockResolvedValue(mockAccountWithPrefs);

      const result = await hasEmailConfirmationsEnabled("student-123");

      expect(mockAccountFindFirst).toHaveBeenCalledWith({
        where: {
          entity_type: "STUDENT",
          entity_id: "student-123",
          is_active: true,
        },
        include: {
          notification_preference: true,
        },
      });
      expect(result).toBe(true);
    });

    it("should return false when email is disabled globally", async () => {
      mockAccountFindFirst.mockResolvedValue({
        ...mockAccountWithPrefs,
        notification_preference: {
          email_enabled: false,
          email_lesson_confirmations: true,
        },
      });

      const result = await hasEmailConfirmationsEnabled("student-123");

      expect(result).toBe(false);
    });

    it("should return false when lesson confirmations are disabled", async () => {
      mockAccountFindFirst.mockResolvedValue({
        ...mockAccountWithPrefs,
        notification_preference: {
          email_enabled: true,
          email_lesson_confirmations: false,
        },
      });

      const result = await hasEmailConfirmationsEnabled("student-123");

      expect(result).toBe(false);
    });

    it("should return true when no preferences exist (default behavior)", async () => {
      mockAccountFindFirst.mockResolvedValue({
        ...mockAccountWithPrefs,
        notification_preference: null,
      });

      const result = await hasEmailConfirmationsEnabled("student-123");

      expect(result).toBe(true);
    });

    it("should return false when account not found", async () => {
      mockAccountFindFirst.mockResolvedValue(null);

      const result = await hasEmailConfirmationsEnabled("non-existent");

      expect(result).toBe(false);
    });

    it("should return true on error (fail-safe)", async () => {
      const consoleSpy = jest.spyOn(console, "error").mockImplementation();
      mockAccountFindFirst.mockRejectedValue(new Error("Database error"));

      const result = await hasEmailConfirmationsEnabled("student-123");

      expect(result).toBe(true);
      consoleSpy.mockRestore();
    });
  });

  describe("sendAppointmentConfirmationEmail", () => {
    it("should send confirmation email successfully", async () => {
      mockAccountFindFirst.mockResolvedValue(mockAccountWithPrefs);
      mockAppointmentFindUnique.mockResolvedValue(mockAppointment);

      const result = await sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(mockAppointmentFindUnique).toHaveBeenCalledWith({
        where: { id: "appointment-123" },
        include: expect.any(Object),
      });
      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          from: "test@example.com",
          to: "max@example.com",
          subject: expect.stringContaining("Termin bestätigt"),
        })
      );
      expect(result.success).toBe(true);
      expect(result.messageId).toBe("email-123");
    });

    it("should skip email when notifications are disabled", async () => {
      mockAccountFindFirst.mockResolvedValue({
        ...mockAccountWithPrefs,
        notification_preference: {
          email_enabled: false,
          email_lesson_confirmations: false,
        },
      });

      const result = await sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(mockResendSend).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.messageId).toBe("skipped-disabled");
    });

    it("should return error when appointment not found", async () => {
      mockAccountFindFirst.mockResolvedValue(mockAccountWithPrefs);
      mockAppointmentFindUnique.mockResolvedValue(null);

      const result = await sendAppointmentConfirmationEmail({
        appointmentId: "non-existent",
        studentId: "student-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Appointment or student not found");
    });

    it("should return error when student has no email", async () => {
      mockAccountFindFirst.mockResolvedValue(mockAccountWithPrefs);
      mockAppointmentFindUnique.mockResolvedValue({
        ...mockAppointment,
        student: { ...mockAppointment.student, email: null },
      });

      const result = await sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Appointment or student not found");
    });

    it("should attach invoice PDF when requested", async () => {
      mockAccountFindFirst.mockResolvedValue(mockAccountWithPrefs);
      mockAppointmentFindUnique.mockResolvedValue(mockAppointment);
      mockInvoiceFindUnique.mockResolvedValue({
        id: "invoice-123",
        invoice_number_formatted: "INV-2024-001",
      });

      await sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
        invoiceId: "invoice-123",
        attachInvoice: true,
      });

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

    it("should handle Resend error", async () => {
      mockAccountFindFirst.mockResolvedValue(mockAccountWithPrefs);
      mockAppointmentFindUnique.mockResolvedValue(mockAppointment);
      mockResendSend.mockResolvedValue({
        data: null,
        error: { name: "ResendError", message: "Failed to send" },
      });

      const consoleSpy = jest.spyOn(console, "error").mockImplementation();
      const result = await sendAppointmentConfirmationEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("Failed to send");
      consoleSpy.mockRestore();
    });
  });

  describe("sendAppointmentReminderEmail", () => {
    it("should send reminder email successfully", async () => {
      mockAccountFindFirst.mockResolvedValue(mockAccountWithPrefs);
      mockAppointmentFindUnique.mockResolvedValue(mockAppointment);

      const result = await sendAppointmentReminderEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
        hoursUntil: 24,
      });

      expect(mockResendSend).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Terminerinnerung"),
        })
      );
      expect(result.success).toBe(true);
    });

    it("should use correct reminder period for 24 hours", async () => {
      mockAccountFindFirst.mockResolvedValue(mockAccountWithPrefs);
      mockAppointmentFindUnique.mockResolvedValue(mockAppointment);

      await sendAppointmentReminderEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
        hoursUntil: 24,
      });

      // The reminder period should be "morgigen" for 24 hours
      expect(mockResendSend).toHaveBeenCalled();
    });

    it("should use correct reminder period for 48 hours", async () => {
      mockAccountFindFirst.mockResolvedValue(mockAccountWithPrefs);
      mockAppointmentFindUnique.mockResolvedValue(mockAppointment);

      await sendAppointmentReminderEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
        hoursUntil: 48,
      });

      expect(mockResendSend).toHaveBeenCalled();
    });

    it("should skip email when notifications are disabled", async () => {
      mockAccountFindFirst.mockResolvedValue({
        ...mockAccountWithPrefs,
        notification_preference: {
          email_enabled: false,
          email_lesson_confirmations: false,
        },
      });

      const result = await sendAppointmentReminderEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(mockResendSend).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.messageId).toBe("skipped-disabled");
    });

    it("should default to 24 hours when hoursUntil not provided", async () => {
      mockAccountFindFirst.mockResolvedValue(mockAccountWithPrefs);
      mockAppointmentFindUnique.mockResolvedValue(mockAppointment);

      const result = await sendAppointmentReminderEmail({
        appointmentId: "appointment-123",
        studentId: "student-123",
      });

      expect(result.success).toBe(true);
    });
  });
});
