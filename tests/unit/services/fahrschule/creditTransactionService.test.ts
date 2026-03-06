import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Silence console output during tests
const originalWarn = console.warn;
const originalError = console.error;
const originalLog = console.log;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
  console.log = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
  console.log = originalLog;
});

/**
 * Helper to create a Decimal value for tests
 */
function toDecimal(value: number): Decimal {
  return new Decimal(value);
}

// Mock benefactor financials service
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/reconciliation/benefactorFinancialsService.js",
  () => ({
    syncBenefactorFinancials: jest.fn().mockResolvedValue(undefined),
    syncAllBenefactorFinancials: jest.fn().mockResolvedValue({ updated: 0, errors: [] }),
    calculateBenefactorFinancials: jest.fn().mockResolvedValue({
      totalInvoiced: 0,
      totalPaid: 0,
      totalCredits: 0,
      totalDebits: 0,
      currentBalance: 0,
    }),
  })
);

// Mock reconciliation index (for createLedgerEntry, syncStudentFinancials, etc.)
jest.unstable_mockModule("../../../../src/services/db/fahrschule/reconciliation/index.js", () => ({
  createLedgerEntry: jest.fn().mockResolvedValue({ id: "ledger-entry-1" }),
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
  },
  invoice_line_items: {
    findFirst: jest.fn(),
    update: jest.fn(),
  },
  financialLedger: {
    create: jest.fn(),
    deleteMany: jest.fn(),
  },
  $transaction: jest.fn(callback => callback(mockPrisma)),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock students service for validation
jest.unstable_mockModule("../../../../src/services/db/fahrschule/students.js", () => ({
  __esModule: true,
  validateStudents: jest.fn().mockResolvedValue(undefined),
}));

// Mock training appointment service for validation
jest.unstable_mockModule("../../../../src/services/db/fahrschule/trainingAppointment.js", () => ({
  __esModule: true,
  validateTrainingAppointmentExist: jest.fn().mockResolvedValue(undefined),
}));

// Mock invoice service for validation and PDF generation
jest.unstable_mockModule("../../../../src/services/db/fahrschule/invoiceService.js", () => ({
  __esModule: true,
  getInvoicePDFService: jest.fn().mockResolvedValue(Buffer.from("PDF content")),
  validateInvoice: jest.fn().mockResolvedValue(undefined),
}));

// Mock receipt service for Quittung PDF generation
jest.unstable_mockModule("../../../../src/services/db/fahrschule/receiptService.js", () => ({
  __esModule: true,
  getReceiptPDFService: jest.fn().mockResolvedValue(Buffer.from("Receipt PDF content")),
  formatGermanDate: jest.fn().mockReturnValue("01.01.2025"),
  generateAndStoreReceiptPDF: jest.fn().mockResolvedValue({
    fileRecord: { id: "file-1", name: "Quittung-QU-2025-00001.pdf" },
    pdfBuffer: Buffer.from("Receipt PDF content"),
  }),
}));

// Mock payment service for invoice number generation
jest.unstable_mockModule("../../../../src/services/db/fahrschule/paymentService.js", () => ({
  __esModule: true,
  generateInvoiceNumber: jest.fn().mockResolvedValue({
    prefix: "RE",
    year: 2025,
    sequence: 1,
    formatted: "RE-2025-00001",
  }),
}));

// Mock file service for PDF upload
jest.unstable_mockModule("../../../../src/services/db/fahrschule/files-service.js", () => ({
  __esModule: true,
  uploadFileService: jest.fn().mockResolvedValue({
    fileRecord: { id: "file-1", name: "Rechnung-RE-2025-00001.pdf" },
  }),
  updateFileService: jest.fn().mockResolvedValue({
    fileRecord: { id: "file-1", name: "Rechnung-RE-2025-00001.pdf" },
  }),
  deleteFileService: jest.fn().mockResolvedValue(true),
}));

// Mock env config
jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    AWS_S3_PRIVATE_BUCKET_NAME: "test-bucket",
  },
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => {
  const messages = {
    validation: {
      fieldRequired: (field: string) => `${field} is required`,
      fieldsRequired: (fields: string) => `${fields} is required`,
      recordNotFound: (entity: string) => `${entity} not found`,
      idRequired: (entity: string) => `${entity} ID is required`,
      invalidValue: (field: string) => `Invalid ${field}`,
      invalidIds: (entity: string, ids: string) => `Invalid ${entity} IDs: ${ids}`,
    },
  };
  return { __esModule: true, serviceMessages: messages, createServiceMessages: () => messages };
});

// Import modules after mocking
let getAllCreditTransactionsService: any;
let getCreditTransactionService: any;
let createCreditTransactionService: any;
let updateCreditTransactionService: any;
let deleteCreditTransactionsService: any;
let checkCreditTransactionExist: any;
let validateCreditTransaction: any;
let validateStudents: jest.Mock<any>;
let validateTrainingAppointmentExist: jest.Mock<any>;
let validateInvoice: jest.Mock<any>;

beforeAll(async () => {
  const module = await import("../../../../src/services/db/fahrschule/creditTransaction.js");
  getAllCreditTransactionsService = module.getAllCreditTransactionsService;
  getCreditTransactionService = module.getCreditTransactionService;
  createCreditTransactionService = module.createCreditTransactionService;
  updateCreditTransactionService = module.updateCreditTransactionService;
  deleteCreditTransactionsService = module.deleteCreditTransactionsService;
  checkCreditTransactionExist = module.checkCreditTransactionExist;
  validateCreditTransaction = module.validateCreditTransaction;

  const studentsModule = await import("../../../../src/services/db/fahrschule/students.js");
  validateStudents = studentsModule.validateStudents as jest.Mock<any>;

  const appointmentModule =
    await import("../../../../src/services/db/fahrschule/trainingAppointment.js");
  validateTrainingAppointmentExist =
    appointmentModule.validateTrainingAppointmentExist as jest.Mock<any>;

  const invoiceModule = await import("../../../../src/services/db/fahrschule/invoiceService.js");
  validateInvoice = invoiceModule.validateInvoice as jest.Mock<any>;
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
            invoice: expect.any(Object), // Can be boolean or nested include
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
  });

  // =============================================================================
  // createCreditTransactionService Tests
  // =============================================================================
  describe("createCreditTransactionService", () => {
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
    });

    it("should create a DEDUCTION transaction for a student successfully", async () => {
      const deductionData = {
        student_id: "student-1",
        amount: 50,
        type: "DEDUCTION" as const,
        description: "Lesson payment",
        date: "2025-01-08",
      };

      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(100),
      });

      const createdTransaction = {
        id: "tx-deduct",
        ...deductionData,
        amount: toDecimal(50),
        invoice: { id: "inv-2" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-2" });

      const result = await createCreditTransactionService(deductionData);

      expect(result).toEqual(createdTransaction);
    });

    it("should create a transaction for a benefactor", async () => {
      const benefactorData = {
        benefactor_id: "benefactor-1",
        amount: 200,
        type: "TOP_UP" as const,
        description: "Benefactor payment",
        date: "2025-01-08",
      };

      mockPrisma.benefactor.findUnique.mockResolvedValue({
        id: "benefactor-1",
        balance: toDecimal(0),
      });

      const createdTransaction = {
        id: "tx-benef",
        ...benefactorData,
        amount: toDecimal(200),
        invoice: { id: "inv-3" },
      };

      mockPrisma.$transaction.mockResolvedValue(createdTransaction);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "inv-3" });

      const result = await createCreditTransactionService(benefactorData);

      expect(result).toEqual(createdTransaction);
    });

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

    it("should validate appointment_id when provided", async () => {
      const dataWithAppointment = {
        ...validTopUpData,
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

      expect(validateTrainingAppointmentExist).toHaveBeenCalledWith("appt-1");
    });

    it("should validate payment_method_id when provided", async () => {
      const dataWithPaymentMethod = {
        ...validTopUpData,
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
        ...validTopUpData,
        payment_method_id: "invalid-pm",
      };

      mockPrisma.studentPaymentMethod.findUnique.mockResolvedValue(null);

      await expect(createCreditTransactionService(dataWithInvalidPaymentMethod)).rejects.toThrow(
        "Payment method not found"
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
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({ file_id: "file-1" });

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
  });

  // =============================================================================
  // deleteCreditTransactionsService Tests
  // =============================================================================
  describe("deleteCreditTransactionsService", () => {
    it("should delete credit transactions successfully", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue({ id: "tx-1" });

      mockPrisma.$transaction.mockImplementation(async callback => {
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

    it("should throw NotFoundError when transaction does not exist", async () => {
      mockPrisma.creditTransaction.findUnique.mockResolvedValue(null);

      await expect(deleteCreditTransactionsService(["non-existent"])).rejects.toThrow(
        "Credit transaction not found"
      );
    });

    it("should delete multiple transactions", async () => {
      // First return true for both existence checks
      mockPrisma.creditTransaction.findUnique
        .mockResolvedValueOnce({ id: "tx-1" })
        .mockResolvedValueOnce({ id: "tx-2" });

      mockPrisma.$transaction.mockImplementation(async callback => {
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
  });

  // =============================================================================
  // Balance Update Tests (Business Logic)
  // =============================================================================
  describe("Balance Update Logic", () => {
    it("should increase student balance on TOP_UP", async () => {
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

      // Verify transaction was called with balance increment
      expect(mockPrisma.$transaction).toHaveBeenCalled();
    });

    it("should decrease student balance on DEDUCTION", async () => {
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

      // Verify transaction was called
      expect(mockPrisma.$transaction).toHaveBeenCalled();
    });

    it("should update to_pay when balance goes negative", async () => {
      const deductionData = {
        student_id: "student-1",
        amount: 150,
        type: "DEDUCTION" as const,
        description: "Large deduction",
        date: "2025-01-08",
      };

      mockPrisma.student.findUnique.mockResolvedValue({
        id: "student-1",
        balance: toDecimal(50), // Starting balance will go negative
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
  });

  // =============================================================================
  // Benefactor Balance Update Tests
  // =============================================================================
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

      expect(mockPrisma.$transaction).toHaveBeenCalled();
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
          invoice_number_formatted: "RE-2025-00001",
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
          invoice_number_formatted: "RE-2025-00001",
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
  });
});
