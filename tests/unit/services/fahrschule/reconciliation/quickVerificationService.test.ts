import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import { DiscrepancyEntityType, DiscrepancyType } from "@prisma/client";

// Mock the balance calculator
jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/reconciliation/balanceCalculator.js",
  () => ({
    calculateStudentBalance: jest.fn(),
    calculateBenefactorBalance: jest.fn(),
    balancesMatch: jest.fn(),
  })
);

// Mock prisma
jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    student: { findUnique: jest.fn() },
    benefactor: { findUnique: jest.fn() },
    trainingInvoice: { findUnique: jest.fn() },
    paymentAllocation: { aggregate: jest.fn() },
    financialDiscrepancy: { create: jest.fn() },
  },
}));

// Import after mocking
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;
const { calculateStudentBalance, calculateBenefactorBalance, balancesMatch } =
  (await import(
    "../../../../../src/services/db/fahrschule/reconciliation/balanceCalculator.js"
  )) as any;

const {
  verifyBeforeTransaction,
  verifyInvoiceBeforePayment,
  checkBalanceWithoutBlocking,
} = await import(
  "../../../../../src/services/db/fahrschule/reconciliation/quickVerificationService.js"
);

describe("Quick Verification Service", () => {
  let mockTx: any;

  beforeEach(() => {
    jest.clearAllMocks();

    // Create mock transaction client
    mockTx = {
      student: { findUnique: jest.fn() },
      benefactor: { findUnique: jest.fn() },
      trainingInvoice: { findUnique: jest.fn() },
      paymentAllocation: { aggregate: jest.fn() },
      financialDiscrepancy: { create: jest.fn() },
    };
  });

  describe("verifyBeforeTransaction", () => {
    it("should pass verification when balances match", async () => {
      mockTx.student.findUnique.mockResolvedValue({
        id: "student-123",
        balance: new Decimal(100),
        first_name: "Max",
        last_name: "Mustermann",
      });

      calculateStudentBalance.mockResolvedValue({
        calculatedBalance: new Decimal(100),
        invoiceTotal: new Decimal(200),
        paymentTotal: new Decimal(100),
        creditNoteTotal: new Decimal(0),
        topUpTotal: new Decimal(0),
        refundTotal: new Decimal(0),
        adjustmentTotal: new Decimal(0),
      });

      balancesMatch.mockReturnValue(true);

      const result = await verifyBeforeTransaction("student", "student-123", mockTx);

      expect(result.verified).toBe(true);
      expect(result.balance.toNumber()).toBe(100);
      expect(mockTx.financialDiscrepancy.create).not.toHaveBeenCalled();
    });

    it("should throw ConflictError when balance mismatch detected", async () => {
      mockTx.student.findUnique.mockResolvedValue({
        id: "student-123",
        balance: new Decimal(50), // Wrong balance
        first_name: "Max",
        last_name: "Mustermann",
      });

      calculateStudentBalance.mockResolvedValue({
        calculatedBalance: new Decimal(100), // Correct balance
        invoiceTotal: new Decimal(200),
        paymentTotal: new Decimal(100),
        creditNoteTotal: new Decimal(0),
        topUpTotal: new Decimal(0),
        refundTotal: new Decimal(0),
        adjustmentTotal: new Decimal(0),
      });

      balancesMatch.mockReturnValue(false); // Mismatch!

      mockTx.financialDiscrepancy.create.mockResolvedValue({ id: "disc-1" });

      await expect(
        verifyBeforeTransaction("student", "student-123", mockTx)
      ).rejects.toThrow("reconciliation.balanceMismatch");

      // Should have logged discrepancy
      expect(mockTx.financialDiscrepancy.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entity_type: DiscrepancyEntityType.STUDENT,
          entity_id: "student-123",
          discrepancy_type: DiscrepancyType.BALANCE_MISMATCH,
          status: "PENDING",
        }),
      });
    });

    it("should throw NotFoundError when entity does not exist", async () => {
      mockTx.student.findUnique.mockResolvedValue(null);

      await expect(
        verifyBeforeTransaction("student", "invalid-id", mockTx)
      ).rejects.toThrow();
    });

    it("should verify benefactor balances", async () => {
      mockTx.benefactor.findUnique.mockResolvedValue({
        id: "benefactor-456",
        balance: new Decimal(500),
        name: "Sponsor GmbH",
      });

      calculateBenefactorBalance.mockResolvedValue({
        calculatedBalance: new Decimal(500),
        invoiceTotal: new Decimal(1000),
        paymentTotal: new Decimal(500),
        creditNoteTotal: new Decimal(0),
        topUpTotal: new Decimal(0),
        refundTotal: new Decimal(0),
        adjustmentTotal: new Decimal(0),
      });

      balancesMatch.mockReturnValue(true);

      const result = await verifyBeforeTransaction("benefactor", "benefactor-456", mockTx);

      expect(result.verified).toBe(true);
      expect(calculateBenefactorBalance).toHaveBeenCalledWith("benefactor-456", mockTx);
    });
  });

  describe("verifyInvoiceBeforePayment", () => {
    it("should pass verification when invoice balance matches", async () => {
      mockTx.trainingInvoice.findUnique.mockResolvedValue({
        id: "inv-123",
        invoice_number: "RE-2025-00001",
        total_amount: new Decimal(500),
        amount_paid: new Decimal(200),
        balance_due: new Decimal(300),
      });

      mockTx.paymentAllocation.aggregate.mockResolvedValue({
        _sum: { amount: new Decimal(200) },
      });

      balancesMatch.mockReturnValue(true);

      const result = await verifyInvoiceBeforePayment("inv-123", mockTx);

      expect(result).toBe(true);
    });

    it("should throw ConflictError when invoice balance mismatch detected", async () => {
      mockTx.trainingInvoice.findUnique.mockResolvedValue({
        id: "inv-123",
        invoice_number: "RE-2025-00001",
        total_amount: new Decimal(500),
        amount_paid: new Decimal(200),
        balance_due: new Decimal(250), // Wrong! Should be 300
      });

      mockTx.paymentAllocation.aggregate.mockResolvedValue({
        _sum: { amount: new Decimal(200) },
      });

      balancesMatch.mockReturnValue(false);

      mockTx.financialDiscrepancy.create.mockResolvedValue({ id: "disc-1" });

      await expect(verifyInvoiceBeforePayment("inv-123", mockTx)).rejects.toThrow(
        "reconciliation.invoiceBalanceMismatch"
      );

      expect(mockTx.financialDiscrepancy.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entity_type: DiscrepancyEntityType.INVOICE,
          discrepancy_type: DiscrepancyType.INVOICE_BALANCE_MISMATCH,
        }),
      });
    });

    it("should throw NotFoundError when invoice does not exist", async () => {
      mockTx.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(verifyInvoiceBeforePayment("invalid-id", mockTx)).rejects.toThrow();
    });
  });

  describe("checkBalanceWithoutBlocking", () => {
    it("should return verification result without throwing on mismatch", async () => {
      prisma.student.findUnique.mockResolvedValue({
        balance: new Decimal(50),
      });

      calculateStudentBalance.mockResolvedValue({
        calculatedBalance: new Decimal(100),
        invoiceTotal: new Decimal(200),
        paymentTotal: new Decimal(100),
        creditNoteTotal: new Decimal(0),
        topUpTotal: new Decimal(0),
        refundTotal: new Decimal(0),
        adjustmentTotal: new Decimal(0),
      });

      balancesMatch.mockReturnValue(false);

      const result = await checkBalanceWithoutBlocking("student", "student-123");

      expect(result.verified).toBe(false);
      expect(result.hasDiscrepancy).toBe(true);
      expect(result.storedBalance?.toNumber()).toBe(50);
      expect(result.balance.toNumber()).toBe(100);
    });

    it("should return verified=true when balances match", async () => {
      prisma.student.findUnique.mockResolvedValue({
        balance: new Decimal(100),
      });

      calculateStudentBalance.mockResolvedValue({
        calculatedBalance: new Decimal(100),
        invoiceTotal: new Decimal(200),
        paymentTotal: new Decimal(100),
        creditNoteTotal: new Decimal(0),
        topUpTotal: new Decimal(0),
        refundTotal: new Decimal(0),
        adjustmentTotal: new Decimal(0),
      });

      balancesMatch.mockReturnValue(true);

      const result = await checkBalanceWithoutBlocking("student", "student-123");

      expect(result.verified).toBe(true);
      expect(result.hasDiscrepancy).toBe(false);
    });

    it("should return hasDiscrepancy=true when entity not found", async () => {
      prisma.student.findUnique.mockResolvedValue(null);

      const result = await checkBalanceWithoutBlocking("student", "invalid-id");

      expect(result.verified).toBe(false);
      expect(result.hasDiscrepancy).toBe(true);
      expect(result.balance.toNumber()).toBe(0);
    });
  });
});
