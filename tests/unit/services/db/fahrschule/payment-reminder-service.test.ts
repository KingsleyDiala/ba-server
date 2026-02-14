import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock Prisma client
const mockPrisma = {
  payment_reminders: {
    findMany: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    findFirst: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  trainingInvoice: {
    findUnique: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
  },
  student: {
    findUnique: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock appError
jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
    },
  },
}));

// Mock email service
jest.unstable_mockModule("../../../../../src/services/email/invoiceEmailService.js", () => ({
  __esModule: true,
  sendPaymentReminderEmail: jest.fn().mockResolvedValue({ success: true }),
  sendConsolidatedReminderEmail: jest.fn().mockResolvedValue({ success: true }),
  isConfigured: jest.fn().mockReturnValue(true),
}));

// Mock company settings
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getCompanySettings: jest.fn().mockResolvedValue({
    payment_reminder_enabled: true,
    payment_reminder_first_days: 7,
    payment_reminder_second_days: 14,
    payment_reminder_final_days: 21,
    payment_reminder_restrict_booking: true,
  }),
}));

// Mock uuid
jest.unstable_mockModule("uuid", () => ({
  __esModule: true,
  v4: jest.fn().mockReturnValue("generated-uuid"),
}));

// Import error classes
const { NotFoundError } = await import("../../../../../src/middleware/appError.js");

// Import service after mocking
const {
  getPaymentRemindersService,
  getPaymentReminderService,
  createPaymentReminderService,
  updatePaymentReminderService,
  clearBookingRestrictionService,
  REMINDER_SCHEDULE,
} = await import("../../../../../src/services/db/fahrschule/paymentReminderService.js");

describe("Payment Reminder Service Tests", () => {
  const mockInvoice = {
    id: "invoice-1",
    invoice_number: 1001,
    invoice_number_formatted: "RE-1001",
    balance_due: new Decimal(100),
    due_date: new Date("2024-01-01"),
    issue_date: new Date("2023-12-15"),
    status: "OVERDUE",
    student_id: "student-1",
    benefactor_id: null,
    student: {
      id: "student-1",
      first_name: "John",
      last_name: "Doe",
      email: "john@example.com",
      branch: { name: "Main Branch" },
    },
  };

  const mockReminder = {
    id: "reminder-1",
    invoice_id: "invoice-1",
    student_id: "student-1",
    reminder_type: "FIRST_REMINDER" as const,
    sent_at: new Date(),
    sent_to_email: "john@example.com",
    email_sent: true,
    email_error: null,
    booking_restricted: false,
    TrainingInvoice: mockInvoice,
    Student: mockInvoice.student,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("REMINDER_SCHEDULE", () => {
    it("should have default reminder schedule", () => {
      expect(REMINDER_SCHEDULE).toBeDefined();
      expect(Array.isArray(REMINDER_SCHEDULE)).toBe(true);
      expect(REMINDER_SCHEDULE.length).toBe(4);
      expect(REMINDER_SCHEDULE.map(r => r.type)).toEqual([
        "FIRST_REMINDER",
        "SECOND_REMINDER",
        "THIRD_REMINDER",
        "FINAL_NOTICE",
      ]);
    });
  });

  describe("getPaymentRemindersService", () => {
    it("should return reminders for an invoice", async () => {
      const reminders = [mockReminder, { ...mockReminder, id: "reminder-2" }];
      mockPrisma.payment_reminders.findMany.mockResolvedValue(reminders);

      const result = await getPaymentRemindersService("invoice-1");

      expect(mockPrisma.payment_reminders.findMany).toHaveBeenCalledWith({
        where: { invoice_id: "invoice-1" },
        include: expect.any(Object),
        orderBy: { sent_at: "desc" },
      });
      expect(result).toHaveLength(2);
    });

    it("should return empty array when no reminders exist", async () => {
      mockPrisma.payment_reminders.findMany.mockResolvedValue([]);

      const result = await getPaymentRemindersService("invoice-1");

      expect(result).toEqual([]);
    });
  });

  describe("getPaymentReminderService", () => {
    it("should return a single reminder by ID", async () => {
      mockPrisma.payment_reminders.findUnique.mockResolvedValue(mockReminder);

      const result = await getPaymentReminderService("reminder-1");

      expect(mockPrisma.payment_reminders.findUnique).toHaveBeenCalledWith({
        where: { id: "reminder-1" },
        include: expect.any(Object),
      });
      expect(result).toEqual(mockReminder);
    });

    it("should throw NotFoundError when reminder not found", async () => {
      mockPrisma.payment_reminders.findUnique.mockResolvedValue(null);

      await expect(getPaymentReminderService("nonexistent")).rejects.toThrow(
        NotFoundError
      );
    });
  });

  describe("createPaymentReminderService", () => {
    it("should create a new payment reminder", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrisma.payment_reminders.create.mockResolvedValue(mockReminder);

      const result = await createPaymentReminderService({
        invoice_id: "invoice-1",
        student_id: "student-1",
        reminder_type: "FIRST_REMINDER",
        sent_to_email: "john@example.com",
        email_sent: false,
        booking_restricted: false,
      });

      expect(mockPrisma.payment_reminders.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          id: "generated-uuid",
          reminder_type: "FIRST_REMINDER",
        }),
        include: expect.any(Object),
      });
      expect(result).toEqual(mockReminder);
    });

    it("should throw NotFoundError when invoice not found", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(
        createPaymentReminderService({
          invoice_id: "nonexistent",
          reminder_type: "FIRST_REMINDER",
        })
      ).rejects.toThrow(NotFoundError);
    });

    it("should use student email as fallback when not provided", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockPrisma.payment_reminders.create.mockResolvedValue(mockReminder);

      await createPaymentReminderService({
        invoice_id: "invoice-1",
        reminder_type: "FIRST_REMINDER",
      });

      const createCall = mockPrisma.payment_reminders.create.mock.calls[0][0];
      expect(createCall.data.sent_to_email).toBe("john@example.com");
    });
  });

  describe("updatePaymentReminderService", () => {
    it("should update an existing reminder", async () => {
      mockPrisma.payment_reminders.findUnique.mockResolvedValue(mockReminder);
      const updatedReminder = { ...mockReminder, email_sent: true };
      mockPrisma.payment_reminders.update.mockResolvedValue(updatedReminder);

      const result = await updatePaymentReminderService("reminder-1", {
        email_sent: true,
      });

      expect(mockPrisma.payment_reminders.update).toHaveBeenCalledWith({
        where: { id: "reminder-1" },
        data: { email_sent: true },
        include: expect.any(Object),
      });
      expect(result.email_sent).toBe(true);
    });

    it("should throw NotFoundError when reminder not found", async () => {
      mockPrisma.payment_reminders.findUnique.mockResolvedValue(null);

      await expect(
        updatePaymentReminderService("nonexistent", { email_sent: true })
      ).rejects.toThrow(NotFoundError);
    });

    it("should update booking restriction", async () => {
      mockPrisma.payment_reminders.findUnique.mockResolvedValue(mockReminder);
      mockPrisma.payment_reminders.update.mockResolvedValue({
        ...mockReminder,
        booking_restricted: true,
        restriction_applied_at: new Date(),
      });

      await updatePaymentReminderService("reminder-1", {
        booking_restricted: true,
        restriction_applied_at: new Date(),
      });

      const updateCall = mockPrisma.payment_reminders.update.mock.calls[0][0];
      expect(updateCall.data.booking_restricted).toBe(true);
    });
  });

  describe("clearBookingRestrictionService", () => {
    it("should clear booking restriction when no overdue invoices remain", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        booking_restricted: true,
      });
      mockPrisma.trainingInvoice.findMany = jest.fn().mockResolvedValue([]);

      // Mock count to return 0
      const originalCount = mockPrisma.trainingInvoice.findMany;
      (mockPrisma as any).trainingInvoice.count = jest.fn().mockResolvedValue(0);

      const result = await clearBookingRestrictionService("student-1");

      expect(mockPrisma.student.update).toHaveBeenCalledWith({
        where: { id: "student-1" },
        data: {
          booking_restricted: false,
          restriction_reason: null,
        },
      });
      expect(result).toBe(true);

      // Restore
      mockPrisma.trainingInvoice.findMany = originalCount;
    });

    it("should not clear restriction when overdue invoices remain", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        booking_restricted: true,
      });

      (mockPrisma as any).trainingInvoice.count = jest.fn().mockResolvedValue(1);

      const result = await clearBookingRestrictionService("student-1");

      expect(mockPrisma.student.update).not.toHaveBeenCalled();
      expect(result).toBe(false);
    });

    it("should throw NotFoundError when student not found", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(
        clearBookingRestrictionService("nonexistent")
      ).rejects.toThrow(NotFoundError);
    });
  });
});
