/**
 * PayPal Payment Service
 * Handles PayPal payment creation and processing for standalone invoices
 */

import prisma from "../../prismaClient.js";
import { StandaloneInvoiceStatus } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { paypalRequest, validatePayPalEnabled } from "./paypal-client.js";
import { AppError, NotFoundError } from "../../middleware/appError.js";
import { logger } from "../../utils/logger.js";

// ============================================================
// Types
// ============================================================

export interface CreatePayPalOrderInput {
  invoiceId: string;
  businessId: string;
  returnUrl: string;
  cancelUrl: string;
}

export interface PayPalOrderResult {
  orderId: string;
  approvalUrl: string;
  expiresAt: Date;
  amount: number;
}

interface PayPalOrder {
  id: string;
  status: string;
  links: Array<{
    href: string;
    rel: string;
    method: string;
  }>;
  purchase_units: Array<{
    reference_id?: string;
    custom_id?: string;
    amount: {
      currency_code: string;
      value: string;
    };
  }>;
}

interface PayPalCaptureResponse {
  id: string;
  status: string;
  purchase_units: Array<{
    payments: {
      captures: Array<{
        id: string;
        status: string;
        amount: {
          currency_code: string;
          value: string;
        };
      }>;
    };
  }>;
}

// ============================================================
// Order Creation
// ============================================================

/**
 * Creates a PayPal order for a standalone invoice
 */
export async function createPayPalOrder(input: CreatePayPalOrderInput): Promise<PayPalOrderResult> {
  await validatePayPalEnabled(input.businessId);

  const invoice = await prisma.standaloneInvoice.findUnique({
    where: {
      id: input.invoiceId,
      business_id: input.businessId,
      deleted_at: null,
    },
    include: {
      business: true,
      customer: true,
    },
  });

  if (!invoice) {
    throw new NotFoundError("Invoice not found");
  }

  if (invoice.status === StandaloneInvoiceStatus.PAID) {
    throw new AppError("Invoice is already paid", 400);
  }

  if (invoice.status === StandaloneInvoiceStatus.VOID) {
    throw new AppError("Invoice is voided", 400);
  }

  const balanceDue = Number(invoice.balance_due || invoice.total_amount);
  if (balanceDue <= 0) {
    throw new AppError("Invoice has no balance due", 400);
  }

  const invoiceNumber =
    invoice.invoice_number_formatted ||
    `${invoice.invoice_prefix}-${invoice.invoice_year}-${String(invoice.invoice_sequence).padStart(5, "0")}`;

  // Create PayPal order
  const orderBody = {
    intent: "CAPTURE",
    purchase_units: [
      {
        reference_id: invoice.id,
        description: `Rechnung ${invoiceNumber} - ${invoice.business.name}`,
        custom_id: invoice.id,
        invoice_id: invoiceNumber,
        amount: {
          currency_code: invoice.currency,
          value: balanceDue.toFixed(2),
        },
      },
    ],
    payment_source: {
      paypal: {
        experience_context: {
          payment_method_preference: "IMMEDIATE_PAYMENT_REQUIRED",
          brand_name: invoice.business.name,
          locale: "de-DE",
          landing_page: "LOGIN",
          shipping_preference: "NO_SHIPPING",
          user_action: "PAY_NOW",
          return_url: input.returnUrl,
          cancel_url: input.cancelUrl,
        },
      },
    },
  };

  const order = await paypalRequest<PayPalOrder>(input.businessId, "/v2/checkout/orders", {
    method: "POST",
    body: orderBody,
    headers: {
      "PayPal-Request-Id": `${invoice.id}-${Date.now()}`, // Idempotency key
    },
  });

  // Find approval URL
  const approvalLink = order.links.find(link => link.rel === "payer-action");
  if (!approvalLink) {
    throw new AppError("Failed to get PayPal approval URL", 500);
  }

  // PayPal orders expire after 3 hours
  const expiresAt = new Date(Date.now() + 3 * 60 * 60 * 1000);

  // Update invoice with PayPal order info
  await prisma.standaloneInvoice.update({
    where: { id: invoice.id },
    data: {
      payment_link_url: approvalLink.href,
      payment_link_expires_at: expiresAt,
    },
  });

  logger.info(`Created PayPal order for invoice ${invoiceNumber}`, {
    invoiceId: invoice.id,
    orderId: order.id,
    amount: balanceDue,
  });

  return {
    orderId: order.id,
    approvalUrl: approvalLink.href,
    expiresAt,
    amount: balanceDue,
  };
}

// ============================================================
// Order Capture
// ============================================================

/**
 * Captures a PayPal order after customer approval
 * This is called from the return URL handler or webhook
 */
export async function capturePayPalOrder(
  orderId: string,
  businessId: string
): Promise<{
  success: boolean;
  invoiceId: string | null;
  amount: number;
  captureId: string;
}> {
  await validatePayPalEnabled(businessId);

  // First, get order details to find the invoice
  const order = await paypalRequest<PayPalOrder>(businessId, `/v2/checkout/orders/${orderId}`, {
    method: "GET",
  });

  // Extract invoice ID from custom_id or reference_id
  const purchaseUnit = order.purchase_units[0];
  const invoiceId = purchaseUnit?.reference_id || null;

  if (order.status === "COMPLETED") {
    logger.info(`PayPal order ${orderId} already captured`);
    return {
      success: true,
      invoiceId,
      amount: parseFloat(purchaseUnit?.amount?.value || "0"),
      captureId: orderId,
    };
  }

  // Capture the order
  const capture = await paypalRequest<PayPalCaptureResponse>(
    businessId,
    `/v2/checkout/orders/${orderId}/capture`,
    {
      method: "POST",
      headers: {
        "PayPal-Request-Id": `capture-${orderId}-${Date.now()}`,
      },
    }
  );

  const captureDetails = capture.purchase_units[0]?.payments?.captures[0];
  if (!captureDetails || captureDetails.status !== "COMPLETED") {
    throw new AppError("PayPal payment capture failed", 400);
  }

  const amount = parseFloat(captureDetails.amount.value);

  // Record the payment on the invoice
  if (invoiceId) {
    await recordPayPalPayment(invoiceId, businessId, {
      amount,
      orderId,
      captureId: captureDetails.id,
    });
  }

  logger.info(`PayPal order ${orderId} captured successfully`, {
    invoiceId,
    captureId: captureDetails.id,
    amount,
  });

  return {
    success: true,
    invoiceId,
    amount,
    captureId: captureDetails.id,
  };
}

/**
 * Records a PayPal payment on an invoice
 */
async function recordPayPalPayment(
  invoiceId: string,
  businessId: string,
  payment: {
    amount: number;
    orderId: string;
    captureId: string;
  }
): Promise<void> {
  const invoice = await prisma.standaloneInvoice.findUnique({
    where: {
      id: invoiceId,
      business_id: businessId,
      deleted_at: null,
    },
  });

  if (!invoice) {
    logger.warn(`Invoice ${invoiceId} not found for PayPal payment`);
    return;
  }

  if (invoice.status === StandaloneInvoiceStatus.PAID) {
    logger.info(`Invoice ${invoiceId} already paid, skipping`);
    return;
  }

  const currentAmountPaid = Number(invoice.amount_paid || 0);
  const totalAmount = Number(invoice.total_amount || 0);
  const newAmountPaid = currentAmountPaid + payment.amount;
  const newBalanceDue = totalAmount - newAmountPaid;
  const isFullyPaid = newBalanceDue <= 0.01;

  let newStatus: StandaloneInvoiceStatus;
  if (isFullyPaid) {
    newStatus = StandaloneInvoiceStatus.PAID;
  } else if (newAmountPaid > 0) {
    newStatus = StandaloneInvoiceStatus.PARTIAL;
  } else {
    newStatus = invoice.status;
  }

  await prisma.standaloneInvoice.update({
    where: { id: invoiceId },
    data: {
      amount_paid: new Decimal(newAmountPaid),
      balance_due: new Decimal(Math.max(0, newBalanceDue)),
      status: newStatus,
      paid_at: isFullyPaid ? new Date() : null,
      payment_method: "PayPal",
      payment_reference: payment.captureId,
    },
  });

  // Create audit log
  await prisma.standaloneInvoiceAuditLog.create({
    data: {
      invoice_id: invoiceId,
      action: "PAYMENT_RECORDED",
      old_values: {
        status: invoice.status,
        amount_paid: currentAmountPaid,
        balance_due: Number(invoice.balance_due || 0),
      },
      new_values: {
        amount: payment.amount,
        payment_method: "PayPal",
        paypal_order_id: payment.orderId,
        paypal_capture_id: payment.captureId,
        status: newStatus,
        amount_paid: newAmountPaid,
        balance_due: Math.max(0, newBalanceDue),
      },
    },
  });

  logger.info(`PayPal payment recorded for invoice ${invoiceId}`, {
    amount: payment.amount,
    captureId: payment.captureId,
    newStatus,
  });
}

// ============================================================
// Order Status
// ============================================================

/**
 * Gets the status of a PayPal order
 */
export async function getPayPalOrderStatus(
  orderId: string,
  businessId: string
): Promise<{
  orderId: string;
  status: string;
  amount: number;
  currency: string;
  invoiceId: string | null;
}> {
  await validatePayPalEnabled(businessId);

  const order = await paypalRequest<PayPalOrder>(businessId, `/v2/checkout/orders/${orderId}`, {
    method: "GET",
  });

  const purchaseUnit = order.purchase_units[0];

  return {
    orderId: order.id,
    status: order.status,
    amount: parseFloat(purchaseUnit?.amount?.value || "0"),
    currency: purchaseUnit?.amount?.currency_code || "EUR",
    invoiceId: purchaseUnit?.reference_id || null,
  };
}

// ============================================================
// Webhook Processing
// ============================================================

/**
 * Processes a PayPal webhook event
 */
export async function processPayPalWebhook(
  businessId: string,
  eventType: string,
  resource: Record<string, unknown>
): Promise<{ processed: boolean; message?: string }> {
  logger.info(`Processing PayPal webhook: ${eventType}`, { businessId });

  switch (eventType) {
    case "CHECKOUT.ORDER.APPROVED": {
      // Customer approved the payment, capture it
      const orderId = resource.id as string;
      if (orderId) {
        const result = await capturePayPalOrder(orderId, businessId);
        return { processed: result.success };
      }
      break;
    }

    case "PAYMENT.CAPTURE.COMPLETED": {
      // Payment was successfully captured
      const customId = resource.custom_id as string | undefined;
      const amount = (resource.amount as { value?: string })?.value;

      if (customId && amount) {
        await recordPayPalPayment(customId, businessId, {
          amount: parseFloat(amount),
          orderId:
            (resource.supplementary_data as { related_ids?: { order_id?: string } })?.related_ids
              ?.order_id || "",
          captureId: resource.id as string,
        });
        return { processed: true };
      }
      break;
    }

    case "PAYMENT.CAPTURE.DENIED":
    case "PAYMENT.CAPTURE.REFUNDED": {
      // Log these events but don't process them automatically
      logger.warn(`PayPal payment event: ${eventType}`, {
        resourceId: resource.id,
        businessId,
      });
      return { processed: true, message: `Event logged: ${eventType}` };
    }

    default:
      logger.debug(`Unhandled PayPal webhook event: ${eventType}`);
      return { processed: false, message: `Unhandled event type: ${eventType}` };
  }

  return { processed: false };
}

export default {
  createPayPalOrder,
  capturePayPalOrder,
  getPayPalOrderStatus,
  processPayPalWebhook,
};
