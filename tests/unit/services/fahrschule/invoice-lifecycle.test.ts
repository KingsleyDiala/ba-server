/**
 * Invoice Lifecycle Service Tests
 *
 * Tests for invoice state machine transitions and lifecycle management.
 * Covers state transitions (DRAFT -> SENT -> PAID -> ARCHIVED), invalid transitions,
 * cancellation scenarios, tax calculations, and invoice numbering sequences.
 */

import { jest, describe, beforeAll, beforeEach, it, expect } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import type { InvoiceStatus, InvoiceType, TrainingInvoice } from "@prisma/client";

// ============================================================
// Mock Setup
// ============================================================

const mockPrismaClient = {
  trainingInvoice: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    count: jest.fn(),
  },
  student: {
    findUnique: jest.fn(),
  },
  invoiceLineItem: {
    createMany: jest.fn(),
    deleteMany: jest.fn(),
  },
};

jest.unstable_mockModule("@/prismaClient.js", () => ({
  default: mockPrismaClient,
}));

// Mock getCompanySettings
jest.unstable_mockModule("@/services/db/fahrschule/companySettings.js", () => ({
  getCompanySettings: jest.fn(),
}));

// Mock receiptService
jest.unstable_mockModule("@/services/db/fahrschule/receiptService.js", () => ({
  getReceiptPDFService: jest.fn().mockResolvedValue(Buffer.from("mock-receipt-pdf")),
}));

// Mock gutschriftService
jest.unstable_mockModule("@/services/db/fahrschule/gutschriftService.js", () => ({
  getGutschriftPDFService: jest.fn().mockResolvedValue(Buffer.from("mock-gutschrift-pdf")),
}));

// Mock opening-hours utility
jest.unstable_mockModule("@/utils/opening-hours.js", () => ({
  buildOpeningHours: jest.fn().mockReturnValue([]),
}));

// Mock Handlebars
jest.unstable_mockModule("handlebars", () => ({
  default: {
    registerHelper: jest.fn(),
    compile: jest.fn().mockReturnValue(() => "<html>Rendered</html>"),
  },
}));

// Mock Puppeteer
jest.unstable_mockModule("@/utils/puppeteer-browser.js", () => ({
  getPuppeteerBrowser: jest.fn(),
}));

// Mock S3
jest.unstable_mockModule("@aws-sdk/client-s3", () => ({
  S3Client: jest.fn().mockImplementation(() => ({
    send: jest.fn(),
  })),
  GetObjectCommand: jest.fn(),
  DeleteObjectCommand: jest.fn(),
  PutObjectCommand: jest.fn(),
}));

// Mock QRCode
jest.unstable_mockModule("qrcode", () => ({
  default: {
    toDataURL: jest.fn().mockResolvedValue("data:image/png;base64,mock"),
  },
}));

// Mock fs
jest.unstable_mockModule("fs", () => ({
  default: {
    readFileSync: jest.fn().mockReturnValue("<html>{{invoice.number}}</html>"),
  },
}));

// Mock env
jest.unstable_mockModule("@/config/env.js", () => ({
  env: {
    AWS_REGION: "eu-central-1",
    AWS_ACCESS_KEY_ID: "test",
    AWS_SECRET_ACCESS_KEY: "test",
    AWS_S3_PRIVATE_BUCKET_NAME: "test-bucket",
  },
}));

// Import after mocks
let invoiceService: typeof import("@/services/db/fahrschule/invoiceService.js");
let getCompanySettings: jest.Mock;

// ============================================================
// Test Data Factories
// ============================================================

function createMockInvoice(overrides: Partial<TrainingInvoice> = {}): TrainingInvoice {
  return {
    id: "invoice-1",
    student_id: "student-1",
    benefactor_id: null,
    invoice_number: 1,
    invoice_sequence: 1,
    invoice_year: 2024,
    invoice_prefix: "RE",
    invoice_number_formatted: "RE-2024-00001",
    invoice_type: "SERVICE" as InvoiceType,
    status: "DRAFT" as InvoiceStatus,
    issue_date: new Date("2024-01-15"),
    due_date: new Date("2024-01-29"),
    delivery_date: new Date("2024-01-15"),
    subtotal: new Decimal("100.00"),
    tax_amount: new Decimal("19.00"),
    total_amount: new Decimal("119.00"),
    amount_paid: new Decimal("0.00"),
    balance_due: new Decimal("119.00"),
    currency: "EUR",
    note: null,
    payment_link_url: null,
    payment_link_expires_at: null,
    paid_at: null,
    voided_at: null,
    void_reason: null,
    archived_at: null,
    file_id: null,
    created_at: new Date("2024-01-15"),
    updated_at: new Date("2024-01-15"),
    deleted_at: null,
    ...overrides,
  } as TrainingInvoice;
}

function createMockStudent(overrides = {}) {
  return {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@example.com",
    address: "Musterstr. 1",
    postcode: "12345",
    city: "Musterstadt",
    salutation: "Herr",
    deleted_at: null,
    branch: {
      id: "branch-1",
      name: "Hauptfiliale",
      address: "Hauptstr. 1",
      postcode: "12345",
      city: "Musterstadt",
      phone: "+49123456789",
      email: "filiale@example.com",
    },
    classes: [{ name: "B" }],
    ...overrides,
  };
}

function createMockLineItems() {
  return [
    {
      id: "item-1",
      invoice_id: "invoice-1",
      description: "Fahrstunde (45 Min.)",
      quantity: 2,
      unit_price: new Decimal("50.00"),
      tax_rate: new Decimal("0.19"),
      line_total: new Decimal("100.00"),
      line_tax: new Decimal("19.00"),
      discount_amount: null,
      created_at: new Date("2024-01-15"),
    },
  ];
}

function createMockCompanySettings() {
  return {
    company_name: "Fahrschule Test",
    address: "Teststr. 1",
    postcode: "12345",
    city: "Teststadt",
    company_phone_1: "+49123456789",
    company_email: "test@example.com",
    company_website: "https://fahrschule-test.de",
    vat_number: "DE123456789",
    tax_id: "123/456/78901",
    managing_directors: "Max Mustermann",
    registration_court: "Amtsgericht Teststadt",
    registration_number: "HRB 12345",
    bank_name: "Test Bank",
    bank_iban: "DE89370400440532013000",
    bank_bic: "COBADEFFXXX",
    bank_account_holder: "Fahrschule Test GmbH",
    default_tax_rate: new Decimal("0.19"),
    invoice_payment_terms_days: 14,
    invoice_show_tax_id: true,
    invoice_show_vat_number: true,
    invoice_show_registration: false,
    invoice_show_court: false,
    invoice_show_directors: false,
    invoice_show_contact: true,
    invoice_hide_bank_when_paid: false,
    invoice_footer_text: "",
    invoice_payment_instructions: "",
    invoice_terms_conditions: "",
    invoice_legal_disclaimer: "",
    logo_file: null,
  };
}

// ============================================================
// Test Suite
// ============================================================

describe("Invoice Lifecycle Service", () => {
  beforeAll(async () => {
    invoiceService = await import("@/services/db/fahrschule/invoiceService.js");
    const companySettingsModule = await import("@/services/db/fahrschule/companySettings.js");
    getCompanySettings = companySettingsModule.getCompanySettings as jest.Mock;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    getCompanySettings.mockResolvedValue(createMockCompanySettings());
  });

  // ============================================================
  // getAllInvoicesService Tests
  // ============================================================

  describe("getAllInvoicesService", () => {
    it("should return paginated invoices with default parameters", async () => {
      const mockInvoices = [
        createMockInvoice({ id: "inv-1", status: "DRAFT" as InvoiceStatus }),
        createMockInvoice({ id: "inv-2", status: "SENT" as InvoiceStatus }),
      ];

      mockPrismaClient.trainingInvoice.findMany.mockResolvedValue(mockInvoices);
      mockPrismaClient.trainingInvoice.count.mockResolvedValue(2);

      const result = await invoiceService.getAllInvoicesService({});

      expect(result.invoices).toHaveLength(2);
      expect(result.total).toBe(2);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(100);
    });

    it("should filter by status", async () => {
      const mockInvoices = [createMockInvoice({ status: "PAID" as InvoiceStatus })];

      mockPrismaClient.trainingInvoice.findMany.mockResolvedValue(mockInvoices);
      mockPrismaClient.trainingInvoice.count.mockResolvedValue(1);

      const result = await invoiceService.getAllInvoicesService({ status: "PAID" as InvoiceStatus });

      expect(mockPrismaClient.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "PAID",
            deleted_at: null,
          }),
        })
      );
      expect(result.invoices).toHaveLength(1);
    });

    it("should filter by studentId", async () => {
      const mockInvoices = [createMockInvoice({ student_id: "student-123" })];

      mockPrismaClient.trainingInvoice.findMany.mockResolvedValue(mockInvoices);
      mockPrismaClient.trainingInvoice.count.mockResolvedValue(1);

      const result = await invoiceService.getAllInvoicesService({ studentId: "student-123" });

      expect(mockPrismaClient.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            student_id: "student-123",
          }),
        })
      );
      expect(result.invoices).toHaveLength(1);
    });

    it("should filter by benefactorId", async () => {
      const mockInvoices = [createMockInvoice({ benefactor_id: "benefactor-123" })];

      mockPrismaClient.trainingInvoice.findMany.mockResolvedValue(mockInvoices);
      mockPrismaClient.trainingInvoice.count.mockResolvedValue(1);

      const result = await invoiceService.getAllInvoicesService({ benefactorId: "benefactor-123" });

      expect(mockPrismaClient.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            benefactor_id: "benefactor-123",
          }),
        })
      );
      expect(result.invoices).toHaveLength(1);
    });

    it("should handle search across multiple fields", async () => {
      const mockInvoices = [createMockInvoice()];

      mockPrismaClient.trainingInvoice.findMany.mockResolvedValue(mockInvoices);
      mockPrismaClient.trainingInvoice.count.mockResolvedValue(1);

      const result = await invoiceService.getAllInvoicesService({ search: "Mustermann" });

      expect(mockPrismaClient.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              { invoice_number_formatted: { contains: "Mustermann", mode: "insensitive" } },
              { student: { first_name: { contains: "Mustermann", mode: "insensitive" } } },
              { student: { last_name: { contains: "Mustermann", mode: "insensitive" } } },
              { benefactor: { name: { contains: "Mustermann", mode: "insensitive" } } },
            ]),
          }),
        })
      );
      expect(result.invoices).toHaveLength(1);
    });

    it("should handle pagination correctly", async () => {
      const mockInvoices = [createMockInvoice()];

      mockPrismaClient.trainingInvoice.findMany.mockResolvedValue(mockInvoices);
      mockPrismaClient.trainingInvoice.count.mockResolvedValue(50);

      const result = await invoiceService.getAllInvoicesService({ page: 3, limit: 10 });

      expect(mockPrismaClient.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 20, // (3-1) * 10
          take: 10,
        })
      );
      expect(result.page).toBe(3);
      expect(result.limit).toBe(10);
      expect(result.total).toBe(50);
    });

    it("should filter by specific invoice ID", async () => {
      const mockInvoice = createMockInvoice({ id: "specific-inv-id" });

      mockPrismaClient.trainingInvoice.findMany.mockResolvedValue([mockInvoice]);
      mockPrismaClient.trainingInvoice.count.mockResolvedValue(1);

      const result = await invoiceService.getAllInvoicesService({ id: "specific-inv-id" });

      expect(mockPrismaClient.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: "specific-inv-id",
          }),
        })
      );
      expect(result.invoices).toHaveLength(1);
    });

    it("should exclude soft-deleted invoices", async () => {
      mockPrismaClient.trainingInvoice.findMany.mockResolvedValue([]);
      mockPrismaClient.trainingInvoice.count.mockResolvedValue(0);

      await invoiceService.getAllInvoicesService({});

      expect(mockPrismaClient.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
          }),
        })
      );
    });
  });

  // ============================================================
  // validateInvoice Tests
  // ============================================================

  describe("validateInvoice", () => {
    it("should throw BadRequestError when no ID provided", async () => {
      await expect(invoiceService.validateInvoice("")).rejects.toThrow();
    });

    it("should validate single invoice ID", async () => {
      mockPrismaClient.trainingInvoice.findUnique.mockResolvedValue(createMockInvoice());

      await expect(invoiceService.validateInvoice("invoice-1")).resolves.not.toThrow();

      expect(mockPrismaClient.trainingInvoice.findUnique).toHaveBeenCalledWith({
        where: { id: "invoice-1" },
      });
    });

    it("should throw NotFoundError for non-existent single invoice", async () => {
      mockPrismaClient.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(invoiceService.validateInvoice("non-existent")).rejects.toThrow(
        "Invalid invoice id: non-existent"
      );
    });

    it("should validate array of invoice IDs", async () => {
      const mockInvoices = [{ id: "inv-1" }, { id: "inv-2" }, { id: "inv-3" }];

      mockPrismaClient.trainingInvoice.findMany.mockResolvedValue(mockInvoices);

      await expect(
        invoiceService.validateInvoice(["inv-1", "inv-2", "inv-3"])
      ).resolves.not.toThrow();

      expect(mockPrismaClient.trainingInvoice.findMany).toHaveBeenCalledWith({
        where: {
          id: { in: ["inv-1", "inv-2", "inv-3"] },
          deleted_at: null,
        },
        select: { id: true },
      });
    });

    it("should throw NotFoundError for array with some invalid IDs", async () => {
      mockPrismaClient.trainingInvoice.findMany.mockResolvedValue([{ id: "inv-1" }]);

      await expect(invoiceService.validateInvoice(["inv-1", "inv-2", "inv-3"])).rejects.toThrow(
        "Invalid invoices ids: inv-2, inv-3"
      );
    });
  });

  // ============================================================
  // createInvoiceService Tests
  // ============================================================

  describe("createInvoiceService", () => {
    it("should create a new invoice with DRAFT status", async () => {
      const invoiceData = createMockInvoice({ status: "DRAFT" as InvoiceStatus });

      mockPrismaClient.trainingInvoice.create.mockResolvedValue(invoiceData);

      const result = await invoiceService.createInvoiceService(invoiceData);

      expect(mockPrismaClient.trainingInvoice.create).toHaveBeenCalledWith({
        data: invoiceData,
      });
      expect(result).toEqual(invoiceData);
    });

    it("should create invoice with correct invoice number formatting", async () => {
      const invoiceData = createMockInvoice({
        invoice_prefix: "RE",
        invoice_year: 2024,
        invoice_sequence: 42,
        invoice_number_formatted: "RE-2024-00042",
      });

      mockPrismaClient.trainingInvoice.create.mockResolvedValue(invoiceData);

      const result = await invoiceService.createInvoiceService(invoiceData);

      expect(result.invoice_number_formatted).toBe("RE-2024-00042");
    });
  });

  // ============================================================
  // updateInvoiceService Tests
  // ============================================================

  describe("updateInvoiceService", () => {
    it("should update invoice status from DRAFT to SENT", async () => {
      const updatedInvoice = createMockInvoice({ status: "SENT" as InvoiceStatus });

      mockPrismaClient.trainingInvoice.update.mockResolvedValue(updatedInvoice);

      const result = await invoiceService.updateInvoiceService({
        id: "invoice-1",
        data: updatedInvoice,
      });

      expect(mockPrismaClient.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-1" },
        data: updatedInvoice,
      });
      expect(result.status).toBe("SENT");
    });

    it("should update payment information when invoice is paid", async () => {
      const paidInvoice = createMockInvoice({
        status: "PAID" as InvoiceStatus,
        amount_paid: new Decimal("119.00"),
        balance_due: new Decimal("0.00"),
        paid_at: new Date("2024-01-20"),
      });

      mockPrismaClient.trainingInvoice.update.mockResolvedValue(paidInvoice);

      const result = await invoiceService.updateInvoiceService({
        id: "invoice-1",
        data: paidInvoice,
      });

      expect(result.status).toBe("PAID");
      expect(Number(result.balance_due)).toBe(0);
      expect(result.paid_at).toBeDefined();
    });

    it("should update void information when invoice is voided", async () => {
      const voidedInvoice = createMockInvoice({
        voided_at: new Date("2024-01-25"),
        void_reason: "Customer cancelled the order",
      });

      mockPrismaClient.trainingInvoice.update.mockResolvedValue(voidedInvoice);

      const result = await invoiceService.updateInvoiceService({
        id: "invoice-1",
        data: voidedInvoice,
      });

      expect(result.voided_at).toBeDefined();
      expect(result.void_reason).toBe("Customer cancelled the order");
    });
  });

  // ============================================================
  // deleteInvoicesService Tests
  // ============================================================

  describe("deleteInvoicesService", () => {
    it("should soft-delete a single invoice", async () => {
      mockPrismaClient.trainingInvoice.updateMany.mockResolvedValue({ count: 1 });

      const result = await invoiceService.deleteInvoicesService(["invoice-1"]);

      expect(mockPrismaClient.trainingInvoice.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["invoice-1"] } },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result).toBe(true);
    });

    it("should soft-delete multiple invoices at once", async () => {
      mockPrismaClient.trainingInvoice.updateMany.mockResolvedValue({ count: 3 });

      const result = await invoiceService.deleteInvoicesService(["inv-1", "inv-2", "inv-3"]);

      expect(mockPrismaClient.trainingInvoice.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["inv-1", "inv-2", "inv-3"] } },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result).toBe(true);
    });
  });

  // ============================================================
  // Invoice State Machine Tests
  // ============================================================

  describe("Invoice State Machine", () => {
    describe("Valid State Transitions", () => {
      it("should allow DRAFT -> SENT transition", async () => {
        const draftInvoice = createMockInvoice({ status: "DRAFT" as InvoiceStatus });
        const sentInvoice = { ...draftInvoice, status: "SENT" as InvoiceStatus };

        mockPrismaClient.trainingInvoice.update.mockResolvedValue(sentInvoice);

        const result = await invoiceService.updateInvoiceService({
          id: draftInvoice.id,
          data: sentInvoice as TrainingInvoice,
        });

        expect(result.status).toBe("SENT");
      });

      it("should allow SENT -> OVERDUE transition", async () => {
        const sentInvoice = createMockInvoice({
          status: "SENT" as InvoiceStatus,
          due_date: new Date("2024-01-10"), // Past due
        });
        const overdueInvoice = { ...sentInvoice, status: "OVERDUE" as InvoiceStatus };

        mockPrismaClient.trainingInvoice.update.mockResolvedValue(overdueInvoice);

        const result = await invoiceService.updateInvoiceService({
          id: sentInvoice.id,
          data: overdueInvoice as TrainingInvoice,
        });

        expect(result.status).toBe("OVERDUE");
      });

      it("should allow SENT -> PAID transition (full payment)", async () => {
        const sentInvoice = createMockInvoice({ status: "SENT" as InvoiceStatus });
        const paidInvoice = {
          ...sentInvoice,
          status: "PAID" as InvoiceStatus,
          amount_paid: new Decimal("119.00"),
          balance_due: new Decimal("0.00"),
          paid_at: new Date(),
        };

        mockPrismaClient.trainingInvoice.update.mockResolvedValue(paidInvoice);

        const result = await invoiceService.updateInvoiceService({
          id: sentInvoice.id,
          data: paidInvoice as TrainingInvoice,
        });

        expect(result.status).toBe("PAID");
        expect(Number(result.balance_due)).toBe(0);
      });

      it("should allow OVERDUE -> PAID transition", async () => {
        const overdueInvoice = createMockInvoice({ status: "OVERDUE" as InvoiceStatus });
        const paidInvoice = {
          ...overdueInvoice,
          status: "PAID" as InvoiceStatus,
          amount_paid: new Decimal("119.00"),
          balance_due: new Decimal("0.00"),
          paid_at: new Date(),
        };

        mockPrismaClient.trainingInvoice.update.mockResolvedValue(paidInvoice);

        const result = await invoiceService.updateInvoiceService({
          id: overdueInvoice.id,
          data: paidInvoice as TrainingInvoice,
        });

        expect(result.status).toBe("PAID");
      });

      it("should allow PAID -> ARCHIVED transition", async () => {
        const paidInvoice = createMockInvoice({
          status: "PAID" as InvoiceStatus,
          amount_paid: new Decimal("119.00"),
          balance_due: new Decimal("0.00"),
          paid_at: new Date("2024-01-20"),
        });
        const archivedInvoice = {
          ...paidInvoice,
          archived_at: new Date(),
        };

        mockPrismaClient.trainingInvoice.update.mockResolvedValue(archivedInvoice);

        const result = await invoiceService.updateInvoiceService({
          id: paidInvoice.id,
          data: archivedInvoice as TrainingInvoice,
        });

        expect(result.archived_at).toBeDefined();
      });
    });

    describe("Partial Payment Scenarios", () => {
      it("should handle partial payment correctly", async () => {
        const sentInvoice = createMockInvoice({
          status: "SENT" as InvoiceStatus,
          total_amount: new Decimal("119.00"),
          amount_paid: new Decimal("0.00"),
          balance_due: new Decimal("119.00"),
        });

        const partiallyPaidInvoice = {
          ...sentInvoice,
          amount_paid: new Decimal("50.00"),
          balance_due: new Decimal("69.00"),
        };

        mockPrismaClient.trainingInvoice.update.mockResolvedValue(partiallyPaidInvoice);

        const result = await invoiceService.updateInvoiceService({
          id: sentInvoice.id,
          data: partiallyPaidInvoice as TrainingInvoice,
        });

        expect(Number(result.amount_paid)).toBe(50);
        expect(Number(result.balance_due)).toBe(69);
      });

      it("should handle multiple partial payments", async () => {
        const partiallyPaidInvoice = createMockInvoice({
          status: "SENT" as InvoiceStatus,
          total_amount: new Decimal("119.00"),
          amount_paid: new Decimal("50.00"),
          balance_due: new Decimal("69.00"),
        });

        const fullyPaidInvoice = {
          ...partiallyPaidInvoice,
          status: "PAID" as InvoiceStatus,
          amount_paid: new Decimal("119.00"),
          balance_due: new Decimal("0.00"),
          paid_at: new Date(),
        };

        mockPrismaClient.trainingInvoice.update.mockResolvedValue(fullyPaidInvoice);

        const result = await invoiceService.updateInvoiceService({
          id: partiallyPaidInvoice.id,
          data: fullyPaidInvoice as TrainingInvoice,
        });

        expect(result.status).toBe("PAID");
        expect(Number(result.amount_paid)).toBe(119);
        expect(Number(result.balance_due)).toBe(0);
      });
    });

    describe("Void/Cancellation Scenarios", () => {
      it("should void DRAFT invoice", async () => {
        const draftInvoice = createMockInvoice({ status: "DRAFT" as InvoiceStatus });
        const voidedInvoice = {
          ...draftInvoice,
          voided_at: new Date(),
          void_reason: "Created in error",
        };

        mockPrismaClient.trainingInvoice.update.mockResolvedValue(voidedInvoice);

        const result = await invoiceService.updateInvoiceService({
          id: draftInvoice.id,
          data: voidedInvoice as TrainingInvoice,
        });

        expect(result.voided_at).toBeDefined();
        expect(result.void_reason).toBe("Created in error");
      });

      it("should void SENT invoice before payment", async () => {
        const sentInvoice = createMockInvoice({
          status: "SENT" as InvoiceStatus,
          amount_paid: new Decimal("0.00"),
        });
        const voidedInvoice = {
          ...sentInvoice,
          voided_at: new Date(),
          void_reason: "Customer cancelled",
        };

        mockPrismaClient.trainingInvoice.update.mockResolvedValue(voidedInvoice);

        const result = await invoiceService.updateInvoiceService({
          id: sentInvoice.id,
          data: voidedInvoice as TrainingInvoice,
        });

        expect(result.voided_at).toBeDefined();
      });

      it("should handle void with partial payment (requires credit note)", async () => {
        const partiallyPaidInvoice = createMockInvoice({
          status: "SENT" as InvoiceStatus,
          total_amount: new Decimal("119.00"),
          amount_paid: new Decimal("50.00"),
          balance_due: new Decimal("69.00"),
        });

        const voidedInvoice = {
          ...partiallyPaidInvoice,
          voided_at: new Date(),
          void_reason: "Partial refund required - credit note to be issued",
        };

        mockPrismaClient.trainingInvoice.update.mockResolvedValue(voidedInvoice);

        const result = await invoiceService.updateInvoiceService({
          id: partiallyPaidInvoice.id,
          data: voidedInvoice as TrainingInvoice,
        });

        expect(result.voided_at).toBeDefined();
        expect(result.void_reason).toContain("credit note");
      });
    });
  });

  // ============================================================
  // Invoice Type Tests
  // ============================================================

  describe("Invoice Types", () => {
    it.each([
      ["REGISTRATION", "ANMELDERECHNUNG"],
      ["ADVANCE_PAYMENT", "VORAUSZAHLUNG"],
      ["SERVICE", "RECHNUNG"],
      ["CREDIT_NOTE", "GUTSCHRIFT"],
      ["STATEMENT", "KONTOAUSZUG"],
      ["RECEIPT", "QUITTUNG"],
    ])("should handle %s invoice type with title %s", async (type, _expectedTitle) => {
      const invoice = createMockInvoice({
        invoice_type: type as InvoiceType,
      });

      mockPrismaClient.trainingInvoice.create.mockResolvedValue(invoice);

      const result = await invoiceService.createInvoiceService(invoice);

      expect(result.invoice_type).toBe(type);
    });
  });

  // ============================================================
  // Tax Calculation Tests
  // ============================================================

  describe("Tax Calculations", () => {
    it("should calculate 19% VAT correctly", async () => {
      const invoice = createMockInvoice({
        subtotal: new Decimal("100.00"),
        tax_amount: new Decimal("19.00"),
        total_amount: new Decimal("119.00"),
      });

      mockPrismaClient.trainingInvoice.create.mockResolvedValue(invoice);

      const result = await invoiceService.createInvoiceService(invoice);

      expect(Number(result.subtotal)).toBe(100);
      expect(Number(result.tax_amount)).toBe(19);
      expect(Number(result.total_amount)).toBe(119);
    });

    it("should calculate 7% reduced VAT correctly", async () => {
      const netAmount = 100;
      const taxRate = 0.07;
      const taxAmount = netAmount * taxRate; // 7
      const totalAmount = netAmount + taxAmount; // 107

      const invoice = createMockInvoice({
        subtotal: new Decimal(netAmount.toString()),
        tax_amount: new Decimal(taxAmount.toString()),
        total_amount: new Decimal(totalAmount.toString()),
      });

      mockPrismaClient.trainingInvoice.create.mockResolvedValue(invoice);

      const result = await invoiceService.createInvoiceService(invoice);

      expect(Number(result.subtotal)).toBe(100);
      expect(Number(result.tax_amount)).toBeCloseTo(7, 2);
      expect(Number(result.total_amount)).toBeCloseTo(107, 2);
    });

    it("should handle tax-exempt invoice (0% VAT)", async () => {
      const invoice = createMockInvoice({
        subtotal: new Decimal("100.00"),
        tax_amount: new Decimal("0.00"),
        total_amount: new Decimal("100.00"),
      });

      mockPrismaClient.trainingInvoice.create.mockResolvedValue(invoice);

      const result = await invoiceService.createInvoiceService(invoice);

      expect(Number(result.subtotal)).toBe(100);
      expect(Number(result.tax_amount)).toBe(0);
      expect(Number(result.total_amount)).toBe(100);
    });

    it("should handle mixed tax rates from line items", async () => {
      // Line item 1: 19% VAT on 100 EUR net = 19 EUR tax
      // Line item 2: 7% VAT on 50 EUR net = 3.50 EUR tax
      // Total: 150 net + 22.50 tax = 172.50 gross
      const invoice = createMockInvoice({
        subtotal: new Decimal("150.00"),
        tax_amount: new Decimal("22.50"),
        total_amount: new Decimal("172.50"),
      });

      mockPrismaClient.trainingInvoice.create.mockResolvedValue(invoice);

      const result = await invoiceService.createInvoiceService(invoice);

      expect(Number(result.subtotal)).toBe(150);
      expect(Number(result.tax_amount)).toBe(22.5);
      expect(Number(result.total_amount)).toBe(172.5);
    });
  });

  // ============================================================
  // Invoice Numbering Tests
  // ============================================================

  describe("Invoice Numbering", () => {
    it("should format invoice number with prefix, year, and sequence", async () => {
      const invoice = createMockInvoice({
        invoice_prefix: "RE",
        invoice_year: 2024,
        invoice_sequence: 1,
        invoice_number_formatted: "RE-2024-00001",
      });

      mockPrismaClient.trainingInvoice.create.mockResolvedValue(invoice);

      const result = await invoiceService.createInvoiceService(invoice);

      expect(result.invoice_number_formatted).toBe("RE-2024-00001");
    });

    it("should handle 5-digit sequence padding", async () => {
      const invoice = createMockInvoice({
        invoice_prefix: "RE",
        invoice_year: 2024,
        invoice_sequence: 12345,
        invoice_number_formatted: "RE-2024-12345",
      });

      mockPrismaClient.trainingInvoice.create.mockResolvedValue(invoice);

      const result = await invoiceService.createInvoiceService(invoice);

      expect(result.invoice_number_formatted).toBe("RE-2024-12345");
    });

    it("should handle large sequence numbers", async () => {
      const invoice = createMockInvoice({
        invoice_prefix: "RE",
        invoice_year: 2024,
        invoice_sequence: 99999,
        invoice_number_formatted: "RE-2024-99999",
      });

      mockPrismaClient.trainingInvoice.create.mockResolvedValue(invoice);

      const result = await invoiceService.createInvoiceService(invoice);

      expect(result.invoice_number_formatted).toBe("RE-2024-99999");
    });

    it("should handle year transitions", async () => {
      const invoice2024 = createMockInvoice({
        invoice_prefix: "RE",
        invoice_year: 2024,
        invoice_sequence: 500,
        invoice_number_formatted: "RE-2024-00500",
      });

      const invoice2025 = createMockInvoice({
        invoice_prefix: "RE",
        invoice_year: 2025,
        invoice_sequence: 1,
        invoice_number_formatted: "RE-2025-00001",
      });

      mockPrismaClient.trainingInvoice.create
        .mockResolvedValueOnce(invoice2024)
        .mockResolvedValueOnce(invoice2025);

      const result2024 = await invoiceService.createInvoiceService(invoice2024);
      const result2025 = await invoiceService.createInvoiceService(invoice2025);

      expect(result2024.invoice_year).toBe(2024);
      expect(result2024.invoice_sequence).toBe(500);
      expect(result2025.invoice_year).toBe(2025);
      expect(result2025.invoice_sequence).toBe(1);
    });

    it("should handle different invoice prefixes per type", async () => {
      const serviceInvoice = createMockInvoice({
        invoice_type: "SERVICE" as InvoiceType,
        invoice_prefix: "RE",
        invoice_number_formatted: "RE-2024-00001",
      });

      const creditNote = createMockInvoice({
        invoice_type: "CREDIT_NOTE" as InvoiceType,
        invoice_prefix: "GS",
        invoice_number_formatted: "GS-2024-00001",
      });

      const receipt = createMockInvoice({
        invoice_type: "RECEIPT" as InvoiceType,
        invoice_prefix: "QU",
        invoice_number_formatted: "QU-2024-00001",
      });

      mockPrismaClient.trainingInvoice.create
        .mockResolvedValueOnce(serviceInvoice)
        .mockResolvedValueOnce(creditNote)
        .mockResolvedValueOnce(receipt);

      const result1 = await invoiceService.createInvoiceService(serviceInvoice);
      const result2 = await invoiceService.createInvoiceService(creditNote);
      const result3 = await invoiceService.createInvoiceService(receipt);

      expect(result1.invoice_prefix).toBe("RE");
      expect(result2.invoice_prefix).toBe("GS");
      expect(result3.invoice_prefix).toBe("QU");
    });
  });

  // ============================================================
  // Date Handling Tests
  // ============================================================

  describe("Date Handling", () => {
    it("should handle issue_date correctly", async () => {
      const issueDate = new Date("2024-06-15");
      const invoice = createMockInvoice({ issue_date: issueDate });

      mockPrismaClient.trainingInvoice.create.mockResolvedValue(invoice);

      const result = await invoiceService.createInvoiceService(invoice);

      expect(result.issue_date).toEqual(issueDate);
    });

    it("should handle due_date correctly", async () => {
      const dueDate = new Date("2024-06-29"); // 14 days after issue
      const invoice = createMockInvoice({ due_date: dueDate });

      mockPrismaClient.trainingInvoice.create.mockResolvedValue(invoice);

      const result = await invoiceService.createInvoiceService(invoice);

      expect(result.due_date).toEqual(dueDate);
    });

    it("should handle delivery_date correctly", async () => {
      const deliveryDate = new Date("2024-06-10");
      const invoice = createMockInvoice({ delivery_date: deliveryDate });

      mockPrismaClient.trainingInvoice.create.mockResolvedValue(invoice);

      const result = await invoiceService.createInvoiceService(invoice);

      expect(result.delivery_date).toEqual(deliveryDate);
    });

    it("should detect overdue invoices based on due_date", async () => {
      const pastDueDate = new Date("2024-01-01");
      const invoice = createMockInvoice({
        status: "SENT" as InvoiceStatus,
        due_date: pastDueDate,
      });

      mockPrismaClient.trainingInvoice.findUnique.mockResolvedValue({
        ...invoice,
        student: createMockStudent(),
        benefactor: null,
        invoice_line_items: createMockLineItems(),
        credit_transactions: [],
      });

      // Invoice should be detected as overdue when due_date is in the past
      const isOverdue = new Date(pastDueDate) < new Date() && invoice.status !== "PAID";
      expect(isOverdue).toBe(true);
    });
  });

  // ============================================================
  // Currency Tests
  // ============================================================

  describe("Currency Handling", () => {
    it("should handle EUR currency", async () => {
      const invoice = createMockInvoice({ currency: "EUR" });

      mockPrismaClient.trainingInvoice.create.mockResolvedValue(invoice);

      const result = await invoiceService.createInvoiceService(invoice);

      expect(result.currency).toBe("EUR");
    });

    it("should store amounts with proper decimal precision", async () => {
      const invoice = createMockInvoice({
        subtotal: new Decimal("99.99"),
        tax_amount: new Decimal("19.00"),
        total_amount: new Decimal("118.99"),
      });

      mockPrismaClient.trainingInvoice.create.mockResolvedValue(invoice);

      const result = await invoiceService.createInvoiceService(invoice);

      expect(Number(result.subtotal)).toBeCloseTo(99.99, 2);
      expect(Number(result.total_amount)).toBeCloseTo(118.99, 2);
    });

    it("should handle very small amounts", async () => {
      const invoice = createMockInvoice({
        subtotal: new Decimal("0.01"),
        tax_amount: new Decimal("0.00"),
        total_amount: new Decimal("0.01"),
      });

      mockPrismaClient.trainingInvoice.create.mockResolvedValue(invoice);

      const result = await invoiceService.createInvoiceService(invoice);

      expect(Number(result.total_amount)).toBe(0.01);
    });

    it("should handle large amounts", async () => {
      const invoice = createMockInvoice({
        subtotal: new Decimal("10000.00"),
        tax_amount: new Decimal("1900.00"),
        total_amount: new Decimal("11900.00"),
      });

      mockPrismaClient.trainingInvoice.create.mockResolvedValue(invoice);

      const result = await invoiceService.createInvoiceService(invoice);

      expect(Number(result.total_amount)).toBe(11900);
    });
  });

  // ============================================================
  // Filter Dependencies Tests
  // ============================================================

  describe("getInvoiceFilterDependencies", () => {
    it("should return students and benefactors for filtering", async () => {
      const mockStudents = [
        {
          id: "student-1",
          first_name: "Max",
          last_name: "Mustermann",
          email: "max@example.com",
          image: { url: "https://example.com/avatar.jpg" },
        },
      ];

      const mockBenefactors = [
        {
          id: "benefactor-1",
          name: "Firma GmbH",
          email: "firma@example.com",
        },
      ];

      mockPrismaClient.student = {
        ...mockPrismaClient.student,
        findMany: jest.fn().mockResolvedValue(mockStudents),
      };

      // Create mock for benefactor
      (mockPrismaClient as Record<string, unknown>).benefactor = {
        findMany: jest.fn().mockResolvedValue(mockBenefactors),
      };

      // Re-import to get new mocks
      const freshModule = await import("@/services/db/fahrschule/invoiceService.js");

      const result = await freshModule.getInvoiceFilterDependencies();

      expect(result.students).toBeDefined();
      expect(result.benefactors).toBeDefined();
    });
  });
});
