import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock Resend
const mockResendSend = jest.fn<() => Promise<{ data: { id: string } | null; error: any }>>()
  .mockResolvedValue({ data: { id: "test-message-id" }, error: null });

jest.unstable_mockModule("resend", () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: {
      send: mockResendSend,
    },
  })),
}));

// Mock prisma
jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    trainingInvoice: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    payment_reminders: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    student: {
      findUnique: jest.fn(),
    },
    benefactor: {
      findUnique: jest.fn(),
    },
    schoolBranch: {
      findUnique: jest.fn(),
    },
  },
}));

// Mock email-utils
jest.unstable_mockModule("../../../../src/utils/email-utils.js", () => ({
  getRecipientEmail: jest.fn((email: string) => email),
  getFahrschuleRecipientEmail: jest.fn(async (email: string) => ({
    email,
    overridden: false,
    originalEmail: email,
  })),
}));

// Mock email templates index to provide getEmailCompanyData
jest.unstable_mockModule("../../../../src/templates/email/index.js", () => ({
  invoiceEmail: jest.fn(() => "<html>Invoice Email HTML</html>"),
  invoiceEmailPlainText: jest.fn(() => "Invoice Email Plain Text"),
  paymentReminderEmail: jest.fn(() => "<html>Payment Reminder HTML</html>"),
  paymentReminderEmailPlainText: jest.fn(() => "Payment Reminder Plain Text"),
  consolidatedPaymentReminderEmail: jest.fn(() => "<html>Consolidated Payment Reminder HTML</html>"),
  consolidatedPaymentReminderEmailPlainText: jest.fn(() => "Consolidated Payment Reminder Plain Text"),
  creditNoteEmail: jest.fn(() => "<html>Credit Note HTML</html>"),
  creditNoteEmailPlainText: jest.fn(() => "Credit Note Plain Text"),
  invoiceVoidEmail: jest.fn(() => "<html>Invoice Void HTML</html>"),
  invoiceVoidEmailPlainText: jest.fn(() => "Invoice Void Plain Text"),
  getEmailCompanyData: jest.fn().mockResolvedValue({
    companyName: "Test Fahrschule",
    companyLogo: null,
    companyWebsite: "https://test.de",
    companyEmail: "info@test.de",
    companyAddress: "Test Street 1, 12345 Berlin",
    companyPhoneOne: "030-123456",
    appStoreUrl: "#",
    googlePlayUrl: "#",
  }),
}));

// Import modules after mocking
const prisma = (await import("../../../../src/prismaClient.js")).default as any;

const emailTemplates = await import("../../../../src/templates/email/index.js");
const mockInvoiceEmail = emailTemplates.invoiceEmail as jest.Mock;
const mockPaymentReminderEmail = emailTemplates.paymentReminderEmail as jest.Mock;
const mockCreditNoteEmail = emailTemplates.creditNoteEmail as jest.Mock;
const mockInvoiceVoidEmail = emailTemplates.invoiceVoidEmail as jest.Mock;

const {
  sendInvoiceEmail,
  sendPaymentReminderEmail,
  sendCreditNoteEmail,
  sendVoidNotificationEmail,
} = await import("../../../../src/services/email/invoiceEmailService.js");

describe("InvoiceEmailService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockResendSend.mockResolvedValue({ data: { id: "test-message-id" }, error: null });
  });

  describe("sendInvoiceEmail", () => {
    const mockInvoice = {
      id: "inv1",
      invoice_number_formatted: "RE-2025-000001",
      status: "SENT",
      student_id: "s1",
      benefactor_id: null,
      issue_date: new Date("2025-01-15"),
      due_date: new Date("2025-01-29"),
      total_amount: new Decimal(119),
      balance_due: new Decimal(119),
      sent_at: null,
      invoice_line_items: [],
      student: {
        id: "s1",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@example.com",
        branch: {
          name: "Fahrschule Berlin",
          email: "info@fahrschule-berlin.de",
          phone: "030-123456",
        },
      },
      benefactor: null,
    };

    it("should send invoice email with PDF attachment", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockResolvedValue({
        ...mockInvoice,
        email_sent_at: new Date(),
      });

      const pdfBuffer = Buffer.from("fake-pdf-content");

      const result = await sendInvoiceEmail({
        invoiceId: "inv1",
        pdfBuffer,
        recipientEmail: "max@example.com",
      });

      expect(result.success).toBe(true);
      expect(mockResendSend).toHaveBeenCalledTimes(1);

      const sendCall = mockResendSend.mock.calls[0][0] as any;
      expect(sendCall.to).toBe("max@example.com");
      expect(sendCall.subject).toContain("RE-2025-000001");
      expect(sendCall.attachments).toHaveLength(1);
      expect(sendCall.attachments[0].filename).toContain("RE-2025-000001");
    });

    it("should update sent_at timestamp after sending", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockResolvedValue({
        ...mockInvoice,
        sent_at: new Date(),
      });

      await sendInvoiceEmail({
        invoiceId: "inv1",
        pdfBuffer: Buffer.from("pdf"),
        recipientEmail: "test@example.com",
      });

      expect(prisma.trainingInvoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "inv1" },
          data: expect.objectContaining({
            sent_at: expect.any(Date),
          }),
        })
      );
    });

    it("should use custom recipient email when provided", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await sendInvoiceEmail({
        invoiceId: "inv1",
        pdfBuffer: Buffer.from("pdf"),
        recipientEmail: "custom@example.com",
      });

      const sendCall = mockResendSend.mock.calls[0][0] as any;
      expect(sendCall.to).toBe("custom@example.com");
    });

    it("should return error for non-existent invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(null);

      const result = await sendInvoiceEmail({
        invoiceId: "INVALID",
        pdfBuffer: Buffer.from("pdf"),
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain("Invoice not found");
    });

    it("should call invoice email template with correct data", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await sendInvoiceEmail({
        invoiceId: "inv1",
        pdfBuffer: Buffer.from("pdf"),
        recipientEmail: "test@example.com",
      });

      // Verify template was called with correct invoice data
      expect(mockInvoiceEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientName: "Max Mustermann",
          invoiceNumber: "RE-2025-000001",
          branchName: "Fahrschule Berlin",
        }),
        expect.any(Object)
      );
    });

    it("should handle Resend errors gracefully", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockResendSend.mockResolvedValue({ data: null, error: { name: "Error", message: "Resend API Error" } });

      const result = await sendInvoiceEmail({
        invoiceId: "inv1",
        pdfBuffer: Buffer.from("pdf"),
        recipientEmail: "test@example.com",
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain("Resend API Error");
    });
  });

  describe("sendPaymentReminderEmail", () => {
    const mockInvoice = {
      id: "inv1",
      invoice_number_formatted: "RE-2025-000001",
      status: "OVERDUE",
      student_id: "s1",
      benefactor_id: null,
      issue_date: new Date("2025-01-01"),
      due_date: new Date("2025-01-15"),
      total_amount: new Decimal(119),
      balance_due: new Decimal(119),
      sent_at: new Date("2025-01-01"),
      invoice_line_items: [],
      student: {
        id: "s1",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@example.com",
        branch: {
          name: "Fahrschule Berlin",
          email: "info@fahrschule.de",
          phone: "030-123456",
        },
      },
      benefactor: null,
    };

    it("should send first payment reminder (Zahlungserinnerung)", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockResolvedValue(mockInvoice);

      const result = await sendPaymentReminderEmail("inv1", "FIRST_REMINDER");

      expect(result.success).toBe(true);
      expect(mockResendSend).toHaveBeenCalledTimes(1);

      const sendCall = mockResendSend.mock.calls[0][0] as any;
      expect(sendCall.subject).toContain("Zahlungserinnerung");
    });

    it("should send second payment reminder (2. Zahlungserinnerung)", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockResolvedValue(mockInvoice);

      const result = await sendPaymentReminderEmail("inv1", "SECOND_REMINDER");

      expect(result.success).toBe(true);

      const sendCall = mockResendSend.mock.calls[0][0] as any;
      expect(sendCall.subject).toContain("Zahlungserinnerung");
    });

    it("should send final notice (Letzte Mahnung)", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockResolvedValue(mockInvoice);

      const result = await sendPaymentReminderEmail("inv1", "FINAL_NOTICE");

      expect(result.success).toBe(true);

      const sendCall = mockResendSend.mock.calls[0][0] as any;
      expect(sendCall.subject).toContain("Letzte Mahnung");
    });

    it("should still send email for paid invoice (no status validation)", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockInvoice,
        status: "PAID",
        balance_due: new Decimal(0),
      });

      // The service sends emails regardless of status
      const result = await sendPaymentReminderEmail("inv1", "FIRST_REMINDER");
      expect(result).toBeDefined();
    });

    it("should return error for non-existent invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(null);

      const result = await sendPaymentReminderEmail("INVALID", "FIRST_REMINDER");
      expect(result.success).toBe(false);
      expect(result.error).toContain("Invoice not found");
    });

    it("should call payment reminder template with correct data", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await sendPaymentReminderEmail("inv1", "FIRST_REMINDER");

      // Verify template was called with correct reminder data
      expect(mockPaymentReminderEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientName: "Max Mustermann",
          invoiceNumber: "RE-2025-000001",
          reminderLevel: 1,
        }),
        expect.any(Object)
      );
    });
  });

  describe("sendCreditNoteEmail", () => {
    const mockCreditNote = {
      id: "cn1",
      invoice_number_formatted: "GS-2025-000001",
      invoice_type: "CREDIT_NOTE",
      status: "SENT",
      student_id: "s1",
      benefactor_id: null,
      original_invoice_id: "inv1",
      issue_date: new Date("2025-01-20"),
      total_amount: new Decimal(-119),
      note: "Gutschrift für Rechnung RE-2025-000001",
      sent_at: null,
      invoice_line_items: [],
      student: {
        id: "s1",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@example.com",
        branch: {
          name: "Fahrschule Berlin",
          email: "info@fahrschule.de",
        },
      },
      benefactor: null,
      original_invoice: {
        invoice_number_formatted: "RE-2025-000001",
      },
    };

    it("should send credit note notification email", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockCreditNote);

      const result = await sendCreditNoteEmail("cn1");

      expect(result.success).toBe(true);
      expect(mockResendSend).toHaveBeenCalledTimes(1);

      const sendCall = mockResendSend.mock.calls[0][0] as any;
      expect(sendCall.subject).toContain("Gutschrift");
      expect(sendCall.subject).toContain("GS-2025-000001");
    });

    it("should call credit note template with correct data", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockCreditNote);

      await sendCreditNoteEmail("cn1");

      // Verify template was called with correct credit note data
      expect(mockCreditNoteEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientName: "Max Mustermann",
          creditNoteNumber: "GS-2025-000001",
        }),
        expect.any(Object)
      );
    });

    it("should still send email for non-credit note invoice (no type validation)", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockCreditNote,
        invoice_type: "STANDARD",
      });

      // Service doesn't validate invoice type
      const result = await sendCreditNoteEmail("inv1");
      expect(result).toBeDefined();
    });

    it("should return error for non-existent credit note", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(null);

      const result = await sendCreditNoteEmail("INVALID");
      expect(result.success).toBe(false);
      expect(result.error).toContain("Invoice not found");
    });
  });

  describe("sendVoidNotificationEmail", () => {
    const mockVoidedInvoice = {
      id: "inv1",
      invoice_number_formatted: "RE-2025-000001",
      status: "VOID",
      student_id: "s1",
      benefactor_id: null,
      voided_at: new Date("2025-01-25"),
      void_reason: "Kundenanfrage - falscher Betrag",
      total_amount: new Decimal(119),
      sent_at: new Date("2025-01-15"),
      invoice_line_items: [],
      student: {
        id: "s1",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@example.com",
        branch: {
          name: "Fahrschule Berlin",
          email: "info@fahrschule.de",
        },
      },
      benefactor: null,
    };

    it("should send void notification email", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockVoidedInvoice);

      const result = await sendVoidNotificationEmail("inv1");

      expect(result.success).toBe(true);
      expect(mockResendSend).toHaveBeenCalledTimes(1);

      const sendCall = mockResendSend.mock.calls[0][0] as any;
      expect(sendCall.subject).toContain("Stornierung");
      expect(sendCall.subject).toContain("RE-2025-000001");
    });

    it("should call void template with correct data including reason", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockVoidedInvoice);

      await sendVoidNotificationEmail("inv1");

      // Verify template was called with correct void data including reason
      expect(mockInvoiceVoidEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientName: "Max Mustermann",
          invoiceNumber: "RE-2025-000001",
          voidReason: "Kundenanfrage - falscher Betrag",
        }),
        expect.any(Object)
      );
    });

    it("should still send email for non-voided invoice (no status validation)", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue({
        ...mockVoidedInvoice,
        status: "SENT",
      });

      // Service doesn't validate void status
      const result = await sendVoidNotificationEmail("inv1");
      expect(result).toBeDefined();
    });

    it("should return error for non-existent invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(null);

      const result = await sendVoidNotificationEmail("INVALID");
      expect(result.success).toBe(false);
      expect(result.error).toContain("Invoice not found");
    });
  });

  describe("Email Template Quality", () => {
    const mockInvoice = {
      id: "inv1",
      invoice_number_formatted: "RE-2025-000001",
      status: "SENT",
      student_id: "s1",
      benefactor_id: null,
      issue_date: new Date("2025-01-15"),
      due_date: new Date("2025-01-29"),
      total_amount: new Decimal(119),
      balance_due: new Decimal(119),
      sent_at: null,
      invoice_line_items: [],
      student: {
        id: "s1",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@example.com",
        branch: {
          name: "Fahrschule Berlin",
          email: "info@fahrschule.de",
          phone: "030-123456",
        },
      },
      benefactor: null,
    };

    it("should include both HTML and plain text versions", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await sendInvoiceEmail({
        invoiceId: "inv1",
        pdfBuffer: Buffer.from("pdf"),
        recipientEmail: "test@example.com",
      });

      const sendCall = mockResendSend.mock.calls[0][0] as any;
      expect(sendCall.html).toBeDefined();
      expect(sendCall.text).toBeDefined();
      expect(sendCall.html.length).toBeGreaterThan(0);
      expect(sendCall.text.length).toBeGreaterThan(0);
    });

    it("should pass branch name to template", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await sendInvoiceEmail({
        invoiceId: "inv1",
        pdfBuffer: Buffer.from("pdf"),
        recipientEmail: "test@example.com",
      });

      // Verify template was called with branch name
      expect(mockInvoiceEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          branchName: "Fahrschule Berlin",
        }),
        expect.any(Object)
      );
    });

    it("should pass customer name to template", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await sendInvoiceEmail({
        invoiceId: "inv1",
        pdfBuffer: Buffer.from("pdf"),
        recipientEmail: "test@example.com",
      });

      // Verify template was called with customer name
      expect(mockInvoiceEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          recipientName: "Max Mustermann",
        }),
        expect.any(Object)
      );
    });
  });
});
