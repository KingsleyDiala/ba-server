import { jest, describe, it, expect, beforeAll, beforeEach, afterEach } from "@jest/globals";

// ============================================================================
// Invoice Status Job Tests
// Tests for automatic marking of overdue invoices
// ============================================================================

// Mock Prisma client
const mockTrainingInvoiceFindMany = jest.fn();
const mockTrainingInvoiceUpdate = jest.fn();
const mockInvoiceAuditLogCreate = jest.fn();
const mockPrismaTransaction = jest.fn();

jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    trainingInvoice: {
      findMany: mockTrainingInvoiceFindMany,
      update: mockTrainingInvoiceUpdate,
    },
    invoiceAuditLog: {
      create: mockInvoiceAuditLogCreate,
    },
    $transaction: mockPrismaTransaction,
  },
}));

// Mock session service for audit logs
const mockCreateAuditLogService = jest.fn();
jest.unstable_mockModule("../../../src/services/db/auth/session-service.js", () => ({
  __esModule: true,
  createAuditLogService: mockCreateAuditLogService,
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

// Mock company settings
const mockGetCompanySettings = jest.fn();
jest.unstable_mockModule("../../../src/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getCompanySettings: mockGetCompanySettings,
}));

// Mock node-cron
const mockCronSchedule = jest.fn();
const mockCronStop = jest.fn();
jest.unstable_mockModule("node-cron", () => ({
  __esModule: true,
  default: {
    schedule: mockCronSchedule,
  },
}));

describe("Invoice Status Job", () => {
  let invoiceStatusJob: typeof import("../../../src/jobs/invoice-status.js");

  const mockOverdueInvoice = {
    id: "invoice-1",
    invoice_number_formatted: "RE-2024-00001",
    due_date: new Date("2024-01-01"),
    student_id: "student-1",
  };

  beforeAll(async () => {
    invoiceStatusJob = await import("../../../src/jobs/invoice-status.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetCompanySettings.mockResolvedValue({ auto_mark_overdue: true });
    mockCreateAuditLogService.mockResolvedValue(undefined);
    mockCronSchedule.mockReturnValue({ stop: mockCronStop });
  });

  afterEach(() => {
    // Stop any running job
    if (invoiceStatusJob.isInvoiceStatusJobRunning()) {
      invoiceStatusJob.stopInvoiceStatusJob();
    }
  });

  // ==========================================================================
  // executeInvoiceStatusJob Tests
  // ==========================================================================

  describe("executeInvoiceStatusJob", () => {
    it("should mark SENT invoices past due date as OVERDUE", async () => {
      mockTrainingInvoiceFindMany.mockResolvedValueOnce([mockOverdueInvoice]);

      const mockTx = {
        trainingInvoice: { update: jest.fn() },
        invoiceAuditLog: { create: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      const result = await invoiceStatusJob.executeInvoiceStatusJob();

      expect(result.processed).toBe(1);
      expect(result.markedOverdue).toBe(1);
      expect(result.errors).toHaveLength(0);
      expect(mockTx.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-1" },
        data: { status: "OVERDUE" },
      });
    });

    it("should skip job when auto_mark_overdue is disabled", async () => {
      mockGetCompanySettings.mockResolvedValueOnce({ auto_mark_overdue: false });

      const result = await invoiceStatusJob.executeInvoiceStatusJob();

      expect(result.processed).toBe(0);
      expect(result.markedOverdue).toBe(0);
      expect(mockTrainingInvoiceFindMany).not.toHaveBeenCalled();
    });

    it("should continue with default when company settings cannot be read", async () => {
      mockGetCompanySettings.mockRejectedValueOnce(new Error("Settings unavailable"));
      mockTrainingInvoiceFindMany.mockResolvedValueOnce([]);

      const result = await invoiceStatusJob.executeInvoiceStatusJob();

      // Should still run with default auto_mark_overdue = true
      expect(mockTrainingInvoiceFindMany).toHaveBeenCalled();
      expect(result.processed).toBe(0);
    });

    it("should process multiple overdue invoices", async () => {
      const overdueInvoices = [
        { id: "invoice-1", invoice_number_formatted: "RE-2024-00001", due_date: new Date("2024-01-01"), student_id: "student-1" },
        { id: "invoice-2", invoice_number_formatted: "RE-2024-00002", due_date: new Date("2024-01-02"), student_id: "student-2" },
        { id: "invoice-3", invoice_number_formatted: "RE-2024-00003", due_date: new Date("2024-01-03"), student_id: "student-3" },
      ];
      mockTrainingInvoiceFindMany.mockResolvedValueOnce(overdueInvoices);

      const mockTx = {
        trainingInvoice: { update: jest.fn() },
        invoiceAuditLog: { create: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      const result = await invoiceStatusJob.executeInvoiceStatusJob();

      expect(result.processed).toBe(3);
      expect(result.markedOverdue).toBe(3);
    });

    it("should handle errors for individual invoices", async () => {
      mockTrainingInvoiceFindMany.mockResolvedValueOnce([
        mockOverdueInvoice,
        { id: "invoice-2", invoice_number_formatted: "RE-2024-00002", due_date: new Date("2024-01-01") },
      ]);

      // First invoice succeeds, second fails
      const mockTx = {
        trainingInvoice: { update: jest.fn() },
        invoiceAuditLog: { create: jest.fn() },
      };
      let callCount = 0;
      mockPrismaTransaction.mockImplementation((callback: Function) => {
        callCount++;
        if (callCount === 2) {
          throw new Error("Database error");
        }
        return callback(mockTx);
      });

      const result = await invoiceStatusJob.executeInvoiceStatusJob();

      expect(result.processed).toBe(2);
      expect(result.markedOverdue).toBe(1);
      expect(result.errors).toHaveLength(1);
    });

    it("should create audit log for each status change", async () => {
      mockTrainingInvoiceFindMany.mockResolvedValueOnce([mockOverdueInvoice]);

      const mockTx = {
        trainingInvoice: { update: jest.fn() },
        invoiceAuditLog: { create: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      await invoiceStatusJob.executeInvoiceStatusJob();

      expect(mockTx.invoiceAuditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "STATUS_CHANGED",
            performed_by: "system",
          }),
        })
      );
    });

    it("should query only SENT invoices past due date", async () => {
      mockTrainingInvoiceFindMany.mockResolvedValueOnce([]);

      await invoiceStatusJob.executeInvoiceStatusJob();

      expect(mockTrainingInvoiceFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "SENT",
            due_date: { lt: expect.any(Date) },
            deleted_at: null,
          }),
        })
      );
    });

    it("should return empty result when no overdue invoices found", async () => {
      mockTrainingInvoiceFindMany.mockResolvedValueOnce([]);

      const result = await invoiceStatusJob.executeInvoiceStatusJob();

      expect(result.processed).toBe(0);
      expect(result.markedOverdue).toBe(0);
      expect(result.errors).toHaveLength(0);
    });

    it("should log job execution for audit purposes", async () => {
      mockTrainingInvoiceFindMany.mockResolvedValueOnce([mockOverdueInvoice]);

      const mockTx = {
        trainingInvoice: { update: jest.fn() },
        invoiceAuditLog: { create: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      await invoiceStatusJob.executeInvoiceStatusJob();

      expect(mockCreateAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "system",
          action: "INVOICE_STATUS_JOB_SUCCESS",
          entity: "TrainingInvoice",
        })
      );
    });
  });

  // ==========================================================================
  // startInvoiceStatusJob Tests
  // ==========================================================================

  describe("startInvoiceStatusJob", () => {
    it("should start the cron scheduler", () => {
      invoiceStatusJob.startInvoiceStatusJob();

      expect(mockCronSchedule).toHaveBeenCalledWith("0 0 * * *", expect.any(Function));
    });

    it("should not start if already running", () => {
      invoiceStatusJob.startInvoiceStatusJob();
      const firstCallCount = mockCronSchedule.mock.calls.length;

      invoiceStatusJob.startInvoiceStatusJob();

      // Should not create another scheduler
      expect(mockCronSchedule).toHaveBeenCalledTimes(firstCallCount);
    });
  });

  // ==========================================================================
  // stopInvoiceStatusJob Tests
  // ==========================================================================

  describe("stopInvoiceStatusJob", () => {
    it("should stop the cron scheduler", () => {
      invoiceStatusJob.startInvoiceStatusJob();
      invoiceStatusJob.stopInvoiceStatusJob();

      expect(mockCronStop).toHaveBeenCalled();
    });

    it("should handle stopping when not running", () => {
      // Should not throw
      expect(() => invoiceStatusJob.stopInvoiceStatusJob()).not.toThrow();
    });
  });

  // ==========================================================================
  // isInvoiceStatusJobRunning Tests
  // ==========================================================================

  describe("isInvoiceStatusJobRunning", () => {
    it("should return false when job is not running", () => {
      expect(invoiceStatusJob.isInvoiceStatusJobRunning()).toBe(false);
    });

    it("should return true when job is running", () => {
      invoiceStatusJob.startInvoiceStatusJob();

      expect(invoiceStatusJob.isInvoiceStatusJobRunning()).toBe(true);
    });

    it("should return false after job is stopped", () => {
      invoiceStatusJob.startInvoiceStatusJob();
      invoiceStatusJob.stopInvoiceStatusJob();

      expect(invoiceStatusJob.isInvoiceStatusJobRunning()).toBe(false);
    });
  });

  // ==========================================================================
  // triggerInvoiceStatusJob Tests
  // ==========================================================================

  describe("triggerInvoiceStatusJob", () => {
    it("should manually trigger the job", async () => {
      mockTrainingInvoiceFindMany.mockResolvedValueOnce([mockOverdueInvoice]);

      const mockTx = {
        trainingInvoice: { update: jest.fn() },
        invoiceAuditLog: { create: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      const result = await invoiceStatusJob.triggerInvoiceStatusJob();

      expect(result.processed).toBe(1);
      expect(result.markedOverdue).toBe(1);
    });
  });
});
