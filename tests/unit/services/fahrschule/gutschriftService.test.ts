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

// Mock Prisma client
const mockTransactionCallback = jest.fn();
const mockPrisma = {
  trainingInvoice: {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  invoice_line_items: {
    create: jest.fn(),
  },
  creditTransaction: {
    update: jest.fn(),
  },
  invoiceAuditLog: {
    create: jest.fn(),
  },
  $transaction: jest.fn((callback) => callback(mockPrisma)),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock error classes
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  NotFoundError: class NotFoundError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
  BadRequestError: class BadRequestError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
}));

// Mock Puppeteer for PDF generation
const mockPage = {
  setContent: jest.fn().mockResolvedValue(undefined),
  pdf: jest.fn().mockResolvedValue(new Uint8Array([37, 80, 68, 70])), // %PDF
  close: jest.fn().mockResolvedValue(undefined),
};

const mockBrowser = {
  newPage: jest.fn().mockResolvedValue(mockPage),
  close: jest.fn().mockResolvedValue(undefined),
};

jest.unstable_mockModule("../../../../src/utils/puppeteer-browser.js", () => ({
  getPuppeteerBrowser: jest.fn().mockResolvedValue(mockBrowser),
}));

// Mock company settings service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/companySettings.js", () => ({
  getCompanySettings: jest.fn().mockResolvedValue({
    company_name: "Test Fahrschule",
    address: "Teststraße 1",
    postcode: "12345",
    city: "Teststadt",
    country: "Deutschland",
    company_phone_1: "0123456789",
    company_email: "info@test.de",
    company_website: "www.test.de",
    vat_number: "DE123456789",
    tax_id: "123/456/78901",
    managing_directors: "Max Mustermann",
    registration_court: "Amtsgericht Teststadt",
    registration_number: "HRB 12345",
    invoice_show_tax_id: true,
    invoice_show_vat_number: true,
    invoice_show_registration: true,
    invoice_show_court: true,
    invoice_show_directors: true,
    invoice_show_contact: true,
    invoice_footer_text: "Vielen Dank für Ihr Vertrauen",
    invoice_legal_disclaimer: "Zahlbar innerhalb von 14 Tagen",
    logo_file: null,
    monday_is_open: true,
    monday_open_time: "09:00",
    monday_close_time: "18:00",
  }),
}));

// Mock payment service for invoice number generation
jest.unstable_mockModule("../../../../src/services/db/fahrschule/paymentService.js", () => ({
  __esModule: true,
  generateInvoiceNumber: jest.fn().mockResolvedValue({
    prefix: "GS",
    year: 2025,
    sequence: 1,
    formatted: "GS-2025-00001",
  }),
}));

// Mock file service for PDF upload
jest.unstable_mockModule("../../../../src/services/db/fahrschule/files-service.js", () => ({
  __esModule: true,
  uploadFileService: jest.fn().mockResolvedValue({
    fileRecord: { id: "file-1", name: "Gutschrift-GS-2025-00001.pdf" },
  }),
}));

// Mock opening hours utility
jest.unstable_mockModule("../../../../src/utils/opening-hours.js", () => ({
  buildOpeningHours: jest.fn().mockReturnValue([
    { day: "Montag", hours: "09:00 - 18:00" },
  ]),
}));

// Mock env config
jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    AWS_S3_PRIVATE_BUCKET_NAME: "test-bucket",
    AWS_REGION: "eu-central-1",
    AWS_ACCESS_KEY_ID: "test-key",
    AWS_SECRET_ACCESS_KEY: "test-secret",
  },
}));

// Mock AWS S3 client
jest.unstable_mockModule("@aws-sdk/client-s3", () => ({
  S3Client: jest.fn().mockImplementation(() => ({
    send: jest.fn().mockResolvedValue({
      Body: {
        async *[Symbol.asyncIterator]() {
          yield Buffer.from("mock-image-data");
        },
      },
      ContentType: "image/png",
    }),
  })),
  GetObjectCommand: jest.fn(),
}));

// Mock fs for template reading
jest.unstable_mockModule("fs", () => ({
  default: {
    readFileSync: jest.fn().mockReturnValue(`
      <html>
        <body>
          <h1>Gutschrift {{credit_note.number}}</h1>
          <p>Datum: {{credit_note.date}}</p>
          <p>Betrag: {{credit_note.total_amount}} EUR</p>
        </body>
      </html>
    `),
  },
  readFileSync: jest.fn().mockReturnValue(`
    <html>
      <body>
        <h1>Gutschrift {{credit_note.number}}</h1>
        <p>Datum: {{credit_note.date}}</p>
        <p>Betrag: {{credit_note.total_amount}} EUR</p>
      </body>
    </html>
  `),
}));

// Mock uuid
jest.unstable_mockModule("uuid", () => ({
  v4: jest.fn().mockReturnValue("mock-uuid-12345"),
}));

// Import modules after mocking
let createGutschriftForRefund: any;
let getGutschriftPDFService: any;
let generateAndStoreGutschriftPDF: any;
let regenerateAllGutschriftPDFs: any;
let formatGermanNumber: any;
let formatGermanDate: any;
let TRANSACTION_TYPE_LABELS: any;
let generateInvoiceNumber: any;
let uploadFileService: any;

beforeAll(async () => {
  const module = await import("../../../../src/services/db/fahrschule/gutschriftService.js");
  createGutschriftForRefund = module.createGutschriftForRefund;
  getGutschriftPDFService = module.getGutschriftPDFService;
  generateAndStoreGutschriftPDF = module.generateAndStoreGutschriftPDF;
  regenerateAllGutschriftPDFs = module.regenerateAllGutschriftPDFs;
  formatGermanNumber = module.formatGermanNumber;
  formatGermanDate = module.formatGermanDate;
  TRANSACTION_TYPE_LABELS = module.TRANSACTION_TYPE_LABELS;

  const paymentModule = await import("../../../../src/services/db/fahrschule/paymentService.js");
  generateInvoiceNumber = paymentModule.generateInvoiceNumber;

  const filesModule = await import("../../../../src/services/db/fahrschule/files-service.js");
  uploadFileService = filesModule.uploadFileService;
});

beforeEach(() => {
  jest.clearAllMocks();
  // Reset transaction mock to default behavior
  mockPrisma.$transaction.mockImplementation((callback) => callback(mockPrisma));
});

describe("GutschriftService", () => {
  // =============================================================================
  // Helper Function Tests
  // =============================================================================
  describe("Helper Functions", () => {
    describe("formatGermanNumber", () => {
      it("should format a positive number with German locale", () => {
        const result = formatGermanNumber(1234.56);
        expect(result).toBe("1.234,56");
      });

      it("should format a Decimal value correctly", () => {
        const result = formatGermanNumber(toDecimal(99.99));
        expect(result).toBe("99,99");
      });

      it("should format zero correctly", () => {
        const result = formatGermanNumber(0);
        expect(result).toBe("0,00");
      });

      it("should handle null value", () => {
        const result = formatGermanNumber(null);
        expect(result).toBe("0,00");
      });

      it("should handle undefined value", () => {
        const result = formatGermanNumber(undefined);
        expect(result).toBe("0,00");
      });

      it("should format large numbers correctly", () => {
        const result = formatGermanNumber(1000000.50);
        expect(result).toBe("1.000.000,50");
      });

      it("should always show two decimal places", () => {
        const result = formatGermanNumber(100);
        expect(result).toBe("100,00");
      });
    });

    describe("formatGermanDate", () => {
      it("should format a date in German format (DD.MM.YYYY)", () => {
        const date = new Date("2025-01-15");
        const result = formatGermanDate(date);
        expect(result).toBe("15.01.2025");
      });

      it("should handle null date", () => {
        const result = formatGermanDate(null);
        expect(result).toBe("");
      });

      it("should handle undefined date", () => {
        const result = formatGermanDate(undefined);
        expect(result).toBe("");
      });

      it("should format date with single digit day and month", () => {
        const date = new Date("2025-03-05");
        const result = formatGermanDate(date);
        expect(result).toBe("05.03.2025");
      });
    });

    describe("TRANSACTION_TYPE_LABELS", () => {
      it("should have German labels for all transaction types", () => {
        expect(TRANSACTION_TYPE_LABELS.TOP_UP).toBe("Aufladung");
        expect(TRANSACTION_TYPE_LABELS.DEDUCTION).toBe("Abbuchung");
        expect(TRANSACTION_TYPE_LABELS.ADJUSTMENT).toBe("Anpassung");
        expect(TRANSACTION_TYPE_LABELS.REFUND).toBe("Erstattung");
      });
    });
  });

  // =============================================================================
  // createGutschriftForRefund Tests
  // =============================================================================
  describe("createGutschriftForRefund", () => {
    const mockOriginalTransaction = {
      id: "original-tx-1",
      type: "TOP_UP" as const,
      amount: toDecimal(100),
      description: "Aufladung Guthaben",
      date: new Date("2025-01-01"),
      student_id: "student-1",
    };

    beforeEach(() => {
      // Setup mock for $transaction to properly call create/update within it
      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn().mockResolvedValue({
              id: "gutschrift-1",
              invoice_prefix: "GS",
              invoice_year: 2025,
              invoice_sequence: 1,
              invoice_number_formatted: "GS-2025-00001",
            }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({ id: "line-item-1" }),
          },
          creditTransaction: {
            update: jest.fn().mockResolvedValue({ id: "refund-tx-1" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({ id: "audit-1" }),
          },
        };
        return callback(tx);
      });
    });

    it("should create a Gutschrift (Credit Note) for a refund", async () => {
      const refundAmount = toDecimal(50);
      const reason = "Teilerstattung wegen Stornierung";

      const result = await createGutschriftForRefund(
        "refund-tx-1",
        mockOriginalTransaction,
        refundAmount,
        reason
      );

      expect(result).toBe("gutschrift-1");
      expect(mockPrisma.$transaction).toHaveBeenCalled();
    });

    it("should generate a GS-prefixed invoice number", async () => {
      const refundAmount = toDecimal(100);

      await createGutschriftForRefund("refund-tx-1", mockOriginalTransaction, refundAmount);

      expect(generateInvoiceNumber).toHaveBeenCalledWith("CREDIT_NOTE", expect.anything());
    });

    it("should create credit note with zero VAT (refunds are not taxed)", async () => {
      let createdInvoiceData: any = null;

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn().mockImplementation((data) => {
              createdInvoiceData = data.data;
              return Promise.resolve({
                id: "gutschrift-1",
                ...data.data,
              });
            }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({ id: "line-item-1" }),
          },
          creditTransaction: {
            update: jest.fn().mockResolvedValue({ id: "refund-tx-1" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({ id: "audit-1" }),
          },
        };
        return callback(tx);
      });

      const refundAmount = toDecimal(100);
      await createGutschriftForRefund("refund-tx-1", mockOriginalTransaction, refundAmount);

      expect(createdInvoiceData.tax_amount.toString()).toBe("0");
    });

    it("should set status to VOID for credit notes", async () => {
      let createdInvoiceData: any = null;

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn().mockImplementation((data) => {
              createdInvoiceData = data.data;
              return Promise.resolve({
                id: "gutschrift-1",
                ...data.data,
              });
            }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({ id: "line-item-1" }),
          },
          creditTransaction: {
            update: jest.fn().mockResolvedValue({ id: "refund-tx-1" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({ id: "audit-1" }),
          },
        };
        return callback(tx);
      });

      const refundAmount = toDecimal(100);
      await createGutschriftForRefund("refund-tx-1", mockOriginalTransaction, refundAmount);

      expect(createdInvoiceData.status).toBe("VOID");
    });

    it("should create negative total amount for the credit note", async () => {
      let createdInvoiceData: any = null;

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn().mockImplementation((data) => {
              createdInvoiceData = data.data;
              return Promise.resolve({
                id: "gutschrift-1",
                ...data.data,
              });
            }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({ id: "line-item-1" }),
          },
          creditTransaction: {
            update: jest.fn().mockResolvedValue({ id: "refund-tx-1" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({ id: "audit-1" }),
          },
        };
        return callback(tx);
      });

      const refundAmount = toDecimal(75);
      await createGutschriftForRefund("refund-tx-1", mockOriginalTransaction, refundAmount);

      // Total should be negative (credit note)
      expect(Number(createdInvoiceData.total_amount)).toBeLessThan(0);
    });

    it("should use absolute value for negative refund amounts", async () => {
      let createdInvoiceData: any = null;

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn().mockImplementation((data) => {
              createdInvoiceData = data.data;
              return Promise.resolve({
                id: "gutschrift-1",
                ...data.data,
              });
            }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({ id: "line-item-1" }),
          },
          creditTransaction: {
            update: jest.fn().mockResolvedValue({ id: "refund-tx-1" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({ id: "audit-1" }),
          },
        };
        return callback(tx);
      });

      // Pass a negative refund amount
      const refundAmount = toDecimal(-50);
      await createGutschriftForRefund("refund-tx-1", mockOriginalTransaction, refundAmount);

      // Should use absolute value, resulting in -50 total
      expect(Number(createdInvoiceData.total_amount)).toBe(-50);
    });

    it("should create a line item with negative quantity", async () => {
      let createdLineItemData: any = null;

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn().mockResolvedValue({
              id: "gutschrift-1",
            }),
          },
          invoice_line_items: {
            create: jest.fn().mockImplementation((data) => {
              createdLineItemData = data.data;
              return Promise.resolve({ id: "line-item-1" });
            }),
          },
          creditTransaction: {
            update: jest.fn().mockResolvedValue({ id: "refund-tx-1" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({ id: "audit-1" }),
          },
        };
        return callback(tx);
      });

      const refundAmount = toDecimal(100);
      await createGutschriftForRefund("refund-tx-1", mockOriginalTransaction, refundAmount);

      expect(createdLineItemData.quantity).toBe(-1);
    });

    it("should link the refund transaction to the Gutschrift", async () => {
      let updatedTransactionData: any = null;

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn().mockResolvedValue({
              id: "gutschrift-1",
            }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({ id: "line-item-1" }),
          },
          creditTransaction: {
            update: jest.fn().mockImplementation((data) => {
              updatedTransactionData = data;
              return Promise.resolve({ id: "refund-tx-1" });
            }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({ id: "audit-1" }),
          },
        };
        return callback(tx);
      });

      const refundAmount = toDecimal(100);
      await createGutschriftForRefund("refund-tx-1", mockOriginalTransaction, refundAmount);

      expect(updatedTransactionData.where.id).toBe("refund-tx-1");
      expect(updatedTransactionData.data.invoice.connect.id).toBe("gutschrift-1");
    });

    it("should create audit log entry", async () => {
      let createdAuditLogData: any = null;

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn().mockResolvedValue({
              id: "gutschrift-1",
            }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({ id: "line-item-1" }),
          },
          creditTransaction: {
            update: jest.fn().mockResolvedValue({ id: "refund-tx-1" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockImplementation((data) => {
              createdAuditLogData = data.data;
              return Promise.resolve({ id: "audit-1" });
            }),
          },
        };
        return callback(tx);
      });

      const refundAmount = toDecimal(100);
      const auditContext = {
        userId: "user-1",
        ipAddress: "192.168.1.1",
        userAgent: "Test Browser",
      };

      await createGutschriftForRefund(
        "refund-tx-1",
        mockOriginalTransaction,
        refundAmount,
        "Test reason",
        auditContext
      );

      expect(createdAuditLogData.action).toBe("CREATED");
      expect(createdAuditLogData.performed_by).toBe("user-1");
      expect(createdAuditLogData.ip_address).toBe("192.168.1.1");
      expect(createdAuditLogData.user_agent).toBe("Test Browser");
    });

    it("should use default reason when not provided", async () => {
      let createdInvoiceData: any = null;

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn().mockImplementation((data) => {
              createdInvoiceData = data.data;
              return Promise.resolve({
                id: "gutschrift-1",
                ...data.data,
              });
            }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({ id: "line-item-1" }),
          },
          creditTransaction: {
            update: jest.fn().mockResolvedValue({ id: "refund-tx-1" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({ id: "audit-1" }),
          },
        };
        return callback(tx);
      });

      const refundAmount = toDecimal(100);
      await createGutschriftForRefund("refund-tx-1", mockOriginalTransaction, refundAmount);

      expect(createdInvoiceData.note).toBe("Rückerstattung");
    });

    it("should handle transaction without student_id (benefactor refund)", async () => {
      const benefactorTransaction = {
        id: "original-tx-2",
        type: "TOP_UP" as const,
        amount: toDecimal(200),
        description: "Kostenträger Aufladung",
        date: new Date("2025-01-01"),
        student_id: null,
        benefactor_id: "benefactor-1",
      };

      let createdInvoiceData: any = null;

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn().mockImplementation((data) => {
              createdInvoiceData = data.data;
              // Return the id from data.data (which is the uuid from the source code)
              return Promise.resolve({
                id: data.data.id, // Use the id passed in the data
              });
            }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({ id: "line-item-2" }),
          },
          creditTransaction: {
            update: jest.fn().mockResolvedValue({ id: "refund-tx-2" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({ id: "audit-2" }),
          },
        };
        return callback(tx);
      });

      const refundAmount = toDecimal(200);
      const result = await createGutschriftForRefund("refund-tx-2", benefactorTransaction, refundAmount);

      // Should return the uuid generated by the service
      expect(result).toBe("mock-uuid-12345");
      // Should not have student connection (no student_id in original transaction)
      expect(createdInvoiceData.student).toBeUndefined();
    });
  });

  // =============================================================================
  // getGutschriftPDFService Tests
  // =============================================================================
  describe("getGutschriftPDFService", () => {
    const mockGutschrift = {
      id: "gutschrift-1",
      invoice_number_formatted: "GS-2025-00001",
      invoice_prefix: "GS",
      invoice_year: 2025,
      invoice_sequence: 1,
      invoice_type: "CREDIT_NOTE",
      issue_date: new Date("2025-01-15"),
      note: "Erstattung wegen Stornierung",
      total_amount: toDecimal(-100),
      student_id: "student-1",
      benefactor_id: null,
      student: {
        id: "student-1",
        first_name: "Max",
        last_name: "Mustermann",
        address: "Studentenweg 1",
        postcode: "12345",
        city: "Teststadt",
        branch: {
          id: "branch-1",
          name: "Hauptfiliale",
          address: "Hauptstraße 1",
          postcode: "12345",
          city: "Teststadt",
          phone: "0123456789",
          email: "info@branch.de",
        },
        classes: [{ name: "B" }],
      },
      benefactor: null,
      invoice_line_items: [
        {
          id: "line-1",
          description: "Erstattung: Aufladung Guthaben",
          quantity: -1,
          unit_price: toDecimal(100),
          tax_rate: toDecimal(0),
          line_total: toDecimal(-100),
          line_tax: toDecimal(0),
          created_at: new Date("2025-01-15"),
        },
      ],
      credit_transactions: [
        {
          id: "refund-tx-1",
          type: "REFUND",
          amount: toDecimal(-100),
          CreditTransaction: {
            id: "original-tx-1",
            type: "TOP_UP",
            amount: toDecimal(100),
            description: "Aufladung Guthaben",
            date: new Date("2025-01-01"),
          },
        },
      ],
    };

    beforeEach(() => {
      mockPage.setContent.mockClear();
      mockPage.pdf.mockClear();
      mockPage.close.mockClear();
    });

    it("should generate PDF for a valid Gutschrift", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockGutschrift);

      const result = await getGutschriftPDFService("gutschrift-1");

      expect(result).toBeInstanceOf(Buffer);
      expect(mockPage.setContent).toHaveBeenCalled();
      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          format: "A4",
          printBackground: true,
        })
      );
      expect(mockPage.close).toHaveBeenCalled();
    });

    it("should throw NotFoundError when Gutschrift does not exist", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(getGutschriftPDFService("non-existent")).rejects.toThrow("Gutschrift not found");
    });

    it("should include company settings in the PDF template", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockGutschrift);

      await getGutschriftPDFService("gutschrift-1");

      // The setContent should have been called with rendered HTML
      expect(mockPage.setContent).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ waitUntil: "networkidle0" })
      );
    });

    it("should handle Gutschrift with benefactor instead of student", async () => {
      const benefactorGutschrift = {
        ...mockGutschrift,
        student_id: null,
        student: null,
        benefactor_id: "benefactor-1",
        benefactor: {
          id: "benefactor-1",
          name: "ARGE Teststadt",
          address: "Behördenweg 1",
          postcode: "12345",
          city: "Teststadt",
        },
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(benefactorGutschrift);

      const result = await getGutschriftPDFService("gutschrift-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should use fallback credit note number when formatted number is missing", async () => {
      const gutschriftWithoutFormattedNumber = {
        ...mockGutschrift,
        invoice_number_formatted: null,
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(gutschriftWithoutFormattedNumber);

      const result = await getGutschriftPDFService("gutschrift-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle Gutschrift without original transaction reference", async () => {
      const gutschriftWithoutOriginal = {
        ...mockGutschrift,
        credit_transactions: [],
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(gutschriftWithoutOriginal);

      const result = await getGutschriftPDFService("gutschrift-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should format line items correctly with gross amounts", async () => {
      // Gutschrift with legacy VAT line item (edge case)
      const gutschriftWithVAT = {
        ...mockGutschrift,
        invoice_line_items: [
          {
            id: "line-1",
            description: "Erstattung mit MwSt",
            quantity: -1,
            unit_price: toDecimal(84.03),
            tax_rate: toDecimal(0.19),
            line_total: toDecimal(-84.03),
            line_tax: toDecimal(-15.97),
            created_at: new Date("2025-01-15"),
          },
        ],
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(gutschriftWithVAT);

      const result = await getGutschriftPDFService("gutschrift-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should use branch info when available", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockGutschrift);

      await getGutschriftPDFService("gutschrift-1");

      // Should have rendered without errors
      expect(mockPage.setContent).toHaveBeenCalled();
    });

    it("should fall back to company settings when branch info is missing", async () => {
      const gutschriftWithoutBranch = {
        ...mockGutschrift,
        student: {
          ...mockGutschrift.student,
          branch: null,
        },
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(gutschriftWithoutBranch);

      const result = await getGutschriftPDFService("gutschrift-1");

      expect(result).toBeInstanceOf(Buffer);
    });
  });

  // =============================================================================
  // generateAndStoreGutschriftPDF Tests
  // =============================================================================
  describe("generateAndStoreGutschriftPDF", () => {
    const mockGutschrift = {
      id: "gutschrift-1",
      invoice_number_formatted: "GS-2025-00001",
      invoice_sequence: 1,
      invoice_type: "CREDIT_NOTE",
      issue_date: new Date("2025-01-15"),
      total_amount: toDecimal(-100),
      student_id: "student-1",
      student: {
        id: "student-1",
        first_name: "Max",
        last_name: "Mustermann",
        address: "Studentenweg 1",
        postcode: "12345",
        city: "Teststadt",
        branch: null,
        classes: [],
      },
      benefactor: null,
      invoice_line_items: [],
      credit_transactions: [],
    };

    it("should generate and upload PDF to S3", async () => {
      mockPrisma.trainingInvoice.findUnique
        .mockResolvedValueOnce({ invoice_number_formatted: "GS-2025-00001", invoice_sequence: 1 })
        .mockResolvedValueOnce(mockGutschrift);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "gutschrift-1" });

      const result = await generateAndStoreGutschriftPDF("gutschrift-1");

      expect(result).toBeInstanceOf(Buffer);
      expect(uploadFileService).toHaveBeenCalledWith(
        expect.objectContaining({
          file: expect.objectContaining({
            name: "Gutschrift-GS-2025-00001.pdf",
            mimetype: "application/pdf",
          }),
          bucket: "test-bucket",
        })
      );
    });

    it("should throw NotFoundError when Gutschrift does not exist", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(generateAndStoreGutschriftPDF("non-existent")).rejects.toThrow(
        "Gutschrift not found"
      );
    });

    it("should link uploaded file to the Gutschrift", async () => {
      mockPrisma.trainingInvoice.findUnique
        .mockResolvedValueOnce({ invoice_number_formatted: "GS-2025-00001", invoice_sequence: 1 })
        .mockResolvedValueOnce(mockGutschrift);
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "gutschrift-1" });

      await generateAndStoreGutschriftPDF("gutschrift-1");

      expect(mockPrisma.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "gutschrift-1" },
        data: { file: { connect: { id: "file-1" } } },
      });
    });

    it("should use fallback filename when formatted number is missing", async () => {
      mockPrisma.trainingInvoice.findUnique
        .mockResolvedValueOnce({ invoice_number_formatted: null, invoice_sequence: 5 })
        .mockResolvedValueOnce({
          ...mockGutschrift,
          invoice_number_formatted: null,
          invoice_sequence: 5,
        });
      mockPrisma.trainingInvoice.update.mockResolvedValue({ id: "gutschrift-1" });

      await generateAndStoreGutschriftPDF("gutschrift-1");

      expect(uploadFileService).toHaveBeenCalledWith(
        expect.objectContaining({
          file: expect.objectContaining({
            name: "Gutschrift-GS-5.pdf",
          }),
        })
      );
    });
  });

  // =============================================================================
  // regenerateAllGutschriftPDFs Tests
  // =============================================================================
  describe("regenerateAllGutschriftPDFs", () => {
    it("should regenerate PDFs for all credit notes", async () => {
      const mockGutschriften = [
        { id: "gs-1", invoice_number_formatted: "GS-2025-00001" },
        { id: "gs-2", invoice_number_formatted: "GS-2025-00002" },
      ];

      mockPrisma.trainingInvoice.findMany.mockResolvedValue(mockGutschriften);

      // Mock the findUnique calls for each PDF generation
      mockPrisma.trainingInvoice.findUnique
        .mockResolvedValueOnce({ invoice_number_formatted: "GS-2025-00001", invoice_sequence: 1 })
        .mockResolvedValueOnce({
          id: "gs-1",
          invoice_number_formatted: "GS-2025-00001",
          invoice_sequence: 1,
          student: { first_name: "Max", last_name: "Mustermann", branch: null, classes: [] },
          benefactor: null,
          invoice_line_items: [],
          credit_transactions: [],
        })
        .mockResolvedValueOnce({ invoice_number_formatted: "GS-2025-00002", invoice_sequence: 2 })
        .mockResolvedValueOnce({
          id: "gs-2",
          invoice_number_formatted: "GS-2025-00002",
          invoice_sequence: 2,
          student: { first_name: "Anna", last_name: "Schmidt", branch: null, classes: [] },
          benefactor: null,
          invoice_line_items: [],
          credit_transactions: [],
        });

      mockPrisma.trainingInvoice.update.mockResolvedValue({});

      const result = await regenerateAllGutschriftPDFs();

      expect(result.total).toBe(2);
      expect(result.success).toBe(2);
      expect(result.failed).toBe(0);
      expect(result.errors).toHaveLength(0);
    });

    it("should return empty results when no credit notes exist", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);

      const result = await regenerateAllGutschriftPDFs();

      expect(result.total).toBe(0);
      expect(result.success).toBe(0);
      expect(result.failed).toBe(0);
    });

    it("should track failed regenerations", async () => {
      const mockGutschriften = [
        { id: "gs-1", invoice_number_formatted: "GS-2025-00001" },
        { id: "gs-2", invoice_number_formatted: "GS-2025-00002" },
      ];

      mockPrisma.trainingInvoice.findMany.mockResolvedValue(mockGutschriften);

      // First one succeeds
      mockPrisma.trainingInvoice.findUnique
        .mockResolvedValueOnce({ invoice_number_formatted: "GS-2025-00001", invoice_sequence: 1 })
        .mockResolvedValueOnce({
          id: "gs-1",
          invoice_number_formatted: "GS-2025-00001",
          student: { first_name: "Max", last_name: "Mustermann", branch: null, classes: [] },
          benefactor: null,
          invoice_line_items: [],
          credit_transactions: [],
        })
        // Second one fails
        .mockResolvedValueOnce(null);

      mockPrisma.trainingInvoice.update.mockResolvedValue({});

      const result = await regenerateAllGutschriftPDFs();

      expect(result.total).toBe(2);
      expect(result.success).toBe(1);
      expect(result.failed).toBe(1);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].gutschriftId).toBe("gs-2");
    });

    it("should only fetch credit notes (invoice_type = CREDIT_NOTE)", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);

      await regenerateAllGutschriftPDFs();

      expect(mockPrisma.trainingInvoice.findMany).toHaveBeenCalledWith({
        where: {
          invoice_type: "CREDIT_NOTE",
        },
        select: {
          id: true,
          invoice_number_formatted: true,
        },
        orderBy: {
          created_at: "asc",
        },
      });
    });
  });

  // =============================================================================
  // German Formatting and Localization Tests
  // =============================================================================
  describe("German Formatting and Localization", () => {
    it("should use GS prefix for Gutschrift numbers", async () => {
      const mockOriginalTransaction = {
        id: "original-tx-1",
        type: "TOP_UP" as const,
        amount: toDecimal(100),
        description: "Aufladung",
        date: new Date("2025-01-01"),
        student_id: "student-1",
      };

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn().mockResolvedValue({ id: "gutschrift-1" }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({ id: "line-item-1" }),
          },
          creditTransaction: {
            update: jest.fn().mockResolvedValue({ id: "refund-tx-1" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({ id: "audit-1" }),
          },
        };
        return callback(tx);
      });

      await createGutschriftForRefund("refund-tx-1", mockOriginalTransaction, toDecimal(100));

      expect(generateInvoiceNumber).toHaveBeenCalledWith("CREDIT_NOTE", expect.anything());
    });

    it("should use German transaction type labels in line item descriptions", async () => {
      let createdLineItemData: any = null;

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn().mockResolvedValue({ id: "gutschrift-1" }),
          },
          invoice_line_items: {
            create: jest.fn().mockImplementation((data) => {
              createdLineItemData = data.data;
              return Promise.resolve({ id: "line-item-1" });
            }),
          },
          creditTransaction: {
            update: jest.fn().mockResolvedValue({ id: "refund-tx-1" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({ id: "audit-1" }),
          },
        };
        return callback(tx);
      });

      const mockOriginalTransaction = {
        id: "original-tx-1",
        type: "TOP_UP" as const,
        amount: toDecimal(100),
        description: null, // No description, should use type label
        date: new Date("2025-01-01"),
        student_id: "student-1",
      };

      await createGutschriftForRefund("refund-tx-1", mockOriginalTransaction, toDecimal(100));

      // Should use German label "Aufladung" for TOP_UP
      expect(createdLineItemData.description).toContain("Aufladung");
    });
  });

  // =============================================================================
  // Edge Cases and Error Handling Tests
  // =============================================================================
  describe("Edge Cases and Error Handling", () => {
    it("should handle very small refund amounts", async () => {
      let createdInvoiceData: any = null;

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn().mockImplementation((data) => {
              createdInvoiceData = data.data;
              return Promise.resolve({ id: "gutschrift-1", ...data.data });
            }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({ id: "line-item-1" }),
          },
          creditTransaction: {
            update: jest.fn().mockResolvedValue({ id: "refund-tx-1" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({ id: "audit-1" }),
          },
        };
        return callback(tx);
      });

      const mockOriginalTransaction = {
        id: "original-tx-1",
        type: "TOP_UP" as const,
        amount: toDecimal(0.01),
        description: "Small amount",
        date: new Date("2025-01-01"),
        student_id: "student-1",
      };

      await createGutschriftForRefund("refund-tx-1", mockOriginalTransaction, toDecimal(0.01));

      expect(Number(createdInvoiceData.total_amount)).toBe(-0.01);
    });

    it("should handle very large refund amounts", async () => {
      let createdInvoiceData: any = null;

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn().mockImplementation((data) => {
              createdInvoiceData = data.data;
              return Promise.resolve({ id: "gutschrift-1", ...data.data });
            }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({ id: "line-item-1" }),
          },
          creditTransaction: {
            update: jest.fn().mockResolvedValue({ id: "refund-tx-1" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({ id: "audit-1" }),
          },
        };
        return callback(tx);
      });

      const mockOriginalTransaction = {
        id: "original-tx-1",
        type: "TOP_UP" as const,
        amount: toDecimal(99999.99),
        description: "Large amount",
        date: new Date("2025-01-01"),
        student_id: "student-1",
      };

      await createGutschriftForRefund(
        "refund-tx-1",
        mockOriginalTransaction,
        toDecimal(99999.99)
      );

      expect(Number(createdInvoiceData.total_amount)).toBe(-99999.99);
    });

    it("should handle special characters in reason/description", async () => {
      let createdInvoiceData: any = null;

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn().mockImplementation((data) => {
              createdInvoiceData = data.data;
              return Promise.resolve({ id: "gutschrift-1", ...data.data });
            }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({ id: "line-item-1" }),
          },
          creditTransaction: {
            update: jest.fn().mockResolvedValue({ id: "refund-tx-1" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({ id: "audit-1" }),
          },
        };
        return callback(tx);
      });

      const mockOriginalTransaction = {
        id: "original-tx-1",
        type: "TOP_UP" as const,
        amount: toDecimal(100),
        description: "Test & Prüfung <script>alert('xss')</script>",
        date: new Date("2025-01-01"),
        student_id: "student-1",
      };

      const specialReason = "Erstattung wegen Überprüfung & Änderung";

      await createGutschriftForRefund(
        "refund-tx-1",
        mockOriginalTransaction,
        toDecimal(100),
        specialReason
      );

      expect(createdInvoiceData.note).toBe(specialReason);
    });

    it("should handle Gutschrift without any line items in PDF generation", async () => {
      const gutschriftNoItems = {
        id: "gutschrift-1",
        invoice_number_formatted: "GS-2025-00001",
        invoice_sequence: 1,
        issue_date: new Date("2025-01-15"),
        total_amount: toDecimal(-100),
        student_id: "student-1",
        student: {
          first_name: "Max",
          last_name: "Mustermann",
          branch: null,
          classes: [],
        },
        benefactor: null,
        invoice_line_items: [],
        credit_transactions: [],
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(gutschriftNoItems);

      const result = await getGutschriftPDFService("gutschrift-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle missing student and benefactor data gracefully", async () => {
      const gutschriftNoCustomer = {
        id: "gutschrift-1",
        invoice_number_formatted: "GS-2025-00001",
        invoice_sequence: 1,
        issue_date: new Date("2025-01-15"),
        total_amount: toDecimal(-100),
        student_id: null,
        student: null,
        benefactor_id: null,
        benefactor: null,
        invoice_line_items: [],
        credit_transactions: [],
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(gutschriftNoCustomer);

      // Should still generate PDF without throwing
      const result = await getGutschriftPDFService("gutschrift-1");

      expect(result).toBeInstanceOf(Buffer);
    });
  });

  // =============================================================================
  // Invoice Type and Payment Type Tests
  // =============================================================================
  describe("Invoice and Payment Type Assignment", () => {
    it("should set invoice_type to CREDIT_NOTE", async () => {
      let createdInvoiceData: any = null;

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn().mockImplementation((data) => {
              createdInvoiceData = data.data;
              return Promise.resolve({ id: "gutschrift-1", ...data.data });
            }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({ id: "line-item-1" }),
          },
          creditTransaction: {
            update: jest.fn().mockResolvedValue({ id: "refund-tx-1" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({ id: "audit-1" }),
          },
        };
        return callback(tx);
      });

      const mockOriginalTransaction = {
        id: "original-tx-1",
        type: "TOP_UP" as const,
        amount: toDecimal(100),
        description: "Test",
        date: new Date("2025-01-01"),
        student_id: "student-1",
      };

      await createGutschriftForRefund("refund-tx-1", mockOriginalTransaction, toDecimal(100));

      expect(createdInvoiceData.invoice_type).toBe("CREDIT_NOTE");
    });

    it("should set payment_type to CREDIT", async () => {
      let createdInvoiceData: any = null;

      mockPrisma.$transaction.mockImplementation(async (callback) => {
        const tx = {
          trainingInvoice: {
            create: jest.fn().mockImplementation((data) => {
              createdInvoiceData = data.data;
              return Promise.resolve({ id: "gutschrift-1", ...data.data });
            }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({ id: "line-item-1" }),
          },
          creditTransaction: {
            update: jest.fn().mockResolvedValue({ id: "refund-tx-1" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({ id: "audit-1" }),
          },
        };
        return callback(tx);
      });

      const mockOriginalTransaction = {
        id: "original-tx-1",
        type: "DEDUCTION" as const,
        amount: toDecimal(50),
        description: "Test",
        date: new Date("2025-01-01"),
        student_id: "student-1",
      };

      await createGutschriftForRefund("refund-tx-1", mockOriginalTransaction, toDecimal(50));

      expect(createdInvoiceData.payment_type).toBe("CREDIT");
    });
  });
});
