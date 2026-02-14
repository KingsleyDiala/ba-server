/**
 * Payment Collection Service Unit Tests
 *
 * Tests the payment collection wizard functionality:
 * - getPayerInfo - Get payer (student/benefactor) information
 * - getUnpaidInvoices - Get unpaid/partially paid invoices
 * - getAdvancePaymentPreview - Preview smart top-up allocation
 * - processPaymentCollection - Process the full payment wizard
 * - voidPayment - Void a completed payment
 * - getPaymentRecord - Get single payment with details
 * - listPaymentRecords - List payments with pagination
 * - getPaymentCollectionSettings - Get payment settings
 *
 * CRITICAL: Tests atomic transactions, FIFO allocation, and financial calculations
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import { InvoiceStatus, PaymentRecordStatus } from "@prisma/client";

// Mock transaction client
const mockTxClient = {
  student: {
    findUnique: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  benefactor: {
    findUnique: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  trainingInvoice: {
    findMany: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
  },
  paymentRecord: {
    findFirst: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
    count: jest.fn() as jest.Mock<any>,
  },
  paymentReceipt: {
    findFirst: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
  },
  paymentAllocation: {
    create: jest.fn() as jest.Mock<any>,
  },
  creditTransaction: {
    create: jest.fn() as jest.Mock<any>,
  },
  invoice_line_items: {
    create: jest.fn() as jest.Mock<any>,
  },
  ledgerEntry: {
    create: jest.fn() as jest.Mock<any>,
    findFirst: jest.fn() as jest.Mock<any>,
    aggregate: jest.fn() as jest.Mock<any>,
  },
};

// Mock Prisma client
const mockPrisma = {
  student: {
    findUnique: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  benefactor: {
    findUnique: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  trainingInvoice: {
    findMany: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  paymentRecord: {
    findFirst: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
    count: jest.fn() as jest.Mock<any>,
  },
  paymentReceipt: {
    findFirst: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
  },
  $transaction: jest.fn().mockImplementation(async (callback: any) => {
    return callback(mockTxClient);
  }),
};

// Mock company settings
const mockCompanySettings = {
  minimum_payment_amount: 1,
  minimum_overdue_payment_percent: 0,
  allow_advance_payments: true,
  auto_apply_credit_to_invoices: true,
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getCompanySettings: jest.fn().mockResolvedValue(mockCompanySettings),
}));

// Mock reconciliation functions
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/reconciliation/index.js", () => ({
  __esModule: true,
  verifyBeforeTransaction: jest.fn().mockResolvedValue(undefined),
  verifyInvoiceBeforePayment: jest.fn().mockResolvedValue(undefined),
  createLedgerEntry: jest.fn().mockResolvedValue({ id: "ledger-123" }),
  syncStudentFinancials: jest.fn().mockResolvedValue(undefined),
  syncBenefactorFinancials: jest.fn().mockResolvedValue(undefined),
}));

// Mock paymentService for invoice number generation
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/paymentService.js", () => ({
  __esModule: true,
  generateInvoiceNumber: jest.fn().mockResolvedValue({
    prefix: "RCP",
    year: new Date().getFullYear(),
    sequence: 1,
    formatted: `RCP-${new Date().getFullYear()}-00001`,
  }),
}));

// Mock logger
jest.unstable_mockModule("../../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Import service after mocking
const {
  getPayerInfo,
  getUnpaidInvoices,
  getAdvancePaymentPreview,
  processPaymentCollection,
  voidPayment,
  getPaymentRecord,
  listPaymentRecords,
  getPaymentCollectionSettings,
} = await import("../../../../../src/services/db/fahrschule/paymentCollectionService.js");

describe("PaymentCollectionService", () => {
  const studentId = "student-123";
  const benefactorId = "benefactor-123";
  const invoiceId = "invoice-123";
  const paymentId = "payment-123";
  const currentYear = new Date().getFullYear();

  const mockStudent = {
    id: studentId,
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@example.com",
    balance: new Decimal(100),
    to_pay: new Decimal(200),
    credit_limit: new Decimal(500),
    booking_restricted: false,
    restriction_reason: null,
  };

  const mockBenefactor = {
    id: benefactorId,
    name: "Firma GmbH",
    email: "firma@example.com",
    balance: new Decimal(500),
    to_pay: new Decimal(300),
    credit_limit: new Decimal(2000),
  };

  const mockInvoice = {
    id: invoiceId,
    invoice_number: 1,
    invoice_number_formatted: `INV-${currentYear}-00001`,
    student_id: studentId,
    benefactor_id: null,
    issue_date: new Date("2024-01-15"),
    due_date: new Date("2024-02-15"),
    total_amount: new Decimal(150),
    amount_paid: new Decimal(0),
    balance_due: new Decimal(150),
    status: InvoiceStatus.SENT,
    note: null,
  };

  const mockPaymentRecord = {
    id: paymentId,
    payment_number: `P-${currentYear}-00001`,
    payment_prefix: "P",
    payment_year: currentYear,
    payment_sequence: 1,
    student_id: studentId,
    benefactor_id: null,
    total_amount: new Decimal(150),
    credit_applied: new Decimal(0),
    overpayment_credited: new Decimal(0),
    payment_methods: [{ method: "CASH", amount: 150 }],
    calculation_data: null,
    recorded_by_id: "staff-123",
    notes: null,
    status: PaymentRecordStatus.COMPLETED,
    created_at: new Date(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset transaction client mocks
    Object.values(mockTxClient).forEach((model: any) => {
      Object.values(model).forEach((fn: any) => {
        if (typeof fn.mockReset === "function") {
          fn.mockReset();
        }
      });
    });
  });

  describe("getPayerInfo", () => {
    it("should return student payer info", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

      const result = await getPayerInfo("student", studentId);

      expect(result.id).toBe(studentId);
      expect(result.name).toBe("Max Mustermann");
      expect(result.email).toBe("max@example.com");
      expect(result.balance).toEqual(new Decimal(100));
      expect(result.availableCredit).toEqual(new Decimal(100)); // positive balance = available credit
      expect(result.toPayAmount).toEqual(new Decimal(200));
      expect(result.creditLimit).toEqual(new Decimal(500));
      expect(result.bookingRestricted).toBe(false);
    });

    it("should return zero available credit when balance is negative", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        balance: new Decimal(-50),
      });

      const result = await getPayerInfo("student", studentId);

      expect(result.balance).toEqual(new Decimal(-50));
      expect(result.availableCredit).toEqual(new Decimal(0)); // negative balance = no credit
    });

    it("should return benefactor payer info", async () => {
      mockPrisma.benefactor.findUnique.mockResolvedValue(mockBenefactor);

      const result = await getPayerInfo("benefactor", benefactorId);

      expect(result.id).toBe(benefactorId);
      expect(result.name).toBe("Firma GmbH");
      expect(result.balance).toEqual(new Decimal(500));
      expect(result.availableCredit).toEqual(new Decimal(500));
      expect(result.creditLimit).toEqual(new Decimal(2000));
      expect(result.bookingRestricted).toBe(false); // benefactors don't have booking restrictions
    });

    it("should throw NotFoundError when student not found", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(getPayerInfo("student", "nonexistent")).rejects.toThrow();
    });

    it("should throw NotFoundError when benefactor not found", async () => {
      mockPrisma.benefactor.findUnique.mockResolvedValue(null);

      await expect(getPayerInfo("benefactor", "nonexistent")).rejects.toThrow();
    });

    it("should include booking restriction info for students", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        booking_restricted: true,
        restriction_reason: "Overdue payments",
      });

      const result = await getPayerInfo("student", studentId);

      expect(result.bookingRestricted).toBe(true);
      expect(result.restrictionReason).toBe("Overdue payments");
    });
  });

  describe("getUnpaidInvoices", () => {
    it("should return unpaid student invoices", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([mockInvoice]);

      const result = await getUnpaidInvoices("student", studentId);

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe(invoiceId);
      expect(result[0].invoiceNumberFormatted).toBe(`INV-${currentYear}-00001`);
      expect(result[0].balanceDue).toEqual(new Decimal(150));
      expect(result[0].status).toBe(InvoiceStatus.SENT);
      expect(mockPrisma.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            student_id: studentId,
            benefactor_id: null, // Only student-paid invoices
          }),
        })
      );
    });

    it("should return unpaid benefactor invoices", async () => {
      const benefactorInvoice = {
        ...mockInvoice,
        student_id: studentId, // Can still have student
        benefactor_id: benefactorId, // But benefactor is payer
      };
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([benefactorInvoice]);

      const result = await getUnpaidInvoices("benefactor", benefactorId);

      expect(result).toHaveLength(1);
      expect(mockPrisma.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            benefactor_id: benefactorId,
          }),
        })
      );
    });

    it("should mark overdue invoices correctly", async () => {
      const overdueInvoice = {
        ...mockInvoice,
        due_date: new Date("2020-01-01"), // Past due date
      };
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([overdueInvoice]);

      const result = await getUnpaidInvoices("student", studentId);

      expect(result[0].isOverdue).toBe(true);
    });

    it("should return empty array when no unpaid invoices", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);

      const result = await getUnpaidInvoices("student", studentId);

      expect(result).toEqual([]);
    });

    it("should filter only SENT and OVERDUE statuses", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);

      await getUnpaidInvoices("student", studentId);

      expect(mockPrisma.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: { in: [InvoiceStatus.SENT, InvoiceStatus.OVERDUE] },
            balance_due: { gt: 0 },
          }),
        })
      );
    });
  });

  describe("getAdvancePaymentPreview", () => {
    it("should preview payment with no open invoices", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);

      const result = await getAdvancePaymentPreview("student", studentId, 200);

      expect(result.paymentAmount).toEqual(new Decimal(200));
      expect(result.hasOpenInvoices).toBe(false);
      expect(result.invoicesToFullyPay).toHaveLength(0);
      expect(result.remainingCredit).toEqual(new Decimal(200)); // All becomes credit
      expect(result.remainingDebt).toEqual(new Decimal(0));
    });

    it("should preview FIFO allocation to multiple invoices", async () => {
      const invoices = [
        { ...mockInvoice, id: "inv-1", balance_due: new Decimal(100), due_date: new Date("2024-01-15") },
        { ...mockInvoice, id: "inv-2", balance_due: new Decimal(150), due_date: new Date("2024-02-15") },
      ];
      mockPrisma.trainingInvoice.findMany.mockResolvedValue(invoices);

      const result = await getAdvancePaymentPreview("student", studentId, 200);

      expect(result.hasOpenInvoices).toBe(true);
      expect(result.totalOutstanding).toEqual(new Decimal(250));
      expect(result.invoicesToFullyPay).toHaveLength(1); // First invoice fully paid
      expect(result.invoicesToFullyPay[0].balanceDue).toEqual(new Decimal(100));
      expect(result.invoiceToPartiallyPay).toBeDefined(); // Second invoice partially paid
      expect(result.invoiceToPartiallyPay?.amountToPay).toEqual(new Decimal(100));
      expect(result.invoiceToPartiallyPay?.remainingAfterPayment).toEqual(new Decimal(50));
      expect(result.remainingCredit).toEqual(new Decimal(0));
      expect(result.remainingDebt).toEqual(new Decimal(50));
    });

    it("should handle payment exceeding all invoices", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([
        { ...mockInvoice, balance_due: new Decimal(50) },
      ]);

      const result = await getAdvancePaymentPreview("student", studentId, 200);

      expect(result.invoicesToFullyPay).toHaveLength(1);
      expect(result.invoiceToPartiallyPay).toBeUndefined();
      expect(result.remainingCredit).toEqual(new Decimal(150)); // Excess becomes credit
      expect(result.remainingDebt).toEqual(new Decimal(0));
    });

    it("should handle exact payment matching invoices", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([
        { ...mockInvoice, balance_due: new Decimal(100) },
        { ...mockInvoice, id: "inv-2", balance_due: new Decimal(100), due_date: new Date("2024-02-15") },
      ]);

      const result = await getAdvancePaymentPreview("student", studentId, 200);

      expect(result.invoicesToFullyPay).toHaveLength(2);
      expect(result.invoiceToPartiallyPay).toBeUndefined();
      expect(result.remainingCredit).toEqual(new Decimal(0));
      expect(result.remainingDebt).toEqual(new Decimal(0));
    });
  });

  describe("getPaymentCollectionSettings", () => {
    it("should return payment collection settings", async () => {
      const result = await getPaymentCollectionSettings();

      expect(result.minimumPaymentAmount).toEqual(new Decimal(1));
      expect(result.minimumOverduePaymentPercent).toBe(0);
      expect(result.allowAdvancePayments).toBe(true);
      expect(result.autoApplyCreditToInvoices).toBe(true);
    });
  });

  describe("processPaymentCollection", () => {
    const validInput = {
      payerType: "student" as const,
      payerId: studentId,
      invoiceIds: [invoiceId],
      applyCredit: false,
      paymentMethods: [{ method: "CASH" as const, amount: 150 }],
      isAdvancePayment: false,
      recordedById: "staff-123",
    };

    beforeEach(() => {
      // Setup default mocks for processPaymentCollection
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.paymentRecord.findFirst.mockResolvedValue(null);
      mockTxClient.paymentReceipt.findFirst.mockResolvedValue(null);
      mockTxClient.trainingInvoice.findMany.mockResolvedValue([mockInvoice]);
      mockTxClient.paymentRecord.create.mockResolvedValue({
        ...mockPaymentRecord,
        total_amount: new Decimal(150),
        credit_applied: new Decimal(0),
        overpayment_credited: new Decimal(0),
      });
      mockTxClient.paymentReceipt.create.mockResolvedValue({
        id: "receipt-123",
        receipt_number: `QU-${currentYear}-00001`,
      });
      mockTxClient.paymentAllocation.create.mockResolvedValue({ id: "allocation-123" });
      mockTxClient.trainingInvoice.update.mockResolvedValue({
        ...mockInvoice,
        status: InvoiceStatus.PAID,
      });
    });

    it("should process a simple invoice payment", async () => {
      const result = await processPaymentCollection(validInput);

      expect(result.paymentRecord.totalAmount).toEqual(new Decimal(150));
      expect(result.paymentRecord.creditApplied).toEqual(new Decimal(0));
      expect(result.allocations).toHaveLength(1);
      expect(result.allocations[0].newStatus).toBe(InvoiceStatus.PAID);
      expect(result.receipt).toBeDefined();
      expect(mockTxClient.paymentRecord.create).toHaveBeenCalled();
      expect(mockTxClient.paymentReceipt.create).toHaveBeenCalled();
    });

    it("should apply credit to payment", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        balance: new Decimal(50), // Has 50 credit
      });
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([mockInvoice]);
      // Mock the payment record to return the correct credit_applied value
      mockTxClient.paymentRecord.create.mockResolvedValue({
        ...mockPaymentRecord,
        total_amount: new Decimal(100),
        credit_applied: new Decimal(50),
        overpayment_credited: new Decimal(0),
      });

      const result = await processPaymentCollection({
        ...validInput,
        applyCredit: true,
        paymentMethods: [{ method: "CASH", amount: 100 }], // Only pay 100 in cash
      });

      expect(result.paymentRecord.creditApplied).toEqual(new Decimal(50));
      expect(mockTxClient.creditTransaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: "DEDUCTION",
            amount: new Decimal(-50), // Negative for deduction
          }),
        })
      );
    });

    it("should handle overpayment credited to balance", async () => {
      mockTxClient.trainingInvoice.findMany.mockResolvedValue([
        { ...mockInvoice, balance_due: new Decimal(100) }, // Only 100 due
      ]);
      mockTxClient.paymentRecord.create.mockResolvedValue({
        ...mockPaymentRecord,
        total_amount: new Decimal(150),
        overpayment_credited: new Decimal(50),
      });
      mockTxClient.trainingInvoice.create.mockResolvedValue({
        id: "receipt-invoice-123",
      });

      const result = await processPaymentCollection({
        ...validInput,
        paymentMethods: [{ method: "CASH", amount: 150 }], // Pay 150, only 100 due
      });

      expect(result.paymentRecord.overpaymentCredited).toEqual(new Decimal(50));
      // Should create TOP_UP transaction for overpayment
      expect(mockTxClient.creditTransaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: "TOP_UP",
            amount: new Decimal(50),
          }),
        })
      );
    });

    it("should process advance payment (pure top-up)", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]); // No open invoices
      mockTxClient.trainingInvoice.findMany.mockResolvedValue([]);
      mockTxClient.paymentRecord.create.mockResolvedValue({
        ...mockPaymentRecord,
        total_amount: new Decimal(200),
        overpayment_credited: new Decimal(200),
      });
      mockTxClient.trainingInvoice.create.mockResolvedValue({
        id: "receipt-invoice-123",
      });

      const result = await processPaymentCollection({
        ...validInput,
        invoiceIds: [],
        isAdvancePayment: true,
        advancePaymentAmount: 200,
        paymentMethods: [{ method: "CASH", amount: 200 }],
      });

      expect(result.paymentRecord.overpaymentCredited).toEqual(new Decimal(200));
      expect(result.allocations).toHaveLength(0);
      expect(result.isSmartTopUp).toBe(false);
    });

    it("should process smart top-up with auto invoice allocation", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([mockInvoice]); // Has open invoices
      mockTxClient.trainingInvoice.findMany.mockResolvedValue([mockInvoice]);
      mockTxClient.paymentRecord.create.mockResolvedValue({
        ...mockPaymentRecord,
        total_amount: new Decimal(200),
        overpayment_credited: new Decimal(50), // 200 - 150 = 50 overpayment
      });
      mockTxClient.trainingInvoice.create.mockResolvedValue({
        id: "receipt-invoice-123",
      });

      const result = await processPaymentCollection({
        ...validInput,
        invoiceIds: [],
        isAdvancePayment: true,
        advancePaymentAmount: 200,
        paymentMethods: [{ method: "CASH", amount: 200 }],
      });

      expect(result.isSmartTopUp).toBe(true);
      expect(result.allocations).toHaveLength(1); // Auto-allocated to invoice
    });

    it("should reject payment below minimum amount", async () => {
      await expect(
        processPaymentCollection({
          ...validInput,
          paymentMethods: [{ method: "CASH", amount: 0.5 }], // Below minimum of 1
        })
      ).rejects.toThrow();
    });

    it("should reject advance payment when not allowed", async () => {
      const { getCompanySettings } = await import(
        "../../../../../src/services/db/fahrschule/companySettings.js"
      );
      (getCompanySettings as jest.Mock<any>).mockResolvedValueOnce({
        ...mockCompanySettings,
        allow_advance_payments: false,
      });

      await expect(
        processPaymentCollection({
          ...validInput,
          isAdvancePayment: true,
          advancePaymentAmount: 200,
        })
      ).rejects.toThrow();
    });

    it("should handle multiple payment methods", async () => {
      const result = await processPaymentCollection({
        ...validInput,
        paymentMethods: [
          { method: "CASH", amount: 100 },
          { method: "CARD", amount: 50 },
        ],
      });

      expect(result.paymentRecord.totalAmount).toEqual(new Decimal(150));
    });

    it("should create payment allocations for multiple invoices", async () => {
      const invoices = [
        { ...mockInvoice, id: "inv-1", balance_due: new Decimal(100) },
        { ...mockInvoice, id: "inv-2", balance_due: new Decimal(100) },
      ];
      mockTxClient.trainingInvoice.findMany.mockResolvedValue(invoices);

      const result = await processPaymentCollection({
        ...validInput,
        invoiceIds: ["inv-1", "inv-2"],
        paymentMethods: [{ method: "CASH", amount: 200 }],
      });

      expect(result.allocations).toHaveLength(2);
      expect(mockTxClient.paymentAllocation.create).toHaveBeenCalledTimes(2);
    });

    it("should handle partial payment to invoice", async () => {
      mockTxClient.trainingInvoice.findMany.mockResolvedValue([
        { ...mockInvoice, balance_due: new Decimal(200) },
      ]);

      const result = await processPaymentCollection({
        ...validInput,
        paymentMethods: [{ method: "CASH", amount: 100 }], // Only pay 100 of 200
      });

      expect(result.allocations[0].amountAllocated).toEqual(new Decimal(100));
      expect(result.allocations[0].newStatus).toBe(InvoiceStatus.SENT); // Not fully paid
    });
  });

  describe("voidPayment", () => {
    beforeEach(() => {
      mockPrisma.paymentRecord.findUnique.mockResolvedValue({
        ...mockPaymentRecord,
        allocations: [
          {
            id: "alloc-1",
            invoice_id: invoiceId,
            amount: new Decimal(150),
            invoice: mockInvoice,
          },
        ],
      });
      mockTxClient.trainingInvoice.update.mockResolvedValue(mockInvoice);
      mockTxClient.creditTransaction.create.mockResolvedValue({ id: "tx-123" });
      mockTxClient.paymentRecord.update.mockResolvedValue({
        ...mockPaymentRecord,
        status: PaymentRecordStatus.VOIDED,
      });
      mockTxClient.ledgerEntry.findFirst.mockResolvedValue(null);
      mockTxClient.ledgerEntry.aggregate.mockResolvedValue({
        _sum: { debit: new Decimal(0), credit: new Decimal(0) },
      });
    });

    it("should void a completed payment", async () => {
      await voidPayment(paymentId, "Customer request", "staff-123");

      expect(mockTxClient.paymentRecord.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: paymentId },
          data: expect.objectContaining({
            status: PaymentRecordStatus.VOIDED,
            void_reason: "Customer request",
          }),
        })
      );
    });

    it("should reverse invoice allocations", async () => {
      await voidPayment(paymentId, "Customer request", "staff-123");

      expect(mockTxClient.trainingInvoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: invoiceId },
          data: expect.objectContaining({
            amount_paid: { decrement: 150 },
            balance_due: { increment: 150 },
            status: InvoiceStatus.SENT,
            paid_at: null,
          }),
        })
      );
    });

    it("should create reversal transaction", async () => {
      await voidPayment(paymentId, "Customer request", "staff-123");

      expect(mockTxClient.creditTransaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: "ADJUSTMENT",
            amount: new Decimal(-150), // Negated
            description: expect.stringContaining("Stornierung"),
          }),
        })
      );
    });

    it("should throw NotFoundError when payment not found", async () => {
      mockPrisma.paymentRecord.findUnique.mockResolvedValue(null);

      await expect(voidPayment("nonexistent", "Reason", "staff-123")).rejects.toThrow();
    });

    it("should throw error when payment already voided", async () => {
      mockPrisma.paymentRecord.findUnique.mockResolvedValue({
        ...mockPaymentRecord,
        status: PaymentRecordStatus.VOIDED,
        allocations: [],
      });

      await expect(voidPayment(paymentId, "Reason", "staff-123")).rejects.toThrow();
    });
  });

  describe("getPaymentRecord", () => {
    it("should return payment record with details", async () => {
      mockPrisma.paymentRecord.findUnique.mockResolvedValue({
        ...mockPaymentRecord,
        student: mockStudent,
        benefactor: null,
        recorded_by: { id: "staff-123", email: "staff@example.com" },
        allocations: [
          {
            invoice: {
              id: invoiceId,
              invoice_number_formatted: `INV-${currentYear}-00001`,
              total_amount: new Decimal(150),
              status: InvoiceStatus.PAID,
            },
          },
        ],
        receipt: { receipt_number: `QU-${currentYear}-00001` },
      });

      const result = await getPaymentRecord(paymentId);

      expect(result.id).toBe(paymentId);
      expect(result.payment_number).toBe(`P-${currentYear}-00001`);
      expect(result.student).toBeDefined();
      expect(result.allocations).toHaveLength(1);
      expect(result.receipt).toBeDefined();
    });

    it("should throw NotFoundError when payment not found", async () => {
      mockPrisma.paymentRecord.findUnique.mockResolvedValue(null);

      await expect(getPaymentRecord("nonexistent")).rejects.toThrow();
    });
  });

  describe("listPaymentRecords", () => {
    it("should return paginated payment records", async () => {
      mockPrisma.paymentRecord.findMany.mockResolvedValue([mockPaymentRecord]);
      mockPrisma.paymentRecord.count.mockResolvedValue(1);

      const result = await listPaymentRecords({ page: 1, pageSize: 20 });

      expect(result.data).toHaveLength(1);
      expect(result.pagination.page).toBe(1);
      expect(result.pagination.total).toBe(1);
      expect(result.pagination.totalPages).toBe(1);
    });

    it("should filter by payer type and ID", async () => {
      mockPrisma.paymentRecord.findMany.mockResolvedValue([]);
      mockPrisma.paymentRecord.count.mockResolvedValue(0);

      await listPaymentRecords({ payerType: "student", payerId: studentId });

      expect(mockPrisma.paymentRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            student_id: studentId,
          }),
        })
      );
    });

    it("should filter by status", async () => {
      mockPrisma.paymentRecord.findMany.mockResolvedValue([]);
      mockPrisma.paymentRecord.count.mockResolvedValue(0);

      await listPaymentRecords({ status: PaymentRecordStatus.COMPLETED });

      expect(mockPrisma.paymentRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: PaymentRecordStatus.COMPLETED,
          }),
        })
      );
    });

    it("should filter by date range with startDate only", async () => {
      mockPrisma.paymentRecord.findMany.mockResolvedValue([]);
      mockPrisma.paymentRecord.count.mockResolvedValue(0);
      const startDate = new Date("2024-01-01");

      await listPaymentRecords({ startDate });

      expect(mockPrisma.paymentRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            created_at: { gte: startDate },
          }),
        })
      );
    });

    it("should filter by date range with endDate only", async () => {
      mockPrisma.paymentRecord.findMany.mockResolvedValue([]);
      mockPrisma.paymentRecord.count.mockResolvedValue(0);
      const endDate = new Date("2024-12-31");

      await listPaymentRecords({ endDate });

      expect(mockPrisma.paymentRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            created_at: { lte: endDate },
          }),
        })
      );
    });

    it("should handle empty results", async () => {
      mockPrisma.paymentRecord.findMany.mockResolvedValue([]);
      mockPrisma.paymentRecord.count.mockResolvedValue(0);

      const result = await listPaymentRecords();

      expect(result.data).toEqual([]);
      expect(result.pagination.total).toBe(0);
    });
  });

  describe("Decimal Precision", () => {
    it("should handle precise decimal amounts in payment", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.paymentRecord.findFirst.mockResolvedValue(null);
      mockTxClient.paymentReceipt.findFirst.mockResolvedValue(null);
      mockTxClient.trainingInvoice.findMany.mockResolvedValue([
        { ...mockInvoice, balance_due: new Decimal("99.99") },
      ]);
      mockTxClient.paymentRecord.create.mockResolvedValue({
        ...mockPaymentRecord,
        total_amount: new Decimal("99.99"),
      });
      mockTxClient.paymentReceipt.create.mockResolvedValue({
        id: "receipt-123",
        receipt_number: `QU-${currentYear}-00001`,
      });

      const result = await processPaymentCollection({
        payerType: "student",
        payerId: studentId,
        invoiceIds: [invoiceId],
        applyCredit: false,
        paymentMethods: [{ method: "CASH", amount: 99.99 }],
        isAdvancePayment: false,
        recordedById: "staff-123",
      });

      expect(result.paymentRecord.totalAmount.toString()).toBe("99.99");
    });

    it("should handle credit application with precise amounts", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        balance: new Decimal("33.33"),
      });
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([
        { ...mockInvoice, balance_due: new Decimal("100.00") },
      ]);
      mockTxClient.paymentRecord.findFirst.mockResolvedValue(null);
      mockTxClient.paymentReceipt.findFirst.mockResolvedValue(null);
      mockTxClient.trainingInvoice.findMany.mockResolvedValue([
        { ...mockInvoice, balance_due: new Decimal("100.00") },
      ]);
      mockTxClient.paymentRecord.create.mockResolvedValue({
        ...mockPaymentRecord,
        total_amount: new Decimal("66.67"),
        credit_applied: new Decimal("33.33"),
      });
      mockTxClient.paymentReceipt.create.mockResolvedValue({
        id: "receipt-123",
        receipt_number: `QU-${currentYear}-00001`,
      });

      const result = await processPaymentCollection({
        payerType: "student",
        payerId: studentId,
        invoiceIds: [invoiceId],
        applyCredit: true,
        paymentMethods: [{ method: "CASH", amount: 66.67 }],
        isAdvancePayment: false,
        recordedById: "staff-123",
      });

      expect(result.paymentRecord.creditApplied.toString()).toBe("33.33");
    });
  });

  describe("Edge Cases", () => {
    it("should handle benefactor payments", async () => {
      mockPrisma.benefactor.findUnique.mockResolvedValue(mockBenefactor);
      mockTxClient.paymentRecord.findFirst.mockResolvedValue(null);
      mockTxClient.paymentReceipt.findFirst.mockResolvedValue(null);
      mockTxClient.trainingInvoice.findMany.mockResolvedValue([
        { ...mockInvoice, benefactor_id: benefactorId, student_id: null },
      ]);
      mockTxClient.paymentRecord.create.mockResolvedValue({
        ...mockPaymentRecord,
        student_id: null,
        benefactor_id: benefactorId,
      });
      mockTxClient.paymentReceipt.create.mockResolvedValue({
        id: "receipt-123",
        receipt_number: `QU-${currentYear}-00001`,
      });

      const result = await processPaymentCollection({
        payerType: "benefactor",
        payerId: benefactorId,
        invoiceIds: [invoiceId],
        applyCredit: false,
        paymentMethods: [{ method: "BANK_TRANSFER", amount: 150 }],
        isAdvancePayment: false,
        recordedById: "staff-123",
      });

      expect(result.paymentRecord).toBeDefined();
      expect(mockTxClient.paymentRecord.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            benefactor_id: benefactorId,
            student_id: null,
          }),
        })
      );
    });

    it("should handle payment with calculation data (cash drawer)", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.paymentRecord.findFirst.mockResolvedValue(null);
      mockTxClient.paymentReceipt.findFirst.mockResolvedValue(null);
      mockTxClient.trainingInvoice.findMany.mockResolvedValue([mockInvoice]);
      mockTxClient.paymentRecord.create.mockResolvedValue({
        ...mockPaymentRecord,
        calculation_data: {
          amountGiven: 200,
          changeDue: 50,
          denominationBreakdown: { "50": 1 },
        },
      });
      mockTxClient.paymentReceipt.create.mockResolvedValue({
        id: "receipt-123",
        receipt_number: `QU-${currentYear}-00001`,
      });

      const result = await processPaymentCollection({
        payerType: "student",
        payerId: studentId,
        invoiceIds: [invoiceId],
        applyCredit: false,
        paymentMethods: [{ method: "CASH", amount: 150 }],
        calculationData: {
          amountGiven: 200,
          changeDue: 50,
          denominationBreakdown: { "50": 1 },
        },
        isAdvancePayment: false,
        recordedById: "staff-123",
      });

      expect(result.paymentRecord).toBeDefined();
      expect(mockTxClient.paymentRecord.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            calculation_data: expect.objectContaining({
              amountGiven: 200,
              changeDue: 50,
            }),
          }),
        })
      );
    });

    it("should handle empty invoice list for pure top-up", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        balance: new Decimal(0),
      });
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);
      mockTxClient.paymentRecord.findFirst.mockResolvedValue(null);
      mockTxClient.paymentReceipt.findFirst.mockResolvedValue(null);
      mockTxClient.trainingInvoice.findMany.mockResolvedValue([]);
      mockTxClient.paymentRecord.create.mockResolvedValue({
        ...mockPaymentRecord,
        total_amount: new Decimal(100),
        overpayment_credited: new Decimal(100),
      });
      mockTxClient.trainingInvoice.create.mockResolvedValue({
        id: "receipt-invoice-123",
      });
      mockTxClient.paymentReceipt.create.mockResolvedValue({
        id: "receipt-123",
        receipt_number: `QU-${currentYear}-00001`,
      });

      const result = await processPaymentCollection({
        payerType: "student",
        payerId: studentId,
        invoiceIds: [],
        applyCredit: false,
        paymentMethods: [{ method: "CASH", amount: 100 }],
        isAdvancePayment: true,
        advancePaymentAmount: 100,
        recordedById: "staff-123",
      });

      expect(result.allocations).toHaveLength(0);
      expect(result.paymentRecord.overpaymentCredited).toEqual(new Decimal(100));
    });
  });
});
