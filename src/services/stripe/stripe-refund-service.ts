/**
 * Stripe Refund Service
 * Handles refund processing for Stripe payments
 * Supports full and partial refunds to card or balance
 */

import type Stripe from "stripe";
import {
  Prisma,
  StripeRefundStatus,
  StripeRefundType,
  StripeRefundDestination,
} from "@prisma/client";
import prisma from "../../prismaClient.js";
import { getStripeClient, validateStripeEnabled } from "./stripe-client.js";
import { AppError } from "../../middleware/appError.js";
import { logger } from "../../utils/logger.js";

// ============================================================
// Types
// ============================================================

interface CreateRefundInput {
  /** Our internal PaymentIntent ID */
  paymentIntentId: string;
  /** Amount to refund in EUR (e.g., 50.00). If omitted, full refund */
  amount?: number;
  /** Reason for the refund */
  reason?: "duplicate" | "fraudulent" | "requested_by_customer";
  /** Where to send the refund */
  destination: StripeRefundDestination;
  /** Internal notes about the refund */
  notes?: string;
  /** Account ID of admin processing the refund */
  initiatedByAccountId: string;
}

interface RefundResult {
  id: string;
  stripeRefundId: string;
  amount: number;
  status: StripeRefundStatus;
  type: StripeRefundType;
  destination: StripeRefundDestination;
}

// ============================================================
// Refund Processing
// ============================================================

/**
 * Creates a refund for a Stripe payment
 * Supports full and partial refunds
 */
export async function createRefund(input: CreateRefundInput): Promise<RefundResult> {
  await validateStripeEnabled();

  // Get our payment intent record
  const paymentIntent = await prisma.stripePaymentIntent.findUnique({
    where: { id: input.paymentIntentId },
    include: {
      refunds: true,
    },
  });

  if (!paymentIntent) {
    throw new AppError("Payment not found", 404);
  }

  if (paymentIntent.status !== "SUCCEEDED") {
    throw new AppError("Can only refund successful payments", 400);
  }

  // Calculate total already refunded
  const totalRefunded = paymentIntent.refunds.reduce(
    (sum, r) => sum + (r.status === "SUCCEEDED" ? Number(r.amount) : 0),
    0
  );

  // Determine refund amount
  const paymentAmount = Number(paymentIntent.amount);
  const refundAmount = input.amount ?? paymentAmount - totalRefunded;

  if (refundAmount <= 0) {
    throw new AppError("Refund amount must be positive", 400);
  }

  if (totalRefunded + refundAmount > paymentAmount) {
    throw new AppError(
      `Cannot refund more than remaining amount (${paymentAmount - totalRefunded} EUR)`,
      400
    );
  }

  // Determine refund type
  const isFullRefund = refundAmount === paymentAmount - totalRefunded;
  const refundType = isFullRefund ? StripeRefundType.FULL : StripeRefundType.PARTIAL;

  // Handle balance credit (not Stripe refund)
  if (input.destination === StripeRefundDestination.BALANCE) {
    return await processBalanceRefund({
      ...input,
      paymentIntent,
      refundAmount,
      refundType,
    });
  }

  // Process card refund via Stripe
  const stripe = await getStripeClient();
  const amountInCents = Math.round(refundAmount * 100);

  try {
    const stripeRefund = await stripe.refunds.create({
      payment_intent: paymentIntent.stripe_payment_intent_id,
      amount: amountInCents,
      reason: input.reason,
      metadata: {
        internal_payment_intent_id: paymentIntent.id,
        initiated_by: input.initiatedByAccountId,
        source: "babm",
      },
    });

    // Save refund record
    const refundRecord = await prisma.stripeRefund.create({
      data: {
        stripe_refund_id: stripeRefund.id,
        stripe_payment_intent_id: paymentIntent.id,
        amount: new Prisma.Decimal(refundAmount),
        currency: "eur",
        status: mapRefundStatus(stripeRefund.status),
        refund_type: refundType,
        destination: StripeRefundDestination.CARD,
        reason: input.reason || null,
        reason_text: input.notes || null,
        initiated_by_id: input.initiatedByAccountId,
        succeeded_at: stripeRefund.status === "succeeded" ? new Date() : null,
      },
    });

    return {
      id: refundRecord.id,
      stripeRefundId: stripeRefund.id,
      amount: refundAmount,
      status: refundRecord.status,
      type: refundType,
      destination: StripeRefundDestination.CARD,
    };
  } catch (error) {
    const stripeError = error as Stripe.errors.StripeError;
    logger.error("Stripe refund error:", new Error(stripeError.message));

    if (stripeError.code === "charge_already_refunded") {
      throw new AppError("This payment has already been refunded", 400);
    }

    throw new AppError(`Refund failed: ${stripeError.message}`, 500);
  }
}

/**
 * Processes a balance credit instead of card refund
 * Creates a credit on the student's account
 */
async function processBalanceRefund(input: {
  paymentIntent: { id: string; stripe_payment_intent_id: string };
  refundAmount: number;
  refundType: StripeRefundType;
  notes?: string;
  initiatedByAccountId: string;
}): Promise<RefundResult> {
  // Create refund record (no Stripe refund ID for balance credits)
  const refundRecord = await prisma.stripeRefund.create({
    data: {
      stripe_refund_id: `balance_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      stripe_payment_intent_id: input.paymentIntent.id,
      amount: new Prisma.Decimal(input.refundAmount),
      currency: "eur",
      status: StripeRefundStatus.SUCCEEDED, // Balance credits are instant
      refund_type: input.refundType,
      destination: StripeRefundDestination.BALANCE,
      reason_text: input.notes || "Balance credit",
      initiated_by_id: input.initiatedByAccountId,
      succeeded_at: new Date(),
    },
  });

  // TODO: Integrate with existing balance/credit system
  // This will need to create a credit entry in the student's account

  return {
    id: refundRecord.id,
    stripeRefundId: refundRecord.stripe_refund_id,
    amount: input.refundAmount,
    status: StripeRefundStatus.SUCCEEDED,
    type: input.refundType,
    destination: StripeRefundDestination.BALANCE,
  };
}

/**
 * Gets a refund by our internal ID
 */
export async function getRefundById(id: string) {
  return prisma.stripeRefund.findUnique({
    where: { id },
    include: {
      stripe_payment_intent: true,
      initiated_by: {
        select: {
          id: true,
          email: true,
          entity_type: true,
          entity_id: true,
        },
      },
    },
  });
}

/**
 * Gets a refund by Stripe's refund ID
 */
export async function getRefundByStripeId(stripeRefundId: string) {
  return prisma.stripeRefund.findUnique({
    where: { stripe_refund_id: stripeRefundId },
    include: {
      stripe_payment_intent: true,
      initiated_by: {
        select: {
          id: true,
          email: true,
          entity_type: true,
          entity_id: true,
        },
      },
    },
  });
}

/**
 * Gets all refunds for a payment intent
 */
export async function getRefundsForPaymentIntent(paymentIntentId: string) {
  return prisma.stripeRefund.findMany({
    where: { stripe_payment_intent_id: paymentIntentId },
    orderBy: { created_at: "desc" },
    include: {
      initiated_by: {
        select: {
          id: true,
          email: true,
        },
      },
    },
  });
}

/**
 * Gets recent refunds (for admin dashboard)
 */
export async function getRecentRefunds(limit = 20) {
  return prisma.stripeRefund.findMany({
    orderBy: { created_at: "desc" },
    take: limit,
    include: {
      stripe_payment_intent: {
        include: {
          stripe_customer: {
            include: {
              student: {
                select: {
                  id: true,
                  first_name: true,
                  last_name: true,
                },
              },
            },
          },
        },
      },
      initiated_by: {
        select: {
          id: true,
          email: true,
        },
      },
    },
  });
}

/**
 * Syncs refund status from Stripe
 * Called by webhook when refund.updated event is received
 */
export async function syncRefundStatus(stripeRefundId: string, status: string): Promise<void> {
  const mappedStatus = mapRefundStatus(status);

  await prisma.stripeRefund.updateMany({
    where: { stripe_refund_id: stripeRefundId },
    data: {
      status: mappedStatus,
      succeeded_at: mappedStatus === StripeRefundStatus.SUCCEEDED ? new Date() : undefined,
      failed_at: mappedStatus === StripeRefundStatus.FAILED ? new Date() : undefined,
    },
  });
}

// ============================================================
// Helper Functions
// ============================================================

function mapRefundStatus(status: string | null): StripeRefundStatus {
  switch (status) {
    case "succeeded":
      return StripeRefundStatus.SUCCEEDED;
    case "failed":
      return StripeRefundStatus.FAILED;
    case "canceled":
      return StripeRefundStatus.CANCELED;
    case "pending":
    case "requires_action":
    default:
      return StripeRefundStatus.PENDING;
  }
}

export default {
  createRefund,
  getRefundById,
  getRefundByStripeId,
  getRefundsForPaymentIntent,
  getRecentRefunds,
  syncRefundStatus,
};
