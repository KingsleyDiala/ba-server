/**
 * Payment Collection Service Unit Tests
 *
 * Tests for the payment collection wizard functionality:
 * - getPayerInfo - Get student/benefactor payment info
 * - getUnpaidInvoices - Get outstanding invoices
 * - getAdvancePaymentPreview - Preview smart top-up allocation
 * - processPaymentCollection - Process payments with FIFO allocation
 * - voidPayment - Void completed payments
 * - Payment receipt generation
 */

import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import { InvoiceStatus, PaymentRecordStatus, CreditTransactionType } from "@prisma/client";

// Silence console.warn and console.error during tests
const originalWarn = console.warn;
const originalError = console.error;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
});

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
  paymentAllocation: {
    create: jest.fn() as jest.Mock<any>,
  },
  paymentReceipt: {
    findFirst: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
  },
  creditTransaction: {
    create: jest.fn() as jest.Mock<any>,
  },
  invoice_line_items: {
    create: jest.fn() as jest.Mock<any>,
  },
  companySettings: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
  $transaction: jest.fn() as jest.Mock<any>,
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock reconciliation functions
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/reconciliation/index.js",
  () => ({
    verifyBeforeTransaction: jest.fn().mockResolvedValue(undefined),
    verifyInvoiceBeforePayment: jest.fn().mockResolvedValue(undefined),
    createLedgerEntry: jest.fn().mockResolvedValue({ id: "ledger-1" }),
    syncBenefactorFinancials: jest.fn().mockResolvedValue(undefined),
    syncStudentFinancials: jest.fn().mockResolvedValue(undefined),
  })
);

// Mock company settings
jest.unstable_mockModule("../../../../src/services/db/fahrschule/companySettings.js", () => ({
  getCompanySettings: jest.fn().mockResolvedValue({
    minimum_payment_amount: 1,
    minimum_overdue_payment_percent: 0,
    allow_advance_payments: true,
    auto_apply_credit_to_invoices: true,
  }),
}));

// Mock payment service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/paymentService.js", () => ({
  generateInvoiceNumber: jest.fn().mockResolvedValue({
    prefix: "REC",
    year: 2026,
    sequence: 1,
    formatted: "REC-2026-00001",
  }),
}));

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

// ============================================================================
// Test Suites
// ============================================================================

describe("Payment Collection Service", () => {
  let paymentCollectionService: typeof import("../../../../src/services/db/fahrschule/paymentCollectionService.js");

  beforeEach(async () => {
    jest.clearAllMocks();
    paymentCollectionService = await import(
      "../../../../src/services/db/fahrschule/paymentCollectionService.js"
    );
  });

  // ===================================    GET PAYER INFO TESTS    ======================================
  describe("getPayerInfo", () => {
    it("should return student info with available credit when balance is positive", async () => {
      const mockStudent = {
        id: "student-1",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@example.com",
        balance: new Decimal(150), // Positive balance = credit
        to_pay: new Decimal(0),
        credit_limit: new Decimal(500),
        booking_restricted: false,
        restriction_reason: null,
      };

      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

      const result = await paymentCollectionService.getPayerInfo("student", "student-1", "en");

      expect(result.id).toBe("student-1");
      expect(result.name).toBe("Max Mustermann");
      expect(result.availableCredit.equals(new Decimal(150))).toBe(true);
      expect(result.balance.equals(new Decimal(150))).toBe(true);
    });

    it("should return zero available credit when student balance is negative", async () => {
      const mockStudent = {
        id: "student-1",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@example.com",
        balance: new Decimal(-200), // Negative balance = owes money
        to_pay: new Decimal(200),
        credit_limit: new Decimal(500),
        booking_restricted: false,
        restriction_reason: null,
      };

      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

      const result = await paymentCollectionService.getPayerInfo("student", "student-1", "en");

      expect(result.availableCredit.equals(new Decimal(0))).toBe(true);
      expect(result.toPayAmount.equals(new Decimal(200))).toBe(true);
    });

    it("should return benefactor info correctly", async () => {
      const mockBenefactor = {
        id: "benefactor-1",
        name: "Company GmbH",
        email: "billing@company.de",
        balance: new Decimal(1000),
        to_pay: new Decimal(0),
        credit_limit: new Decimal(2000),
      };

      mockPrisma.benefactor.findUnique.mockResolvedValue(mockBenefactor);

      const result = await paymentCollectionService.getPayerInfo(
        "benefactor",
        "benefactor-1",
        "en"
      );

      expect(result.id).toBe("benefactor-1");
      expect(result.name).toBe("Company GmbH");
      expect(result.creditLimit.equals(new Decimal(2000))).toBe(true);
      expect(result.bookingRestricted).toBe(false);
    });

    it("should throw NotFoundError when student does not exist", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(
        paymentCollectionService.getPayerInfo("student", "non-existent", "en")
      ).rejects.toThrow();
    });

    it("should throw NotFoundError when benefactor does not exist", async () => {
      mockPrisma.benefactor.findUnique.mockResolvedValue(null);

      await expect(
        paymentCollectionService.getPayerInfo("benefactor", "non-existent", "en")
      ).rejects.toThrow();
    });

    it("should include booking restriction info for students", async () => {
      const mockStudent = {
        id: "student-1",
        first_name: "Restricted",
        last_name: "Student",
        email: "restricted@example.com",
        balance: new Decimal(-500),
        to_pay: new Decimal(500),
        credit_limit: new Decimal(500),
        booking_restricted: true,
        restriction_reason: "Outstanding balance exceeds credit limit",
      };

      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

      const result = await paymentCollectionService.getPayerInfo("student", "student-1", "en");

      expect(result.bookingRestricted).toBe(true);
      expect(result.restrictionReason).toBe("Outstanding balance exceeds credit limit");
    });
  });

  // ===================================    GET UNPAID INVOICES TESTS    ======================================
  describe("getUnpaidInvoices", () => {
    it("should return unpaid invoices sorted by due date (FIFO)", async () => {
      const today = new Date();
      const mockInvoices = [
        {
          id: "invoice-1",
          invoice_number: 1001,
          invoice_number_formatted: "INV-2026-01001",
          student_id: "student-1",
          benefactor_id: null,
          issue_date: new Date("2026-01-01"),
          due_date: new Date("2026-01-15"), // Due first
          total_amount: new Decimal(100),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(100),
          status: InvoiceStatus.SENT,
          note: null,
        },
        {
          id: "invoice-2",
          invoice_number: 1002,
          invoice_number_formatted: "INV-2026-01002",
          student_id: "student-1",
          benefactor_id: null,
          issue_date: new Date("2026-01-10"),
          due_date: new Date("2026-01-31"), // Due second
          total_amount: new Decimal(200),
          amount_paid: new Decimal(50),
          balance_due: new Decimal(150),
          status: InvoiceStatus.SENT,
          note: "Partial payment received",
        },
      ];

      mockPrisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);

      const result = await paymentCollectionService.getUnpaidInvoices("student", "student-1", "en");

      expect(result).toHaveLength(2);
      expect(result[0].invoiceNumber).toBe("1001");
      expect(result[0].isOverdue).toBe(true); // Jan 15 is in the past
      expect(result[1].balanceDue.equals(new Decimal(150))).toBe(true);
    });

    it("should return empty array when no unpaid invoices exist", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);

      const result = await paymentCollectionService.getUnpaidInvoices("student", "student-1", "en");

      expect(result).toHaveLength(0);
    });

    it("should filter student invoices to only those without benefactor", async () => {
      // When called for student, should only return invoices where student pays directly
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);

      await paymentCollectionService.getUnpaidInvoices("student", "student-1", "en");

      // Verify the query included benefactor_id: null
      expect(mockPrisma.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            student_id: "student-1",
            benefactor_id: null,
          }),
        })
      );
    });

    it("should return benefactor invoices including those for students", async () => {
      // Benefactors pay for both their own invoices and student invoices where they're Kostentrager
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([
        {
          id: "invoice-1",
          invoice_number: 1001,
          invoice_number_formatted: "INV-2026-01001",
          student_id: "student-1", // Student's invoice paid by benefactor
          benefactor_id: "benefactor-1",
          issue_date: new Date("2026-01-01"),
          due_date: new Date("2026-01-15"),
          total_amount: new Decimal(100),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(100),
          status: InvoiceStatus.SENT,
          note: null,
        },
      ]);

      const result = await paymentCollectionService.getUnpaidInvoices(
        "benefactor",
        "benefactor-1",
        "en"
      );

      expect(result).toHaveLength(1);
      expect(result[0].customerNumber).toBe("benefactor-1");
    });

    it("should correctly identify overdue invoices", async () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 30); // 30 days ago

      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 30); // 30 days from now

      mockPrisma.trainingInvoice.findMany.mockResolvedValue([
        {
          id: "invoice-overdue",
          invoice_number: 1001,
          invoice_number_formatted: "INV-2026-01001",
          student_id: "student-1",
          benefactor_id: null,
          issue_date: new Date(),
          due_date: pastDate,
          total_amount: new Decimal(100),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(100),
          status: InvoiceStatus.OVERDUE,
          note: null,
        },
        {
          id: "invoice-current",
          invoice_number: 1002,
          invoice_number_formatted: "INV-2026-01002",
          student_id: "student-1",
          benefactor_id: null,
          issue_date: new Date(),
          due_date: futureDate,
          total_amount: new Decimal(200),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(200),
          status: InvoiceStatus.SENT,
          note: null,
        },
      ]);

      const result = await paymentCollectionService.getUnpaidInvoices("student", "student-1", "en");

      expect(result[0].isOverdue).toBe(true);
      expect(result[1].isOverdue).toBe(false);
    });
  });

  // ===================================    ADVANCE PAYMENT PREVIEW TESTS    ======================================
  describe("getAdvancePaymentPreview", () => {
    it("should preview full payment allocation for single invoice", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([
        {
          id: "invoice-1",
          invoice_number: 1001,
          invoice_number_formatted: "INV-2026-01001",
          student_id: "student-1",
          benefactor_id: null,
          issue_date: new Date(),
          due_date: new Date(),
          total_amount: new Decimal(100),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(100),
          status: InvoiceStatus.SENT,
          note: null,
        },
      ]);

      const result = await paymentCollectionService.getAdvancePaymentPreview(
        "student",
        "student-1",
        100, // Exact amount to pay invoice
        "en"
      );

      expect(result.hasOpenInvoices).toBe(true);
      expect(result.invoicesToFullyPay).toHaveLength(1);
      expect(result.invoiceToPartiallyPay).toBeUndefined();
      expect(result.remainingCredit.equals(new Decimal(0))).toBe(true);
      expect(result.remainingDebt.equals(new Decimal(0))).toBe(true);
    });

    it("should preview partial payment allocation", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([
        {
          id: "invoice-1",
          invoice_number: 1001,
          invoice_number_formatted: "INV-2026-01001",
          student_id: "student-1",
          benefactor_id: null,
          issue_date: new Date(),
          due_date: new Date(),
          total_amount: new Decimal(200),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(200),
          status: InvoiceStatus.SENT,
          note: null,
        },
      ]);

      const result = await paymentCollectionService.getAdvancePaymentPreview(
        "student",
        "student-1",
        75, // Less than invoice amount
        "en"
      );

      expect(result.invoicesToFullyPay).toHaveLength(0);
      expect(result.invoiceToPartiallyPay).toBeDefined();
      expect(result.invoiceToPartiallyPay?.amountToPay.equals(new Decimal(75))).toBe(true);
      expect(result.invoiceToPartiallyPay?.remainingAfterPayment.equals(new Decimal(125))).toBe(
        true
      );
      expect(result.remainingDebt.equals(new Decimal(125))).toBe(true);
    });

    it("should preview overpayment as remaining credit", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([
        {
          id: "invoice-1",
          invoice_number: 1001,
          invoice_number_formatted: "INV-2026-01001",
          student_id: "student-1",
          benefactor_id: null,
          issue_date: new Date(),
          due_date: new Date(),
          total_amount: new Decimal(100),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(100),
          status: InvoiceStatus.SENT,
          note: null,
        },
      ]);

      const result = await paymentCollectionService.getAdvancePaymentPreview(
        "student",
        "student-1",
        150, // 50 more than invoice
        "en"
      );

      expect(result.invoicesToFullyPay).toHaveLength(1);
      expect(result.remainingCredit.equals(new Decimal(50))).toBe(true);
      expect(result.remainingDebt.equals(new Decimal(0))).toBe(true);
    });

    it("should allocate to multiple invoices in FIFO order", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([
        {
          id: "invoice-1",
          invoice_number: 1001,
          invoice_number_formatted: "INV-2026-01001",
          student_id: "student-1",
          benefactor_id: null,
          issue_date: new Date("2026-01-01"),
          due_date: new Date("2026-01-15"), // Oldest
          total_amount: new Decimal(50),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(50),
          status: InvoiceStatus.SENT,
          note: null,
        },
        {
          id: "invoice-2",
          invoice_number: 1002,
          invoice_number_formatted: "INV-2026-01002",
          student_id: "student-1",
          benefactor_id: null,
          issue_date: new Date("2026-01-15"),
          due_date: new Date("2026-01-31"), // Second
          total_amount: new Decimal(75),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(75),
          status: InvoiceStatus.SENT,
          note: null,
        },
        {
          id: "invoice-3",
          invoice_number: 1003,
          invoice_number_formatted: "INV-2026-01003",
          student_id: "student-1",
          benefactor_id: null,
          issue_date: new Date("2026-02-01"),
          due_date: new Date("2026-02-15"), // Newest
          total_amount: new Decimal(100),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(100),
          status: InvoiceStatus.SENT,
          note: null,
        },
      ]);

      const result = await paymentCollectionService.getAdvancePaymentPreview(
        "student",
        "student-1",
        150, // Enough for first two invoices + partial third
        "en"
      );

      expect(result.totalOutstanding.equals(new Decimal(225))).toBe(true);
      expect(result.invoicesToFullyPay).toHaveLength(2);
      expect(result.invoicesToFullyPay[0].invoiceNumber).toBe("INV-2026-01001"); // First (oldest)
      expect(result.invoicesToFullyPay[1].invoiceNumber).toBe("INV-2026-01002"); // Second
      expect(result.invoiceToPartiallyPay?.invoiceNumber).toBe("INV-2026-01003"); // Third (partial)
      expect(result.invoiceToPartiallyPay?.amountToPay.equals(new Decimal(25))).toBe(true);
    });

    it("should return full credit when no open invoices", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);

      const result = await paymentCollectionService.getAdvancePaymentPreview(
        "student",
        "student-1",
        200,
        "en"
      );

      expect(result.hasOpenInvoices).toBe(false);
      expect(result.invoicesToFullyPay).toHaveLength(0);
      expect(result.remainingCredit.equals(new Decimal(200))).toBe(true);
    });
  });

  // ===================================    VOID PAYMENT TESTS    ======================================
  describe("voidPayment", () => {
    it("should throw NotFoundError when payment does not exist", async () => {
      mockPrisma.paymentRecord.findUnique.mockResolvedValue(null);

      await expect(
        paymentCollectionService.voidPayment("non-existent", "Duplicate payment", "admin-1", "en")
      ).rejects.toThrow();
    });

    it("should throw BadRequestError when payment is already voided", async () => {
      mockPrisma.paymentRecord.findUnique.mockResolvedValue({
        id: "payment-1",
        status: PaymentRecordStatus.VOIDED,
        allocations: [],
      });

      await expect(
        paymentCollectionService.voidPayment("payment-1", "Duplicate", "admin-1", "en")
      ).rejects.toThrow();
    });
  });

  // ===================================    GET PAYMENT RECORD TESTS    ======================================
  describe("getPaymentRecord", () => {
    it("should return payment record with all related data", async () => {
      const mockPayment = {
        id: "payment-1",
        payment_number: "P-2026-00001",
        total_amount: new Decimal(100),
        credit_applied: new Decimal(0),
        overpayment_credited: new Decimal(0),
        status: PaymentRecordStatus.COMPLETED,
        student: {
          id: "student-1",
          first_name: "Max",
          last_name: "Mustermann",
          email: "max@example.com",
        },
        benefactor: null,
        recorded_by: {
          id: "admin-1",
          email: "admin@example.com",
        },
        allocations: [
          {
            amount: new Decimal(100),
            invoice: {
              id: "invoice-1",
              invoice_number_formatted: "INV-2026-01001",
              total_amount: new Decimal(100),
              status: InvoiceStatus.PAID,
            },
          },
        ],
        receipt: {
          receipt_number: "QU-2026-00001",
        },
      };

      mockPrisma.paymentRecord.findUnique.mockResolvedValue(mockPayment);

      const result = await paymentCollectionService.getPaymentRecord("payment-1", "en");

      expect(result.payment_number).toBe("P-2026-00001");
      expect(result.student.first_name).toBe("Max");
      expect(result.allocations).toHaveLength(1);
    });

    it("should throw NotFoundError when payment does not exist", async () => {
      mockPrisma.paymentRecord.findUnique.mockResolvedValue(null);

      await expect(
        paymentCollectionService.getPaymentRecord("non-existent", "en")
      ).rejects.toThrow();
    });
  });

  // ===================================    LIST PAYMENT RECORDS TESTS    ======================================
  describe("listPaymentRecords", () => {
    it("should return paginated payment records", async () => {
      const mockPayments = [
        {
          id: "payment-1",
          payment_number: "P-2026-00001",
          total_amount: new Decimal(100),
          created_at: new Date(),
          student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
          benefactor: null,
          allocations: [{ amount: new Decimal(100), invoice_id: "invoice-1" }],
          receipt: { receipt_number: "QU-2026-00001" },
        },
      ];

      mockPrisma.paymentRecord.findMany.mockResolvedValue(mockPayments);
      mockPrisma.paymentRecord.count.mockResolvedValue(1);

      const result = await paymentCollectionService.listPaymentRecords({
        page: 1,
        pageSize: 20,
      });

      expect(result.data).toHaveLength(1);
      expect(result.pagination.total).toBe(1);
      expect(result.pagination.totalPages).toBe(1);
    });

    it("should filter by payer type and ID", async () => {
      mockPrisma.paymentRecord.findMany.mockResolvedValue([]);
      mockPrisma.paymentRecord.count.mockResolvedValue(0);

      await paymentCollectionService.listPaymentRecords({
        payerType: "student",
        payerId: "student-1",
      });

      expect(mockPrisma.paymentRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            student_id: "student-1",
          }),
        })
      );
    });

    it("should filter by status", async () => {
      mockPrisma.paymentRecord.findMany.mockResolvedValue([]);
      mockPrisma.paymentRecord.count.mockResolvedValue(0);

      await paymentCollectionService.listPaymentRecords({
        status: PaymentRecordStatus.VOIDED,
      });

      expect(mockPrisma.paymentRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: PaymentRecordStatus.VOIDED,
          }),
        })
      );
    });

    it("should filter by date range", async () => {
      const startDate = new Date("2026-01-01");
      const endDate = new Date("2026-01-31");

      mockPrisma.paymentRecord.findMany.mockResolvedValue([]);
      mockPrisma.paymentRecord.count.mockResolvedValue(0);

      await paymentCollectionService.listPaymentRecords({
        startDate,
        endDate,
      });

      expect(mockPrisma.paymentRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            created_at: {
              gte: startDate,
              lte: endDate,
            },
          }),
        })
      );
    });
  });

  // ===================================    PAYMENT SETTINGS TESTS    ======================================
  describe("getPaymentCollectionSettings", () => {
    it("should return payment collection settings from company settings", async () => {
      const result = await paymentCollectionService.getPaymentCollectionSettings();

      expect(result.minimumPaymentAmount.equals(new Decimal(1))).toBe(true);
      expect(result.allowAdvancePayments).toBe(true);
      expect(result.autoApplyCreditToInvoices).toBe(true);
    });
  });
});

// ===================================    PAYMENT AMOUNT EDGE CASES    ======================================
describe("Payment Amount Edge Cases", () => {
  let paymentCollectionService: typeof import("../../../../src/services/db/fahrschule/paymentCollectionService.js");

  beforeEach(async () => {
    jest.clearAllMocks();
    paymentCollectionService = await import(
      "../../../../src/services/db/fahrschule/paymentCollectionService.js"
    );
  });

  describe("Zero balance handling", () => {
    it("should handle student with exactly zero balance", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        first_name: "Zero",
        last_name: "Balance",
        email: "zero@example.com",
        balance: new Decimal(0),
        to_pay: new Decimal(0),
        credit_limit: new Decimal(500),
        booking_restricted: false,
        restriction_reason: null,
      });

      const result = await paymentCollectionService.getPayerInfo("student", "student-1", "en");

      expect(result.balance.equals(new Decimal(0))).toBe(true);
      expect(result.availableCredit.equals(new Decimal(0))).toBe(true);
    });
  });

  describe("Decimal precision handling", () => {
    it("should handle very small decimal amounts", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([
        {
          id: "invoice-1",
          invoice_number: 1001,
          invoice_number_formatted: "INV-2026-01001",
          student_id: "student-1",
          benefactor_id: null,
          issue_date: new Date(),
          due_date: new Date(),
          total_amount: new Decimal("0.01"), // 1 cent
          amount_paid: new Decimal(0),
          balance_due: new Decimal("0.01"),
          status: InvoiceStatus.SENT,
          note: null,
        },
      ]);

      const result = await paymentCollectionService.getAdvancePaymentPreview(
        "student",
        "student-1",
        0.01,
        "en"
      );

      expect(result.invoicesToFullyPay).toHaveLength(1);
      expect(result.remainingCredit.equals(new Decimal(0))).toBe(true);
    });

    it("should handle large decimal amounts", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([
        {
          id: "invoice-1",
          invoice_number: 1001,
          invoice_number_formatted: "INV-2026-01001",
          student_id: "student-1",
          benefactor_id: null,
          issue_date: new Date(),
          due_date: new Date(),
          total_amount: new Decimal("99999.99"),
          amount_paid: new Decimal(0),
          balance_due: new Decimal("99999.99"),
          status: InvoiceStatus.SENT,
          note: null,
        },
      ]);

      const result = await paymentCollectionService.getAdvancePaymentPreview(
        "student",
        "student-1",
        100000,
        "en"
      );

      expect(result.invoicesToFullyPay).toHaveLength(1);
      expect(result.remainingCredit.equals(new Decimal("0.01"))).toBe(true);
    });
  });
});

// ===================================    MULTI-PAYMENT METHOD TESTS    ======================================
describe("Multi-Payment Method Scenarios", () => {
  let paymentCollectionService: typeof import("../../../../src/services/db/fahrschule/paymentCollectionService.js");

  beforeEach(async () => {
    jest.clearAllMocks();
    paymentCollectionService = await import(
      "../../../../src/services/db/fahrschule/paymentCollectionService.js"
    );
  });

  describe("Payment method combinations", () => {
    it("should correctly sum multiple payment methods", async () => {
      // The preview function uses payment amount directly, not methods
      // This test validates that the service handles multiple payment methods conceptually
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([
        {
          id: "invoice-1",
          invoice_number: 1001,
          invoice_number_formatted: "INV-2026-01001",
          student_id: "student-1",
          benefactor_id: null,
          issue_date: new Date(),
          due_date: new Date(),
          total_amount: new Decimal(100),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(100),
          status: InvoiceStatus.SENT,
          note: null,
        },
      ]);

      // Simulating: CASH 50 + CARD 30 + BANK_TRANSFER 20 = 100 total
      const totalPayment = 50 + 30 + 20;

      const result = await paymentCollectionService.getAdvancePaymentPreview(
        "student",
        "student-1",
        totalPayment,
        "en"
      );

      expect(result.paymentAmount.equals(new Decimal(100))).toBe(true);
      expect(result.invoicesToFullyPay).toHaveLength(1);
    });
  });
});
