/**
 * Standalone Payment Service
 * Handles payment processing for standalone invoices
 */

import { Decimal } from "@prisma/client/runtime/library";
import { StandaloneInvoiceStatus } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { decrypt } from "../../../utils/crypto-utils.js";
import { AppError, NotFoundError } from "../../../middleware/appError.js";
import { logger } from "../../../utils/logger.js";

// ============================================================
// Types
// ============================================================

export interface CreatePaymentLinkInput {
  invoiceId: string;
  businessId: string;
  successUrl: string;
  cancelUrl: string;
  expiresInHours?: number;
}

export interface PaymentLinkResult {
  id: string;
  url: string;
  expiresAt: Date;
  amount: number;
  paymentProvider: "stripe" | "paypal";
}

export interface RecordPaymentInput {
  invoiceId: string;
  businessId: string;
  amount: number;
  paymentMethod: string;
  paymentReference?: string;
  paymentProvider?: "stripe" | "paypal" | "bank_transfer" | "cash";
  externalPaymentId?: string;
}

// ============================================================
// Stripe Customer for Standalone
// ============================================================

/**
 * Gets or creates a Stripe customer for a standalone customer
 */
export async function getOrCreateStripeCustomer(
  customerId: string,
  businessId: string
): Promise<{ id: string; stripeCustomerId: string }> {
  // Check if customer already has a Stripe record
  const existingCustomer = await prisma.stripeCustomerStandalone.findUnique({
    where: { customer_id: customerId },
  });

  if (existingCustomer) {
    return {
      id: existingCustomer.id,
      stripeCustomerId: existingCustomer.stripe_customer_id,
    };
  }

  // Get customer details
  const customer = await prisma.customer.findUnique({
    where: { id: customerId, business_id: businessId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
    },
  });

  if (!customer) {
    throw new NotFoundError("Customer not found");
  }

  // Get business payment settings for Stripe config
  const paymentSettings = await prisma.businessPaymentSettings.findUnique({
    where: { business_id: businessId },
  });

  if (!paymentSettings?.stripe_enabled || !paymentSettings?.stripe_secret_key_encrypted) {
    throw new AppError("Stripe is not configured for this business", 400);
  }

  // Create Stripe client with business-specific keys
  const secretKey = decrypt(paymentSettings.stripe_secret_key_encrypted);
  const stripe = new (await import("stripe")).default(secretKey, {
    apiVersion: "2025-12-15.clover" as const,
  });

  // Create customer in Stripe
  const stripeCustomer = await stripe.customers.create({
    email: customer.email || undefined,
    name: customer.name,
    phone: customer.phone || undefined,
    metadata: {
      customer_id: customer.id,
      business_id: businessId,
      source: "babm_standalone",
    },
  });

  // Save customer link
  const newCustomer = await prisma.stripeCustomerStandalone.create({
    data: {
      customer_id: customer.id,
      stripe_customer_id: stripeCustomer.id,
      email: customer.email,
      name: customer.name,
    },
  });

  return {
    id: newCustomer.id,
    stripeCustomerId: newCustomer.stripe_customer_id,
  };
}

// ============================================================
// Payment Link Creation
// ============================================================

/**
 * Creates a Stripe Checkout Session for a standalone invoice
 */
export async function createStripePaymentLink(
  input: CreatePaymentLinkInput
): Promise<PaymentLinkResult> {
  const invoice = await prisma.standaloneInvoice.findUnique({
    where: {
      id: input.invoiceId,
      business_id: input.businessId,
      deleted_at: null,
    },
    include: {
      customer: true,
      business: {
        include: {
          payment_settings: true,
        },
      },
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

  const paymentSettings = invoice.business.payment_settings;
  if (!paymentSettings?.stripe_enabled || !paymentSettings?.stripe_secret_key_encrypted) {
    throw new AppError("Stripe is not configured for this business", 400);
  }

  // Create Stripe client with business-specific keys
  const secretKey = decrypt(paymentSettings.stripe_secret_key_encrypted);
  const stripe = new (await import("stripe")).default(secretKey, {
    apiVersion: "2025-12-15.clover" as const,
  });

  // Get or create Stripe customer
  const stripeCustomer = await getOrCreateStripeCustomer(invoice.customer_id, input.businessId);

  const balanceDue = Number(invoice.balance_due || invoice.total_amount);
  const amountInCents = Math.round(balanceDue * 100);

  if (amountInCents <= 0) {
    throw new AppError("Invoice has no balance due", 400);
  }

  const expiresInHours = input.expiresInHours ?? paymentSettings.payment_link_expiry_hours ?? 72;
  const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);

  const invoiceNumber =
    invoice.invoice_number_formatted ||
    `${invoice.invoice_prefix}-${invoice.invoice_year}-${String(invoice.invoice_sequence).padStart(5, "0")}`;

  // Create Checkout Session
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer: stripeCustomer.stripeCustomerId,
    line_items: [
      {
        price_data: {
          currency: invoice.currency.toLowerCase(),
          unit_amount: amountInCents,
          product_data: {
            name: `Rechnung ${invoiceNumber}`,
            description: `${invoice.business.name} - Rechnung`,
          },
        },
        quantity: 1,
      },
    ],
    payment_intent_data: {
      metadata: {
        invoice_id: invoice.id,
        business_id: input.businessId,
        customer_id: invoice.customer_id,
        invoice_number: invoiceNumber,
        source: "babm_standalone",
      },
    },
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    expires_at: Math.floor(expiresAt.getTime() / 1000),
    metadata: {
      invoice_id: invoice.id,
      business_id: input.businessId,
      customer_id: invoice.customer_id,
      invoice_number: invoiceNumber,
      source: "babm_standalone",
    },
  });

  if (!session.url) {
    throw new AppError("Failed to generate payment link", 500);
  }

  // Update invoice with payment link info
  await prisma.standaloneInvoice.update({
    where: { id: invoice.id },
    data: {
      payment_link_url: session.url,
      payment_link_expires_at: expiresAt,
    },
  });

  logger.info(`Created Stripe payment link for invoice ${invoiceNumber}`, {
    invoiceId: invoice.id,
    sessionId: session.id,
    amount: balanceDue,
  });

  return {
    id: session.id,
    url: session.url,
    expiresAt,
    amount: balanceDue,
    paymentProvider: "stripe",
  };
}

// ============================================================
// Payment Recording
// ============================================================

/**
 * Records a payment for a standalone invoice
 * Can be used for manual payments, Stripe webhooks, or PayPal webhooks
 */
export async function recordPaymentService(
  input: RecordPaymentInput
): Promise<{ invoice: typeof invoice; amountPaid: number }> {
  const invoice = await prisma.standaloneInvoice.findUnique({
    where: {
      id: input.invoiceId,
      business_id: input.businessId,
      deleted_at: null,
    },
  });

  if (!invoice) {
    throw new NotFoundError("Invoice not found");
  }

  if (invoice.status === StandaloneInvoiceStatus.VOID) {
    throw new AppError("Cannot record payment for voided invoice", 400);
  }

  const currentAmountPaid = Number(invoice.amount_paid || 0);
  const totalAmount = Number(invoice.total_amount || 0);
  const balanceDue = Number(invoice.balance_due || totalAmount - currentAmountPaid);

  // Determine amount to apply
  const paymentAmount = input.amount || balanceDue;
  const amountToApply = Math.min(paymentAmount, balanceDue);

  if (amountToApply <= 0) {
    throw new AppError("Invoice has no balance due", 400);
  }

  const newAmountPaid = currentAmountPaid + amountToApply;
  const newBalanceDue = totalAmount - newAmountPaid;
  const isFullyPaid = newBalanceDue <= 0.01; // Allow for small rounding differences

  // Determine new status
  let newStatus: StandaloneInvoiceStatus;
  if (isFullyPaid) {
    newStatus = StandaloneInvoiceStatus.PAID;
  } else if (newAmountPaid > 0) {
    newStatus = StandaloneInvoiceStatus.PARTIAL;
  } else {
    newStatus = invoice.status;
  }

  // Update invoice
  const updatedInvoice = await prisma.standaloneInvoice.update({
    where: { id: invoice.id },
    data: {
      amount_paid: new Decimal(newAmountPaid),
      balance_due: new Decimal(Math.max(0, newBalanceDue)),
      status: newStatus,
      paid_at: isFullyPaid ? new Date() : null,
      payment_method: input.paymentMethod,
      payment_reference: input.paymentReference,
    },
  });

  // Create audit log entry
  await prisma.standaloneInvoiceAuditLog.create({
    data: {
      invoice_id: invoice.id,
      action: "PAYMENT_RECORDED",
      old_values: {
        status: invoice.status,
        amount_paid: currentAmountPaid,
        balance_due: balanceDue,
      },
      new_values: {
        amount: amountToApply,
        payment_method: input.paymentMethod,
        payment_reference: input.paymentReference,
        payment_provider: input.paymentProvider,
        external_payment_id: input.externalPaymentId,
        status: newStatus,
        amount_paid: newAmountPaid,
        balance_due: Math.max(0, newBalanceDue),
      },
    },
  });

  logger.info(`Payment recorded for invoice ${invoice.id}`, {
    invoiceId: invoice.id,
    amount: amountToApply,
    newStatus,
    paymentProvider: input.paymentProvider,
  });

  return {
    invoice: updatedInvoice,
    amountPaid: amountToApply,
  };
}

// ============================================================
// Payment Status Helpers
// ============================================================

/**
 * Gets payment status for an invoice
 */
export async function getPaymentStatusService(
  invoiceId: string,
  businessId: string
): Promise<{
  invoiceId: string;
  status: StandaloneInvoiceStatus;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  isPaid: boolean;
  paymentMethod: string | null;
  paymentReference: string | null;
  paidAt: Date | null;
}> {
  const invoice = await prisma.standaloneInvoice.findUnique({
    where: {
      id: invoiceId,
      business_id: businessId,
      deleted_at: null,
    },
    select: {
      id: true,
      status: true,
      total_amount: true,
      amount_paid: true,
      balance_due: true,
      payment_method: true,
      payment_reference: true,
      paid_at: true,
    },
  });

  if (!invoice) {
    throw new NotFoundError("Invoice not found");
  }

  const totalAmount = Number(invoice.total_amount || 0);
  const amountPaid = Number(invoice.amount_paid || 0);
  const balanceDue = Number(invoice.balance_due || totalAmount - amountPaid);

  return {
    invoiceId: invoice.id,
    status: invoice.status,
    totalAmount,
    amountPaid,
    balanceDue,
    isPaid: invoice.status === StandaloneInvoiceStatus.PAID,
    paymentMethod: invoice.payment_method,
    paymentReference: invoice.payment_reference,
    paidAt: invoice.paid_at,
  };
}

/**
 * Gets active payment link for an invoice
 */
export async function getPaymentLinkService(
  invoiceId: string,
  businessId: string
): Promise<{
  hasActiveLink: boolean;
  url: string | null;
  expiresAt: Date | null;
}> {
  const invoice = await prisma.standaloneInvoice.findUnique({
    where: {
      id: invoiceId,
      business_id: businessId,
      deleted_at: null,
    },
    select: {
      payment_link_url: true,
      payment_link_expires_at: true,
      status: true,
    },
  });

  if (!invoice) {
    throw new NotFoundError("Invoice not found");
  }

  // Check if link is still valid
  const hasActiveLink =
    invoice.status !== StandaloneInvoiceStatus.PAID &&
    invoice.status !== StandaloneInvoiceStatus.VOID &&
    !!invoice.payment_link_url &&
    !!invoice.payment_link_expires_at &&
    new Date(invoice.payment_link_expires_at) > new Date();

  return {
    hasActiveLink,
    url: hasActiveLink ? invoice.payment_link_url : null,
    expiresAt: hasActiveLink ? invoice.payment_link_expires_at : null,
  };
}

export default {
  getOrCreateStripeCustomer,
  createStripePaymentLink,
  recordPaymentService,
  getPaymentStatusService,
  getPaymentLinkService,
};
