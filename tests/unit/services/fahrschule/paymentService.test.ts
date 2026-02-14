import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import { InvoiceStatus, InvoiceType, CreditTransactionType } from "@prisma/client";

// ============================================================================
// Payment Service Tests
// Tests for credit transactions, invoice payments, and balance management
// ============================================================================

// Mock Prisma client
const mockStudentFindUnique = jest.fn();
const mockStudentUpdate = jest.fn();
const mockCreditTransactionCreate = jest.fn();
const mockCreditTransactionFindUnique = jest.fn();
const mockCreditTransactionFindMany = jest.fn();
const mockCreditTransactionCount = jest.fn();
const mockTrainingInvoiceFindUnique = jest.fn();
const mockTrainingInvoiceFindFirst = jest.fn();
const mockTrainingInvoiceFindMany = jest.fn();
const mockTrainingInvoiceCreate = jest.fn();
const mockTrainingInvoiceUpdate = jest.fn();
const mockTrainingInvoiceCount = jest.fn();
const mockInvoiceLineItemsCreate = jest.fn();
const mockInvoiceAuditLogCreate = jest.fn();
const mockBenefactorUpdate = jest.fn();
const mockAccountFindFirst = jest.fn();
const mockPrismaTransaction = jest.fn();

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    student: {
      findUnique: mockStudentFindUnique,
      update: mockStudentUpdate,
    },
    creditTransaction: {
      create: mockCreditTransactionCreate,
      findUnique: mockCreditTransactionFindUnique,
      findMany: mockCreditTransactionFindMany,
      count: mockCreditTransactionCount,
    },
    trainingInvoice: {
      findUnique: mockTrainingInvoiceFindUnique,
      findFirst: mockTrainingInvoiceFindFirst,
      findMany: mockTrainingInvoiceFindMany,
      create: mockTrainingInvoiceCreate,
      update: mockTrainingInvoiceUpdate,
      count: mockTrainingInvoiceCount,
    },
    invoice_line_items: {
      create: mockInvoiceLineItemsCreate,
    },
    invoiceAuditLog: {
      create: mockInvoiceAuditLogCreate,
    },
    benefactor: {
      update: mockBenefactorUpdate,
    },
    account: {
      findFirst: mockAccountFindFirst,
    },
    $transaction: mockPrismaTransaction,
  },
}));

// Mock appError
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  NotFoundError: class NotFoundError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
    },
  },
}));

// Mock translate helper
jest.unstable_mockModule("../../../../src/utils/translate.js", () => ({
  __esModule: true,
  translateError: (key: string, lang: string, params?: any) => `Translated: ${key}`,
}));

// Mock benefactor coverage calculator
const mockCalculateBenefactorCoverage = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/studentBenefactorConfigService.js", () => ({
  __esModule: true,
  calculateBenefactorCoverage: mockCalculateBenefactorCoverage,
}));

// Mock payment reminder service
const mockClearBookingRestrictionService = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/paymentReminderService.js", () => ({
  __esModule: true,
  clearBookingRestrictionService: mockClearBookingRestrictionService,
}));

// Mock gutschrift service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/gutschriftService.js", () => ({
  __esModule: true,
  createGutschriftForRefund: jest.fn().mockResolvedValue("gutschrift-123"),
  generateAndStoreGutschriftPDF: jest.fn().mockResolvedValue(Buffer.from("PDF")),
  formatGermanDate: jest.fn().mockReturnValue("01.01.2024"),
}));

// Mock student email service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/studentEmailService.js", () => ({
  __esModule: true,
  sendGutschriftEmailService: jest.fn().mockResolvedValue(undefined),
}));

// Mock push notification service
jest.unstable_mockModule("../../../../src/services/push-notification-service.js", () => ({
  __esModule: true,
  sendPushNotification: jest.fn().mockResolvedValue(undefined),
  notificationTemplates: {
    refundProcessed: jest.fn().mockReturnValue({ title: "Refund", body: "Processed" }),
  },
}));

// Mock payment notification helper
jest.unstable_mockModule("../../../../src/services/payment-notification-helper.js", () => ({
  __esModule: true,
  createRefundNotification: jest.fn().mockResolvedValue(undefined),
  formatGermanAmount: jest.fn().mockImplementation((num: number) => `${num.toFixed(2)} €`),
}));

// Mock company settings
jest.unstable_mockModule("../../../../src/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getCompanySettings: jest.fn().mockResolvedValue({
    company_name: "Test Fahrschule",
    default_benefactor_credit_limit: 2000,
  }),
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

// Mock reconciliation service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/reconciliation/index.js", () => ({
  __esModule: true,
  createLedgerEntry: jest.fn().mockResolvedValue(undefined),
  LedgerEntryType: {
    INVOICE_ISSUED: "INVOICE_ISSUED",
    ADJUSTMENT_CREDIT: "ADJUSTMENT_CREDIT",
    CREDIT_NOTE_APPLIED: "CREDIT_NOTE_APPLIED",
  },
  LedgerReferenceType: {
    INVOICE: "INVOICE",
    CREDIT_NOTE: "CREDIT_NOTE",
  },
  syncStudentFinancials: jest.fn().mockResolvedValue(undefined),
  syncBenefactorFinancials: jest.fn().mockResolvedValue(undefined),
}));

// Mock uuid
jest.unstable_mockModule("uuid", () => ({
  __esModule: true,
  v4: jest.fn(() => "mock-uuid-123"),
}));

describe("Payment Service", () => {
  let paymentService: typeof import("../../../../src/services/db/fahrschule/paymentService.js");

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@test.de",
    balance: new Decimal(100),
    booking_restricted: false,
    restriction_reason: null,
    credit_limit: new Decimal(500),
  };

  const mockInvoice = {
    id: "invoice-1",
    student_id: "student-1",
    invoice_number: 1,
    invoice_number_formatted: "RE-2024-00001",
    invoice_prefix: "RE",
    invoice_year: 2024,
    invoice_sequence: 1,
    invoice_type: "SERVICE" as InvoiceType,
    status: "DRAFT" as InvoiceStatus,
    subtotal: new Decimal(100),
    tax_amount: new Decimal(19),
    total_amount: new Decimal(119),
    amount_paid: new Decimal(0),
    balance_due: new Decimal(119),
    issue_date: new Date(),
    due_date: new Date(),
    student: mockStudent,
    invoice_line_items: [],
    credit_transactions: [],
  };

  const mockTransaction = {
    id: "txn-1",
    student_id: "student-1",
    type: "TOP_UP" as CreditTransactionType,
    amount: new Decimal(100),
    description: "Test transaction",
    date: new Date(),
    student: mockStudent,
    invoice: null,
    benefactor: null,
    other_CreditTransaction: [],
  };

  beforeAll(async () => {
    paymentService = await import("../../../../src/services/db/fahrschule/paymentService.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockCalculateBenefactorCoverage.mockResolvedValue([]);
  });

  // ==========================================================================
  // getStudentBalanceService Tests
  // ==========================================================================

  describe("getStudentBalanceService", () => {
    it("should return student balance", async () => {
      mockStudentFindUnique.mockResolvedValueOnce(mockStudent);

      const result = await paymentService.getStudentBalanceService("student-1");

      expect(result.toNumber()).toBe(100);
      expect(mockStudentFindUnique).toHaveBeenCalledWith({
        where: { id: "student-1" },
        select: { balance: true },
      });
    });

    it("should return zero when balance is null", async () => {
      mockStudentFindUnique.mockResolvedValueOnce({ ...mockStudent, balance: null });

      const result = await paymentService.getStudentBalanceService("student-1");

      expect(result.toNumber()).toBe(0);
    });

    it("should throw NotFoundError when student does not exist", async () => {
      mockStudentFindUnique.mockResolvedValueOnce(null);

      await expect(paymentService.getStudentBalanceService("nonexistent")).rejects.toThrow(
        "Student not found"
      );
    });
  });

  // ==========================================================================
  // canStudentBookService Tests
  // ==========================================================================

  describe("canStudentBookService", () => {
    it("should return canBook=true when student has sufficient balance", async () => {
      mockStudentFindUnique.mockResolvedValueOnce(mockStudent);

      const result = await paymentService.canStudentBookService("student-1");

      expect(result.canBook).toBe(true);
      expect(result.balance.toNumber()).toBe(100);
    });

    it("should return canBook=false when student is restricted", async () => {
      mockStudentFindUnique.mockResolvedValueOnce({
        ...mockStudent,
        booking_restricted: true,
        restriction_reason: "Unpaid invoices",
      });

      const result = await paymentService.canStudentBookService("student-1");

      expect(result.canBook).toBe(false);
      expect(result.reason).toBe("Unpaid invoices");
    });

    it("should return canBook=false when student is over credit limit", async () => {
      mockStudentFindUnique.mockResolvedValueOnce({
        ...mockStudent,
        balance: new Decimal(-600), // Over -500 limit
      });

      const result = await paymentService.canStudentBookService("student-1");

      expect(result.canBook).toBe(false);
      expect(result.reason).toContain("Translated:");
    });

    it("should use default credit limit when student has none set", async () => {
      mockStudentFindUnique.mockResolvedValueOnce({
        ...mockStudent,
        credit_limit: null,
        balance: new Decimal(-400), // Under default 500 limit
      });

      const result = await paymentService.canStudentBookService("student-1");

      expect(result.canBook).toBe(true);
    });

    it("should throw NotFoundError when student does not exist", async () => {
      mockStudentFindUnique.mockResolvedValueOnce(null);

      await expect(paymentService.canStudentBookService("nonexistent")).rejects.toThrow(
        "Student not found"
      );
    });
  });

  // ==========================================================================
  // generateInvoiceNumber Tests
  // ==========================================================================

  describe("generateInvoiceNumber", () => {
    it("should generate RE prefix for SERVICE invoices", async () => {
      mockTrainingInvoiceFindFirst.mockResolvedValueOnce(null);

      const result = await paymentService.generateInvoiceNumber("SERVICE");

      expect(result.prefix).toBe("RE");
      expect(result.sequence).toBe(1);
      expect(result.formatted).toMatch(/^RE-\d{4}-00001$/);
    });

    it("should generate GS prefix for CREDIT_NOTE invoices", async () => {
      mockTrainingInvoiceFindFirst.mockResolvedValueOnce(null);

      const result = await paymentService.generateInvoiceNumber("CREDIT_NOTE");

      expect(result.prefix).toBe("GS");
    });

    it("should increment sequence from last invoice", async () => {
      mockTrainingInvoiceFindFirst.mockResolvedValueOnce({ invoice_sequence: 42 });

      const result = await paymentService.generateInvoiceNumber("SERVICE");

      expect(result.sequence).toBe(43);
      expect(result.formatted).toMatch(/^RE-\d{4}-00043$/);
    });

    it("should generate KA prefix for STATEMENT invoices", async () => {
      mockTrainingInvoiceFindFirst.mockResolvedValueOnce(null);

      const result = await paymentService.generateInvoiceNumber("STATEMENT");

      expect(result.prefix).toBe("KA");
    });
  });

  // ==========================================================================
  // createTopUpService Tests
  // ==========================================================================

  describe("createTopUpService", () => {
    it("should create a top-up transaction", async () => {
      const mockTx = {
        student: { findUnique: jest.fn().mockResolvedValue(mockStudent), update: jest.fn() },
        creditTransaction: { create: jest.fn().mockResolvedValue(mockTransaction) },
        trainingInvoice: { findMany: jest.fn().mockResolvedValue([]), update: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));
      mockStudentFindUnique.mockResolvedValueOnce(mockStudent);

      const result = await paymentService.createTopUpService({
        student_id: "student-1",
        amount: 100,
        description: "Test top-up",
      });

      expect(result.id).toBe("txn-1");
      expect(mockTx.creditTransaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: "TOP_UP",
            amount: new Decimal(100),
          }),
        })
      );
    });

    it("should throw NotFoundError when student does not exist", async () => {
      mockStudentFindUnique.mockResolvedValueOnce(null);

      await expect(
        paymentService.createTopUpService({
          student_id: "nonexistent",
          amount: 100,
        })
      ).rejects.toThrow("Student not found");
    });

    it("should throw BadRequestError for non-positive amount", async () => {
      mockStudentFindUnique.mockResolvedValueOnce(mockStudent);

      await expect(
        paymentService.createTopUpService({
          student_id: "student-1",
          amount: 0,
        })
      ).rejects.toThrow("Top-up amount must be positive");
    });

    it("should throw BadRequestError for negative amount", async () => {
      mockStudentFindUnique.mockResolvedValueOnce(mockStudent);

      await expect(
        paymentService.createTopUpService({
          student_id: "student-1",
          amount: -50,
        })
      ).rejects.toThrow("Top-up amount must be positive");
    });
  });

  // ==========================================================================
  // createDeductionService Tests
  // ==========================================================================

  describe("createDeductionService", () => {
    it("should create a deduction transaction", async () => {
      const mockTx = {
        student: { findUnique: jest.fn().mockResolvedValue(mockStudent), update: jest.fn() },
        creditTransaction: { create: jest.fn().mockResolvedValue(mockTransaction) },
        benefactor: { update: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));
      mockStudentFindUnique.mockResolvedValueOnce(mockStudent);

      const result = await paymentService.createDeductionService({
        student_id: "student-1",
        amount: 50,
        description: "Driving lesson",
      });

      expect(result.id).toBe("txn-1");
    });

    it("should throw NotFoundError when student does not exist", async () => {
      mockStudentFindUnique.mockResolvedValueOnce(null);

      await expect(
        paymentService.createDeductionService({
          student_id: "nonexistent",
          amount: 50,
        })
      ).rejects.toThrow("Student not found");
    });

    it("should throw BadRequestError for non-positive amount", async () => {
      mockStudentFindUnique.mockResolvedValueOnce(mockStudent);

      await expect(
        paymentService.createDeductionService({
          student_id: "student-1",
          amount: -50,
        })
      ).rejects.toThrow("Deduction amount must be positive");
    });

    it("should check benefactor coverage when requested", async () => {
      mockStudentFindUnique.mockResolvedValueOnce(mockStudent);
      mockCalculateBenefactorCoverage.mockResolvedValueOnce([
        { benefactorId: "benef-1", benefactorName: "Company", amount: new Decimal(30) },
      ]);

      const mockTx = {
        student: { findUnique: jest.fn().mockResolvedValue(mockStudent), update: jest.fn() },
        creditTransaction: { create: jest.fn().mockResolvedValue(mockTransaction) },
        benefactor: { update: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      await paymentService.createDeductionService({
        student_id: "student-1",
        amount: 50,
        check_benefactor_coverage: true,
      });

      expect(mockCalculateBenefactorCoverage).toHaveBeenCalled();
    });
  });

  // ==========================================================================
  // createRefundService Tests
  // ==========================================================================

  describe("createRefundService", () => {
    it("should create a refund transaction", async () => {
      const originalTxn = {
        ...mockTransaction,
        amount: new Decimal(-100), // Original deduction
        other_CreditTransaction: [],
        student_id: "student-1",
      };
      const refundTxn = {
        ...mockTransaction,
        id: "refund-1",
        type: "REFUND" as CreditTransactionType,
        amount: new Decimal(100),
      };

      const mockTx = {
        student: { update: jest.fn() },
        creditTransaction: { create: jest.fn().mockResolvedValue(refundTxn) },
        trainingInvoice: { findUnique: jest.fn(), update: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));
      mockCreditTransactionFindUnique.mockResolvedValueOnce(originalTxn);

      const result = await paymentService.createRefundService({
        original_transaction_id: "txn-1",
        reason: "Customer refund",
      });

      expect(result.id).toBe("refund-1");
    });

    it("should throw NotFoundError when transaction does not exist", async () => {
      mockCreditTransactionFindUnique.mockResolvedValueOnce(null);

      await expect(
        paymentService.createRefundService({
          original_transaction_id: "nonexistent",
        })
      ).rejects.toThrow("Transaction not found");
    });

    it("should throw BadRequestError when transaction already fully refunded", async () => {
      const fullyRefundedTxn = {
        ...mockTransaction,
        amount: new Decimal(-100),
        other_CreditTransaction: [{ amount: new Decimal(100) }], // Already refunded
      };
      mockCreditTransactionFindUnique.mockResolvedValueOnce(fullyRefundedTxn);

      await expect(
        paymentService.createRefundService({
          original_transaction_id: "txn-1",
        })
      ).rejects.toThrow("Transaction has already been fully refunded");
    });

    it("should throw BadRequestError when refund exceeds remaining amount", async () => {
      const partiallyRefundedTxn = {
        ...mockTransaction,
        amount: new Decimal(-100),
        other_CreditTransaction: [{ amount: new Decimal(80) }], // Only 20 remaining
      };
      mockCreditTransactionFindUnique.mockResolvedValueOnce(partiallyRefundedTxn);

      await expect(
        paymentService.createRefundService({
          original_transaction_id: "txn-1",
          amount: 50, // Trying to refund 50 when only 20 remaining
        })
      ).rejects.toThrow("Refund amount exceeds remaining refundable amount");
    });
  });

  // ==========================================================================
  // recordInvoicePaymentService Tests
  // ==========================================================================

  describe("recordInvoicePaymentService", () => {
    it("should record a payment against an invoice", async () => {
      const pendingInvoice = {
        ...mockInvoice,
        status: "SENT" as InvoiceStatus,
        amount_paid: new Decimal(0),
        balance_due: new Decimal(119),
      };

      const mockTx = {
        student: { update: jest.fn() },
        creditTransaction: { create: jest.fn().mockResolvedValue(mockTransaction) },
        trainingInvoice: { update: jest.fn() },
        benefactor: { update: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(pendingInvoice);

      const result = await paymentService.recordInvoicePaymentService({
        invoice_id: "invoice-1",
        amount: 119,
      });

      expect(result.id).toBe("txn-1");
      expect(mockTx.trainingInvoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "PAID",
          }),
        })
      );
    });

    it("should throw NotFoundError when invoice does not exist", async () => {
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(null);

      await expect(
        paymentService.recordInvoicePaymentService({
          invoice_id: "nonexistent",
          amount: 100,
        })
      ).rejects.toThrow("Invoice not found");
    });

    it("should throw BadRequestError for non-positive amount", async () => {
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(mockInvoice);

      await expect(
        paymentService.recordInvoicePaymentService({
          invoice_id: "invoice-1",
          amount: 0,
        })
      ).rejects.toThrow("Payment amount must be positive");
    });

    it("should throw BadRequestError when payment exceeds balance due", async () => {
      const invoiceWithLowBalance = {
        ...mockInvoice,
        balance_due: new Decimal(50),
      };
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(invoiceWithLowBalance);

      await expect(
        paymentService.recordInvoicePaymentService({
          invoice_id: "invoice-1",
          amount: 100, // More than 50 balance due
        })
      ).rejects.toThrow("Payment amount exceeds balance due");
    });

    it("should throw BadRequestError when invoice has no payer", async () => {
      const orphanInvoice = {
        ...mockInvoice,
        student_id: null,
        benefactor_id: null,
      };
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(orphanInvoice);

      await expect(
        paymentService.recordInvoicePaymentService({
          invoice_id: "invoice-1",
          amount: 100,
        })
      ).rejects.toThrow("Invoice must have either a student or benefactor");
    });
  });

  // ==========================================================================
  // getStudentTransactionsService Tests
  // ==========================================================================

  describe("getStudentTransactionsService", () => {
    it("should return transactions for a student", async () => {
      mockCreditTransactionFindMany.mockResolvedValueOnce([mockTransaction]);
      mockCreditTransactionCount.mockResolvedValueOnce(1);

      const result = await paymentService.getStudentTransactionsService("student-1");

      expect(result.transactions).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    it("should apply date filters when provided", async () => {
      const startDate = new Date("2024-01-01");
      const endDate = new Date("2024-12-31");
      mockCreditTransactionFindMany.mockResolvedValueOnce([]);
      mockCreditTransactionCount.mockResolvedValueOnce(0);

      await paymentService.getStudentTransactionsService("student-1", {
        startDate,
        endDate,
      });

      expect(mockCreditTransactionFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            student_id: "student-1",
          }),
        })
      );
    });

    it("should apply type filter when provided", async () => {
      mockCreditTransactionFindMany.mockResolvedValueOnce([]);
      mockCreditTransactionCount.mockResolvedValueOnce(0);

      await paymentService.getStudentTransactionsService("student-1", {
        type: "TOP_UP",
      });

      expect(mockCreditTransactionFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            type: "TOP_UP",
          }),
        })
      );
    });

    it("should apply pagination when provided", async () => {
      mockCreditTransactionFindMany.mockResolvedValueOnce([]);
      mockCreditTransactionCount.mockResolvedValueOnce(0);

      await paymentService.getStudentTransactionsService("student-1", {
        limit: 10,
        offset: 20,
      });

      expect(mockCreditTransactionFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 10,
          skip: 20,
        })
      );
    });
  });

  // ==========================================================================
  // getStudentInvoicesService Tests
  // ==========================================================================

  describe("getStudentInvoicesService", () => {
    it("should return invoices for a student", async () => {
      mockTrainingInvoiceFindMany.mockResolvedValueOnce([mockInvoice]);
      mockTrainingInvoiceCount.mockResolvedValueOnce(1);

      const result = await paymentService.getStudentInvoicesService("student-1");

      expect(result.invoices).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    it("should apply status filter when provided", async () => {
      mockTrainingInvoiceFindMany.mockResolvedValueOnce([]);
      mockTrainingInvoiceCount.mockResolvedValueOnce(0);

      await paymentService.getStudentInvoicesService("student-1", {
        status: "PAID",
      });

      expect(mockTrainingInvoiceFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "PAID",
          }),
        })
      );
    });

    it("should order invoices by issue_date descending", async () => {
      mockTrainingInvoiceFindMany.mockResolvedValueOnce([]);
      mockTrainingInvoiceCount.mockResolvedValueOnce(0);

      await paymentService.getStudentInvoicesService("student-1");

      expect(mockTrainingInvoiceFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { issue_date: "desc" },
        })
      );
    });
  });

  // ==========================================================================
  // updateInvoiceService Tests
  // ==========================================================================

  describe("updateInvoiceService", () => {
    it("should update a DRAFT invoice", async () => {
      const mockTx = {
        trainingInvoice: {
          update: jest.fn().mockResolvedValue({ ...mockInvoice, note: "Updated note" }),
        },
        invoiceAuditLog: { create: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(mockInvoice);

      const result = await paymentService.updateInvoiceService("invoice-1", {
        notes: "Updated note",
        student_id: "student-1",
        line_items: [],
      });

      expect(mockTx.trainingInvoice.update).toHaveBeenCalled();
    });

    it("should throw NotFoundError when invoice does not exist", async () => {
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(null);

      await expect(
        paymentService.updateInvoiceService("nonexistent", {
          notes: "Test",
          student_id: "student-1",
          line_items: [],
        })
      ).rejects.toThrow("Invoice not found");
    });

    it("should throw BadRequestError when invoice is not DRAFT", async () => {
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce({
        ...mockInvoice,
        status: "SENT" as InvoiceStatus,
      });

      await expect(
        paymentService.updateInvoiceService("invoice-1", {
          notes: "Test",
          student_id: "student-1",
          line_items: [],
        })
      ).rejects.toThrow("Only DRAFT invoices can be edited");
    });
  });

  // ==========================================================================
  // finalizeInvoiceService Tests
  // ==========================================================================

  describe("finalizeInvoiceService", () => {
    it("should finalize a DRAFT invoice to SENT", async () => {
      const invoiceWithItems = {
        ...mockInvoice,
        invoice_line_items: [{ id: "item-1", description: "Test" }],
      };
      const mockTx = {
        trainingInvoice: {
          update: jest.fn().mockResolvedValue({ ...invoiceWithItems, status: "SENT" }),
        },
        invoiceAuditLog: { create: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(invoiceWithItems);

      const result = await paymentService.finalizeInvoiceService("invoice-1");

      expect(result.invoice.status).toBe("SENT");
    });

    it("should throw NotFoundError when invoice does not exist", async () => {
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(null);

      await expect(paymentService.finalizeInvoiceService("nonexistent")).rejects.toThrow(
        "Invoice not found"
      );
    });

    it("should throw BadRequestError when invoice is not DRAFT", async () => {
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce({
        ...mockInvoice,
        status: "SENT" as InvoiceStatus,
      });

      await expect(paymentService.finalizeInvoiceService("invoice-1")).rejects.toThrow(
        "Only DRAFT invoices can be finalized"
      );
    });

    it("should throw BadRequestError when invoice has no line items", async () => {
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce({
        ...mockInvoice,
        invoice_line_items: [],
      });

      await expect(paymentService.finalizeInvoiceService("invoice-1")).rejects.toThrow(
        "Invoice must have at least one line item"
      );
    });
  });

  // ==========================================================================
  // voidInvoiceService Tests
  // ==========================================================================

  describe("voidInvoiceService", () => {
    it("should void an invoice", async () => {
      const mockTx = {
        creditTransaction: { create: jest.fn() },
        trainingInvoice: {
          update: jest.fn().mockResolvedValue({ ...mockInvoice, status: "VOID" }),
        },
        invoiceAuditLog: { create: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce({
        ...mockInvoice,
        status: "SENT" as InvoiceStatus,
        credit_transactions: [],
      });

      const result = await paymentService.voidInvoiceService("invoice-1", "Customer request");

      expect(result.status).toBe("VOID");
    });

    it("should throw NotFoundError when invoice does not exist", async () => {
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(null);

      await expect(
        paymentService.voidInvoiceService("nonexistent", "Test reason")
      ).rejects.toThrow("Invoice not found");
    });

    it("should throw BadRequestError when invoice is already voided", async () => {
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce({
        ...mockInvoice,
        status: "VOID" as InvoiceStatus,
      });

      await expect(paymentService.voidInvoiceService("invoice-1", "Test reason")).rejects.toThrow(
        "Invoice is already voided"
      );
    });

    it("should reverse payments when voiding invoice with payments", async () => {
      const paidInvoice = {
        ...mockInvoice,
        status: "PAID" as InvoiceStatus,
        amount_paid: new Decimal(50),
        credit_transactions: [],
      };
      const mockTx = {
        creditTransaction: { create: jest.fn() },
        trainingInvoice: {
          update: jest.fn().mockResolvedValue({ ...paidInvoice, status: "VOID" }),
        },
        invoiceAuditLog: { create: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(paidInvoice);

      await paymentService.voidInvoiceService("invoice-1", "Customer request");

      expect(mockTx.creditTransaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: "ADJUSTMENT",
            amount: new Decimal(50),
          }),
        })
      );
    });
  });

  // ==========================================================================
  // Constants Tests
  // ==========================================================================

  describe("Constants", () => {
    it("should export default credit limit", () => {
      expect(paymentService.DEFAULT_CREDIT_LIMIT.toNumber()).toBe(500);
    });

    it("should export default benefactor credit limit", () => {
      expect(paymentService.DEFAULT_BENEFACTOR_CREDIT_LIMIT.toNumber()).toBe(2000);
    });

    it("should export German tax rate", () => {
      expect(paymentService.TAX_RATE.toNumber()).toBe(0.19);
    });
  });
});
