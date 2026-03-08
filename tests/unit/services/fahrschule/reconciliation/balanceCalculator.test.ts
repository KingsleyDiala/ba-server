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
    paymentAllocation: {
      aggregate: jest.fn(),
    },
  },
}));

// Import after mocking
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;
const { calculateInvoiceBalance, balancesMatch, getBalanceDifference } = await import(
  "../../../../../src/services/db/fahrschule/reconciliation/balanceCalculator.js"
);

describe("Balance Calculator Utilities", () => {
  beforeEach(() => {
    jest.clearAllMocks();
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
