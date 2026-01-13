import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock prisma
jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    trainingInvoice: {
      aggregate: jest.fn(),
      findUnique: jest.fn(),
    },
    paymentRecord: {
      aggregate: jest.fn(),
    },
    creditTransaction: {
      aggregate: jest.fn(),
    },
    paymentAllocation: {
      aggregate: jest.fn(),
    },
  },
}));

// Import after mocking
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;
const {
  calculateStudentBalance,
  calculateBenefactorBalance,
  calculateInvoiceBalance,
  balancesMatch,
  getBalanceDifference,
} = await import(
  "../../../../../src/services/db/fahrschule/reconciliation/balanceCalculator.js"
);

describe("Balance Calculator Service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("calculateStudentBalance", () => {
    it("should calculate correct balance with invoices and payments", async () => {
      // Student owes 200€ from invoices, paid 150€
      prisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(200) },
      });
      prisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(150) },
      });
      prisma.creditTransaction.aggregate
        .mockResolvedValueOnce({ _sum: { amount: new Decimal(0) } }) // top-ups
        .mockResolvedValueOnce({ _sum: { amount: new Decimal(0) } }) // refunds
        .mockResolvedValueOnce({ _sum: { amount: new Decimal(0) } }) // credit adjustments
        .mockResolvedValueOnce({ _sum: { amount: new Decimal(0) } }); // debit adjustments

      const result = await calculateStudentBalance("student-123");

      expect(result.invoiceTotal.toNumber()).toBe(200);
      expect(result.paymentTotal.toNumber()).toBe(150);
      expect(result.calculatedBalance.toNumber()).toBe(50); // 200 - 150 = 50 owed
    });

    it("should handle negative balance (credit available)", async () => {
      // No invoices, but 100€ top-up
      prisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: null },
      });
      prisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: null },
      });
      prisma.creditTransaction.aggregate
        .mockResolvedValueOnce({ _sum: { amount: new Decimal(100) } }) // top-ups
        .mockResolvedValueOnce({ _sum: { amount: null } }) // refunds
        .mockResolvedValueOnce({ _sum: { amount: null } }) // credit adjustments
        .mockResolvedValueOnce({ _sum: { amount: null } }); // debit adjustments

      const result = await calculateStudentBalance("student-123");

      expect(result.calculatedBalance.toNumber()).toBe(-100); // Credit available
    });

    it("should include refunds in balance calculation", async () => {
      // Invoice 100€, payment 100€, refund 50€
      prisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(100) },
      });
      prisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(100) },
      });
      prisma.creditTransaction.aggregate
        .mockResolvedValueOnce({ _sum: { amount: null } }) // top-ups
        .mockResolvedValueOnce({ _sum: { amount: new Decimal(50) } }) // refunds
        .mockResolvedValueOnce({ _sum: { amount: null } }) // credit adjustments
        .mockResolvedValueOnce({ _sum: { amount: null } }); // debit adjustments

      const result = await calculateStudentBalance("student-123");

      // balance = invoices - payments + refunds = 100 - 100 + 50 = 50 owed
      expect(result.refundTotal.toNumber()).toBe(50);
      expect(result.calculatedBalance.toNumber()).toBe(50);
    });

    it("should handle zero balance correctly", async () => {
      prisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(500) },
      });
      prisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(500) },
      });
      prisma.creditTransaction.aggregate
        .mockResolvedValueOnce({ _sum: { amount: null } })
        .mockResolvedValueOnce({ _sum: { amount: null } })
        .mockResolvedValueOnce({ _sum: { amount: null } })
        .mockResolvedValueOnce({ _sum: { amount: null } });

      const result = await calculateStudentBalance("student-123");

      expect(result.calculatedBalance.toNumber()).toBe(0);
    });
  });

  describe("calculateBenefactorBalance", () => {
    it("should calculate benefactor balance same as student balance", async () => {
      prisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(1000) },
      });
      prisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(750) },
      });
      prisma.creditTransaction.aggregate
        .mockResolvedValueOnce({ _sum: { amount: null } })
        .mockResolvedValueOnce({ _sum: { amount: null } })
        .mockResolvedValueOnce({ _sum: { amount: null } })
        .mockResolvedValueOnce({ _sum: { amount: null } });

      const result = await calculateBenefactorBalance("benefactor-456");

      expect(result.invoiceTotal.toNumber()).toBe(1000);
      expect(result.paymentTotal.toNumber()).toBe(750);
      expect(result.calculatedBalance.toNumber()).toBe(250);
    });
  });

  describe("calculateInvoiceBalance", () => {
    it("should calculate invoice balance from payment allocations", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        total_amount: new Decimal(500),
      });
      prisma.paymentAllocation.aggregate.mockResolvedValue({
        _sum: { amount: new Decimal(300) },
      });

      const result = await calculateInvoiceBalance("invoice-789");

      expect(result.totalAmount.toNumber()).toBe(500);
      expect(result.paymentsReceived.toNumber()).toBe(300);
      expect(result.calculatedBalanceDue.toNumber()).toBe(200);
    });

    it("should handle fully paid invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        total_amount: new Decimal(500),
      });
      prisma.paymentAllocation.aggregate.mockResolvedValue({
        _sum: { amount: new Decimal(500) },
      });

      const result = await calculateInvoiceBalance("invoice-789");

      expect(result.calculatedBalanceDue.toNumber()).toBe(0);
    });

    it("should throw error if invoice not found", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(calculateInvoiceBalance("invalid-id")).rejects.toThrow(
        "Invoice invalid-id not found"
      );
    });
  });

  describe("balancesMatch", () => {
    it("should return true for exact match", () => {
      const stored = new Decimal(100);
      const calculated = new Decimal(100);

      expect(balancesMatch(stored, calculated)).toBe(true);
    });

    it("should return true for difference within tolerance (1 cent)", () => {
      const stored = new Decimal(100.009);
      const calculated = new Decimal(100);

      expect(balancesMatch(stored, calculated, 1)).toBe(true);
    });

    it("should return false for difference exceeding tolerance", () => {
      const stored = new Decimal(100.02);
      const calculated = new Decimal(100);

      expect(balancesMatch(stored, calculated, 1)).toBe(false);
    });

    it("should handle negative balances", () => {
      const stored = new Decimal(-50.005);
      const calculated = new Decimal(-50);

      expect(balancesMatch(stored, calculated, 1)).toBe(true);
    });
  });

  describe("getBalanceDifference", () => {
    it("should return positive difference when stored > calculated", () => {
      const stored = new Decimal(150);
      const calculated = new Decimal(100);

      const difference = getBalanceDifference(stored, calculated);

      expect(difference.toNumber()).toBe(50);
    });

    it("should return negative difference when stored < calculated", () => {
      const stored = new Decimal(100);
      const calculated = new Decimal(150);

      const difference = getBalanceDifference(stored, calculated);

      expect(difference.toNumber()).toBe(-50);
    });

    it("should return zero for exact match", () => {
      const stored = new Decimal(100);
      const calculated = new Decimal(100);

      const difference = getBalanceDifference(stored, calculated);

      expect(difference.toNumber()).toBe(0);
    });
  });
});
