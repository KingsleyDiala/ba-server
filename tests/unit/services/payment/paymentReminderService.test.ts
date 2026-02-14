import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock email service
jest.unstable_mockModule("../../../../src/services/email/invoiceEmailService.js", () => ({
  __esModule: true,
  sendPaymentReminderEmail: jest.fn().mockResolvedValue({ success: true }),
  sendConsolidatedReminderEmail: jest.fn().mockResolvedValue({ success: true }),
  isConfigured: jest.fn().mockReturnValue(false), // Disable emails in tests
}));

// Mock prisma
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    payment_reminders: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    trainingInvoice: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    student: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  },
}));

// Import modules after mocking
const prisma = (await import("../../../../src/prismaClient.js")).default as any;

const {
  getPaymentRemindersService,
  createPaymentReminderService,
  getOverdueInvoicesNeedingRemindersService,
  processPaymentRemindersService,
  clearBookingRestrictionService,
  REMINDER_SCHEDULE,
} = await import("../../../../src/services/db/fahrschule/paymentReminderService.js");

describe("PaymentReminderService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("REMINDER_SCHEDULE", () => {
    it("should have correct reminder schedule", () => {
      expect(REMINDER_SCHEDULE).toEqual([
        { type: "FIRST_REMINDER", daysAfterDue: 7 },
        { type: "SECOND_REMINDER", daysAfterDue: 14 },
        { type: "THIRD_REMINDER", daysAfterDue: 21 },
        { type: "FINAL_NOTICE", daysAfterDue: 30 },
      ]);
    });
  });

  describe("getPaymentRemindersService", () => {
    it("should return reminders for an invoice", async () => {
      const mockReminders = [
        { id: "r1", invoice_id: "i1", reminder_type: "FIRST_REMINDER" },
        { id: "r2", invoice_id: "i1", reminder_type: "SECOND_REMINDER" },
      ];

      prisma.payment_reminders.findMany.mockResolvedValue(mockReminders);

      const result = await getPaymentRemindersService("i1");

      expect(prisma.payment_reminders.findMany).toHaveBeenCalledWith({
        where: { invoice_id: "i1" },
        include: expect.any(Object),
        orderBy: { sent_at: "desc" },
      });
      expect(result).toHaveLength(2);
    });
  });

  describe("createPaymentReminderService", () => {
    it("should create a payment reminder", async () => {
      const mockInvoice = {
        id: "i1",
        invoice_number: 12345,
        student: { id: "s1", email: "student@test.com" },
      };
      const mockReminder = {
        id: "r1",
        invoice_id: "i1",
        reminder_type: "FIRST_REMINDER",
        sent_to_email: "student@test.com",
      };

      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.payment_reminders.create.mockResolvedValue(mockReminder);

      const result = await createPaymentReminderService({
        invoice_id: "i1",
        reminder_type: "FIRST_REMINDER",
      });

      expect(result.reminder_type).toBe("FIRST_REMINDER");
      expect(prisma.payment_reminders.create).toHaveBeenCalled();
    });

    it("should throw error for non-existent invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(
        createPaymentReminderService({
          invoice_id: "INVALID",
          reminder_type: "FIRST_REMINDER",
        })
      ).rejects.toThrow();
    });
  });

  describe("getOverdueInvoicesNeedingRemindersService", () => {
    it("should find invoices needing first reminder after 7 days", async () => {
      const eightDaysAgo = new Date();
      eightDaysAgo.setDate(eightDaysAgo.getDate() - 8);

      const mockInvoices = [
        {
          id: "i1",
          due_date: eightDaysAgo,
          balance_due: new Decimal(100),
          status: "OVERDUE",
          student: { id: "s1", email: "test@test.com" },
          payment_reminders: [], // No reminders sent yet
        },
      ];

      prisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);

      const result = await getOverdueInvoicesNeedingRemindersService();

      expect(result).toHaveLength(1);
      expect(result[0].nextReminderType).toBe("FIRST_REMINDER");
      expect(result[0].shouldRestrictBooking).toBe(false);
    });

    it("should skip already sent reminder types", async () => {
      const fifteenDaysAgo = new Date();
      fifteenDaysAgo.setDate(fifteenDaysAgo.getDate() - 15);

      const mockInvoices = [
        {
          id: "i1",
          due_date: fifteenDaysAgo,
          balance_due: new Decimal(100),
          status: "OVERDUE",
          student: { id: "s1", email: "test@test.com" },
          payment_reminders: [{ reminder_type: "FIRST_REMINDER" }], // First reminder already sent
        },
      ];

      prisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);

      const result = await getOverdueInvoicesNeedingRemindersService();

      expect(result).toHaveLength(1);
      expect(result[0].nextReminderType).toBe("SECOND_REMINDER");
    });

    it("should set booking restriction for final notice", async () => {
      const thirtyOneDaysAgo = new Date();
      thirtyOneDaysAgo.setDate(thirtyOneDaysAgo.getDate() - 31);

      const mockInvoices = [
        {
          id: "i1",
          due_date: thirtyOneDaysAgo,
          balance_due: new Decimal(100),
          status: "OVERDUE",
          student: { id: "s1", email: "test@test.com" },
          payment_reminders: [
            { reminder_type: "FIRST_REMINDER" },
            { reminder_type: "SECOND_REMINDER" },
            { reminder_type: "THIRD_REMINDER" },
          ],
        },
      ];

      prisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);

      const result = await getOverdueInvoicesNeedingRemindersService();

      expect(result).toHaveLength(1);
      expect(result[0].nextReminderType).toBe("FINAL_NOTICE");
      expect(result[0].shouldRestrictBooking).toBe(true);
    });

    it("should return empty when no reminders needed", async () => {
      const fiveDaysAgo = new Date();
      fiveDaysAgo.setDate(fiveDaysAgo.getDate() - 5);

      const mockInvoices = [
        {
          id: "i1",
          due_date: fiveDaysAgo, // Only 5 days overdue - too early
          balance_due: new Decimal(100),
          status: "OVERDUE",
          student: { id: "s1", email: "test@test.com" },
          payment_reminders: [],
        },
      ];

      prisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);

      const result = await getOverdueInvoicesNeedingRemindersService();

      expect(result).toHaveLength(0);
    });
  });

  describe("clearBookingRestrictionService", () => {
    it("should clear restriction when no overdue invoices", async () => {
      const mockStudent = {
        id: "s1",
        booking_restricted: true,
        restriction_reason: "Test restriction",
      };

      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.trainingInvoice.count.mockResolvedValue(0);
      prisma.student.update.mockResolvedValue({
        ...mockStudent,
        booking_restricted: false,
        restriction_reason: null,
      });

      const result = await clearBookingRestrictionService("s1");

      expect(result).toBe(true);
      expect(prisma.student.update).toHaveBeenCalledWith({
        where: { id: "s1" },
        data: {
          booking_restricted: false,
          restriction_reason: null,
        },
      });
    });

    it("should not clear restriction when overdue invoices exist", async () => {
      const mockStudent = {
        id: "s1",
        booking_restricted: true,
      };

      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.trainingInvoice.count.mockResolvedValue(1);

      const result = await clearBookingRestrictionService("s1");

      expect(result).toBe(false);
      expect(prisma.student.update).not.toHaveBeenCalled();
    });

    it("should throw error for non-existent student", async () => {
      prisma.student.findUnique.mockResolvedValue(null);

      await expect(clearBookingRestrictionService("INVALID")).rejects.toThrow();
    });
  });

  describe("processPaymentRemindersService", () => {
    it("should process overdue invoices and create reminders", async () => {
      const tenDaysAgo = new Date();
      tenDaysAgo.setDate(tenDaysAgo.getDate() - 10);

      const mockInvoices = [
        {
          id: "i1",
          invoice_number: 12345,
          due_date: tenDaysAgo,
          balance_due: new Decimal(100),
          status: "OVERDUE",
          student_id: "s1",
          student: { id: "s1", email: "test@test.com" },
          payment_reminders: [],
        },
      ];

      prisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoices[0]);
      prisma.payment_reminders.create.mockResolvedValue({
        id: "r1",
        reminder_type: "FIRST_REMINDER",
      });

      const result = await processPaymentRemindersService();

      expect(result.processed).toBe(1);
      expect(result.remindersCreated).toBe(1);
      expect(result.bookingsRestricted).toBe(0);
      expect(result.errors).toHaveLength(0);
    });

    it("should restrict booking on final notice", async () => {
      const thirtyFiveDaysAgo = new Date();
      thirtyFiveDaysAgo.setDate(thirtyFiveDaysAgo.getDate() - 35);

      const mockInvoices = [
        {
          id: "i1",
          invoice_number: 12345,
          due_date: thirtyFiveDaysAgo,
          balance_due: new Decimal(100),
          status: "OVERDUE",
          student_id: "s1",
          student: { id: "s1", email: "test@test.com" },
          payment_reminders: [
            { reminder_type: "FIRST_REMINDER" },
            { reminder_type: "SECOND_REMINDER" },
            { reminder_type: "THIRD_REMINDER" },
          ],
        },
      ];

      prisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoices[0]);
      prisma.payment_reminders.create.mockResolvedValue({
        id: "r1",
        reminder_type: "FINAL_NOTICE",
      });
      prisma.student.update.mockResolvedValue({});

      const result = await processPaymentRemindersService();

      expect(result.processed).toBe(1);
      expect(result.remindersCreated).toBe(1);
      expect(result.bookingsRestricted).toBe(1);
      expect(prisma.student.update).toHaveBeenCalledWith({
        where: { id: "s1" },
        data: {
          booking_restricted: true,
          restriction_reason: expect.stringContaining("12345"),
        },
      });
    });

    it("should collect errors without stopping processing", async () => {
      const tenDaysAgo = new Date();
      tenDaysAgo.setDate(tenDaysAgo.getDate() - 10);

      const mockInvoices = [
        {
          id: "i1",
          due_date: tenDaysAgo,
          balance_due: new Decimal(100),
          status: "OVERDUE",
          student_id: "s1",
          student: { id: "s1", email: "test@test.com" },
          payment_reminders: [],
        },
        {
          id: "i2",
          due_date: tenDaysAgo,
          balance_due: new Decimal(50),
          status: "OVERDUE",
          student_id: "s2",
          student: { id: "s2", email: "test2@test.com" },
          payment_reminders: [],
        },
      ];

      prisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);
      prisma.trainingInvoice.findUnique
        .mockResolvedValueOnce(null) // First invoice not found - error
        .mockResolvedValueOnce(mockInvoices[1]);
      prisma.payment_reminders.create.mockResolvedValue({
        id: "r2",
        reminder_type: "FIRST_REMINDER",
      });

      const result = await processPaymentRemindersService();

      expect(result.processed).toBe(1);
      expect(result.remindersCreated).toBe(1);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].invoiceId).toBe("i1");
    });
  });
});
