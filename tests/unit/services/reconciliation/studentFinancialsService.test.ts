import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// ============================================================================
// Student Financials Service Tests
// Tests for student financial calculations and syncing
// ============================================================================

// Mock Prisma client
const mockTrainingInvoice = {
  aggregate: jest.fn(),
};
const mockPaymentRecord = {
  aggregate: jest.fn(),
};
const mockStudent = {
  findMany: jest.fn(),
  update: jest.fn(),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    trainingInvoice: mockTrainingInvoice,
    paymentRecord: mockPaymentRecord,
    student: mockStudent,
  },
}));

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

describe("Student Financials Service", () => {
  let financialsService: typeof import("../../../../src/services/db/fahrschule/reconciliation/studentFinancialsService.js");

  beforeAll(async () => {
    financialsService = await import(
      "../../../../src/services/db/fahrschule/reconciliation/studentFinancialsService.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ==========================================================================
  // calculateStudentFinancials Tests
  // ==========================================================================

  describe("calculateStudentFinancials", () => {
    it("should calculate financials correctly with invoices and payments", async () => {
      mockTrainingInvoice.aggregate.mockResolvedValueOnce({
        _sum: {
          total_amount: new Decimal(500),
          balance_due: new Decimal(200),
        },
      });
      mockPaymentRecord.aggregate.mockResolvedValueOnce({
        _sum: {
          total_amount: new Decimal(300),
        },
      });

      const result = await financialsService.calculateStudentFinancials("student-1");

      expect(result.totalInvoiced.toNumber()).toBe(500);
      expect(result.totalToPay.toNumber()).toBe(200);
      expect(result.totalPaid.toNumber()).toBe(300);
      // balance = totalPaid - totalInvoiced = 300 - 500 = -200 (debt)
      expect(result.balance.toNumber()).toBe(-200);
    });

    it("should handle zero values", async () => {
      mockTrainingInvoice.aggregate.mockResolvedValueOnce({
        _sum: {
          total_amount: null,
          balance_due: null,
        },
      });
      mockPaymentRecord.aggregate.mockResolvedValueOnce({
        _sum: {
          total_amount: null,
        },
      });

      const result = await financialsService.calculateStudentFinancials("student-1");

      expect(result.totalInvoiced.toNumber()).toBe(0);
      expect(result.totalToPay.toNumber()).toBe(0);
      expect(result.totalPaid.toNumber()).toBe(0);
      expect(result.balance.toNumber()).toBe(0);
    });

    it("should calculate negative balance (debt)", async () => {
      mockTrainingInvoice.aggregate.mockResolvedValueOnce({
        _sum: {
          total_amount: new Decimal(1000),
          balance_due: new Decimal(800),
        },
      });
      mockPaymentRecord.aggregate.mockResolvedValueOnce({
        _sum: {
          total_amount: new Decimal(200),
        },
      });

      const result = await financialsService.calculateStudentFinancials("student-1");

      // balance = totalPaid - totalInvoiced = 200 - 1000 = -800 (debt)
      expect(result.balance.toNumber()).toBe(-800);
    });

    it("should use totalInvoiced (not totalToPay) for balance to avoid phantom credit when invoices are paid", async () => {
      // REGRESSION TEST: Previously balance was calculated as totalPaid - totalToPay.
      // When a 500 invoice is fully paid, balance_due drops to 0, so:
      //   Old formula: 500 - 0 = 500 (phantom credit!)
      //   New formula: 500 - 500 = 0 (correct — fully settled)
      mockTrainingInvoice.aggregate.mockResolvedValueOnce({
        _sum: {
          total_amount: new Decimal(500),    // Total ever invoiced
          balance_due: new Decimal(0),        // Fully paid — balance_due is 0
        },
      });
      mockPaymentRecord.aggregate.mockResolvedValueOnce({
        _sum: {
          total_amount: new Decimal(500),     // Paid exactly what was invoiced
        },
      });

      const result = await financialsService.calculateStudentFinancials("student-1");

      // balance = totalPaid - totalInvoiced = 500 - 500 = 0 (settled, no phantom credit)
      expect(result.balance.toNumber()).toBe(0);
      // If this were totalPaid - totalToPay, it would incorrectly be 500
      expect(result.balance.toNumber()).not.toBe(500);
    });

    it("should not create phantom credit when multiple invoices are partially paid", async () => {
      // REGRESSION TEST: Two invoices totaling 1000, partially paid (600).
      // balance_due shows 400 remaining. Old formula: 600 - 400 = 200 (phantom credit!)
      // Correct: 600 - 1000 = -400 (still owes 400)
      mockTrainingInvoice.aggregate.mockResolvedValueOnce({
        _sum: {
          total_amount: new Decimal(1000),    // Total invoiced
          balance_due: new Decimal(400),       // 400 still due
        },
      });
      mockPaymentRecord.aggregate.mockResolvedValueOnce({
        _sum: {
          total_amount: new Decimal(600),      // Paid 600 of 1000
        },
      });

      const result = await financialsService.calculateStudentFinancials("student-1");

      // balance = totalPaid - totalInvoiced = 600 - 1000 = -400 (debt)
      expect(result.balance.toNumber()).toBe(-400);
      // Old formula would give 600 - 400 = 200 (wrong!)
      expect(result.balance.toNumber()).not.toBe(200);
    });

    it("should exclude VOID and DRAFT invoices", async () => {
      mockTrainingInvoice.aggregate.mockResolvedValueOnce({
        _sum: { total_amount: new Decimal(100), balance_due: new Decimal(100) },
      });
      mockPaymentRecord.aggregate.mockResolvedValueOnce({
        _sum: { total_amount: new Decimal(0) },
      });

      await financialsService.calculateStudentFinancials("student-1");

      expect(mockTrainingInvoice.aggregate).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          status: { notIn: ["VOID", "DRAFT"] },
          invoice_type: { in: ["REGISTRATION", "SERVICE"] },
        },
        _sum: {
          total_amount: true,
          balance_due: true,
        },
      });
    });

    it("should only include COMPLETED payments", async () => {
      mockTrainingInvoice.aggregate.mockResolvedValueOnce({
        _sum: { total_amount: new Decimal(100), balance_due: new Decimal(100) },
      });
      mockPaymentRecord.aggregate.mockResolvedValueOnce({
        _sum: { total_amount: new Decimal(50) },
      });

      await financialsService.calculateStudentFinancials("student-1");

      expect(mockPaymentRecord.aggregate).toHaveBeenCalledWith({
        where: {
          student_id: "student-1",
          status: "COMPLETED",
        },
        _sum: {
          total_amount: true,
        },
      });
    });
  });

  // ==========================================================================
  // syncStudentFinancials Tests
  // ==========================================================================

  describe("syncStudentFinancials", () => {
    it("should sync financials and update student", async () => {
      mockTrainingInvoice.aggregate.mockResolvedValueOnce({
        _sum: {
          total_amount: new Decimal(500),
          balance_due: new Decimal(200),
        },
      });
      mockPaymentRecord.aggregate.mockResolvedValueOnce({
        _sum: {
          total_amount: new Decimal(300),
        },
      });
      mockStudent.update.mockResolvedValueOnce({ id: "student-1" });

      const result = await financialsService.syncStudentFinancials("student-1");

      expect(result.totalInvoiced.toNumber()).toBe(500);
      expect(result.totalPaid.toNumber()).toBe(300);
      expect(result.totalToPay.toNumber()).toBe(200);
      // balance = totalPaid - totalInvoiced = 300 - 500 = -200 (debt)
      expect(result.balance.toNumber()).toBe(-200);

      expect(mockStudent.update).toHaveBeenCalledWith({
        where: { id: "student-1" },
        data: {
          balance: expect.any(Decimal),
          to_pay: expect.any(Decimal),
          paid: expect.any(Decimal),
        },
      });
    });

    it("should use transaction when provided", async () => {
      const mockTx = {
        trainingInvoice: {
          aggregate: jest.fn().mockResolvedValueOnce({
            _sum: { total_amount: new Decimal(100), balance_due: new Decimal(50) },
          }),
        },
        paymentRecord: {
          aggregate: jest.fn().mockResolvedValueOnce({
            _sum: { total_amount: new Decimal(50) },
          }),
        },
        student: {
          update: jest.fn().mockResolvedValueOnce({ id: "student-1" }),
        },
      };

      await financialsService.syncStudentFinancials("student-1", mockTx as any);

      expect(mockTx.trainingInvoice.aggregate).toHaveBeenCalled();
      expect(mockTx.paymentRecord.aggregate).toHaveBeenCalled();
      expect(mockTx.student.update).toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // syncAllStudentFinancials Tests
  // ==========================================================================

  describe("syncAllStudentFinancials", () => {
    it("should sync financials for all students", async () => {
      mockStudent.findMany.mockResolvedValueOnce([
        { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        { id: "student-2", first_name: "Anna", last_name: "Schmidt" },
      ]);

      // Setup mocks for both student sync calls
      mockTrainingInvoice.aggregate
        .mockResolvedValueOnce({
          _sum: { total_amount: new Decimal(100), balance_due: new Decimal(50) },
        })
        .mockResolvedValueOnce({
          _sum: { total_amount: new Decimal(200), balance_due: new Decimal(100) },
        });
      mockPaymentRecord.aggregate
        .mockResolvedValueOnce({ _sum: { total_amount: new Decimal(50) } })
        .mockResolvedValueOnce({ _sum: { total_amount: new Decimal(100) } });
      mockStudent.update.mockResolvedValue({});

      const result = await financialsService.syncAllStudentFinancials();

      expect(result.total).toBe(2);
      expect(result.updated).toBe(2);
      expect(result.errors).toBe(0);
      expect(mockStudent.update).toHaveBeenCalledTimes(2);
    });

    it("should count errors when sync fails", async () => {
      mockStudent.findMany.mockResolvedValueOnce([
        { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        { id: "student-2", first_name: "Anna", last_name: "Schmidt" },
      ]);

      // First student succeeds
      mockTrainingInvoice.aggregate.mockResolvedValueOnce({
        _sum: { total_amount: new Decimal(100), balance_due: new Decimal(50) },
      });
      mockPaymentRecord.aggregate.mockResolvedValueOnce({
        _sum: { total_amount: new Decimal(50) },
      });
      mockStudent.update.mockResolvedValueOnce({});

      // Second student fails
      mockTrainingInvoice.aggregate.mockRejectedValueOnce(new Error("DB error"));

      const result = await financialsService.syncAllStudentFinancials();

      expect(result.total).toBe(2);
      expect(result.updated).toBe(1);
      expect(result.errors).toBe(1);
    });

    it("should exclude deleted students", async () => {
      mockStudent.findMany.mockResolvedValueOnce([]);

      await financialsService.syncAllStudentFinancials();

      expect(mockStudent.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        select: { id: true, first_name: true, last_name: true },
      });
    });

    it("should handle empty student list", async () => {
      mockStudent.findMany.mockResolvedValueOnce([]);

      const result = await financialsService.syncAllStudentFinancials();

      expect(result.total).toBe(0);
      expect(result.updated).toBe(0);
      expect(result.errors).toBe(0);
    });
  });
});
