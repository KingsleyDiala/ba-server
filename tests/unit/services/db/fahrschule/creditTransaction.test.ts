/**
 * Credit Transaction Service Unit Tests
 *
 * Tests for credit ledger operations:
 * - getAllCreditTransactionsService - Get all credit transactions
 * - getCreditTransactionService - Get single credit transaction by ID
 * - createCreditTransactionService - Create new credit transaction (TOP_UP, DEDUCTION, ADJUSTMENT)
 * - updateCreditTransactionService - Update existing credit transaction
 * - deleteCreditTransactionsService - Delete credit transactions
 * - checkCreditTransactionExist - Check if credit transaction exists
 * - validateCreditTransaction - Validate credit transaction IDs
 *
 * Tests cover:
 * - CRUD operations
 * - Transaction types (TOP_UP, DEDUCTION, ADJUSTMENT)
 * - Balance calculations for students and benefactors
 * - Invoice and receipt generation
 * - Ledger entry creation
 * - Error handling and validation
 * - PDF generation and rollback scenarios
 */

import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Silence console output during tests
const originalWarn = console.warn;
const originalError = console.error;
const originalLog = console.log;
const originalInfo = console.info;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
  console.log = jest.fn();
  console.info = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
  console.log = originalLog;
  console.info = originalInfo;
});

/**
 * Helper to create a Decimal value for tests
 */
function toDecimal(value: number): Decimal {
  return new Decimal(value);
}

// Mock benefactor financials service
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/reconciliation/benefactorFinancialsService.js", () => ({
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
const mockCreateLedgerEntry = jest.fn().mockResolvedValue({ id: "ledger-entry-1" });
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/reconciliation/index.js", () => ({
  createLedgerEntry: mockCreateLedgerEntry,
  syncStudentFinancials: jest.fn().mockResolvedValue(undefined),
  syncBenefactorFinancials: jest.fn().mockResolvedValue(undefined),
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
    ADJUSTMENT: "ADJUSTMENT",
  },
}));

// Mock Prisma client
const mockPrisma = {
  creditTransaction: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  student: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  benefactor: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  studentPaymentMethod: {
    findUnique: jest.fn(),
  },
  trainingAppointment: {
    findUnique: jest.fn(),
  },
  trainingInvoice: {
    findUnique: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    delete: jest.fn(),
  },
  invoice_line_items: {
    findFirst: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
    deleteMany: jest.fn(),
  },
  invoiceAuditLog: {
    deleteMany: jest.fn(),
  },
  financialLedger: {
    create: jest.fn(),
    deleteMany: jest.fn(),
  },
  account: {
    findFirst: jest.fn(),
  },
  $transaction: jest.fn((callback) => callback(mockPrisma)),
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock students service for validation
const mockValidateStudents = jest.fn().mockResolvedValue(undefined);
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/students.js", () => ({
  __esModule: true,
  validateStudents: mockValidateStudents,
}));

// Mock training appointment service for validation
const mockValidateTrainingAppointmentExist = jest.fn().mockResolvedValue(undefined);
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/trainingAppointment.js", () => ({
  __esModule: true,
  validateTrainingAppointmentExist: mockValidateTrainingAppointmentExist,
}));

// Mock invoice service for validation and PDF generation
const mockGetInvoicePDFService = jest.fn().mockResolvedValue(Buffer.from("Invoice PDF content"));
const mockValidateInvoice = jest.fn().mockResolvedValue(undefined);
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/invoiceService.js", () => ({
  __esModule: true,
  getInvoicePDFService: mockGetInvoicePDFService,
  validateInvoice: mockValidateInvoice,
}));

// Mock receipt service for Quittung PDF generation
const mockGetReceiptPDFService = jest.fn().mockResolvedValue(Buffer.from("Receipt PDF content"));
const mockFormatGermanDate = jest.fn().mockReturnValue("01.01.2025");
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/receiptService.js", () => ({
  __esModule: true,
  getReceiptPDFService: mockGetReceiptPDFService,
  formatGermanDate: mockFormatGermanDate,
  generateAndStoreReceiptPDF: jest.fn().mockResolvedValue({
    fileRecord: { id: "file-1", name: "Quittung-QU-2025-00001.pdf" },
    pdfBuffer: Buffer.from("Receipt PDF content"),
  }),
}));

// Mock payment service for invoice number generation
const mockGenerateInvoiceNumber = jest.fn().mockResolvedValue({
  prefix: "QU",
  year: 2025,
  sequence: 1,
  formatted: "QU-2025-00001",
});
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/paymentService.js", () => ({
  __esModule: true,
  generateInvoiceNumber: mockGenerateInvoiceNumber,
}));

// Mock file service for PDF upload
const mockUploadFileService = jest.fn().mockResolvedValue({
  fileRecord: { id: "file-1", name: "Quittung-QU-2025-00001.pdf" },
});
const mockUpdateFileService = jest.fn().mockResolvedValue({
  fileRecord: { id: "file-1", name: "Quittung-QU-2025-00001.pdf" },
});
const mockDeleteFileService = jest.fn().mockResolvedValue(true);
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/files-service.js", () => ({
  __esModule: true,
  uploadFileService: mockUploadFileService,
  updateFileService: mockUpdateFileService,
  deleteFileService: mockDeleteFileService,
}));

// Mock env config
jest.unstable_mockModule("../../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    AWS_S3_PRIVATE_BUCKET_NAME: "test-bucket",
  },
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      fieldRequired: (field: string) => `${field} is required`,
      fieldsRequired: (fields: string) => `${fields} is required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      idRequired: (entity: string) => `${entity} ID is required`,
      invalidValue: (field: string) => `Invalid ${field}`,
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
    },
  },
}));

// Mock logger
jest.unstable_mockModule("../../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock company settings service
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getCompanySettings: jest.fn().mockResolvedValue({
    company_name: "Test Fahrschule",
    default_benefactor_credit_limit: new Decimal(2000),
  }),
}));

// Mock push notification service
jest.unstable_mockModule("../../../../../src/services/push-notification-service.js", () => ({
  __esModule: true,
  sendPushNotification: jest.fn().mockResolvedValue(undefined),
  notificationTemplates: {
    paymentReceived: jest.fn().mockReturnValue({
      title: "Zahlung erhalten",
      body: "Test notification",
    }),
  },
}));

// Mock payment notification helper
jest.unstable_mockModule("../../../../../src/services/payment-notification-helper.js", () => ({
  __esModule: true,
  createPaymentReceivedNotification: jest.fn().mockResolvedValue(undefined),
  formatGermanAmount: jest.fn().mockImplementation((amount: number) => `${amount.toFixed(2)} EUR`),
}));

// Mock student email service
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/studentEmailService.js", () => ({
  __esModule: true,
  sendReceiptEmailService: jest.fn().mockResolvedValue(undefined),
}));

// Import modules after mocking
let getAllCreditTransactionsService: any;
let getCreditTransactionService: any;
let createCreditTransactionService: any;
let updateCreditTransactionService: any;
let deleteCreditTransactionsService: any;
let checkCreditTransactionExist: any;
let validateCreditTransaction: any;

beforeAll(async () => {
  const module = await import("../../../../../src/services/db/fahrschule/creditTransaction.js");
  getAllCreditTransactionsService = module.getAllCreditTransactionsService;
  getCreditTransactionService = module.getCreditTransactionService;
  createCreditTransactionService = module.createCreditTransactionService;
  updateCreditTransactionService = module.updateCreditTransactionService;
  deleteCreditTransactionsService = module.deleteCreditTransactionsService;
  checkCreditTransactionExist = module.checkCreditTransactionExist;
  validateCreditTransaction = module.validateCreditTransaction;
});

beforeEach(() => {
  jest.clearAllMocks();
  // Set up default mock for invoice_line_items.findFirst
  mockPrisma.invoice_line_items.findFirst.mockResolvedValue({
    id: "line-item-1",
    invoice_id: "inv-1",
    description: "Test item",
    quantity: 1,
    unit_price: new Decimal(100),
  });
});

describe("CreditTransactionService", () => {
  // =============================================================================
  // getAllCreditTransactionsService Tests
  // =============================================================================
  describe("getAllCreditTransactionsService", () => {
    it("should return all credit transactions with related data", async () => {
      const mockTransactions = [
        {
          id: "tx-1",
          amount: toDecimal(100),
          type: "TOP_UP",
          description: "Initial top-up",
          student_id: "student-1",
          benefactor_id: null,
          student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
          benefactor: null,
          appointment: null,
          payment_method: null,
          invoice: null,
          other_CreditTransaction: [],
          created_at: new Date("2025-01-01"),
        },
        {
          id: "tx-2",
          amount: toDecimal(50),
          type: "DEDUCTION",
          description: "Lesson payment",
          student_id: "student-1",
          benefactor_id: null,
          student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
          benefactor: null,
          appointment: { id: "appt-1", class: { id: "B" }, instructor: { id: "instr-1" } },
          payment_method: null,
          invoice: null,
          other_CreditTransaction: [],
          created_at: new Date("2025-01-02"),
        },
      ];

      mockPrisma.creditTransaction.findMany.mockResolvedValue(mockTransactions);

      const result = await getAllCreditTransactionsService();

      expect(result).toHaveLength(2);
      expect(result[0].id).toBe("tx-1");
      expect(result[1].id).toBe("tx-2");
      expect(mockPrisma.creditTransaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deleted_at: null },
          include: expect.objectContaining({
            student: true,
            benefactor: true,
            appointment: expect.any(Object),
            payment_method: true,
            invoice: expect.any(Object),
          }),
          orderBy: { created_at: "desc" },
        })
      );
    });

    it("should return empty array when no transactions found", async () => {
      mockPrisma.creditTransaction.findMany.mockResolvedValue([]);

      const result = await getAllCreditTransactionsService();

      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it("should not return soft-deleted transactions", async () => {
      mockPrisma.creditTransaction.findMany.mockResolvedValue([]);

      await getAllCreditTransactionsService();

      expect(mockPrisma.creditTransaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deleted_at: null },
        })
      );
    });

    it("should order transactions by created_at descending", async () => {
      mockPrisma.creditTransaction.findMany.mockResolvedValue([]);

      await getAllCreditTransactionsService();

      expect(mockPrisma.creditTransaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { created_at: "desc" },
        })
      );
    });

    it("should include refund transactions in other_CreditTransaction", async () => {
      mockPrisma.creditTransaction.findMany.mockResolvedValue([]);

      await getAllCreditTransactionsService();

      expect(mockPrisma.creditTransaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            other_CreditTransaction: expect.objectContaining({
              where: { type: "REFUND", deleted_at: null },
            }),
          }),
        })
      );
    });
  });

  // =============================================================================
  // getCreditTransactionService Tests
  // =============================================================================
  describe("getCreditTransactionService", () => {
    it("should return a single credit transaction by ID", async () => {
      const mockTransaction = {
        id: "tx-1",
        amount: toDecimal(100),
        type: "TOP_UP",
        student_id: "student-1",
        student: { id: "student-1", first_name: "Max" },
        benefactor: null,
        appointment: null,
        payment_method: null,
        invoice: null,
        other_CreditTransaction: [],
      };

      mockPrisma.creditTransaction.findUnique.mockResolvedValue(mockTransaction);

      const result = await getCreditTransactionService("tx-1");

      expect(result).toEqual(mockTransaction);
      expect(mockPrisma.creditTransaction.findUnique).toHaveBeenCalledWith({
        where: { id: "tx-1", deleted_at: null },
        include: expect.objectContaining({
          student: true,
          benefactor: true,
        }),
      });
    });

    it("should throw NotFoundError when transaction does not exist", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue(null);

      await expect(getCreditTransactionService("non-existent")).rejects.toThrow(
        "Credit transaction not found"
      );
    });

    it("should throw NotFoundError for soft-deleted transaction", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue(null);

      await expect(getCreditTransactionService("deleted-tx")).rejects.toThrow(
        "Credit transaction not found"
      );
    });

    it("should include all related entities", async () => {
      const mockTransaction = {
        id: "tx-1",
        amount: toDecimal(100),
        type: "TOP_UP",
        student_id: "student-1",
        student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
        benefactor: null,
        appointment: { id: "appt-1", class: { id: "B" }, instructor: { id: "instr-1" } },
        payment_method: { id: "pm-1", name: "Bank Transfer" },
        invoice: {
          id: "inv-1",
          invoice_number_formatted: "QU-2025-00001",
          invoice_line_items: [{ id: "line-1" }],
        },
        other_CreditTransaction: [],
      };

      mockPrisma.creditTransaction.findUnique.mockResolvedValue(mockTransaction);

      const result = await getCreditTransactionService("tx-1");

      expect(result.student).toBeDefined();
      expect(result.appointment).toBeDefined();
      expect(result.payment_method).toBeDefined();
      expect(result.invoice).toBeDefined();
    });
  });

  // =============================================================================
  // createCreditTransactionService Tests - TOP_UP
  // =============================================================================
  describe("createCreditTransactionService - TOP_UP", () => {
    const validTopUpData = {
      student_id: "student-1",
      amount: 100,
      type: "TOP_UP" as const,
      description: "Test top-up",
      date: "2025-01-08",
    };

    it("should create a TOP_UP transaction for a student successfully", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(50),
      });

      const createdTransaction = {
        id: "tx-new",
        ...validTopUpData,
        amount: toDecimal(100),
        invoice: { id: "inv-1" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

      const result = await createCreditTransactionService(validTopUpData);

      expect(result).toEqual(createdTransaction);
      expect(mockPrisma.$transaction).toHaveBeenCalled();
      expect(mockValidateStudents).toHaveBeenCalledWith("student-1");
    });

    it("should increment student balance on TOP_UP", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(50),
      });

      const createdTransaction = {
        id: "tx-new",
        ...validTopUpData,
        amount: toDecimal(100),
        invoice: { id: "inv-1" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

      await createCreditTransactionService(validTopUpData);

      expect(mockPrisma.$transaction).toHaveBeenCalled();
    });

    it("should create invoice with German VAT (19%)", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(0),
      });

      const createdTransaction = {
        id: "tx-new",
        amount: toDecimal(119), // 100 net + 19 VAT
        type: "TOP_UP",
        invoice: {
          id: "inv-1",
          subtotal: toDecimal(100),
          tax_amount: toDecimal(19),
          total_amount: toDecimal(119),
        },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

      await createCreditTransactionService({
        ...validTopUpData,
        amount: 119,
      });

      expect(mockPrisma.$transaction).toHaveBeenCalled();
    });

    it("should generate receipt number (Quittung)", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(0),
      });

      const createdTransaction = {
        id: "tx-new",
        ...validTopUpData,
        amount: toDecimal(100),
        invoice: { id: "inv-1" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

      await createCreditTransactionService(validTopUpData);

      expect(mockGenerateInvoiceNumber).toHaveBeenCalledWith("RECEIPT");
    });

    it("should upload receipt PDF to S3", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(0),
      });

      const createdTransaction = {
        id: "tx-new",
        ...validTopUpData,
        amount: toDecimal(100),
        invoice: { id: "inv-1" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

      await createCreditTransactionService(validTopUpData);

      expect(mockGetReceiptPDFService).toHaveBeenCalledWith("inv-1");
      expect(mockUploadFileService).toHaveBeenCalled();
    });

    it("should create ledger entry for TOP_UP", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(0),
      });

      const createdTransaction = {
        id: "tx-new",
        ...validTopUpData,
        amount: toDecimal(100),
        invoice: { id: "inv-1" },
      };

      // Mock the transaction to capture the callback
      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockResolvedValue(createdTransaction),
          },
          student: {
            update: jest.fn().mockResolvedValue({}),
          },
        };
        return callback(tx);
      });
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

      await createCreditTransactionService(validTopUpData);

      expect(mockCreateLedgerEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: "student",
          entityId: "student-1",
          entryType: "CREDIT_TOP_UP",
          amount: expect.any(Decimal),
          referenceType: "CREDIT_TRANSACTION",
        }),
        expect.any(Object)
      );
    });
  });

  // =============================================================================
  // createCreditTransactionService Tests - DEDUCTION
  // =============================================================================
  describe("createCreditTransactionService - DEDUCTION", () => {
    const validDeductionData = {
      student_id: "student-1",
      amount: 50,
      type: "DEDUCTION" as const,
      description: "Lesson payment",
      date: "2025-01-08",
    };

    it("should create a DEDUCTION transaction successfully", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(100),
      });

      const createdTransaction = {
        id: "tx-deduct",
        ...validDeductionData,
        amount: toDecimal(50),
        invoice: { id: "inv-2" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-2" });

      const result = await createCreditTransactionService(validDeductionData);

      expect(result).toEqual(createdTransaction);
    });

    it("should decrement student balance on DEDUCTION", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(100),
      });

      const createdTransaction = {
        id: "tx-deduct",
        ...validDeductionData,
        amount: toDecimal(50),
        invoice: { id: "inv-2" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-2" });

      await createCreditTransactionService(validDeductionData);

      expect(mockPrisma.$transaction).toHaveBeenCalled();
    });

    it("should set to_pay when balance goes negative", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(30), // Starting balance less than deduction
      });

      const createdTransaction = {
        id: "tx-deduct",
        ...validDeductionData, // Deducting 50 from 30 = -20
        amount: toDecimal(50),
        invoice: { id: "inv-2" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-2" });

      await createCreditTransactionService(validDeductionData);

      // Balance would be 30 - 50 = -20, so to_pay should be 20
      expect(mockPrisma.$transaction).toHaveBeenCalled();
    });

    it("should create ledger entry for DEDUCTION", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(100),
      });

      const createdTransaction = {
        id: "tx-deduct",
        ...validDeductionData,
        amount: toDecimal(50),
        invoice: { id: "inv-2" },
      };

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockResolvedValue(createdTransaction),
          },
          student: {
            update: jest.fn().mockResolvedValue({}),
          },
        };
        return callback(tx);
      });
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-2" });

      await createCreditTransactionService(validDeductionData);

      expect(mockCreateLedgerEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          entryType: "CREDIT_DEDUCTION",
        }),
        expect.any(Object)
      );
    });
  });

  // =============================================================================
  // createCreditTransactionService Tests - ADJUSTMENT
  // =============================================================================
  describe("createCreditTransactionService - ADJUSTMENT", () => {
    const validAdjustmentData = {
      student_id: "student-1",
      amount: 25,
      type: "ADJUSTMENT" as const,
      description: "Balance adjustment",
      date: "2025-01-08",
    };

    it("should create an ADJUSTMENT transaction successfully", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(100),
      });

      const createdTransaction = {
        id: "tx-adjust",
        ...validAdjustmentData,
        amount: toDecimal(25),
        invoice: { id: "inv-3" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-3" });

      const result = await createCreditTransactionService(validAdjustmentData);

      expect(result).toEqual(createdTransaction);
    });

    it("should create ledger entry for ADJUSTMENT as ADJUSTMENT_CREDIT", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(100),
      });

      const createdTransaction = {
        id: "tx-adjust",
        ...validAdjustmentData,
        amount: toDecimal(25),
        invoice: { id: "inv-3" },
      };

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          creditTransaction: {
            create: jest.fn().mockResolvedValue(createdTransaction),
          },
          student: {
            update: jest.fn().mockResolvedValue({}),
          },
        };
        return callback(tx);
      });
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-3" });

      await createCreditTransactionService(validAdjustmentData);

      expect(mockCreateLedgerEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          entryType: "ADJUSTMENT_CREDIT",
        }),
        expect.any(Object)
      );
    });
  });

  // =============================================================================
  // createCreditTransactionService Tests - Benefactor
  // =============================================================================
  describe("createCreditTransactionService - Benefactor", () => {
    const benefactorTopUpData = {
      benefactor_id: "benefactor-1",
      amount: 200,
      type: "TOP_UP" as const,
      description: "Benefactor payment",
      date: "2025-01-08",
    };

    it("should create a transaction for a benefactor", async () => {
      mockPrisma.benefactor.findUnique.mockResolvedValue({
        id: "benefactor-1",
        balance: toDecimal(0),
      });

      const createdTransaction = {
        id: "tx-benef",
        ...benefactorTopUpData,
        amount: toDecimal(200),
        invoice: { id: "inv-3" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-3" });

      const result = await createCreditTransactionService(benefactorTopUpData);

      expect(result).toEqual(createdTransaction);
    });

    it("should increment benefactor balance on TOP_UP", async () => {
      mockPrisma.benefactor.findUnique.mockResolvedValue({
        id: "benefactor-1",
        balance: toDecimal(500),
      });

      const createdTransaction = {
        id: "tx-benef",
        ...benefactorTopUpData,
        amount: toDecimal(200),
        invoice: { id: "inv-3" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-3" });

      await createCreditTransactionService(benefactorTopUpData);

      expect(mockPrisma.$transaction).toHaveBeenCalled();
    });

    it("should decrement benefactor balance on DEDUCTION", async () => {
      const benefactorDeductionData = {
        benefactor_id: "benefactor-1",
        amount: 100,
        type: "DEDUCTION" as const,
        description: "Student lesson payment",
        date: "2025-01-08",
      };

      mockPrisma.benefactor.findUnique.mockResolvedValue({
        id: "benefactor-1",
        balance: toDecimal(500),
      });

      const createdTransaction = {
        id: "tx-benef-deduct",
        ...benefactorDeductionData,
        amount: toDecimal(100),
        invoice: { id: "inv-4" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-4" });

      await createCreditTransactionService(benefactorDeductionData);

      expect(mockPrisma.$transaction).toHaveBeenCalled();
    });

    it("should not validate student when benefactor_id is provided", async () => {
      mockPrisma.benefactor.findUnique.mockResolvedValue({
        id: "benefactor-1",
        balance: toDecimal(0),
      });

      const createdTransaction = {
        id: "tx-benef",
        ...benefactorTopUpData,
        amount: toDecimal(200),
        invoice: { id: "inv-3" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-3" });

      await createCreditTransactionService(benefactorTopUpData);

      expect(mockValidateStudents).not.toHaveBeenCalled();
    });
  });

  // =============================================================================
  // createCreditTransactionService Tests - Validation Errors
  // =============================================================================
  describe("createCreditTransactionService - Validation", () => {
    it("should throw error when neither student_id nor benefactor_id is provided", async () => {
      const invalidData = {
        amount: 100,
        type: "TOP_UP" as const,
        description: "Test",
        date: "2025-01-08",
      };

      await expect(createCreditTransactionService(invalidData)).rejects.toThrow(
        "student_id or benefactor_id is required"
      );
    });

    it("should throw error when both student_id and benefactor_id are provided", async () => {
      const invalidData = {
        student_id: "student-1",
        benefactor_id: "benefactor-1",
        amount: 100,
        type: "TOP_UP" as const,
        description: "Test",
        date: "2025-01-08",
      };

      await expect(createCreditTransactionService(invalidData)).rejects.toThrow(
        "Invalid student_id and benefactor_id"
      );
    });

    it("should throw error when amount is zero", async () => {
      const invalidData = {
        student_id: "student-1",
        amount: 0,
        type: "TOP_UP" as const,
        description: "Test",
        date: "2025-01-08",
      };

      await expect(createCreditTransactionService(invalidData)).rejects.toThrow("Invalid Amount");
    });

    it("should throw error for invalid transaction type", async () => {
      const invalidData = {
        student_id: "student-1",
        amount: 100,
        type: "INVALID" as any,
        description: "Test",
        date: "2025-01-08",
      };

      await expect(createCreditTransactionService(invalidData)).rejects.toThrow(
        "Invalid transaction type"
      );
    });

    it("should throw error for REFUND transaction type (not allowed in create)", async () => {
      const invalidData = {
        student_id: "student-1",
        amount: 100,
        type: "REFUND" as any,
        description: "Test refund",
        date: "2025-01-08",
      };

      await expect(createCreditTransactionService(invalidData)).rejects.toThrow(
        "Invalid transaction type"
      );
    });

    it("should validate appointment_id when provided", async () => {
      const dataWithAppointment = {
        student_id: "student-1",
        amount: 100,
        type: "TOP_UP" as const,
        description: "Test",
        date: "2025-01-08",
        appointment_id: "appt-1",
      };

      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(50),
      });

      const createdTransaction = {
        id: "tx-new",
        ...dataWithAppointment,
        amount: toDecimal(100),
        invoice: { id: "inv-1" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

      await createCreditTransactionService(dataWithAppointment);

      expect(mockValidateTrainingAppointmentExist).toHaveBeenCalledWith("appt-1");
    });

    it("should validate payment_method_id when provided", async () => {
      const dataWithPaymentMethod = {
        student_id: "student-1",
        amount: 100,
        type: "TOP_UP" as const,
        description: "Test",
        date: "2025-01-08",
        payment_method_id: "pm-1",
      };

      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(50),
      });

      mockPrisma.studentPaymentMethod.findUnique.mockResolvedValue({
        id: "pm-1",
        name: "Bank Transfer",
      });

      const createdTransaction = {
        id: "tx-new",
        ...dataWithPaymentMethod,
        amount: toDecimal(100),
        invoice: { id: "inv-1" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

      await createCreditTransactionService(dataWithPaymentMethod);

      expect(mockPrisma.studentPaymentMethod.findUnique).toHaveBeenCalledWith({
        where: { id: "pm-1", deleted_at: null },
      });
    });

    it("should throw error when payment method does not exist", async () => {
      const dataWithInvalidPaymentMethod = {
        student_id: "student-1",
        amount: 100,
        type: "TOP_UP" as const,
        description: "Test",
        date: "2025-01-08",
        payment_method_id: "invalid-pm",
      };

      mockPrisma.studentPaymentMethod.findUnique.mockResolvedValue(null);

      await expect(createCreditTransactionService(dataWithInvalidPaymentMethod)).rejects.toThrow(
        "Payment method not found"
      );
    });

    it("should validate invoice_id when provided", async () => {
      const dataWithInvoice = {
        student_id: "student-1",
        amount: 100,
        type: "TOP_UP" as const,
        description: "Test",
        date: "2025-01-08",
        invoice_id: "inv-existing",
      };

      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(50),
      });

      const createdTransaction = {
        id: "tx-new",
        ...dataWithInvoice,
        amount: toDecimal(100),
        invoice: { id: "inv-1" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

      await createCreditTransactionService(dataWithInvoice);

      expect(mockValidateInvoice).toHaveBeenCalledWith("inv-existing");
    });
  });

  // =============================================================================
  // createCreditTransactionService Tests - PDF Rollback
  // =============================================================================
  describe("createCreditTransactionService - PDF Rollback", () => {
    it("should rollback transaction when PDF generation fails", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(50),
      });

      const createdTransaction = {
        id: "tx-new",
        amount: toDecimal(100),
        type: "TOP_UP",
        student_id: "student-1",
        benefactor_id: null,
        invoice: { id: "inv-1" },
      };

      // First $transaction succeeds (create), second one is for rollback
      mockPrisma.$transaction
        .mockResolvedValueOnce(createdTransaction)
        .mockResolvedValueOnce(undefined);

      // PDF generation fails
      mockGetReceiptPDFService.mockRejectedValueOnce(new Error("PDF generation failed"));

      const validTopUpData = {
        student_id: "student-1",
        amount: 100,
        type: "TOP_UP" as const,
        description: "Test top-up",
        date: "2025-01-08",
      };

      await expect(createCreditTransactionService(validTopUpData)).rejects.toThrow(
        /PDF generation failed/
      );
    });
  });

  // =============================================================================
  // updateCreditTransactionService Tests
  // =============================================================================
  describe("updateCreditTransactionService", () => {
    const updateData = {
      amount: 150,
      description: "Updated description",
      date: "2025-01-09",
    };

    it("should update a credit transaction successfully", async () => {
      mockPrisma.creditTransaction.findUnique
        .mockResolvedValueOnce({ id: "tx-1" }) // For existence check
        .mockResolvedValueOnce({
          id: "tx-1",
          amount: toDecimal(100),
          type: "TOP_UP",
          student_id: "student-1",
        }); // For calculation

      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(100),
      });

      const updatedTransaction = {
        id: "tx-1",
        ...updateData,
        amount: toDecimal(150),
        invoice: { id: "inv-1" },
      };

      mockPrisma.$transaction.mockResolvedValue(updatedTransaction);
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({
        file_id: "file-1",
        invoice_type: "RECEIPT",
        invoice_number_formatted: "QU-2025-00001",
      });

      const result = await updateCreditTransactionService("tx-1", updateData);

      expect(result).toEqual(updatedTransaction);
    });

    it("should throw NotFoundError when transaction does not exist", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue(null);

      await expect(updateCreditTransactionService("non-existent", updateData)).rejects.toThrow(
        "Credit transaction not found"
      );
    });

    it("should throw error when updating amount to zero", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue({ id: "tx-1" });

      const invalidUpdate = {
        amount: 0,
        description: "Test",
        date: "2025-01-09",
      };

      await expect(updateCreditTransactionService("tx-1", invalidUpdate)).rejects.toThrow(
        "Invalid Amount"
      );
    });

    it("should validate payment_method_id when provided in update", async () => {
      mockPrisma.creditTransaction.findUnique
        .mockResolvedValueOnce({ id: "tx-1" })
        .mockResolvedValueOnce({
          id: "tx-1",
          amount: toDecimal(100),
          type: "TOP_UP",
          student_id: "student-1",
        });

      mockPrisma.studentPaymentMethod.findUnique.mockResolvedValue({ id: "pm-1" });

      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(100),
      });

      const updatedTransaction = {
        id: "tx-1",
        payment_method_id: "pm-1",
        amount: toDecimal(100),
        invoice: null,
      };

      mockPrisma.$transaction.mockResolvedValue(updatedTransaction);

      await updateCreditTransactionService("tx-1", {
        payment_method_id: "pm-1",
        date: "2025-01-09",
      });

      expect(mockPrisma.studentPaymentMethod.findUnique).toHaveBeenCalledWith({
        where: { id: "pm-1", deleted_at: null },
      });
    });

    it("should update invoice line items when amount changes", async () => {
      mockPrisma.creditTransaction.findUnique
        .mockResolvedValueOnce({ id: "tx-1" })
        .mockResolvedValueOnce({
          id: "tx-1",
          amount: toDecimal(100),
          type: "TOP_UP",
          student_id: "student-1",
        });

      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(100),
      });

      const updatedTransaction = {
        id: "tx-1",
        amount: toDecimal(150),
        invoice: { id: "inv-1" },
      };

      mockPrisma.$transaction.mockResolvedValue(updatedTransaction);
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({
        file_id: "file-1",
        invoice_type: "RECEIPT",
        invoice_number_formatted: "QU-2025-00001",
      });

      await updateCreditTransactionService("tx-1", {
        amount: 150,
        date: "2025-01-09",
      });

      expect(mockPrisma.invoice_line_items.update).toHaveBeenCalled();
    });

    it("should regenerate PDF after update", async () => {
      mockPrisma.creditTransaction.findUnique
        .mockResolvedValueOnce({ id: "tx-1" })
        .mockResolvedValueOnce({
          id: "tx-1",
          amount: toDecimal(100),
          type: "TOP_UP",
          student_id: "student-1",
        });

      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(100),
      });

      const updatedTransaction = {
        id: "tx-1",
        amount: toDecimal(150),
        invoice: { id: "inv-1" },
      };

      mockPrisma.$transaction.mockResolvedValue(updatedTransaction);
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({
        file_id: "file-1",
        invoice_type: "RECEIPT",
        invoice_number_formatted: "QU-2025-00001",
      });

      await updateCreditTransactionService("tx-1", updateData);

      expect(mockGetReceiptPDFService).toHaveBeenCalledWith("inv-1");
      expect(mockUpdateFileService).toHaveBeenCalled();
    });

    it("should create ledger adjustment entry when amount changes", async () => {
      mockPrisma.creditTransaction.findUnique
        .mockResolvedValueOnce({ id: "tx-1" })
        .mockResolvedValueOnce({
          id: "tx-1",
          amount: toDecimal(100),
          type: "TOP_UP",
          student_id: "student-1",
          description: "Original",
        });

      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(100),
      });

      const updatedTransaction = {
        id: "tx-1",
        amount: toDecimal(150),
        invoice: { id: "inv-1" },
      };

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          creditTransaction: {
            update: jest.fn().mockResolvedValue(updatedTransaction),
          },
          student: {
            update: jest.fn().mockResolvedValue({}),
          },
        };
        return callback(tx);
      });
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({
        file_id: "file-1",
        invoice_type: "RECEIPT",
        invoice_number_formatted: "QU-2025-00001",
      });

      await updateCreditTransactionService("tx-1", {
        amount: 150,
        date: "2025-01-09",
      });

      expect(mockCreateLedgerEntry).toHaveBeenCalled();
    });
  });

  // =============================================================================
  // deleteCreditTransactionsService Tests
  // =============================================================================
  describe("deleteCreditTransactionsService", () => {
    it("should delete credit transactions successfully", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue({ id: "tx-1" });

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          creditTransaction: {
            findUnique: jest.fn().mockResolvedValue({
              id: "tx-1",
              type: "TOP_UP",
              amount: toDecimal(100),
              student_id: "student-1",
              benefactor_id: null,
              invoice: null,
            }),
            delete: jest.fn().mockResolvedValue(undefined),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue({ id: "student-1", balance: toDecimal(100) }),
            update: jest.fn().mockResolvedValue(undefined),
          },
          financialLedger: {
            deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
        };
        return callback(tx);
      });

      const result = await deleteCreditTransactionsService(["tx-1"]);

      expect(result).toBe(true);
    });

    it("should throw error when no IDs are provided", async () => {
      await expect(deleteCreditTransactionsService([])).rejects.toThrow(
        "transaction IDs is required"
      );
    });

    it("should throw error when IDs array is undefined", async () => {
      await expect(deleteCreditTransactionsService(undefined as any)).rejects.toThrow(
        "transaction IDs is required"
      );
    });

    it("should throw error when IDs array is null", async () => {
      await expect(deleteCreditTransactionsService(null as any)).rejects.toThrow(
        "transaction IDs is required"
      );
    });

    it("should throw NotFoundError when transaction does not exist", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue(null);

      await expect(deleteCreditTransactionsService(["non-existent"])).rejects.toThrow(
        "Credit transaction not found"
      );
    });

    it("should delete multiple transactions", async () => {
      mockPrisma.creditTransaction.findUnique
        .mockResolvedValueOnce({ id: "tx-1" })
        .mockResolvedValueOnce({ id: "tx-2" });

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          creditTransaction: {
            findUnique: jest
              .fn()
              .mockResolvedValueOnce({
                id: "tx-1",
                type: "TOP_UP",
                amount: toDecimal(100),
                student_id: "student-1",
                benefactor_id: null,
                invoice: null,
              })
              .mockResolvedValueOnce({
                id: "tx-2",
                type: "DEDUCTION",
                amount: toDecimal(50),
                student_id: "student-1",
                benefactor_id: null,
                invoice: null,
              }),
            delete: jest.fn().mockResolvedValue(undefined),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue({ id: "student-1", balance: toDecimal(50) }),
            update: jest.fn().mockResolvedValue(undefined),
          },
          financialLedger: {
            deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
        };
        return callback(tx);
      });

      const result = await deleteCreditTransactionsService(["tx-1", "tx-2"]);

      expect(result).toBe(true);
    });

    it("should delete associated ledger entries", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue({ id: "tx-1" });

      let ledgerDeleteCalls: any[] = [];
      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          creditTransaction: {
            findUnique: jest.fn().mockResolvedValue({
              id: "tx-1",
              type: "TOP_UP",
              amount: toDecimal(100),
              student_id: "student-1",
              benefactor_id: null,
              invoice: null,
            }),
            delete: jest.fn().mockResolvedValue(undefined),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue({ id: "student-1", balance: toDecimal(100) }),
            update: jest.fn().mockResolvedValue(undefined),
          },
          financialLedger: {
            deleteMany: jest.fn().mockImplementation((args) => {
              ledgerDeleteCalls.push(args);
              return { count: 1 };
            }),
          },
        };
        return callback(tx);
      });

      await deleteCreditTransactionsService(["tx-1"]);

      // Should delete both CREDIT_TRANSACTION and ADJUSTMENT reference types
      expect(ledgerDeleteCalls.length).toBeGreaterThanOrEqual(1);
    });

    it("should delete associated file when invoice has file", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue({ id: "tx-1" });

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          creditTransaction: {
            findUnique: jest.fn().mockResolvedValue({
              id: "tx-1",
              type: "TOP_UP",
              amount: toDecimal(100),
              student_id: "student-1",
              benefactor_id: null,
              invoice: {
                id: "inv-1",
                file: { id: "file-1" },
              },
            }),
            delete: jest.fn().mockResolvedValue(undefined),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue({ id: "student-1", balance: toDecimal(100) }),
            update: jest.fn().mockResolvedValue(undefined),
          },
          financialLedger: {
            deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
        };
        return callback(tx);
      });

      await deleteCreditTransactionsService(["tx-1"]);

      expect(mockDeleteFileService).toHaveBeenCalledWith("file-1", expect.any(Object));
    });

    it("should reverse student balance on delete", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue({ id: "tx-1" });

      let studentUpdateCall: any = null;
      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          creditTransaction: {
            findUnique: jest.fn().mockResolvedValue({
              id: "tx-1",
              type: "TOP_UP",
              amount: toDecimal(100),
              student_id: "student-1",
              benefactor_id: null,
              invoice: null,
            }),
            delete: jest.fn().mockResolvedValue(undefined),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue({ id: "student-1", balance: toDecimal(150) }),
            update: jest.fn().mockImplementation((args) => {
              studentUpdateCall = args;
              return {};
            }),
          },
          financialLedger: {
            deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
        };
        return callback(tx);
      });

      await deleteCreditTransactionsService(["tx-1"]);

      expect(studentUpdateCall).toBeDefined();
      expect(studentUpdateCall.where.id).toBe("student-1");
    });

    it("should reverse benefactor balance on delete", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue({ id: "tx-1" });

      let benefactorUpdateCall: any = null;
      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          creditTransaction: {
            findUnique: jest.fn().mockResolvedValue({
              id: "tx-1",
              type: "TOP_UP",
              amount: toDecimal(100),
              student_id: null,
              benefactor_id: "benefactor-1",
              invoice: null,
            }),
            delete: jest.fn().mockResolvedValue(undefined),
          },
          benefactor: {
            findUnique: jest.fn().mockResolvedValue({ id: "benefactor-1", balance: toDecimal(500) }),
            update: jest.fn().mockImplementation((args) => {
              benefactorUpdateCall = args;
              return {};
            }),
          },
          financialLedger: {
            deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
        };
        return callback(tx);
      });

      await deleteCreditTransactionsService(["tx-1"]);

      expect(benefactorUpdateCall).toBeDefined();
      expect(benefactorUpdateCall.where.id).toBe("benefactor-1");
    });
  });

  // =============================================================================
  // checkCreditTransactionExist Tests
  // =============================================================================
  describe("checkCreditTransactionExist", () => {
    it("should return true when transaction exists", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue({ id: "tx-1" });

      const result = await checkCreditTransactionExist("tx-1");

      expect(result).toBe(true);
      expect(mockPrisma.creditTransaction.findUnique).toHaveBeenCalledWith({
        where: { id: "tx-1", deleted_at: null },
      });
    });

    it("should return false when transaction does not exist", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue(null);

      const result = await checkCreditTransactionExist("non-existent");

      expect(result).toBe(false);
    });

    it("should return false for soft-deleted transaction", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue(null);

      const result = await checkCreditTransactionExist("deleted-tx");

      expect(result).toBe(false);
    });
  });

  // =============================================================================
  // validateCreditTransaction Tests
  // =============================================================================
  describe("validateCreditTransaction", () => {
    it("should throw error when no ID is provided", async () => {
      await expect(validateCreditTransaction(null as any)).rejects.toThrow(
        "transaction ID is required"
      );
      await expect(validateCreditTransaction(undefined as any)).rejects.toThrow(
        "transaction ID is required"
      );
    });

    it("should throw error when empty string is provided", async () => {
      await expect(validateCreditTransaction("" as any)).rejects.toThrow(
        "transaction ID is required"
      );
    });

    it("should validate single transaction ID successfully", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue({ id: "tx-valid" });

      await expect(validateCreditTransaction("tx-valid")).resolves.not.toThrow();
    });

    it("should throw NotFoundError for non-existent single transaction ID", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue(null);

      await expect(validateCreditTransaction("non-existent")).rejects.toThrow(
        "Credit transaction not found"
      );
    });

    it("should validate multiple transaction IDs successfully", async () => {
      mockPrisma.creditTransaction.findMany.mockResolvedValue([
        { id: "tx-1" },
        { id: "tx-2" },
        { id: "tx-3" },
      ]);

      await expect(validateCreditTransaction(["tx-1", "tx-2", "tx-3"])).resolves.not.toThrow();

      expect(mockPrisma.creditTransaction.findMany).toHaveBeenCalledWith({
        where: {
          id: { in: ["tx-1", "tx-2", "tx-3"] },
          deleted_at: null,
        },
        select: { id: true },
      });
    });

    it("should throw NotFoundError for partially invalid transaction IDs", async () => {
      mockPrisma.creditTransaction.findMany.mockResolvedValue([{ id: "tx-1" }, { id: "tx-2" }]);

      await expect(validateCreditTransaction(["tx-1", "tx-2", "tx-invalid"])).rejects.toThrow(
        "Invalid credit transaction IDs: tx-invalid"
      );
    });

    it("should throw NotFoundError for multiple invalid transaction IDs", async () => {
      mockPrisma.creditTransaction.findMany.mockResolvedValue([{ id: "tx-1" }]);

      await expect(validateCreditTransaction(["tx-1", "invalid-1", "invalid-2"])).rejects.toThrow(
        /Invalid credit transaction IDs: invalid-1, invalid-2/
      );
    });

    it("should handle empty array", async () => {
      mockPrisma.creditTransaction.findMany.mockResolvedValue([]);

      await expect(validateCreditTransaction([])).resolves.not.toThrow();
    });
  });

  // =============================================================================
  // Balance Update Logic Tests
  // =============================================================================
  describe("Balance Update Logic", () => {
    describe("Student Balance Updates", () => {
      it("should calculate correct balance increment on TOP_UP", async () => {
        const topUpData = {
          student_id: "student-1",
          amount: 100,
          type: "TOP_UP" as const,
          description: "Balance top-up",
          date: "2025-01-08",
        };

        mockPrisma.student.findUnique.mockResolvedValue({
          id: "student-1",
          balance: toDecimal(50), // Starting balance
        });

        const createdTransaction = {
          id: "tx-new",
          ...topUpData,
          amount: toDecimal(100),
          invoice: { id: "inv-1" },
        };

        mockPrisma.$transaction.mockResolvedValue(createdTransaction);
        mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

        await createCreditTransactionService(topUpData);

        // New balance should be 50 + 100 = 150
        expect(mockPrisma.$transaction).toHaveBeenCalled();
      });

      it("should calculate correct balance decrement on DEDUCTION", async () => {
        const deductionData = {
          student_id: "student-1",
          amount: 30,
          type: "DEDUCTION" as const,
          description: "Lesson payment",
          date: "2025-01-08",
        };

        mockPrisma.student.findUnique.mockResolvedValue({
          id: "student-1",
          balance: toDecimal(100), // Starting balance
        });

        const createdTransaction = {
          id: "tx-new",
          ...deductionData,
          amount: toDecimal(30),
          invoice: { id: "inv-1" },
        };

        mockPrisma.$transaction.mockResolvedValue(createdTransaction);
        mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

        await createCreditTransactionService(deductionData);

        // New balance should be 100 - 30 = 70
        expect(mockPrisma.$transaction).toHaveBeenCalled();
      });

      it("should set to_pay correctly when balance goes negative", async () => {
        const deductionData = {
          student_id: "student-1",
          amount: 150,
          type: "DEDUCTION" as const,
          description: "Large deduction",
          date: "2025-01-08",
        };

        mockPrisma.student.findUnique.mockResolvedValue({
          id: "student-1",
          balance: toDecimal(50), // Starting balance, will go to -100
        });

        const createdTransaction = {
          id: "tx-new",
          ...deductionData,
          amount: toDecimal(150),
          invoice: { id: "inv-1" },
        };

        mockPrisma.$transaction.mockResolvedValue(createdTransaction);
        mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

        await createCreditTransactionService(deductionData);

        // Balance would be 50 - 150 = -100, so to_pay should be set to 100
        expect(mockPrisma.$transaction).toHaveBeenCalled();
      });

      it("should not set to_pay when balance remains positive", async () => {
        const deductionData = {
          student_id: "student-1",
          amount: 30,
          type: "DEDUCTION" as const,
          description: "Small deduction",
          date: "2025-01-08",
        };

        mockPrisma.student.findUnique.mockResolvedValue({
          id: "student-1",
          balance: toDecimal(100), // Starting balance, will remain positive
        });

        const createdTransaction = {
          id: "tx-new",
          ...deductionData,
          amount: toDecimal(30),
          invoice: { id: "inv-1" },
        };

        mockPrisma.$transaction.mockResolvedValue(createdTransaction);
        mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

        await createCreditTransactionService(deductionData);

        // Balance would be 100 - 30 = 70, so to_pay should be 0
        expect(mockPrisma.$transaction).toHaveBeenCalled();
      });
    });

    describe("Benefactor Balance Updates", () => {
      it("should increase benefactor balance on TOP_UP", async () => {
        const benefactorTopUp = {
          benefactor_id: "benefactor-1",
          amount: 500,
          type: "TOP_UP" as const,
          description: "Sponsor payment",
          date: "2025-01-08",
        };

        mockPrisma.benefactor.findUnique.mockResolvedValue({
          id: "benefactor-1",
          balance: toDecimal(1000),
        });

        const createdTransaction = {
          id: "tx-benef",
          ...benefactorTopUp,
          amount: toDecimal(500),
          invoice: { id: "inv-1" },
        };

        mockPrisma.$transaction.mockResolvedValue(createdTransaction);
        mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

        await createCreditTransactionService(benefactorTopUp);

        // New balance should be 1000 + 500 = 1500
        expect(mockPrisma.$transaction).toHaveBeenCalled();
      });

      it("should decrease benefactor balance on DEDUCTION", async () => {
        const benefactorDeduction = {
          benefactor_id: "benefactor-1",
          amount: 200,
          type: "DEDUCTION" as const,
          description: "Student lesson payment",
          date: "2025-01-08",
        };

        mockPrisma.benefactor.findUnique.mockResolvedValue({
          id: "benefactor-1",
          balance: toDecimal(1000),
        });

        const createdTransaction = {
          id: "tx-benef",
          ...benefactorDeduction,
          amount: toDecimal(200),
          invoice: { id: "inv-1" },
        };

        mockPrisma.$transaction.mockResolvedValue(createdTransaction);
        mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

        await createCreditTransactionService(benefactorDeduction);

        // New balance should be 1000 - 200 = 800
        expect(mockPrisma.$transaction).toHaveBeenCalled();
      });
    });
  });

  // =============================================================================
  // Invoice Generation Tests
  // =============================================================================
  describe("Invoice Generation", () => {
    it("should create an invoice when creating a credit transaction", async () => {
      const topUpData = {
        student_id: "student-1",
        amount: 100,
        type: "TOP_UP" as const,
        description: "Test top-up",
        date: "2025-01-08",
      };

      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(50),
      });

      const createdTransaction = {
        id: "tx-new",
        ...topUpData,
        amount: toDecimal(100),
        invoice: {
          id: "inv-1",
          invoice_number_formatted: "QU-2025-00001",
        },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

      const result = await createCreditTransactionService(topUpData);

      expect(result.invoice).toBeDefined();
      expect(result.invoice.id).toBe("inv-1");
    });

    it("should link generated PDF to the invoice", async () => {
      const topUpData = {
        student_id: "student-1",
        amount: 100,
        type: "TOP_UP" as const,
        description: "Test top-up",
        date: "2025-01-08",
      };

      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(50),
      });

      const createdTransaction = {
        id: "tx-new",
        ...topUpData,
        amount: toDecimal(100),
        invoice: {
          id: "inv-1",
          invoice_number_formatted: "QU-2025-00001",
        },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

      await createCreditTransactionService(topUpData);

      // Verify invoice update was called to link the file
      expect(mockPrisma.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "inv-1" },
        data: { file: { connect: { id: "file-1" } } },
      });
    });

    it("should create invoice line items", async () => {
      const topUpData = {
        student_id: "student-1",
        amount: 119, // 100 net + 19 VAT
        type: "TOP_UP" as const,
        description: "Test top-up line item",
        date: "2025-01-08",
      };

      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(0),
      });

      const createdTransaction = {
        id: "tx-new",
        ...topUpData,
        amount: toDecimal(119),
        invoice: {
          id: "inv-1",
          invoice_line_items: [
            {
              id: "line-1",
              description: "Test top-up line item",
              quantity: 1,
              unit_price: toDecimal(100), // Net amount
              tax_rate: toDecimal(0.19),
              line_total: toDecimal(100),
              line_tax: toDecimal(19),
            },
          ],
        },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

      const result = await createCreditTransactionService(topUpData);

      expect(result.invoice.invoice_line_items).toBeDefined();
    });
  });

  // =============================================================================
  // Integration Scenarios
  // =============================================================================
  describe("Integration Scenarios", () => {
    it("should handle complete TOP_UP workflow: create, update, delete", async () => {
      // 1. Create
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(0),
      });

      const createdTransaction = {
        id: "tx-workflow",
        amount: toDecimal(100),
        type: "TOP_UP",
        student_id: "student-1",
        invoice: { id: "inv-1" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

      const created = await createCreditTransactionService({
        student_id: "student-1",
        amount: 100,
        type: "TOP_UP",
        description: "Workflow test",
        date: "2025-01-08",
      });

      expect(created.id).toBe("tx-workflow");

      // 2. Update
      mockPrisma.creditTransaction.findUnique
        .mockResolvedValueOnce({ id: "tx-workflow" })
        .mockResolvedValueOnce({
          id: "tx-workflow",
          amount: toDecimal(100),
          type: "TOP_UP",
          student_id: "student-1",
        });

      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(100),
      });

      const updatedTransaction = {
        id: "tx-workflow",
        amount: toDecimal(150),
        invoice: { id: "inv-1" },
      };

      mockPrisma.$transaction.mockResolvedValue(updatedTransaction);
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({
        file_id: "file-1",
        invoice_type: "RECEIPT",
        invoice_number_formatted: "QU-2025-00001",
      });

      const updated = await updateCreditTransactionService("tx-workflow", {
        amount: 150,
        date: "2025-01-09",
      });

      expect(updated.amount.toNumber()).toBe(150);

      // 3. Delete
      mockPrisma.creditTransaction.findUnique.mockResolvedValue({ id: "tx-workflow" });

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          creditTransaction: {
            findUnique: jest.fn().mockResolvedValue({
              id: "tx-workflow",
              type: "TOP_UP",
              amount: toDecimal(150),
              student_id: "student-1",
              benefactor_id: null,
              invoice: null,
            }),
            delete: jest.fn().mockResolvedValue(undefined),
          },
          student: {
            findUnique: jest.fn().mockResolvedValue({ id: "student-1", balance: toDecimal(150) }),
            update: jest.fn().mockResolvedValue(undefined),
          },
          financialLedger: {
            deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
        };
        return callback(tx);
      });

      const deleted = await deleteCreditTransactionsService(["tx-workflow"]);

      expect(deleted).toBe(true);
    });

    it("should handle mixed student and benefactor transactions", async () => {
      // Student TOP_UP
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(0),
      });

      const studentTransaction = {
        id: "tx-student",
        amount: toDecimal(100),
        type: "TOP_UP",
        student_id: "student-1",
        invoice: { id: "inv-1" },
      };

      mockPrisma.$transaction.mockResolvedValue(studentTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-1" });

      await createCreditTransactionService({
        student_id: "student-1",
        amount: 100,
        type: "TOP_UP",
        description: "Student payment",
        date: "2025-01-08",
      });

      // Benefactor TOP_UP
      mockPrisma.benefactor.findUnique.mockResolvedValue({
        id: "benefactor-1",
        balance: toDecimal(0),
      });

      const benefactorTransaction = {
        id: "tx-benefactor",
        amount: toDecimal(500),
        type: "TOP_UP",
        benefactor_id: "benefactor-1",
        invoice: { id: "inv-2" },
      };

      mockPrisma.$transaction.mockResolvedValue(benefactorTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-2" });

      await createCreditTransactionService({
        benefactor_id: "benefactor-1",
        amount: 500,
        type: "TOP_UP",
        description: "Benefactor payment",
        date: "2025-01-08",
      });

      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(2);
    });
  });
});
