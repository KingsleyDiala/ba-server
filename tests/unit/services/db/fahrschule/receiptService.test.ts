/**
 * Receipt Service Unit Tests
 *
 * Tests receipt (Quittung) creation and PDF generation:
 * - createReceiptService - Create receipt for payment
 * - getReceiptPDFService - Generate PDF for receipt
 * - generateAndStoreReceiptPDF - Generate and upload PDF to S3
 *
 * CRITICAL: Tests financial document generation accuracy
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
    findUnique: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  invoice_line_items: {
    create: jest.fn() as jest.Mock<any>,
  },
  invoiceAuditLog: {
    create: jest.fn() as jest.Mock<any>,
  },
};

// Mock Prisma client
const mockPrisma = {
  trainingInvoice: {
    findUnique: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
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

// Mock payment service
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/paymentService.js", () => ({
  __esModule: true,
  generateInvoiceNumber: jest.fn().mockResolvedValue({
    prefix: "QU",
    year: 2026,
    sequence: 1,
    formatted: "QU-2026-00001",
  }),
}));

// Mock company settings
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getCompanySettings: jest.fn().mockResolvedValue({
    company_name: "Test Fahrschule",
    address: "Teststr. 1",
    postcode: "12345",
    city: "Berlin",
    company_phone_1: "+49 30 123456",
    company_email: "info@test.de",
    company_website: "www.test.de",
    vat_number: "DE123456789",
    tax_id: "123/456/78901",
    managing_directors: "Max Mustermann",
    registration_court: "Berlin",
    registration_number: "HRB 12345",
    monday_is_open: true,
    monday_open_time: "08:00",
    monday_close_time: "18:00",
    logo_file: null,
  }),
}));

// Mock Puppeteer
const mockPage = {
  setContent: jest.fn().mockResolvedValue(undefined),
  pdf: jest.fn().mockResolvedValue(new Uint8Array([1, 2, 3, 4])),
  close: jest.fn().mockResolvedValue(undefined),
};

const mockBrowser = {
  newPage: jest.fn().mockResolvedValue(mockPage),
};

jest.unstable_mockModule("../../../../../src/utils/puppeteer-browser.js", () => ({
  __esModule: true,
  getPuppeteerBrowser: jest.fn().mockResolvedValue(mockBrowser),
}));

// Mock file upload service
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/files-service.js", () => ({
  __esModule: true,
  uploadFileService: jest.fn().mockResolvedValue({
    fileRecord: { id: "file-123" },
  }),
}));

// Mock fs
jest.unstable_mockModule("fs", () => ({
  __esModule: true,
  default: {
    readFileSync: jest.fn().mockReturnValue("<html>{{receipt.number}}</html>"),
  },
  readFileSync: jest.fn().mockReturnValue("<html>{{receipt.number}}</html>"),
}));

// Mock path
jest.unstable_mockModule("path", () => ({
  __esModule: true,
  default: {
    join: (...args: string[]) => args.join("/"),
    dirname: (p: string) => p.substring(0, p.lastIndexOf("/")),
  },
  join: (...args: string[]) => args.join("/"),
  dirname: (p: string) => p.substring(0, p.lastIndexOf("/")),
}));

// Mock url
jest.unstable_mockModule("url", () => ({
  __esModule: true,
  fileURLToPath: (url: string) => url.replace("file://", ""),
}));

// Mock Handlebars
jest.unstable_mockModule("handlebars", () => {
  const compiledTemplate = jest.fn().mockReturnValue("<html>Receipt content</html>");
  return {
    __esModule: true,
    default: {
      compile: jest.fn().mockReturnValue(compiledTemplate),
      registerHelper: jest.fn(),
    },
    compile: jest.fn().mockReturnValue(compiledTemplate),
    registerHelper: jest.fn(),
  };
});

// Mock AWS S3
jest.unstable_mockModule("@aws-sdk/client-s3", () => ({
  __esModule: true,
  S3Client: jest.fn().mockImplementation(() => ({
    send: jest.fn(),
  })),
  GetObjectCommand: jest.fn(),
}));

// Mock env
jest.unstable_mockModule("../../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    AWS_REGION: "eu-central-1",
    AWS_ACCESS_KEY_ID: "test-key",
    AWS_SECRET_ACCESS_KEY: "test-secret",
    AWS_S3_PRIVATE_BUCKET_NAME: "test-bucket",
  },
}));

// Mock opening hours
jest.unstable_mockModule("../../../../../src/utils/opening-hours.js", () => ({
  __esModule: true,
  buildOpeningHours: jest.fn().mockReturnValue([
    { day: "Montag", hours: "08:00 - 18:00" },
  ]),
}));

// Import error classes
const { BadRequestError, NotFoundError } = await import(
  "../../../../../src/middleware/appError.js"
);

// Import service after mocking
const {
  createReceiptService,
  getReceiptPDFService,
  generateAndStoreReceiptPDF,
  formatGermanNumber,
  formatGermanDate,
  PAYMENT_METHOD_LABELS,
} = await import("../../../../../src/services/db/fahrschule/receiptService.js");

describe("ReceiptService", () => {
  const studentId = "student-123";
  const benefactorId = "benefactor-123";

  const mockStudent = {
    id: studentId,
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@example.com",
    address: "Studentenstr. 1",
    postcode: "10115",
    city: "Berlin",
    branch: { id: "branch-1", name: "Main Branch" },
    classes: [{ name: "B" }],
  };

  const mockReceipt = {
    id: "receipt-123",
    student_id: studentId,
    benefactor_id: null,
    invoice_type: "RECEIPT",
    invoice_prefix: "QU",
    invoice_year: 2026,
    invoice_sequence: 1,
    invoice_number_formatted: "QU-2026-00001",
    issue_date: new Date(),
    due_date: new Date(),
    delivery_date: new Date(),
    subtotal: new Decimal(100),
    tax_amount: new Decimal(0), // No VAT on prepayments
    total_amount: new Decimal(100),
    amount_paid: new Decimal(100),
    balance_due: new Decimal(0),
    status: "PAID",
    paid_at: new Date(),
    note: "Guthaben-Aufladung",
    student: mockStudent,
    benefactor: null,
    invoice_line_items: [
      {
        id: "item-1",
        description: "Guthaben-Aufladung",
        quantity: 1,
        unit_price: new Decimal(100),
        tax_rate: new Decimal(0),
        line_total: new Decimal(100),
        line_tax: new Decimal(0),
        created_at: new Date(),
      },
    ],
    credit_transactions: [],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset mock tx client
    Object.values(mockTxClient.trainingInvoice).forEach((fn: any) => fn.mockReset());
    Object.values(mockTxClient.invoice_line_items).forEach((fn: any) => fn.mockReset());
    Object.values(mockTxClient.invoiceAuditLog).forEach((fn: any) => fn.mockReset());
  });

  describe("createReceiptService", () => {
    it("should create a receipt for a student payment", async () => {
      mockTxClient.trainingInvoice.findFirst.mockResolvedValue(null);
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockReceipt);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.invoiceAuditLog.create.mockResolvedValue({});

      const result = await createReceiptService({
        student_id: studentId,
        amount: new Decimal(100),
        description: "Test payment",
      });

      expect(result.id).toBe("receipt-123");
      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          student: { connect: { id: studentId } },
          invoice_type: "RECEIPT",
          status: "PAID",
          total_amount: new Decimal(100),
        }),
      });
    });

    it("should throw error when neither student_id nor benefactor_id provided", async () => {
      await expect(
        createReceiptService({
          amount: 100,
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw error when both student_id and benefactor_id provided", async () => {
      await expect(
        createReceiptService({
          student_id: studentId,
          benefactor_id: benefactorId,
          amount: 100,
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw error when amount is zero or negative", async () => {
      await expect(
        createReceiptService({
          student_id: studentId,
          amount: 0,
        })
      ).rejects.toThrow(BadRequestError);

      await expect(
        createReceiptService({
          student_id: studentId,
          amount: -50,
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should create receipt for benefactor", async () => {
      mockTxClient.trainingInvoice.findFirst.mockResolvedValue(null);
      mockTxClient.trainingInvoice.create.mockResolvedValue({
        ...mockReceipt,
        student_id: null,
        benefactor_id: benefactorId,
      });
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.invoiceAuditLog.create.mockResolvedValue({});

      const result = await createReceiptService({
        benefactor_id: benefactorId,
        amount: 100,
      });

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          benefactor: { connect: { id: benefactorId } },
        }),
      });
    });

    it("should not add VAT to prepayment receipts", async () => {
      mockTxClient.trainingInvoice.findFirst.mockResolvedValue(null);
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockReceipt);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.invoiceAuditLog.create.mockResolvedValue({});

      await createReceiptService({
        student_id: studentId,
        amount: 100,
      });

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          subtotal: new Decimal(100),
          tax_amount: new Decimal(0), // No VAT on prepayments
          total_amount: new Decimal(100),
        }),
      });
    });

    it("should create audit log entry", async () => {
      mockTxClient.trainingInvoice.findFirst.mockResolvedValue(null);
      mockTxClient.trainingInvoice.create.mockResolvedValue(mockReceipt);
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.invoiceAuditLog.create.mockResolvedValue({});

      await createReceiptService(
        { student_id: studentId, amount: 100 },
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

  describe("getReceiptPDFService", () => {
    it("should generate PDF for a valid receipt", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockReceipt);

      const result = await getReceiptPDFService("receipt-123");

      expect(result).toBeInstanceOf(Buffer);
      expect(mockBrowser.newPage).toHaveBeenCalled();
      expect(mockPage.setContent).toHaveBeenCalled();
      expect(mockPage.pdf).toHaveBeenCalledWith({
        format: "A4",
        printBackground: true,
        margin: { top: "0", right: "0", bottom: "0", left: "0" },
      });
      expect(mockPage.close).toHaveBeenCalled();
    });

    it("should throw NotFoundError when receipt not found", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(getReceiptPDFService("nonexistent")).rejects.toThrow(
        NotFoundError
      );
    });

    it("should throw BadRequestError when document is not a receipt", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockReceipt,
        invoice_type: "SERVICE",
      });

      await expect(getReceiptPDFService("receipt-123")).rejects.toThrow(
        BadRequestError
      );
    });

    it("should handle receipt with benefactor instead of student", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockReceipt,
        student_id: null,
        benefactor_id: benefactorId,
        student: null,
        benefactor: {
          id: benefactorId,
          name: "Test Company GmbH",
          address: "Firmenstr. 1",
          postcode: "10117",
          city: "Berlin",
        },
      });

      const result = await getReceiptPDFService("receipt-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle receipt without branch", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockReceipt,
        student: {
          ...mockStudent,
          branch: null,
        },
      });

      const result = await getReceiptPDFService("receipt-123");

      expect(result).toBeInstanceOf(Buffer);
    });
  });

  describe("generateAndStoreReceiptPDF", () => {
    it("should generate and upload PDF to S3", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockReceipt);
      mockPrisma.trainingInvoice.update.mockResolvedValue({});

      const result = await generateAndStoreReceiptPDF("receipt-123");

      expect(result).toBeInstanceOf(Buffer);
      expect(mockPrisma.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "receipt-123" },
        data: { file: { connect: { id: "file-123" } } },
      });
    });

    it("should throw NotFoundError when receipt not found", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(generateAndStoreReceiptPDF("nonexistent")).rejects.toThrow(
        /not found/i
      );
    });
  });

  describe("formatGermanNumber", () => {
    it("should format numbers with German locale", () => {
      expect(formatGermanNumber(1234.56)).toBe("1.234,56");
      expect(formatGermanNumber(0)).toBe("0,00");
      expect(formatGermanNumber(99.9)).toBe("99,90");
    });

    it("should handle Decimal input", () => {
      expect(formatGermanNumber(new Decimal("1234.56"))).toBe("1.234,56");
    });

    it("should handle null and undefined", () => {
      expect(formatGermanNumber(null)).toBe("0,00");
      expect(formatGermanNumber(undefined)).toBe("0,00");
    });
  });

  describe("formatGermanDate", () => {
    it("should format dates in German format", () => {
      const date = new Date("2026-01-15");
      expect(formatGermanDate(date)).toBe("15.01.2026");
    });

    it("should handle null and undefined", () => {
      expect(formatGermanDate(null)).toBe("");
      expect(formatGermanDate(undefined)).toBe("");
    });
  });

  describe("PAYMENT_METHOD_LABELS", () => {
    it("should have German labels for all payment methods", () => {
      expect(PAYMENT_METHOD_LABELS.CASH).toBe("Barzahlung");
      expect(PAYMENT_METHOD_LABELS.CARD).toBe("Kartenzahlung");
      expect(PAYMENT_METHOD_LABELS.BANK_TRANSFER).toBe("Überweisung");
      expect(PAYMENT_METHOD_LABELS.ONLINE).toBe("Online-Zahlung");
      expect(PAYMENT_METHOD_LABELS.CREDIT).toBe("Guthaben");
    });
  });

  describe("Decimal Precision", () => {
    it("should handle precise decimal amounts", async () => {
      mockTxClient.trainingInvoice.findFirst.mockResolvedValue(null);
      mockTxClient.trainingInvoice.create.mockResolvedValue({
        ...mockReceipt,
        total_amount: new Decimal("99.99"),
      });
      mockTxClient.invoice_line_items.create.mockResolvedValue({});
      mockTxClient.invoiceAuditLog.create.mockResolvedValue({});

      await createReceiptService({
        student_id: studentId,
        amount: new Decimal("99.99"),
      });

      expect(mockTxClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          total_amount: new Decimal("99.99"),
        }),
      });
    });
  });
});
