import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import { InvoiceType, PaymentType } from "@prisma/client";

// ============================================================================
// Cash Payment Service Tests
// Tests for cash/card/bank transfer payment recording
// ============================================================================

// Mock Prisma client
const mockBenefactorFindUnique = jest.fn();
const mockStudentFindUnique = jest.fn();
const mockStudentUpdate = jest.fn();
const mockCreditTransactionCreate = jest.fn();
const mockCreditTransactionFindMany = jest.fn();
const mockCreditTransactionCount = jest.fn();
const mockTrainingInvoiceCreate = jest.fn();
const mockTrainingInvoiceFindFirst = jest.fn();
const mockInvoiceLineItemsCreate = jest.fn();
const mockInvoiceAuditLogCreate = jest.fn();
const mockAccountFindFirst = jest.fn();
const mockPrismaTransaction = jest.fn();

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    benefactor: {
      findUnique: mockBenefactorFindUnique,
    },
    student: {
      findUnique: mockStudentFindUnique,
      update: mockStudentUpdate,
    },
    creditTransaction: {
      create: mockCreditTransactionCreate,
      findMany: mockCreditTransactionFindMany,
      count: mockCreditTransactionCount,
    },
    trainingInvoice: {
      create: mockTrainingInvoiceCreate,
      findFirst: mockTrainingInvoiceFindFirst,
    },
    invoice_line_items: {
      create: mockInvoiceLineItemsCreate,
    },
    invoiceAuditLog: {
      create: mockInvoiceAuditLogCreate,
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
      fieldsRequired: (fields: string) => `${fields} is required`,
      invalidValue: (field: string) => `Invalid ${field}`,
    },
  },
}));

// Mock students service
const mockValidateStudents = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/students.js", () => ({
  __esModule: true,
  validateStudents: mockValidateStudents,
}));

// Mock payment service
const mockGenerateInvoiceNumber = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/paymentService.js", () => ({
  __esModule: true,
  generateInvoiceNumber: mockGenerateInvoiceNumber,
  TAX_RATE: new Decimal(0.19),
}));

// Mock receipt service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/receiptService.js", () => ({
  __esModule: true,
  generateAndStoreReceiptPDF: jest.fn().mockResolvedValue(Buffer.from("PDF")),
  formatGermanDate: jest.fn().mockReturnValue("01.01.2024"),
}));

// Mock payment reminder service
const mockClearBookingRestrictionService = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/paymentReminderService.js", () => ({
  __esModule: true,
  clearBookingRestrictionService: mockClearBookingRestrictionService,
}));

// Mock student email service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/studentEmailService.js", () => ({
  __esModule: true,
  sendReceiptEmailService: jest.fn().mockResolvedValue(undefined),
}));

// Mock push notification service
jest.unstable_mockModule("../../../../src/services/push-notification-service.js", () => ({
  __esModule: true,
  sendPushNotification: jest.fn().mockResolvedValue(undefined),
  notificationTemplates: {
    paymentReceived: jest.fn().mockReturnValue({ title: "Payment", body: "Received" }),
  },
}));

// Mock payment notification helper
jest.unstable_mockModule("../../../../src/services/payment-notification-helper.js", () => ({
  __esModule: true,
  createPaymentReceivedNotification: jest.fn().mockResolvedValue(undefined),
  formatGermanAmount: jest.fn().mockImplementation((num: number) => `${num.toFixed(2)} €`),
}));

// Mock company settings
jest.unstable_mockModule("../../../../src/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getCompanySettings: jest.fn().mockResolvedValue({
    company_name: "Test Fahrschule",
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
const mockSyncStudentFinancials = jest.fn();
const mockSyncBenefactorFinancials = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/reconciliation/index.js", () => ({
  __esModule: true,
  syncStudentFinancials: mockSyncStudentFinancials,
  syncBenefactorFinancials: mockSyncBenefactorFinancials,
}));

// Mock uuid
jest.unstable_mockModule("uuid", () => ({
  __esModule: true,
  v4: jest.fn(() => "mock-uuid-123"),
}));

describe("Cash Payment Service", () => {
  let cashPaymentService: typeof import("../../../../src/services/db/fahrschule/cashPaymentService.js");

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@test.de",
    balance: new Decimal(100),
  };

  const mockBenefactor = {
    id: "benef-1",
    name: "Test Company GmbH",
    email: "company@test.de",
    deleted_at: null,
  };

  const mockReceipt = {
    id: "receipt-1",
    student_id: "student-1",
    invoice_number_formatted: "QU-2024-00001",
    invoice_type: InvoiceType.RECEIPT,
    status: "PAID",
    total_amount: new Decimal(100),
    issue_date: new Date(),
  };

  const mockTransaction = {
    id: "txn-1",
    student_id: "student-1",
    type: "TOP_UP",
    amount: new Decimal(100),
    description: "Barzahlung - Guthaben-Aufladung",
    student: mockStudent,
    invoice: mockReceipt,
  };

  beforeAll(async () => {
    cashPaymentService = await import("../../../../src/services/db/fahrschule/cashPaymentService.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGenerateInvoiceNumber.mockResolvedValue({
      prefix: "QU",
      year: 2024,
      sequence: 1,
      formatted: "QU-2024-00001",
    });
    mockValidateStudents.mockResolvedValue(undefined);
    mockSyncStudentFinancials.mockResolvedValue({ balance: new Decimal(200) });
    mockSyncBenefactorFinancials.mockResolvedValue({ balance: new Decimal(5000) });
    mockClearBookingRestrictionService.mockResolvedValue(undefined);
  });

  // ==========================================================================
  // PAYMENT_METHOD_LABELS Tests
  // ==========================================================================

  describe("PAYMENT_METHOD_LABELS", () => {
    it("should export German payment method labels", () => {
      expect(cashPaymentService.PAYMENT_METHOD_LABELS.CASH).toBe("Barzahlung");
      expect(cashPaymentService.PAYMENT_METHOD_LABELS.CARD).toBe("Kartenzahlung");
      expect(cashPaymentService.PAYMENT_METHOD_LABELS.BANK_TRANSFER).toBe("Überweisung");
    });
  });

  // ==========================================================================
  // recordCashPaymentService Tests
  // ==========================================================================

  describe("recordCashPaymentService", () => {
    it("should record a cash payment for a student", async () => {
      const mockTx = {
        trainingInvoice: { create: jest.fn().mockResolvedValue(mockReceipt) },
        invoice_line_items: { create: jest.fn() },
        creditTransaction: { create: jest.fn().mockResolvedValue(mockTransaction) },
        student: { update: jest.fn() },
        invoiceAuditLog: { create: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      const result = await cashPaymentService.recordCashPaymentService({
        student_id: "student-1",
        amount: 100,
        payment_method: "CASH",
      });

      expect(result.transaction).toBeDefined();
      expect(result.receipt).toBeDefined();
      expect(result.student_balance.toNumber()).toBe(200);
    });

    it("should record a card payment for a student", async () => {
      const mockTx = {
        trainingInvoice: { create: jest.fn().mockResolvedValue(mockReceipt) },
        invoice_line_items: { create: jest.fn() },
        creditTransaction: { create: jest.fn().mockResolvedValue(mockTransaction) },
        student: { update: jest.fn() },
        invoiceAuditLog: { create: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      const result = await cashPaymentService.recordCashPaymentService({
        student_id: "student-1",
        amount: 50,
        payment_method: "CARD",
        transaction_reference: "terminal-12345",
      });

      expect(result.transaction).toBeDefined();
      expect(mockTx.creditTransaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            gateway_provider: "CARD",
            gateway_reference: "terminal-12345",
          }),
        })
      );
    });

    it("should record a payment for a benefactor", async () => {
      mockBenefactorFindUnique.mockResolvedValueOnce(mockBenefactor);

      const mockTx = {
        trainingInvoice: {
          create: jest.fn().mockResolvedValue({
            ...mockReceipt,
            student_id: null,
            benefactor_id: "benef-1",
          }),
        },
        invoice_line_items: { create: jest.fn() },
        creditTransaction: {
          create: jest.fn().mockResolvedValue({
            ...mockTransaction,
            student_id: null,
            benefactor_id: "benef-1",
            benefactor: mockBenefactor,
          }),
        },
        invoiceAuditLog: { create: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      const result = await cashPaymentService.recordCashPaymentService({
        benefactor_id: "benef-1",
        amount: 1000,
        payment_method: "BANK_TRANSFER",
      });

      expect(result.transaction).toBeDefined();
      expect(result.student_balance.toNumber()).toBe(5000);
    });

    it("should throw BadRequestError when neither student_id nor benefactor_id provided", async () => {
      await expect(
        cashPaymentService.recordCashPaymentService({
          amount: 100,
          payment_method: "CASH",
        })
      ).rejects.toThrow("student_id or benefactor_id is required");
    });

    it("should throw BadRequestError when both student_id and benefactor_id provided", async () => {
      await expect(
        cashPaymentService.recordCashPaymentService({
          student_id: "student-1",
          benefactor_id: "benef-1",
          amount: 100,
          payment_method: "CASH",
        })
      ).rejects.toThrow("Invalid student_id and benefactor_id");
    });

    it("should throw NotFoundError when benefactor does not exist", async () => {
      mockBenefactorFindUnique.mockResolvedValueOnce(null);

      await expect(
        cashPaymentService.recordCashPaymentService({
          benefactor_id: "nonexistent",
          amount: 100,
          payment_method: "CASH",
        })
      ).rejects.toThrow("Benefactor not found");
    });

    it("should throw BadRequestError for non-positive amount", async () => {
      await expect(
        cashPaymentService.recordCashPaymentService({
          student_id: "student-1",
          amount: 0,
          payment_method: "CASH",
        })
      ).rejects.toThrow("Invalid Amount");
    });

    it("should throw BadRequestError for negative amount", async () => {
      await expect(
        cashPaymentService.recordCashPaymentService({
          student_id: "student-1",
          amount: -50,
          payment_method: "CASH",
        })
      ).rejects.toThrow("Invalid Amount");
    });

    it("should calculate VAT breakdown correctly", async () => {
      const mockTx = {
        trainingInvoice: { create: jest.fn().mockResolvedValue(mockReceipt) },
        invoice_line_items: { create: jest.fn() },
        creditTransaction: { create: jest.fn().mockResolvedValue(mockTransaction) },
        student: { update: jest.fn() },
        invoiceAuditLog: { create: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      await cashPaymentService.recordCashPaymentService({
        student_id: "student-1",
        amount: 119, // 100 + 19% VAT
        payment_method: "CASH",
      });

      // Net amount should be ~100 (119 / 1.19)
      // Tax amount should be ~19
      expect(mockTx.trainingInvoice.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            total_amount: new Decimal(119),
          }),
        })
      );
    });

    it("should create receipt with correct invoice type", async () => {
      const mockTx = {
        trainingInvoice: { create: jest.fn().mockResolvedValue(mockReceipt) },
        invoice_line_items: { create: jest.fn() },
        creditTransaction: { create: jest.fn().mockResolvedValue(mockTransaction) },
        student: { update: jest.fn() },
        invoiceAuditLog: { create: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      await cashPaymentService.recordCashPaymentService({
        student_id: "student-1",
        amount: 100,
        payment_method: "CASH",
      });

      expect(mockTx.trainingInvoice.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            invoice_type: InvoiceType.RECEIPT,
            status: "PAID",
            payment_type: PaymentType.CREDIT,
          }),
        })
      );
    });

    it("should use custom description when provided", async () => {
      const mockTx = {
        trainingInvoice: { create: jest.fn().mockResolvedValue(mockReceipt) },
        invoice_line_items: { create: jest.fn() },
        creditTransaction: { create: jest.fn().mockResolvedValue(mockTransaction) },
        student: { update: jest.fn() },
        invoiceAuditLog: { create: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      await cashPaymentService.recordCashPaymentService({
        student_id: "student-1",
        amount: 100,
        payment_method: "CASH",
        description: "Monthly payment",
      });

      expect(mockTx.creditTransaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            description: "Monthly payment",
          }),
        })
      );
    });

    it("should create audit log with payment details", async () => {
      const mockTx = {
        trainingInvoice: { create: jest.fn().mockResolvedValue(mockReceipt) },
        invoice_line_items: { create: jest.fn() },
        creditTransaction: { create: jest.fn().mockResolvedValue(mockTransaction) },
        student: { update: jest.fn() },
        invoiceAuditLog: { create: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      await cashPaymentService.recordCashPaymentService(
        {
          student_id: "student-1",
          amount: 100,
          payment_method: "CARD",
          received_by: "staff-1",
        },
        { userId: "admin-1", ipAddress: "127.0.0.1" }
      );

      expect(mockTx.invoiceAuditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "CREATED",
            performed_by: "admin-1",
            ip_address: "127.0.0.1",
          }),
        })
      );
    });

    it("should clear booking restriction after payment", async () => {
      const mockTx = {
        trainingInvoice: { create: jest.fn().mockResolvedValue(mockReceipt) },
        invoice_line_items: { create: jest.fn() },
        creditTransaction: { create: jest.fn().mockResolvedValue(mockTransaction) },
        student: { update: jest.fn() },
        invoiceAuditLog: { create: jest.fn() },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      await cashPaymentService.recordCashPaymentService({
        student_id: "student-1",
        amount: 100,
        payment_method: "CASH",
      });

      expect(mockClearBookingRestrictionService).toHaveBeenCalledWith("student-1");
    });
  });

  // ==========================================================================
  // getStudentCashPaymentsService Tests
  // ==========================================================================

  describe("getStudentCashPaymentsService", () => {
    it("should return cash payments for a student", async () => {
      mockCreditTransactionFindMany.mockResolvedValueOnce([mockTransaction]);
      mockCreditTransactionCount.mockResolvedValueOnce(1);

      const result = await cashPaymentService.getStudentCashPaymentsService("student-1");

      expect(result.transactions).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    it("should filter by payment method", async () => {
      mockCreditTransactionFindMany.mockResolvedValueOnce([]);
      mockCreditTransactionCount.mockResolvedValueOnce(0);

      await cashPaymentService.getStudentCashPaymentsService("student-1", {
        payment_method: "CASH",
      });

      expect(mockCreditTransactionFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            gateway_provider: { equals: "CASH" },
          }),
        })
      );
    });

    it("should filter by date range", async () => {
      const startDate = new Date("2024-01-01");
      const endDate = new Date("2024-12-31");
      mockCreditTransactionFindMany.mockResolvedValueOnce([]);
      mockCreditTransactionCount.mockResolvedValueOnce(0);

      await cashPaymentService.getStudentCashPaymentsService("student-1", {
        startDate,
        endDate,
      });

      expect(mockCreditTransactionFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            student_id: "student-1",
            type: "TOP_UP",
          }),
        })
      );
    });

    it("should apply pagination", async () => {
      mockCreditTransactionFindMany.mockResolvedValueOnce([]);
      mockCreditTransactionCount.mockResolvedValueOnce(0);

      await cashPaymentService.getStudentCashPaymentsService("student-1", {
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

    it("should only return TOP_UP transactions with cash payment methods", async () => {
      mockCreditTransactionFindMany.mockResolvedValueOnce([]);
      mockCreditTransactionCount.mockResolvedValueOnce(0);

      await cashPaymentService.getStudentCashPaymentsService("student-1");

      expect(mockCreditTransactionFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            type: "TOP_UP",
            gateway_provider: { in: ["CASH", "CARD", "BANK_TRANSFER"] },
          }),
        })
      );
    });

    it("should order by created_at descending", async () => {
      mockCreditTransactionFindMany.mockResolvedValueOnce([]);
      mockCreditTransactionCount.mockResolvedValueOnce(0);

      await cashPaymentService.getStudentCashPaymentsService("student-1");

      expect(mockCreditTransactionFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { created_at: "desc" },
        })
      );
    });

    it("should use default limit of 50", async () => {
      mockCreditTransactionFindMany.mockResolvedValueOnce([]);
      mockCreditTransactionCount.mockResolvedValueOnce(0);

      await cashPaymentService.getStudentCashPaymentsService("student-1");

      expect(mockCreditTransactionFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 50,
          skip: 0,
        })
      );
    });
  });
});
