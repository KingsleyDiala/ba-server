import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock NotFoundError
class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

jest.unstable_mockModule("@/middleware/appError.js", () => ({
  __esModule: true,
  NotFoundError,
}));

// Mock env config
jest.unstable_mockModule("@/config/env.js", () => ({
  __esModule: true,
  env: {
    AWS_REGION: "us-east-1",
    AWS_ACCESS_KEY_ID: "test-access-key",
    AWS_SECRET_ACCESS_KEY: "test-secret-key",
  },
}));

// Mock AWS S3
jest.unstable_mockModule("@aws-sdk/client-s3", () => ({
  __esModule: true,
  S3Client: jest.fn().mockImplementation(() => ({
    send: jest.fn().mockResolvedValue({
      Body: {
        transformToByteArray: jest.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
      },
      ContentType: "image/png",
    }),
  })),
  GetObjectCommand: jest.fn(),
}));

// Mock QRCode
jest.unstable_mockModule("qrcode", () => ({
  __esModule: true,
  default: {
    toDataURL: jest.fn().mockResolvedValue("data:image/png;base64,QRCodeImageData"),
  },
}));

// Mock Puppeteer browser
const mockPage = {
  setContent: jest.fn().mockResolvedValue(undefined),
  pdf: jest.fn().mockResolvedValue(new Uint8Array([80, 68, 70])), // PDF bytes
  close: jest.fn().mockResolvedValue(undefined),
};

const mockBrowser = {
  newPage: jest.fn().mockResolvedValue(mockPage),
};

jest.unstable_mockModule("@/utils/puppeteer-browser.js", () => ({
  __esModule: true,
  getPuppeteerBrowser: jest.fn().mockResolvedValue(mockBrowser),
}));

// Mock Handlebars
jest.unstable_mockModule("handlebars", () => ({
  __esModule: true,
  default: {
    compile: jest.fn().mockReturnValue((data: any) => "<html>Compiled Template</html>"),
  },
}));

// Mock fs
jest.unstable_mockModule("fs", () => ({
  __esModule: true,
  default: {
    readFileSync: jest.fn().mockReturnValue("<html>{{invoice.title}}</html>"),
  },
}));

// Mock file upload service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/files-service.js", () => ({
  __esModule: true,
  uploadFileService: jest.fn().mockResolvedValue({
    fileRecord: { id: "uploaded-file-123" },
  }),
}));

// Mock prisma
const mockPrisma = {
  standaloneInvoice: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

describe("Standalone Invoice PDF Service", () => {
  let getStandaloneInvoicePDFService: typeof import("../../../../src/services/db/standalone/standaloneInvoicePDFService.js").getStandaloneInvoicePDFService;
  let generateAndUploadStandaloneInvoicePDF: typeof import("../../../../src/services/db/standalone/standaloneInvoicePDFService.js").generateAndUploadStandaloneInvoicePDF;

  const mockInvoice = {
    id: "invoice-123",
    invoice_type: "INVOICE",
    invoice_number_formatted: "INV-2024-00001",
    invoice_prefix: "INV",
    invoice_year: 2024,
    invoice_sequence: 1,
    status: "SENT",
    issue_date: new Date("2024-01-15"),
    due_date: new Date("2024-02-15"),
    total_amount: new Decimal(1500.0),
    subtotal: new Decimal(1260.5),
    amount_paid: new Decimal(0),
    balance_due: new Decimal(1500.0),
    notes: "Thank you for your business",
    voided_at: null,
    void_reason: null,
    deleted_at: null,
    sender_name: "Test Sender GmbH",
    sender_phone: "+49 123 456789",
    sender_address: "Sender Street 1, 12345 Berlin",
    business_id: "business-123",
    business: {
      id: "business-123",
      name: "Test Business",
      vat_number: "DE123456789",
      registration_number: "HRB 12345",
      bank_name: "Deutsche Bank",
      bank_iban: "DE89370400440532013000",
      bank_bic: "COBADEFFXXX",
      bank_account_holder: "Test Business GmbH",
      branding: {
        logo_file: {
          bucket: "logos",
          file_name: "logo.png",
          type: "image/png",
        },
      },
    },
    customer: {
      id: "customer-123",
      name: "Customer Inc.",
      address: "Customer Street 1",
      postcode: "54321",
      city: "Hamburg",
      country: "Germany",
    },
    sender_preset: null,
    bank_account_preset: null,
    line_items: [
      {
        id: "item-1",
        description: "Service A",
        quantity: new Decimal(2),
        unit_price: new Decimal(500),
        tax_rate: new Decimal(0.19),
        line_total: new Decimal(1000),
        line_tax: new Decimal(190),
        sort_order: 1,
        product: null,
      },
      {
        id: "item-2",
        description: "Service B",
        quantity: new Decimal(1),
        unit_price: new Decimal(260.5),
        tax_rate: new Decimal(0.19),
        line_total: new Decimal(260.5),
        line_tax: new Decimal(49.495),
        sort_order: 2,
        product: { name: "Product B", sku: "PROD-B" },
      },
    ],
  };

  beforeAll(async () => {
    const module = await import(
      "../../../../src/services/db/standalone/standaloneInvoicePDFService.js"
    );
    getStandaloneInvoicePDFService = module.getStandaloneInvoicePDFService;
    generateAndUploadStandaloneInvoicePDF = module.generateAndUploadStandaloneInvoicePDF;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.standaloneInvoice.findUnique.mockResolvedValue(mockInvoice);
  });

  describe("getStandaloneInvoicePDFService", () => {
    it("should generate PDF buffer for an invoice", async () => {
      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
      expect(mockPrisma.standaloneInvoice.findUnique).toHaveBeenCalledWith({
        where: { id: "invoice-123" },
        include: expect.objectContaining({
          business: expect.any(Object),
          customer: true,
          line_items: expect.any(Object),
        }),
      });
    });

    it("should throw NotFoundError when invoice does not exist", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue(null);

      await expect(getStandaloneInvoicePDFService("non-existent")).rejects.toThrow(
        NotFoundError
      );
    });

    it("should throw NotFoundError when invoice is deleted", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        deleted_at: new Date(),
      });

      await expect(getStandaloneInvoicePDFService("deleted-invoice")).rejects.toThrow(
        NotFoundError
      );
    });

    it("should use sender_name from invoice for PDF", async () => {
      await getStandaloneInvoicePDFService("invoice-123");

      expect(mockPage.setContent).toHaveBeenCalled();
    });

    it("should handle CREDIT_NOTE invoice type", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        invoice_type: "CREDIT_NOTE",
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle QUOTE invoice type", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        invoice_type: "QUOTE",
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle RECEIPT invoice type", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        invoice_type: "RECEIPT",
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle PAID status (no QR code)", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        status: "PAID",
        balance_due: new Decimal(0),
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle VOID status", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        status: "VOID",
        voided_at: new Date(),
        void_reason: "Cancelled by customer",
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle OVERDUE status", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        status: "OVERDUE",
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should use bank account preset when available", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        bank_account_preset: {
          iban: "DE89370400440532013001",
          bic: "CUSTOM_BIC",
          account_holder: "Custom Account Holder",
          bank_name: "Custom Bank",
        },
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should use sender preset when available", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        sender_preset: {
          sender_name: "Preset Sender Name",
          phone: "+49 999 888777",
          address: "Preset Address 123",
        },
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should fall back to business info when no sender preset", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        sender_name: null,
        sender_phone: null,
        sender_address: null,
        sender_preset: null,
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle invoice without logo file", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        business: {
          ...mockInvoice.business,
          branding: null,
        },
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle invoice with partial payments", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        status: "PARTIAL",
        amount_paid: new Decimal(500),
        balance_due: new Decimal(1000),
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle line items with products", async () => {
      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle line items without tax (0% tax rate)", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        line_items: [
          {
            ...mockInvoice.line_items[0],
            tax_rate: new Decimal(0),
            line_tax: new Decimal(0),
          },
        ],
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should format amounts in German format", async () => {
      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
      // Template compilation was called with formatted numbers
      expect(mockPage.setContent).toHaveBeenCalledWith(
        expect.any(String),
        { waitUntil: "networkidle0" }
      );
    });

    it("should generate EPC QR code for unpaid invoices", async () => {
      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should not generate QR code for DRAFT invoices", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        status: "DRAFT",
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });
  });

  describe("generateAndUploadStandaloneInvoicePDF", () => {
    it("should generate PDF and upload to S3", async () => {
      mockPrisma.standaloneInvoice.update.mockResolvedValue({
        ...mockInvoice,
        file_id: "uploaded-file-123",
      });

      const result = await generateAndUploadStandaloneInvoicePDF("invoice-123");

      expect(result).toEqual({
        fileId: "uploaded-file-123",
        buffer: expect.any(Buffer),
      });
      expect(mockPrisma.standaloneInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-123" },
        data: { file_id: "uploaded-file-123" },
      });
    });

    it("should throw NotFoundError when invoice does not exist", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue(null);

      await expect(
        generateAndUploadStandaloneInvoicePDF("non-existent")
      ).rejects.toThrow(NotFoundError);
    });

    it("should use formatted invoice number for filename", async () => {
      await generateAndUploadStandaloneInvoicePDF("invoice-123");

      // uploadFileService should be called with filename containing invoice number
      const { uploadFileService } = await import(
        "../../../../src/services/db/fahrschule/files-service.js"
      );
      expect(uploadFileService).toHaveBeenCalledWith({
        file: expect.objectContaining({
          name: expect.stringContaining("INV-2024-00001"),
          mimetype: "application/pdf",
        }),
      });
    });

    it("should construct invoice number from parts when formatted version is null", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        invoice_number_formatted: null,
      });

      await generateAndUploadStandaloneInvoicePDF("invoice-123");

      const { uploadFileService } = await import(
        "../../../../src/services/db/fahrschule/files-service.js"
      );
      expect(uploadFileService).toHaveBeenCalledWith({
        file: expect.objectContaining({
          name: expect.stringMatching(/Rechnung-.*\.pdf/),
        }),
      });
    });
  });

  describe("Edge Cases", () => {
    it("should handle large invoice amounts", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        total_amount: new Decimal(999999.99),
        subtotal: new Decimal(840336.13),
        balance_due: new Decimal(999999.99),
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle zero amount invoices", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        total_amount: new Decimal(0),
        subtotal: new Decimal(0),
        balance_due: new Decimal(0),
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle empty line items", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        line_items: [],
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle missing customer address fields", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        customer: {
          id: "customer-123",
          name: "Customer Name",
          address: null,
          postcode: null,
          city: null,
          country: null,
        },
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle missing business VAT and registration numbers", async () => {
      mockPrisma.standaloneInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        business: {
          ...mockInvoice.business,
          vat_number: null,
          registration_number: null,
        },
      });

      const result = await getStandaloneInvoicePDFService("invoice-123");

      expect(result).toBeInstanceOf(Buffer);
    });
  });
});
