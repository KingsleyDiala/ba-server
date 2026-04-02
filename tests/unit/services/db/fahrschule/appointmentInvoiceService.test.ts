/**
 * Appointment Invoice Service Unit Tests
 *
 * Tests automatic invoice generation when appointments are booked:
 * - createAppointmentInvoice - Create invoice with line items
 * - voidAppointmentInvoice - Void invoice when appointment cancelled
 * - Invoice number generation
 * - Email sending integration
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock Prisma client
const mockPrisma = {
  student: {
    findUnique: jest.fn(),
  },
  priceListEntryType: {
    findUnique: jest.fn(),
  },
  trainingAppointment: {
    findUnique: jest.fn(),
  },
  trainingInvoice: {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  invoice_line_items: {
    findMany: jest.fn(),
    create: jest.fn(),
  },
  invoiceAuditLog: {
    create: jest.fn(),
  },
  companySettings: {
    findFirst: jest.fn().mockResolvedValue({ prices_include_tax: false, default_tax_rate: 19 }),
  },
  $transaction: jest.fn(),
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));


// Mock invoice email service
const mockSendInvoiceEmail = jest.fn();
const mockSendPaymentReminderEmail = jest.fn();
const mockSendConsolidatedReminderEmail = jest.fn();
const mockSendCreditNoteEmail = jest.fn();
const mockSendVoidNotificationEmail = jest.fn();
const mockIsConfigured = jest.fn().mockReturnValue(true);
jest.unstable_mockModule("../../../../../src/services/email/invoiceEmailService.js", () => ({
  sendInvoiceEmail: mockSendInvoiceEmail,
  sendPaymentReminderEmail: mockSendPaymentReminderEmail,
  sendConsolidatedReminderEmail: mockSendConsolidatedReminderEmail,
  sendCreditNoteEmail: mockSendCreditNoteEmail,
  sendVoidNotificationEmail: mockSendVoidNotificationEmail,
  isConfigured: mockIsConfigured,
}));

// Mock invoice PDF service
const mockGetInvoicePDFService = jest.fn();
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/invoiceService.js", () => ({
  getInvoicePDFService: mockGetInvoicePDFService,
}));

// Mock benefactor financials service to prevent aggregate calls
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/reconciliation/benefactorFinancialsService.js", () => ({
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
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/reconciliation/index.js", () => ({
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

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => {
  const messages = {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
    },
  };
  return {
    serviceMessages: messages,
    createServiceMessages: () => messages,
  };
});

// Mock uuid
jest.unstable_mockModule("uuid", () => ({
  v4: jest.fn(() => "mock-uuid-123"),
}));

describe("AppointmentInvoiceService", () => {
  let appointmentInvoiceService: any;

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@example.com",
    branch: {
      id: "branch-1",
      name: "Main Branch",
    },
  };

  const mockProduct = {
    id: "product-1",
    name: "Fahrstunde B",
  };

  const mockAppointment = {
    start: new Date("2024-01-15T10:00:00"),
    end: new Date("2024-01-15T11:30:00"),
    instructor: {
      first_name: "Hans",
      last_name: "Schmidt",
    },
  };

  const baseInvoiceOptions = {
    appointment_id: "appt-123",
    student_id: "student-1",
    product_id: "product-1",
    class_id: "class-B",
    units: 2,
    price_per_unit: new Decimal(50),
    email_invoice: false,
    language: "de",
    billing_timing: "IMMEDIATE" as const,
    lesson_date: new Date("2024-01-15"),
  };

  beforeAll(async () => {
    appointmentInvoiceService = await import(
      "../../../../../src/services/db/fahrschule/appointmentInvoiceService.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Tax config mock — prices are NET (tax added on top)
    mockPrisma.companySettings.findFirst.mockResolvedValue({ prices_include_tax: false, default_tax_rate: 19 });

    // Default mocks
    mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
    mockPrisma.priceListEntryType.findUnique.mockResolvedValue(mockProduct);
    mockPrisma.trainingAppointment.findUnique.mockResolvedValue(mockAppointment);
    mockSendInvoiceEmail.mockResolvedValue({ success: true });
    mockGetInvoicePDFService.mockResolvedValue(Buffer.from("mock-pdf"));
  });

  describe("createAppointmentInvoice", () => {
    it("should create invoice with correct totals for immediate billing", async () => {
      const mockCreatedInvoice = {
        id: "invoice-1",
        invoice_number: 1,
        invoice_number_formatted: "VZ-2024-00001",
        invoice_type: "ADVANCE_PAYMENT",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      const result = await appointmentInvoiceService.createAppointmentInvoice(baseInvoiceOptions);

      expect(result.invoice_id).toBe("invoice-1");
      expect(result.status).toBe("DRAFT");
      expect(result.email_sent).toBe(false);
      expect(result.total_amount.toNumber()).toBe(119); // 100 + 19 tax
    });

    it("should create SERVICE invoice for ON_COMPLETION billing", async () => {
      const options = {
        ...baseInvoiceOptions,
        billing_timing: "ON_COMPLETION" as const,
        completed_date: new Date("2024-01-15"),
      };

      const mockCreatedInvoice = {
        id: "invoice-2",
        invoice_number: 1,
        invoice_number_formatted: "RE-2024-00001",
        invoice_type: "SERVICE",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      const result = await appointmentInvoiceService.createAppointmentInvoice(options);

      expect(result.invoice_id).toBe("invoice-2");
    });

    it("should throw NotFoundError when student does not exist", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(
        appointmentInvoiceService.createAppointmentInvoice(baseInvoiceOptions)
      ).rejects.toThrow(/not found/i);
    });

    it("should create invoice with benefactor when provided", async () => {
      const optionsWithBenefactor = {
        ...baseInvoiceOptions,
        benefactor_id: "benefactor-1",
      };

      const mockCreatedInvoice = {
        id: "invoice-3",
        invoice_number: 1,
        invoice_number_formatted: "VZ-2024-00001",
        student_id: "student-1",
        benefactor_id: "benefactor-1",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      let capturedCreateData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockImplementation(args => {
              capturedCreateData = args.data;
              return mockCreatedInvoice;
            }),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.createAppointmentInvoice(optionsWithBenefactor);

      expect(capturedCreateData.benefactor).toBeDefined();
      expect(capturedCreateData.benefactor.connect.id).toBe("benefactor-1");
    });

    it("should finalize and send email when email_invoice is true", async () => {
      const options = {
        ...baseInvoiceOptions,
        email_invoice: true,
      };

      const mockCreatedInvoice = {
        id: "invoice-4",
        invoice_number: 1,
        invoice_number_formatted: "VZ-2024-00001",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
            update: jest.fn().mockResolvedValue({ ...mockCreatedInvoice, status: "SENT" }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      const result = await appointmentInvoiceService.createAppointmentInvoice(options);

      expect(result.status).toBe("SENT");
      expect(result.email_sent).toBe(true);
      expect(mockGetInvoicePDFService).toHaveBeenCalledWith("invoice-4");
      expect(mockSendInvoiceEmail).toHaveBeenCalled();
    });

    it("should handle email sending failure gracefully", async () => {
      const options = {
        ...baseInvoiceOptions,
        email_invoice: true,
      };

      const mockCreatedInvoice = {
        id: "invoice-5",
        invoice_number: 1,
        invoice_number_formatted: "VZ-2024-00001",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
            update: jest.fn().mockResolvedValue({ ...mockCreatedInvoice, status: "SENT" }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      mockSendInvoiceEmail.mockResolvedValue({ success: false, error: "SMTP error" });

      const result = await appointmentInvoiceService.createAppointmentInvoice(options);

      // Invoice should still be created and finalized
      expect(result.invoice_id).toBe("invoice-5");
      expect(result.status).toBe("SENT");
      expect(result.email_sent).toBe(false);
    });

    it("should use custom description when provided", async () => {
      const options = {
        ...baseInvoiceOptions,
        description: "Custom lesson description",
      };

      const mockCreatedInvoice = {
        id: "invoice-6",
        invoice_number: 1,
        invoice_number_formatted: "VZ-2024-00001",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      let capturedLineItemData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockImplementation(args => {
              capturedLineItemData = args.data;
              return {};
            }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.createAppointmentInvoice(options);

      expect(capturedLineItemData.description).toBe("Custom lesson description");
    });

    it("should calculate correct totals for different unit prices", async () => {
      const options = {
        ...baseInvoiceOptions,
        units: 3,
        price_per_unit: 75, // 3 x 75 = 225 + 19% tax = 267.75
      };

      const mockCreatedInvoice = {
        id: "invoice-7",
        invoice_number: 1,
        invoice_number_formatted: "VZ-2024-00001",
        status: "DRAFT",
        subtotal: new Decimal(225),
        tax_amount: new Decimal(42.75),
        total_amount: new Decimal(267.75),
        balance_due: new Decimal(267.75),
        amount_paid: new Decimal(0),
      };

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      const result = await appointmentInvoiceService.createAppointmentInvoice(options);

      expect(result.total_amount.toNumber()).toBe(267.75);
    });

    it("should include audit context in audit log", async () => {
      const options = {
        ...baseInvoiceOptions,
        audit_context: {
          userId: "admin-user",
          ipAddress: "192.168.1.1",
          userAgent: "Mozilla/5.0",
        },
      };

      const mockCreatedInvoice = {
        id: "invoice-8",
        invoice_number: 1,
        invoice_number_formatted: "VZ-2024-00001",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      let capturedAuditData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockImplementation(args => {
              capturedAuditData = args.data;
              return {};
            }),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.createAppointmentInvoice(options);

      expect(capturedAuditData.performed_by).toBe("admin-user");
      expect(capturedAuditData.ip_address).toBe("192.168.1.1");
      expect(capturedAuditData.user_agent).toBe("Mozilla/5.0");
    });

    it("should handle PDF generation error gracefully", async () => {
      const options = {
        ...baseInvoiceOptions,
        email_invoice: true,
      };

      const mockCreatedInvoice = {
        id: "invoice-9",
        invoice_number: 1,
        invoice_number_formatted: "VZ-2024-00001",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
            update: jest.fn().mockResolvedValue({ ...mockCreatedInvoice, status: "SENT" }),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      mockGetInvoicePDFService.mockRejectedValue(new Error("PDF generation failed"));

      // Should not throw - invoice creation should succeed
      const result = await appointmentInvoiceService.createAppointmentInvoice(options);

      expect(result.invoice_id).toBe("invoice-9");
      // Note: The service finalizes to SENT before PDF generation
      // If PDF fails, the invoice is already SENT but email is not sent
      expect(result.email_sent).toBe(false);
    });
  });

  describe("voidAppointmentInvoice", () => {
    it("should void invoice linked to appointment", async () => {
      const mockLineItems = [{ invoice_id: "invoice-1" }];
      const mockInvoice = {
        id: "invoice-1",
        invoice_number_formatted: "VZ-2024-00001",
        status: "DRAFT",
      };

      mockPrisma.invoice_line_items.findMany.mockResolvedValue(mockLineItems);
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);

      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            update: jest.fn().mockResolvedValue({ ...mockInvoice, status: "VOID" }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.voidAppointmentInvoice("appt-123", "Appointment cancelled");

      expect(mockPrisma.invoice_line_items.findMany).toHaveBeenCalledWith({
        where: { appointment_id: "appt-123" },
        select: { invoice_id: true },
      });
    });

    it("should skip already voided invoices", async () => {
      const mockLineItems = [{ invoice_id: "invoice-1" }];
      const mockInvoice = {
        id: "invoice-1",
        invoice_number_formatted: "VZ-2024-00001",
        status: "VOID",
      };

      mockPrisma.invoice_line_items.findMany.mockResolvedValue(mockLineItems);
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);

      await appointmentInvoiceService.voidAppointmentInvoice("appt-123", "Appointment cancelled");

      // $transaction should not be called for VOID invoices
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it("should skip already paid invoices", async () => {
      const mockLineItems = [{ invoice_id: "invoice-1" }];
      const mockInvoice = {
        id: "invoice-1",
        invoice_number_formatted: "VZ-2024-00001",
        status: "PAID",
      };

      mockPrisma.invoice_line_items.findMany.mockResolvedValue(mockLineItems);
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);

      await appointmentInvoiceService.voidAppointmentInvoice("appt-123", "Appointment cancelled");

      // $transaction should not be called for PAID invoices
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it("should handle no invoices found gracefully", async () => {
      mockPrisma.invoice_line_items.findMany.mockResolvedValue([]);

      // Should not throw
      await appointmentInvoiceService.voidAppointmentInvoice("appt-123", "Appointment cancelled");

      expect(mockPrisma.trainingInvoice.findUnique).not.toHaveBeenCalled();
    });

    it("should void multiple invoices linked to same appointment", async () => {
      const mockLineItems = [{ invoice_id: "invoice-1" }, { invoice_id: "invoice-2" }];

      mockPrisma.invoice_line_items.findMany.mockResolvedValue(mockLineItems);

      mockPrisma.trainingInvoice.findUnique
        .mockResolvedValueOnce({
          id: "invoice-1",
          invoice_number_formatted: "VZ-2024-00001",
          status: "DRAFT",
        })
        .mockResolvedValueOnce({
          id: "invoice-2",
          invoice_number_formatted: "VZ-2024-00002",
          status: "SENT",
        });

      let transactionCount = 0;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        transactionCount++;
        const tx = {
          trainingInvoice: {
            update: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.voidAppointmentInvoice("appt-123", "Appointment cancelled");

      expect(transactionCount).toBe(2);
    });

    it("should include audit context when provided", async () => {
      const mockLineItems = [{ invoice_id: "invoice-1" }];
      const mockInvoice = {
        id: "invoice-1",
        invoice_number_formatted: "VZ-2024-00001",
        status: "DRAFT",
      };

      mockPrisma.invoice_line_items.findMany.mockResolvedValue(mockLineItems);
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);

      let capturedAuditData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            update: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockImplementation(args => {
              capturedAuditData = args.data;
              return {};
            }),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.voidAppointmentInvoice(
        "appt-123",
        "Appointment cancelled",
        { userId: "admin-user", ipAddress: "192.168.1.1" }
      );

      expect(capturedAuditData.performed_by).toBe("admin-user");
      expect(capturedAuditData.ip_address).toBe("192.168.1.1");
    });

    it("should record void reason in audit log", async () => {
      const mockLineItems = [{ invoice_id: "invoice-1" }];
      const mockInvoice = {
        id: "invoice-1",
        invoice_number_formatted: "VZ-2024-00001",
        status: "SENT", // Use SENT status to test voided action (DRAFT would use DELETED action)
      };

      mockPrisma.invoice_line_items.findMany.mockResolvedValue(mockLineItems);
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);

      let capturedAuditData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            update: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockImplementation(args => {
              capturedAuditData = args.data;
              return {};
            }),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.voidAppointmentInvoice(
        "appt-123",
        "Student requested cancellation"
      );

      expect(capturedAuditData.action).toBe("VOIDED");
      expect(capturedAuditData.field_changes.void_reason.new).toBe(
        "Student requested cancellation"
      );
    });

    it("should deduplicate invoice IDs from multiple line items", async () => {
      // Same invoice referenced by multiple line items
      const mockLineItems = [
        { invoice_id: "invoice-1" },
        { invoice_id: "invoice-1" },
        { invoice_id: "invoice-1" },
      ];

      mockPrisma.invoice_line_items.findMany.mockResolvedValue(mockLineItems);
      mockPrisma.trainingInvoice.findUnique.mockResolvedValue({
        id: "invoice-1",
        invoice_number_formatted: "VZ-2024-00001",
        status: "DRAFT",
      });

      let transactionCount = 0;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        transactionCount++;
        const tx = {
          trainingInvoice: {
            update: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.voidAppointmentInvoice("appt-123", "Cancelled");

      // Should only process once despite multiple line items
      expect(transactionCount).toBe(1);
    });
  });

  describe("Invoice Number Generation", () => {
    it("should generate correct prefix for ADVANCE_PAYMENT", async () => {
      const mockCreatedInvoice = {
        id: "invoice-1",
        invoice_number: 1,
        invoice_number_formatted: "VZ-2024-00001",
        invoice_prefix: "VZ",
        invoice_type: "ADVANCE_PAYMENT",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      let capturedCreateData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockImplementation(args => {
              capturedCreateData = args.data;
              return mockCreatedInvoice;
            }),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.createAppointmentInvoice(baseInvoiceOptions);

      expect(capturedCreateData.invoice_prefix).toBe("VZ");
      expect(capturedCreateData.invoice_type).toBe("ADVANCE_PAYMENT");
    });

    it("should generate correct prefix for SERVICE invoice", async () => {
      const options = {
        ...baseInvoiceOptions,
        billing_timing: "ON_COMPLETION" as const,
      };

      const mockCreatedInvoice = {
        id: "invoice-1",
        invoice_number: 1,
        invoice_number_formatted: "RE-2024-00001",
        invoice_prefix: "RE",
        invoice_type: "SERVICE",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      let capturedCreateData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockImplementation(args => {
              capturedCreateData = args.data;
              return mockCreatedInvoice;
            }),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.createAppointmentInvoice(options);

      expect(capturedCreateData.invoice_prefix).toBe("RE");
      expect(capturedCreateData.invoice_type).toBe("SERVICE");
    });

    it("should increment sequence number for same prefix and year", async () => {
      // First invoice exists with sequence 5
      const mockLastInvoice = { invoice_sequence: 5 };

      const mockCreatedInvoice = {
        id: "invoice-1",
        invoice_number: 6,
        invoice_number_formatted: "VZ-2024-00006",
        invoice_prefix: "VZ",
        invoice_sequence: 6,
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      let capturedCreateData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(mockLastInvoice),
            create: jest.fn().mockImplementation(args => {
              capturedCreateData = args.data;
              return mockCreatedInvoice;
            }),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockResolvedValue({}),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.createAppointmentInvoice(baseInvoiceOptions);

      expect(capturedCreateData.invoice_sequence).toBe(6);
      // Year is determined at runtime, so just check the format
      expect(capturedCreateData.invoice_number_formatted).toMatch(/^VZ-\d{4}-00006$/);
    });
  });

  describe("Line Item Description Generation", () => {
    it("should include lesson date for IMMEDIATE billing", async () => {
      const options = {
        ...baseInvoiceOptions,
        lesson_date: new Date("2024-03-15"),
      };

      const mockCreatedInvoice = {
        id: "invoice-1",
        invoice_number: 1,
        invoice_number_formatted: "VZ-2024-00001",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      let capturedLineItemData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockImplementation(args => {
              capturedLineItemData = args.data;
              return {};
            }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.createAppointmentInvoice(options);

      expect(capturedLineItemData.description).toContain("Vorauszahlung");
      expect(capturedLineItemData.description).toContain("15.03.2024");
    });

    it("should include completed date for ON_COMPLETION billing", async () => {
      const options = {
        ...baseInvoiceOptions,
        billing_timing: "ON_COMPLETION" as const,
        completed_date: new Date("2024-03-15"),
      };

      const mockCreatedInvoice = {
        id: "invoice-1",
        invoice_number: 1,
        invoice_number_formatted: "RE-2024-00001",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      let capturedLineItemData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockImplementation(args => {
              capturedLineItemData = args.data;
              return {};
            }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.createAppointmentInvoice(options);

      expect(capturedLineItemData.description).toContain("erbracht am");
      expect(capturedLineItemData.description).toContain("15.03.2024");
    });

    it("should use product name when no date provided", async () => {
      const options = {
        ...baseInvoiceOptions,
        lesson_date: undefined,
      };

      const mockCreatedInvoice = {
        id: "invoice-1",
        invoice_number: 1,
        invoice_number_formatted: "VZ-2024-00001",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      let capturedLineItemData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockImplementation(args => {
              capturedLineItemData = args.data;
              return {};
            }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.createAppointmentInvoice(options);

      expect(capturedLineItemData.description).toBe("Fahrstunde B");
    });

    it("should use fallback description when product not found", async () => {
      mockPrisma.priceListEntryType.findUnique.mockResolvedValue(null);

      const options = {
        ...baseInvoiceOptions,
        lesson_date: undefined,
      };

      const mockCreatedInvoice = {
        id: "invoice-1",
        invoice_number: 1,
        invoice_number_formatted: "VZ-2024-00001",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      let capturedLineItemData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockImplementation(args => {
              capturedLineItemData = args.data;
              return {};
            }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.createAppointmentInvoice(options);

      expect(capturedLineItemData.description).toBe("Fahrstunde");
    });

    it("should include student name in description for benefactor invoices", async () => {
      const options = {
        ...baseInvoiceOptions,
        benefactor_id: "benefactor-1",
        lesson_date: new Date("2024-03-15"),
      };

      const mockCreatedInvoice = {
        id: "invoice-1",
        invoice_number: 1,
        invoice_number_formatted: "VZ-2024-00001",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      let capturedLineItemData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockImplementation(args => {
              capturedLineItemData = args.data;
              return {};
            }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.createAppointmentInvoice(options);

      // Should include student name "Max Mustermann"
      expect(capturedLineItemData.description).toContain("Max Mustermann");
      expect(capturedLineItemData.description).toContain("Vorauszahlung");
    });

    it("should include appointment time in description when available", async () => {
      const options = {
        ...baseInvoiceOptions,
        lesson_date: new Date("2024-03-15"),
      };

      const mockCreatedInvoice = {
        id: "invoice-1",
        invoice_number: 1,
        invoice_number_formatted: "VZ-2024-00001",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      let capturedLineItemData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockImplementation(args => {
              capturedLineItemData = args.data;
              return {};
            }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.createAppointmentInvoice(options);

      // Should include time "10:00 Uhr" from the mock appointment
      expect(capturedLineItemData.description).toContain("Uhr");
    });

    it("should include instructor name in description for benefactor invoices", async () => {
      const options = {
        ...baseInvoiceOptions,
        benefactor_id: "benefactor-1",
        lesson_date: new Date("2024-03-15"),
      };

      const mockCreatedInvoice = {
        id: "invoice-1",
        invoice_number: 1,
        invoice_number_formatted: "VZ-2024-00001",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      let capturedLineItemData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockImplementation(args => {
              capturedLineItemData = args.data;
              return {};
            }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.createAppointmentInvoice(options);

      // Should include instructor name "Hans Schmidt" for benefactor invoices
      expect(capturedLineItemData.description).toContain("Fahrlehrer");
      expect(capturedLineItemData.description).toContain("Hans Schmidt");
    });

    it("should NOT include student name in description for direct student invoices", async () => {
      const options = {
        ...baseInvoiceOptions,
        benefactor_id: undefined, // No benefactor
        lesson_date: new Date("2024-03-15"),
      };

      const mockCreatedInvoice = {
        id: "invoice-1",
        invoice_number: 1,
        invoice_number_formatted: "VZ-2024-00001",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      let capturedLineItemData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockImplementation(args => {
              capturedLineItemData = args.data;
              return {};
            }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.createAppointmentInvoice(options);

      // Should NOT include student name for direct student invoices
      expect(capturedLineItemData.description).not.toContain("Max Mustermann");
      // Should NOT include "Fahrlehrer" for direct student invoices
      expect(capturedLineItemData.description).not.toContain("Fahrlehrer");
    });

    it("should handle missing appointment gracefully", async () => {
      mockPrisma.trainingAppointment.findUnique.mockResolvedValue(null);

      const options = {
        ...baseInvoiceOptions,
        benefactor_id: "benefactor-1",
        lesson_date: new Date("2024-03-15"),
      };

      const mockCreatedInvoice = {
        id: "invoice-1",
        invoice_number: 1,
        invoice_number_formatted: "VZ-2024-00001",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      let capturedLineItemData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockImplementation(args => {
              capturedLineItemData = args.data;
              return {};
            }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.createAppointmentInvoice(options);

      // Should still work without appointment details
      expect(capturedLineItemData.description).toContain("Vorauszahlung");
      // Should still include student name for benefactor
      expect(capturedLineItemData.description).toContain("Max Mustermann");
      // Should NOT include time or instructor (no appointment)
      expect(capturedLineItemData.description).not.toContain("Uhr");
      expect(capturedLineItemData.description).not.toContain("Fahrlehrer");
    });

    it("should include full details for benefactor ON_COMPLETION invoice", async () => {
      const options = {
        ...baseInvoiceOptions,
        benefactor_id: "benefactor-1",
        billing_timing: "ON_COMPLETION" as const,
        completed_date: new Date("2024-03-15"),
      };

      const mockCreatedInvoice = {
        id: "invoice-1",
        invoice_number: 1,
        invoice_number_formatted: "RE-2024-00001",
        status: "DRAFT",
        subtotal: new Decimal(100),
        tax_amount: new Decimal(19),
        total_amount: new Decimal(119),
        balance_due: new Decimal(119),
        amount_paid: new Decimal(0),
      };

      let capturedLineItemData: any;
      mockPrisma.$transaction.mockImplementation(async (fn: any) => {
        const tx = {
          trainingInvoice: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(mockCreatedInvoice),
            findUnique: jest.fn().mockResolvedValue(mockCreatedInvoice),
          },
          invoice_line_items: {
            create: jest.fn().mockImplementation(args => {
              capturedLineItemData = args.data;
              return {};
            }),
          },
          invoiceAuditLog: {
            create: jest.fn().mockResolvedValue({}),
          },
        };
        return fn(tx);
      });

      await appointmentInvoiceService.createAppointmentInvoice(options);

      // Should include "erbracht am" for ON_COMPLETION
      expect(capturedLineItemData.description).toContain("erbracht am");
      // Should include student name
      expect(capturedLineItemData.description).toContain("Max Mustermann");
      // Should include time
      expect(capturedLineItemData.description).toContain("Uhr");
      // Should include instructor
      expect(capturedLineItemData.description).toContain("Fahrlehrer");
      expect(capturedLineItemData.description).toContain("Hans Schmidt");
    });
  });
});
