/**
 * Stripe Payment Link Service
 * Generates Pay Now links for payment reminder emails
 * Uses Stripe Payment Links for hosted payment pages
 */

import type Stripe from "stripe";
import { Prisma, StripePaymentType } from "@prisma/client";
import prisma from "../../prismaClient.js";
import { getStripeClient, validateStripeEnabled } from "./stripe-client.js";
import {
  getOrCreateCustomerForStudent,
  getOrCreateCustomerForBenefactor,
} from "./stripe-customer-service.js";
import { AppError } from "../../middleware/appError.js";
import { logger } from "../../utils/logger.js";

// ============================================================
// Types
// ============================================================

interface CreatePayNowLinkInput {
  /** Amount in EUR */
  amount: number;
  /** Description shown on payment page */
  description: string;
  /** Student ID (if student is paying) */
  studentId?: string;
  /** Benefactor ID (if benefactor is paying) */
  benefactorId?: string;
  /** Invoice IDs being paid */
  invoiceIds?: string[];
  /** URL to redirect after successful payment */
  successUrl: string;
  /** URL to redirect if payment is cancelled */
  cancelUrl: string;
  /** Link expiration in hours (default 72) */
  expiresInHours?: number;
}

interface PayNowLinkResult {
  id: string;
  url: string;
  expiresAt: Date;
  amount: number;
}

// ============================================================
// Payment Link Creation
// ============================================================

/**
 * Creates a Pay Now link using Stripe Checkout Session
 * Returns a hosted payment page URL
 */
export async function createPayNowLink(input: CreatePayNowLinkInput): Promise<PayNowLinkResult> {
  await validateStripeEnabled();

  if (input.amount <= 0) {
    throw new AppError("Payment amount must be positive", 400);
  }

  // Get or create Stripe customer
  let stripeCustomerId: string | undefined;
  let localCustomerId: string | undefined;

  if (input.studentId) {
    const customer = await getOrCreateCustomerForStudent(input.studentId);
    stripeCustomerId = customer.stripe_customer_id;
    localCustomerId = customer.id;
  } else if (input.benefactorId) {
    const customer = await getOrCreateCustomerForBenefactor(input.benefactorId);
    stripeCustomerId = customer.stripe_customer_id;
    localCustomerId = customer.id;
  }

  const amountInCents = Math.round(input.amount * 100);
  const expiresInHours = input.expiresInHours ?? 72; // Default 3 days
  const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);

  const stripe = await getStripeClient();

  try {
    // Create a Checkout Session for one-time payment
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer: stripeCustomerId,
      customer_creation: stripeCustomerId ? undefined : "always",
      line_items: [
        {
          price_data: {
            currency: "eur",
            unit_amount: amountInCents,
            product_data: {
              name: input.description || "BABM Driving School Payment",
              description: input.invoiceIds?.length
                ? `Invoice(s): ${input.invoiceIds.join(", ")}`
                : undefined,
            },
          },
          quantity: 1,
        },
      ],
      payment_intent_data: {
        metadata: {
          payment_type: StripePaymentType.PAY_NOW_LINK,
          student_id: input.studentId || "",
          benefactor_id: input.benefactorId || "",
          invoice_ids: input.invoiceIds?.join(",") || "",
          source: "babm",
        },
      },
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      expires_at: Math.floor(expiresAt.getTime() / 1000), // Unix timestamp
      metadata: {
        student_id: input.studentId || "",
        benefactor_id: input.benefactorId || "",
        invoice_ids: input.invoiceIds?.join(",") || "",
        source: "babm",
      },
    });

    if (!session.url) {
      throw new AppError("Failed to generate payment link", 500);
    }

    // Save the payment intent reference
    // Note: PaymentIntent is created when customer starts checkout
    // We'll track this via webhook when payment_intent.created fires
    const savedIntent = await prisma.stripePaymentIntent.create({
      data: {
        stripe_payment_intent_id: `checkout_${session.id}`, // Temporary ID until PI is created
        stripe_customer_id: localCustomerId,
        amount: new Prisma.Decimal(input.amount),
        currency: "eur",
        status: "PENDING",
        payment_type: StripePaymentType.PAY_NOW_LINK,
        invoice_ids: input.invoiceIds || [],
        description: input.description,
        metadata: {
          checkout_session_id: session.id,
          expires_at: expiresAt.toISOString(),
        },
      },
    });

    return {
      id: savedIntent.id,
      url: session.url,
      expiresAt,
      amount: input.amount,
    };
  } catch (error) {
    const stripeError = error as Stripe.errors.StripeError;
    logger.error("Failed to create pay now link:", new Error(stripeError.message));
    throw new AppError("Failed to create payment link", 500);
  }
}

/**
 * Creates a reusable Payment Link for a specific amount
 * Useful for fixed-price items like exam fees
 */
export async function createReusablePaymentLink(input: {
  amount: number;
  description: string;
  afterCompletionRedirectUrl?: string;
}): Promise<{ id: string; url: string }> {
  await validateStripeEnabled();

  if (input.amount <= 0) {
    throw new AppError("Payment amount must be positive", 400);
  }

  const amountInCents = Math.round(input.amount * 100);
  const stripe = await getStripeClient();

  try {
    // First create a Price object
    const price = await stripe.prices.create({
      currency: "eur",
      unit_amount: amountInCents,
      product_data: {
        name: input.description,
      },
    });

    // Create a reusable Payment Link
    const paymentLink = await stripe.paymentLinks.create({
      line_items: [
        {
          price: price.id,
          quantity: 1,
        },
      ],
      payment_intent_data: {
        metadata: {
          payment_type: StripePaymentType.PAY_NOW_LINK,
          source: "babm",
          reusable: "true",
        },
      },
      after_completion: input.afterCompletionRedirectUrl
        ? {
            type: "redirect",
            redirect: {
              url: input.afterCompletionRedirectUrl,
            },
          }
        : {
            type: "hosted_confirmation",
            hosted_confirmation: {
              custom_message:
                "Thank you for your payment! Your transaction has been completed successfully.",
            },
          },
      metadata: {
        source: "babm",
        description: input.description,
      },
    });

    return {
      id: paymentLink.id,
      url: paymentLink.url,
    };
  } catch (error) {
    const stripeError = error as Stripe.errors.StripeError;
    logger.error("Failed to create reusable payment link:", new Error(stripeError.message));
    throw new AppError("Failed to create payment link", 500);
  }
}

/**
 * Retrieves a Checkout Session to check its status
 */
export async function getCheckoutSession(sessionId: string): Promise<{
  status: string;
  paymentStatus: string;
  paymentIntentId: string | null;
  amountTotal: number | null;
  customerEmail: string | null;
}> {
  await validateStripeEnabled();

  const stripe = await getStripeClient();

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    return {
      status: session.status || "unknown",
      paymentStatus: session.payment_status,
      paymentIntentId:
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id || null,
      amountTotal: session.amount_total ? session.amount_total / 100 : null,
      customerEmail: session.customer_details?.email || null,
    };
  } catch (error) {
    const stripeError = error as Stripe.errors.StripeError;
    logger.error("Failed to get checkout session:", new Error(stripeError.message));
    throw new AppError("Checkout session not found", 404);
  }
}

/**
 * Updates our PaymentIntent record when checkout.session.completed webhook fires
 */
export async function linkCheckoutToPaymentIntent(
  checkoutSessionId: string,
  stripePaymentIntentId: string
): Promise<void> {
  // Find the pending record by checkout session ID
  const pendingIntent = await prisma.stripePaymentIntent.findFirst({
    where: {
      stripe_payment_intent_id: `checkout_${checkoutSessionId}`,
    },
  });

  if (pendingIntent) {
    // Update with the real PaymentIntent ID
    await prisma.stripePaymentIntent.update({
      where: { id: pendingIntent.id },
      data: {
        stripe_payment_intent_id: stripePaymentIntentId,
      },
    });
  }
}

/**
 * Expires a checkout session (cancels the payment link)
 */
export async function expireCheckoutSession(sessionId: string): Promise<void> {
  await validateStripeEnabled();

  const stripe = await getStripeClient();

  try {
    await stripe.checkout.sessions.expire(sessionId);
  } catch (error) {
    const stripeError = error as Stripe.errors.StripeError;
    // Ignore if already expired or completed
    if (
      stripeError.code !== "resource_missing" &&
      stripeError.code !== "checkout_session_invalid_state"
    ) {
      logger.error("Failed to expire checkout session:", new Error(stripeError.message));
      throw new AppError("Failed to cancel payment link", 500);
    }
  }
}

/**
 * Deactivates a reusable payment link
 */
export async function deactivatePaymentLink(linkId: string): Promise<void> {
  await validateStripeEnabled();

  const stripe = await getStripeClient();

  try {
    await stripe.paymentLinks.update(linkId, { active: false });
  } catch (error) {
    const stripeError = error as Stripe.errors.StripeError;
    logger.error("Failed to deactivate payment link:", new Error(stripeError.message));
    throw new AppError("Failed to deactivate payment link", 500);
  }
}

export default {
  createPayNowLink,
  createReusablePaymentLink,
  getCheckoutSession,
  linkCheckoutToPaymentIntent,
  expireCheckoutSession,
  deactivatePaymentLink,
};
