/**
 * Stripe Webhook Service Tests
 *
 * Tests the complete payment flow when Stripe webhooks are received:
 * - PaymentIntent succeeded handling
 * - PaymentRecord creation
 * - Invoice status updates
 * - Balance updates (students and benefactors)
 * - Ledger entry creation
 * - Idempotency handling
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import {
  InvoiceStatus,
  PaymentRecordStatus,
  StripePaymentStatus,
  StripePaymentType,
} from "@prisma/client";

// Mock prisma
const mockPrisma = {
  companySettings: {
    findFirst: jest.fn(),
  },
  stripeWebhookEvent: {
    findUnique: jest.fn(),
    upsert: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn(),
  },
  stripePaymentIntent: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  stripeCustomer: {
    findUnique: jest.fn(),
  },
  stripePaymentMethod: {
    updateMany: jest.fn(),
  },
  stripeRefund: {
    findUnique: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  trainingInvoice: {
    findMany: jest.fn(),
    update: jest.fn(),
  },
  paymentRecord: {
    create: jest.fn(),
    findFirst: jest.fn(),
  },
  paymentAllocation: {
    create: jest.fn(),
    createMany: jest.fn(),
  },
  paymentReceipt: {
    create: jest.fn(),
    findFirst: jest.fn(),
  },
  student: {
    update: jest.fn(),
  },
  benefactor: {
    update: jest.fn(),
  },
  financialLedgerEntry: {
    findFirst: jest.fn(),
    create: jest.fn(),
  },
  $transaction: jest.fn(),
};

// Mock crypto-utils
jest.unstable_mockModule("../../../../src/utils/crypto-utils.js", () => ({
  decrypt: jest.fn().mockReturnValue("whsec_test_secret"),
  encrypt: jest.fn().mockReturnValue("encrypted_value"),
}));

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock stripe-client
const mockStripeClient = {
  webhooks: {
    constructEvent: jest.fn(),
  },
  paymentIntents: {
    retrieve: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../src/services/stripe/stripe-client.js", () => ({
  getStripeClient: jest.fn().mockResolvedValue(mockStripeClient),
  validateStripeEnabled: jest.fn(),
}));

// Mock payment service
jest.unstable_mockModule("../../../../src/services/stripe/stripe-payment-service.js", () => ({
  updatePaymentIntentStatus: jest.fn(),
}));

// Mock reconciliation
jest.unstable_mockModule("../../../../src/services/db/fahrschule/reconciliation/index.js", () => ({
  createLedgerEntry: jest.fn(),
  syncBenefactorFinancials: jest.fn(),
  syncStudentFinancials: jest.fn(),
  verifyBeforeTransaction: jest
    .fn()
    .mockResolvedValue({ valid: true, balance: { equals: () => true } }),
  verifyInvoiceBeforePayment: jest.fn().mockResolvedValue({ valid: true }),
  LedgerEntryType: {
    PAYMENT_RECEIVED: "PAYMENT_RECEIVED",
    CREDIT_TOP_UP: "CREDIT_TOP_UP",
  },
  LedgerReferenceType: {
    PAYMENT_RECORD: "PAYMENT_RECORD",
  },
}));

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock push notification service
jest.unstable_mockModule("../../../../src/services/push-notification-service.js", () => ({
  sendPushNotification: jest.fn().mockResolvedValue(undefined),
}));

// Mock student email service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/studentEmailService.js", () => ({
  sendReceiptEmailService: jest.fn().mockResolvedValue(undefined),
  sendPaymentFailedEmailService: jest.fn().mockResolvedValue(undefined),
}));

// Mock payment collection service
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/paymentCollectionService.js",
  () => ({
    getPaymentReceiptPDFService: jest.fn().mockResolvedValue(Buffer.from("mock pdf")),
  })
);

// Mock receipt service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/receiptService.js", () => ({
  formatGermanNumber: jest.fn((num: number) => num.toFixed(2)),
  formatGermanDate: jest.fn((date: Date) => date.toISOString()),
}));

// Mock company settings
jest.unstable_mockModule("../../../../src/services/db/fahrschule/companySettings.js", () => ({
  getCompanySettings: jest.fn().mockResolvedValue({
    company_name: "Test Company",
    company_email: "test@example.com",
  }),
}));

// Mock payment reminder service
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/paymentReminderService.js",
  () => ({
    clearBookingRestrictionService: jest.fn().mockResolvedValue(undefined),
  })
);

// Mock standalone payment service (used by checkout.session.completed handler)
const mockRecordPaymentService = jest.fn<any>().mockResolvedValue({
  invoice: { id: "inv_standalone" },
  amountPaid: 100,
});

jest.unstable_mockModule(
  "../../../../src/services/db/standalone/standalonePaymentService.js",
  () => ({
    recordPaymentService: mockRecordPaymentService,
    createStripePaymentLink: jest.fn(),
    getPaymentHistory: jest.fn(),
  })
);

// Mock i18next
jest.unstable_mockModule("../../../../src/config/i18n.js", () => ({
  __esModule: true,
  default: {
    t: jest.fn((key: string) => key),
    getFixedT: jest.fn(() => (key: string) => key),
  },
}));

// Import after mocking
const { verifyWebhookSignature, processWebhookEvent, getUnprocessedEvents, retryWebhookEvent } =
  await import("../../../../src/services/stripe/stripe-webhook-service.js");
const { updatePaymentIntentStatus } =
  await import("../../../../src/services/stripe/stripe-payment-service.js");
const { createLedgerEntry, syncBenefactorFinancials } =
  await import("../../../../src/services/db/fahrschule/reconciliation/index.js");
const { logger } = await import("../../../../src/utils/logger.js");

describe("StripeWebhookService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset transaction mock to execute the callback
    // IMPORTANT: Pass the actual mockPrisma object, not copies, so assertions work
    mockPrisma.$transaction.mockImplementation(async (callback: any) => {
      // Pass the actual mockPrisma so that method calls are tracked
      return callback(mockPrisma);
    });
  });

  describe("verifyWebhookSignature", () => {
    it("should throw error when webhook secret is not configured", async () => {
      mockPrisma.companySettings.findFirst.mockResolvedValue(null);

      await expect(verifyWebhookSignature("payload", "sig")).rejects.toThrow(
        "Stripe webhook secret not configured"
      );
    });

    it("should verify signature with Stripe SDK", async () => {
      mockPrisma.companySettings.findFirst.mockResolvedValue({
        stripe_webhook_secret: "encrypted_secret",
      });

      const mockEvent = { id: "evt_123", type: "payment_intent.succeeded" };
      mockStripeClient.webhooks.constructEvent.mockReturnValue(mockEvent);

      const result = await verifyWebhookSignature("payload", "sig");

      expect(result).toEqual(mockEvent);
      expect(mockStripeClient.webhooks.constructEvent).toHaveBeenCalledWith(
        "payload",
        "sig",
        "whsec_test_secret"
      );
    });

    it("should throw error on invalid signature", async () => {
      mockPrisma.companySettings.findFirst.mockResolvedValue({
        stripe_webhook_secret: "encrypted_secret",
      });

      mockStripeClient.webhooks.constructEvent.mockImplementation(() => {
        throw { type: "StripeSignatureVerificationError", message: "Invalid signature" };
      });

      await expect(verifyWebhookSignature("payload", "bad_sig")).rejects.toThrow(
        "Invalid webhook signature"
      );
    });
  });

  describe("processWebhookEvent", () => {
    it("should skip already processed events (idempotency)", async () => {
      const event = {
        id: "evt_processed",
        type: "payment_intent.succeeded",
        api_version: "2023-10-16",
        data: { object: { id: "pi_123" } },
      };

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue({
        id: "wh_123",
        stripe_event_id: "evt_processed",
        processed: true,
      });

      const result = await processWebhookEvent(event as any);

      expect(result.processed).toBe(false);
      expect(result.message).toBe("Event already processed");
      expect(mockPrisma.stripeWebhookEvent.upsert).not.toHaveBeenCalled();
    });

    it("should create webhook event record on first processing", async () => {
      const event = {
        id: "evt_new",
        type: "payment_intent.processing",
        api_version: "2023-10-16",
        data: { object: { id: "pi_123", status: "processing" } },
      };

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({
        id: "wh_new",
        stripe_event_id: "evt_new",
      });

      // Mock for updatePaymentIntentStatus
      mockPrisma.stripePaymentIntent.findUnique.mockResolvedValue(null);

      const result = await processWebhookEvent(event as any);

      expect(mockPrisma.stripeWebhookEvent.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { stripe_event_id: "evt_new" },
          create: expect.objectContaining({
            stripe_event_id: "evt_new",
            event_type: "payment_intent.processing",
          }),
        })
      );
      expect(result.eventType).toBe("payment_intent.processing");
    });

    it("should mark event as processed on success", async () => {
      const event = {
        id: "evt_success",
        type: "payment_intent.processing",
        api_version: "2023-10-16",
        data: { object: { id: "pi_123", status: "processing" } },
      };

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({
        id: "wh_123",
        stripe_event_id: "evt_success",
      });
      mockPrisma.stripePaymentIntent.findUnique.mockResolvedValue(null);

      await processWebhookEvent(event as any);

      expect(mockPrisma.stripeWebhookEvent.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            processed: true,
            last_error: null,
          }),
        })
      );
    });

    it("should log error but not throw on handler failure", async () => {
      const event = {
        id: "evt_fail",
        type: "payment_intent.succeeded",
        api_version: "2023-10-16",
        data: { object: { id: "pi_123", status: "succeeded" } },
      };

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({
        id: "wh_fail",
        stripe_event_id: "evt_fail",
      });

      // Cause updatePaymentIntentStatus to throw
      (updatePaymentIntentStatus as jest.Mock).mockRejectedValue(new Error("DB error"));

      const result = await processWebhookEvent(event as any);

      expect(result.processed).toBe(false);
      expect(result.message).toBe("DB error");
      expect(mockPrisma.stripeWebhookEvent.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            last_error: "DB error",
          }),
        })
      );
    });
  });

  describe("handlePaymentIntentSucceeded", () => {
    const createPaymentIntentEvent = (overrides = {}) => ({
      id: "evt_pi_succeeded",
      type: "payment_intent.succeeded",
      api_version: "2023-10-16",
      data: {
        object: {
          id: "pi_test_123",
          status: "succeeded",
          amount: 10000, // 100.00 EUR in cents
          amount_received: 10000,
          currency: "eur",
          ...overrides,
        },
      },
    });

    const mockStripePaymentIntent = (overrides = {}) => ({
      id: "local_spi_123",
      stripe_payment_intent_id: "pi_test_123",
      amount: new Decimal(100),
      status: StripePaymentStatus.SUCCEEDED,
      payment_type: StripePaymentType.ONLINE,
      invoice_ids: ["inv_1"],
      stripe_customer_id: "sc_123",
      payment_record_id: null,
      stripe_customer: {
        id: "sc_123",
        stripe_customer_id: "cus_123",
        student_id: "student_123",
        benefactor_id: null,
      },
      payment_record: null,
      ...overrides,
    });

    const mockInvoice = (id: string, balanceDue: number, overrides = {}) => ({
      id,
      invoice_number_formatted: `INV-2026-${id.slice(-3)}`,
      balance_due: new Decimal(balanceDue),
      status: InvoiceStatus.SENT,
      due_date: new Date("2026-02-01"),
      student_id: "student_123",
      benefactor_id: null,
      ...overrides,
    });

    beforeEach(() => {
      (updatePaymentIntentStatus as jest.Mock).mockResolvedValue(undefined);
      (createLedgerEntry as jest.Mock).mockResolvedValue(undefined);
      (syncBenefactorFinancials as jest.Mock).mockResolvedValue(undefined);

      // Default payment number
      mockPrisma.paymentRecord.findFirst.mockResolvedValue(null);
    });

    it("should create PaymentRecord for successful student payment", async () => {
      const event = createPaymentIntentEvent();
      const stripeIntent = mockStripePaymentIntent();
      const invoice = mockInvoice("inv_1", 100);

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_1" });
      mockPrisma.stripePaymentIntent.findUnique.mockResolvedValue(stripeIntent);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([invoice]);
      mockPrisma.paymentRecord.create.mockResolvedValue({
        id: "pr_123",
        payment_number: "P-2026-00001",
      });
      mockPrisma.paymentAllocation.create.mockResolvedValue({ id: "pa_1" });
      mockPrisma.trainingInvoice.update.mockResolvedValue({});

      await processWebhookEvent(event as any);

      // Verify PaymentRecord created
      expect(mockPrisma.paymentRecord.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            student_id: "student_123",
            benefactor_id: null,
            total_amount: new Decimal(100),
            recorded_by_id: "system",
            status: PaymentRecordStatus.COMPLETED,
          }),
        })
      );

      // Verify PaymentAllocation created (uses createMany for batch efficiency)
      expect(mockPrisma.paymentAllocation.createMany).toHaveBeenCalled();

      // Verify ledger entry created
      expect(createLedgerEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: "student",
          entityId: "student_123",
          entryType: "PAYMENT_RECEIVED",
          amount: new Decimal(100),
        }),
        expect.any(Object) // transaction
      );
    });

    it("should create PaymentRecord for benefactor payment and sync financials", async () => {
      const event = createPaymentIntentEvent();
      const stripeIntent = mockStripePaymentIntent({
        stripe_customer: {
          id: "sc_456",
          stripe_customer_id: "cus_456",
          student_id: null,
          benefactor_id: "benefactor_123",
        },
      });
      const invoice = mockInvoice("inv_2", 100, {
        benefactor_id: "benefactor_123",
        student_id: null,
      });

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_2" });
      mockPrisma.stripePaymentIntent.findUnique.mockResolvedValue(stripeIntent);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([invoice]);
      mockPrisma.paymentRecord.create.mockResolvedValue({
        id: "pr_456",
        payment_number: "P-2026-00002",
      });

      await processWebhookEvent(event as any);

      // Verify benefactor payment
      expect(mockPrisma.paymentRecord.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            student_id: null,
            benefactor_id: "benefactor_123",
          }),
        })
      );

      // Verify syncBenefactorFinancials called
      expect(syncBenefactorFinancials).toHaveBeenCalledWith(
        "benefactor_123",
        expect.any(Object) // transaction
      );
    });

    it("should update invoice status to PAID when fully paid", async () => {
      const event = createPaymentIntentEvent();
      const stripeIntent = mockStripePaymentIntent();
      const invoice = mockInvoice("inv_3", 100);

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_3" });
      mockPrisma.stripePaymentIntent.findUnique.mockResolvedValue(stripeIntent);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([invoice]);
      mockPrisma.paymentRecord.create.mockResolvedValue({
        id: "pr_789",
        payment_number: "P-2026-00003",
      });

      await processWebhookEvent(event as any);

      // Verify invoice updated to PAID
      expect(mockPrisma.trainingInvoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "inv_3" },
          data: expect.objectContaining({
            status: InvoiceStatus.PAID,
            paid_at: expect.any(Date),
          }),
        })
      );
    });

    it("should handle multiple invoices with FIFO allocation", async () => {
      const event = createPaymentIntentEvent({
        amount: 25000, // 250.00 EUR
        amount_received: 25000,
      });
      const stripeIntent = mockStripePaymentIntent({
        amount: new Decimal(250),
        invoice_ids: ["inv_old", "inv_new"],
      });
      const invoices = [
        mockInvoice("inv_old", 100, { due_date: new Date("2026-01-01") }),
        mockInvoice("inv_new", 200, { due_date: new Date("2026-02-01") }),
      ];

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_multi" });
      mockPrisma.stripePaymentIntent.findUnique.mockResolvedValue(stripeIntent);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue(invoices);
      mockPrisma.paymentRecord.create.mockResolvedValue({
        id: "pr_multi",
        payment_number: "P-2026-00004",
      });

      await processWebhookEvent(event as any);

      // Verify allocations created (createMany is called once with both allocations)
      expect(mockPrisma.paymentAllocation.createMany).toHaveBeenCalledTimes(1);

      // First invoice (older) should be fully paid
      expect(mockPrisma.trainingInvoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "inv_old" },
          data: expect.objectContaining({
            status: InvoiceStatus.PAID,
          }),
        })
      );

      // Second invoice should receive remaining 150
      expect(mockPrisma.trainingInvoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "inv_new" },
        })
      );
    });

    it("should handle overpayment by crediting to student balance", async () => {
      const event = createPaymentIntentEvent({
        amount: 15000, // 150.00 EUR
        amount_received: 15000,
      });
      const stripeIntent = mockStripePaymentIntent({
        amount: new Decimal(150),
        invoice_ids: ["inv_overpay"],
      });
      const invoice = mockInvoice("inv_overpay", 100); // Only 100 due

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_overpay" });
      mockPrisma.stripePaymentIntent.findUnique.mockResolvedValue(stripeIntent);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([invoice]);
      mockPrisma.paymentRecord.create.mockResolvedValue({
        id: "pr_overpay",
        payment_number: "P-2026-00005",
        overpayment_credited: new Decimal(50),
      });

      await processWebhookEvent(event as any);

      // Verify overpayment credited to student balance (50 EUR overpaid)
      expect(mockPrisma.student.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "student_123" },
          data: { balance: { increment: 50 } },
        })
      );

      // Verify credit ledger entry created
      expect(createLedgerEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          entryType: "CREDIT_TOP_UP",
          amount: new Decimal(50),
        }),
        expect.any(Object)
      );
    });

    it("should handle overpayment by crediting to benefactor balance", async () => {
      const event = createPaymentIntentEvent({
        amount: 20000, // 200.00 EUR
        amount_received: 20000,
      });
      const stripeIntent = mockStripePaymentIntent({
        amount: new Decimal(200),
        invoice_ids: ["inv_bene_overpay"],
        stripe_customer: {
          id: "sc_bene",
          stripe_customer_id: "cus_bene",
          student_id: null,
          benefactor_id: "benefactor_456",
        },
      });
      const invoice = mockInvoice("inv_bene_overpay", 150, {
        benefactor_id: "benefactor_456",
        student_id: null,
      });

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_bene_overpay" });
      mockPrisma.stripePaymentIntent.findUnique.mockResolvedValue(stripeIntent);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([invoice]);
      mockPrisma.paymentRecord.create.mockResolvedValue({
        id: "pr_bene_overpay",
        payment_number: "P-2026-00006",
      });

      await processWebhookEvent(event as any);

      // Verify overpayment credited to benefactor balance
      expect(mockPrisma.benefactor.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "benefactor_456" },
          data: { balance: { increment: 50 } },
        })
      );
    });

    it("should skip processing if PaymentRecord already exists (idempotency)", async () => {
      const event = createPaymentIntentEvent();
      const stripeIntent = mockStripePaymentIntent({
        payment_record_id: "pr_existing",
        payment_record: { id: "pr_existing" },
      });

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_idempotent" });
      mockPrisma.stripePaymentIntent.findUnique.mockResolvedValue(stripeIntent);

      await processWebhookEvent(event as any);

      // Verify no new PaymentRecord created
      expect(mockPrisma.paymentRecord.create).not.toHaveBeenCalled();
      expect(logger.info).toHaveBeenCalledWith(
        expect.stringContaining("PaymentRecord already exists")
      );
    });

    it("should handle missing StripePaymentIntent gracefully", async () => {
      const event = createPaymentIntentEvent();

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_missing" });
      mockPrisma.stripePaymentIntent.findUnique.mockResolvedValue(null);

      await processWebhookEvent(event as any);

      // Should log warning but not throw
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringContaining("StripePaymentIntent not found")
      );
      expect(mockPrisma.paymentRecord.create).not.toHaveBeenCalled();
    });

    it("should handle missing StripeCustomer gracefully", async () => {
      const event = createPaymentIntentEvent();
      const stripeIntent = mockStripePaymentIntent({
        stripe_customer: null,
        stripe_customer_id: null,
      });

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_no_customer" });
      mockPrisma.stripePaymentIntent.findUnique.mockResolvedValue(stripeIntent);

      await processWebhookEvent(event as any);

      // Should log warning but not throw
      expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("No StripeCustomer linked"));
      expect(mockPrisma.paymentRecord.create).not.toHaveBeenCalled();
    });

    it("should handle StripeCustomer with no linked entity", async () => {
      const event = createPaymentIntentEvent();
      const stripeIntent = mockStripePaymentIntent({
        stripe_customer: {
          id: "sc_orphan",
          stripe_customer_id: "cus_orphan",
          student_id: null,
          benefactor_id: null, // No linked entity
        },
      });

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_orphan" });
      mockPrisma.stripePaymentIntent.findUnique.mockResolvedValue(stripeIntent);

      await processWebhookEvent(event as any);

      // Should log error
      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining("has no student_id or benefactor_id")
      );
      expect(mockPrisma.paymentRecord.create).not.toHaveBeenCalled();
    });

    it("should handle payment with no invoices (credit-only)", async () => {
      const event = createPaymentIntentEvent({
        amount: 5000, // 50.00 EUR
        amount_received: 5000,
      });
      const stripeIntent = mockStripePaymentIntent({
        amount: new Decimal(50),
        invoice_ids: [], // No invoices
      });

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_credit_only" });
      mockPrisma.stripePaymentIntent.findUnique.mockResolvedValue(stripeIntent);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);
      mockPrisma.paymentRecord.create.mockResolvedValue({
        id: "pr_credit",
        payment_number: "P-2026-00007",
      });

      await processWebhookEvent(event as any);

      // Verify PaymentRecord created even without invoices
      expect(mockPrisma.paymentRecord.create).toHaveBeenCalled();

      // Verify full amount credited to balance
      expect(mockPrisma.student.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { balance: { increment: 50 } },
        })
      );
    });

    it("should generate correct payment number sequence", async () => {
      const event = createPaymentIntentEvent();
      const stripeIntent = mockStripePaymentIntent();
      const invoice = mockInvoice("inv_seq", 100);

      // Simulate existing payment in the same year
      mockPrisma.paymentRecord.findFirst.mockResolvedValue({
        payment_sequence: 42,
      });

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_seq" });
      mockPrisma.stripePaymentIntent.findUnique.mockResolvedValue(stripeIntent);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([invoice]);
      mockPrisma.paymentRecord.create.mockResolvedValue({
        id: "pr_seq",
        payment_number: "P-2026-00043",
      });

      await processWebhookEvent(event as any);

      // Verify payment number includes correct sequence
      expect(mockPrisma.paymentRecord.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            payment_sequence: 43,
            payment_number: "P-2026-00043",
          }),
        })
      );
    });
  });

  describe("handlePaymentIntentFailed", () => {
    it("should update payment intent status on failure", async () => {
      const event = {
        id: "evt_failed",
        type: "payment_intent.payment_failed",
        api_version: "2023-10-16",
        data: {
          object: {
            id: "pi_failed",
            status: "requires_payment_method",
            last_payment_error: {
              code: "card_declined",
              message: "Your card was declined",
            },
          },
        },
      };

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_failed" });

      await processWebhookEvent(event as any);

      expect(updatePaymentIntentStatus).toHaveBeenCalledWith(
        "pi_failed",
        expect.objectContaining({
          status: "requires_payment_method",
        })
      );
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringContaining("PaymentIntent failed"),
        expect.objectContaining({
          errorCode: "card_declined",
        })
      );
    });
  });

  describe("handlePaymentIntentCanceled", () => {
    it("should update payment intent status on cancellation", async () => {
      const event = {
        id: "evt_canceled",
        type: "payment_intent.canceled",
        api_version: "2023-10-16",
        data: {
          object: {
            id: "pi_canceled",
            status: "canceled",
          },
        },
      };

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_canceled" });

      await processWebhookEvent(event as any);

      expect(updatePaymentIntentStatus).toHaveBeenCalledWith("pi_canceled", expect.any(Object));
    });
  });

  describe("handleRefundUpdated", () => {
    it("should update refund status to succeeded", async () => {
      const event = {
        id: "evt_refund_succeeded",
        type: "refund.updated",
        api_version: "2023-10-16",
        data: {
          object: {
            id: "re_123",
            status: "succeeded",
          },
        },
      };

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_refund" });

      await processWebhookEvent(event as any);

      expect(mockPrisma.stripeRefund.updateMany).toHaveBeenCalledWith({
        where: { stripe_refund_id: "re_123" },
        data: expect.objectContaining({
          status: "SUCCEEDED",
          succeeded_at: expect.any(Date),
        }),
      });
    });

    it("should update refund status to failed", async () => {
      const event = {
        id: "evt_refund_failed",
        type: "refund.updated",
        api_version: "2023-10-16",
        data: {
          object: {
            id: "re_failed",
            status: "failed",
          },
        },
      };

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_refund_fail" });

      await processWebhookEvent(event as any);

      expect(mockPrisma.stripeRefund.updateMany).toHaveBeenCalledWith({
        where: { stripe_refund_id: "re_failed" },
        data: expect.objectContaining({
          status: "FAILED",
          failed_at: expect.any(Date),
        }),
      });
    });
  });

  describe("handlePaymentMethodDetached", () => {
    it("should mark payment method as inactive", async () => {
      const event = {
        id: "evt_pm_detached",
        type: "payment_method.detached",
        api_version: "2023-10-16",
        data: {
          object: {
            id: "pm_detached",
          },
        },
      };

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_pm_detached" });

      await processWebhookEvent(event as any);

      expect(mockPrisma.stripePaymentMethod.updateMany).toHaveBeenCalledWith({
        where: { stripe_payment_method_id: "pm_detached" },
        data: expect.objectContaining({
          is_active: false,
          removed_at: expect.any(Date),
        }),
      });
    });
  });

  describe("handleCustomerDeleted", () => {
    it("should delete customer from database", async () => {
      const mockDeleteMany = jest.fn<any>().mockResolvedValue({ count: 1 });
      mockPrisma.stripeCustomer = { deleteMany: mockDeleteMany } as any;

      const event = {
        id: "evt_cus_deleted",
        type: "customer.deleted",
        api_version: "2023-10-16",
        data: {
          object: {
            id: "cus_deleted",
          },
        },
      };

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_cus_deleted" });

      await processWebhookEvent(event as any);

      expect(mockDeleteMany).toHaveBeenCalledWith({
        where: { stripe_customer_id: "cus_deleted" },
      });
    });
  });

  describe("getUnprocessedEvents", () => {
    it("should return unprocessed events with less than 5 attempts", async () => {
      const unprocessedEvents = [
        {
          id: "wh_1",
          stripe_event_id: "evt_1",
          event_type: "payment_intent.succeeded",
          attempts: 2,
          last_error: "timeout",
        },
        {
          id: "wh_2",
          stripe_event_id: "evt_2",
          event_type: "refund.updated",
          attempts: 1,
          last_error: null,
        },
      ];

      mockPrisma.stripeWebhookEvent.findMany.mockResolvedValue(unprocessedEvents);

      const result = await getUnprocessedEvents(50);

      expect(mockPrisma.stripeWebhookEvent.findMany).toHaveBeenCalledWith({
        where: {
          processed: false,
          attempts: { lt: 5 },
        },
        orderBy: { created_at: "asc" },
        take: 50,
        select: {
          id: true,
          stripe_event_id: true,
          event_type: true,
          attempts: true,
          last_error: true,
        },
      });

      expect(result).toHaveLength(2);
    });
  });

  describe("retryWebhookEvent", () => {
    it("should return false for already processed events", async () => {
      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue({
        id: "wh_processed",
        processed: true,
      });

      const result = await retryWebhookEvent("wh_processed");

      expect(result).toBe(false);
    });

    it("should return false for non-existent events", async () => {
      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);

      const result = await retryWebhookEvent("wh_nonexistent");

      expect(result).toBe(false);
    });

    it("should reprocess unprocessed event from stored payload", async () => {
      const storedPayload = {
        id: "evt_retry",
        type: "payment_intent.processing",
        api_version: "2023-10-16",
        data: { object: { id: "pi_retry", status: "processing" } },
      };

      mockPrisma.stripeWebhookEvent.findUnique
        // First call from retryWebhookEvent
        .mockResolvedValueOnce({
          id: "wh_retry",
          processed: false,
          payload: storedPayload,
        })
        // Second call from processWebhookEvent (checking existing)
        .mockResolvedValueOnce(null);

      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_retry" });
      mockPrisma.stripePaymentIntent.findUnique.mockResolvedValue(null);

      const result = await retryWebhookEvent("wh_retry");

      expect(result).toBe(true);
    });
  });

  describe("Edge Cases", () => {
    it("should handle partial payment (payment less than invoice balance)", async () => {
      const event = {
        id: "evt_partial",
        type: "payment_intent.succeeded",
        api_version: "2023-10-16",
        data: {
          object: {
            id: "pi_partial",
            status: "succeeded",
            amount: 5000, // 50 EUR
            amount_received: 5000,
          },
        },
      };

      const stripeIntent = {
        id: "local_partial",
        stripe_payment_intent_id: "pi_partial",
        amount: new Decimal(50),
        status: StripePaymentStatus.SUCCEEDED,
        payment_type: StripePaymentType.ONLINE,
        invoice_ids: ["inv_partial"],
        stripe_customer_id: "sc_partial",
        payment_record_id: null,
        stripe_customer: {
          id: "sc_partial",
          stripe_customer_id: "cus_partial",
          student_id: "student_partial",
          benefactor_id: null,
        },
      };

      const invoice = {
        id: "inv_partial",
        invoice_number_formatted: "INV-2026-001",
        balance_due: new Decimal(100), // 100 EUR due, only 50 paid
        status: InvoiceStatus.SENT,
        due_date: new Date("2026-02-01"),
        student_id: "student_partial",
        benefactor_id: null,
      };

      (updatePaymentIntentStatus as jest.Mock).mockResolvedValue(undefined);
      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_partial" });
      mockPrisma.stripePaymentIntent.findUnique.mockResolvedValue(stripeIntent);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([invoice]);
      mockPrisma.paymentRecord.findFirst.mockResolvedValue(null);
      mockPrisma.paymentRecord.create.mockResolvedValue({
        id: "pr_partial",
        payment_number: "P-2026-00001",
      });

      await processWebhookEvent(event as any);

      // Invoice should remain SENT (not PAID) since only partial payment
      expect(mockPrisma.trainingInvoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "inv_partial" },
          data: expect.objectContaining({
            status: InvoiceStatus.SENT, // Remains SENT
            paid_at: undefined, // Not set because not fully paid
          }),
        })
      );
    });

    it("should handle null invoice_ids array", async () => {
      const event = {
        id: "evt_null_invoices",
        type: "payment_intent.succeeded",
        api_version: "2023-10-16",
        data: {
          object: {
            id: "pi_null_invoices",
            status: "succeeded",
            amount: 10000,
            amount_received: 10000,
          },
        },
      };

      const stripeIntent = {
        id: "local_null",
        stripe_payment_intent_id: "pi_null_invoices",
        amount: new Decimal(100),
        status: StripePaymentStatus.SUCCEEDED,
        payment_type: StripePaymentType.ONLINE,
        invoice_ids: null, // Null instead of empty array
        stripe_customer_id: "sc_null",
        payment_record_id: null,
        stripe_customer: {
          id: "sc_null",
          stripe_customer_id: "cus_null",
          student_id: "student_null",
          benefactor_id: null,
        },
      };

      (updatePaymentIntentStatus as jest.Mock).mockResolvedValue(undefined);
      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_null" });
      mockPrisma.stripePaymentIntent.findUnique.mockResolvedValue(stripeIntent);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);
      mockPrisma.paymentRecord.findFirst.mockResolvedValue(null);
      mockPrisma.paymentRecord.create.mockResolvedValue({
        id: "pr_null",
        payment_number: "P-2026-00001",
      });

      // Should not throw
      await expect(processWebhookEvent(event as any)).resolves.not.toThrow();
    });

    it("should handle unrecognized event types gracefully", async () => {
      const event = {
        id: "evt_unknown",
        type: "unknown.event.type",
        api_version: "2023-10-16",
        data: { object: {} },
      };

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_unknown" });

      await processWebhookEvent(event as any);

      // Should log debug message and complete successfully
      expect(logger.debug).toHaveBeenCalledWith(
        expect.stringContaining("Unhandled webhook event type")
      );
      expect(mockPrisma.stripeWebhookEvent.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            processed: true,
          }),
        })
      );
    });
  });

  describe("handleCheckoutSessionCompleted (standalone invoices)", () => {
    const createCheckoutEvent = (metadata: Record<string, string> = {}, overrides: Record<string, unknown> = {}) => ({
      id: "evt_checkout",
      type: "checkout.session.completed",
      api_version: "2023-10-16",
      data: {
        object: {
          id: "cs_test_123",
          amount_total: 10000, // 100.00 EUR in cents
          payment_intent: "pi_standalone_123",
          metadata: {
            source: "babm_standalone",
            invoice_id: "inv_standalone_1",
            business_id: "biz_1",
            ...metadata,
          },
          ...overrides,
        },
      },
    });

    beforeEach(() => {
      mockRecordPaymentService.mockReset();
      mockRecordPaymentService.mockResolvedValue({
        invoice: { id: "inv_standalone_1" },
        amountPaid: 100,
      });
    });

    it("should call recordPaymentService for standalone invoice checkout", async () => {
      const event = createCheckoutEvent();

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_checkout" });

      await processWebhookEvent(event as any);

      expect(mockRecordPaymentService).toHaveBeenCalledWith({
        invoiceId: "inv_standalone_1",
        businessId: "biz_1",
        amount: 100, // 10000 cents / 100
        paymentMethod: "stripe",
        paymentReference: "pi_standalone_123",
        paymentProvider: "stripe",
        externalPaymentId: "cs_test_123",
      });
    });

    it("should skip non-standalone checkout sessions", async () => {
      const event = createCheckoutEvent({ source: "other_source" });

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_other" });

      await processWebhookEvent(event as any);

      expect(mockRecordPaymentService).not.toHaveBeenCalled();
      expect(logger.debug).toHaveBeenCalledWith(
        expect.stringContaining("not a standalone invoice")
      );
    });

    it("should skip checkout sessions without metadata source", async () => {
      const event = {
        id: "evt_no_source",
        type: "checkout.session.completed",
        api_version: "2023-10-16",
        data: {
          object: {
            id: "cs_no_source",
            amount_total: 5000,
            payment_intent: "pi_no_source",
            metadata: {},
          },
        },
      };

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_no_source" });

      await processWebhookEvent(event as any);

      expect(mockRecordPaymentService).not.toHaveBeenCalled();
    });

    it("should warn and skip when invoice_id is missing", async () => {
      const event = createCheckoutEvent({ invoice_id: "" });

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_no_inv" });

      await processWebhookEvent(event as any);

      expect(mockRecordPaymentService).not.toHaveBeenCalled();
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringContaining("missing invoice_id or business_id")
      );
    });

    it("should warn and skip when business_id is missing", async () => {
      const event = createCheckoutEvent({ business_id: "" });

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_no_biz" });

      await processWebhookEvent(event as any);

      expect(mockRecordPaymentService).not.toHaveBeenCalled();
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringContaining("missing invoice_id or business_id")
      );
    });

    it("should warn and skip when amount_total is zero", async () => {
      const event = createCheckoutEvent({}, { amount_total: 0 });

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_zero" });

      await processWebhookEvent(event as any);

      expect(mockRecordPaymentService).not.toHaveBeenCalled();
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringContaining("has no amount_total")
      );
    });

    it("should warn and skip when amount_total is null", async () => {
      const event = createCheckoutEvent({}, { amount_total: null });

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_null_amt" });

      await processWebhookEvent(event as any);

      expect(mockRecordPaymentService).not.toHaveBeenCalled();
    });

    it("should handle already-paid invoice gracefully (no balance due)", async () => {
      const event = createCheckoutEvent();

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_dupe" });

      mockRecordPaymentService.mockRejectedValue(new Error("Invoice has no balance due"));

      const result = await processWebhookEvent(event as any);

      // Should not throw — the error is caught and logged
      expect(result.processed).toBe(true);
      expect(logger.info).toHaveBeenCalledWith(
        expect.stringContaining("already fully paid")
      );
    });

    it("should use session.id as payment reference when payment_intent is null", async () => {
      const event = createCheckoutEvent({}, { payment_intent: null });

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_no_pi" });

      await processWebhookEvent(event as any);

      expect(mockRecordPaymentService).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentReference: "cs_test_123", // Falls back to session.id
          externalPaymentId: "cs_test_123",
        })
      );
    });

    it("should extract payment_intent id from object reference", async () => {
      const event = createCheckoutEvent({}, {
        payment_intent: { id: "pi_from_object" },
      });

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_obj_pi" });

      await processWebhookEvent(event as any);

      expect(mockRecordPaymentService).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentReference: "pi_from_object",
        })
      );
    });

    it("should rethrow non-idempotent errors from recordPaymentService", async () => {
      const event = createCheckoutEvent();

      mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({ id: "wh_err" });

      mockRecordPaymentService.mockRejectedValue(new Error("Database connection failed"));

      const result = await processWebhookEvent(event as any);

      // processWebhookEvent catches all errors and marks as failed
      expect(result.processed).toBe(false);
      expect(result.message).toBe("Database connection failed");
    });
  });
});
