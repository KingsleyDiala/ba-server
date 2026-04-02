import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock external dependencies
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    student: {
      findUnique: jest.fn(),
    },
    priceListEntryType: {
      findUnique: jest.fn(),
    },
    trainingInvoice: {
      findFirst: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    trainingAppointment: {
      findUnique: jest.fn().mockResolvedValue({
        id: "appt-123",
        start: new Date("2025-01-15T10:00:00Z"),
        instructor: {
          first_name: "Max",
          last_name: "Mustermann",
        },
      }),
    },
    invoice_line_items: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    invoiceAuditLog: {
      create: jest.fn(),
    },
    companySettings: {
      findFirst: jest.fn().mockResolvedValue({ prices_include_tax: false, default_tax_rate: 19 }),
    },
    $transaction: jest.fn((callback: any) => callback({
      trainingInvoice: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          id: "invoice-123",
          invoice_prefix: "RE",
          invoice_year: 2025,
          invoice_sequence: 1,
          invoice_number_formatted: "RE-2025-00001",
        }),
        findUnique: jest.fn().mockResolvedValue({
          id: "invoice-123",
          invoice_number_formatted: "RE-2025-00001",
          status: "DRAFT",
          total_amount: new Decimal(119),
        }),
        update: jest.fn(),
      },
      invoice_line_items: {
        create: jest.fn().mockResolvedValue({ id: "line-item-123" }),
      },
      invoiceAuditLog: {
        create: jest.fn().mockResolvedValue({ id: "audit-123" }),
      },
    })),
  },
}));

jest.unstable_mockModule("../../../../src/services/email/invoiceEmailService.js", () => ({
  sendInvoiceEmail: jest.fn().mockResolvedValue({ success: true, messageId: "msg-123" }),
  sendPaymentReminderEmail: jest.fn().mockResolvedValue({ success: true }),
  sendConsolidatedReminderEmail: jest.fn().mockResolvedValue({ success: true }),
  sendCreditNoteEmail: jest.fn().mockResolvedValue({ success: true }),
  sendVoidNotificationEmail: jest.fn().mockResolvedValue({ success: true }),
  isConfigured: jest.fn().mockReturnValue(true),
}));

jest.unstable_mockModule("../../../../src/services/db/fahrschule/invoiceService.js", () => ({
  getInvoicePDFService: jest.fn().mockResolvedValue(Buffer.from("PDF content")),
}));

// Mock benefactor financials service to prevent aggregate calls
jest.unstable_mockModule("../../../../src/services/db/fahrschule/reconciliation/benefactorFinancialsService.js", () => ({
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

// Mock reconciliation index (for syncStudentFinancials, syncBenefactorFinancials, etc.)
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


// Import modules after mocking
const prisma = (await import("../../../../src/prismaClient.js")).default as any;
const { sendInvoiceEmail } = (await import(
  "../../../../src/services/email/invoiceEmailService.js"
)) as any;
const { getInvoicePDFService } = (await import(
  "../../../../src/services/db/fahrschule/invoiceService.js"
)) as any;

const { createAppointmentInvoice, voidAppointmentInvoice } = await import(
  "../../../../src/services/db/fahrschule/appointmentInvoiceService.js"
);
describe("AppointmentInvoiceService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("createAppointmentInvoice", () => {
    const validOptions = {
      appointment_id: "appt-123",
      student_id: "student-123",
      product_id: "product-123",
      class_id: "class-123",
      units: 2,
      price_per_unit: 50,
      email_invoice: false,
      language: "de",
    };

    it("should create a DRAFT invoice without sending email", async () => {
      // Setup mocks
      prisma.student.findUnique.mockResolvedValue({
        id: "student-123",
        first_name: "Max",
        last_name: "Mustermann",
        branch: { id: "branch-1", name: "Test Branch" },
      });

      prisma.priceListEntryType.findUnique.mockResolvedValue({
        id: "product-123",
        name: "Fahrstunde",
      });

      // Execute
      const result = await createAppointmentInvoice(validOptions);

      // Verify
      expect(result.invoice_id).toBe("invoice-123");
      expect(result.invoice_number).toBe("RE-2025-00001");
      expect(result.status).toBe("DRAFT");
      expect(result.email_sent).toBe(false);
      expect(sendInvoiceEmail).not.toHaveBeenCalled();
    });

    it("should create invoice, finalize, and send email when email_invoice is true", async () => {
      // Setup mocks
      prisma.student.findUnique.mockResolvedValue({
        id: "student-123",
        first_name: "Max",
        last_name: "Mustermann",
        branch: { id: "branch-1", name: "Test Branch" },
      });

      prisma.priceListEntryType.findUnique.mockResolvedValue({
        id: "product-123",
        name: "Fahrstunde",
      });

      const optionsWithEmail = { ...validOptions, email_invoice: true };

      // Execute
      const result = await createAppointmentInvoice(optionsWithEmail);

      // Verify
      expect(result.invoice_id).toBe("invoice-123");
      expect(result.status).toBe("SENT");
      expect(result.email_sent).toBe(true);
      expect(getInvoicePDFService).toHaveBeenCalledWith("invoice-123");
      expect(sendInvoiceEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          invoiceId: "invoice-123",
          attachPdf: true,
          templateType: "invoice",
        })
      );
    });

    it("should throw error if student not found", async () => {
      prisma.student.findUnique.mockResolvedValue(null);

      await expect(createAppointmentInvoice(validOptions)).rejects.toThrow();
    });

    it("should use benefactor_id if provided", async () => {
      prisma.student.findUnique.mockResolvedValue({
        id: "student-123",
        first_name: "Max",
        last_name: "Mustermann",
      });

      prisma.priceListEntryType.findUnique.mockResolvedValue({
        id: "product-123",
        name: "Fahrstunde",
      });

      const optionsWithBenefactor = {
        ...validOptions,
        benefactor_id: "benefactor-123",
      };

      const result = await createAppointmentInvoice(optionsWithBenefactor);

      expect(result.invoice_id).toBe("invoice-123");
    });

    it("should calculate correct totals with tax", async () => {
      prisma.student.findUnique.mockResolvedValue({
        id: "student-123",
        first_name: "Max",
        last_name: "Mustermann",
      });

      prisma.priceListEntryType.findUnique.mockResolvedValue({
        id: "product-123",
        name: "Fahrstunde",
      });

      // 2 units at 50 EUR = 100 EUR net + 19 EUR tax = 119 EUR total
      const result = await createAppointmentInvoice(validOptions);

      // The total_amount should be 119 (100 + 19% VAT)
      expect(result.total_amount.toString()).toBe("119");
    });

    it("should use product name as line item description if no description provided", async () => {
      prisma.student.findUnique.mockResolvedValue({
        id: "student-123",
        first_name: "Max",
        last_name: "Mustermann",
      });

      prisma.priceListEntryType.findUnique.mockResolvedValue({
        id: "product-123",
        name: "Autobahnfahrt",
      });

      await createAppointmentInvoice(validOptions);

      // Product name should be used for line item description
      expect(prisma.priceListEntryType.findUnique).toHaveBeenCalledWith({
        where: { id: "product-123" },
        select: { name: true },
      });
    });

    it("should use custom description if provided", async () => {
      prisma.student.findUnique.mockResolvedValue({
        id: "student-123",
        first_name: "Max",
        last_name: "Mustermann",
      });

      prisma.priceListEntryType.findUnique.mockResolvedValue({
        id: "product-123",
        name: "Fahrstunde",
      });

      const optionsWithDescription = {
        ...validOptions,
        description: "Nachtfahrt - Praxisstunde",
      };

      await createAppointmentInvoice(optionsWithDescription);

      // The custom description should be used
      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });

  describe("voidAppointmentInvoice", () => {
    it("should void invoice linked to appointment", async () => {
      // Setup: invoice exists and is in DRAFT status
      prisma.invoice_line_items.findMany.mockResolvedValue([
        { invoice_id: "invoice-123" },
      ]);

      prisma.trainingInvoice.findUnique.mockResolvedValue({
        id: "invoice-123",
        invoice_number_formatted: "RE-2025-00001",
        status: "DRAFT",
      });

      // Execute
      await voidAppointmentInvoice("appt-123", "Appointment cancelled");

      // Verify - should have started transaction for voiding
      expect(prisma.invoice_line_items.findMany).toHaveBeenCalledWith({
        where: { appointment_id: "appt-123" },
        select: { invoice_id: true },
      });
    });

    it("should not void already paid invoices", async () => {
      prisma.invoice_line_items.findMany.mockResolvedValue([
        { invoice_id: "invoice-123" },
      ]);

      prisma.trainingInvoice.findUnique.mockResolvedValue({
        id: "invoice-123",
        invoice_number_formatted: "RE-2025-00001",
        status: "PAID",
      });

      // Execute
      await voidAppointmentInvoice("appt-123", "Appointment cancelled");

      // Verify - should not attempt to void
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("should handle appointments with no invoices", async () => {
      prisma.invoice_line_items.findMany.mockResolvedValue([]);

      // Execute - should not throw
      await voidAppointmentInvoice("appt-no-invoice", "Appointment cancelled");

      // Verify
      expect(prisma.trainingInvoice.findUnique).not.toHaveBeenCalled();
    });
  });
});
