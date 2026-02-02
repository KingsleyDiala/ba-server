/**
 * Cash Payment Service Unit Tests
 *
 * Tests cash/card/bank transfer payment recording:
 * - recordCashPaymentService - Record payment and create receipt
 * - getStudentCashPaymentsService - Get student's cash payments
 *
 * CRITICAL: Tests financial transactions and balance updates
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock UUID
jest.unstable_mockModule("uuid", () => ({
  __esModule: true,
  v4: jest.fn().mockReturnValue("generated-uuid"),
}));

// Mock transaction client
const mockTxClient = {
  trainingInvoice: {
    create: jest.fn() as jest.Mock<any>,
    findFirst: jest.fn() as jest.Mock<any>,
  },
  invoice_line_items: {
    create: jest.fn() as jest.Mock<any>,
  },
  creditTransaction: {
    create: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
    count: jest.fn() as jest.Mock<any>,
  },
  student: {
    update: jest.fn() as jest.Mock<any>,
  },
  invoiceAuditLog: {
    create: jest.fn() as jest.Mock<any>,
  },
};

// Mock Prisma client
const mockPrisma = {
  student: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
  benefactor: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
  account: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
  creditTransaction: {
    findMany: jest.fn() as jest.Mock<any>,
    count: jest.fn() as jest.Mock<any>,
  },
  $transaction: jest.fn().mockImplementation(async (callback: any) => {
    return callback(mockTxClient);
  }),
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock appError
jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  serviceMessages: {
    validation: {
      fieldsRequired: (fields: string) => `${fields} is required`,
      invalidValue: (field: string) => `Invalid ${field}`,
      recordNotFound: (entity: string) => `${entity} not found`,
    },
  },
}));

// Mock payment service
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/paymentService.js", () => ({
  __esModule: true,
  generateInvoiceNumber: jest.fn().mockResolvedValue({
    prefix: "QU",
    year: 2026,
    sequence: 1,
    formatted: "QU-2026-00001",
  }),
  TAX_RATE: new Decimal(0.19),
}));

// Mock receipt service
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/receiptService.js", () => ({
  __esModule: true,
  generateAndStoreReceiptPDF: jest.fn().mockResolvedValue(Buffer.from("pdf")),
  formatGermanDate: jest.fn().mockReturnValue("01.01.2026"),
}));

// Mock students service
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/students.js", () => ({
  __esModule: true,
  validateStudents: jest.fn().mockResolvedValue(true),
}));

// Mock payment reminder service
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/paymentReminderService.js", () => ({
  __esModule: true,
  clearBookingRestrictionService: jest.fn().mockResolvedValue(true),
}));

// Mock student email service
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/studentEmailService.js", () => ({
  __esModule: true,
  sendReceiptEmailService: jest.fn().mockResolvedValue(true),
}));

// Mock push notification service
jest.unstable_mockModule("../../../../../src/services/push-notification-service.js", () => ({
  __esModule: true,
  sendPushNotification: jest.fn().mockResolvedValue(true),
  notificationTemplates: {
    paymentReceived: jest.fn().mockReturnValue({
      title: "Payment Received",
      body: "Test notification",
    }),
  },
}));

// Mock payment notification helper
jest.unstable_mockModule("../../../../../src/services/payment-notification-helper.js", () => ({
  __esModule: true,
  createPaymentReceivedNotification: jest.fn().mockResolvedValue(true),
  formatGermanAmount: (amount: number) => `${amount.toFixed(2)} EUR`,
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

// Mock company settings
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getCompanySettings: jest.fn().mockResolvedValue({
    company_name: "Test Fahrschule",
  }),
}));

// Mock reconciliation
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/reconciliation/index.js", () => ({
  __esModule: true,
  syncStudentFinancials: jest.fn().mockResolvedValue({
    balance: new Decimal(100),
    totalPaid: new Decimal(100),
    totalToPay: new Decimal(0),
  }),
  syncBenefactorFinancials: jest.fn().mockResolvedValue({
    balance: new Decimal(100),
    totalPaid: new Decimal(100),
    totalToPay: new Decimal(0),
  }),
}));

// Import error classes
const { BadRequestError, NotFoundError } = await import(
  "../../../../../src/middleware/appError.js"
);

// Import service after mocking
const {
  recordCashPaymentService,
  getStudentCashPaymentsService,
  PAYMENT_METHOD_LABELS,
} = await import("../../../../../src/services/db/fahrschule/cashPaymentService.js");

describe("CashPaymentService", () => {
  const studentId = "student-123";
  const benefactorId = "benefactor-123";

  const mockStudent = {
    id: studentId,
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@example.com",
    balance: new Decimal(0),
  };

  const mockBenefactor = {
    id: benefactorId,
    name: "Test Company GmbH",
    email: "company@example.com",
  };

  const mockReceipt = {
    id: "receipt-123",
    invoice_number_formatted: "QU-2026-00001",
    total_amount: new Decimal(100),
    issue_date: new Date(),
  };

  const mockTransaction = {
    id: "tx-123",
    student_id: studentId,
    amount: new Decimal(100),
    type: "TOP_UP",
    description: "Barzahlung - Guthaben-Aufladung",
    gateway_provider: "CASH",
    student: mockStudent,
    invoice: mockReceipt,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset mock tx client
    Object.values(mockTxClient.trainingInvoice).forEach((fn: any) => fn.mockReset());
    Object.values(mockTxClient.invoice_line_items).forEach((fn: any) => fn.mockReset());
    Object.values(mockTxClient.creditTransaction).forEach((fn: any) => fn.mockReset());
    Object.values(mockTxClient.student).forEach((fn: any) => fn.mockReset());
    Object.values(mockTxClient.invoiceAuditLog).forEach((fn: any) => fn.mockReset());
  });

  describe("recordCashPaymentService", () => {
    it("should record a cash payment for a student", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockReceipt);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.creditTransaction.create.mockResolvedValue(mockTransaction);
      mockTxClient.student.update.mockResolvedValue(mockStudent);
      mockTxClient.invoiceAuditLog.create.mockResolvedValue({});
      mockPrisma.account.findFirst.mockResolvedValue({ id: "account-123" });

      const result = await recordCashPaymentService({
        student_id: studentId,
        amount: new Decimal(100),
        payment_method: "CASH",
      });

      expect(result.transaction).toBeDefined();
      expect(result.receipt).toBeDefined();
      expect(result.student_balance).toEqual(new Decimal(100));
    });

    it("should record a card payment", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockReceipt);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.creditTransaction.create.mockResolvedValue({
        ...mockTransaction,
        gateway_provider: "CARD",
      });
      mockTxClient.student.update.mockResolvedValue(mockStudent);
      mockTxClient.invoiceAuditLog.create.mockResolvedValue({});
      mockPrisma.account.findFirst.mockResolvedValue(null);

      const result = await recordCashPaymentService({
        student_id: studentId,
        amount: 100,
        payment_method: "CARD",
        transaction_reference: "CARD-REF-123",
      });

      expect(mockTxClient.creditTransaction.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          gateway_provider: "CARD",
          gateway_reference: "CARD-REF-123",
        }),
        include: expect.any(Object),
      });
    });

    it("should record a bank transfer payment", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockReceipt);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.creditTransaction.create.mockResolvedValue({
        ...mockTransaction,
        gateway_provider: "BANK_TRANSFER",
      });
      mockTxClient.student.update.mockResolvedValue(mockStudent);
      mockTxClient.invoiceAuditLog.create.mockResolvedValue({});

      await recordCashPaymentService({
        student_id: studentId,
        amount: 100,
        payment_method: "BANK_TRANSFER",
      });

      expect(mockTxClient.creditTransaction.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          gateway_provider: "BANK_TRANSFER",
        }),
        include: expect.any(Object),
      });
    });

    it("should throw error when neither student_id nor benefactor_id provided", async () => {
      await expect(
        recordCashPaymentService({
          amount: 100,
          payment_method: "CASH",
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw error when both student_id and benefactor_id provided", async () => {
      await expect(
        recordCashPaymentService({
          student_id: studentId,
          benefactor_id: benefactorId,
          amount: 100,
          payment_method: "CASH",
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw error when amount is zero or negative", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

      await expect(
        recordCashPaymentService({
          student_id: studentId,
          amount: 0,
          payment_method: "CASH",
        })
      ).rejects.toThrow(BadRequestError);

      await expect(
        recordCashPaymentService({
          student_id: studentId,
          amount: -50,
          payment_method: "CASH",
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw error when benefactor not found", async () => {
      mockPrisma.benefactor.findUnique.mockResolvedValue(null);

      await expect(
        recordCashPaymentService({
          benefactor_id: benefactorId,
          amount: 100,
          payment_method: "CASH",
        })
      ).rejects.toThrow(NotFoundError);
    });

    it("should record payment for benefactor", async () => {
      mockPrisma.benefactor.findUnique.mockResolvedValue(mockBenefactor);
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockReceipt);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.creditTransaction.create.mockResolvedValue({
        ...mockTransaction,
        student_id: null,
        benefactor_id: benefactorId,
        benefactor: mockBenefactor,
      });
      mockTxClient.invoiceAuditLog.create.mockResolvedValue({});

      const result = await recordCashPaymentService({
        benefactor_id: benefactorId,
        amount: 100,
        payment_method: "CASH",
      });

      expect(result.transaction).toBeDefined();
      expect(mockTxClient.creditTransaction.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          benefactor: { connect: { id: benefactorId } },
        }),
        include: expect.any(Object),
      });
    });

    it("should create receipt with correct line item", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockReceipt);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.creditTransaction.create.mockResolvedValue(mockTransaction);
      mockTxClient.student.update.mockResolvedValue(mockStudent);
      mockTxClient.invoiceAuditLog.create.mockResolvedValue({});

      await recordCashPaymentService({
        student_id: studentId,
        amount: 100,
        payment_method: "CASH",
        description: "Custom description",
      });

      expect(mockTxClient.invoice_line_items.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          description: "Custom description",
        }),
      });
    });

    it("should create audit log entry", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockReceipt);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.creditTransaction.create.mockResolvedValue(mockTransaction);
      mockTxClient.student.update.mockResolvedValue(mockStudent);
      mockTxClient.invoiceAuditLog.create.mockResolvedValue({});

      await recordCashPaymentService(
        {
          student_id: studentId,
          amount: 100,
          payment_method: "CASH",
          received_by: "admin-123",
        },
        { userId: "admin-123", ipAddress: "127.0.0.1" }
      );

      expect(mockTxClient.invoiceAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          action: "CREATED",
          performed_by: "admin-123",
          ip_address: "127.0.0.1",
        }),
      });
    });
  });

  describe("getStudentCashPaymentsService", () => {
    it("should return cash payments for a student", async () => {
      const payments = [mockTransaction, { ...mockTransaction, id: "tx-456" }];
      mockPrisma.creditTransaction.findMany.mockResolvedValue(payments);
      mockPrisma.creditTransaction.count.mockResolvedValue(2);

      const result = await getStudentCashPaymentsService(studentId);

      expect(result.transactions).toHaveLength(2);
      expect(result.total).toBe(2);
    });

    it("should filter by payment method", async () => {
      mockPrisma.creditTransaction.findMany.mockResolvedValue([mockTransaction]);
      mockPrisma.creditTransaction.count.mockResolvedValue(1);

      await getStudentCashPaymentsService(studentId, {
        payment_method: "CASH",
      });

      expect(mockPrisma.creditTransaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            gateway_provider: { equals: "CASH" },
          }),
        })
      );
    });

    it("should apply pagination", async () => {
      mockPrisma.creditTransaction.findMany.mockResolvedValue([]);
      mockPrisma.creditTransaction.count.mockResolvedValue(0);

      await getStudentCashPaymentsService(studentId, {
        limit: 10,
        offset: 20,
      });

      expect(mockPrisma.creditTransaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 10,
          skip: 20,
        })
      );
    });

    it("should filter by endDate", async () => {
      const endDate = new Date("2026-12-31");
      mockPrisma.creditTransaction.findMany.mockResolvedValue([]);
      mockPrisma.creditTransaction.count.mockResolvedValue(0);

      await getStudentCashPaymentsService(studentId, {
        endDate,
      });

      expect(mockPrisma.creditTransaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            created_at: { lte: endDate },
          }),
        })
      );
    });

    it("should filter by startDate", async () => {
      const startDate = new Date("2026-01-01");
      mockPrisma.creditTransaction.findMany.mockResolvedValue([]);
      mockPrisma.creditTransaction.count.mockResolvedValue(0);

      await getStudentCashPaymentsService(studentId, {
        startDate,
      });

      expect(mockPrisma.creditTransaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            created_at: { gte: startDate },
          }),
        })
      );
    });

    it("should return empty array when no payments exist", async () => {
      mockPrisma.creditTransaction.findMany.mockResolvedValue([]);
      mockPrisma.creditTransaction.count.mockResolvedValue(0);

      const result = await getStudentCashPaymentsService(studentId);

      expect(result.transactions).toEqual([]);
      expect(result.total).toBe(0);
    });

    it("should use default pagination values", async () => {
      mockPrisma.creditTransaction.findMany.mockResolvedValue([]);
      mockPrisma.creditTransaction.count.mockResolvedValue(0);

      await getStudentCashPaymentsService(studentId);

      expect(mockPrisma.creditTransaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 50,
          skip: 0,
        })
      );
    });
  });

  describe("Payment Method Labels", () => {
    it("should have German labels for all payment methods", () => {
      expect(PAYMENT_METHOD_LABELS.CASH).toBe("Barzahlung");
      expect(PAYMENT_METHOD_LABELS.CARD).toBe("Kartenzahlung");
      expect(PAYMENT_METHOD_LABELS.BANK_TRANSFER).toBe("Überweisung");
    });
  });

  describe("Decimal Precision", () => {
    it("should handle precise decimal amounts", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockReceipt);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.creditTransaction.create.mockResolvedValue({
        ...mockTransaction,
        amount: new Decimal("99.99"),
      });
      mockTxClient.student.update.mockResolvedValue(mockStudent);
      mockTxClient.invoiceAuditLog.create.mockResolvedValue({});

      const result = await recordCashPaymentService({
        student_id: studentId,
        amount: new Decimal("99.99"),
        payment_method: "CASH",
      });

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          total_amount: new Decimal("99.99"),
        }),
      });
    });

    it("should accept number input and convert to Decimal", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockReceipt);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.creditTransaction.create.mockResolvedValue(mockTransaction);
      mockTxClient.student.update.mockResolvedValue(mockStudent);
      mockTxClient.invoiceAuditLog.create.mockResolvedValue({});

      await recordCashPaymentService({
        student_id: studentId,
        amount: 150.50, // number input
        payment_method: "CASH",
      });

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          total_amount: expect.any(Object), // Should be Decimal
        }),
      });
    });
  });
});
