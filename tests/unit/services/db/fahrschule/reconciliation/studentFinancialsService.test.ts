/**
 * Student Financials Service Unit Tests
 *
 * Tests financial calculation and synchronization:
 * - calculateStudentFinancials - Calculate financials from first principles
 * - syncStudentFinancials - Sync stored values with calculated values
 * - syncAllStudentFinancials - Bulk sync all students
 *
 * CRITICAL: Tests decimal precision for financial accuracy
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock Prisma client
const mockPrisma = {
  trainingInvoice: {
    aggregate: jest.fn() as jest.Mock<any>,
  },
  paymentRecord: {
    aggregate: jest.fn() as jest.Mock<any>,
  },
  student: {
    update: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
  },
};

jest.unstable_mockModule("../../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock logger
jest.unstable_mockModule("../../../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

// Import service after mocking
const {
  calculateStudentFinancials,
  syncStudentFinancials,
  syncAllStudentFinancials,
} = await import(
  "../../../../../../src/services/db/fahrschule/reconciliation/studentFinancialsService.js"
);

describe("StudentFinancialsService", () => {
  const studentId = "student-123";

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("calculateStudentFinancials", () => {
    it("should calculate financials correctly when student has invoices and payments", async () => {
      // Student has 500 in invoices with 200 balance due, paid 300
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(500),
          balance_due: new Decimal(200),
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(300),
        },
      });

      const result = await calculateStudentFinancials(studentId);

      expect(result.totalInvoiced).toEqual(new Decimal(500));
      expect(result.totalPaid).toEqual(new Decimal(300));
      expect(result.totalToPay).toEqual(new Decimal(200));
      // Balance = totalPaid - totalInvoiced = 300 - 500 = -200 (debt)
      expect(result.balance).toEqual(new Decimal(-200));
    });

    it("should return zero values when student has no invoices or payments", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: null,
          balance_due: null,
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: null,
        },
      });

      const result = await calculateStudentFinancials(studentId);

      expect(result.totalInvoiced).toEqual(new Decimal(0));
      expect(result.totalPaid).toEqual(new Decimal(0));
      expect(result.totalToPay).toEqual(new Decimal(0));
      expect(result.balance).toEqual(new Decimal(0));
    });

    it("should calculate negative balance when student owes money", async () => {
      // Student has 500 balance due but only paid 200
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(500),
          balance_due: new Decimal(500),
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(200),
        },
      });

      const result = await calculateStudentFinancials(studentId);

      // Balance = 200 - 500 = -300 (debt)
      expect(result.balance).toEqual(new Decimal(-300));
    });

    it("should calculate positive balance when student has credit", async () => {
      // Student paid 600 but only owes 400
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(500),
          balance_due: new Decimal(400),
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(600),
        },
      });

      const result = await calculateStudentFinancials(studentId);

      // Balance = totalPaid - totalInvoiced = 600 - 500 = 100 (credit)
      expect(result.balance).toEqual(new Decimal(100));
    });

    it("should exclude VOID and DRAFT invoices from calculation", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(300),
          balance_due: new Decimal(150),
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(150),
        },
      });

      await calculateStudentFinancials(studentId);

      expect(mockPrisma.trainingInvoice.aggregate).toHaveBeenCalledWith({
        where: {
          student_id: studentId,
          status: { notIn: ["VOID", "DRAFT"] },
          invoice_type: { in: ["REGISTRATION", "SERVICE"] },
        },
        _sum: {
          total_amount: true,
          balance_due: true,
        },
      });
    });

    it("should only include REGISTRATION and SERVICE invoice types in calculation", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(500),
          balance_due: new Decimal(200),
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(300),
        },
      });

      await calculateStudentFinancials(studentId);

      // Verify invoice_type filter is applied
      const callArgs = mockPrisma.trainingInvoice.aggregate.mock.calls[0][0];
      expect(callArgs.where.invoice_type).toEqual({ in: ["REGISTRATION", "SERVICE"] });
    });

    it("should not count RECEIPT, ADVANCE_PAYMENT, CREDIT_NOTE, or STATEMENT as debt", async () => {
      // If a student only has RECEIPTs/ADVANCE_PAYMENTs, the invoice aggregate
      // returns null sums because those types are filtered out
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: null,
          balance_due: null,
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(500),
        },
      });

      const result = await calculateStudentFinancials(studentId);

      // With no real invoices but 500 paid, balance should be 500 (pure credit)
      expect(result.totalInvoiced).toEqual(new Decimal(0));
      expect(result.totalToPay).toEqual(new Decimal(0));
      expect(result.totalPaid).toEqual(new Decimal(500));
      expect(result.balance).toEqual(new Decimal(500));
    });

    it("should use totalInvoiced (not totalToPay) for balance to avoid phantom credit", async () => {
      // REGRESSION TEST: When an invoice is fully paid, balance_due drops to 0.
      // Old formula (totalPaid - totalToPay) would show phantom credit.
      // New formula (totalPaid - totalInvoiced) correctly shows zero balance.
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(500),    // Total invoiced
          balance_due: new Decimal(0),        // Fully paid
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(500),     // Paid exactly
        },
      });

      const result = await calculateStudentFinancials(studentId);

      // balance = totalPaid - totalInvoiced = 500 - 500 = 0 (correct)
      expect(result.balance).toEqual(new Decimal(0));
      // Old formula would give 500 - 0 = 500 (phantom credit!)
    });

    it("should not create phantom credit when invoices are partially paid", async () => {
      // REGRESSION TEST: 1000 invoiced, 600 paid, 400 balance_due.
      // Old formula: 600 - 400 = 200 (phantom credit!)
      // Correct: 600 - 1000 = -400 (debt)
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(1000),
          balance_due: new Decimal(400),
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(600),
        },
      });

      const result = await calculateStudentFinancials(studentId);

      expect(result.balance).toEqual(new Decimal(-400));
    });

    it("should only count COMPLETED payments", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(100),
          balance_due: new Decimal(100),
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(50),
        },
      });

      await calculateStudentFinancials(studentId);

      expect(mockPrisma.paymentRecord.aggregate).toHaveBeenCalledWith({
        where: {
          student_id: studentId,
          status: "COMPLETED",
        },
        _sum: {
          total_amount: true,
        },
      });
    });

    it("should handle decimal precision correctly", async () => {
      // Test with precise decimal values
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal("1234.56"),
          balance_due: new Decimal("567.89"),
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal("666.67"),
        },
      });

      const result = await calculateStudentFinancials(studentId);

      expect(result.totalInvoiced.toString()).toBe("1234.56");
      expect(result.totalToPay.toString()).toBe("567.89");
      expect(result.totalPaid.toString()).toBe("666.67");
      // Balance = totalPaid - totalInvoiced = 666.67 - 1234.56 = -567.89
      expect(result.balance.toString()).toBe("-567.89");
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        trainingInvoice: {
          aggregate: jest.fn().mockResolvedValue({
            _sum: { total_amount: new Decimal(100), balance_due: new Decimal(50) },
          }),
        },
        paymentRecord: {
          aggregate: jest.fn().mockResolvedValue({
            _sum: { total_amount: new Decimal(50) },
          }),
        },
      };

      await calculateStudentFinancials(studentId, mockTx as any);

      expect(mockTx.trainingInvoice.aggregate).toHaveBeenCalled();
      expect(mockTx.paymentRecord.aggregate).toHaveBeenCalled();
      expect(mockPrisma.trainingInvoice.aggregate).not.toHaveBeenCalled();
    });
  });

  describe("syncStudentFinancials", () => {
    it("should update student with calculated financial values", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(500),
          balance_due: new Decimal(200),
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(300),
        },
      });
      mockPrisma.student.update.mockResolvedValue({
        id: studentId,
        balance: new Decimal(-200),
        to_pay: new Decimal(200),
        paid: new Decimal(300),
      });

      const result = await syncStudentFinancials(studentId);

      expect(mockPrisma.student.update).toHaveBeenCalledWith({
        where: { id: studentId },
        data: {
          balance: new Decimal(-200),
          to_pay: new Decimal(200),
          paid: new Decimal(300),
        },
      });
      // balance = totalPaid - totalInvoiced = 300 - 500 = -200
      expect(result.balance).toEqual(new Decimal(-200));
      expect(result.totalToPay).toEqual(new Decimal(200));
      expect(result.totalPaid).toEqual(new Decimal(300));
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        trainingInvoice: {
          aggregate: jest.fn().mockResolvedValue({
            _sum: { total_amount: new Decimal(100), balance_due: new Decimal(50) },
          }),
        },
        paymentRecord: {
          aggregate: jest.fn().mockResolvedValue({
            _sum: { total_amount: new Decimal(50) },
          }),
        },
        student: {
          update: jest.fn().mockResolvedValue({ id: studentId }),
        },
      };

      await syncStudentFinancials(studentId, mockTx as any);

      expect(mockTx.student.update).toHaveBeenCalled();
      expect(mockPrisma.student.update).not.toHaveBeenCalled();
    });

    it("should return the calculated financials after sync", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(1000),
          balance_due: new Decimal(400),
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(600),
        },
      });
      mockPrisma.student.update.mockResolvedValue({ id: studentId });

      const result = await syncStudentFinancials(studentId);

      expect(result.totalInvoiced).toEqual(new Decimal(1000));
      expect(result.totalPaid).toEqual(new Decimal(600));
      expect(result.totalToPay).toEqual(new Decimal(400));
      // balance = totalPaid - totalInvoiced = 600 - 1000 = -400
      expect(result.balance).toEqual(new Decimal(-400));
    });
  });

  describe("syncAllStudentFinancials", () => {
    it("should sync financials for all active students", async () => {
      const students = [
        { id: "student-1", first_name: "John", last_name: "Doe" },
        { id: "student-2", first_name: "Jane", last_name: "Smith" },
      ];

      mockPrisma.student.findMany.mockResolvedValue(students);
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(100), balance_due: new Decimal(50) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(50) },
      });
      mockPrisma.student.update.mockResolvedValue({});

      const result = await syncAllStudentFinancials();

      expect(result.total).toBe(2);
      expect(result.updated).toBe(2);
      expect(result.errors).toBe(0);
    });

    it("should only query non-deleted students", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      await syncAllStudentFinancials();

      expect(mockPrisma.student.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        select: { id: true, first_name: true, last_name: true },
      });
    });

    it("should count errors when individual sync fails", async () => {
      const students = [
        { id: "student-1", first_name: "John", last_name: "Doe" },
        { id: "student-2", first_name: "Jane", last_name: "Smith" },
      ];

      mockPrisma.student.findMany.mockResolvedValue(students);
      // First student succeeds
      mockPrisma.trainingInvoice.aggregate
        .mockResolvedValueOnce({
          _sum: { total_amount: new Decimal(100), balance_due: new Decimal(50) },
        })
        // Second student fails
        .mockRejectedValueOnce(new Error("Database error"));
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(50) },
      });
      mockPrisma.student.update.mockResolvedValue({});

      const result = await syncAllStudentFinancials();

      expect(result.total).toBe(2);
      expect(result.updated).toBe(1);
      expect(result.errors).toBe(1);
    });

    it("should return zero counts when no students exist", async () => {
      mockPrisma.student.findMany.mockResolvedValue([]);

      const result = await syncAllStudentFinancials();

      expect(result.total).toBe(0);
      expect(result.updated).toBe(0);
      expect(result.errors).toBe(0);
    });
  });

  describe("Financial Calculation Edge Cases", () => {
    it("should handle very large amounts", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal("999999999.99"),
          balance_due: new Decimal("500000000.00"),
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal("499999999.99"),
        },
      });

      const result = await calculateStudentFinancials(studentId);

      expect(result.totalInvoiced.toString()).toBe("999999999.99");
      // balance = totalPaid - totalInvoiced = 499999999.99 - 999999999.99 = -500000000
      expect(result.balance.toString()).toBe("-500000000");
    });

    it("should handle zero amounts correctly", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(0),
          balance_due: new Decimal(0),
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(0),
        },
      });

      const result = await calculateStudentFinancials(studentId);

      expect(result.balance.isZero()).toBe(true);
    });

    it("should handle mixed null and numeric values", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(100),
          balance_due: null,
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: null,
        },
      });

      const result = await calculateStudentFinancials(studentId);

      expect(result.totalInvoiced).toEqual(new Decimal(100));
      expect(result.totalToPay).toEqual(new Decimal(0));
      expect(result.totalPaid).toEqual(new Decimal(0));
      // balance = totalPaid - totalInvoiced = 0 - 100 = -100
      expect(result.balance).toEqual(new Decimal(-100));
    });
  });
});
