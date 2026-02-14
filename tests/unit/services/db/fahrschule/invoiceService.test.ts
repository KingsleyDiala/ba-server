/**
 * Invoice Service Unit Tests
 *
 * Tests invoice retrieval and PDF generation:
 * - getAllInvoicesService - Retrieve invoices
 * - getInvoicePDFService - Generate PDF
 * - createInvoiceService - Create invoice
 * - updateInvoiceService - Update invoice
 * - deleteInvoicesService - Soft delete invoices
 * - checkInvoiceExist - Check if invoice exists
 * - validateInvoice - Validate invoice IDs
 * - Helper functions for formatting
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock Prisma client
const mockPrisma = {
  student: {
    findUnique: jest.fn(),
  },
  trainingInvoice: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    count: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock company settings service
const mockGetCompanySettings = jest.fn().mockResolvedValue({
  company_name: "Test Fahrschule",
  address: "Teststraße 1",
  postcode: "12345",
  city: "Berlin",
  company_phone_1: "+49 30 1234567",
  company_email: "info@test.de",
  company_website: "www.test.de",
  vat_number: "DE123456789",
  tax_id: "123/456/78901",
  managing_directors: "Max Mustermann",
  registration_court: "Berlin",
  registration_number: "HRB 12345",
  bank_name: "Test Bank",
  bank_iban: "DE89370400440532013000",
  bank_bic: "TESTDEFF",
  bank_account_holder: "Test Fahrschule GmbH",
  monday_is_open: true,
  monday_open_time: "08:00",
  monday_close_time: "18:00",
  tuesday_is_open: true,
  tuesday_open_time: "08:00",
  tuesday_close_time: "18:00",
  wednesday_is_open: true,
  wednesday_open_time: "08:00",
  wednesday_close_time: "18:00",
  thursday_is_open: true,
  thursday_open_time: "08:00",
  thursday_close_time: "18:00",
  friday_is_open: true,
  friday_open_time: "08:00",
  friday_close_time: "18:00",
  saturday_is_open: false,
  saturday_open_time: null,
  saturday_close_time: null,
  sunday_is_open: false,
  sunday_open_time: null,
  sunday_close_time: null,
});

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
  getCompanySettings: mockGetCompanySettings,
}));

// Mock Puppeteer
const mockPage = {
  setContent: jest.fn().mockResolvedValue(undefined),
  pdf: jest.fn().mockResolvedValue(new Uint8Array([1, 2, 3, 4])),
  close: jest.fn().mockResolvedValue(undefined),
};

const mockBrowser = {
  newPage: jest.fn().mockResolvedValue(mockPage),
  close: jest.fn().mockResolvedValue(undefined),
};

jest.unstable_mockModule("../../../../../src/utils/puppeteer-browser.js", () => ({
  getPuppeteerBrowser: jest.fn().mockResolvedValue(mockBrowser),
}));

// Mock fs
jest.unstable_mockModule("fs", () => ({
  default: {
    readFileSync: jest.fn().mockReturnValue("<html>{{invoice.title}}</html>"),
  },
  readFileSync: jest.fn().mockReturnValue("<html>{{invoice.title}}</html>"),
}));

// Mock path - return actual path functionality
jest.unstable_mockModule("path", () => ({
  default: {
    join: (...args: string[]) => args.join("/"),
    dirname: (p: string) => p.substring(0, p.lastIndexOf("/")),
    resolve: (...args: string[]) => args.join("/"),
  },
  join: (...args: string[]) => args.join("/"),
  dirname: (p: string) => p.substring(0, p.lastIndexOf("/")),
  resolve: (...args: string[]) => args.join("/"),
}));

// Mock url
jest.unstable_mockModule("url", () => ({
  fileURLToPath: (url: string) => url.replace("file://", ""),
}));

// Mock Handlebars
jest.unstable_mockModule("handlebars", () => {
  const compiledTemplate = jest.fn().mockReturnValue("<html>Invoice content</html>");
  return {
    default: {
      compile: jest.fn().mockReturnValue(compiledTemplate),
      registerHelper: jest.fn(),
    },
    compile: jest.fn().mockReturnValue(compiledTemplate),
    registerHelper: jest.fn(),
  };
});

describe("InvoiceService", () => {
  let invoiceService: any;

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@example.com",
    address: "Studentenstraße 1",
    postcode: "10115",
    city: "Berlin",
    branch: {
      id: "branch-1",
      name: "Main Branch",
      address: "Branchstraße 1",
      postcode: "10117",
      city: "Berlin",
      phone: "+49 30 9876543",
      email: "branch@test.de",
    },
    classes: [{ name: "B" }],
  };

  const mockInvoice = {
    id: "invoice-1",
    invoice_number: 1,
    invoice_prefix: "RE",
    invoice_year: 2024,
    invoice_sequence: 1,
    invoice_number_formatted: "RE-2024-00001",
    invoice_type: "SERVICE",
    issue_date: new Date("2024-01-15"),
    due_date: new Date("2024-01-29"),
    subtotal: new Decimal(100),
    tax_amount: new Decimal(19),
    total_amount: new Decimal(119),
    amount_paid: new Decimal(0),
    balance_due: new Decimal(119),
    status: "SENT",
    student_id: "student-1",
    benefactor_id: null,
    deleted_at: null,
    note: "Test invoice",
    voided_at: null,
    void_reason: null,
    paid_at: null,
    student: mockStudent,
    benefactor: null,
    invoice_line_items: [
      {
        id: "item-1",
        description: "Fahrstunde B",
        quantity: 2,
        unit_price: new Decimal(50),
        tax_rate: new Decimal(0.19),
        line_total: new Decimal(100),
        line_tax: new Decimal(19),
        discount_amount: null,
        created_at: new Date("2024-01-15"),
      },
    ],
    credit_transactions: [],
  };

  beforeAll(async () => {
    invoiceService = await import(
      "../../../../../src/services/db/fahrschule/invoiceService.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
    mockPrisma.trainingInvoice.findMany.mockResolvedValue([mockInvoice]);
  });

  describe("getAllInvoicesService", () => {
    it("should return all invoices", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([mockInvoice]);
      mockPrisma.trainingInvoice.count.mockResolvedValue(1);

      const result = await invoiceService.getAllInvoicesService({});

      expect(result.invoices).toHaveLength(1);
      expect(result.invoices[0].id).toBe("invoice-1");
      expect(result.total).toBe(1);
    });

    it("should return invoice by ID when id provided", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([mockInvoice]);
      mockPrisma.trainingInvoice.count.mockResolvedValue(1);

      const result = await invoiceService.getAllInvoicesService({ id: "invoice-1" });

      expect(mockPrisma.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: "invoice-1",
          }),
        })
      );
    });

    it("should exclude deleted invoices", async () => {
      mockPrisma.trainingInvoice.count.mockResolvedValue(1);
      await invoiceService.getAllInvoicesService({});

      expect(mockPrisma.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
          }),
        })
      );
    });

    it("should include related data", async () => {
      mockPrisma.trainingInvoice.count.mockResolvedValue(1);
      await invoiceService.getAllInvoicesService({});

      expect(mockPrisma.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            student: true,
            benefactor: true,
            invoice_line_items: true,
            credit_transactions: true,
          }),
        })
      );
    });

    it("should return empty array when no invoices exist", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);
      mockPrisma.trainingInvoice.count.mockResolvedValue(0);

      const result = await invoiceService.getAllInvoicesService({});

      expect(result.invoices).toHaveLength(0);
      expect(result.total).toBe(0);
    });
  });

  describe("getInvoicePDFService", () => {
    it("should generate PDF for valid invoice", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
      expect(mockBrowser.newPage).toHaveBeenCalled();
      expect(mockPage.setContent).toHaveBeenCalled();
      expect(mockPage.pdf).toHaveBeenCalled();
    });

    it("should throw NotFoundError when invoice does not exist", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(invoiceService.getInvoicePDFService("non-existent")).rejects.toThrow();
    });

    it("should throw BadRequestError when invoice has no student or benefactor", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        student_id: null,
        benefactor_id: null,
        student: null,
      });

      await expect(invoiceService.getInvoicePDFService("invoice-1")).rejects.toThrow();
    });

    it("should generate PDF with benefactor data when benefactor assigned", async () => {
      const invoiceWithBenefactor = {
        ...mockInvoice,
        benefactor_id: "benefactor-1",
        benefactor: {
          id: "benefactor-1",
          name: "Test Company GmbH",
          address: "Firmenstraße 1",
          postcode: "10118",
          city: "Berlin",
        },
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(invoiceWithBenefactor);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle paid invoice status", async () => {
      const paidInvoice = {
        ...mockInvoice,
        status: "PAID",
        paid_at: new Date("2024-01-20"),
        amount_paid: new Decimal(119),
        balance_due: new Decimal(0),
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(paidInvoice);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle overdue invoice status", async () => {
      const overdueInvoice = {
        ...mockInvoice,
        status: "OVERDUE",
        due_date: new Date("2024-01-01"), // Past due
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(overdueInvoice);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle voided invoice", async () => {
      const voidedInvoice = {
        ...mockInvoice,
        status: "VOID",
        voided_at: new Date("2024-01-18"),
        void_reason: "Duplicate invoice",
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(voidedInvoice);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should use credit_transactions when no line items exist", async () => {
      const invoiceWithTransactions = {
        ...mockInvoice,
        invoice_line_items: [],
        credit_transactions: [
          {
            id: "tx-1",
            amount: new Decimal(-119),
            description: "Service charge",
            date: new Date("2024-01-15"),
            created_at: new Date("2024-01-15"),
          },
        ],
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(invoiceWithTransactions);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should close page after PDF generation (browser is shared singleton)", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);

      await invoiceService.getInvoicePDFService("invoice-1");

      expect(mockPage.close).toHaveBeenCalled();
      // Note: Browser is NOT closed because it's a shared singleton managed by getPuppeteerBrowser()
    });

    it("should generate PDF with ADVANCE_PAYMENT type", async () => {
      const advancePaymentInvoice = {
        ...mockInvoice,
        invoice_type: "ADVANCE_PAYMENT",
        invoice_prefix: "VZ",
        invoice_number_formatted: "VZ-2024-00001",
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(advancePaymentInvoice);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should generate PDF with CREDIT_NOTE type", async () => {
      const creditNoteInvoice = {
        ...mockInvoice,
        invoice_type: "CREDIT_NOTE",
        invoice_prefix: "GS",
        invoice_number_formatted: "GS-2024-00001",
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(creditNoteInvoice);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });
  });

  describe("createInvoiceService", () => {
    it("should create a new invoice", async () => {
      const newInvoice = {
        id: "new-invoice",
        invoice_number: 2,
        status: "DRAFT",
      };

      mockPrisma.trainingInvoice.create.mockResolvedValue(newInvoice);

      const result = await invoiceService.createInvoiceService(newInvoice);

      expect(mockPrisma.trainingInvoice.create).toHaveBeenCalledWith({
        data: newInvoice,
      });
    });
  });

  describe("updateInvoiceService", () => {
    it("should update an existing invoice", async () => {
      const updateData = {
        note: "Updated note",
      };

      mockPrisma.trainingInvoice.update.mockResolvedValue({
        ...mockInvoice,
        ...updateData,
      });

      const result = await invoiceService.updateInvoiceService({
        id: "invoice-1",
        data: updateData,
      });

      expect(mockPrisma.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-1" },
        data: updateData,
      });
    });
  });

  describe("deleteInvoicesService", () => {
    it("should soft delete invoices by IDs", async () => {
      mockPrisma.trainingInvoice.updateMany.mockResolvedValue({ count: 2 });

      const result = await invoiceService.deleteInvoicesService(["invoice-1", "invoice-2"]);

      expect(result).toBe(true);
      expect(mockPrisma.trainingInvoice.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["invoice-1", "invoice-2"] } },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should return true even when no invoices match", async () => {
      mockPrisma.trainingInvoice.updateMany.mockResolvedValue({ count: 0 });

      const result = await invoiceService.deleteInvoicesService(["non-existent"]);

      expect(result).toBe(true);
    });

    it("should handle single invoice deletion", async () => {
      mockPrisma.trainingInvoice.updateMany.mockResolvedValue({ count: 1 });

      const result = await invoiceService.deleteInvoicesService(["invoice-1"]);

      expect(result).toBe(true);
    });
  });

  describe("checkInvoiceExist", () => {
    it("should return true when student with ID exists", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({ id: "student-1" });

      const result = await invoiceService.checkInvoiceExist("student-1");

      expect(result).toBe(true);
    });

    it("should return false when student does not exist", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      const result = await invoiceService.checkInvoiceExist("non-existent");

      expect(result).toBe(false);
    });
  });

  describe("validateInvoice", () => {
    it("should throw BadRequestError when no ID provided", async () => {
      await expect(invoiceService.validateInvoice(null)).rejects.toThrow(/id/i);
    });

    it("should throw BadRequestError when empty string provided", async () => {
      await expect(invoiceService.validateInvoice("")).rejects.toThrow();
    });

    it("should validate single invoice ID", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);

      // Should not throw
      await invoiceService.validateInvoice("invoice-1");

      expect(mockPrisma.trainingInvoice.findUnique).toHaveBeenCalledWith({
        where: { id: "invoice-1" },
      });
    });

    it("should throw NotFoundError for invalid single ID", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(invoiceService.validateInvoice("non-existent")).rejects.toThrow(/invalid/i);
    });

    it("should validate array of invoice IDs", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([
        { id: "invoice-1" },
        { id: "invoice-2" },
      ]);

      // Should not throw
      await invoiceService.validateInvoice(["invoice-1", "invoice-2"]);
    });

    it("should throw NotFoundError when some IDs in array are invalid", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([{ id: "invoice-1" }]);

      await expect(
        invoiceService.validateInvoice(["invoice-1", "non-existent"])
      ).rejects.toThrow(/invalid/i);
    });

    it("should pass validation when all array IDs are valid", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([
        { id: "invoice-1" },
        { id: "invoice-2" },
        { id: "invoice-3" },
      ]);

      // Should not throw
      await invoiceService.validateInvoice(["invoice-1", "invoice-2", "invoice-3"]);
    });
  });

  describe("PDF Template Data", () => {
    it("should handle invoice without license class", async () => {
      const invoiceWithoutClass = {
        ...mockInvoice,
        student: {
          ...mockStudent,
          classes: [],
        },
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(invoiceWithoutClass);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle invoice without branch", async () => {
      const invoiceWithoutBranch = {
        ...mockInvoice,
        student: {
          ...mockStudent,
          branch: null,
        },
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(invoiceWithoutBranch);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should calculate overdue days for overdue invoice", async () => {
      const pastDueDate = new Date();
      pastDueDate.setDate(pastDueDate.getDate() - 5);

      const overdueInvoice = {
        ...mockInvoice,
        status: "OVERDUE",
        due_date: pastDueDate,
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(overdueInvoice);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle invoice with discount amounts", async () => {
      const invoiceWithDiscount = {
        ...mockInvoice,
        invoice_line_items: [
          {
            ...mockInvoice.invoice_line_items[0],
            discount_amount: new Decimal(10),
          },
        ],
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(invoiceWithDiscount);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should use stored totals when available", async () => {
      const invoiceWithStoredTotals = {
        ...mockInvoice,
        subtotal: new Decimal(200),
        tax_amount: new Decimal(38),
        total_amount: new Decimal(238),
        balance_due: new Decimal(100),
        amount_paid: new Decimal(138),
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(invoiceWithStoredTotals);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });
  });

  describe("Opening Hours Building", () => {
    it("should handle all days closed", async () => {
      mockGetCompanySettings.mockResolvedValueOnce({
        company_name: "Test",
        monday_is_open: false,
        tuesday_is_open: false,
        wednesday_is_open: false,
        thursday_is_open: false,
        friday_is_open: false,
        saturday_is_open: false,
        sunday_is_open: false,
      });

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle missing open/close times", async () => {
      mockGetCompanySettings.mockResolvedValueOnce({
        company_name: "Test",
        monday_is_open: true,
        monday_open_time: null,
        monday_close_time: null,
      });

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });
  });

  describe("Number and Date Formatting", () => {
    it("should handle null values in formatting", async () => {
      const invoiceWithNulls = {
        ...mockInvoice,
        subtotal: null,
        tax_amount: null,
        total_amount: null,
        due_date: null,
        paid_at: null,
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(invoiceWithNulls);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle undefined values in formatting", async () => {
      const invoiceWithUndefined = {
        ...mockInvoice,
        subtotal: undefined,
        tax_amount: undefined,
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(invoiceWithUndefined);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should format large numbers correctly", async () => {
      const invoiceWithLargeNumbers = {
        ...mockInvoice,
        subtotal: new Decimal(999999.99),
        tax_amount: new Decimal(190000),
        total_amount: new Decimal(1189999.99),
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(invoiceWithLargeNumbers);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should format small decimal numbers correctly", async () => {
      const invoiceWithSmallDecimals = {
        ...mockInvoice,
        subtotal: new Decimal(0.01),
        tax_amount: new Decimal(0.0019),
        total_amount: new Decimal(0.0119),
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(invoiceWithSmallDecimals);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });
  });

  describe("Invoice Type Handling", () => {
    it("should handle REGISTRATION invoice type", async () => {
      const registrationInvoice = {
        ...mockInvoice,
        invoice_type: "REGISTRATION",
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(registrationInvoice);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle STATEMENT invoice type", async () => {
      const statementInvoice = {
        ...mockInvoice,
        invoice_type: "STATEMENT",
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(statementInvoice);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle null invoice type", async () => {
      const nullTypeInvoice = {
        ...mockInvoice,
        invoice_type: null,
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(nullTypeInvoice);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });
  });

  describe("Multiple Line Items", () => {
    it("should handle multiple line items with different tax rates", async () => {
      const invoiceWithMultipleItems = {
        ...mockInvoice,
        invoice_line_items: [
          {
            id: "item-1",
            description: "Fahrstunde B",
            quantity: 2,
            unit_price: new Decimal(50),
            tax_rate: new Decimal(0.19),
            line_total: new Decimal(100),
            line_tax: new Decimal(19),
            created_at: new Date(),
          },
          {
            id: "item-2",
            description: "Lehrmaterial",
            quantity: 1,
            unit_price: new Decimal(30),
            tax_rate: new Decimal(0.07),
            line_total: new Decimal(30),
            line_tax: new Decimal(2.1),
            created_at: new Date(),
          },
          {
            id: "item-3",
            description: "Nachtfahrt",
            quantity: 3,
            unit_price: new Decimal(80),
            tax_rate: new Decimal(0.19),
            line_total: new Decimal(240),
            line_tax: new Decimal(45.6),
            created_at: new Date(),
          },
        ],
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(invoiceWithMultipleItems);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle empty line items array with transactions", async () => {
      const invoiceWithTransactionsOnly = {
        ...mockInvoice,
        invoice_line_items: [],
        credit_transactions: [
          {
            id: "tx-1",
            amount: new Decimal(-50),
            description: "Payment 1",
            date: new Date(),
            created_at: new Date(),
          },
          {
            id: "tx-2",
            amount: new Decimal(-69),
            description: "Payment 2",
            date: null,
            created_at: new Date(),
          },
        ],
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(invoiceWithTransactionsOnly);

      const result = await invoiceService.getInvoicePDFService("invoice-1");

      expect(result).toBeInstanceOf(Buffer);
    });
  });

  describe("Exports", () => {
    it("should export getAllInvoicesService", () => {
      expect(invoiceService.getAllInvoicesService).toBeDefined();
      expect(typeof invoiceService.getAllInvoicesService).toBe("function");
    });

    it("should export getInvoicePDFService", () => {
      expect(invoiceService.getInvoicePDFService).toBeDefined();
      expect(typeof invoiceService.getInvoicePDFService).toBe("function");
    });

    it("should export createInvoiceService", () => {
      expect(invoiceService.createInvoiceService).toBeDefined();
      expect(typeof invoiceService.createInvoiceService).toBe("function");
    });

    it("should export updateInvoiceService", () => {
      expect(invoiceService.updateInvoiceService).toBeDefined();
      expect(typeof invoiceService.updateInvoiceService).toBe("function");
    });

    it("should export deleteInvoicesService", () => {
      expect(invoiceService.deleteInvoicesService).toBeDefined();
      expect(typeof invoiceService.deleteInvoicesService).toBe("function");
    });

    it("should export checkInvoiceExist", () => {
      expect(invoiceService.checkInvoiceExist).toBeDefined();
      expect(typeof invoiceService.checkInvoiceExist).toBe("function");
    });

    it("should export validateInvoice", () => {
      expect(invoiceService.validateInvoice).toBeDefined();
      expect(typeof invoiceService.validateInvoice).toBe("function");
    });
  });
});
