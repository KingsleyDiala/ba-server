import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import {
  ReconciliationRunStatus,
  ReconciliationRunType,
  ReconciliationTrigger,
} from "@prisma/client";

// Mock Prisma client
const mockPrisma = {
  reconciliationRun: {
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
  },
  student: {
    findMany: jest.fn(),
  },
  benefactor: {
    findMany: jest.fn(),
  },
  trainingInvoice: {
    findMany: jest.fn(),
  },
  financialLedger: {
    findMany: jest.fn(),
  },
  financialDiscrepancy: {
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
};

// Mock dependencies before importing the module
jest.unstable_mockModule("@/prismaClient.js", () => ({
  default: mockPrisma,
}));

jest.unstable_mockModule("@/utils/logger.js", () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/reconciliation/balanceCalculator.js",
  () => ({
    calculateStudentBalance: jest.fn().mockResolvedValue({
      calculatedBalance: new Decimal(0),
      invoiceTotal: new Decimal(0),
      paymentTotal: new Decimal(0),
      topUpTotal: new Decimal(0),
      refundTotal: new Decimal(0),
    }),
    calculateBenefactorBalance: jest.fn().mockResolvedValue({
      calculatedBalance: new Decimal(0),
      invoiceTotal: new Decimal(0),
      paymentTotal: new Decimal(0),
      topUpTotal: new Decimal(0),
      refundTotal: new Decimal(0),
    }),
    calculateInvoiceBalance: jest.fn().mockResolvedValue({
      calculatedBalanceDue: new Decimal(0),
      totalAmount: new Decimal(0),
      paymentsReceived: new Decimal(0),
    }),
    balancesMatch: jest.fn().mockReturnValue(true),
  })
);

jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/reconciliation/ledgerService.js",
  () => ({
    verifyLedgerChain: jest.fn().mockResolvedValue({ valid: true, brokenEntryIds: [] }),
  })
);

jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/reconciliation/appointmentPricingService.js",
  () => ({
    verifyAllAppointmentPricing: jest.fn().mockResolvedValue({
      total: 0,
      verified: 0,
      discrepanciesFound: 0,
    }),
  })
);

// Import after mocking
const { isReconciliationRunning, runFullReconciliation } = await import(
  "../../../../../src/services/db/fahrschule/reconciliation/fullReconciliationService.js"
);

const { logger } = (await import("@/utils/logger.js")) as any;

describe("fullReconciliationService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("isReconciliationRunning", () => {
    it("should return running: true when a reconciliation run is active", async () => {
      mockPrisma.reconciliationRun.findFirst.mockResolvedValue({
        id: "active-run-123",
        status: ReconciliationRunStatus.RUNNING,
      });

      const result = await isReconciliationRunning();

      expect(result.running).toBe(true);
      expect(result.runId).toBe("active-run-123");
      expect(mockPrisma.reconciliationRun.findFirst).toHaveBeenCalledWith({
        where: { status: ReconciliationRunStatus.RUNNING },
        select: { id: true },
      });
    });

    it("should return running: false when no reconciliation run is active", async () => {
      mockPrisma.reconciliationRun.findFirst.mockResolvedValue(null);

      const result = await isReconciliationRunning();

      expect(result.running).toBe(false);
      expect(result.runId).toBeUndefined();
    });

    it("should only check for RUNNING status, not COMPLETED", async () => {
      mockPrisma.reconciliationRun.findFirst.mockResolvedValue(null);

      await isReconciliationRunning();

      expect(mockPrisma.reconciliationRun.findFirst).toHaveBeenCalledWith({
        where: { status: ReconciliationRunStatus.RUNNING },
        select: { id: true },
      });
    });
  });

  describe("runFullReconciliation - Duplicate Blocking", () => {
    it("should throw error when reconciliation is already running", async () => {
      mockPrisma.reconciliationRun.findFirst.mockResolvedValue({
        id: "existing-run-456",
        status: ReconciliationRunStatus.RUNNING,
      });

      await expect(
        runFullReconciliation(ReconciliationTrigger.MANUAL, "admin-123")
      ).rejects.toThrow("reconciliation.alreadyRunning");

      // Should not attempt to create a new run
      expect(mockPrisma.reconciliationRun.create).not.toHaveBeenCalled();
    });

    it("should log warning when duplicate reconciliation is attempted", async () => {
      mockPrisma.reconciliationRun.findFirst.mockResolvedValue({
        id: "existing-run-789",
        status: ReconciliationRunStatus.RUNNING,
      });

      await expect(
        runFullReconciliation(ReconciliationTrigger.SCHEDULED)
      ).rejects.toThrow("reconciliation.alreadyRunning");

      expect(logger.warn).toHaveBeenCalledWith(
        "⚠️ Reconciliation already running",
        { existingRunId: "existing-run-789" }
      );
    });

    it("should proceed when no reconciliation is running", async () => {
      // No active run
      mockPrisma.reconciliationRun.findFirst.mockResolvedValue(null);

      // Mock the create and update
      mockPrisma.reconciliationRun.create.mockResolvedValue({
        id: "new-run-001",
        run_type: ReconciliationRunType.FULL,
        status: ReconciliationRunStatus.RUNNING,
        entities_checked: 0,
        discrepancies_found: 0,
        started_at: new Date(),
        triggered_by: ReconciliationTrigger.MANUAL,
        triggered_by_id: "admin-123",
      });

      mockPrisma.reconciliationRun.update.mockResolvedValue({
        id: "new-run-001",
        run_type: ReconciliationRunType.FULL,
        status: ReconciliationRunStatus.COMPLETED,
        entities_checked: 0,
        discrepancies_found: 0,
        started_at: new Date(),
        completed_at: new Date(),
        triggered_by: ReconciliationTrigger.MANUAL,
        triggered_by_id: "admin-123",
      });

      // Mock empty data for all entity types
      mockPrisma.student.findMany.mockResolvedValue([]);
      mockPrisma.benefactor.findMany.mockResolvedValue([]);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);
      mockPrisma.financialLedger.findMany.mockResolvedValue([]);

      const result = await runFullReconciliation(
        ReconciliationTrigger.MANUAL,
        "admin-123"
      );

      expect(result.id).toBe("new-run-001");
      expect(mockPrisma.reconciliationRun.create).toHaveBeenCalled();
    });

    it("should check for running reconciliation before creating new one", async () => {
      // First call returns no active run
      mockPrisma.reconciliationRun.findFirst.mockResolvedValue(null);

      mockPrisma.reconciliationRun.create.mockResolvedValue({
        id: "new-run-002",
        run_type: ReconciliationRunType.FULL,
        status: ReconciliationRunStatus.RUNNING,
        started_at: new Date(),
        triggered_by: ReconciliationTrigger.MANUAL,
      });

      mockPrisma.reconciliationRun.update.mockResolvedValue({
        id: "new-run-002",
        run_type: ReconciliationRunType.FULL,
        status: ReconciliationRunStatus.COMPLETED,
      });

      mockPrisma.student.findMany.mockResolvedValue([]);
      mockPrisma.benefactor.findMany.mockResolvedValue([]);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);
      mockPrisma.financialLedger.findMany.mockResolvedValue([]);

      await runFullReconciliation(ReconciliationTrigger.MANUAL, "admin-123");

      // Verify findFirst was called first (checking for running reconciliation)
      const findFirstCallOrder = mockPrisma.reconciliationRun.findFirst.mock.invocationCallOrder[0];
      const createCallOrder = mockPrisma.reconciliationRun.create.mock.invocationCallOrder[0];

      expect(findFirstCallOrder).toBeLessThan(createCallOrder);
    });

    it("should throw specific error message for duplicate runs", async () => {
      mockPrisma.reconciliationRun.findFirst.mockResolvedValue({
        id: "existing-run",
        status: ReconciliationRunStatus.RUNNING,
      });

      try {
        await runFullReconciliation(ReconciliationTrigger.MANUAL);
        fail("Expected error to be thrown");
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toBe("reconciliation.alreadyRunning");
      }
    });
  });

  describe("runFullReconciliation - Trigger Types", () => {
    beforeEach(() => {
      mockPrisma.reconciliationRun.findFirst.mockResolvedValue(null);
      mockPrisma.reconciliationRun.create.mockResolvedValue({
        id: "run-id",
        run_type: ReconciliationRunType.FULL,
        status: ReconciliationRunStatus.RUNNING,
        started_at: new Date(),
      });
      mockPrisma.reconciliationRun.update.mockResolvedValue({
        id: "run-id",
        run_type: ReconciliationRunType.FULL,
        status: ReconciliationRunStatus.COMPLETED,
      });
      mockPrisma.student.findMany.mockResolvedValue([]);
      mockPrisma.benefactor.findMany.mockResolvedValue([]);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);
      mockPrisma.financialLedger.findMany.mockResolvedValue([]);
    });

    it("should accept MANUAL trigger type", async () => {
      await runFullReconciliation(ReconciliationTrigger.MANUAL, "admin-123");

      expect(mockPrisma.reconciliationRun.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          triggered_by: ReconciliationTrigger.MANUAL,
          triggered_by_id: "admin-123",
        }),
      });
    });

    it("should accept SCHEDULED trigger type", async () => {
      await runFullReconciliation(ReconciliationTrigger.SCHEDULED);

      expect(mockPrisma.reconciliationRun.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          triggered_by: ReconciliationTrigger.SCHEDULED,
          triggered_by_id: undefined,
        }),
      });
    });

    it("should accept MIGRATION trigger type", async () => {
      await runFullReconciliation(ReconciliationTrigger.MIGRATION);

      expect(mockPrisma.reconciliationRun.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          triggered_by: ReconciliationTrigger.MIGRATION,
        }),
      });
    });
  });
});
