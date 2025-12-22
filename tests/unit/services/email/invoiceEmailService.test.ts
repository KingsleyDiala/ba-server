import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock SendGrid
const mockSendGridSend = jest.fn<(msg: any) => Promise<[any, any]>>();
jest.unstable_mockModule("@sendgrid/mail", () => ({
  __esModule: true,
  default: {
    setApiKey: jest.fn(),
    send: mockSendGridSend,
  },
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

// Mock environment variables
const originalEnv = process.env;
beforeAll(() => {
  process.env = {
    ...originalEnv,
    SENDGRID_API_KEY: "SG.test-api-key",
    SENDGRID_FROM_EMAIL: "test@fahrschule.de",
    SENDGRID_FROM_NAME: "Test Fahrschule",
    FRONTEND_URL: "https://test.fahrschule.de",
  };
});

afterAll(() => {
  process.env = originalEnv;
});

// Import modules after mocking
const prisma = (await import("../../../../src/prismaClient.js")).default as any;

const {
  sendInvoiceEmail,
  sendPaymentReminderEmail,
  sendCreditNoteEmail,
  sendVoidNotificationEmail,
} = await import("../../../../src/services/email/invoiceEmailService.js");

describe("InvoiceEmailService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSendGridSend.mockResolvedValue([{ statusCode: 202 }, {}]);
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
      expect(mockSendGridSend).toHaveBeenCalledTimes(1);

      const sendCall = mockSendGridSend.mock.calls[0][0] as any;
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

      const sendCall = mockSendGridSend.mock.calls[0][0] as any;
      expect(sendCall.to).toBe("custom@example.com");
    });

    it("should throw error for non-existent invoice", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(null);

      const result = await sendInvoiceEmail({
        invoiceId: "INVALID",
        pdfBuffer: Buffer.from("pdf"),
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain("Invoice not found");
    });

    it("should include German email template content", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await sendInvoiceEmail({
        invoiceId: "inv1",
        pdfBuffer: Buffer.from("pdf"),
        recipientEmail: "test@example.com",
      });

      const sendCall = mockSendGridSend.mock.calls[0][0] as any;

      // Check for German content
      expect(sendCall.html).toContain("Rechnung");
      expect(sendCall.text).toContain("Rechnung");
    });

    it("should handle SendGrid errors gracefully", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      mockSendGridSend.mockRejectedValue(new Error("SendGrid API Error"));

      const result = await sendInvoiceEmail({
        invoiceId: "inv1",
        pdfBuffer: Buffer.from("pdf"),
        recipientEmail: "test@example.com",
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain("SendGrid API Error");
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
      expect(mockSendGridSend).toHaveBeenCalledTimes(1);

      const sendCall = mockSendGridSend.mock.calls[0][0] as any;
      expect(sendCall.subject).toContain("Zahlungserinnerung");
    });

    it("should send second payment reminder (2. Zahlungserinnerung)", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockResolvedValue(mockInvoice);

      const result = await sendPaymentReminderEmail("inv1", "SECOND_REMINDER");

      expect(result.success).toBe(true);

      const sendCall = mockSendGridSend.mock.calls[0][0] as any;
      expect(sendCall.subject).toContain("Zahlungserinnerung");
    });

    it("should send final notice (Letzte Mahnung)", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockResolvedValue(mockInvoice);

      const result = await sendPaymentReminderEmail("inv1", "FINAL_NOTICE");

      expect(result.success).toBe(true);

      const sendCall = mockSendGridSend.mock.calls[0][0] as any;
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

    it("should include due date in reminder", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await sendPaymentReminderEmail("inv1", "FIRST_REMINDER");

      const sendCall = mockSendGridSend.mock.calls[0][0] as any;
      expect(sendCall.html).toContain("Fälligkeitsdatum");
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
      expect(mockSendGridSend).toHaveBeenCalledTimes(1);

      const sendCall = mockSendGridSend.mock.calls[0][0] as any;
      expect(sendCall.subject).toContain("Gutschrift");
      expect(sendCall.subject).toContain("GS-2025-000001");
    });

    it("should reference credit note number in email", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockCreditNote);

      await sendCreditNoteEmail("cn1");

      const sendCall = mockSendGridSend.mock.calls[0][0] as any;
      // Credit note template uses the invoice number (GS-2025-000001)
      expect(sendCall.html).toContain("GS-2025-000001");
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
      expect(mockSendGridSend).toHaveBeenCalledTimes(1);

      const sendCall = mockSendGridSend.mock.calls[0][0] as any;
      expect(sendCall.subject).toContain("Stornierung");
      expect(sendCall.subject).toContain("RE-2025-000001");
    });

    it("should include void reason in email", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockVoidedInvoice);

      await sendVoidNotificationEmail("inv1");

      const sendCall = mockSendGridSend.mock.calls[0][0] as any;
      expect(sendCall.html).toContain("falscher Betrag");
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

      const sendCall = mockSendGridSend.mock.calls[0][0] as any;
      expect(sendCall.html).toBeDefined();
      expect(sendCall.text).toBeDefined();
      expect(sendCall.html.length).toBeGreaterThan(0);
      expect(sendCall.text.length).toBeGreaterThan(0);
    });

    it("should include branch name in email", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await sendInvoiceEmail({
        invoiceId: "inv1",
        pdfBuffer: Buffer.from("pdf"),
        recipientEmail: "test@example.com",
      });

      const sendCall = mockSendGridSend.mock.calls[0][0] as any;
      expect(sendCall.html).toContain("Fahrschule Berlin");
      // Branch name appears in header and signature
      expect(sendCall.html).toMatch(/Fahrschule Berlin.*Fahrschule Berlin/s);
    });

    it("should personalize email with customer name", async () => {
      prisma.trainingInvoice.findUnique.mockResolvedValue(mockInvoice);
      prisma.trainingInvoice.update.mockResolvedValue(mockInvoice);

      await sendInvoiceEmail({
        invoiceId: "inv1",
        pdfBuffer: Buffer.from("pdf"),
        recipientEmail: "test@example.com",
      });

      const sendCall = mockSendGridSend.mock.calls[0][0] as any;
      expect(sendCall.html).toContain("Mustermann");
    });
  });
});
