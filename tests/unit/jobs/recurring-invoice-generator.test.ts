import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// ============================================================================
// Recurring Invoice Generator Job Tests
// Tests for automated invoice generation from recurring schedules
// ============================================================================

// Mock recurring invoice service
const mockGetDueSchedulesService = jest.fn();
const mockGenerateInvoiceFromScheduleService = jest.fn();

jest.unstable_mockModule("../../../src/services/db/standalone/recurringInvoiceService.js", () => ({
  __esModule: true,
  getDueSchedulesService: mockGetDueSchedulesService,
  generateInvoiceFromScheduleService: mockGenerateInvoiceFromScheduleService,
}));

// Mock logger
const mockLoggerInfo = jest.fn();
const mockLoggerDebug = jest.fn();
const mockLoggerError = jest.fn();

jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: mockLoggerInfo,
    debug: mockLoggerDebug,
    error: mockLoggerError,
    warn: jest.fn(),
  },
}));

// Mock node-cron
const mockCronSchedule = jest.fn();

jest.unstable_mockModule("node-cron", () => ({
  __esModule: true,
  default: {
    schedule: mockCronSchedule,
  },
}));

describe("Recurring Invoice Generator Job", () => {
  let recurringInvoiceJob: typeof import("../../../src/jobs/recurring-invoice-generator.js");

  const mockSchedule = {
    id: "schedule-1",
    name: "Monthly Subscription",
    student_id: "student-1",
    next_run_date: new Date(),
    is_active: true,
  };

  const mockInvoiceResult = {
    invoiceId: "invoice-123",
    invoiceNumber: "RE-2024-00001",
  };

  beforeAll(async () => {
    recurringInvoiceJob = await import("../../../src/jobs/recurring-invoice-generator.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetDueSchedulesService.mockResolvedValue([]);
    mockGenerateInvoiceFromScheduleService.mockResolvedValue(mockInvoiceResult);
    mockCronSchedule.mockReturnValue({ stop: jest.fn() });
  });

  // ==========================================================================
  // startRecurringInvoiceJob Tests
  // ==========================================================================

  describe("startRecurringInvoiceJob", () => {
    it("should schedule the cron job", () => {
      recurringInvoiceJob.startRecurringInvoiceJob();

      expect(mockCronSchedule).toHaveBeenCalledWith(
        "0 6 * * *",
        expect.any(Function),
        expect.objectContaining({
          scheduled: true,
          timezone: "Europe/Berlin",
        })
      );
    });

    it("should log that the job is scheduled", () => {
      recurringInvoiceJob.startRecurringInvoiceJob();

      expect(mockLoggerDebug).toHaveBeenCalledWith(
        expect.stringContaining("Recurring invoice generator job scheduled")
      );
    });

    it("should return the scheduled task", () => {
      const mockTask = { stop: jest.fn() };
      mockCronSchedule.mockReturnValueOnce(mockTask);

      const result = recurringInvoiceJob.startRecurringInvoiceJob();

      expect(result).toBe(mockTask);
    });
  });

  // ==========================================================================
  // runRecurringInvoiceJobManually Tests
  // ==========================================================================

  describe("runRecurringInvoiceJobManually", () => {
    it("should return zero counts when no schedules are due", async () => {
      mockGetDueSchedulesService.mockResolvedValueOnce([]);

      const result = await recurringInvoiceJob.runRecurringInvoiceJobManually();

      expect(result.processed).toBe(0);
      expect(result.success).toBe(0);
      expect(result.errors).toBe(0);
    });

    it("should process due schedules", async () => {
      mockGetDueSchedulesService.mockResolvedValueOnce([mockSchedule]);

      const result = await recurringInvoiceJob.runRecurringInvoiceJobManually();

      expect(result.processed).toBe(1);
      expect(result.success).toBe(1);
      expect(result.errors).toBe(0);
      expect(mockGenerateInvoiceFromScheduleService).toHaveBeenCalledWith("schedule-1");
    });

    it("should process multiple schedules", async () => {
      const schedules = [
        { id: "schedule-1", name: "Schedule 1" },
        { id: "schedule-2", name: "Schedule 2" },
        { id: "schedule-3", name: "Schedule 3" },
      ];
      mockGetDueSchedulesService.mockResolvedValueOnce(schedules);

      const result = await recurringInvoiceJob.runRecurringInvoiceJobManually();

      expect(result.processed).toBe(3);
      expect(result.success).toBe(3);
      expect(result.errors).toBe(0);
      expect(mockGenerateInvoiceFromScheduleService).toHaveBeenCalledTimes(3);
    });

    it("should count errors when invoice generation fails", async () => {
      const schedules = [
        { id: "schedule-1", name: "Schedule 1" },
        { id: "schedule-2", name: "Schedule 2" },
      ];
      mockGetDueSchedulesService.mockResolvedValueOnce(schedules);

      // First succeeds, second fails
      mockGenerateInvoiceFromScheduleService
        .mockResolvedValueOnce(mockInvoiceResult)
        .mockRejectedValueOnce(new Error("Generation failed"));

      const result = await recurringInvoiceJob.runRecurringInvoiceJobManually();

      expect(result.processed).toBe(2);
      expect(result.success).toBe(1);
      expect(result.errors).toBe(1);
    });

    it("should continue processing after errors", async () => {
      const schedules = [
        { id: "schedule-1", name: "Schedule 1" },
        { id: "schedule-2", name: "Schedule 2" },
        { id: "schedule-3", name: "Schedule 3" },
      ];
      mockGetDueSchedulesService.mockResolvedValueOnce(schedules);

      // Second fails, but first and third succeed
      mockGenerateInvoiceFromScheduleService
        .mockResolvedValueOnce(mockInvoiceResult)
        .mockRejectedValueOnce(new Error("Generation failed"))
        .mockResolvedValueOnce(mockInvoiceResult);

      const result = await recurringInvoiceJob.runRecurringInvoiceJobManually();

      expect(result.processed).toBe(3);
      expect(result.success).toBe(2);
      expect(result.errors).toBe(1);
      expect(mockGenerateInvoiceFromScheduleService).toHaveBeenCalledTimes(3);
    });

    it("should log errors for failed schedules", async () => {
      mockGetDueSchedulesService.mockResolvedValueOnce([mockSchedule]);
      mockGenerateInvoiceFromScheduleService.mockRejectedValueOnce(new Error("Test error"));

      await recurringInvoiceJob.runRecurringInvoiceJobManually();

      expect(mockLoggerError).toHaveBeenCalledWith(
        expect.stringContaining("Failed to process schedule"),
        expect.any(Error)
      );
    });

    it("should log that manual trigger started", async () => {
      mockGetDueSchedulesService.mockResolvedValueOnce([]);

      await recurringInvoiceJob.runRecurringInvoiceJobManually();

      expect(mockLoggerInfo).toHaveBeenCalledWith(
        expect.stringContaining("Manual recurring invoice generation triggered")
      );
    });
  });

  // ==========================================================================
  // Default Export Tests
  // ==========================================================================

  describe("default export", () => {
    it("should export startRecurringInvoiceJob", () => {
      expect(recurringInvoiceJob.default.startRecurringInvoiceJob).toBeDefined();
      expect(typeof recurringInvoiceJob.default.startRecurringInvoiceJob).toBe("function");
    });

    it("should export runRecurringInvoiceJobManually", () => {
      expect(recurringInvoiceJob.default.runRecurringInvoiceJobManually).toBeDefined();
      expect(typeof recurringInvoiceJob.default.runRecurringInvoiceJobManually).toBe("function");
    });
  });
});
