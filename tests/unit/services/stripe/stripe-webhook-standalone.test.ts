/**
 * Stripe Webhook - Standalone Invoice Tests
 *
 * Tests the checkout.session.completed handler for standalone invoices:
 * - Routes standalone events to recordPaymentService
 * - Ignores non-standalone checkout sessions
 * - Handles missing metadata gracefully
 * - Handles already-paid invoices (duplicate webhooks)
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import type Stripe from "stripe";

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

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock crypto-utils
jest.unstable_mockModule("../../../../src/utils/crypto-utils.js", () => ({
  decrypt: jest.fn().mockReturnValue("whsec_test_secret"),
  encrypt: jest.fn().mockReturnValue("encrypted_value"),
}));

// Mock logger
const mockLogger = {
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
};
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  logger: mockLogger,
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
  LedgerEntryType: {
    PAYMENT_RECEIVED: "PAYMENT_RECEIVED",
  },
  LedgerReferenceType: {
    PAYMENT_RECORD: "PAYMENT_RECORD",
  },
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

// Mock i18next
jest.unstable_mockModule("../../../../src/config/i18n.js", () => ({
  __esModule: true,
  default: { t: jest.fn((key: string) => key) },
}));

// Mock standalone payment service
const mockRecordPaymentService = jest.fn();
jest.unstable_mockModule(
  "../../../../src/services/db/standalone/standalonePaymentService.js",
  () => ({
    recordPaymentService: mockRecordPaymentService,
  })
);

// Mock appError
const { AppError } = await import("../../../../src/middleware/appError.js");

// Import the service under test
const { processWebhookEvent } = await import(
  "../../../../src/services/stripe/stripe-webhook-service.js"
);

// Helper to create a mock Stripe event
function createCheckoutEvent(
  metadata: Record<string, string> | null,
  amountTotal: number | null = 5000
): Stripe.Event {
  return {
    id: "evt_test_123",
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_test_session_123",
        amount_total: amountTotal,
        payment_intent: "pi_test_123",
        metadata: metadata || {},
      } as unknown as Stripe.Checkout.Session,
    },
    api_version: "2025-12-15.clover",
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    object: "event",
    pending_webhooks: 0,
    request: null,
  } as Stripe.Event;
}

describe("Stripe Webhook - Standalone Invoice (checkout.session.completed)", () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // Default: event not yet processed (idempotency check passes)
    mockPrisma.stripeWebhookEvent.findUnique.mockResolvedValue(null);
    mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({
      id: "wh_1",
      event_id: "evt_test_123",
      event_type: "checkout.session.completed",
      processed: false,
    });
    mockPrisma.stripeWebhookEvent.update.mockResolvedValue({
      id: "wh_1",
      processed: true,
    });

  });

  it("should call recordPaymentService for standalone checkout session", async () => {
    mockRecordPaymentService.mockResolvedValue({
      invoice: { id: "inv_123", status: "PAID" },
      amountPaid: 50,
    });

    const event = createCheckoutEvent({
      source: "babm_standalone",
      invoice_id: "inv_123",
      business_id: "biz_456",
      customer_id: "cust_789",
    });

    const result = await processWebhookEvent(event);

    expect(result.processed).toBe(true);
    expect(mockRecordPaymentService).toHaveBeenCalledWith({
      invoiceId: "inv_123",
      businessId: "biz_456",
      amount: 50,
      paymentMethod: "stripe",
      paymentReference: "pi_test_123",
      paymentProvider: "stripe",
      externalPaymentId: "cs_test_session_123",
    });
  });

  it("should NOT call recordPaymentService for non-standalone checkout session", async () => {
    const event = createCheckoutEvent({
      source: "training",
      invoice_id: "inv_999",
    });

    const result = await processWebhookEvent(event);

    expect(result.processed).toBe(true);
    expect(mockRecordPaymentService).not.toHaveBeenCalled();
    expect(mockLogger.debug).toHaveBeenCalledWith(
      expect.stringContaining("not a standalone invoice")
    );
  });

  it("should handle missing metadata gracefully", async () => {
    const event = createCheckoutEvent({
      source: "babm_standalone",
      // Missing invoice_id and business_id
    });

    const result = await processWebhookEvent(event);

    expect(result.processed).toBe(true);
    expect(mockRecordPaymentService).not.toHaveBeenCalled();
    expect(mockLogger.warn).toHaveBeenCalledWith(
      expect.stringContaining("missing invoice_id or business_id")
    );
  });

  it("should handle already-paid invoice gracefully (duplicate webhook)", async () => {
    mockRecordPaymentService.mockRejectedValue(
      new AppError("Invoice has no balance due", 400)
    );

    const event = createCheckoutEvent({
      source: "babm_standalone",
      invoice_id: "inv_123",
      business_id: "biz_456",
    });

    // Should not throw
    const result = await processWebhookEvent(event);

    expect(result.processed).toBe(true);
    expect(mockLogger.info).toHaveBeenCalledWith(
      expect.stringContaining("already fully paid")
    );
  });

  it("should use session.id as payment reference when payment_intent is null", async () => {
    mockRecordPaymentService.mockResolvedValue({
      invoice: { id: "inv_123", status: "PAID" },
      amountPaid: 25,
    });

    const event: Stripe.Event = {
      id: "evt_test_456",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_no_pi",
          amount_total: 2500,
          payment_intent: null,
          metadata: {
            source: "babm_standalone",
            invoice_id: "inv_123",
            business_id: "biz_456",
          },
        } as unknown as Stripe.Checkout.Session,
      },
      api_version: "2025-12-15.clover",
      created: Math.floor(Date.now() / 1000),
      livemode: false,
      object: "event",
      pending_webhooks: 0,
      request: null,
    } as Stripe.Event;

    mockPrisma.stripeWebhookEvent.upsert.mockResolvedValue({
      id: "wh_2",
      event_id: "evt_test_456",
      event_type: "checkout.session.completed",
      processed: false,
    });

    await processWebhookEvent(event);

    expect(mockRecordPaymentService).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentReference: "cs_test_no_pi",
      })
    );
  });

  it("should skip checkout session with zero amount", async () => {
    const event = createCheckoutEvent(
      {
        source: "babm_standalone",
        invoice_id: "inv_123",
        business_id: "biz_456",
      },
      0
    );

    const result = await processWebhookEvent(event);

    expect(result.processed).toBe(true);
    expect(mockRecordPaymentService).not.toHaveBeenCalled();
    expect(mockLogger.warn).toHaveBeenCalledWith(
      expect.stringContaining("no amount_total")
    );
  });
});
