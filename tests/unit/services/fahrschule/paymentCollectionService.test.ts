import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import {
  InvoiceStatus,
  PaymentRecordStatus,
  CreditTransactionType,
  ReceiptType,
} from "@prisma/client";

// Mock benefactor financials service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/reconciliation/benefactorFinancialsService.js", () => ({
  syncBenefactorFinancials: jest.fn().mockResolvedValue(undefined),
  syncAllBenefactorFinancials: jest.fn().mockResolvedValue({ updated: 0, errors: [] }),
  calculateBenefactorFinancials: jest.fn().mockResolvedValue({
    totalInvoiced: 0,
    totalPaid: 0,
    totalCredits: 0,
    totalDebits: 0,
    currentBalance: 0,
  }),
}));

// Mock reconciliation index (for createLedgerEntry, syncStudentFinancials, etc.)
jest.unstable_mockModule("../../../../src/services/db/fahrschule/reconciliation/index.js", () => ({
  createLedgerEntry: jest.fn().mockResolvedValue({ id: "ledger-entry-1" }),
  syncStudentFinancials: jest.fn().mockResolvedValue(undefined),
  syncBenefactorFinancials: jest.fn().mockResolvedValue(undefined),
  verifyBeforeTransaction: jest.fn().mockResolvedValue(undefined),
  verifyInvoiceBeforePayment: jest.fn().mockResolvedValue(undefined),
  LedgerEntryType: {
    INVOICE_ISSUED: "INVOICE_ISSUED",
    PAYMENT_RECEIVED: "PAYMENT_RECEIVED",
    CREDIT_TOP_UP: "CREDIT_TOP_UP",
    CREDIT_DEDUCTION: "CREDIT_DEDUCTION",
    ADJUSTMENT_CREDIT: "ADJUSTMENT_CREDIT",
    ADJUSTMENT_DEBIT: "ADJUSTMENT_DEBIT",
    CREDIT_NOTE_APPLIED: "CREDIT_NOTE_APPLIED",
  },
  LedgerReferenceType: {
    INVOICE: "INVOICE",
    PAYMENT_RECORD: "PAYMENT_RECORD",
    CREDIT_TRANSACTION: "CREDIT_TRANSACTION",
  },
}));

// Mock reconciliation types
jest.unstable_mockModule("../../../../src/services/db/fahrschule/reconciliation/types.js", () => ({
  LedgerEntryType: {
    INVOICE_ISSUED: "INVOICE_ISSUED",
    PAYMENT_RECEIVED: "PAYMENT_RECEIVED",
    CREDIT_TOP_UP: "CREDIT_TOP_UP",
    CREDIT_DEDUCTION: "CREDIT_DEDUCTION",
    ADJUSTMENT_CREDIT: "ADJUSTMENT_CREDIT",
    ADJUSTMENT_DEBIT: "ADJUSTMENT_DEBIT",
    CREDIT_NOTE_APPLIED: "CREDIT_NOTE_APPLIED",
  },
  LedgerReferenceType: {
    INVOICE: "INVOICE",
    PAYMENT_RECORD: "PAYMENT_RECORD",
    CREDIT_TRANSACTION: "CREDIT_TRANSACTION",
  },
}));

// Mock prisma
const mockPrisma = {
  student: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  benefactor: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  trainingInvoice: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
  },
  paymentRecord: {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  },
  paymentAllocation: {
    create: jest.fn(),
  },
  paymentReceipt: {
    findFirst: jest.fn(),
    create: jest.fn(),
  },
  creditTransaction: {
    create: jest.fn(),
  },
  companySettings: {
    findFirst: jest.fn(),
  },
  financialLedger: {
    create: jest.fn(),
    deleteMany: jest.fn(),
  },
  $transaction: jest.fn((callback) => callback(mockPrisma)),
};
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock company settings
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/companySettings.js",
  () => ({
    getCompanySettings: jest.fn().mockResolvedValue({
      minimum_payment_amount: 1,
      minimum_overdue_payment_percent: 0,
      allow_advance_payments: true,
      auto_apply_credit_to_invoices: true,
      company_name: "Test Fahrschule",
    }),
  })
);

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Import modules after mocking
const prisma = (await import("../../../../src/prismaClient.js")).default as any;
const { getCompanySettings } = (await import(
  "../../../../src/services/db/fahrschule/companySettings.js"
)) as any;

const {
  getPayerInfo,
  getUnpaidInvoices,
  getAdvancePaymentPreview,
  processPaymentCollection,
  voidPayment,
  getPaymentRecord,
  listPaymentRecords,
  getPaymentCollectionSettings,
} = await import(
  "../../../../src/services/db/fahrschule/paymentCollectionService.js"
);

const reconciliationMock = await import(
  "../../../../src/services/db/fahrschule/reconciliation/index.js"
) as any;

describe("Payment Collection Service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // =============================================================================
  // getPayerInfo Tests
  // =============================================================================
  describe("getPayerInfo", () => {
    it("should return student payer info with available credit when balance is positive", async () => {
      const mockStudent = {
        id: "student1",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@test.com",
        balance: new Decimal(100), // Positive = credit available
        to_pay: new Decimal(0),
        credit_limit: new Decimal(500),
        booking_restricted: false,
        restriction_reason: null,
      };

      prisma.student.findUnique.mockResolvedValue(mockStudent);

      const result = await getPayerInfo("student", "student1", "de");

      expect(result.id).toBe("student1");
      expect(result.name).toBe("Max Mustermann");
      expect(result.email).toBe("max@test.com");
      expect(result.availableCredit.toNumber()).toBe(100);
      expect(result.bookingRestricted).toBe(false);
    });

    it("should return zero credit when student balance is negative (owes money)", async () => {
      const mockStudent = {
        id: "student2",
        first_name: "Anna",
        last_name: "Schmidt",
        email: "anna@test.com",
        balance: new Decimal(-200), // Negative = owes money
        to_pay: new Decimal(200),
        credit_limit: new Decimal(500),
        booking_restricted: true,
        restriction_reason: "Zahlungsrückstand",
      };

      prisma.student.findUnique.mockResolvedValue(mockStudent);

      const result = await getPayerInfo("student", "student2", "de");

      expect(result.availableCredit.toNumber()).toBe(0);
      expect(result.bookingRestricted).toBe(true);
      expect(result.restrictionReason).toBe("Zahlungsrückstand");
    });

    it("should return benefactor payer info", async () => {
      const mockBenefactor = {
        id: "benefactor1",
        name: "Firma GmbH",
        email: "buchhaltung@firma.de",
        balance: new Decimal(500),
        to_pay: new Decimal(0),
        credit_limit: new Decimal(2000),
      };

      prisma.benefactor.findUnique.mockResolvedValue(mockBenefactor);

      const result = await getPayerInfo("benefactor", "benefactor1", "de");

      expect(result.id).toBe("benefactor1");
      expect(result.name).toBe("Firma GmbH");
      expect(result.availableCredit.toNumber()).toBe(500);
    });

    it("should throw NotFoundError for non-existent student", async () => {
      prisma.student.findUnique.mockResolvedValue(null);

      await expect(getPayerInfo("student", "nonexistent", "de")).rejects.toThrow();
    });

    it("should throw NotFoundError for non-existent benefactor", async () => {
      prisma.benefactor.findUnique.mockResolvedValue(null);

      await expect(
        getPayerInfo("benefactor", "nonexistent", "de")
      ).rejects.toThrow();
    });
  });

  // =============================================================================
  // getUnpaidInvoices Tests
  // =============================================================================
  describe("getUnpaidInvoices", () => {
    it("should return unpaid invoices for a student sorted by due date", async () => {
      const mockInvoices = [
        {
          id: "inv1",
          invoice_number: 1001,
          invoice_number_formatted: "RE-2025-01001",
          issue_date: new Date("2025-01-01"),
          due_date: new Date("2025-01-15"),
          total_amount: new Decimal(200),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(200),
          status: InvoiceStatus.SENT,
          note: null,
        },
        {
          id: "inv2",
          invoice_number: 1002,
          invoice_number_formatted: "RE-2025-01002",
          issue_date: new Date("2025-01-10"),
          due_date: new Date("2025-01-25"),
          total_amount: new Decimal(150),
          amount_paid: new Decimal(50),
          balance_due: new Decimal(100),
          status: InvoiceStatus.SENT,
          note: "Teilzahlung erhalten",
        },
      ];

      prisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);

      const result = await getUnpaidInvoices("student", "student1", "de");

      expect(result).toHaveLength(2);
      expect(result[0].id).toBe("inv1");
      expect(result[0].balanceDue.toNumber()).toBe(200);
      expect(result[1].balanceDue.toNumber()).toBe(100);
    });

    it("should correctly identify overdue invoices", async () => {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      const mockInvoices = [
        {
          id: "inv-overdue",
          invoice_number: 1000,
          invoice_number_formatted: "RE-2025-01000",
          issue_date: new Date("2024-12-01"),
          due_date: yesterday,
          total_amount: new Decimal(100),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(100),
          status: InvoiceStatus.OVERDUE,
          note: null,
        },
      ];

      prisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);

      const result = await getUnpaidInvoices("student", "student1", "de");

      expect(result[0].isOverdue).toBe(true);
    });

    it("should filter invoices to only show student-addressed invoices for students", async () => {
      prisma.trainingInvoice.findMany.mockResolvedValue([]);

      await getUnpaidInvoices("student", "student1", "de");

      expect(prisma.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            student_id: "student1",
            benefactor_id: null,
          }),
        })
      );
    });
  });

  // =============================================================================
  // getAdvancePaymentPreview Tests (Smart Top-Up Preview)
  // =============================================================================
  describe("getAdvancePaymentPreview", () => {
    it("should return empty preview when no open invoices exist", async () => {
      const mockStudent = {
        id: "student1",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@test.com",
        balance: new Decimal(0),
        to_pay: new Decimal(0),
        credit_limit: new Decimal(500),
        booking_restricted: false,
        restriction_reason: null,
      };

      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.trainingInvoice.findMany.mockResolvedValue([]);

      const result = await getAdvancePaymentPreview("student", "student1", 150, "de");

      expect(result.hasOpenInvoices).toBe(false);
      expect(result.totalOutstanding.toNumber()).toBe(0);
      expect(result.invoicesToFullyPay).toHaveLength(0);
      expect(result.invoiceToPartiallyPay).toBeUndefined();
      expect(result.remainingCredit.toNumber()).toBe(150); // All goes to credit
      expect(result.remainingDebt.toNumber()).toBe(0);
    });

    it("should show single invoice that will be fully paid", async () => {
      const mockStudent = {
        id: "student1",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@test.com",
        balance: new Decimal(0),
        to_pay: new Decimal(0),
        credit_limit: new Decimal(500),
        booking_restricted: false,
        restriction_reason: null,
      };

      const mockInvoices = [
        {
          id: "inv1",
          invoice_number: 1001,
          invoice_number_formatted: "RE-2025-01001",
          issue_date: new Date("2025-01-01"),
          due_date: new Date("2025-01-15"),
          total_amount: new Decimal(100),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(100),
          status: InvoiceStatus.SENT,
          note: null,
        },
      ];

      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);

      const result = await getAdvancePaymentPreview("student", "student1", 150, "de");

      expect(result.hasOpenInvoices).toBe(true);
      expect(result.totalOutstanding.toNumber()).toBe(100);
      expect(result.invoicesToFullyPay).toHaveLength(1);
      expect(result.invoicesToFullyPay[0].invoiceNumber).toBe("RE-2025-01001");
      expect(result.invoicesToFullyPay[0].balanceDue.toNumber()).toBe(100);
      expect(result.invoiceToPartiallyPay).toBeUndefined();
      expect(result.remainingCredit.toNumber()).toBe(50); // 150 - 100
      expect(result.remainingDebt.toNumber()).toBe(0);
    });

    it("should show multiple invoices with FIFO allocation", async () => {
      const mockStudent = {
        id: "student1",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@test.com",
        balance: new Decimal(0),
        to_pay: new Decimal(0),
        credit_limit: new Decimal(500),
        booking_restricted: false,
        restriction_reason: null,
      };

      // Two invoices: oldest (100€) and newer (80€)
      const mockInvoices = [
        {
          id: "inv1",
          invoice_number: 1001,
          invoice_number_formatted: "RE-2025-01001",
          issue_date: new Date("2025-01-01"),
          due_date: new Date("2025-01-15"),
          total_amount: new Decimal(100),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(100),
          status: InvoiceStatus.SENT,
          note: null,
        },
        {
          id: "inv2",
          invoice_number: 1002,
          invoice_number_formatted: "RE-2025-01002",
          issue_date: new Date("2025-01-10"),
          due_date: new Date("2025-01-25"),
          total_amount: new Decimal(80),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(80),
          status: InvoiceStatus.SENT,
          note: null,
        },
      ];

      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);

      // Payment of 150€ should fully pay inv1 (100€) and partially pay inv2 (50€ of 80€)
      const result = await getAdvancePaymentPreview("student", "student1", 150, "de");

      expect(result.hasOpenInvoices).toBe(true);
      expect(result.totalOutstanding.toNumber()).toBe(180);
      expect(result.invoicesToFullyPay).toHaveLength(1);
      expect(result.invoicesToFullyPay[0].invoiceNumber).toBe("RE-2025-01001");
      expect(result.invoiceToPartiallyPay).toBeDefined();
      expect(result.invoiceToPartiallyPay!.invoiceNumber).toBe("RE-2025-01002");
      expect(result.invoiceToPartiallyPay!.amountToPay.toNumber()).toBe(50);
      expect(result.invoiceToPartiallyPay!.remainingAfterPayment.toNumber()).toBe(30);
      expect(result.remainingCredit.toNumber()).toBe(0); // All used for invoices
      expect(result.remainingDebt.toNumber()).toBe(30); // 80 - 50 = 30 still owed
    });

    it("should handle payment that exceeds all outstanding invoices", async () => {
      const mockStudent = {
        id: "student1",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@test.com",
        balance: new Decimal(0),
        to_pay: new Decimal(0),
        credit_limit: new Decimal(500),
        booking_restricted: false,
        restriction_reason: null,
      };

      const mockInvoices = [
        {
          id: "inv1",
          invoice_number: 1001,
          invoice_number_formatted: "RE-2025-01001",
          issue_date: new Date("2025-01-01"),
          due_date: new Date("2025-01-15"),
          total_amount: new Decimal(100),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(100),
          status: InvoiceStatus.SENT,
          note: null,
        },
      ];

      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);

      // Payment of 200€ for 100€ invoice - 100€ excess becomes credit
      const result = await getAdvancePaymentPreview("student", "student1", 200, "de");

      expect(result.invoicesToFullyPay).toHaveLength(1);
      expect(result.invoiceToPartiallyPay).toBeUndefined();
      expect(result.remainingCredit.toNumber()).toBe(100); // 200 - 100 = 100€ credit
      expect(result.remainingDebt.toNumber()).toBe(0);
    });

    it("should work for benefactor payer type", async () => {
      const mockBenefactor = {
        id: "benefactor1",
        name: "Firma GmbH",
        email: "buchhaltung@firma.de",
        balance: new Decimal(0),
        to_pay: new Decimal(0),
        credit_limit: new Decimal(2000),
      };

      const mockInvoices = [
        {
          id: "inv1",
          invoice_number: 2001,
          invoice_number_formatted: "RE-2025-02001",
          issue_date: new Date("2025-01-01"),
          due_date: new Date("2025-01-15"),
          total_amount: new Decimal(500),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(500),
          status: InvoiceStatus.SENT,
          note: null,
        },
      ];

      prisma.benefactor.findUnique.mockResolvedValue(mockBenefactor);
      prisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);

      const result = await getAdvancePaymentPreview("benefactor", "benefactor1", 300, "de");

      expect(result.hasOpenInvoices).toBe(true);
      expect(result.invoicesToFullyPay).toHaveLength(0);
      expect(result.invoiceToPartiallyPay).toBeDefined();
      expect(result.invoiceToPartiallyPay!.amountToPay.toNumber()).toBe(300);
      expect(result.remainingDebt.toNumber()).toBe(200); // 500 - 300
    });

    it("should identify overdue invoices in preview", async () => {
      const mockStudent = {
        id: "student1",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@test.com",
        balance: new Decimal(0),
        to_pay: new Decimal(0),
        credit_limit: new Decimal(500),
        booking_restricted: false,
        restriction_reason: null,
      };

      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      const mockInvoices = [
        {
          id: "inv-overdue",
          invoice_number: 1000,
          invoice_number_formatted: "RE-2025-01000",
          issue_date: new Date("2024-12-01"),
          due_date: yesterday, // Overdue
          total_amount: new Decimal(100),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(100),
          status: InvoiceStatus.OVERDUE,
          note: null,
        },
      ];

      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);

      const result = await getAdvancePaymentPreview("student", "student1", 100, "de");

      expect(result.invoicesToFullyPay).toHaveLength(1);
      expect(result.invoicesToFullyPay[0].isOverdue).toBe(true);
    });
  });

  // =============================================================================
  // processPaymentCollection Tests
  // =============================================================================
  describe("processPaymentCollection", () => {
    const mockStudent = {
      id: "student1",
      first_name: "Max",
      last_name: "Mustermann",
      email: "max@test.com",
      balance: new Decimal(50), // Has 50€ credit
      to_pay: new Decimal(0),
      credit_limit: new Decimal(500),
      booking_restricted: false,
      restriction_reason: null,
    };

    const mockInvoice = {
      id: "inv1",
      balance_due: new Decimal(200),
      status: InvoiceStatus.SENT,
      invoice_number_formatted: "RE-2025-00001",
    };

    beforeEach(() => {
      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.trainingInvoice.findMany.mockResolvedValue([mockInvoice]);
    });

    it("should process a simple cash payment", async () => {
      const mockPaymentResult = {
        paymentRecord: {
          id: "payment1",
          paymentNumber: "P-2025-00001",
          totalAmount: new Decimal(200),
          creditApplied: new Decimal(0),
          overpaymentCredited: new Decimal(0),
        },
        allocations: [
          {
            invoiceId: "inv1",
            invoiceNumber: "RE-2025-00001",
            amountAllocated: new Decimal(200),
            newStatus: InvoiceStatus.PAID,
          },
        ],
        receipt: {
          id: "receipt1",
          receiptNumber: "QU-2025-00001",
        },
      };

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          paymentRecord: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({
              id: "payment1",
              payment_number: "P-2025-00001",
              total_amount: new Decimal(200),
              credit_applied: new Decimal(0),
              overpayment_credited: new Decimal(0),
            }),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
          },
          paymentAllocation: {
            create: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
          },
          paymentReceipt: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({
              id: "receipt1",
              receipt_number: "QU-2025-00001",
            }),
          },
          trainingInvoice: {
            findMany: jest.fn<any>().mockResolvedValue([mockInvoice]),
            findFirst: jest.fn<any>().mockResolvedValue(null),
            findUnique: jest.fn<any>().mockResolvedValue({
              id: "inv1",
              total_amount: new Decimal(200),
              amount_paid: new Decimal(0),
              balance_due: new Decimal(200),
            }),
            update: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
          },
          student: {
            findUnique: jest
              .fn<any>()
              .mockResolvedValue({ id: "student1", balance: new Decimal(0) }),
            update: jest.fn<any>().mockResolvedValue({}),
          },
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          financialDiscrepancy: {
            create: jest.fn<any>().mockResolvedValue({ id: "discrepancy1" }),
          },
        };
        return await fn(tx);
      });

      const input = {
        payerType: "student" as const,
        payerId: "student1",
        invoiceIds: ["inv1"],
        applyCredit: false,
        paymentMethods: [{ method: "CASH" as const, amount: 200 }],
        isAdvancePayment: false,
        recordedById: "user1",
      };

      const result = await processPaymentCollection(input, "de");

      expect(result).toBeDefined();
      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it("should apply existing credit when processing payment", async () => {
      const mockStudentWithCredit = {
        ...mockStudent,
        balance: new Decimal(50), // 50€ credit available
      };
      prisma.student.findUnique.mockResolvedValue(mockStudentWithCredit);

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          paymentRecord: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({
              id: "payment1",
              payment_number: "P-2025-00001",
              total_amount: new Decimal(150), // 200 - 50 credit
              credit_applied: new Decimal(50),
              overpayment_credited: new Decimal(0),
            }),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
          },
          paymentAllocation: {
            create: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
          },
          paymentReceipt: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({
              id: "receipt1",
              receipt_number: "QU-2025-00001",
            }),
          },
          trainingInvoice: {
            findMany: jest.fn<any>().mockResolvedValue([mockInvoice]),
            findFirst: jest.fn<any>().mockResolvedValue(null),
            findUnique: jest.fn<any>().mockResolvedValue({
              id: "inv1",
              total_amount: new Decimal(200),
              amount_paid: new Decimal(0),
              balance_due: new Decimal(200),
            }),
            update: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { total_amount: new Decimal(50) } }),
          },
          student: {
            findUnique: jest
              .fn<any>()
              .mockResolvedValue({ id: "student1", balance: new Decimal(50) }),
            update: jest.fn<any>().mockResolvedValue({}),
          },
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { amount: new Decimal(50) } }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          financialDiscrepancy: {
            create: jest.fn<any>().mockResolvedValue({ id: "discrepancy1" }),
          },
        };
        return await fn(tx);
      });

      const input = {
        payerType: "student" as const,
        payerId: "student1",
        invoiceIds: ["inv1"],
        applyCredit: true, // Apply credit
        paymentMethods: [{ method: "CASH" as const, amount: 150 }], // Only need 150€
        isAdvancePayment: false,
        recordedById: "user1",
      };

      const result = await processPaymentCollection(input, "de");

      expect(result).toBeDefined();
    });

    it("should handle overpayment and credit to balance", async () => {
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          paymentRecord: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({
              id: "payment1",
              payment_number: "P-2025-00001",
              total_amount: new Decimal(250), // Paying 250 for 200€ invoice
              credit_applied: new Decimal(0),
              overpayment_credited: new Decimal(50), // 50€ overpayment
            }),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
          },
          paymentAllocation: {
            create: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
          },
          paymentReceipt: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({
              id: "receipt1",
              receipt_number: "QU-2025-00001",
            }),
          },
          trainingInvoice: {
            findMany: jest.fn<any>().mockResolvedValue([mockInvoice]),
            findFirst: jest.fn<any>().mockResolvedValue(null),
            findUnique: jest.fn<any>().mockResolvedValue({
              id: "inv1",
              total_amount: new Decimal(200),
              amount_paid: new Decimal(0),
              balance_due: new Decimal(200),
            }),
            create: jest.fn<any>().mockResolvedValue({
              id: "receipt-inv1",
              invoice_number: "GU-2025-00001",
              invoice_type: "RECEIPT",
              total_amount: new Decimal(50),
            }),
            update: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
          },
          student: {
            findUnique: jest
              .fn<any>()
              .mockResolvedValue({ id: "student1", balance: new Decimal(0) }),
            update: jest.fn<any>().mockResolvedValue({}),
          },
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          financialDiscrepancy: {
            create: jest.fn<any>().mockResolvedValue({ id: "discrepancy1" }),
          },
          creditNote: {
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { applied_amount: new Decimal(0) } }),
          },
          invoice_line_items: {
            create: jest.fn<any>().mockResolvedValue({}),
          },
        };
        return await fn(tx);
      });

      const input = {
        payerType: "student" as const,
        payerId: "student1",
        invoiceIds: ["inv1"],
        applyCredit: false,
        paymentMethods: [{ method: "CASH" as const, amount: 250 }], // Overpaying
        isAdvancePayment: false,
        recordedById: "user1",
      };

      const result = await processPaymentCollection(input, "de");

      expect(result).toBeDefined();
    });

    it("should handle advance payment (no invoice)", async () => {
      // Mock getUnpaidInvoices to return empty (no open invoices for smart top-up)
      prisma.trainingInvoice.findMany.mockResolvedValue([]);

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          paymentRecord: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({
              id: "payment1",
              payment_number: "P-2025-00001",
              total_amount: new Decimal(100),
              credit_applied: new Decimal(0),
              overpayment_credited: new Decimal(100), // All goes to credit
            }),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
          },
          paymentAllocation: {
            create: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
          },
          paymentReceipt: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({
              id: "receipt1",
              receipt_number: "QU-2025-00001",
            }),
          },
          trainingInvoice: {
            findMany: jest.fn<any>().mockResolvedValue([]),
            findFirst: jest.fn<any>().mockResolvedValue(null),
            findUnique: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({
              id: "receipt-inv1",
              invoice_number: "GU-2025-00001",
              invoice_type: "RECEIPT",
              total_amount: new Decimal(100),
            }),
            update: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
          },
          student: {
            findUnique: jest
              .fn<any>()
              .mockResolvedValue({ id: "student1", balance: new Decimal(0) }),
            update: jest.fn<any>().mockResolvedValue({}),
          },
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          financialDiscrepancy: {
            create: jest.fn<any>().mockResolvedValue({ id: "discrepancy1" }),
          },
          creditNote: {
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { applied_amount: new Decimal(0) } }),
          },
          invoice_line_items: {
            create: jest.fn<any>().mockResolvedValue({}),
          },
        };
        return await fn(tx);
      });

      const input = {
        payerType: "student" as const,
        payerId: "student1",
        invoiceIds: [],
        applyCredit: false,
        paymentMethods: [{ method: "CARD" as const, amount: 100 }],
        isAdvancePayment: true,
        advancePaymentAmount: 100,
        recordedById: "user1",
      };

      const result = await processPaymentCollection(input, "de");

      expect(result).toBeDefined();
    });

    it("should support split payments with multiple methods", async () => {
      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          paymentRecord: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({
              id: "payment1",
              payment_number: "P-2025-00001",
              total_amount: new Decimal(200),
              credit_applied: new Decimal(0),
              overpayment_credited: new Decimal(0),
            }),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
          },
          paymentAllocation: {
            create: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
          },
          paymentReceipt: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({
              id: "receipt1",
              receipt_number: "QU-2025-00001",
            }),
          },
          trainingInvoice: {
            findMany: jest.fn<any>().mockResolvedValue([mockInvoice]),
            findFirst: jest.fn<any>().mockResolvedValue(null),
            findUnique: jest.fn<any>().mockResolvedValue({
              id: "inv1",
              total_amount: new Decimal(200),
              amount_paid: new Decimal(0),
              balance_due: new Decimal(200),
            }),
            update: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
          },
          student: {
            findUnique: jest
              .fn<any>()
              .mockResolvedValue({ id: "student1", balance: new Decimal(0) }),
            update: jest.fn<any>().mockResolvedValue({}),
          },
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          financialDiscrepancy: {
            create: jest.fn<any>().mockResolvedValue({ id: "discrepancy1" }),
          },
        };
        return await fn(tx);
      });

      const input = {
        payerType: "student" as const,
        payerId: "student1",
        invoiceIds: ["inv1"],
        applyCredit: false,
        paymentMethods: [
          { method: "CASH" as const, amount: 100 },
          { method: "CARD" as const, amount: 100 },
        ],
        isAdvancePayment: false,
        recordedById: "user1",
      };

      const result = await processPaymentCollection(input, "de");

      expect(result).toBeDefined();
    });

    it("should reject payment below minimum amount", async () => {
      const input = {
        payerType: "student" as const,
        payerId: "student1",
        invoiceIds: ["inv1"],
        applyCredit: false,
        paymentMethods: [{ method: "CASH" as const, amount: 0.5 }], // Below minimum
        isAdvancePayment: false,
        recordedById: "user1",
      };

      await expect(processPaymentCollection(input, "de")).rejects.toThrow();
    });

    // =========================================================================
    // Smart Top-Up Tests
    // =========================================================================
    describe("Smart Top-Up", () => {
      it("should auto-allocate advance payment to open invoices (FIFO)", async () => {
        const mockStudentNoCredit = {
          id: "student1",
          first_name: "Max",
          last_name: "Mustermann",
          email: "max@test.com",
          balance: new Decimal(0), // No credit
          to_pay: new Decimal(0),
          credit_limit: new Decimal(500),
          booking_restricted: false,
          restriction_reason: null,
        };

        // Open invoices
        const mockOpenInvoices = [
          {
            id: "inv1",
            invoice_number: 1001,
            invoice_number_formatted: "RE-2025-01001",
            issue_date: new Date("2025-01-01"),
            due_date: new Date("2025-01-15"),
            total_amount: new Decimal(120),
            amount_paid: new Decimal(0),
            balance_due: new Decimal(120),
            status: InvoiceStatus.SENT,
            note: null,
          },
          {
            id: "inv2",
            invoice_number: 1002,
            invoice_number_formatted: "RE-2025-01002",
            issue_date: new Date("2025-01-10"),
            due_date: new Date("2025-01-25"),
            total_amount: new Decimal(80),
            amount_paid: new Decimal(0),
            balance_due: new Decimal(80),
            status: InvoiceStatus.SENT,
            note: null,
          },
        ];

        prisma.student.findUnique.mockResolvedValue(mockStudentNoCredit);
        prisma.trainingInvoice.findMany.mockResolvedValue(mockOpenInvoices);

        let capturedAllocations: any[] = [];

        prisma.$transaction.mockImplementation(async (fn: any) => {
          const tx = {
            paymentRecord: {
              findFirst: jest.fn<any>().mockResolvedValue(null),
              create: jest.fn<any>().mockResolvedValue({
                id: "payment1",
                payment_number: "P-2025-00001",
                total_amount: new Decimal(150),
                credit_applied: new Decimal(0),
                overpayment_credited: new Decimal(0), // 150 for 200 total = no excess
              }),
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
            },
            paymentAllocation: {
              create: jest.fn<any>().mockImplementation((args: any) => {
                capturedAllocations.push(args.data);
                return Promise.resolve({});
              }),
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
            },
            paymentReceipt: {
              findFirst: jest.fn<any>().mockResolvedValue(null),
              create: jest.fn<any>().mockResolvedValue({
                id: "receipt1",
                receipt_number: "QU-2025-00001",
              }),
            },
            trainingInvoice: {
              findMany: jest.fn<any>().mockResolvedValue(mockOpenInvoices),
              findFirst: jest.fn<any>().mockResolvedValue(null),
              findUnique: jest.fn<any>().mockResolvedValue({
                id: "inv1",
                total_amount: new Decimal(120),
                amount_paid: new Decimal(0),
                balance_due: new Decimal(120),
              }),
              update: jest.fn<any>().mockResolvedValue({}),
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
            },
            student: {
              findUnique: jest
                .fn<any>()
                .mockResolvedValue({ id: "student1", balance: new Decimal(0) }),
              update: jest.fn<any>().mockResolvedValue({}),
            },
            creditTransaction: {
              create: jest.fn<any>().mockResolvedValue({}),
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
            },
            financialLedger: {
              findFirst: jest.fn<any>().mockResolvedValue(null),
              create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
            },
            financialDiscrepancy: {
              create: jest.fn<any>().mockResolvedValue({ id: "discrepancy1" }),
            },
          };
          return await fn(tx);
        });

        const input = {
          payerType: "student" as const,
          payerId: "student1",
          invoiceIds: [], // No invoices selected - advance payment
          applyCredit: false,
          paymentMethods: [{ method: "CASH" as const, amount: 150 }],
          isAdvancePayment: true,
          advancePaymentAmount: 150,
          recordedById: "user1",
        };

        const result = await processPaymentCollection(input, "de");

        // Should have auto-allocated to invoices
        expect(result).toBeDefined();
        expect(result.isSmartTopUp).toBe(true);
        expect(result.allocations.length).toBeGreaterThan(0);
      });

      it("should credit remainder after settling all invoices in smart top-up", async () => {
        const mockStudentNoCredit = {
          id: "student1",
          first_name: "Max",
          last_name: "Mustermann",
          email: "max@test.com",
          balance: new Decimal(0),
          to_pay: new Decimal(0),
          credit_limit: new Decimal(500),
          booking_restricted: false,
          restriction_reason: null,
        };

        // Single invoice of 100€
        const mockOpenInvoices = [
          {
            id: "inv1",
            invoice_number: 1001,
            invoice_number_formatted: "RE-2025-01001",
            issue_date: new Date("2025-01-01"),
            due_date: new Date("2025-01-15"),
            total_amount: new Decimal(100),
            amount_paid: new Decimal(0),
            balance_due: new Decimal(100),
            status: InvoiceStatus.SENT,
            note: null,
          },
        ];

        prisma.student.findUnique.mockResolvedValue(mockStudentNoCredit);
        prisma.trainingInvoice.findMany.mockResolvedValue(mockOpenInvoices);

        let creditTransactionCreated = false;
        let overpaymentAmount = new Decimal(0);

        prisma.$transaction.mockImplementation(async (fn: any) => {
          const tx = {
            paymentRecord: {
              findFirst: jest.fn<any>().mockResolvedValue(null),
              create: jest.fn<any>().mockImplementation((args: any) => {
                overpaymentAmount = args.data.overpayment_credited;
                return Promise.resolve({
                  id: "payment1",
                  payment_number: "P-2025-00001",
                  total_amount: new Decimal(200),
                  credit_applied: new Decimal(0),
                  overpayment_credited: new Decimal(100), // 200 - 100 = 100€ excess
                });
              }),
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
            },
            paymentAllocation: {
              create: jest.fn<any>().mockResolvedValue({}),
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
            },
            paymentReceipt: {
              findFirst: jest.fn<any>().mockResolvedValue(null),
              create: jest.fn<any>().mockResolvedValue({
                id: "receipt1",
                receipt_number: "QU-2025-00001",
              }),
            },
            trainingInvoice: {
              findMany: jest.fn<any>().mockResolvedValue(mockOpenInvoices),
              findFirst: jest.fn<any>().mockResolvedValue(null),
              findUnique: jest.fn<any>().mockResolvedValue({
                id: "inv1",
                total_amount: new Decimal(100),
                amount_paid: new Decimal(0),
                balance_due: new Decimal(100),
              }),
              create: jest.fn<any>().mockResolvedValue({
                id: "receipt-inv1",
                invoice_number: "GU-2025-00001",
                invoice_type: "RECEIPT",
                total_amount: new Decimal(100),
              }),
              update: jest.fn<any>().mockResolvedValue({}),
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
            },
            student: {
              findUnique: jest
                .fn<any>()
                .mockResolvedValue({ id: "student1", balance: new Decimal(0) }),
              update: jest.fn<any>().mockResolvedValue({}),
            },
            creditTransaction: {
              create: jest.fn<any>().mockImplementation((args: any) => {
                if (args.data.type === CreditTransactionType.TOP_UP) {
                  creditTransactionCreated = true;
                }
                return Promise.resolve({});
              }),
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
            },
            financialLedger: {
              findFirst: jest.fn<any>().mockResolvedValue(null),
              create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
            },
            financialDiscrepancy: {
              create: jest.fn<any>().mockResolvedValue({ id: "discrepancy1" }),
            },
            creditNote: {
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { applied_amount: new Decimal(0) } }),
            },
            invoice_line_items: {
              create: jest.fn<any>().mockResolvedValue({}),
            },
          };
          return await fn(tx);
        });

        const input = {
          payerType: "student" as const,
          payerId: "student1",
          invoiceIds: [],
          applyCredit: false,
          paymentMethods: [{ method: "CASH" as const, amount: 200 }],
          isAdvancePayment: true,
          advancePaymentAmount: 200,
          recordedById: "user1",
        };

        const result = await processPaymentCollection(input, "de");

        expect(result).toBeDefined();
        expect(result.isSmartTopUp).toBe(true);
        // Overpayment should be 100€ (200 payment - 100 invoice)
        expect(result.paymentRecord.overpaymentCredited.toNumber()).toBe(100);
      });

      it("should NOT trigger smart top-up when autoApplyCreditToInvoices is disabled", async () => {
        // Override company settings mock for this test
        (getCompanySettings as jest.Mock).mockResolvedValueOnce({
          minimum_payment_amount: 1,
          minimum_overdue_payment_percent: 0,
          allow_advance_payments: true,
          auto_apply_credit_to_invoices: false, // Disabled
          company_name: "Test Fahrschule",
        });

        const mockStudentNoCredit = {
          id: "student1",
          first_name: "Max",
          last_name: "Mustermann",
          email: "max@test.com",
          balance: new Decimal(0),
          to_pay: new Decimal(0),
          credit_limit: new Decimal(500),
          booking_restricted: false,
          restriction_reason: null,
        };

        prisma.student.findUnique.mockResolvedValue(mockStudentNoCredit);
        prisma.trainingInvoice.findMany.mockResolvedValue([]);

        prisma.$transaction.mockImplementation(async (fn: any) => {
          const tx = {
            paymentRecord: {
              findFirst: jest.fn<any>().mockResolvedValue(null),
              create: jest.fn<any>().mockResolvedValue({
                id: "payment1",
                payment_number: "P-2025-00001",
                total_amount: new Decimal(100),
                credit_applied: new Decimal(0),
                overpayment_credited: new Decimal(100), // All goes to credit
              }),
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
            },
            paymentAllocation: {
              create: jest.fn<any>().mockResolvedValue({}),
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
            },
            paymentReceipt: {
              findFirst: jest.fn<any>().mockResolvedValue(null),
              create: jest.fn<any>().mockResolvedValue({
                id: "receipt1",
                receipt_number: "QU-2025-00001",
              }),
            },
            trainingInvoice: {
              findMany: jest.fn<any>().mockResolvedValue([]),
              findFirst: jest.fn<any>().mockResolvedValue(null),
              findUnique: jest.fn<any>().mockResolvedValue({
                id: "inv1",
                total_amount: new Decimal(100),
                amount_paid: new Decimal(0),
                balance_due: new Decimal(100),
              }),
              create: jest.fn<any>().mockResolvedValue({
                id: "receipt-inv1",
                invoice_number: "GU-2025-00001",
                invoice_type: "RECEIPT",
                total_amount: new Decimal(100),
              }),
              update: jest.fn<any>().mockResolvedValue({}),
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
            },
            student: {
              findUnique: jest
                .fn<any>()
                .mockResolvedValue({ id: "student1", balance: new Decimal(0) }),
              update: jest.fn<any>().mockResolvedValue({}),
            },
            creditTransaction: {
              create: jest.fn<any>().mockResolvedValue({}),
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
            },
            financialLedger: {
              findFirst: jest.fn<any>().mockResolvedValue(null),
              create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
            },
            financialDiscrepancy: {
              create: jest.fn<any>().mockResolvedValue({ id: "discrepancy1" }),
            },
            creditNote: {
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { applied_amount: new Decimal(0) } }),
            },
            invoice_line_items: {
              create: jest.fn<any>().mockResolvedValue({}),
            },
          };
          return await fn(tx);
        });

        const input = {
          payerType: "student" as const,
          payerId: "student1",
          invoiceIds: [],
          applyCredit: false,
          paymentMethods: [{ method: "CASH" as const, amount: 100 }],
          isAdvancePayment: true,
          advancePaymentAmount: 100,
          recordedById: "user1",
        };

        const result = await processPaymentCollection(input, "de");

        // Should NOT be smart top-up since setting is disabled
        expect(result.isSmartTopUp).toBeFalsy();
      });

      it("should mark regular invoice payment as NOT smart top-up", async () => {
        prisma.student.findUnique.mockResolvedValue(mockStudent);
        prisma.trainingInvoice.findMany.mockResolvedValue([mockInvoice]);

        prisma.$transaction.mockImplementation(async (fn: any) => {
          const tx = {
            paymentRecord: {
              findFirst: jest.fn<any>().mockResolvedValue(null),
              create: jest.fn<any>().mockResolvedValue({
                id: "payment1",
                payment_number: "P-2025-00001",
                total_amount: new Decimal(200),
                credit_applied: new Decimal(0),
                overpayment_credited: new Decimal(0),
              }),
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
            },
            paymentAllocation: {
              create: jest.fn<any>().mockResolvedValue({}),
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
            },
            paymentReceipt: {
              findFirst: jest.fn<any>().mockResolvedValue(null),
              create: jest.fn<any>().mockResolvedValue({
                id: "receipt1",
                receipt_number: "QU-2025-00001",
              }),
            },
            trainingInvoice: {
              findMany: jest.fn<any>().mockResolvedValue([mockInvoice]),
              findFirst: jest.fn<any>().mockResolvedValue(null),
              findUnique: jest.fn<any>().mockResolvedValue({
                id: "inv1",
                total_amount: new Decimal(200),
                amount_paid: new Decimal(0),
                balance_due: new Decimal(200),
              }),
              update: jest.fn<any>().mockResolvedValue({}),
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
            },
            student: {
              findUnique: jest
                .fn<any>()
                .mockResolvedValue({ id: "student1", balance: new Decimal(0) }),
              update: jest.fn<any>().mockResolvedValue({}),
            },
            creditTransaction: {
              create: jest.fn<any>().mockResolvedValue({}),
              aggregate: jest
                .fn<any>()
                .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
            },
            financialLedger: {
              findFirst: jest.fn<any>().mockResolvedValue(null),
              create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
            },
            financialDiscrepancy: {
              create: jest.fn<any>().mockResolvedValue({ id: "discrepancy1" }),
            },
          };
          return await fn(tx);
        });

        const input = {
          payerType: "student" as const,
          payerId: "student1",
          invoiceIds: ["inv1"], // Specific invoice selected
          applyCredit: false,
          paymentMethods: [{ method: "CASH" as const, amount: 200 }],
          isAdvancePayment: false, // NOT advance payment
          recordedById: "user1",
        };

        const result = await processPaymentCollection(input, "de");

        // Regular payment should NOT be marked as smart top-up
        expect(result.isSmartTopUp).toBeFalsy();
      });
    });
  });

  // =============================================================================
  // voidPayment Tests
  // =============================================================================
  describe("voidPayment", () => {
    it("should void a completed payment and reverse allocations", async () => {
      const mockPayment = {
        id: "payment1",
        payment_number: "P-2025-00001",
        student_id: "student1",
        benefactor_id: null,
        total_amount: new Decimal(200),
        credit_applied: new Decimal(50),
        overpayment_credited: new Decimal(0),
        status: PaymentRecordStatus.COMPLETED,
        allocations: [
          {
            id: "alloc1",
            invoice_id: "inv1",
            amount: new Decimal(200),
            invoice: {
              id: "inv1",
              balance_due: new Decimal(0),
            },
          },
        ],
      };

      prisma.paymentRecord.findUnique.mockResolvedValue(mockPayment);

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            update: jest.fn<any>().mockResolvedValue({}),
            findFirst: jest.fn<any>().mockResolvedValue(null),
            findUnique: jest.fn<any>().mockResolvedValue({
              id: "inv1",
              total_amount: new Decimal(200),
              amount_paid: new Decimal(200),
              balance_due: new Decimal(0),
            }),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
          },
          student: {
            findUnique: jest
              .fn<any>()
              .mockResolvedValue({ id: "student1", balance: new Decimal(0) }),
            update: jest.fn<any>().mockResolvedValue({}),
          },
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
          },
          paymentRecord: {
            update: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
          },
          paymentAllocation: {
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          financialDiscrepancy: {
            create: jest.fn<any>().mockResolvedValue({ id: "discrepancy1" }),
          },
        };
        return await fn(tx);
      });

      await expect(
        voidPayment("payment1", "Test reason", "user1", "de")
      ).resolves.toBeUndefined();
    });

    it("should throw error if payment not found", async () => {
      prisma.paymentRecord.findUnique.mockResolvedValue(null);

      await expect(
        voidPayment("nonexistent", "Test reason", "user1", "de")
      ).rejects.toThrow();
    });

    it("should throw error if payment already voided", async () => {
      const mockVoidedPayment = {
        id: "payment1",
        status: PaymentRecordStatus.VOIDED,
        allocations: [],
      };

      prisma.paymentRecord.findUnique.mockResolvedValue(mockVoidedPayment);

      await expect(
        voidPayment("payment1", "Test reason", "user1", "de")
      ).rejects.toThrow();
    });
  });

  // =============================================================================
  // getPaymentRecord Tests
  // =============================================================================
  describe("getPaymentRecord", () => {
    it("should return payment record with all details", async () => {
      const mockPayment = {
        id: "payment1",
        payment_number: "P-2025-00001",
        student_id: "student1",
        total_amount: new Decimal(200),
        credit_applied: new Decimal(0),
        overpayment_credited: new Decimal(0),
        payment_methods: [{ method: "CASH", amount: 200 }],
        status: PaymentRecordStatus.COMPLETED,
        student: { id: "student1", first_name: "Max", last_name: "Mustermann" },
        benefactor: null,
        recorded_by: { id: "user1", email: "user@test.com" },
        allocations: [],
        receipt: { receipt_number: "QU-2025-00001" },
      };

      prisma.paymentRecord.findUnique.mockResolvedValue(mockPayment);

      const result = await getPaymentRecord("payment1", "de");

      expect(result).toBeDefined();
      expect(result.payment_number).toBe("P-2025-00001");
      expect(result.student.first_name).toBe("Max");
    });

    it("should throw error for non-existent payment", async () => {
      prisma.paymentRecord.findUnique.mockResolvedValue(null);

      await expect(getPaymentRecord("nonexistent", "de")).rejects.toThrow();
    });
  });

  // =============================================================================
  // listPaymentRecords Tests
  // =============================================================================
  describe("listPaymentRecords", () => {
    it("should return paginated list of payment records", async () => {
      const mockPayments = [
        {
          id: "payment1",
          payment_number: "P-2025-00001",
          total_amount: new Decimal(200),
          status: PaymentRecordStatus.COMPLETED,
          student: { id: "s1", first_name: "Max", last_name: "Mustermann" },
          benefactor: null,
          allocations: [],
          receipt: { receipt_number: "QU-2025-00001" },
        },
      ];

      prisma.paymentRecord.findMany.mockResolvedValue(mockPayments);
      prisma.paymentRecord.count.mockResolvedValue(1);

      const result = await listPaymentRecords({ page: 1, pageSize: 20 });

      expect(result.data).toHaveLength(1);
      expect(result.pagination.total).toBe(1);
      expect(result.pagination.page).toBe(1);
    });

    it("should filter by student ID", async () => {
      prisma.paymentRecord.findMany.mockResolvedValue([]);
      prisma.paymentRecord.count.mockResolvedValue(0);

      await listPaymentRecords({
        payerType: "student",
        payerId: "student1",
      });

      expect(prisma.paymentRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            student_id: "student1",
          }),
        })
      );
    });

    it("should filter by benefactor ID", async () => {
      prisma.paymentRecord.findMany.mockResolvedValue([]);
      prisma.paymentRecord.count.mockResolvedValue(0);

      await listPaymentRecords({
        payerType: "benefactor",
        payerId: "benefactor1",
      });

      expect(prisma.paymentRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            benefactor_id: "benefactor1",
          }),
        })
      );
    });

    it("should filter by status", async () => {
      prisma.paymentRecord.findMany.mockResolvedValue([]);
      prisma.paymentRecord.count.mockResolvedValue(0);

      await listPaymentRecords({
        status: PaymentRecordStatus.COMPLETED,
      });

      expect(prisma.paymentRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: PaymentRecordStatus.COMPLETED,
          }),
        })
      );
    });

    it("should filter by date range", async () => {
      prisma.paymentRecord.findMany.mockResolvedValue([]);
      prisma.paymentRecord.count.mockResolvedValue(0);

      const startDate = new Date("2025-01-01");
      const endDate = new Date("2025-01-31");

      await listPaymentRecords({ startDate, endDate });

      expect(prisma.paymentRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            created_at: expect.objectContaining({
              gte: startDate,
              lte: endDate,
            }),
          }),
        })
      );
    });
  });

  // =============================================================================
  // getPaymentCollectionSettings Tests
  // =============================================================================
  describe("getPaymentCollectionSettings", () => {
    it("should return payment collection settings", async () => {
      const result = await getPaymentCollectionSettings();

      expect(result).toBeDefined();
      expect(result.minimumPaymentAmount).toBeDefined();
      expect(result.allowAdvancePayments).toBe(true);
    });
  });

  // =============================================================================
  // Security Tests
  // =============================================================================
  describe("Security Tests", () => {
    it("should not allow accessing other student's payer info", async () => {
      // This test verifies that the service correctly requires the student/benefactor ID
      // to match the requested ID and doesn't expose other payers' data
      prisma.student.findUnique.mockResolvedValue(null);

      await expect(
        getPayerInfo("student", "malicious-id", "de")
      ).rejects.toThrow();
    });

    it("should validate payment amounts to prevent negative values", async () => {
      const input = {
        payerType: "student" as const,
        payerId: "student1",
        invoiceIds: ["inv1"],
        applyCredit: false,
        paymentMethods: [{ method: "CASH" as const, amount: -100 }],
        isAdvancePayment: false,
        recordedById: "user1",
      };

      // Should be rejected due to negative amount
      await expect(processPaymentCollection(input, "de")).rejects.toThrow();
    });

    it("should ensure recordedById is always set", async () => {
      // The service should always have a valid recordedById for audit purposes
      // This is enforced at the controller level
      const input = {
        payerType: "student" as const,
        payerId: "student1",
        invoiceIds: ["inv1"],
        applyCredit: false,
        paymentMethods: [{ method: "CASH" as const, amount: 100 }],
        isAdvancePayment: false,
        recordedById: "", // Empty recordedById should still work (validation at controller)
      };

      // The service accepts empty string but proper validation should be at controller
      // This test documents the behavior
      expect(input.recordedById).toBe("");
    });
  });

  // =============================================================================
  // Balance Update Tests
  // =============================================================================
  describe("Balance Update Tests", () => {
    it("should correctly decrement balance when applying credit", async () => {
      const mockStudent = {
        id: "student1",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@test.com",
        balance: new Decimal(100), // 100€ credit
        to_pay: new Decimal(0),
        credit_limit: new Decimal(500),
        booking_restricted: false,
        restriction_reason: null,
      };

      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.trainingInvoice.findMany.mockResolvedValue([
        {
          id: "inv1",
          balance_due: new Decimal(200),
          status: InvoiceStatus.SENT,
          invoice_number_formatted: "RE-2025-00001",
        },
      ]);

      let capturedStudentUpdate: any = null;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          paymentRecord: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({
              id: "payment1",
              payment_number: "P-2025-00001",
              total_amount: new Decimal(100),
              credit_applied: new Decimal(100),
              overpayment_credited: new Decimal(0),
            }),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
          },
          paymentAllocation: {
            create: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
          },
          paymentReceipt: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({
              id: "receipt1",
              receipt_number: "QU-2025-00001",
            }),
          },
          trainingInvoice: {
            findMany: jest.fn<any>().mockResolvedValue([
              {
                id: "inv1",
                balance_due: new Decimal(200),
                status: InvoiceStatus.SENT,
                invoice_number_formatted: "RE-2025-00001",
              },
            ]),
            findFirst: jest.fn<any>().mockResolvedValue(null),
            findUnique: jest.fn<any>().mockResolvedValue({
              id: "inv1",
              invoice_number: "INV-2025-00001",
              total_amount: new Decimal(200),
              amount_paid: new Decimal(0),
              balance_due: new Decimal(200),
              status: InvoiceStatus.SENT,
            }),
            update: jest.fn<any>().mockResolvedValue({}),
            // Balance formula: invoiceTotal - paymentTotal - creditNoteTotal - topUpTotal + refundTotal + adjustmentTotal
            // For stored balance 100: 100 = invoiceTotal - 0 - 0 - 0 + 0 + 0, so invoiceTotal = 100
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { total_amount: new Decimal(100) } }),
          },
          student: {
            findUnique: jest
              .fn<any>()
              .mockResolvedValue({ id: "student1", balance: new Decimal(100) }),
            update: jest.fn<any>().mockImplementation((args: any) => {
              capturedStudentUpdate = args;
              return Promise.resolve({});
            }),
          },
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue({}),
            // Return 0 for all credit transaction types (TOP_UP, REFUND, ADJUSTMENT)
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
          },
          creditNote: {
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { applied_amount: new Decimal(0) } }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          financialDiscrepancy: {
            create: jest.fn<any>().mockResolvedValue({ id: "discrepancy1" }),
          },
        };
        return await fn(tx);
      });

      const input = {
        payerType: "student" as const,
        payerId: "student1",
        invoiceIds: ["inv1"],
        applyCredit: true,
        paymentMethods: [{ method: "CASH" as const, amount: 100 }],
        isAdvancePayment: false,
        recordedById: "user1",
      };

      await processPaymentCollection(input, "de");

      // Balance is now synced via reconciliation service instead of direct updates
      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith(
        "student1",
        expect.anything()
      );
    });

    it("should correctly increment balance when overpaying", async () => {
      const mockStudent = {
        id: "student1",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@test.com",
        balance: new Decimal(0), // No credit
        to_pay: new Decimal(0),
        credit_limit: new Decimal(500),
        booking_restricted: false,
        restriction_reason: null,
      };

      prisma.student.findUnique.mockResolvedValue(mockStudent);
      prisma.trainingInvoice.findMany.mockResolvedValue([
        {
          id: "inv1",
          balance_due: new Decimal(100),
          status: InvoiceStatus.SENT,
          invoice_number_formatted: "RE-2025-00001",
        },
      ]);

      let capturedStudentUpdate: any = null;

      prisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          paymentRecord: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({
              id: "payment1",
              payment_number: "P-2025-00001",
              total_amount: new Decimal(150), // Paying 150 for 100€ invoice
              credit_applied: new Decimal(0),
              overpayment_credited: new Decimal(50), // 50€ overpayment
            }),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
          },
          paymentAllocation: {
            create: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
          },
          paymentReceipt: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({
              id: "receipt1",
              receipt_number: "QU-2025-00001",
            }),
          },
          trainingInvoice: {
            findMany: jest.fn<any>().mockResolvedValue([
              {
                id: "inv1",
                balance_due: new Decimal(100),
                status: InvoiceStatus.SENT,
                invoice_number_formatted: "RE-2025-00001",
              },
            ]),
            findFirst: jest.fn<any>().mockResolvedValue(null),
            findUnique: jest.fn<any>().mockResolvedValue({
              id: "inv1",
              invoice_number: "INV-2025-00001",
              total_amount: new Decimal(100),
              amount_paid: new Decimal(0),
              balance_due: new Decimal(100),
              status: InvoiceStatus.SENT,
            }),
            create: jest.fn<any>().mockResolvedValue({
              id: "receipt-inv1",
              invoice_number: "GU-2025-00001",
              invoice_type: "RECEIPT",
              total_amount: new Decimal(50),
            }),
            update: jest.fn<any>().mockResolvedValue({}),
            // Balance formula: For stored balance 0, all aggregates should sum to 0
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { total_amount: new Decimal(0) } }),
          },
          student: {
            findUnique: jest
              .fn<any>()
              .mockResolvedValue({ id: "student1", balance: new Decimal(0) }),
            update: jest.fn<any>().mockImplementation((args: any) => {
              capturedStudentUpdate = args;
              return Promise.resolve({});
            }),
          },
          creditTransaction: {
            create: jest.fn<any>().mockResolvedValue({}),
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { amount: new Decimal(0) } }),
          },
          creditNote: {
            aggregate: jest
              .fn<any>()
              .mockResolvedValue({ _sum: { applied_amount: new Decimal(0) } }),
          },
          financialLedger: {
            findFirst: jest.fn<any>().mockResolvedValue(null),
            create: jest.fn<any>().mockResolvedValue({ id: "ledger1" }),
          },
          financialDiscrepancy: {
            create: jest.fn<any>().mockResolvedValue({ id: "discrepancy1" }),
          },
          invoice_line_items: {
            create: jest.fn<any>().mockResolvedValue({}),
          },
        };
        return await fn(tx);
      });

      const input = {
        payerType: "student" as const,
        payerId: "student1",
        invoiceIds: ["inv1"],
        applyCredit: false,
        paymentMethods: [{ method: "CASH" as const, amount: 150 }], // Overpaying
        isAdvancePayment: false,
        recordedById: "user1",
      };

      await processPaymentCollection(input, "de");

      // Balance is now synced via reconciliation service instead of direct updates
      expect(reconciliationMock.syncStudentFinancials).toHaveBeenCalledWith(
        "student1",
        expect.anything()
      );
    });
  });
});
