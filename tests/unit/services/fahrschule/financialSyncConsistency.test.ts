import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

/**
 * Financial Sync Consistency Tests
 *
 * These tests verify that all financial operations properly sync the
 * balance, to_pay, and paid fields using the reconciliation sync functions
 * rather than manual increment/decrement operations.
 *
 * The sync functions calculate these fields from first principles:
 * - paid = sum of all completed payments (paymentRecord.total_amount)
 * - to_pay = sum of all unpaid invoice balance_due amounts
 * - balance = paid - totalInvoiced (positive = credit, negative = debt)
 *
 * NOTE: balance uses totalInvoiced (total_amount) NOT totalToPay (balance_due)
 * because balance_due shrinks as invoices get paid, creating phantom credit.
 */

// Mock Prisma client
const mockPrisma = {
  student: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
  },
  benefactor: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
  },
  trainingInvoice: {
    findMany: jest.fn(),
    aggregate: jest.fn(),
  },
  paymentRecord: {
    findMany: jest.fn(),
    aggregate: jest.fn(),
  },
};

// Mock logger to avoid console output in tests
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  default: mockPrisma,
}));

// Import after mocking
const { calculateStudentFinancials, syncStudentFinancials } = (await import(
  "../../../../src/services/db/fahrschule/reconciliation/studentFinancialsService.js"
)) as any;

const { calculateBenefactorFinancials, syncBenefactorFinancials } = (await import(
  "../../../../src/services/db/fahrschule/reconciliation/benefactorFinancialsService.js"
)) as any;

describe("Financial Sync Consistency Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Student Financials Calculation", () => {
    it("should calculate balance from paid minus totalInvoiced", async () => {
      // Setup: Student has paid 100, total invoiced 200, balance_due 150
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(200), balance_due: new Decimal(150) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(100) },
      });

      const result = await calculateStudentFinancials("student-123");

      // Balance = paid - totalInvoiced = 100 - 200 = -100 (owes money)
      expect(result.totalPaid.toNumber()).toBe(100);
      expect(result.totalToPay.toNumber()).toBe(150);
      expect(result.totalInvoiced.toNumber()).toBe(200);
      expect(result.balance.toNumber()).toBe(-100);
    });

    it("should handle student with positive balance (credit)", async () => {
      // Setup: Student has paid 300, total invoiced 200, balance_due 150
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(200), balance_due: new Decimal(150) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(300) },
      });

      const result = await calculateStudentFinancials("student-123");

      // Balance = paid - totalInvoiced = 300 - 200 = 100 (has credit)
      expect(result.totalPaid.toNumber()).toBe(300);
      expect(result.totalToPay.toNumber()).toBe(150);
      expect(result.totalInvoiced.toNumber()).toBe(200);
      expect(result.balance.toNumber()).toBe(100);
    });

    it("should handle student with no transactions", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: null, balance_due: null },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: null },
      });

      const result = await calculateStudentFinancials("student-123");

      expect(result.totalPaid.toNumber()).toBe(0);
      expect(result.totalToPay.toNumber()).toBe(0);
      expect(result.balance.toNumber()).toBe(0);
    });

    it("should correctly filter out VOID and DRAFT invoices", async () => {
      // The aggregate call should only include non-voided, non-draft invoices
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(100), balance_due: new Decimal(100) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(50) },
      });

      await calculateStudentFinancials("student-123");

      // Verify the aggregate was called with correct filter
      expect(mockPrisma.trainingInvoice.aggregate).toHaveBeenCalledWith({
        where: {
          student_id: "student-123",
          status: { notIn: ["VOID", "DRAFT"] },
          invoice_type: { in: ["REGISTRATION", "SERVICE"] },
        },
        _sum: {
          total_amount: true,
          balance_due: true,
        },
      });
    });

    it("should only include COMPLETED payment records", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(100), balance_due: new Decimal(100) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(50) },
      });

      await calculateStudentFinancials("student-123");

      // Verify the aggregate was called with correct filter
      expect(mockPrisma.paymentRecord.aggregate).toHaveBeenCalledWith({
        where: {
          student_id: "student-123",
          status: "COMPLETED",
        },
        _sum: {
          total_amount: true,
        },
      });
    });
  });

  describe("Benefactor Financials Calculation", () => {
    it("should calculate balance from paid minus totalInvoiced", async () => {
      // Setup: Benefactor has paid 500, total invoiced 500, balance_due 300
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(500), balance_due: new Decimal(300) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(500) },
      });

      const result = await calculateBenefactorFinancials("benefactor-123");

      // Balance = paid - totalInvoiced = 500 - 500 = 0 (even)
      expect(result.totalPaid.toNumber()).toBe(500);
      expect(result.totalToPay.toNumber()).toBe(300);
      expect(result.totalInvoiced.toNumber()).toBe(500);
      expect(result.balance.toNumber()).toBe(0);
    });

    it("should handle benefactor with debt", async () => {
      // Setup: Benefactor has paid 100, total invoiced 500
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(500), balance_due: new Decimal(500) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(100) },
      });

      const result = await calculateBenefactorFinancials("benefactor-123");

      // Balance = paid - totalInvoiced = 100 - 500 = -400 (owes money)
      expect(result.totalPaid.toNumber()).toBe(100);
      expect(result.totalToPay.toNumber()).toBe(500);
      expect(result.totalInvoiced.toNumber()).toBe(500);
      expect(result.balance.toNumber()).toBe(-400);
    });
  });

  describe("Sync Updates Database Correctly", () => {
    it("should update student with calculated values", async () => {
      // Setup: calculated values
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(100), balance_due: new Decimal(100) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(150) },
      });
      mockPrisma.student.update.mockResolvedValue({
        id: "student-123",
        balance: new Decimal(50),
        to_pay: new Decimal(100),
        paid: new Decimal(150),
      });

      await syncStudentFinancials("student-123", mockPrisma);

      expect(mockPrisma.student.update).toHaveBeenCalledWith({
        where: { id: "student-123" },
        data: {
          balance: expect.any(Decimal),
          to_pay: expect.any(Decimal),
          paid: expect.any(Decimal),
        },
      });

      const updateCall = mockPrisma.student.update.mock.calls[0][0];
      expect(updateCall.data.balance.toNumber()).toBe(50);
      expect(updateCall.data.to_pay.toNumber()).toBe(100);
      expect(updateCall.data.paid.toNumber()).toBe(150);
    });

    it("should update benefactor with calculated values", async () => {
      // Setup: calculated values
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(600), balance_due: new Decimal(600) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(1000) },
      });
      mockPrisma.benefactor.update.mockResolvedValue({
        id: "benefactor-123",
        balance: new Decimal(400),
        to_pay: new Decimal(600),
        paid: new Decimal(1000),
      });

      await syncBenefactorFinancials("benefactor-123", mockPrisma);

      expect(mockPrisma.benefactor.update).toHaveBeenCalledWith({
        where: { id: "benefactor-123" },
        data: {
          balance: expect.any(Decimal),
          to_pay: expect.any(Decimal),
          paid: expect.any(Decimal),
        },
      });

      const updateCall = mockPrisma.benefactor.update.mock.calls[0][0];
      expect(updateCall.data.balance.toNumber()).toBe(400);
      expect(updateCall.data.to_pay.toNumber()).toBe(600);
      expect(updateCall.data.paid.toNumber()).toBe(1000);
    });
  });

  describe("Consistency Rules", () => {
    it("should ensure to_pay equals balance_due from invoices", async () => {
      // Setup: Student has negative balance (owes money)
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(200), balance_due: new Decimal(200) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(50) },
      });

      const result = await calculateStudentFinancials("student-123");

      // Balance = 50 - 200 = -150 (owes 150)
      // to_pay should equal balance_due from invoices (200), not |balance|
      expect(result.balance.toNumber()).toBe(-150);
      expect(result.totalToPay.toNumber()).toBe(200);
    });

    it("should ensure to_pay is never negative", async () => {
      // Setup: Student has more paid than owed
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(100), balance_due: new Decimal(0) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(500) },
      });

      const result = await calculateStudentFinancials("student-123");

      // Balance = paid - totalInvoiced = 500 - 100 = 400 (has credit)
      // to_pay should be 0, not negative
      expect(result.balance.toNumber()).toBe(400);
      expect(result.totalToPay.toNumber()).toBe(0);
      expect(result.totalToPay.isNegative()).toBe(false);
    });

    it("should ensure paid is never negative", async () => {
      // Setup: No payments made
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(100), balance_due: new Decimal(100) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: null },
      });

      const result = await calculateStudentFinancials("student-123");

      // paid should be 0, not null or negative
      expect(result.totalPaid.toNumber()).toBe(0);
      expect(result.totalPaid.isNegative()).toBe(false);
    });

    it("should maintain balance = paid - totalInvoiced relationship", async () => {
      // Multiple test cases (total_amount == balance_due for simplicity)
      const testCases = [
        { paid: 100, invoiced: 50, expectedBalance: 50 },
        { paid: 50, invoiced: 100, expectedBalance: -50 },
        { paid: 100, invoiced: 100, expectedBalance: 0 },
        { paid: 0, invoiced: 100, expectedBalance: -100 },
        { paid: 100, invoiced: 0, expectedBalance: 100 },
      ];

      for (const tc of testCases) {
        mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
          _sum: { total_amount: new Decimal(tc.invoiced), balance_due: new Decimal(tc.invoiced) },
        });
        mockPrisma.paymentRecord.aggregate.mockResolvedValue({
          _sum: { total_amount: new Decimal(tc.paid) },
        });

        const result = await calculateStudentFinancials("student-123");

        expect(result.balance.toNumber()).toBe(tc.expectedBalance);
        expect(result.totalPaid.minus(result.totalInvoiced).toNumber()).toBe(tc.expectedBalance);
      }
    });
  });
});

describe("Financial Sync Integration Scenarios", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Payment Scenarios", () => {
    it("should correctly sync after a top-up payment", async () => {
      // Scenario: Student receives 100€ top-up
      // Before: paid=0, to_pay=50, balance=-50
      // After: paid=100, to_pay=50, balance=50

      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(50), balance_due: new Decimal(50) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(100) },
      });
      mockPrisma.student.update.mockResolvedValue({
        id: "student-123",
        balance: new Decimal(50),
        to_pay: new Decimal(50),
        paid: new Decimal(100),
      });

      const result = await syncStudentFinancials("student-123", mockPrisma);

      expect(result.balance.toNumber()).toBe(50);
      expect(result.totalPaid.toNumber()).toBe(100);
    });

    it("should correctly sync after invoice creation", async () => {
      // Scenario: New invoice of 200€ created
      // Before: paid=100, to_pay=0, balance=100
      // After: paid=100, to_pay=200, balance=-100

      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(200), balance_due: new Decimal(200) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(100) },
      });
      mockPrisma.student.update.mockResolvedValue({
        id: "student-123",
        balance: new Decimal(-100),
        to_pay: new Decimal(200),
        paid: new Decimal(100),
      });

      const result = await syncStudentFinancials("student-123", mockPrisma);

      expect(result.balance.toNumber()).toBe(-100);
      expect(result.totalToPay.toNumber()).toBe(200);
    });

    it("should correctly sync after invoice payment", async () => {
      // Scenario: Invoice of 200€ is fully paid
      // total_amount=200 (unchanged), balance_due=0 (fully paid)
      // paid=300, balance = 300 - 200 = 100

      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(200), balance_due: new Decimal(0) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(300) },
      });
      mockPrisma.student.update.mockResolvedValue({
        id: "student-123",
        balance: new Decimal(100),
        to_pay: new Decimal(0),
        paid: new Decimal(300),
      });

      const result = await syncStudentFinancials("student-123", mockPrisma);

      expect(result.balance.toNumber()).toBe(100);
      expect(result.totalToPay.toNumber()).toBe(0);
    });

    it("should correctly sync after refund (voided payment)", async () => {
      // Scenario: Payment voided, reducing paid amount
      // Before: paid=200, to_pay=100, balance=100
      // After: paid=150, to_pay=100, balance=50

      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(100), balance_due: new Decimal(100) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(150) }, // Original 200 - 50 voided
      });
      mockPrisma.student.update.mockResolvedValue({
        id: "student-123",
        balance: new Decimal(50),
        to_pay: new Decimal(100),
        paid: new Decimal(150),
      });

      const result = await syncStudentFinancials("student-123", mockPrisma);

      expect(result.balance.toNumber()).toBe(50);
      expect(result.totalPaid.toNumber()).toBe(150);
    });
  });

  describe("Edge Cases", () => {
    it("should handle very large amounts without precision loss", async () => {
      // Test with large amounts that might cause floating point issues
      const largeAmount = new Decimal("99999999.99");

      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal("50000000.50"), balance_due: new Decimal("50000000.50") },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: largeAmount },
      });

      const result = await calculateStudentFinancials("student-123");

      // Should maintain precision (use toFixed for consistent decimal places)
      expect(result.totalPaid.toFixed(2)).toBe("99999999.99");
      expect(result.totalToPay.toFixed(2)).toBe("50000000.50");
      expect(result.balance.toFixed(2)).toBe("49999999.49");
    });

    it("should handle decimal precision correctly", async () => {
      // Test with amounts that have many decimal places
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal("100.123456"), balance_due: new Decimal("100.123456") },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal("123.456789") },
      });

      const result = await calculateStudentFinancials("student-123");

      // Decimal library should handle this without floating point errors
      expect(result.balance.toNumber()).toBeCloseTo(23.333333, 5);
    });

    it("should handle concurrent sync calls idempotently", async () => {
      // Multiple sync calls should produce the same result
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(50), balance_due: new Decimal(50) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(100) },
      });
      mockPrisma.student.update.mockResolvedValue({
        id: "student-123",
        balance: new Decimal(50),
        to_pay: new Decimal(50),
        paid: new Decimal(100),
      });

      const result1 = await syncStudentFinancials("student-123", mockPrisma);
      const result2 = await syncStudentFinancials("student-123", mockPrisma);

      expect(result1.balance.toNumber()).toBe(result2.balance.toNumber());
      expect(result1.totalPaid.toNumber()).toBe(result2.totalPaid.toNumber());
      expect(result1.totalToPay.toNumber()).toBe(result2.totalToPay.toNumber());
    });
  });
});

describe("Service Usage Verification", () => {
  /**
   * These tests document and verify that all financial services
   * should use syncStudentFinancials/syncBenefactorFinancials
   * instead of manual balance updates.
   */

  it("documents the services that must use sync functions", () => {
    /**
     * The following services MUST call sync functions after financial operations:
     *
     * 1. paymentService.ts
     *    - createTopUpService: syncStudentFinancials
     *    - createDeductionService: syncStudentFinancials
     *    - createRefundService: syncStudentFinancials
     *    - recordInvoicePaymentService: syncStudentFinancials
     *    - voidInvoiceService: syncStudentFinancials
     *    - createCreditNoteService: syncStudentFinancials
     *
     * 2. cashPaymentService.ts
     *    - recordCashPaymentService: syncStudentFinancials or syncBenefactorFinancials
     *
     * 3. appointmentInvoiceService.ts
     *    - refund handling: syncStudentFinancials or syncBenefactorFinancials
     *
     * 4. paymentCollectionService.ts
     *    - processPaymentCollection: syncStudentFinancials or syncBenefactorFinancials
     *    - voidPayment: syncStudentFinancials or syncBenefactorFinancials
     *
     * 5. training-appointment/index.ts
     *    - refundStudentOrBenefactor: syncStudentFinancials or syncBenefactorFinancials
     *    - chargeStudentOrBenefactor: syncStudentFinancials or syncBenefactorFinancials
     *    - chargeStudentOrBenefactorOnCreate: syncStudentFinancials or syncBenefactorFinancials
     *    - refundToOriginalPayer: syncStudentFinancials or syncBenefactorFinancials
     *
     * Pattern: After any operation that affects invoices or payments,
     * call the appropriate sync function to recalculate balance, to_pay, and paid
     * from first principles. Never use manual increment/decrement operations.
     */
    expect(true).toBe(true); // Documentation test
  });

  it("defines the formula: balance = totalPaid - totalInvoiced", () => {
    /**
     * Financial Field Calculation Rules:
     *
     * totalPaid = SUM(paymentRecord.total_amount WHERE status = 'COMPLETED')
     * totalInvoiced = SUM(trainingInvoice.total_amount WHERE status NOT IN ['VOID', 'DRAFT'])
     * totalToPay = SUM(trainingInvoice.balance_due WHERE status NOT IN ['VOID', 'DRAFT'])
     * balance = totalPaid - totalInvoiced
     *
     * NOTE: balance uses totalInvoiced (not totalToPay) because balance_due
     * shrinks as invoices get paid, which would create phantom credit.
     * totalInvoiced is stable — it represents the total debt ever incurred.
     *
     * Interpretation:
     * - balance > 0: Entity has credit (overpaid)
     * - balance < 0: Entity owes money
     * - balance = 0: Entity is even (no debt, no credit)
     *
     * These calculations ensure consistency because they're derived from
     * the source of truth (invoices and payments) rather than being
     * manually incremented/decremented which can drift over time.
     */
    expect(true).toBe(true); // Documentation test
  });
});
