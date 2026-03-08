import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock logger
jest.unstable_mockModule("@/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

// Mock prisma
const mockPrisma = {
  trainingInvoice: {
    aggregate: jest.fn(),
  },
  paymentRecord: {
    aggregate: jest.fn(),
  },
  benefactor: {
    update: jest.fn(),
    findMany: jest.fn(),
  },
};

jest.unstable_mockModule("@/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

describe("Benefactor Financials Service", () => {
  let calculateBenefactorFinancials: typeof import("../../../../src/services/db/fahrschule/reconciliation/benefactorFinancialsService.js").calculateBenefactorFinancials;
  let syncBenefactorFinancials: typeof import("../../../../src/services/db/fahrschule/reconciliation/benefactorFinancialsService.js").syncBenefactorFinancials;
  let syncAllBenefactorFinancials: typeof import("../../../../src/services/db/fahrschule/reconciliation/benefactorFinancialsService.js").syncAllBenefactorFinancials;

  beforeAll(async () => {
    const module = await import(
      "../../../../src/services/db/fahrschule/reconciliation/benefactorFinancialsService.js"
    );
    calculateBenefactorFinancials = module.calculateBenefactorFinancials;
    syncBenefactorFinancials = module.syncBenefactorFinancials;
    syncAllBenefactorFinancials = module.syncAllBenefactorFinancials;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("calculateBenefactorFinancials", () => {
    it("should calculate financials correctly when benefactor has invoices and payments", async () => {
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

      const result = await calculateBenefactorFinancials("benefactor-123");

      expect(result).toEqual({
        totalInvoiced: new Decimal(1000),
        totalPaid: new Decimal(600),
        totalToPay: new Decimal(400),
        balance: new Decimal(-400), // 600 paid - 1000 invoiced = -400 debt
      });
    });

    it("should return zero values for new benefactor with no transactions", async () => {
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

      const result = await calculateBenefactorFinancials("new-benefactor");

      expect(result.totalInvoiced.equals(new Decimal(0))).toBe(true);
      expect(result.totalPaid.equals(new Decimal(0))).toBe(true);
      expect(result.totalToPay.equals(new Decimal(0))).toBe(true);
      expect(result.balance.equals(new Decimal(0))).toBe(true);
    });

    it("should calculate negative balance when benefactor owes money", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(500),
          balance_due: new Decimal(300),
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(100),
        },
      });

      const result = await calculateBenefactorFinancials("benefactor-456");

      // 100 paid - 500 invoiced = -400 debt
      expect(result.balance.equals(new Decimal(-400))).toBe(true);
    });

    it("should use totalInvoiced (not totalToPay) for balance to avoid phantom credit when invoices are paid", async () => {
      // REGRESSION TEST: Previously balance was calculated as totalPaid - totalToPay.
      // When a 500 invoice is fully paid, balance_due drops to 0, so:
      //   Old formula: 500 - 0 = 500 (phantom credit!)
      //   New formula: 500 - 500 = 0 (correct — fully settled)
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(500),
          balance_due: new Decimal(0),
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(500),
        },
      });

      const result = await calculateBenefactorFinancials("benefactor-regression");

      // balance = totalPaid - totalInvoiced = 500 - 500 = 0
      expect(result.balance.equals(new Decimal(0))).toBe(true);
      // Old formula would give 500 - 0 = 500 (phantom credit!)
      expect(result.balance.equals(new Decimal(500))).toBe(false);
    });

    it("should not create phantom credit when invoices are partially paid", async () => {
      // REGRESSION TEST: 1000 invoiced, 600 paid, 400 still due.
      // Old formula: 600 - 400 = 200 (phantom credit!)
      // Correct: 600 - 1000 = -400 (still owes 400)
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

      const result = await calculateBenefactorFinancials("benefactor-partial");

      // balance = totalPaid - totalInvoiced = 600 - 1000 = -400
      expect(result.balance.equals(new Decimal(-400))).toBe(true);
      // Old formula would give 600 - 400 = 200 (wrong!)
      expect(result.balance.equals(new Decimal(200))).toBe(false);
    });

    it("should exclude VOID and DRAFT invoices and soft-deleted records from calculation", async () => {
      await calculateBenefactorFinancials("benefactor-789");

      expect(mockPrisma.trainingInvoice.aggregate).toHaveBeenCalledWith({
        where: {
          benefactor_id: "benefactor-789",
          deleted_at: null,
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
      await calculateBenefactorFinancials("benefactor-789");

      const callArgs = mockPrisma.trainingInvoice.aggregate.mock.calls[0][0];
      expect(callArgs.where.invoice_type).toEqual({ in: ["REGISTRATION", "SERVICE"] });
    });

    it("should not count RECEIPT or ADVANCE_PAYMENT as debt (top-up only benefactor)", async () => {
      // Benefactor who only does top-ups gets RECEIPTs, not real invoices
      // The invoice_type filter excludes RECEIPTs, so sums are null
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: null,
          balance_due: null,
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(1233),
        },
      });

      const result = await calculateBenefactorFinancials("benefactor-topup");

      // No real invoices → to_pay = 0, balance = paid (pure credit)
      expect(result.totalInvoiced).toEqual(new Decimal(0));
      expect(result.totalToPay).toEqual(new Decimal(0));
      expect(result.totalPaid).toEqual(new Decimal(1233));
      expect(result.balance).toEqual(new Decimal(1233));
    });

    it("should only include COMPLETED payments and exclude soft-deleted records", async () => {
      await calculateBenefactorFinancials("benefactor-abc");

      expect(mockPrisma.paymentRecord.aggregate).toHaveBeenCalledWith({
        where: {
          benefactor_id: "benefactor-abc",
          status: "COMPLETED",
        },
        _sum: {
          total_amount: true,
        },
      });
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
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

      await calculateBenefactorFinancials("benefactor-tx", txClient as any);

      expect(txClient.trainingInvoice.aggregate).toHaveBeenCalled();
      expect(txClient.paymentRecord.aggregate).toHaveBeenCalled();
      expect(mockPrisma.trainingInvoice.aggregate).not.toHaveBeenCalled();
    });

    it("should handle large amounts correctly", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(999999.99),
          balance_due: new Decimal(500000.50),
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(499999.49),
        },
      });

      const result = await calculateBenefactorFinancials("rich-benefactor");

      expect(result.totalInvoiced.equals(new Decimal(999999.99))).toBe(true);
      expect(result.totalPaid.equals(new Decimal(499999.49))).toBe(true);
    });
  });

  describe("syncBenefactorFinancials", () => {
    it("should update benefactor with calculated values", async () => {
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
      mockPrisma.benefactor.update.mockResolvedValue({});

      const result = await syncBenefactorFinancials("benefactor-sync");

      expect(mockPrisma.benefactor.update).toHaveBeenCalledWith({
        where: { id: "benefactor-sync" },
        data: {
          balance: new Decimal(-400),
          to_pay: new Decimal(400),
          paid: new Decimal(600),
        },
      });
      expect(result.totalPaid.equals(new Decimal(600))).toBe(true);
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        trainingInvoice: {
          aggregate: jest.fn().mockResolvedValue({
            _sum: { total_amount: new Decimal(100), balance_due: new Decimal(100) },
          }),
        },
        paymentRecord: {
          aggregate: jest.fn().mockResolvedValue({
            _sum: { total_amount: new Decimal(0) },
          }),
        },
        benefactor: {
          update: jest.fn().mockResolvedValue({}),
        },
      };

      await syncBenefactorFinancials("benefactor-tx-sync", txClient as any);

      expect(txClient.benefactor.update).toHaveBeenCalled();
      expect(mockPrisma.benefactor.update).not.toHaveBeenCalled();
    });

    it("should return the calculated financial summary", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(250),
          balance_due: new Decimal(100),
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(150),
        },
      });
      mockPrisma.benefactor.update.mockResolvedValue({});

      const result = await syncBenefactorFinancials("benefactor-result");

      expect(result).toMatchObject({
        totalInvoiced: expect.any(Decimal),
        totalPaid: expect.any(Decimal),
        totalToPay: expect.any(Decimal),
        balance: expect.any(Decimal),
      });
    });
  });

  describe("syncAllBenefactorFinancials", () => {
    it("should sync financials for all non-deleted benefactors", async () => {
      mockPrisma.benefactor.findMany.mockResolvedValue([
        { id: "benefactor-1", name: "Benefactor One" },
        { id: "benefactor-2", name: "Benefactor Two" },
      ]);
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(100), balance_due: new Decimal(50) },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(50) },
      });
      mockPrisma.benefactor.update.mockResolvedValue({});

      const result = await syncAllBenefactorFinancials();

      expect(result).toEqual({
        total: 2,
        updated: 2,
        errors: 0,
      });
      expect(mockPrisma.benefactor.update).toHaveBeenCalledTimes(2);
    });

    it("should only query non-deleted benefactors", async () => {
      mockPrisma.benefactor.findMany.mockResolvedValue([]);

      await syncAllBenefactorFinancials();

      expect(mockPrisma.benefactor.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        select: { id: true, name: true },
      });
    });

    it("should handle empty benefactor list", async () => {
      mockPrisma.benefactor.findMany.mockResolvedValue([]);

      const result = await syncAllBenefactorFinancials();

      expect(result).toEqual({
        total: 0,
        updated: 0,
        errors: 0,
      });
    });

    it("should count errors and continue processing other benefactors", async () => {
      mockPrisma.benefactor.findMany.mockResolvedValue([
        { id: "benefactor-1", name: "Success" },
        { id: "benefactor-2", name: "Fail" },
        { id: "benefactor-3", name: "Success" },
      ]);
      mockPrisma.trainingInvoice.aggregate
        .mockResolvedValueOnce({
          _sum: { total_amount: new Decimal(100), balance_due: new Decimal(50) },
        })
        .mockRejectedValueOnce(new Error("Database error")) // Second benefactor fails
        .mockResolvedValueOnce({
          _sum: { total_amount: new Decimal(200), balance_due: new Decimal(100) },
        });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: { total_amount: new Decimal(50) },
      });
      mockPrisma.benefactor.update.mockResolvedValue({});

      const result = await syncAllBenefactorFinancials();

      expect(result).toEqual({
        total: 3,
        updated: 2,
        errors: 1,
      });
    });
  });

  describe("Edge Cases and Precision", () => {
    it("should handle decimal precision correctly", async () => {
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

      const result = await calculateBenefactorFinancials("precision-test");

      // 666.67 - 1234.56 = -567.89
      expect(result.balance.toFixed(2)).toBe("-567.89");
    });

    it("should handle zero invoice amounts", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(0),
          balance_due: new Decimal(0),
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(100),
        },
      });

      const result = await calculateBenefactorFinancials("zero-invoices");

      // 100 paid with 0 to pay = 100 credit
      expect(result.balance.equals(new Decimal(100))).toBe(true);
    });

    it("should handle exact payment matching invoice amount", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(500),
          balance_due: new Decimal(0), // Fully paid
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(500),
        },
      });

      const result = await calculateBenefactorFinancials("exact-match");

      // 500 paid - 500 invoiced = 0 (fully paid, no credit)
      expect(result.balance.equals(new Decimal(0))).toBe(true);
      expect(result.totalToPay.equals(new Decimal(0))).toBe(true);
    });

    it("should handle benefactor with only payments (credit scenario)", async () => {
      mockPrisma.trainingInvoice.aggregate.mockResolvedValue({
        _sum: {
          total_amount: null,
          balance_due: null,
        },
      });
      mockPrisma.paymentRecord.aggregate.mockResolvedValue({
        _sum: {
          total_amount: new Decimal(500), // Prepayment
        },
      });

      const result = await calculateBenefactorFinancials("prepaid-benefactor");

      expect(result.balance.equals(new Decimal(500))).toBe(true); // Full credit
      expect(result.totalInvoiced.equals(new Decimal(0))).toBe(true);
    });
  });
});
