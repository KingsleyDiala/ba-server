import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock the payment reminder service
const mockProcessConsolidatedPaymentRemindersService = jest.fn();

jest.unstable_mockModule("../../../src/services/db/fahrschule/paymentReminderService.js", () => ({
  __esModule: true,
  processPaymentRemindersService: jest.fn(),
  processConsolidatedPaymentRemindersService: mockProcessConsolidatedPaymentRemindersService,
  getPaymentRemindersService: jest.fn(),
  getPaymentReminderService: jest.fn(),
  createPaymentReminderService: jest.fn(),
  updatePaymentReminderService: jest.fn(),
  getOverdueInvoicesNeedingRemindersService: jest.fn(),
  clearBookingRestrictionService: jest.fn(),
  REMINDER_SCHEDULE: {},
}));

// Mock session service
jest.unstable_mockModule("../../../src/services/db/auth/session-service.js", () => ({
  __esModule: true,
  createAuditLogService: jest.fn(),
}));

// Mock node-cron
jest.unstable_mockModule("node-cron", () => ({
  __esModule: true,
  default: {
    schedule: jest.fn(() => ({
      stop: jest.fn(),
    })),
    getTasks: jest.fn(() => new Map()),
  },
}));

// Mock logger
jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

describe("Payment Reminder Job", () => {
  let paymentReminderJob: typeof import("../../../src/jobs/payment-reminder.js");
  let createAuditLogService: jest.Mock<any>;
  let cron: any;

  beforeAll(async () => {
    const sessionModule = await import("../../../src/services/db/auth/session-service.js");
    createAuditLogService = sessionModule.createAuditLogService as jest.Mock<any>;

    cron = (await import("node-cron")).default;

    paymentReminderJob = await import("../../../src/jobs/payment-reminder.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("executePaymentReminderJob", () => {
    it("should process consolidated payment reminders successfully", async () => {
      mockProcessConsolidatedPaymentRemindersService.mockResolvedValue({
        processed: 10,
        recipientsEmailed: 5,
        remindersCreated: 10,
        emailsSent: 5,
        bookingsRestricted: 2,
        errors: [],
      });
      createAuditLogService.mockResolvedValue({});

      await paymentReminderJob.executePaymentReminderJob();

      expect(mockProcessConsolidatedPaymentRemindersService).toHaveBeenCalled();
      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "PAYMENT_REMINDER_JOB_SUCCESS",
          entity: "PaymentReminder",
          new_values: expect.objectContaining({
            invoices_processed: 10,
            recipients_emailed: 5,
            reminders_created: 10,
            emails_sent: 5,
            bookings_restricted: 2,
          }),
        })
      );
    });

    it("should log errors when reminders fail", async () => {
      mockProcessConsolidatedPaymentRemindersService.mockResolvedValue({
        processed: 5,
        recipientsEmailed: 2,
        remindersCreated: 5,
        emailsSent: 2,
        bookingsRestricted: 0,
        errors: ["Failed to send reminder to student-1", "Email service unavailable"],
      });
      createAuditLogService.mockResolvedValue({});

      await paymentReminderJob.executePaymentReminderJob();

      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "PAYMENT_REMINDER_JOB_SUCCESS",
          new_values: expect.objectContaining({
            errors_count: 2,
          }),
        })
      );
    });

    it("should handle service errors and create failure audit log", async () => {
      const error = new Error("Database connection failed");
      mockProcessConsolidatedPaymentRemindersService.mockRejectedValue(error);
      createAuditLogService.mockResolvedValue({});

      await expect(paymentReminderJob.executePaymentReminderJob()).rejects.toThrow(
        "Database connection failed"
      );

      expect(createAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "PAYMENT_REMINDER_JOB_FAILED",
          entity: "PaymentReminder",
          new_values: expect.objectContaining({
            error: "Database connection failed",
          }),
        })
      );
    });

    it("should handle audit log creation failure gracefully", async () => {
      mockProcessConsolidatedPaymentRemindersService.mockResolvedValue({
        processed: 5,
        recipientsEmailed: 3,
        remindersCreated: 5,
        emailsSent: 3,
        bookingsRestricted: 1,
        errors: [],
      });
      createAuditLogService.mockRejectedValue(new Error("Audit log failed"));

      // Should not throw even if audit log fails
      await expect(paymentReminderJob.executePaymentReminderJob()).resolves.not.toThrow();
    });
  });

  describe("startPaymentReminderJob", () => {
    it("should schedule the cron job", () => {
      paymentReminderJob.startPaymentReminderJob();

      expect(cron.schedule).toHaveBeenCalledWith(
        "0 9 * * *", // Every day at 9:00 AM
        expect.any(Function)
      );
    });
  });

  describe("stopPaymentReminderJob", () => {
    it("should stop the job gracefully", () => {
      // Call stop (may or may not have task running)
      expect(() => {
        paymentReminderJob.stopPaymentReminderJob();
      }).not.toThrow();
    });
  });

  describe("isPaymentReminderJobRunning", () => {
    it("should return job running status", () => {
      const isRunning = paymentReminderJob.isPaymentReminderJobRunning();

      expect(typeof isRunning).toBe("boolean");
    });
  });

  describe("triggerPaymentReminderJob", () => {
    it("should trigger job manually", async () => {
      mockProcessConsolidatedPaymentRemindersService.mockResolvedValue({
        processed: 3,
        recipientsEmailed: 2,
        remindersCreated: 3,
        emailsSent: 2,
        bookingsRestricted: 0,
        errors: [],
      });
      createAuditLogService.mockResolvedValue({});

      await expect(paymentReminderJob.triggerPaymentReminderJob()).resolves.not.toThrow();

      expect(mockProcessConsolidatedPaymentRemindersService).toHaveBeenCalled();
    });

    it("should propagate errors on manual trigger", async () => {
      mockProcessConsolidatedPaymentRemindersService.mockRejectedValue(new Error("Service unavailable"));
      createAuditLogService.mockResolvedValue({});

      await expect(paymentReminderJob.triggerPaymentReminderJob()).rejects.toThrow(
        "Service unavailable"
      );
    });
  });
});
