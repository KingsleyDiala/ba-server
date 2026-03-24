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
import { syncStudentFinancials } from "../db/fahrschule/reconciliation/studentFinancialsService.js";
import { Resend } from "resend";
import { env } from "../../config/env.js";
import { getEmailCompanyData } from "../../templates/email/email-service.js";
import { buildEmailTemplate } from "../../templates/email/base-template.js";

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

    // If full refund succeeded, check if the appointment still has other successful payments
    // Only mark as not paid if ALL payments for this appointment have been refunded
    if (isFullRefund && stripeRefund.status === "succeeded" && paymentIntent.appointment_id) {
      const remainingPayments = await prisma.stripePaymentIntent.count({
        where: {
          appointment_id: paymentIntent.appointment_id,
          status: "SUCCEEDED",
          id: { not: paymentIntent.id }, // Exclude the one we just refunded
          refunds: {
            none: {
              status: "SUCCEEDED",
              refund_type: "FULL",
            },
          },
        },
      });

      if (remainingPayments === 0) {
        await prisma.trainingAppointment.update({
          where: { id: paymentIntent.appointment_id },
          data: { is_paid: false },
        });
        logger.info(
          `Appointment ${paymentIntent.appointment_id} marked as not paid — no remaining successful payments`
        );
      } else {
        logger.info(
          `Appointment ${paymentIntent.appointment_id} still has ${remainingPayments} other successful payment(s) — keeping is_paid=true`
        );
      }
    }

    // --- Post-refund: update payment record, sync balance, send email ---
    await processPostRefund({
      paymentIntent,
      refundAmount,
      isFullRefund,
      reason: input.reason,
      notes: input.notes,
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
// Post-Refund Processing
// ============================================================

/**
 * Handles post-refund tasks:
 * 1. Updates the linked payment record (marks overpayment as refunded)
 * 2. Syncs the student's financial balance
 * 3. Sends a refund notification email to the student
 */
async function processPostRefund(params: {
  paymentIntent: {
    id: string;
    stripe_payment_intent_id: string;
    appointment_id: string | null;
  };
  refundAmount: number;
  isFullRefund: boolean;
  reason?: string;
  notes?: string;
}): Promise<void> {
  const { paymentIntent, refundAmount, isFullRefund, reason } = params;

  try {
    // 1. Update the linked payment record's overpayment
    const paymentRecord = await prisma.paymentRecord.findFirst({
      where: {
        payment_methods: {
          string_contains: paymentIntent.stripe_payment_intent_id,
        },
      },
    });

    if (paymentRecord) {
      if (isFullRefund) {
        // Mark entire payment record as refunded
        await prisma.paymentRecord.update({
          where: { id: paymentRecord.id },
          data: {
            status: "VOIDED",
            overpayment_credited: new Prisma.Decimal(0),
          },
        });
        logger.info(`Payment record ${paymentRecord.id} marked as REFUNDED`);
      } else {
        // Reduce overpayment by refund amount
        const currentOverpayment = Number(paymentRecord.overpayment_credited || 0);
        const newOverpayment = Math.max(0, currentOverpayment - refundAmount);
        await prisma.paymentRecord.update({
          where: { id: paymentRecord.id },
          data: {
            overpayment_credited: new Prisma.Decimal(newOverpayment),
          },
        });
        logger.info(`Payment record ${paymentRecord.id} overpayment reduced by ${refundAmount}`);
      }
    }

    // 2. Find the student and sync their financial balance
    let studentId: string | null = null;
    let studentEmail: string | null = null;
    let studentFirstName: string | null = null;

    if (paymentIntent.appointment_id) {
      const appointment = await prisma.trainingAppointment.findUnique({
        where: { id: paymentIntent.appointment_id },
        select: {
          student_id: true,
          student: {
            select: {
              first_name: true,
              last_name: true,
              email: true,
            },
          },
        },
      });
      if (appointment) {
        studentId = appointment.student_id;
        studentEmail = appointment.student?.email || null;
        studentFirstName = appointment.student?.first_name || null;
      }
    }

    // If no appointment, try finding student from Stripe customer
    if (!studentId) {
      const stripeIntent = await prisma.stripePaymentIntent.findUnique({
        where: { id: paymentIntent.id },
        select: {
          stripe_customer: {
            select: { student_id: true },
          },
        },
      });
      studentId = stripeIntent?.stripe_customer?.student_id || null;
    }

    if (studentId) {
      await syncStudentFinancials(studentId);
      logger.info(`Student ${studentId} financials synced after refund`);
    }

    // 3. Send refund notification email
    if (studentEmail && studentFirstName) {
      const formattedAmount = new Intl.NumberFormat("de-DE", {
        style: "currency",
        currency: "EUR",
      }).format(refundAmount);

      const reasonMap: Record<string, string> = {
        duplicate: "Doppelte Zahlung",
        fraudulent: "Fehlerhafte Zahlung",
        requested_by_customer: "Auf Anfrage",
      };
      const reasonText = reason ? reasonMap[reason] || reason : "Auf Anfrage";

      const company = await getEmailCompanyData();
      const refundDate = new Date().toLocaleDateString("de-DE", { dateStyle: "long" });

      const emailContent = `
        <tr>
          <td class="text-16 lh-26 a-center pb-25" style="font-size: 16px; line-height: 26px; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-bottom: 25px; color: #282828;">
            Hallo ${studentFirstName},<br /><br />
            wir möchten dich darüber informieren, dass eine Erstattung für deine Zahlung verarbeitet wurde.
          </td>
        </tr>
        <tr>
          <td style="padding-bottom: 25px;">
            <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background: #f8f9fa; border-radius: 10px;">
              <tr>
                <td style="padding: 20px;">
                  <table width="100%" border="0" cellspacing="0" cellpadding="0">
                    <tr>
                      <td style="padding: 8px 0; font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif;">Erstattungsbetrag</td>
                      <td style="padding: 8px 0; text-align: right; font-weight: 700; color: #2ECC71; font-size: 20px; font-family: 'PT Sans', Arial, sans-serif;">${formattedAmount}</td>
                    </tr>
                    <tr>
                      <td style="padding: 8px 0; font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif;">Grund</td>
                      <td style="padding: 8px 0; text-align: right; font-size: 14px; color: #282828; font-family: 'PT Sans', Arial, sans-serif;">${reasonText}</td>
                    </tr>
                    <tr>
                      <td style="padding: 8px 0; font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif;">Datum</td>
                      <td style="padding: 8px 0; text-align: right; font-size: 14px; color: #282828; font-family: 'PT Sans', Arial, sans-serif;">${refundDate}</td>
                    </tr>
                    <tr>
                      <td style="padding: 8px 0; font-size: 14px; color: #6e6e6e; font-family: 'PT Sans', Arial, sans-serif;">Zahlungsreferenz</td>
                      <td style="padding: 8px 0; text-align: right; font-size: 12px; color: #282828; font-family: monospace;">${paymentIntent.stripe_payment_intent_id}</td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td class="text-14 lh-22 a-center pb-15" style="font-size: 14px; line-height: 22px; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-bottom: 15px; color: #6e6e6e;">
            Die Erstattung wird innerhalb von 5–10 Werktagen auf deiner Karte gutgeschrieben.
          </td>
        </tr>
        <tr>
          <td class="text-14 lh-22 a-center pb-25" style="font-size: 14px; line-height: 22px; font-family: 'PT Sans', Arial, sans-serif; min-width: auto !important; text-align: center; padding-bottom: 25px; color: #6e6e6e;">
            Bei Fragen kannst du dich jederzeit an uns wenden.
          </td>
        </tr>
      `;

      const html = buildEmailTemplate(
        {
          title: "Erstattungsbestätigung",
          heading: "Erstattungsbestätigung",
          headerImage: "https://cdn-icons-png.flaticon.com/512/4108/4108843.png",
          headerImageAlt: "Erstattung",
          content: emailContent,
        },
        company
      );

      const text = `Erstattungsbestätigung

Hallo ${studentFirstName},

wir möchten dich darüber informieren, dass eine Erstattung für deine Zahlung verarbeitet wurde.

Erstattungsbetrag: ${formattedAmount}
Grund: ${reasonText}
Datum: ${refundDate}
Zahlungsreferenz: ${paymentIntent.stripe_payment_intent_id}

Die Erstattung wird innerhalb von 5-10 Werktagen auf deiner Karte gutgeschrieben.

Bei Fragen kannst du dich jederzeit an uns wenden.

Mit freundlichen Grüßen,
${company.companyName || ""}`;

      const resend = new Resend(env.RESEND_API_KEY);
      await resend.emails.send({
        from: env.RESEND_FROM_EMAIL,
        to: studentEmail,
        subject: `Erstattungsbestätigung — ${formattedAmount}`,
        html,
        text,
      });

      logger.info(`📧 Refund notification email sent to ${studentEmail} (${formattedAmount})`);
    }
  } catch (postRefundError) {
    // Post-refund tasks should not fail the refund itself
    logger.error(
      "Post-refund processing error (refund still succeeded):",
      postRefundError instanceof Error ? postRefundError : new Error(String(postRefundError))
    );
  }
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
