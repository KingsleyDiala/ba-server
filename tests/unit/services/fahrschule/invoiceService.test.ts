import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock Prisma client
const mockPrisma = {
  trainingInvoice: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    count: jest.fn(),
  },
  student: {
    findUnique: jest.fn(),
  },
  companySettings: {
    findFirst: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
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
  }),
}));

// Mock fs for template reading
jest.unstable_mockModule("fs", () => ({
  default: {
    readFileSync: jest.fn().mockReturnValue("<html><body>{{invoice.number}}</body></html>"),
  },
  readFileSync: jest.fn().mockReturnValue("<html><body>{{invoice.number}}</body></html>"),
}));

// Import modules after mocking
let getAllInvoicesService: any;
let getInvoicePDFService: any;
let createInvoiceService: any;
let updateInvoiceService: any;
let deleteInvoicesService: any;
let checkInvoiceExist: any;
let validateInvoice: any;

beforeAll(async () => {
  const module = await import("../../../../src/services/db/fahrschule/invoiceService.js");
  getAllInvoicesService = module.getAllInvoicesService;
  getInvoicePDFService = module.getInvoicePDFService;
  createInvoiceService = module.createInvoiceService;
  updateInvoiceService = module.updateInvoiceService;
  deleteInvoicesService = module.deleteInvoicesService;
  checkInvoiceExist = module.checkInvoiceExist;
  validateInvoice = module.validateInvoice;
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe("InvoiceService", () => {
  // =============================================================================
  // getAllInvoicesService Tests
  // =============================================================================
  describe("getAllInvoicesService", () => {
    it("should return all invoices with related data", async () => {
      const mockInvoices = [
        {
          id: "invoice-1",
          invoice_number_formatted: "RE-2025-00001",
          student_id: "student-1",
          total_amount: new Decimal(119),
          status: "DRAFT",
          student: { id: "student-1", first_name: "Max", last_name: "Mustermann" },
          benefactor: null,
          invoice_line_items: [],
          credit_transactions: [],
        },
        {
          id: "invoice-2",
          invoice_number_formatted: "RE-2025-00002",
          student_id: "student-2",
          total_amount: new Decimal(238),
          status: "PAID",
          student: { id: "student-2", first_name: "Anna", last_name: "Schmidt" },
          benefactor: null,
          invoice_line_items: [],
          credit_transactions: [],
        },
      ];

      mockPrisma.trainingInvoice.findMany.mockResolvedValue(mockInvoices);
      mockPrisma.trainingInvoice.count.mockResolvedValue(2);

      const result = await getAllInvoicesService({});

      expect(result.invoices).toHaveLength(2);
      expect(result.invoices[0].id).toBe("invoice-1");
      expect(result.invoices[1].id).toBe("invoice-2");
      expect(result.total).toBe(2);
    });

    it("should filter by invoice ID when provided", async () => {
      const mockInvoice = {
        id: "invoice-specific",
        invoice_number_formatted: "RE-2025-00001",
        student_id: "student-1",
        student: null,
        benefactor: null,
        invoice_line_items: [],
        credit_transactions: [],
      };

      mockPrisma.trainingInvoice.findMany.mockResolvedValue([mockInvoice]);
      mockPrisma.trainingInvoice.count.mockResolvedValue(1);

      const result = await getAllInvoicesService({ id: "invoice-specific" });

      expect(result.invoices).toHaveLength(1);
      expect(result.invoices[0].id).toBe("invoice-specific");
    });

    it("should return empty array when no invoices found", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);
      mockPrisma.trainingInvoice.count.mockResolvedValue(0);

      const result = await getAllInvoicesService({});

      expect(result.invoices).toEqual([]);
      expect(result.invoices).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    it("should not return soft-deleted invoices", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);
      mockPrisma.trainingInvoice.count.mockResolvedValue(0);

      await getAllInvoicesService({});

      expect(mockPrisma.trainingInvoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ deleted_at: null }),
        })
      );
    });
  });

  // =============================================================================
  // validateInvoice Tests
  // =============================================================================
  describe("validateInvoice", () => {
    it("should throw error when no ID is provided", async () => {
      await expect(validateInvoice(null as any)).rejects.toThrow("Provide an invoice id.");
      await expect(validateInvoice(undefined as any)).rejects.toThrow("Provide an invoice id.");
    });

    it("should validate single invoice ID successfully", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({
        id: "invoice-valid",
        invoice_number_formatted: "RE-2025-00001",
      });

      await expect(validateInvoice("invoice-valid")).resolves.not.toThrow();
      expect(mockPrisma.trainingInvoice.findUnique).toHaveBeenCalledWith({
        where: { id: "invoice-valid" },
      });
    });

    it("should throw NotFoundError for non-existent single invoice ID", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(null);

      await expect(validateInvoice("non-existent-id")).rejects.toThrow(
        "Invalid invoice id: non-existent-id"
      );
    });

    it("should validate multiple invoice IDs successfully", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([
        { id: "invoice-1" },
        { id: "invoice-2" },
        { id: "invoice-3" },
      ]);

      await expect(
        validateInvoice(["invoice-1", "invoice-2", "invoice-3"])
      ).resolves.not.toThrow();

      expect(mockPrisma.trainingInvoice.findMany).toHaveBeenCalledWith({
        where: {
          id: { in: ["invoice-1", "invoice-2", "invoice-3"] },
          deleted_at: null,
        },
        select: { id: true },
      });
    });

    it("should throw NotFoundError for partially invalid invoice IDs", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([
        { id: "invoice-1" },
        { id: "invoice-2" },
      ]);

      await expect(
        validateInvoice(["invoice-1", "invoice-2", "invoice-invalid"])
      ).rejects.toThrow("Invalid invoices ids: invoice-invalid");
    });

    it("should throw NotFoundError for multiple invalid invoice IDs", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([{ id: "invoice-1" }]);

      await expect(
        validateInvoice(["invoice-1", "invalid-1", "invalid-2"])
      ).rejects.toThrow(/Invalid invoices ids: invalid-1, invalid-2/);
    });

    it("should handle empty array of invoice IDs", async () => {
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);

      await expect(validateInvoice([])).resolves.not.toThrow();
    });
  });

  // =============================================================================
  // updateInvoiceService Tests
  // =============================================================================
  describe("updateInvoiceService", () => {
    it("should update invoice with provided data", async () => {
      const updatedInvoice = {
        id: "invoice-1",
        status: "PAID",
        paid_at: new Date(),
        updated_at: new Date(),
      };

      mockPrisma.trainingInvoice.update.mockResolvedValue(updatedInvoice);

      const result = await updateInvoiceService({
        id: "invoice-1",
        data: { status: "PAID", paid_at: new Date() } as any,
      });

      expect(result.status).toBe("PAID");
      expect(mockPrisma.trainingInvoice.update).toHaveBeenCalledWith({
        where: { id: "invoice-1" },
        data: expect.objectContaining({ status: "PAID" }),
      });
    });

    it("should update invoice status from DRAFT to SENT", async () => {
      const updatedInvoice = {
        id: "invoice-1",
        status: "SENT",
        sent_at: new Date(),
      };

      mockPrisma.trainingInvoice.update.mockResolvedValue(updatedInvoice);

      const result = await updateInvoiceService({
        id: "invoice-1",
        data: { status: "SENT", sent_at: new Date() } as any,
      });

      expect(result.status).toBe("SENT");
    });

    it("should void an invoice with reason", async () => {
      const updatedInvoice = {
        id: "invoice-1",
        voided_at: new Date(),
        void_reason: "Student cancelled booking",
      };

      mockPrisma.trainingInvoice.update.mockResolvedValue(updatedInvoice);

      const result = await updateInvoiceService({
        id: "invoice-1",
        data: { voided_at: new Date(), void_reason: "Student cancelled booking" } as any,
      });

      expect(result.void_reason).toBe("Student cancelled booking");
      expect(result.voided_at).toBeDefined();
    });
  });

  // =============================================================================
  // createInvoiceService Tests
  // =============================================================================
  describe("createInvoiceService", () => {
    it("should create a new invoice", async () => {
      const newInvoice = {
        id: "new-invoice-1",
        invoice_number_formatted: "RE-2025-00001",
        student_id: "student-1",
        total_amount: new Decimal(119),
        status: "DRAFT",
        created_at: new Date(),
      };

      mockPrisma.trainingInvoice.create.mockResolvedValue(newInvoice);

      const result = await createInvoiceService({
        student_id: "student-1",
        total_amount: new Decimal(119),
        status: "DRAFT",
      } as any);

      expect(result.id).toBe("new-invoice-1");
      expect(result.invoice_number_formatted).toBe("RE-2025-00001");
      expect(mockPrisma.trainingInvoice.create).toHaveBeenCalled();
    });

    it("should create invoice with benefactor instead of student", async () => {
      const newInvoice = {
        id: "new-invoice-2",
        benefactor_id: "benefactor-1",
        student_id: null,
        total_amount: new Decimal(238),
        status: "DRAFT",
      };

      mockPrisma.trainingInvoice.create.mockResolvedValue(newInvoice);

      const result = await createInvoiceService({
        benefactor_id: "benefactor-1",
        total_amount: new Decimal(238),
        status: "DRAFT",
      } as any);

      expect(result.benefactor_id).toBe("benefactor-1");
      expect(result.student_id).toBeNull();
    });
  });

  // =============================================================================
  // deleteInvoicesService Tests
  // =============================================================================
  describe("deleteInvoicesService", () => {
    it("should soft delete single invoice", async () => {
      mockPrisma.trainingInvoice.updateMany.mockResolvedValue({ count: 1 });

      const result = await deleteInvoicesService(["invoice-1"]);

      expect(result).toBe(true);
      expect(mockPrisma.trainingInvoice.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["invoice-1"] } },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should soft delete multiple invoices", async () => {
      mockPrisma.trainingInvoice.updateMany.mockResolvedValue({ count: 3 });

      const result = await deleteInvoicesService(["invoice-1", "invoice-2", "invoice-3"]);

      expect(result).toBe(true);
      expect(mockPrisma.trainingInvoice.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["invoice-1", "invoice-2", "invoice-3"] } },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should handle empty array gracefully", async () => {
      mockPrisma.trainingInvoice.updateMany.mockResolvedValue({ count: 0 });

      const result = await deleteInvoicesService([]);

      expect(result).toBe(true);
      expect(mockPrisma.trainingInvoice.updateMany).toHaveBeenCalledWith({
        where: { id: { in: [] } },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should return true even if no invoices found to delete", async () => {
      mockPrisma.trainingInvoice.updateMany.mockResolvedValue({ count: 0 });

      const result = await deleteInvoicesService(["non-existent"]);

      expect(result).toBe(true);
    });
  });

  // =============================================================================
  // checkInvoiceExist Tests
  // =============================================================================
  describe("checkInvoiceExist", () => {
    it("should return true when invoice exists", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        id: "invoice-1",
      });

      const result = await checkInvoiceExist("invoice-1");

      expect(result).toBe(true);
    });

    it("should return false when invoice does not exist", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      const result = await checkInvoiceExist("non-existent-invoice");

      expect(result).toBe(false);
    });
  });

  // =============================================================================
  // getInvoicePDFService Tests
  // =============================================================================
  describe("getInvoicePDFService", () => {
    beforeEach(() => {
      mockPrisma.trainingInvoice.findUnique.mockReset();
    });

    it("should throw error when invoice ID does not exist", async () => {
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce(null);

      await expect(getInvoicePDFService("non-existent")).rejects.toThrow();
    });

    it("should throw error when invoice has no student or benefactor", async () => {
      // First call for validation
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({
        id: "invoice-orphan",
      });

      // Second call for type check
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({
        invoice_type: "SERVICE",
      });

      // Third call for PDF generation with full data
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({
        id: "invoice-orphan",
        student_id: null,
        benefactor_id: null,
        student: null,
        benefactor: null,
        invoice_line_items: [],
        credit_transactions: [],
      });

      await expect(getInvoicePDFService("invoice-orphan")).rejects.toThrow(
        "Die Rechnung muss entweder einen Studenten oder einen Kostenträger haben."
      );
    });

    it("should generate PDF for invoice with student", async () => {
      const mockInvoice = {
        id: "invoice-with-student",
        invoice_number_formatted: "RE-2025-00001",
        invoice_prefix: "RE",
        invoice_year: 2025,
        invoice_sequence: 1,
        invoice_type: "SERVICE",
        issue_date: new Date(),
        due_date: new Date(),
        student_id: "student-1",
        benefactor_id: null,
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
        voided_at: null,
        paid_at: null,
        student: {
          id: "student-1",
          first_name: "Max",
          last_name: "Mustermann",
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
        },
        benefactor: null,
        invoice_line_items: [
          {
            id: "line-1",
            description: "Fahrstunde",
            quantity: 2,
            unit_price: new Decimal(50),
            tax_rate: new Decimal(0.19),
            line_total: new Decimal(100),
            line_tax: new Decimal(19),
            created_at: new Date(),
          },
        ],
        credit_transactions: [],
      };

      // First call for validation
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({ id: "invoice-with-student" });
      // Second call for type check
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({ invoice_type: "SERVICE" });
      // Third call for PDF generation
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce(mockInvoice);

      const result = await getInvoicePDFService("invoice-with-student");

      expect(result).toBeInstanceOf(Buffer);
      expect(mockPage.setContent).toHaveBeenCalled();
      expect(mockPage.pdf).toHaveBeenCalled();
      expect(mockPage.close).toHaveBeenCalled();
      // Note: Browser is NOT closed because it's a shared singleton
    });

    it("should generate PDF for invoice with benefactor", async () => {
      const mockInvoice = {
        id: "invoice-with-benefactor",
        invoice_number_formatted: "RE-2025-00002",
        invoice_prefix: "RE",
        invoice_year: 2025,
        invoice_sequence: 2,
        invoice_type: "SERVICE",
        issue_date: new Date(),
        due_date: new Date(),
        student_id: null,
        benefactor_id: "benefactor-1",
        status: "DRAFT",
        subtotal: new Decimal(200),
        tax_amount: new Decimal(38),
        total_amount: new Decimal(238),
        balance_due: new Decimal(238),
        amount_paid: new Decimal(0),
        voided_at: null,
        paid_at: null,
        student: null,
        benefactor: {
          id: "benefactor-1",
          name: "ARGE Teststadt",
          address: "Behördenweg 1",
          postcode: "12345",
          city: "Teststadt",
        },
        invoice_line_items: [],
        credit_transactions: [
          {
            id: "tx-1",
            amount: new Decimal(238),
            description: "Ausbildungskosten",
            date: new Date(),
            created_at: new Date(),
          },
        ],
      };

      // First call for validation
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({
        id: "invoice-with-benefactor",
      });
      // Second call for type check
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({ invoice_type: "SERVICE" });
      // Third call for PDF generation
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce(mockInvoice);

      const result = await getInvoicePDFService("invoice-with-benefactor");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should calculate totals from credit transactions when no line items", async () => {
      const mockInvoice = {
        id: "invoice-credit-tx",
        invoice_number_formatted: "RE-2025-00003",
        invoice_prefix: "RE",
        invoice_year: 2025,
        invoice_sequence: 3,
        invoice_type: "SERVICE",
        issue_date: new Date(),
        due_date: new Date(),
        student_id: "student-1",
        benefactor_id: null,
        status: "DRAFT",
        subtotal: null,
        tax_amount: null,
        total_amount: null,
        balance_due: null,
        amount_paid: null,
        voided_at: null,
        paid_at: null,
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
        credit_transactions: [
          {
            id: "tx-1",
            amount: new Decimal(-119),
            description: "Fahrstunde",
            date: new Date(),
            created_at: new Date(),
          },
        ],
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({ id: "invoice-credit-tx" });
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({ invoice_type: "SERVICE" });
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce(mockInvoice);

      const result = await getInvoicePDFService("invoice-credit-tx");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle PAID invoice status", async () => {
      const mockInvoice = {
        id: "invoice-paid",
        invoice_number_formatted: "RE-2025-00004",
        invoice_prefix: "RE",
        invoice_year: 2025,
        invoice_sequence: 4,
        invoice_type: "SERVICE",
        issue_date: new Date("2025-01-01"),
        due_date: new Date("2025-01-15"),
        student_id: "student-1",
        benefactor_id: null,
        status: "PAID",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(0),
        amount_paid: new Decimal(119),
        voided_at: null,
        paid_at: new Date("2025-01-10"),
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

      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({ id: "invoice-paid" });
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({ invoice_type: "SERVICE" });
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce(mockInvoice);

      const result = await getInvoicePDFService("invoice-paid");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle OVERDUE invoice status", async () => {
      const pastDueDate = new Date();
      pastDueDate.setDate(pastDueDate.getDate() - 10);

      const mockInvoice = {
        id: "invoice-overdue",
        invoice_number_formatted: "RE-2025-00005",
        invoice_prefix: "RE",
        invoice_year: 2025,
        invoice_sequence: 5,
        invoice_type: "SERVICE",
        issue_date: new Date("2024-12-01"),
        due_date: pastDueDate,
        student_id: "student-1",
        benefactor_id: null,
        status: "OVERDUE",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
        voided_at: null,
        paid_at: null,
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

      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({ id: "invoice-overdue" });
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({ invoice_type: "SERVICE" });
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce(mockInvoice);

      const result = await getInvoicePDFService("invoice-overdue");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle voided invoice", async () => {
      const mockInvoice = {
        id: "invoice-voided",
        invoice_number_formatted: "RE-2025-00006",
        invoice_prefix: "RE",
        invoice_year: 2025,
        invoice_sequence: 6,
        invoice_type: "SERVICE",
        issue_date: new Date(),
        due_date: new Date(),
        student_id: "student-1",
        benefactor_id: null,
        status: "VOIDED",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(0),
        amount_paid: new Decimal(0),
        voided_at: new Date(),
        void_reason: "Student cancelled",
        paid_at: null,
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

      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({ id: "invoice-voided" });
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({ invoice_type: "SERVICE" });
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce(mockInvoice);

      const result = await getInvoicePDFService("invoice-voided");

      expect(result).toBeInstanceOf(Buffer);
    });

    it("should handle different invoice types", async () => {
      // Note: RECEIPT and CREDIT_NOTE are handled by separate PDF services
      // and are tested separately
      const invoiceTypes = ["REGISTRATION", "ADVANCE_PAYMENT", "SERVICE", "STATEMENT"];

      for (const type of invoiceTypes) {
        mockPrisma.trainingInvoice.findUnique.mockReset();
        mockPage.setContent.mockClear();
        mockPage.pdf.mockClear();

        const mockInvoice = {
          id: `invoice-${type.toLowerCase()}`,
          invoice_number_formatted: `RE-2025-00001`,
          invoice_prefix: "RE",
          invoice_year: 2025,
          invoice_sequence: 1,
          invoice_type: type,
          issue_date: new Date(),
          due_date: new Date(),
          student_id: "student-1",
          benefactor_id: null,
          status: "DRAFT",
          subtotal: new Decimal(100),
          tax_amount: new Decimal(19),
          total_amount: new Decimal(119),
          balance_due: new Decimal(119),
          amount_paid: new Decimal(0),
          voided_at: null,
          paid_at: null,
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

        // First call for validation
        mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({
          id: `invoice-${type.toLowerCase()}`,
        });
        // Second call for type check
        mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({
          invoice_type: type,
        });
        // Third call for PDF generation
        mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce(mockInvoice);

        const result = await getInvoicePDFService(`invoice-${type.toLowerCase()}`);

        expect(result).toBeInstanceOf(Buffer);
      }
    });

    it("should use branch info when available", async () => {
      const mockInvoice = {
        id: "invoice-branch",
        invoice_number_formatted: "RE-2025-00001",
        invoice_prefix: "RE",
        invoice_year: 2025,
        invoice_sequence: 1,
        invoice_type: "SERVICE",
        issue_date: new Date(),
        due_date: new Date(),
        student_id: "student-1",
        benefactor_id: null,
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
        voided_at: null,
        paid_at: null,
        student: {
          id: "student-1",
          first_name: "Max",
          last_name: "Mustermann",
          address: "Studentenweg 1",
          postcode: "12345",
          city: "Teststadt",
          branch: {
            id: "branch-1",
            name: "Filiale Ost",
            address: "Oststraße 5",
            postcode: "54321",
            city: "Oststadt",
            phone: "0987654321",
            email: "ost@test.de",
          },
          classes: [{ name: "B" }],
        },
        benefactor: null,
        invoice_line_items: [],
        credit_transactions: [],
      };

      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({ id: "invoice-branch" });
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce({ invoice_type: "SERVICE" });
      mockPrisma.trainingInvoice.findUnique.mockResolvedValueOnce(mockInvoice);

      const result = await getInvoicePDFService("invoice-branch");

      expect(result).toBeInstanceOf(Buffer);
      expect(mockPage.setContent).toHaveBeenCalled();
    });
  });
});
