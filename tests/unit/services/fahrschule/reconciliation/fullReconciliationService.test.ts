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

const mockCalculateStudentFinancials = jest.fn().mockResolvedValue({
  totalInvoiced: new Decimal(0),
  totalPaid: new Decimal(0),
  totalToPay: new Decimal(0),
  balance: new Decimal(0),
});

const mockCalculateBenefactorFinancials = jest.fn().mockResolvedValue({
  totalInvoiced: new Decimal(0),
  totalPaid: new Decimal(0),
  totalToPay: new Decimal(0),
  balance: new Decimal(0),
});

const mockCalculateInvoiceBalance = jest.fn().mockResolvedValue({
  calculatedBalanceDue: new Decimal(0),
  totalAmount: new Decimal(0),
  paymentsReceived: new Decimal(0),
});

const mockBalancesMatch = jest.fn().mockReturnValue(true);

jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/reconciliation/balanceCalculator.js",
  () => ({
    calculateInvoiceBalance: mockCalculateInvoiceBalance,
    balancesMatch: mockBalancesMatch,
  })
);

jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/reconciliation/studentFinancialsService.js",
  () => ({
    calculateStudentFinancials: mockCalculateStudentFinancials,
  })
);

jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/reconciliation/benefactorFinancialsService.js",
  () => ({
    calculateBenefactorFinancials: mockCalculateBenefactorFinancials,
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

  describe("runFullReconciliation - Invoice Type Filtering", () => {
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

    it("should only query REGISTRATION and SERVICE invoice types for balance verification", async () => {
      await runFullReconciliation(ReconciliationTrigger.MANUAL, "admin-123");

      expect(mockPrisma.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            invoice_type: { in: ["REGISTRATION", "SERVICE"] },
          }),
        })
      );
    });

    it("should not include RECEIPT, ADVANCE_PAYMENT, CREDIT_NOTE, or STATEMENT invoices", async () => {
      await runFullReconciliation(ReconciliationTrigger.MANUAL, "admin-123");

      const callArgs = mockPrisma.trainingInvoice.findMany.mock.calls[0][0];
      const allowedTypes = callArgs.where.invoice_type.in;

      expect(allowedTypes).toContain("REGISTRATION");
      expect(allowedTypes).toContain("SERVICE");
      expect(allowedTypes).not.toContain("RECEIPT");
      expect(allowedTypes).not.toContain("ADVANCE_PAYMENT");
      expect(allowedTypes).not.toContain("CREDIT_NOTE");
      expect(allowedTypes).not.toContain("STATEMENT");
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

  // ==========================================================================
  // Discrepancy Deduplication Tests
  // ==========================================================================

  describe("Discrepancy Deduplication (upsertDiscrepancy)", () => {
    // Common setup: allow reconciliation to run and set up a student with a mismatch
    function setupReconciliationRun() {
      mockPrisma.reconciliationRun.findFirst.mockResolvedValue(null);
      mockPrisma.reconciliationRun.create.mockResolvedValue({
        id: "run-dedup-test",
        run_type: ReconciliationRunType.FULL,
        status: ReconciliationRunStatus.RUNNING,
        started_at: new Date(),
      });
      mockPrisma.reconciliationRun.update.mockResolvedValue({
        id: "run-dedup-test",
        run_type: ReconciliationRunType.FULL,
        status: ReconciliationRunStatus.COMPLETED,
      });
      mockPrisma.benefactor.findMany.mockResolvedValue([]);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);
      mockPrisma.financialLedger.findMany.mockResolvedValue([]);
    }

    it("should create a new discrepancy when no PENDING one exists for the entity", async () => {
      setupReconciliationRun();

      // Student with balance mismatch
      mockPrisma.student.findMany.mockResolvedValue([
        { id: "student-1", balance: new Decimal(100), first_name: "Max", last_name: "Test", email: null, telephone: null, classes: [] },
      ]);

      // Calculated balance differs from stored
      mockCalculateStudentFinancials.mockResolvedValue({
        totalInvoiced: new Decimal(500),
        totalPaid: new Decimal(300),
        totalToPay: new Decimal(200),
        balance: new Decimal(-200),
      });
      mockBalancesMatch.mockReturnValue(false);

      // No existing PENDING discrepancy
      mockPrisma.financialDiscrepancy.findFirst.mockResolvedValue(null);
      mockPrisma.financialDiscrepancy.create.mockResolvedValue({});

      await runFullReconciliation(ReconciliationTrigger.SCHEDULED);

      // Should CREATE a new discrepancy
      expect(mockPrisma.financialDiscrepancy.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entity_type: "STUDENT",
          entity_id: "student-1",
          discrepancy_type: "BALANCE_MISMATCH",
          status: "PENDING",
          stored_value: new Decimal(100),
          calculated_value: new Decimal(-200),
        }),
      });
      // Should NOT update (no existing record)
      expect(mockPrisma.financialDiscrepancy.update).not.toHaveBeenCalled();
    });

    it("should update existing PENDING discrepancy instead of creating a duplicate", async () => {
      setupReconciliationRun();

      // Student with balance mismatch
      mockPrisma.student.findMany.mockResolvedValue([
        { id: "student-1", balance: new Decimal(100), first_name: "Max", last_name: "Test", email: null, telephone: null, classes: [] },
      ]);
      mockCalculateStudentFinancials.mockResolvedValue({
        totalInvoiced: new Decimal(500),
        totalPaid: new Decimal(300),
        totalToPay: new Decimal(200),
        balance: new Decimal(-200),
      });
      mockBalancesMatch.mockReturnValue(false);

      // Existing PENDING discrepancy from a previous run
      mockPrisma.financialDiscrepancy.findFirst.mockResolvedValue({
        id: "existing-discrepancy-abc",
        entity_type: "STUDENT",
        entity_id: "student-1",
        discrepancy_type: "BALANCE_MISMATCH",
        status: "PENDING",
        stored_value: new Decimal(50),    // Old values from previous run
        calculated_value: new Decimal(-100),
      });
      mockPrisma.financialDiscrepancy.update.mockResolvedValue({});

      await runFullReconciliation(ReconciliationTrigger.SCHEDULED);

      // Should UPDATE the existing discrepancy
      expect(mockPrisma.financialDiscrepancy.update).toHaveBeenCalledWith({
        where: { id: "existing-discrepancy-abc" },
        data: expect.objectContaining({
          stored_value: new Decimal(100),
          calculated_value: new Decimal(-200),
          reconciliation_run_id: "run-dedup-test",
        }),
      });
      // Should NOT create a new one
      expect(mockPrisma.financialDiscrepancy.create).not.toHaveBeenCalled();
    });

    it("should check for existing discrepancy using correct entity_type, entity_id, and discrepancy_type", async () => {
      setupReconciliationRun();

      mockPrisma.student.findMany.mockResolvedValue([
        { id: "student-xyz", balance: new Decimal(0), first_name: "Anna", last_name: "Schmidt", email: null, telephone: null, classes: [] },
      ]);
      mockCalculateStudentFinancials.mockResolvedValue({
        totalInvoiced: new Decimal(100),
        totalPaid: new Decimal(0),
        totalToPay: new Decimal(100),
        balance: new Decimal(-100),
      });
      mockBalancesMatch.mockReturnValue(false);
      mockPrisma.financialDiscrepancy.findFirst.mockResolvedValue(null);
      mockPrisma.financialDiscrepancy.create.mockResolvedValue({});

      await runFullReconciliation(ReconciliationTrigger.MANUAL);

      // Verify findFirst uses all three dedup keys + PENDING status
      expect(mockPrisma.financialDiscrepancy.findFirst).toHaveBeenCalledWith({
        where: {
          entity_type: "STUDENT",
          entity_id: "student-xyz",
          discrepancy_type: "BALANCE_MISMATCH",
          status: "PENDING",
        },
      });
    });

    it("should create new discrepancy when previous one was RESOLVED (not PENDING)", async () => {
      setupReconciliationRun();

      mockPrisma.student.findMany.mockResolvedValue([
        { id: "student-1", balance: new Decimal(100), first_name: "Max", last_name: "Test", email: null, telephone: null, classes: [] },
      ]);
      mockCalculateStudentFinancials.mockResolvedValue({
        totalInvoiced: new Decimal(500),
        totalPaid: new Decimal(300),
        totalToPay: new Decimal(200),
        balance: new Decimal(-200),
      });
      mockBalancesMatch.mockReturnValue(false);

      // No PENDING discrepancy (previous one was resolved)
      mockPrisma.financialDiscrepancy.findFirst.mockResolvedValue(null);
      mockPrisma.financialDiscrepancy.create.mockResolvedValue({});

      await runFullReconciliation(ReconciliationTrigger.SCHEDULED);

      // Should create a NEW discrepancy since old one is resolved
      expect(mockPrisma.financialDiscrepancy.create).toHaveBeenCalledTimes(1);
      expect(mockPrisma.financialDiscrepancy.update).not.toHaveBeenCalled();
    });

    it("should handle multiple entities with existing and new discrepancies independently", async () => {
      setupReconciliationRun();

      // Two students with mismatches
      mockPrisma.student.findMany.mockResolvedValue([
        { id: "student-1", balance: new Decimal(100), first_name: "Max", last_name: "Test", email: null, telephone: null, classes: [] },
        { id: "student-2", balance: new Decimal(50), first_name: "Anna", last_name: "Schmidt", email: null, telephone: null, classes: [] },
      ]);
      mockCalculateStudentFinancials.mockResolvedValue({
        totalInvoiced: new Decimal(500),
        totalPaid: new Decimal(0),
        totalToPay: new Decimal(500),
        balance: new Decimal(-500),
      });
      mockBalancesMatch.mockReturnValue(false);

      // Student-1 has existing PENDING discrepancy, student-2 does not
      mockPrisma.financialDiscrepancy.findFirst
        .mockResolvedValueOnce({
          id: "existing-disc-1",
          entity_type: "STUDENT",
          entity_id: "student-1",
          discrepancy_type: "BALANCE_MISMATCH",
          status: "PENDING",
        })
        .mockResolvedValueOnce(null); // student-2 has no existing discrepancy

      mockPrisma.financialDiscrepancy.update.mockResolvedValue({});
      mockPrisma.financialDiscrepancy.create.mockResolvedValue({});

      await runFullReconciliation(ReconciliationTrigger.SCHEDULED);

      // Student-1: should UPDATE existing
      expect(mockPrisma.financialDiscrepancy.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "existing-disc-1" },
        })
      );
      // Student-2: should CREATE new
      expect(mockPrisma.financialDiscrepancy.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entity_id: "student-2",
          entity_type: "STUDENT",
          status: "PENDING",
        }),
      });
    });

    it("should update detected_at timestamp when refreshing an existing discrepancy", async () => {
      setupReconciliationRun();

      mockPrisma.student.findMany.mockResolvedValue([
        { id: "student-1", balance: new Decimal(100), first_name: "Max", last_name: "Test", email: null, telephone: null, classes: [] },
      ]);
      mockCalculateStudentFinancials.mockResolvedValue({
        totalInvoiced: new Decimal(500),
        totalPaid: new Decimal(0),
        totalToPay: new Decimal(500),
        balance: new Decimal(-500),
      });
      mockBalancesMatch.mockReturnValue(false);

      mockPrisma.financialDiscrepancy.findFirst.mockResolvedValue({
        id: "existing-disc",
        entity_type: "STUDENT",
        entity_id: "student-1",
        discrepancy_type: "BALANCE_MISMATCH",
        status: "PENDING",
      });
      mockPrisma.financialDiscrepancy.update.mockResolvedValue({});

      await runFullReconciliation(ReconciliationTrigger.SCHEDULED);

      // Should update detected_at and reconciliation_run_id
      expect(mockPrisma.financialDiscrepancy.update).toHaveBeenCalledWith({
        where: { id: "existing-disc" },
        data: expect.objectContaining({
          detected_at: expect.any(Date),
          reconciliation_run_id: "run-dedup-test",
        }),
      });
    });

    it("should not create discrepancy when balances match", async () => {
      setupReconciliationRun();

      mockPrisma.student.findMany.mockResolvedValue([
        { id: "student-1", balance: new Decimal(100), first_name: "Max", last_name: "Test", email: null, telephone: null, classes: [] },
      ]);
      mockCalculateStudentFinancials.mockResolvedValue({
        totalInvoiced: new Decimal(200),
        totalPaid: new Decimal(300),
        totalToPay: new Decimal(0),
        balance: new Decimal(100),
      });
      // Balances match — no discrepancy
      mockBalancesMatch.mockReturnValue(true);

      await runFullReconciliation(ReconciliationTrigger.SCHEDULED);

      expect(mockPrisma.financialDiscrepancy.findFirst).not.toHaveBeenCalled();
      expect(mockPrisma.financialDiscrepancy.create).not.toHaveBeenCalled();
      expect(mockPrisma.financialDiscrepancy.update).not.toHaveBeenCalled();
    });

    it("should deduplicate benefactor discrepancies the same way as student ones", async () => {
      setupReconciliationRun();
      mockPrisma.student.findMany.mockResolvedValue([]);

      // Benefactor with mismatch
      mockPrisma.benefactor.findMany.mockResolvedValue([
        { id: "benefactor-1", balance: new Decimal(200), name: "Test GmbH", email: null, telephone: null, contact_person: null, status: "ACTIVE" },
      ]);
      mockCalculateBenefactorFinancials.mockResolvedValue({
        totalInvoiced: new Decimal(1000),
        totalPaid: new Decimal(600),
        totalToPay: new Decimal(400),
        balance: new Decimal(-400),
      });
      mockBalancesMatch.mockReturnValue(false);

      // Existing PENDING discrepancy for this benefactor
      mockPrisma.financialDiscrepancy.findFirst.mockResolvedValue({
        id: "existing-benefactor-disc",
        entity_type: "BENEFACTOR",
        entity_id: "benefactor-1",
        discrepancy_type: "BALANCE_MISMATCH",
        status: "PENDING",
      });
      mockPrisma.financialDiscrepancy.update.mockResolvedValue({});

      await runFullReconciliation(ReconciliationTrigger.SCHEDULED);

      // Should UPDATE, not CREATE
      expect(mockPrisma.financialDiscrepancy.update).toHaveBeenCalledWith({
        where: { id: "existing-benefactor-disc" },
        data: expect.objectContaining({
          stored_value: new Decimal(200),
          calculated_value: new Decimal(-400),
        }),
      });
      expect(mockPrisma.financialDiscrepancy.create).not.toHaveBeenCalled();
    });

    it("should deduplicate invoice balance discrepancies", async () => {
      setupReconciliationRun();
      mockPrisma.student.findMany.mockResolvedValue([]);
      mockPrisma.benefactor.findMany.mockResolvedValue([]);

      // Invoice with mismatch
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([
        {
          id: "invoice-1",
          invoice_number: 1,
          total_amount: new Decimal(500),
          amount_paid: new Decimal(200),
          balance_due: new Decimal(300),
          status: "SENT",
          issue_date: new Date(),
          student: { id: "s1", first_name: "Max", last_name: "Test" },
          benefactor: null,
        },
      ]);
      mockCalculateInvoiceBalance.mockResolvedValue({
        calculatedBalanceDue: new Decimal(250),
        totalAmount: new Decimal(500),
        paymentsReceived: new Decimal(250),
      });
      mockBalancesMatch.mockReturnValue(false);

      // Existing PENDING invoice discrepancy
      mockPrisma.financialDiscrepancy.findFirst.mockResolvedValue({
        id: "existing-invoice-disc",
        entity_type: "INVOICE",
        entity_id: "invoice-1",
        discrepancy_type: "INVOICE_BALANCE_MISMATCH",
        status: "PENDING",
      });
      mockPrisma.financialDiscrepancy.update.mockResolvedValue({});

      await runFullReconciliation(ReconciliationTrigger.MANUAL);

      // Should UPDATE existing, not create duplicate
      expect(mockPrisma.financialDiscrepancy.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "existing-invoice-disc" },
        })
      );
      expect(mockPrisma.financialDiscrepancy.create).not.toHaveBeenCalled();
    });

    it("should correctly count discrepancies in the run summary even when deduplicating", async () => {
      setupReconciliationRun();
      mockPrisma.benefactor.findMany.mockResolvedValue([]);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);

      // Two students with mismatches
      mockPrisma.student.findMany.mockResolvedValue([
        { id: "s1", balance: new Decimal(100), first_name: "A", last_name: "B", email: null, telephone: null, classes: [] },
        { id: "s2", balance: new Decimal(200), first_name: "C", last_name: "D", email: null, telephone: null, classes: [] },
      ]);
      mockCalculateStudentFinancials.mockResolvedValue({
        totalInvoiced: new Decimal(500),
        totalPaid: new Decimal(0),
        totalToPay: new Decimal(500),
        balance: new Decimal(-500),
      });
      mockBalancesMatch.mockReturnValue(false);

      // Both have existing PENDING discrepancies (dedup path)
      mockPrisma.financialDiscrepancy.findFirst.mockResolvedValue({
        id: "existing",
        status: "PENDING",
      });
      mockPrisma.financialDiscrepancy.update.mockResolvedValue({});

      const result = await runFullReconciliation(ReconciliationTrigger.SCHEDULED);

      // Run should still report 2 discrepancies found even though both were deduped
      expect(mockPrisma.reconciliationRun.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            discrepancies_found: 2,
          }),
        })
      );
    });
  });

  // ==========================================================================
  // Run Status Lifecycle Tests
  // ==========================================================================

  describe("runFullReconciliation - Run Status Lifecycle", () => {
    it("should set status to RUNNING on creation", async () => {
      mockPrisma.reconciliationRun.findFirst.mockResolvedValue(null);
      mockPrisma.reconciliationRun.create.mockResolvedValue({
        id: "run-lifecycle",
        run_type: ReconciliationRunType.FULL,
        status: ReconciliationRunStatus.RUNNING,
        started_at: new Date(),
      });
      mockPrisma.reconciliationRun.update.mockResolvedValue({
        id: "run-lifecycle",
        status: ReconciliationRunStatus.COMPLETED,
      });
      mockPrisma.student.findMany.mockResolvedValue([]);
      mockPrisma.benefactor.findMany.mockResolvedValue([]);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);
      mockPrisma.financialLedger.findMany.mockResolvedValue([]);

      await runFullReconciliation(ReconciliationTrigger.MANUAL);

      expect(mockPrisma.reconciliationRun.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          status: ReconciliationRunStatus.RUNNING,
        }),
      });
    });

    it("should set status to COMPLETED when no discrepancies found", async () => {
      mockPrisma.reconciliationRun.findFirst.mockResolvedValue(null);
      mockPrisma.reconciliationRun.create.mockResolvedValue({
        id: "run-clean",
        run_type: ReconciliationRunType.FULL,
        status: ReconciliationRunStatus.RUNNING,
        started_at: new Date(),
      });
      mockPrisma.reconciliationRun.update.mockResolvedValue({});
      mockPrisma.student.findMany.mockResolvedValue([]);
      mockPrisma.benefactor.findMany.mockResolvedValue([]);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);
      mockPrisma.financialLedger.findMany.mockResolvedValue([]);
      mockBalancesMatch.mockReturnValue(true);

      await runFullReconciliation(ReconciliationTrigger.SCHEDULED);

      expect(mockPrisma.reconciliationRun.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: ReconciliationRunStatus.COMPLETED,
            discrepancies_found: 0,
          }),
        })
      );
    });

    it("should set status to COMPLETED_WITH_ERRORS when discrepancies are found", async () => {
      mockPrisma.reconciliationRun.findFirst.mockResolvedValue(null);
      mockPrisma.reconciliationRun.create.mockResolvedValue({
        id: "run-errors",
        run_type: ReconciliationRunType.FULL,
        status: ReconciliationRunStatus.RUNNING,
        started_at: new Date(),
      });
      mockPrisma.reconciliationRun.update.mockResolvedValue({});
      mockPrisma.benefactor.findMany.mockResolvedValue([]);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);
      mockPrisma.financialLedger.findMany.mockResolvedValue([]);

      mockPrisma.student.findMany.mockResolvedValue([
        { id: "s1", balance: new Decimal(100), first_name: "A", last_name: "B", email: null, telephone: null, classes: [] },
      ]);
      mockCalculateStudentFinancials.mockResolvedValue({
        totalInvoiced: new Decimal(500),
        totalPaid: new Decimal(0),
        totalToPay: new Decimal(500),
        balance: new Decimal(-500),
      });
      mockBalancesMatch.mockReturnValue(false);
      mockPrisma.financialDiscrepancy.findFirst.mockResolvedValue(null);
      mockPrisma.financialDiscrepancy.create.mockResolvedValue({});

      await runFullReconciliation(ReconciliationTrigger.SCHEDULED);

      expect(mockPrisma.reconciliationRun.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: ReconciliationRunStatus.COMPLETED_WITH_ERRORS,
          }),
        })
      );
    });

    it("should set status to FAILED when an unexpected error occurs", async () => {
      mockPrisma.reconciliationRun.findFirst.mockResolvedValue(null);
      mockPrisma.reconciliationRun.create.mockResolvedValue({
        id: "run-fail",
        run_type: ReconciliationRunType.FULL,
        status: ReconciliationRunStatus.RUNNING,
        started_at: new Date(),
      });
      mockPrisma.reconciliationRun.update.mockResolvedValue({});

      // Simulate catastrophic failure
      mockPrisma.student.findMany.mockRejectedValue(new Error("Connection lost"));

      await runFullReconciliation(ReconciliationTrigger.SCHEDULED);

      expect(mockPrisma.reconciliationRun.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: ReconciliationRunStatus.FAILED,
            error_message: "Connection lost",
          }),
        })
      );
    });
  });
});
