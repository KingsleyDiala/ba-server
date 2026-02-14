/**
 * PayPal Payment Service Tests
 * Tests for order creation, capture, reconciliation, and webhook handling
 */

import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { StandaloneInvoiceStatus } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";

// Mock validatePayPalEnabled and paypalRequest
const mockValidatePayPalEnabled = jest.fn();
const mockPaypalRequest = jest.fn();

jest.unstable_mockModule("../../../../src/services/paypal/paypal-client.js", () => ({
  __esModule: true,
  validatePayPalEnabled: mockValidatePayPalEnabled,
  paypalRequest: mockPaypalRequest,
}));

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock app error
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  AppError: class AppError extends Error {
    statusCode: number;
    constructor(message: string, statusCode: number = 500) {
      super(message);
      this.name = "AppError";
      this.statusCode = statusCode;
    }
  },
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

// Mock prisma client
const mockInvoiceFindUnique = jest.fn();
const mockInvoiceUpdate = jest.fn();
const mockAuditLogCreate = jest.fn();

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    standaloneInvoice: {
      findUnique: mockInvoiceFindUnique,
      update: mockInvoiceUpdate,
    },
    standaloneInvoiceAuditLog: {
      create: mockAuditLogCreate,
    },
  },
}));

// Import after mocking
const { createPayPalOrder, capturePayPalOrder, getPayPalOrderStatus, processPayPalWebhook } =
  await import("../../../../src/services/paypal/paypal-payment-service.js");

describe("PayPal Payment Service Tests", () => {
  const mockBusinessId = "business-123";
  const mockInvoiceId = "invoice-456";

  const mockInvoice = {
    id: mockInvoiceId,
    business_id: mockBusinessId,
    status: StandaloneInvoiceStatus.SENT,
    total_amount: new Decimal(150.0),
    balance_due: new Decimal(150.0),
    amount_paid: new Decimal(0),
    currency: "EUR",
    invoice_number_formatted: "INV-2024-00001",
    invoice_prefix: "INV",
    invoice_year: 2024,
    invoice_sequence: 1,
    deleted_at: null,
    business: {
      name: "Test Driving School",
    },
    customer: {
      first_name: "Max",
      last_name: "Mustermann",
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockValidatePayPalEnabled.mockResolvedValue(undefined);
  });

  describe("createPayPalOrder", () => {
    const createOrderInput = {
      invoiceId: mockInvoiceId,
      businessId: mockBusinessId,
      returnUrl: "https://example.com/success",
      cancelUrl: "https://example.com/cancel",
    };

    it("should create a PayPal order successfully", async () => {
      mockInvoiceFindUnique.mockResolvedValue(mockInvoice);
      mockPaypalRequest.mockResolvedValue({
        id: "order-789",
        status: "CREATED",
        links: [
          { rel: "self", href: "https://api.paypal.com/orders/order-789" },
          { rel: "payer-action", href: "https://www.paypal.com/checkoutnow?token=order-789" },
        ],
        purchase_units: [
          {
            reference_id: mockInvoiceId,
            amount: { currency_code: "EUR", value: "150.00" },
          },
        ],
      });
      mockInvoiceUpdate.mockResolvedValue(mockInvoice);

      const result = await createPayPalOrder(createOrderInput);

      expect(result).toEqual({
        orderId: "order-789",
        approvalUrl: "https://www.paypal.com/checkoutnow?token=order-789",
        expiresAt: expect.any(Date),
        amount: 150,
      });

      // Verify PayPal API was called correctly
      expect(mockPaypalRequest).toHaveBeenCalledWith(
        mockBusinessId,
        "/v2/checkout/orders",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            intent: "CAPTURE",
            purchase_units: expect.arrayContaining([
              expect.objectContaining({
                reference_id: mockInvoiceId,
                description: expect.stringContaining("INV-2024-00001"),
                amount: {
                  currency_code: "EUR",
                  value: "150.00",
                },
              }),
            ]),
          }),
        })
      );
    });

    it("should format amount with 2 decimal places", async () => {
      mockInvoiceFindUnique.mockResolvedValue({
        ...mockInvoice,
        balance_due: new Decimal(99.9), // Single decimal
      });
      mockPaypalRequest.mockResolvedValue({
        id: "order-789",
        status: "CREATED",
        links: [{ rel: "payer-action", href: "https://paypal.com" }],
        purchase_units: [{ amount: { currency_code: "EUR", value: "99.90" } }],
      });
      mockInvoiceUpdate.mockResolvedValue(mockInvoice);

      await createPayPalOrder(createOrderInput);

      expect(mockPaypalRequest).toHaveBeenCalledWith(
        mockBusinessId,
        "/v2/checkout/orders",
        expect.objectContaining({
          body: expect.objectContaining({
            purchase_units: expect.arrayContaining([
              expect.objectContaining({
                amount: { currency_code: "EUR", value: "99.90" },
              }),
            ]),
          }),
        })
      );
    });

    it("should throw NotFoundError when invoice not found", async () => {
      mockInvoiceFindUnique.mockResolvedValue(null);

      await expect(createPayPalOrder(createOrderInput)).rejects.toThrow("Invoice not found");
    });

    it("should throw error when invoice is already paid", async () => {
      mockInvoiceFindUnique.mockResolvedValue({
        ...mockInvoice,
        status: StandaloneInvoiceStatus.PAID,
      });

      await expect(createPayPalOrder(createOrderInput)).rejects.toThrow("Invoice is already paid");
    });

    it("should throw error when invoice is voided", async () => {
      mockInvoiceFindUnique.mockResolvedValue({
        ...mockInvoice,
        status: StandaloneInvoiceStatus.VOID,
      });

      await expect(createPayPalOrder(createOrderInput)).rejects.toThrow("Invoice is voided");
    });

    it("should throw error when balance is zero", async () => {
      mockInvoiceFindUnique.mockResolvedValue({
        ...mockInvoice,
        balance_due: new Decimal(0),
      });

      await expect(createPayPalOrder(createOrderInput)).rejects.toThrow(
        "Invoice has no balance due"
      );
    });

    it("should throw error when balance is negative", async () => {
      mockInvoiceFindUnique.mockResolvedValue({
        ...mockInvoice,
        balance_due: new Decimal(-10),
      });

      await expect(createPayPalOrder(createOrderInput)).rejects.toThrow(
        "Invoice has no balance due"
      );
    });

    it("should throw error when approval URL not found", async () => {
      mockInvoiceFindUnique.mockResolvedValue(mockInvoice);
      mockPaypalRequest.mockResolvedValue({
        id: "order-789",
        status: "CREATED",
        links: [{ rel: "self", href: "https://api.paypal.com/orders/order-789" }],
        purchase_units: [],
      });

      await expect(createPayPalOrder(createOrderInput)).rejects.toThrow(
        "Failed to get PayPal approval URL"
      );
    });

    it("should use total_amount when balance_due is null", async () => {
      mockInvoiceFindUnique.mockResolvedValue({
        ...mockInvoice,
        balance_due: null,
        total_amount: new Decimal(200.0),
      });
      mockPaypalRequest.mockResolvedValue({
        id: "order-789",
        status: "CREATED",
        links: [{ rel: "payer-action", href: "https://paypal.com" }],
        purchase_units: [{ amount: { currency_code: "EUR", value: "200.00" } }],
      });
      mockInvoiceUpdate.mockResolvedValue(mockInvoice);

      const result = await createPayPalOrder(createOrderInput);

      expect(result.amount).toBe(200);
    });

    it("should construct invoice number when formatted not available", async () => {
      mockInvoiceFindUnique.mockResolvedValue({
        ...mockInvoice,
        invoice_number_formatted: null,
      });
      mockPaypalRequest.mockResolvedValue({
        id: "order-789",
        status: "CREATED",
        links: [{ rel: "payer-action", href: "https://paypal.com" }],
        purchase_units: [],
      });
      mockInvoiceUpdate.mockResolvedValue(mockInvoice);

      await createPayPalOrder(createOrderInput);

      expect(mockPaypalRequest).toHaveBeenCalledWith(
        mockBusinessId,
        "/v2/checkout/orders",
        expect.objectContaining({
          body: expect.objectContaining({
            purchase_units: expect.arrayContaining([
              expect.objectContaining({
                description: expect.stringContaining("INV-2024-00001"),
              }),
            ]),
          }),
        })
      );
    });

    it("should include idempotency key in request", async () => {
      mockInvoiceFindUnique.mockResolvedValue(mockInvoice);
      mockPaypalRequest.mockResolvedValue({
        id: "order-789",
        status: "CREATED",
        links: [{ rel: "payer-action", href: "https://paypal.com" }],
        purchase_units: [],
      });
      mockInvoiceUpdate.mockResolvedValue(mockInvoice);

      await createPayPalOrder(createOrderInput);

      expect(mockPaypalRequest).toHaveBeenCalledWith(
        mockBusinessId,
        "/v2/checkout/orders",
        expect.objectContaining({
          headers: expect.objectContaining({
            "PayPal-Request-Id": expect.stringContaining(mockInvoiceId),
          }),
        })
      );
    });

    it("should validate PayPal is enabled before creating order", async () => {
      mockInvoiceFindUnique.mockResolvedValue(mockInvoice);
      mockPaypalRequest.mockResolvedValue({
        id: "order-789",
        status: "CREATED",
        links: [{ rel: "payer-action", href: "https://paypal.com" }],
        purchase_units: [],
      });
      mockInvoiceUpdate.mockResolvedValue(mockInvoice);

      await createPayPalOrder(createOrderInput);

      expect(mockValidatePayPalEnabled).toHaveBeenCalledWith(mockBusinessId);
    });
  });

  describe("capturePayPalOrder", () => {
    const mockOrderId = "order-789";

    it("should capture an approved order successfully", async () => {
      // Get order details
      mockPaypalRequest
        .mockResolvedValueOnce({
          id: mockOrderId,
          status: "APPROVED",
          purchase_units: [
            {
              reference_id: mockInvoiceId,
              amount: { currency_code: "EUR", value: "150.00" },
            },
          ],
        })
        // Capture order
        .mockResolvedValueOnce({
          id: mockOrderId,
          status: "COMPLETED",
          purchase_units: [
            {
              payments: {
                captures: [
                  {
                    id: "capture-123",
                    status: "COMPLETED",
                    amount: { currency_code: "EUR", value: "150.00" },
                  },
                ],
              },
            },
          ],
        });

      mockInvoiceFindUnique.mockResolvedValue({
        ...mockInvoice,
        amount_paid: new Decimal(0),
      });
      mockInvoiceUpdate.mockResolvedValue(mockInvoice);
      mockAuditLogCreate.mockResolvedValue({});

      const result = await capturePayPalOrder(mockOrderId, mockBusinessId);

      expect(result).toEqual({
        success: true,
        invoiceId: mockInvoiceId,
        amount: 150,
        captureId: "capture-123",
      });
    });

    it("should return success if order already completed", async () => {
      mockPaypalRequest.mockResolvedValue({
        id: mockOrderId,
        status: "COMPLETED",
        purchase_units: [
          {
            reference_id: mockInvoiceId,
            amount: { currency_code: "EUR", value: "150.00" },
          },
        ],
      });

      const result = await capturePayPalOrder(mockOrderId, mockBusinessId);

      expect(result).toEqual({
        success: true,
        invoiceId: mockInvoiceId,
        amount: 150,
        captureId: mockOrderId,
      });

      // Should not call capture endpoint
      expect(mockPaypalRequest).toHaveBeenCalledTimes(1);
    });

    it("should throw error when capture fails", async () => {
      mockPaypalRequest
        .mockResolvedValueOnce({
          id: mockOrderId,
          status: "APPROVED",
          purchase_units: [
            {
              reference_id: mockInvoiceId,
              amount: { currency_code: "EUR", value: "150.00" },
            },
          ],
        })
        .mockResolvedValueOnce({
          id: mockOrderId,
          status: "COMPLETED",
          purchase_units: [
            {
              payments: {
                captures: [
                  {
                    id: "capture-123",
                    status: "DECLINED",
                    amount: { currency_code: "EUR", value: "150.00" },
                  },
                ],
              },
            },
          ],
        });

      await expect(capturePayPalOrder(mockOrderId, mockBusinessId)).rejects.toThrow(
        "PayPal payment capture failed"
      );
    });

    it("should throw error when no capture details returned", async () => {
      mockPaypalRequest
        .mockResolvedValueOnce({
          id: mockOrderId,
          status: "APPROVED",
          purchase_units: [{ reference_id: mockInvoiceId }],
        })
        .mockResolvedValueOnce({
          id: mockOrderId,
          status: "COMPLETED",
          purchase_units: [
            {
              payments: {
                captures: [],
              },
            },
          ],
        });

      await expect(capturePayPalOrder(mockOrderId, mockBusinessId)).rejects.toThrow(
        "PayPal payment capture failed"
      );
    });

    it("should update invoice to PAID status when fully paid", async () => {
      mockPaypalRequest
        .mockResolvedValueOnce({
          id: mockOrderId,
          status: "APPROVED",
          purchase_units: [
            {
              reference_id: mockInvoiceId,
              amount: { currency_code: "EUR", value: "150.00" },
            },
          ],
        })
        .mockResolvedValueOnce({
          id: mockOrderId,
          status: "COMPLETED",
          purchase_units: [
            {
              payments: {
                captures: [
                  {
                    id: "capture-123",
                    status: "COMPLETED",
                    amount: { currency_code: "EUR", value: "150.00" },
                  },
                ],
              },
            },
          ],
        });

      mockInvoiceFindUnique.mockResolvedValue({
        ...mockInvoice,
        amount_paid: new Decimal(0),
        total_amount: new Decimal(150),
      });
      mockInvoiceUpdate.mockResolvedValue(mockInvoice);
      mockAuditLogCreate.mockResolvedValue({});

      await capturePayPalOrder(mockOrderId, mockBusinessId);

      expect(mockInvoiceUpdate).toHaveBeenCalledWith({
        where: { id: mockInvoiceId },
        data: expect.objectContaining({
          status: StandaloneInvoiceStatus.PAID,
          paid_at: expect.any(Date),
          payment_method: "PayPal",
          payment_reference: "capture-123",
        }),
      });
    });

    it("should update invoice to PARTIAL status when partially paid", async () => {
      mockPaypalRequest
        .mockResolvedValueOnce({
          id: mockOrderId,
          status: "APPROVED",
          purchase_units: [
            {
              reference_id: mockInvoiceId,
              amount: { currency_code: "EUR", value: "50.00" },
            },
          ],
        })
        .mockResolvedValueOnce({
          id: mockOrderId,
          status: "COMPLETED",
          purchase_units: [
            {
              payments: {
                captures: [
                  {
                    id: "capture-123",
                    status: "COMPLETED",
                    amount: { currency_code: "EUR", value: "50.00" },
                  },
                ],
              },
            },
          ],
        });

      mockInvoiceFindUnique.mockResolvedValue({
        ...mockInvoice,
        amount_paid: new Decimal(0),
        total_amount: new Decimal(150),
      });
      mockInvoiceUpdate.mockResolvedValue(mockInvoice);
      mockAuditLogCreate.mockResolvedValue({});

      await capturePayPalOrder(mockOrderId, mockBusinessId);

      expect(mockInvoiceUpdate).toHaveBeenCalledWith({
        where: { id: mockInvoiceId },
        data: expect.objectContaining({
          status: StandaloneInvoiceStatus.PARTIAL,
          paid_at: null,
        }),
      });
    });

    it("should skip update if invoice already paid", async () => {
      mockPaypalRequest
        .mockResolvedValueOnce({
          id: mockOrderId,
          status: "APPROVED",
          purchase_units: [
            {
              reference_id: mockInvoiceId,
              amount: { currency_code: "EUR", value: "150.00" },
            },
          ],
        })
        .mockResolvedValueOnce({
          id: mockOrderId,
          status: "COMPLETED",
          purchase_units: [
            {
              payments: {
                captures: [
                  {
                    id: "capture-123",
                    status: "COMPLETED",
                    amount: { currency_code: "EUR", value: "150.00" },
                  },
                ],
              },
            },
          ],
        });

      mockInvoiceFindUnique.mockResolvedValue({
        ...mockInvoice,
        status: StandaloneInvoiceStatus.PAID,
      });

      await capturePayPalOrder(mockOrderId, mockBusinessId);

      expect(mockInvoiceUpdate).not.toHaveBeenCalled();
    });

    it("should create audit log on payment", async () => {
      mockPaypalRequest
        .mockResolvedValueOnce({
          id: mockOrderId,
          status: "APPROVED",
          purchase_units: [
            {
              reference_id: mockInvoiceId,
              amount: { currency_code: "EUR", value: "150.00" },
            },
          ],
        })
        .mockResolvedValueOnce({
          id: mockOrderId,
          status: "COMPLETED",
          purchase_units: [
            {
              payments: {
                captures: [
                  {
                    id: "capture-123",
                    status: "COMPLETED",
                    amount: { currency_code: "EUR", value: "150.00" },
                  },
                ],
              },
            },
          ],
        });

      mockInvoiceFindUnique.mockResolvedValue(mockInvoice);
      mockInvoiceUpdate.mockResolvedValue(mockInvoice);
      mockAuditLogCreate.mockResolvedValue({});

      await capturePayPalOrder(mockOrderId, mockBusinessId);

      expect(mockAuditLogCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          invoice_id: mockInvoiceId,
          action: "PAYMENT_RECORDED",
          new_values: expect.objectContaining({
            payment_method: "PayPal",
            paypal_order_id: mockOrderId,
            paypal_capture_id: "capture-123",
          }),
        }),
      });
    });
  });

  describe("getPayPalOrderStatus", () => {
    it("should return order status", async () => {
      mockPaypalRequest.mockResolvedValue({
        id: "order-789",
        status: "APPROVED",
        purchase_units: [
          {
            reference_id: mockInvoiceId,
            amount: { currency_code: "EUR", value: "150.00" },
          },
        ],
      });

      const result = await getPayPalOrderStatus("order-789", mockBusinessId);

      expect(result).toEqual({
        orderId: "order-789",
        status: "APPROVED",
        amount: 150,
        currency: "EUR",
        invoiceId: mockInvoiceId,
      });
    });

    it("should validate PayPal is enabled", async () => {
      mockPaypalRequest.mockResolvedValue({
        id: "order-789",
        status: "CREATED",
        purchase_units: [{ amount: { currency_code: "EUR", value: "100.00" } }],
      });

      await getPayPalOrderStatus("order-789", mockBusinessId);

      expect(mockValidatePayPalEnabled).toHaveBeenCalledWith(mockBusinessId);
    });

    it("should handle missing purchase unit data gracefully", async () => {
      mockPaypalRequest.mockResolvedValue({
        id: "order-789",
        status: "CREATED",
        purchase_units: [],
      });

      const result = await getPayPalOrderStatus("order-789", mockBusinessId);

      expect(result).toEqual({
        orderId: "order-789",
        status: "CREATED",
        amount: 0,
        currency: "EUR",
        invoiceId: null,
      });
    });
  });

  describe("processPayPalWebhook", () => {
    describe("CHECKOUT.ORDER.APPROVED event", () => {
      it("should capture order when approved", async () => {
        // Mock the capture flow
        mockPaypalRequest
          .mockResolvedValueOnce({
            id: "order-789",
            status: "APPROVED",
            purchase_units: [
              {
                reference_id: mockInvoiceId,
                amount: { currency_code: "EUR", value: "150.00" },
              },
            ],
          })
          .mockResolvedValueOnce({
            id: "order-789",
            status: "COMPLETED",
            purchase_units: [
              {
                payments: {
                  captures: [
                    {
                      id: "capture-123",
                      status: "COMPLETED",
                      amount: { currency_code: "EUR", value: "150.00" },
                    },
                  ],
                },
              },
            ],
          });

        mockInvoiceFindUnique.mockResolvedValue(mockInvoice);
        mockInvoiceUpdate.mockResolvedValue(mockInvoice);
        mockAuditLogCreate.mockResolvedValue({});

        const result = await processPayPalWebhook(mockBusinessId, "CHECKOUT.ORDER.APPROVED", {
          id: "order-789",
        });

        expect(result.processed).toBe(true);
      });

      it("should handle missing order ID", async () => {
        const result = await processPayPalWebhook(mockBusinessId, "CHECKOUT.ORDER.APPROVED", {});

        expect(result.processed).toBe(false);
      });
    });

    describe("PAYMENT.CAPTURE.COMPLETED event", () => {
      it("should record payment from capture event", async () => {
        mockInvoiceFindUnique.mockResolvedValue(mockInvoice);
        mockInvoiceUpdate.mockResolvedValue(mockInvoice);
        mockAuditLogCreate.mockResolvedValue({});

        const result = await processPayPalWebhook(mockBusinessId, "PAYMENT.CAPTURE.COMPLETED", {
          id: "capture-456",
          custom_id: mockInvoiceId,
          amount: { value: "150.00" },
          supplementary_data: {
            related_ids: { order_id: "order-789" },
          },
        });

        expect(result.processed).toBe(true);
      });

      it("should handle missing custom_id", async () => {
        const result = await processPayPalWebhook(mockBusinessId, "PAYMENT.CAPTURE.COMPLETED", {
          id: "capture-456",
          amount: { value: "150.00" },
        });

        expect(result.processed).toBe(false);
      });

      it("should handle missing amount", async () => {
        const result = await processPayPalWebhook(mockBusinessId, "PAYMENT.CAPTURE.COMPLETED", {
          id: "capture-456",
          custom_id: mockInvoiceId,
        });

        expect(result.processed).toBe(false);
      });
    });

    describe("PAYMENT.CAPTURE.DENIED event", () => {
      it("should log denied payment without processing", async () => {
        const result = await processPayPalWebhook(mockBusinessId, "PAYMENT.CAPTURE.DENIED", {
          id: "capture-456",
        });

        expect(result.processed).toBe(true);
        expect(result.message).toContain("Event logged");
      });
    });

    describe("PAYMENT.CAPTURE.REFUNDED event", () => {
      it("should log refund without processing", async () => {
        const result = await processPayPalWebhook(mockBusinessId, "PAYMENT.CAPTURE.REFUNDED", {
          id: "capture-456",
        });

        expect(result.processed).toBe(true);
        expect(result.message).toContain("Event logged");
      });
    });

    describe("Unknown events", () => {
      it("should return unprocessed for unknown event types", async () => {
        const result = await processPayPalWebhook(mockBusinessId, "UNKNOWN.EVENT.TYPE", {
          id: "something",
        });

        expect(result.processed).toBe(false);
        expect(result.message).toContain("Unhandled event type");
      });
    });
  });

  describe("Currency Formatting Edge Cases", () => {
    it("should handle very small amounts", async () => {
      mockInvoiceFindUnique.mockResolvedValue({
        ...mockInvoice,
        balance_due: new Decimal(0.01),
      });
      mockPaypalRequest.mockResolvedValue({
        id: "order-789",
        status: "CREATED",
        links: [{ rel: "payer-action", href: "https://paypal.com" }],
        purchase_units: [{ amount: { currency_code: "EUR", value: "0.01" } }],
      });
      mockInvoiceUpdate.mockResolvedValue(mockInvoice);

      const result = await createPayPalOrder({
        invoiceId: mockInvoiceId,
        businessId: mockBusinessId,
        returnUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      });

      expect(result.amount).toBe(0.01);
    });

    it("should handle large amounts", async () => {
      mockInvoiceFindUnique.mockResolvedValue({
        ...mockInvoice,
        balance_due: new Decimal(99999.99),
      });
      mockPaypalRequest.mockResolvedValue({
        id: "order-789",
        status: "CREATED",
        links: [{ rel: "payer-action", href: "https://paypal.com" }],
        purchase_units: [{ amount: { currency_code: "EUR", value: "99999.99" } }],
      });
      mockInvoiceUpdate.mockResolvedValue(mockInvoice);

      const result = await createPayPalOrder({
        invoiceId: mockInvoiceId,
        businessId: mockBusinessId,
        returnUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      });

      expect(result.amount).toBe(99999.99);
    });

    it("should round amounts correctly", async () => {
      mockInvoiceFindUnique.mockResolvedValue({
        ...mockInvoice,
        balance_due: new Decimal(99.999), // Will be rounded to 100.00
      });
      mockPaypalRequest.mockResolvedValue({
        id: "order-789",
        status: "CREATED",
        links: [{ rel: "payer-action", href: "https://paypal.com" }],
        purchase_units: [{ amount: { currency_code: "EUR", value: "100.00" } }],
      });
      mockInvoiceUpdate.mockResolvedValue(mockInvoice);

      await createPayPalOrder({
        invoiceId: mockInvoiceId,
        businessId: mockBusinessId,
        returnUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      });

      expect(mockPaypalRequest).toHaveBeenCalledWith(
        mockBusinessId,
        "/v2/checkout/orders",
        expect.objectContaining({
          body: expect.objectContaining({
            purchase_units: expect.arrayContaining([
              expect.objectContaining({
                amount: { currency_code: "EUR", value: "100.00" },
              }),
            ]),
          }),
        })
      );
    });
  });
});
