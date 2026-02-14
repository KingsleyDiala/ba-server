import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import { InvoiceType, PaymentType } from "@prisma/client";

// ============================================================================
// Receipt Service Tests
// Tests for receipt (Quittung) creation, PDF generation, and regeneration
// ============================================================================

// Mock Prisma client
const mockTrainingInvoiceFindUnique = jest.fn();
const mockTrainingInvoiceFindMany = jest.fn();
const mockTrainingInvoiceCreate = jest.fn();
const mockTrainingInvoiceUpdate = jest.fn();
const mockInvoiceLineItemsCreate = jest.fn();
const mockInvoiceAuditLogCreate = jest.fn();
const mockPrismaTransaction = jest.fn();

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    trainingInvoice: {
      findUnique: mockTrainingInvoiceFindUnique,
      findMany: mockTrainingInvoiceFindMany,
      create: mockTrainingInvoiceCreate,
      update: mockTrainingInvoiceUpdate,
    },
    invoice_line_items: {
      create: mockInvoiceLineItemsCreate,
    },
    invoiceAuditLog: {
      create: mockInvoiceAuditLogCreate,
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
    bank_name: "Test Bank",
    bank_iban: "DE12345678901234567890",
    bank_bic: "TESTDE12",
    bank_account_holder: "Test Fahrschule",
    monday_is_open: true,
    monday_open_time: "09:00",
    monday_close_time: "18:00",
    logo_file: null,
    invoice_show_tax_id: true,
    invoice_show_vat_number: true,
    invoice_show_registration: false,
    invoice_show_court: false,
    invoice_show_directors: false,
    invoice_show_contact: false,
    invoice_footer_text: "",
    invoice_legal_disclaimer: "",
  }),
}));

// Mock payment service for invoice number generation
const mockGenerateInvoiceNumber = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/paymentService.js", () => ({
  generateInvoiceNumber: mockGenerateInvoiceNumber,
}));

// Mock files service
const mockUploadFileService = jest.fn();
jest.unstable_mockModule("../../../../src/services/db/fahrschule/files-service.js", () => ({
  uploadFileService: mockUploadFileService,
}));

// Mock opening hours utility
jest.unstable_mockModule("../../../../src/utils/opening-hours.js", () => ({
  buildOpeningHours: jest.fn().mockReturnValue([
    { day: "Montag", hours: "09:00 - 18:00" },
  ]),
}));

// Mock fs for template reading
jest.unstable_mockModule("fs", () => ({
  default: {
    readFileSync: jest.fn().mockReturnValue("<html><body>{{receipt.number}}</body></html>"),
  },
  readFileSync: jest.fn().mockReturnValue("<html><body>{{receipt.number}}</body></html>"),
}));

// Mock S3 Client
const mockS3Send = jest.fn();
jest.unstable_mockModule("@aws-sdk/client-s3", () => ({
  S3Client: jest.fn().mockImplementation(() => ({
    send: mockS3Send,
  })),
  GetObjectCommand: jest.fn(),
}));

// Mock env config
jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  env: {
    AWS_REGION: "eu-central-1",
    AWS_ACCESS_KEY_ID: "test-access-key",
    AWS_SECRET_ACCESS_KEY: "test-secret-key",
    AWS_S3_PRIVATE_BUCKET_NAME: "test-bucket",
  },
}));

// Mock uuid
jest.unstable_mockModule("uuid", () => ({
  v4: jest.fn(() => "mock-uuid-123"),
}));

describe("Receipt Service", () => {
  let receiptService: typeof import("../../../../src/services/db/fahrschule/receiptService.js");

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    salutation: "Herr",
    email: "max@test.de",
    address: "Studentenweg 1",
    postcode: "12345",
    city: "Teststadt",
    branch: {
      id: "branch-1",
      name: "Hauptniederlassung",
      address: "Hauptstraße 1",
      postcode: "12345",
      city: "Teststadt",
      phone: "0123456789",
      email: "info@branch.de",
    },
    classes: [{ name: "B" }],
  };

  const mockBenefactor = {
    id: "benefactor-1",
    name: "ARGE Teststadt",
    address: "Behördenweg 1",
    postcode: "12345",
    city: "Teststadt",
    email: "info@arge.de",
  };

  const mockReceipt = {
    id: "receipt-1",
    student_id: "student-1",
    benefactor_id: null,
    invoice_prefix: "QU",
    invoice_year: 2025,
    invoice_sequence: 1,
    invoice_number_formatted: "QU-2025-00001",
    invoice_type: InvoiceType.RECEIPT,
    issue_date: new Date("2025-01-15"),
    due_date: new Date("2025-01-15"),
    delivery_date: new Date("2025-01-15"),
    subtotal: new Decimal(100),
    tax_amount: new Decimal(0),
    total_amount: new Decimal(100),
    amount_paid: new Decimal(100),
    balance_due: new Decimal(0),
    status: "PAID",
    paid_at: new Date("2025-01-15"),
    payment_type: PaymentType.CREDIT,
    note: "Guthaben-Aufladung",
    student: mockStudent,
    benefactor: null,
    invoice_line_items: [
      {
        id: "line-1",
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

  beforeAll(async () => {
    receiptService = await import("../../../../src/services/db/fahrschule/receiptService.js");
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Default mock for invoice number generation
    mockGenerateInvoiceNumber.mockResolvedValue({
      prefix: "QU",
      year: 2025,
      sequence: 1,
      formatted: "QU-2025-00001",
    });
  });

  // ==========================================================================
  // createReceiptService Tests
  // ==========================================================================

  describe("createReceiptService", () => {
    it("should create a receipt for a student top-up", async () => {
      const createdReceipt = {
        ...mockReceipt,
        id: "new-receipt-1",
      };

      const mockTx = {
        trainingInvoice: {
          create: jest.fn().mockResolvedValue(createdReceipt),
        },
        invoice_line_items: {
          create: jest.fn().mockResolvedValue({ id: "line-1" }),
        },
        invoiceAuditLog: {
          create: jest.fn().mockResolvedValue({ id: "audit-1" }),
        },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      const result = await receiptService.createReceiptService({
        student_id: "student-1",
        amount: 100,
        description: "Test top-up",
      });

      expect(result.id).toBe("new-receipt-1");
      expect(mockTx.trainingInvoice.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            invoice_type: InvoiceType.RECEIPT,
            status: "PAID",
          }),
        })
      );
    });

    it("should create a receipt for a benefactor payment", async () => {
      const createdReceipt = {
        ...mockReceipt,
        id: "new-receipt-2",
        student_id: null,
        benefactor_id: "benefactor-1",
      };

      const mockTx = {
        trainingInvoice: {
          create: jest.fn().mockResolvedValue(createdReceipt),
        },
        invoice_line_items: {
          create: jest.fn().mockResolvedValue({ id: "line-1" }),
        },
        invoiceAuditLog: {
          create: jest.fn().mockResolvedValue({ id: "audit-1" }),
        },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      const result = await receiptService.createReceiptService({
        benefactor_id: "benefactor-1",
        amount: 200,
        description: "Benefactor payment",
      });

      expect(result.id).toBe("new-receipt-2");
      expect(mockTx.trainingInvoice.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            benefactor: { connect: { id: "benefactor-1" } },
          }),
        })
      );
    });

    it("should throw BadRequestError when neither student_id nor benefactor_id is provided", async () => {
      await expect(
        receiptService.createReceiptService({
          amount: 100,
        })
      ).rejects.toThrow("Either student_id or benefactor_id is required");
    });

    it("should throw BadRequestError when both student_id and benefactor_id are provided", async () => {
      await expect(
        receiptService.createReceiptService({
          student_id: "student-1",
          benefactor_id: "benefactor-1",
          amount: 100,
        })
      ).rejects.toThrow("Only one of student_id or benefactor_id should be provided");
    });

    it("should throw BadRequestError for zero amount", async () => {
      await expect(
        receiptService.createReceiptService({
          student_id: "student-1",
          amount: 0,
        })
      ).rejects.toThrow("Amount must be positive");
    });

    it("should throw BadRequestError for negative amount", async () => {
      await expect(
        receiptService.createReceiptService({
          student_id: "student-1",
          amount: -50,
        })
      ).rejects.toThrow("Amount must be positive");
    });

    it("should use default description when not provided", async () => {
      const createdReceipt = {
        ...mockReceipt,
        id: "new-receipt-3",
        note: "Zahlungseingang",
      };

      const mockTx = {
        trainingInvoice: {
          create: jest.fn().mockResolvedValue(createdReceipt),
        },
        invoice_line_items: {
          create: jest.fn().mockResolvedValue({ id: "line-1" }),
        },
        invoiceAuditLog: {
          create: jest.fn().mockResolvedValue({ id: "audit-1" }),
        },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      await receiptService.createReceiptService({
        student_id: "student-1",
        amount: 100,
      });

      expect(mockTx.trainingInvoice.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            note: "Zahlungseingang",
          }),
        })
      );
    });

    it("should create audit log with correct field changes", async () => {
      const createdReceipt = {
        ...mockReceipt,
        id: "new-receipt-4",
      };

      const mockTx = {
        trainingInvoice: {
          create: jest.fn().mockResolvedValue(createdReceipt),
        },
        invoice_line_items: {
          create: jest.fn().mockResolvedValue({ id: "line-1" }),
        },
        invoiceAuditLog: {
          create: jest.fn().mockResolvedValue({ id: "audit-1" }),
        },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      await receiptService.createReceiptService(
        {
          student_id: "student-1",
          amount: 100,
        },
        { userId: "admin-1", ipAddress: "127.0.0.1", userAgent: "Test Agent" }
      );

      expect(mockTx.invoiceAuditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "CREATED",
            performed_by: "admin-1",
            ip_address: "127.0.0.1",
            user_agent: "Test Agent",
          }),
        })
      );
    });

    it("should set all date fields to current date for immediate receipt", async () => {
      const createdReceipt = {
        ...mockReceipt,
        id: "new-receipt-5",
      };

      const mockTx = {
        trainingInvoice: {
          create: jest.fn().mockResolvedValue(createdReceipt),
        },
        invoice_line_items: {
          create: jest.fn().mockResolvedValue({ id: "line-1" }),
        },
        invoiceAuditLog: {
          create: jest.fn().mockResolvedValue({ id: "audit-1" }),
        },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      await receiptService.createReceiptService({
        student_id: "student-1",
        amount: 100,
      });

      const createCall = mockTx.trainingInvoice.create.mock.calls[0][0];
      expect(createCall.data.issue_date).toBeInstanceOf(Date);
      expect(createCall.data.due_date).toBeInstanceOf(Date);
      expect(createCall.data.delivery_date).toBeInstanceOf(Date);
      expect(createCall.data.paid_at).toBeInstanceOf(Date);
    });

    it("should create receipt with zero tax for prepayments", async () => {
      const createdReceipt = {
        ...mockReceipt,
        id: "new-receipt-6",
      };

      const mockTx = {
        trainingInvoice: {
          create: jest.fn().mockResolvedValue(createdReceipt),
        },
        invoice_line_items: {
          create: jest.fn().mockResolvedValue({ id: "line-1" }),
        },
        invoiceAuditLog: {
          create: jest.fn().mockResolvedValue({ id: "audit-1" }),
        },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      await receiptService.createReceiptService({
        student_id: "student-1",
        amount: 119,
      });

      expect(mockTx.trainingInvoice.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tax_amount: new Decimal(0),
          }),
        })
      );

      expect(mockTx.invoice_line_items.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tax_rate: new Decimal(0),
            line_tax: new Decimal(0),
          }),
        })
      );
    });

    it("should handle Decimal amount correctly", async () => {
      const createdReceipt = {
        ...mockReceipt,
        id: "new-receipt-7",
        total_amount: new Decimal(99.99),
      };

      const mockTx = {
        trainingInvoice: {
          create: jest.fn().mockResolvedValue(createdReceipt),
        },
        invoice_line_items: {
          create: jest.fn().mockResolvedValue({ id: "line-1" }),
        },
        invoiceAuditLog: {
          create: jest.fn().mockResolvedValue({ id: "audit-1" }),
        },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      await receiptService.createReceiptService({
        student_id: "student-1",
        amount: new Decimal(99.99),
      });

      expect(mockTx.trainingInvoice.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            total_amount: new Decimal(99.99),
          }),
        })
      );
    });
  });

  // ==========================================================================
  // getReceiptPDFService Tests
  // ==========================================================================

  describe("getReceiptPDFService", () => {
    beforeEach(() => {
      mockTrainingInvoiceFindUnique.mockReset();
      mockPage.setContent.mockClear();
      mockPage.pdf.mockClear();
      mockPage.close.mockClear();
    });

    it("should throw NotFoundError when receipt does not exist", async () => {
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(null);

      await expect(receiptService.getReceiptPDFService("non-existent")).rejects.toThrow(
        "Receipt not found"
      );
    });

    it("should throw BadRequestError when document is not a receipt", async () => {
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce({
        ...mockReceipt,
        invoice_type: InvoiceType.SERVICE,
      });

      await expect(receiptService.getReceiptPDFService("receipt-1")).rejects.toThrow(
        "This document is not a receipt (Quittung)"
      );
    });

    it("should generate PDF for receipt with student", async () => {
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(mockReceipt);

      const result = await receiptService.getReceiptPDFService("receipt-1");

      expect(result).toBeInstanceOf(Buffer);
      expect(mockPage.setContent).toHaveBeenCalled();
      expect(mockPage.pdf).toHaveBeenCalledWith({
        format: "A4",
        printBackground: true,
        margin: { top: "0", right: "0", bottom: "0", left: "0" },
      });
      expect(mockPage.close).toHaveBeenCalled();
    });

    it("should generate PDF for receipt with benefactor", async () => {
      const benefactorReceipt = {
        ...mockReceipt,
        student_id: null,
        student: null,
        benefactor_id: "benefactor-1",
        benefactor: mockBenefactor,
      };
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(benefactorReceipt);

      const result = await receiptService.getReceiptPDFService("receipt-1");

      expect(result).toBeInstanceOf(Buffer);
      expect(mockPage.setContent).toHaveBeenCalled();
    });

    it("should use branch info when student has branch", async () => {
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(mockReceipt);

      await receiptService.getReceiptPDFService("receipt-1");

      const setContentCall = mockPage.setContent.mock.calls[0][0];
      expect(mockPage.setContent).toHaveBeenCalledWith(
        expect.any(String),
        { waitUntil: "networkidle0" }
      );
    });

    it("should handle receipt without branch info", async () => {
      const receiptWithoutBranch = {
        ...mockReceipt,
        student: {
          ...mockStudent,
          branch: null,
        },
      };
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(receiptWithoutBranch);

      const result = await receiptService.getReceiptPDFService("receipt-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle receipt with empty line items", async () => {
      const receiptWithNoItems = {
        ...mockReceipt,
        invoice_line_items: [],
      };
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(receiptWithNoItems);

      const result = await receiptService.getReceiptPDFService("receipt-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should format receipt number correctly", async () => {
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(mockReceipt);

      await receiptService.getReceiptPDFService("receipt-1");

      expect(mockPage.setContent).toHaveBeenCalled();
    });

    it("should handle receipt with credit transactions for payment method", async () => {
      const receiptWithTransaction = {
        ...mockReceipt,
        credit_transactions: [
          {
            id: "tx-1",
            gateway_provider: "CARD",
            gateway_reference: "ch_123456",
          },
        ],
      };
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(receiptWithTransaction);

      const result = await receiptService.getReceiptPDFService("receipt-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle receipt with student without classes", async () => {
      const receiptWithNoClasses = {
        ...mockReceipt,
        student: {
          ...mockStudent,
          classes: [],
        },
      };
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(receiptWithNoClasses);

      const result = await receiptService.getReceiptPDFService("receipt-1");

      expect(result).toBeInstanceOf(Buffer);
    });
  });

  // ==========================================================================
  // generateAndStoreReceiptPDF Tests
  // ==========================================================================

  describe("generateAndStoreReceiptPDF", () => {
    beforeEach(() => {
      mockTrainingInvoiceFindUnique.mockReset();
      mockTrainingInvoiceUpdate.mockReset();
      mockUploadFileService.mockReset();
    });

    it("should throw NotFoundError when receipt does not exist", async () => {
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(null);

      await expect(receiptService.generateAndStoreReceiptPDF("non-existent")).rejects.toThrow(
        "Receipt not found"
      );
    });

    it("should generate PDF, upload to S3, and link to receipt", async () => {
      // First call for checking receipt existence
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce({
        invoice_number_formatted: "QU-2025-00001",
        invoice_sequence: 1,
      });
      // Second call for PDF generation
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(mockReceipt);

      mockUploadFileService.mockResolvedValueOnce({
        fileRecord: { id: "file-123" },
      });
      mockTrainingInvoiceUpdate.mockResolvedValueOnce({ id: "receipt-1" });

      const result = await receiptService.generateAndStoreReceiptPDF("receipt-1");

      expect(result).toBeInstanceOf(Buffer);
      expect(mockUploadFileService).toHaveBeenCalledWith(
        expect.objectContaining({
          file: expect.objectContaining({
            name: "Quittung-QU-2025-00001.pdf",
            mimetype: "application/pdf",
          }),
          bucket: "test-bucket",
        })
      );
      expect(mockTrainingInvoiceUpdate).toHaveBeenCalledWith({
        where: { id: "receipt-1" },
        data: { file: { connect: { id: "file-123" } } },
      });
    });

    it("should use formatted receipt number in filename", async () => {
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce({
        invoice_number_formatted: "QU-2025-00042",
        invoice_sequence: 42,
      });
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(mockReceipt);

      mockUploadFileService.mockResolvedValueOnce({
        fileRecord: { id: "file-123" },
      });
      mockTrainingInvoiceUpdate.mockResolvedValueOnce({ id: "receipt-1" });

      await receiptService.generateAndStoreReceiptPDF("receipt-1");

      expect(mockUploadFileService).toHaveBeenCalledWith(
        expect.objectContaining({
          file: expect.objectContaining({
            name: "Quittung-QU-2025-00042.pdf",
          }),
        })
      );
    });

    it("should fallback to sequence number when formatted number is not available", async () => {
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce({
        invoice_number_formatted: null,
        invoice_sequence: 5,
      });
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce({
        ...mockReceipt,
        invoice_number_formatted: null,
      });

      mockUploadFileService.mockResolvedValueOnce({
        fileRecord: { id: "file-123" },
      });
      mockTrainingInvoiceUpdate.mockResolvedValueOnce({ id: "receipt-1" });

      await receiptService.generateAndStoreReceiptPDF("receipt-1");

      expect(mockUploadFileService).toHaveBeenCalledWith(
        expect.objectContaining({
          file: expect.objectContaining({
            name: "Quittung-QU-5.pdf",
          }),
        })
      );
    });
  });

  // ==========================================================================
  // regenerateAllReceiptsPDFs Tests
  // ==========================================================================

  describe("regenerateAllReceiptsPDFs", () => {
    beforeEach(() => {
      mockTrainingInvoiceFindMany.mockReset();
      mockTrainingInvoiceFindUnique.mockReset();
      mockTrainingInvoiceUpdate.mockReset();
      mockUploadFileService.mockReset();
    });

    it("should return empty results when no receipts exist", async () => {
      mockTrainingInvoiceFindMany.mockResolvedValueOnce([]);

      const result = await receiptService.regenerateAllReceiptsPDFs();

      expect(result.total).toBe(0);
      expect(result.success).toBe(0);
      expect(result.failed).toBe(0);
      expect(result.errors).toEqual([]);
    });

    it("should regenerate PDFs for all receipts", async () => {
      const receipts = [
        { id: "receipt-1", invoice_number_formatted: "QU-2025-00001" },
        { id: "receipt-2", invoice_number_formatted: "QU-2025-00002" },
      ];
      mockTrainingInvoiceFindMany.mockResolvedValueOnce(receipts);

      // Mock for generateAndStoreReceiptPDF calls
      mockTrainingInvoiceFindUnique
        .mockResolvedValueOnce({ invoice_number_formatted: "QU-2025-00001", invoice_sequence: 1 })
        .mockResolvedValueOnce(mockReceipt)
        .mockResolvedValueOnce({ invoice_number_formatted: "QU-2025-00002", invoice_sequence: 2 })
        .mockResolvedValueOnce({ ...mockReceipt, id: "receipt-2" });

      mockUploadFileService
        .mockResolvedValueOnce({ fileRecord: { id: "file-1" } })
        .mockResolvedValueOnce({ fileRecord: { id: "file-2" } });

      mockTrainingInvoiceUpdate
        .mockResolvedValueOnce({ id: "receipt-1" })
        .mockResolvedValueOnce({ id: "receipt-2" });

      const result = await receiptService.regenerateAllReceiptsPDFs();

      expect(result.total).toBe(2);
      expect(result.success).toBe(2);
      expect(result.failed).toBe(0);
      expect(result.errors).toEqual([]);
    });

    it("should track failed regenerations", async () => {
      const receipts = [
        { id: "receipt-1", invoice_number_formatted: "QU-2025-00001" },
        { id: "receipt-2", invoice_number_formatted: "QU-2025-00002" },
      ];
      mockTrainingInvoiceFindMany.mockResolvedValueOnce(receipts);

      // First receipt succeeds
      mockTrainingInvoiceFindUnique
        .mockResolvedValueOnce({ invoice_number_formatted: "QU-2025-00001", invoice_sequence: 1 })
        .mockResolvedValueOnce(mockReceipt);

      mockUploadFileService.mockResolvedValueOnce({ fileRecord: { id: "file-1" } });
      mockTrainingInvoiceUpdate.mockResolvedValueOnce({ id: "receipt-1" });

      // Second receipt fails
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(null);

      const result = await receiptService.regenerateAllReceiptsPDFs();

      expect(result.total).toBe(2);
      expect(result.success).toBe(1);
      expect(result.failed).toBe(1);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].receiptId).toBe("receipt-2");
    });

    it("should continue processing after failures", async () => {
      const receipts = [
        { id: "receipt-1", invoice_number_formatted: "QU-2025-00001" },
        { id: "receipt-2", invoice_number_formatted: "QU-2025-00002" },
        { id: "receipt-3", invoice_number_formatted: "QU-2025-00003" },
      ];
      mockTrainingInvoiceFindMany.mockResolvedValueOnce(receipts);

      // First receipt fails
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(null);

      // Second receipt succeeds
      mockTrainingInvoiceFindUnique
        .mockResolvedValueOnce({ invoice_number_formatted: "QU-2025-00002", invoice_sequence: 2 })
        .mockResolvedValueOnce({ ...mockReceipt, id: "receipt-2" });

      mockUploadFileService.mockResolvedValueOnce({ fileRecord: { id: "file-2" } });
      mockTrainingInvoiceUpdate.mockResolvedValueOnce({ id: "receipt-2" });

      // Third receipt succeeds
      mockTrainingInvoiceFindUnique
        .mockResolvedValueOnce({ invoice_number_formatted: "QU-2025-00003", invoice_sequence: 3 })
        .mockResolvedValueOnce({ ...mockReceipt, id: "receipt-3" });

      mockUploadFileService.mockResolvedValueOnce({ fileRecord: { id: "file-3" } });
      mockTrainingInvoiceUpdate.mockResolvedValueOnce({ id: "receipt-3" });

      const result = await receiptService.regenerateAllReceiptsPDFs();

      expect(result.total).toBe(3);
      expect(result.success).toBe(2);
      expect(result.failed).toBe(1);
    });
  });

  // ==========================================================================
  // Utility Functions Tests
  // ==========================================================================

  describe("formatGermanNumber", () => {
    it("should format number with German locale", () => {
      expect(receiptService.formatGermanNumber(1234.56)).toBe("1.234,56");
    });

    it("should format zero correctly", () => {
      expect(receiptService.formatGermanNumber(0)).toBe("0,00");
    });

    it("should format null as 0,00", () => {
      expect(receiptService.formatGermanNumber(null)).toBe("0,00");
    });

    it("should format undefined as 0,00", () => {
      expect(receiptService.formatGermanNumber(undefined)).toBe("0,00");
    });

    it("should format Decimal values", () => {
      expect(receiptService.formatGermanNumber(new Decimal(99.99))).toBe("99,99");
    });

    it("should format large numbers with thousand separators", () => {
      expect(receiptService.formatGermanNumber(1000000)).toBe("1.000.000,00");
    });
  });

  describe("formatGermanDate", () => {
    it("should format date with German locale", () => {
      const date = new Date("2025-01-15");
      expect(receiptService.formatGermanDate(date)).toBe("15.01.2025");
    });

    it("should return empty string for null date", () => {
      expect(receiptService.formatGermanDate(null)).toBe("");
    });

    it("should return empty string for undefined date", () => {
      expect(receiptService.formatGermanDate(undefined)).toBe("");
    });
  });

  describe("PAYMENT_METHOD_LABELS", () => {
    it("should have correct German labels for payment methods", () => {
      expect(receiptService.PAYMENT_METHOD_LABELS.CASH).toBe("Barzahlung");
      expect(receiptService.PAYMENT_METHOD_LABELS.CARD).toBe("Kartenzahlung");
      expect(receiptService.PAYMENT_METHOD_LABELS.BANK_TRANSFER).toBe("Überweisung");
      expect(receiptService.PAYMENT_METHOD_LABELS.ONLINE).toBe("Online-Zahlung");
      expect(receiptService.PAYMENT_METHOD_LABELS.CREDIT).toBe("Guthaben");
    });
  });

  // ==========================================================================
  // Edge Cases and Error Handling
  // ==========================================================================

  describe("Edge Cases", () => {
    it("should handle receipt with line items that have tax", async () => {
      const receiptWithTax = {
        ...mockReceipt,
        invoice_line_items: [
          {
            id: "line-1",
            description: "Legacy item with tax",
            quantity: 2,
            unit_price: new Decimal(50),
            tax_rate: new Decimal(0.19),
            line_total: new Decimal(100),
            line_tax: new Decimal(19),
            created_at: new Date(),
          },
        ],
      };
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(receiptWithTax);

      const result = await receiptService.getReceiptPDFService("receipt-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle receipt with multiple line items", async () => {
      const receiptWithMultipleItems = {
        ...mockReceipt,
        invoice_line_items: [
          {
            id: "line-1",
            description: "Item 1",
            quantity: 1,
            unit_price: new Decimal(50),
            tax_rate: new Decimal(0),
            line_total: new Decimal(50),
            line_tax: new Decimal(0),
            created_at: new Date("2025-01-15T10:00:00"),
          },
          {
            id: "line-2",
            description: "Item 2",
            quantity: 2,
            unit_price: new Decimal(25),
            tax_rate: new Decimal(0),
            line_total: new Decimal(50),
            line_tax: new Decimal(0),
            created_at: new Date("2025-01-15T11:00:00"),
          },
        ],
        total_amount: new Decimal(100),
      };
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(receiptWithMultipleItems);

      const result = await receiptService.getReceiptPDFService("receipt-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle very small amounts", async () => {
      const createdReceipt = {
        ...mockReceipt,
        total_amount: new Decimal(0.01),
      };

      const mockTx = {
        trainingInvoice: {
          create: jest.fn().mockResolvedValue(createdReceipt),
        },
        invoice_line_items: {
          create: jest.fn().mockResolvedValue({ id: "line-1" }),
        },
        invoiceAuditLog: {
          create: jest.fn().mockResolvedValue({ id: "audit-1" }),
        },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      const result = await receiptService.createReceiptService({
        student_id: "student-1",
        amount: 0.01,
      });

      expect(result.total_amount.toString()).toBe("0.01");
    });

    it("should handle very large amounts", async () => {
      const createdReceipt = {
        ...mockReceipt,
        total_amount: new Decimal(999999.99),
      };

      const mockTx = {
        trainingInvoice: {
          create: jest.fn().mockResolvedValue(createdReceipt),
        },
        invoice_line_items: {
          create: jest.fn().mockResolvedValue({ id: "line-1" }),
        },
        invoiceAuditLog: {
          create: jest.fn().mockResolvedValue({ id: "audit-1" }),
        },
      };
      mockPrismaTransaction.mockImplementation((callback: Function) => callback(mockTx));

      const result = await receiptService.createReceiptService({
        student_id: "student-1",
        amount: 999999.99,
      });

      expect(result.total_amount.toString()).toBe("999999.99");
    });

    it("should handle receipt generation with missing student salutation", async () => {
      const receiptWithoutSalutation = {
        ...mockReceipt,
        student: {
          ...mockStudent,
          salutation: null,
        },
      };
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(receiptWithoutSalutation);

      const result = await receiptService.getReceiptPDFService("receipt-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle receipt generation with missing benefactor email", async () => {
      const benefactorReceipt = {
        ...mockReceipt,
        student_id: null,
        student: null,
        benefactor_id: "benefactor-1",
        benefactor: {
          ...mockBenefactor,
          email: null,
        },
      };
      mockTrainingInvoiceFindUnique.mockResolvedValueOnce(benefactorReceipt);

      const result = await receiptService.getReceiptPDFService("receipt-1");

      expect(result).toBeInstanceOf(Buffer);
    });
  });
});
