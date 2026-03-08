/**
 * Stripe Webhook Service
 * Handles incoming webhook events from Stripe
 * Implements idempotent processing to prevent duplicate handling
 */

import type Stripe from "stripe";
import { Decimal } from "@prisma/client/runtime/library";
import { InvoiceStatus, PaymentRecordStatus, Prisma, ReceiptType } from "@prisma/client";
import prisma from "../../prismaClient.js";
import { getStripeClient } from "./stripe-client.js";
import { updatePaymentIntentStatus } from "./stripe-payment-service.js";
import { decrypt } from "../../utils/crypto-utils.js";
import { AppError } from "../../middleware/appError.js";
import { logger } from "../../utils/logger.js";
import {
  createLedgerEntry,
  syncBenefactorFinancials,
  syncStudentFinancials,
  LedgerEntryType,
  LedgerReferenceType,
} from "../db/fahrschule/reconciliation/index.js";
import { sendPushNotification } from "../push-notification-service.js";
import {
  sendReceiptEmailService,
  sendPaymentFailedEmailService,
} from "../db/fahrschule/studentEmailService.js";
import { getPaymentReceiptPDFService } from "../db/fahrschule/paymentCollectionService.js";
import { formatGermanNumber, formatGermanDate } from "../db/fahrschule/receiptService.js";
import { getCompanySettings } from "../db/fahrschule/companySettings.js";
import { clearBookingRestrictionService } from "../db/fahrschule/paymentReminderService.js";
import i18next from "../../config/i18n.js";

// ============================================================
// Types
// ============================================================

interface WebhookProcessResult {
  processed: boolean;
  eventId: string;
  eventType: string;
  message?: string;
}

// ============================================================
// Webhook Verification
// ============================================================

/**
 * Verifies and parses a Stripe webhook event
 * @param payload Raw request body as string
 * @param signature Stripe-Signature header value
 */
export async function verifyWebhookSignature(
  payload: string | Buffer,
  signature: string
): Promise<Stripe.Event> {
  // Get webhook secret from settings
  const settings = await prisma.companySettings.findFirst({
    select: {
      stripe_webhook_secret: true,
    },
  });

  if (!settings?.stripe_webhook_secret) {
    throw new AppError("Stripe webhook secret not configured", 500);
  }

  // Decrypt webhook secret
  let webhookSecret: string;
  try {
    webhookSecret = decrypt(settings.stripe_webhook_secret);
  } catch (error) {
    logger.error("Failed to decrypt webhook secret:", error as Error);
    throw new AppError("Failed to decrypt webhook configuration", 500);
  }

  // Verify signature using Stripe SDK
  const stripe = await getStripeClient();
  try {
    return stripe.webhooks.constructEvent(payload, signature, webhookSecret);
  } catch (error) {
    const stripeError = error as Stripe.errors.StripeSignatureVerificationError;
    logger.error("Webhook signature verification failed:", stripeError);
    throw new AppError("Invalid webhook signature", 401);
  }
}

// ============================================================
// Webhook Processing
// ============================================================

/**
 * Processes a webhook event with idempotency
 * Returns early if event was already processed
 */
export async function processWebhookEvent(event: Stripe.Event): Promise<WebhookProcessResult> {
  const eventId = event.id;
  const eventType = event.type;

  // Check if already processed (idempotency)
  const existingEvent = await prisma.stripeWebhookEvent.findUnique({
    where: { stripe_event_id: eventId },
  });

  if (existingEvent?.processed) {
    return {
      processed: false,
      eventId,
      eventType,
      message: "Event already processed",
    };
  }

  // Create or update event record
  const webhookEvent = await prisma.stripeWebhookEvent.upsert({
    where: { stripe_event_id: eventId },
    create: {
      stripe_event_id: eventId,
      event_type: eventType,
      api_version: event.api_version || null,
      payload: event as unknown as object,
      attempts: 1,
    },
    update: {
      attempts: { increment: 1 },
    },
  });

  try {
    // Route to appropriate handler
    await routeWebhookEvent(event);

    // Mark as processed
    await prisma.stripeWebhookEvent.update({
      where: { id: webhookEvent.id },
      data: {
        processed: true,
        processed_at: new Date(),
        last_error: null,
      },
    });

    return {
      processed: true,
      eventId,
      eventType,
    };
  } catch (error) {
    // Log error but don't throw - we want to return 200 to Stripe
    const errorMessage = error instanceof Error ? error.message : "Unknown error";

    await prisma.stripeWebhookEvent.update({
      where: { id: webhookEvent.id },
      data: {
        last_error: errorMessage,
      },
    });

    logger.error(`Webhook processing error for ${eventType}:`, error as Error);

    return {
      processed: false,
      eventId,
      eventType,
      message: errorMessage,
    };
  }
}

/**
 * Routes webhook events to appropriate handlers
 */
async function routeWebhookEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    // PaymentIntent events
    case "payment_intent.succeeded":
      await handlePaymentIntentSucceeded(event.data.object as Stripe.PaymentIntent);
      break;

    case "payment_intent.payment_failed":
      await handlePaymentIntentFailed(event.data.object as Stripe.PaymentIntent);
      break;

    case "payment_intent.canceled":
      await handlePaymentIntentCanceled(event.data.object as Stripe.PaymentIntent);
      break;

    case "payment_intent.processing":
      await handlePaymentIntentProcessing(event.data.object as Stripe.PaymentIntent);
      break;

    case "payment_intent.requires_action":
      await handlePaymentIntentRequiresAction(event.data.object as Stripe.PaymentIntent);
      break;

    // Refund events
    case "charge.refunded":
      await handleChargeRefunded(event.data.object as Stripe.Charge);
      break;

    case "refund.created":
      await handleRefundCreated(event.data.object as Stripe.Refund);
      break;

    case "refund.updated":
      await handleRefundUpdated(event.data.object as Stripe.Refund);
      break;

    // Setup intent events (save card flow)
    case "setup_intent.succeeded":
      await handleSetupIntentSucceeded(event.data.object as Stripe.SetupIntent);
      break;

    // Payment method events
    case "payment_method.attached":
      await handlePaymentMethodAttached(event.data.object as Stripe.PaymentMethod);
      break;

    case "payment_method.detached":
      await handlePaymentMethodDetached(event.data.object as Stripe.PaymentMethod);
      break;

    // Customer events
    case "customer.deleted":
      await handleCustomerDeleted(event.data.object as Stripe.Customer);
      break;

    // Checkout session events (standalone invoices)
    case "checkout.session.completed":
      await handleCheckoutSessionCompleted(event.data.object as Stripe.Checkout.Session);
      break;

    default:
      // Log unhandled event types for monitoring
      logger.debug(`Unhandled webhook event type: ${event.type}`);
  }
}

// ============================================================
// Event Handlers
// ============================================================

/**
 * Handle successful payment intent - creates PaymentRecord, updates invoices, and balances
 * This replicates the standard payment collection flow for Stripe payments
 */
async function handlePaymentIntentSucceeded(paymentIntent: Stripe.PaymentIntent): Promise<void> {
  logger.info(`PaymentIntent succeeded: ${paymentIntent.id}`);

  // Update the payment intent status first
  await updatePaymentIntentStatus(paymentIntent.id, paymentIntent);

  // Get our StripePaymentIntent record
  const stripePaymentIntentRecord = await prisma.stripePaymentIntent.findUnique({
    where: { stripe_payment_intent_id: paymentIntent.id },
    include: {
      stripe_customer: true,
      payment_record: true,
    },
  });

  if (!stripePaymentIntentRecord) {
    logger.warn(`StripePaymentIntent not found for ${paymentIntent.id} - may be external payment`);
    return;
  }

  // Check if payment record already exists (idempotency)
  if (stripePaymentIntentRecord.payment_record_id) {
    logger.info(`PaymentRecord already exists for ${paymentIntent.id}`);
    return;
  }

  // Determine payer type and ID from StripeCustomer
  const stripeCustomer = stripePaymentIntentRecord.stripe_customer;
  if (!stripeCustomer) {
    logger.warn(`No StripeCustomer linked to payment intent ${paymentIntent.id}`);
    return;
  }

  const payerType: "student" | "benefactor" = stripeCustomer.student_id ? "student" : "benefactor";
  const payerId = stripeCustomer.student_id ?? stripeCustomer.benefactor_id;

  if (!payerId) {
    logger.error(`StripeCustomer ${stripeCustomer.id} has no student_id or benefactor_id`);
    return;
  }

  // Get invoice IDs from the payment intent record
  const invoiceIds = (stripePaymentIntentRecord.invoice_ids as string[] | null) ?? [];
  const paymentAmount = new Decimal(stripePaymentIntentRecord.amount);

  // Process the payment within a transaction and capture result
  const paymentResult = await prisma.$transaction(
    async tx => {
      // Generate payment number
      const paymentNum = await generatePaymentNumber(tx);

      // Get invoices to process
      const invoices =
        invoiceIds.length > 0
          ? await tx.trainingInvoice.findMany({
              where: { id: { in: invoiceIds } },
              select: {
                id: true,
                balance_due: true,
                status: true,
                invoice_number_formatted: true,
                due_date: true,
                student_id: true,
                benefactor_id: true,
              },
              orderBy: [
                { due_date: "asc" }, // FIFO - oldest first
                { issue_date: "asc" },
              ],
            })
          : [];

      // Calculate how much goes to invoices vs overpayment
      const totalInvoiceDue = invoices.reduce(
        (sum, inv) => sum.plus(new Decimal(inv.balance_due ?? 0)),
        new Decimal(0)
      );

      const overpaymentAmount = paymentAmount.greaterThan(totalInvoiceDue)
        ? paymentAmount.minus(totalInvoiceDue)
        : new Decimal(0);

      // Create PaymentRecord
      const paymentRecord = await tx.paymentRecord.create({
        data: {
          payment_number: paymentNum.formatted,
          payment_prefix: paymentNum.prefix,
          payment_year: paymentNum.year,
          payment_sequence: paymentNum.sequence,
          student_id: payerType === "student" ? payerId : null,
          benefactor_id: payerType === "benefactor" ? payerId : null,
          total_amount: paymentAmount,
          credit_applied: new Decimal(0), // No credit deduction for Stripe payments
          overpayment_credited: overpaymentAmount,
          payment_methods: [
            {
              method: "STRIPE",
              amount: paymentAmount.toNumber(),
              stripe_payment_intent_id: paymentIntent.id,
            },
          ] as unknown as Prisma.InputJsonValue,
          calculation_data: Prisma.JsonNull,
          recorded_by_id: "system", // System account for automated payments
          notes: `Stripe payment via ${stripePaymentIntentRecord.payment_type}`,
          status: PaymentRecordStatus.COMPLETED,
        },
      });

      // Link PaymentRecord to StripePaymentIntent
      await tx.stripePaymentIntent.update({
        where: { id: stripePaymentIntentRecord.id },
        data: { payment_record_id: paymentRecord.id },
      });

      // Generate receipt number and create PaymentReceipt
      // This is required for PDF receipt generation
      const receiptNum = await generateReceiptNumber(tx);
      await tx.paymentReceipt.create({
        data: {
          receipt_number: receiptNum.formatted,
          receipt_prefix: receiptNum.prefix,
          receipt_year: receiptNum.year,
          receipt_sequence: receiptNum.sequence,
          payment_id: paymentRecord.id,
          type: ReceiptType.QUITTUNG,
        },
      });

      logger.info(
        `Receipt ${receiptNum.formatted} created for payment ${paymentRecord.payment_number}`
      );

      // Create payment allocations and update invoices - optimized to reduce N+1 queries
      let remainingFunds = paymentAmount;

      // First, calculate all allocations without database operations
      const allocationData: Array<{
        invoiceId: string;
        amount: Decimal;
        newBalanceDue: Decimal;
        newStatus: InvoiceStatus;
        invoiceNumber: string;
      }> = [];

      for (const invoice of invoices) {
        if (remainingFunds.lessThanOrEqualTo(0)) {
          break;
        }

        const balanceDue = new Decimal(invoice.balance_due ?? 0);
        const amountToAllocate = Decimal.min(remainingFunds, balanceDue);
        const newBalanceDue = balanceDue.minus(amountToAllocate);
        const newStatus = newBalanceDue.lessThanOrEqualTo(0)
          ? InvoiceStatus.PAID
          : InvoiceStatus.SENT;

        allocationData.push({
          invoiceId: invoice.id,
          amount: amountToAllocate,
          newBalanceDue,
          newStatus,
          invoiceNumber: invoice.invoice_number_formatted,
        });

        remainingFunds = remainingFunds.minus(amountToAllocate);
      }

      // Batch create all payment allocations using createMany
      if (allocationData.length > 0) {
        await tx.paymentAllocation.createMany({
          data: allocationData.map(alloc => ({
            payment_id: paymentRecord.id,
            invoice_id: alloc.invoiceId,
            amount: alloc.amount,
          })),
        });

        // Update invoices in parallel (still individual updates since they have different data)
        // This is more efficient than sequential awaits
        await Promise.all(
          allocationData.map(alloc =>
            tx.trainingInvoice.update({
              where: { id: alloc.invoiceId },
              data: {
                amount_paid: { increment: alloc.amount.toNumber() },
                balance_due: alloc.newBalanceDue,
                status: alloc.newStatus,
                paid_at: alloc.newStatus === InvoiceStatus.PAID ? new Date() : undefined,
              },
            })
          )
        );

        // Log all allocations
        for (const alloc of allocationData) {
          logger.info(
            `Allocated ${alloc.amount} to invoice ${alloc.invoiceNumber}, new balance: ${alloc.newBalanceDue}`
          );
        }
      }

      // Handle overpayment - credit to balance
      if (overpaymentAmount.greaterThan(0)) {
        if (payerType === "student") {
          await tx.student.update({
            where: { id: payerId },
            data: { balance: { increment: overpaymentAmount.toNumber() } },
          });
        } else {
          await tx.benefactor.update({
            where: { id: payerId },
            data: { balance: { increment: overpaymentAmount.toNumber() } },
          });
        }

        logger.info(`Credited ${overpaymentAmount} overpayment to ${payerType} ${payerId}`);
      }

      // Create ledger entry for payment received
      await createLedgerEntry(
        {
          entityType: payerType,
          entityId: payerId,
          entryType: LedgerEntryType.PAYMENT_RECEIVED,
          amount: paymentAmount,
          referenceType: LedgerReferenceType.PAYMENT_RECORD,
          referenceId: paymentRecord.id,
          description: `Stripe-Zahlung: ${paymentRecord.payment_number}`,
          recordedById: "system",
        },
        tx
      );

      // Create ledger entry for overpayment credit if applicable
      if (overpaymentAmount.greaterThan(0)) {
        await createLedgerEntry(
          {
            entityType: payerType,
            entityId: payerId,
            entryType: LedgerEntryType.CREDIT_TOP_UP,
            amount: overpaymentAmount,
            referenceType: LedgerReferenceType.PAYMENT_RECORD,
            referenceId: paymentRecord.id,
            description: `Überzahlung gutgeschrieben: ${paymentRecord.payment_number}`,
            recordedById: "system",
          },
          tx
        );
      }

      // Sync financials based on payer type
      if (payerType === "benefactor") {
        await syncBenefactorFinancials(payerId, tx);
      } else if (payerType === "student") {
        await syncStudentFinancials(payerId, tx);
      }

      logger.info(
        `Payment ${paymentRecord.payment_number} created for Stripe payment ${paymentIntent.id}`,
        {
          paymentRecordId: paymentRecord.id,
          payerType,
          payerId,
          totalAmount: paymentAmount.toString(),
          invoicesCount: invoices.length,
          overpaymentCredited: overpaymentAmount.toString(),
        }
      );

      // Return data needed for post-transaction notifications
      return {
        paymentRecordId: paymentRecord.id,
        paymentNumber: paymentRecord.payment_number,
      };
    },
    { maxWait: 15000, timeout: 30000 }
  );

  // Clear booking restriction for students after successful payment
  // This is important: when an overdue invoice is paid, the restriction should be lifted
  if (payerType === "student") {
    try {
      const cleared = await clearBookingRestrictionService(payerId);
      if (cleared) {
        logger.info(`Booking restriction cleared for student ${payerId} after Stripe payment`);
      }
    } catch (error) {
      // Log but don't fail - payment was successful, restriction clearing is secondary
      logger.error("Failed to clear booking restriction after Stripe payment:", error as Error);
    }
  }

  // Send notifications after transaction completes successfully
  await sendPaymentSuccessNotifications({
    paymentRecordId: paymentResult.paymentRecordId,
    paymentNumber: paymentResult.paymentNumber,
    payerType,
    payerId,
    stripeCustomer,
    paymentAmount,
    paymentType: stripePaymentIntentRecord.payment_type || "card",
  });
}

/**
 * Send email receipt for successful payment (no push notification on success)
 */
async function sendPaymentSuccessNotifications(params: {
  paymentRecordId: string;
  paymentNumber: string;
  payerType: "student" | "benefactor";
  payerId: string;
  stripeCustomer: { student_id: string | null; benefactor_id: string | null };
  paymentAmount: Decimal;
  paymentType: string;
}): Promise<void> {
  const { paymentRecordId, paymentNumber, payerType, payerId, paymentAmount, paymentType } = params;

  logger.info(`🔔 Starting payment success email notification for ${paymentNumber}`, {
    paymentRecordId,
    payerType,
    payerId,
    paymentType,
    amount: paymentAmount.toString(),
  });

  try {
    // Get payer details for email
    let email: string | null = null;
    let firstName = "";
    let newBalance = new Decimal(0);

    if (payerType === "student") {
      const student = await prisma.student.findUnique({
        where: { id: payerId },
        select: { id: true, email: true, first_name: true, balance: true },
      });
      if (student) {
        email = student.email;
        firstName = student.first_name;
        newBalance = new Decimal(student.balance ?? 0);
      }
    } else {
      const benefactor = await prisma.benefactor.findUnique({
        where: { id: payerId },
        select: { email: true, name: true, balance: true },
      });
      if (benefactor) {
        email = benefactor.email;
        firstName = benefactor.name?.split(" ")[0] || "";
        newBalance = new Decimal(benefactor.balance ?? 0);
      }
    }

    // Get company settings for email
    const companySettings = await getCompanySettings();
    const branchName = companySettings.company_name || "Fahrschule";

    // Map payment type to display label
    const paymentMethodLabels: Record<string, string> = {
      card: "Kreditkarte",
      apple_pay: "Apple Pay",
      google_pay: "Google Pay",
      sepa: "SEPA-Lastschrift",
      saved_card: "Gespeicherte Karte",
      klarna: "Klarna",
      paypal: "PayPal",
    };
    const paymentMethodLabel = paymentMethodLabels[paymentType] || paymentType;

    // Send receipt email with PDF attachment
    if (email) {
      logger.info(`📧 Preparing receipt email for ${email}`, {
        paymentNumber,
        firstName,
        amount: formatGermanNumber(paymentAmount.toNumber()),
        paymentMethod: paymentMethodLabel,
        newBalance: formatGermanNumber(newBalance.toNumber()),
        branchName,
      });

      try {
        logger.info(`📄 Generating PDF receipt for payment ${paymentRecordId}`);
        const pdfBuffer = await getPaymentReceiptPDFService(paymentRecordId, "de");
        logger.info(`📄 PDF receipt generated, size: ${pdfBuffer.length} bytes`);

        await sendReceiptEmailService({
          email,
          firstName,
          receiptNumber: paymentNumber,
          amount: formatGermanNumber(paymentAmount.toNumber()),
          paymentMethod: paymentMethodLabel,
          paymentDate: formatGermanDate(new Date()),
          newBalance: formatGermanNumber(newBalance.toNumber()),
          branchName,
          pdfBuffer,
          language: "de",
        });

        logger.info(`📧 Receipt email sent successfully to ${email} for payment ${paymentNumber}`);
      } catch (emailError) {
        // Don't fail the webhook if email fails
        logger.error("❌ Failed to send receipt email:", emailError as Error);
      }
    } else {
      logger.warn(`⚠️ No email found for ${payerType} ${payerId}, skipping receipt email`);
    }

    // NOTE: No push notification on success - only send push on payment failure
  } catch (error) {
    // Log error but don't fail the webhook
    logger.error("Failed to send payment success email:", error as Error);
  }
}

/**
 * Generate a unique payment number
 * Format: P-2026-00001
 */
async function generatePaymentNumber(
  tx: Prisma.TransactionClient
): Promise<{ prefix: string; year: number; sequence: number; formatted: string }> {
  const prefix = "P";
  const year = new Date().getFullYear();

  const lastPayment = await tx.paymentRecord.findFirst({
    where: {
      payment_prefix: prefix,
      payment_year: year,
    },
    orderBy: {
      payment_sequence: "desc",
    },
    select: {
      payment_sequence: true,
    },
  });

  const sequence = (lastPayment?.payment_sequence ?? 0) + 1;
  const formatted = `${prefix}-${year}-${sequence.toString().padStart(5, "0")}`;

  return { prefix, year, sequence, formatted };
}

/**
 * Generate a unique receipt number
 * Format: QU-2026-00001
 */
async function generateReceiptNumber(
  tx: Prisma.TransactionClient
): Promise<{ prefix: string; year: number; sequence: number; formatted: string }> {
  const prefix = "QU";
  const year = new Date().getFullYear();

  const lastReceipt = await tx.paymentReceipt.findFirst({
    where: {
      receipt_prefix: prefix,
      receipt_year: year,
    },
    orderBy: {
      receipt_sequence: "desc",
    },
    select: {
      receipt_sequence: true,
    },
  });

  const sequence = (lastReceipt?.receipt_sequence ?? 0) + 1;
  const formatted = `${prefix}-${year}-${sequence.toString().padStart(5, "0")}`;

  return { prefix, year, sequence, formatted };
}

async function handlePaymentIntentFailed(paymentIntent: Stripe.PaymentIntent): Promise<void> {
  logger.warn(`PaymentIntent failed: ${paymentIntent.id}`, {
    errorCode: paymentIntent.last_payment_error?.code,
    errorMessage: paymentIntent.last_payment_error?.message,
  });
  await updatePaymentIntentStatus(paymentIntent.id, paymentIntent);

  // Send email AND push notification to the user about the failed payment
  try {
    // Get the StripePaymentIntent record with customer info
    const stripePaymentIntentRecord = await prisma.stripePaymentIntent.findUnique({
      where: { stripe_payment_intent_id: paymentIntent.id },
      include: {
        stripe_customer: {
          include: {
            student: {
              select: { id: true, first_name: true, email: true },
            },
            benefactor: {
              select: { id: true, name: true, email: true },
            },
          },
        },
      },
    });

    if (!stripePaymentIntentRecord?.stripe_customer) {
      logger.warn(`No customer found for failed payment ${paymentIntent.id}`);
      return;
    }

    const customer = stripePaymentIntentRecord.stripe_customer;
    const firstName =
      customer.student?.first_name ?? customer.benefactor?.name?.split(" ")[0] ?? "";
    const email = customer.student?.email ?? customer.benefactor?.email ?? null;

    // Get error code and format amount
    const errorCode = paymentIntent.last_payment_error?.code || "payment_failed";
    const amount = formatGermanNumber(paymentIntent.amount / 100);

    // Map payment type to display label
    const paymentType = stripePaymentIntentRecord.payment_type || "card";
    const paymentMethodLabels: Record<string, string> = {
      card: "Kreditkarte",
      apple_pay: "Apple Pay",
      google_pay: "Google Pay",
      sepa: "SEPA-Lastschrift",
      saved_card: "Gespeicherte Karte",
      klarna: "Klarna",
      paypal: "PayPal",
    };
    const paymentMethodLabel = paymentMethodLabels[paymentType] || paymentType;

    // Get company settings
    const companySettings = await getCompanySettings();
    const branchName = companySettings.company_name || "Fahrschule";

    // Send email notification about the failed payment
    if (email) {
      try {
        await sendPaymentFailedEmailService({
          email,
          firstName,
          amount,
          paymentMethod: paymentMethodLabel,
          paymentDate: formatGermanDate(new Date()),
          errorCode,
          branchName,
          language: "de",
        });
        logger.info(`📧 Payment failed email sent to ${email} for payment ${paymentIntent.id}`);
      } catch (emailError) {
        // Don't fail the webhook if email fails
        logger.error("❌ Failed to send payment failed email:", emailError as Error);
      }
    } else {
      logger.warn(`⚠️ No email found for customer, skipping payment failed email`);
    }

    // Look up Account by entity_type and entity_id for push notification
    // Note: Only students have accounts (EntityType doesn't include BENEFACTOR)
    let accountId: string | null = null;
    if (customer.student) {
      const account = await prisma.account.findFirst({
        where: { entity_type: "STUDENT", entity_id: customer.student.id },
        select: { id: true },
      });
      accountId = account?.id ?? null;
    }

    // Send push notification (only for students who have accounts)
    if (accountId) {
      try {
        await sendPushNotification(accountId, {
          title: i18next.t("success:notification.payment_failed_title", { lng: "de" }),
          body: i18next.t("success:notification.payment_failed_message", {
            lng: "de",
            amount,
            firstName,
          }),
          data: {
            type: "payment_failed",
            entityType: "StripePaymentIntent",
            entityId: stripePaymentIntentRecord.id,
            screen: "/(student)/payments",
            errorCode,
          },
          sound: "default",
          priority: "high",
        });
        logger.info(`📱 Push notification sent for failed payment ${paymentIntent.id}`, {
          accountId,
        });
      } catch (pushError) {
        // Don't fail the webhook if push notification fails
        logger.error("Failed to send payment failure push notification:", pushError as Error);
      }
    }
  } catch (error) {
    // Don't fail the webhook if notification fails
    logger.error("Failed to send payment failure notifications:", error as Error);
  }
}

async function handlePaymentIntentCanceled(paymentIntent: Stripe.PaymentIntent): Promise<void> {
  logger.info(`PaymentIntent canceled: ${paymentIntent.id}`);
  await updatePaymentIntentStatus(paymentIntent.id, paymentIntent);
}

async function handlePaymentIntentProcessing(paymentIntent: Stripe.PaymentIntent): Promise<void> {
  logger.info(`PaymentIntent processing: ${paymentIntent.id}`);
  await updatePaymentIntentStatus(paymentIntent.id, paymentIntent);
}

async function handlePaymentIntentRequiresAction(
  paymentIntent: Stripe.PaymentIntent
): Promise<void> {
  logger.info(`PaymentIntent requires action: ${paymentIntent.id}`);
  await updatePaymentIntentStatus(paymentIntent.id, paymentIntent);
}

async function handleChargeRefunded(charge: Stripe.Charge): Promise<void> {
  logger.info(`Charge refunded: ${charge.id}`);
  // Update refund status will be handled by refund.updated event
}

async function handleRefundCreated(refund: Stripe.Refund): Promise<void> {
  logger.info(`Refund created: ${refund.id}`);

  // Check if we have this refund in our database
  const existingRefund = await prisma.stripeRefund.findUnique({
    where: { stripe_refund_id: refund.id },
  });

  if (existingRefund) {
    // Update status
    await prisma.stripeRefund.update({
      where: { stripe_refund_id: refund.id },
      data: {
        status: mapRefundStatus(refund.status),
      },
    });
  }
  // If not found, it might have been created by another system
  // Log for monitoring
}

async function handleRefundUpdated(refund: Stripe.Refund): Promise<void> {
  logger.info(`Refund updated: ${refund.id}, status: ${refund.status}`);

  const status = mapRefundStatus(refund.status);

  await prisma.stripeRefund.updateMany({
    where: { stripe_refund_id: refund.id },
    data: {
      status,
      succeeded_at: status === "SUCCEEDED" ? new Date() : undefined,
      failed_at: status === "FAILED" ? new Date() : undefined,
    },
  });
}

/**
 * Handle successful setup intent - saves the payment method to our database
 * This is triggered when a customer successfully adds a card via SetupIntent
 */
async function handleSetupIntentSucceeded(setupIntent: Stripe.SetupIntent): Promise<void> {
  logger.info(`SetupIntent succeeded: ${setupIntent.id}`);

  const paymentMethodId = setupIntent.payment_method;
  const customerId = setupIntent.customer;

  if (!paymentMethodId || typeof paymentMethodId !== "string") {
    logger.warn(`SetupIntent ${setupIntent.id} has no payment_method attached`);
    return;
  }

  if (!customerId || typeof customerId !== "string") {
    logger.warn(`SetupIntent ${setupIntent.id} has no customer attached`);
    return;
  }

  // Get the student_id from metadata
  const studentId = setupIntent.metadata?.student_id;
  if (!studentId) {
    logger.warn(`SetupIntent ${setupIntent.id} has no student_id in metadata`);
    return;
  }

  // Check if payment method already exists (idempotency)
  const existingMethod = await prisma.stripePaymentMethod.findUnique({
    where: { stripe_payment_method_id: paymentMethodId },
  });

  if (existingMethod) {
    logger.info(`Payment method ${paymentMethodId} already exists in database`);
    return;
  }

  // Get our StripeCustomer record
  const stripeCustomer = await prisma.stripeCustomer.findFirst({
    where: { stripe_customer_id: customerId },
  });

  if (!stripeCustomer) {
    logger.warn(`StripeCustomer not found for Stripe customer ${customerId}`);
    return;
  }

  // Fetch payment method details from Stripe
  const stripe = await getStripeClient();
  const paymentMethod = await stripe.paymentMethods.retrieve(paymentMethodId);

  if (!paymentMethod.card) {
    logger.warn(`Payment method ${paymentMethodId} is not a card`);
    return;
  }

  // Check if this is the first payment method for this customer (make it default)
  const existingMethodsCount = await prisma.stripePaymentMethod.count({
    where: {
      stripe_customer_id: stripeCustomer.id,
      is_active: true,
      removed_at: null,
    },
  });

  const isFirstMethod = existingMethodsCount === 0;

  // Save payment method to our database
  await prisma.stripePaymentMethod.create({
    data: {
      stripe_payment_method_id: paymentMethodId,
      stripe_customer_id: stripeCustomer.id,
      card_brand: paymentMethod.card.brand,
      card_last4: paymentMethod.card.last4,
      card_exp_month: paymentMethod.card.exp_month,
      card_exp_year: paymentMethod.card.exp_year,
      is_default: isFirstMethod,
      is_active: true,
      consent_given_at: new Date(), // Always set - consent is required to save cards
      consent_ip_address: setupIntent.metadata?.consent_ip_address || null,
      consent_user_agent: setupIntent.metadata?.consent_user_agent || null,
    },
  });

  // If this is the first method, also update the customer's default payment method
  if (isFirstMethod) {
    await prisma.stripeCustomer.update({
      where: { id: stripeCustomer.id },
      data: { default_payment_method_id: paymentMethodId },
    });

    // Also update in Stripe
    await stripe.customers.update(customerId, {
      invoice_settings: { default_payment_method: paymentMethodId },
    });
  }

  logger.info(`Saved payment method ${paymentMethodId} for customer ${stripeCustomer.id}`, {
    cardBrand: paymentMethod.card.brand,
    cardLast4: paymentMethod.card.last4,
    isDefault: isFirstMethod,
  });
}

async function handlePaymentMethodAttached(paymentMethod: Stripe.PaymentMethod): Promise<void> {
  logger.info(`Payment method attached: ${paymentMethod.id}`);
  // Payment method creation is typically handled by the setup flow
  // This event confirms attachment was successful
}

async function handlePaymentMethodDetached(paymentMethod: Stripe.PaymentMethod): Promise<void> {
  logger.info(`Payment method detached: ${paymentMethod.id}`);

  // Mark as inactive in our database
  await prisma.stripePaymentMethod.updateMany({
    where: { stripe_payment_method_id: paymentMethod.id },
    data: {
      is_active: false,
      removed_at: new Date(),
    },
  });
}

async function handleCustomerDeleted(customer: Stripe.Customer): Promise<void> {
  logger.info(`Customer deleted in Stripe: ${customer.id}`);

  // Remove from our database
  await prisma.stripeCustomer.deleteMany({
    where: { stripe_customer_id: customer.id },
  });
}

/**
 * Handle completed Checkout Session for standalone invoices.
 * When a customer pays via a Stripe Checkout link on a standalone invoice,
 * this handler records the payment and updates the invoice status.
 *
 * Training invoice payments go through the payment_intent.succeeded path instead
 * (they create StripePaymentIntent records; standalone invoices do not).
 */
async function handleCheckoutSessionCompleted(session: Stripe.Checkout.Session): Promise<void> {
  // Only handle standalone invoice payments
  if (session.metadata?.source !== "babm_standalone") {
    logger.debug(`Checkout session ${session.id} is not a standalone invoice — skipping`);
    return;
  }

  const invoiceId = session.metadata?.invoice_id;
  const businessId = session.metadata?.business_id;

  if (!invoiceId || !businessId) {
    logger.warn(`Checkout session ${session.id} missing invoice_id or business_id metadata`);
    return;
  }

  const amountTotal = session.amount_total;
  if (!amountTotal || amountTotal <= 0) {
    logger.warn(`Checkout session ${session.id} has no amount_total`);
    return;
  }

  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id;

  try {
    const { recordPaymentService } = await import("../db/standalone/standalonePaymentService.js");

    await recordPaymentService({
      invoiceId,
      businessId,
      amount: amountTotal / 100, // Convert from cents
      paymentMethod: "stripe",
      paymentReference: paymentIntentId || session.id,
      paymentProvider: "stripe",
      externalPaymentId: session.id,
    });

    logger.info(
      `Standalone invoice ${invoiceId} payment recorded from checkout session ${session.id}`
    );
  } catch (error: any) {
    // "Invoice has no balance due" means it was already paid (idempotent)
    if (error?.message?.includes("no balance due")) {
      logger.info(`Standalone invoice ${invoiceId} already fully paid — skipping duplicate`);
      return;
    }
    throw error;
  }
}

// ============================================================
// Helper Functions
// ============================================================

function mapRefundStatus(status: string | null): "PENDING" | "SUCCEEDED" | "FAILED" | "CANCELED" {
  switch (status) {
    case "succeeded":
      return "SUCCEEDED";
    case "failed":
      return "FAILED";
    case "canceled":
      return "CANCELED";
    default:
      return "PENDING";
  }
}

/**
 * Gets unprocessed webhook events for retry
 */
export async function getUnprocessedEvents(limit = 100): Promise<
  Array<{
    id: string;
    stripe_event_id: string;
    event_type: string;
    attempts: number;
    last_error: string | null;
  }>
> {
  return prisma.stripeWebhookEvent.findMany({
    where: {
      processed: false,
      attempts: { lt: 5 }, // Max 5 retry attempts
    },
    orderBy: { created_at: "asc" },
    take: limit,
    select: {
      id: true,
      stripe_event_id: true,
      event_type: true,
      attempts: true,
      last_error: true,
    },
  });
}

/**
 * Retries processing a failed webhook event
 */
export async function retryWebhookEvent(eventId: string): Promise<boolean> {
  const event = await prisma.stripeWebhookEvent.findUnique({
    where: { id: eventId },
  });

  if (!event || event.processed) {
    return false;
  }

  // Reconstruct Stripe event from stored payload
  const stripeEvent = event.payload as unknown as Stripe.Event;

  const result = await processWebhookEvent(stripeEvent);
  return result.processed;
}

/**
 * Process a Terminal payment after successful capture
 * This is called directly from the Terminal capture endpoint to ensure
 * PaymentRecords are created and receipt emails are sent without relying on webhooks.
 *
 * This reuses the same logic as handlePaymentIntentSucceeded but can be called
 * synchronously after terminal capture instead of waiting for webhooks.
 */
export async function processTerminalPaymentCapture(
  stripePaymentIntentId: string
): Promise<{ success: boolean; paymentRecordId?: string; error?: string }> {
  logger.info(`📱 Processing Terminal payment capture: ${stripePaymentIntentId}`);

  try {
    // Get Stripe client and retrieve the payment intent
    const stripe = await getStripeClient();
    const paymentIntent = await stripe.paymentIntents.retrieve(stripePaymentIntentId);

    if (paymentIntent.status !== "succeeded") {
      logger.warn(`Terminal payment not in succeeded state: ${paymentIntent.status}`, {
        paymentIntentId: stripePaymentIntentId,
      });
      return { success: false, error: `Payment not succeeded: ${paymentIntent.status}` };
    }

    // Get our StripePaymentIntent record
    const stripePaymentIntentRecord = await prisma.stripePaymentIntent.findUnique({
      where: { stripe_payment_intent_id: stripePaymentIntentId },
      include: {
        stripe_customer: true,
        payment_record: true,
      },
    });

    if (!stripePaymentIntentRecord) {
      logger.warn(`StripePaymentIntent not found for Terminal payment ${stripePaymentIntentId}`);
      return { success: false, error: "Payment intent not found in database" };
    }

    // Check if payment record already exists (idempotency)
    if (stripePaymentIntentRecord.payment_record_id) {
      logger.info(`PaymentRecord already exists for Terminal payment ${stripePaymentIntentId}`, {
        paymentRecordId: stripePaymentIntentRecord.payment_record_id,
      });

      // Still send email notification in case it wasn't sent before
      const existingPaymentRecord = await prisma.paymentRecord.findUnique({
        where: { id: stripePaymentIntentRecord.payment_record_id },
      });

      if (existingPaymentRecord) {
        // Try to send receipt email if not already sent
        await sendTerminalPaymentReceiptEmail(
          stripePaymentIntentRecord.payment_record_id,
          existingPaymentRecord.payment_number,
          stripePaymentIntentRecord
        );
      }

      return { success: true, paymentRecordId: stripePaymentIntentRecord.payment_record_id };
    }

    // Determine payer type and ID from StripeCustomer
    const stripeCustomer = stripePaymentIntentRecord.stripe_customer;
    if (!stripeCustomer) {
      logger.warn(`No StripeCustomer linked to Terminal payment ${stripePaymentIntentId}`);
      return { success: false, error: "No customer linked to payment" };
    }

    const payerType: "student" | "benefactor" = stripeCustomer.student_id
      ? "student"
      : "benefactor";
    const payerId = stripeCustomer.student_id ?? stripeCustomer.benefactor_id;

    if (!payerId) {
      logger.error(`StripeCustomer ${stripeCustomer.id} has no student_id or benefactor_id`);
      return { success: false, error: "Customer has no linked student or benefactor" };
    }

    // Get invoice IDs from the payment intent record
    const invoiceIds = (stripePaymentIntentRecord.invoice_ids as string[] | null) ?? [];
    const paymentAmount = new Decimal(stripePaymentIntentRecord.amount);

    // Process the payment within a transaction
    const paymentResult = await prisma.$transaction(
      async tx => {
        // Generate payment number
        const paymentNum = await generatePaymentNumber(tx);

        // Get invoices to process
        const invoices =
          invoiceIds.length > 0
            ? await tx.trainingInvoice.findMany({
                where: { id: { in: invoiceIds } },
                select: {
                  id: true,
                  balance_due: true,
                  status: true,
                  invoice_number_formatted: true,
                  due_date: true,
                  student_id: true,
                  benefactor_id: true,
                },
                orderBy: [{ due_date: "asc" }, { issue_date: "asc" }],
              })
            : [];

        // Calculate how much goes to invoices vs overpayment
        const totalInvoiceDue = invoices.reduce(
          (sum, inv) => sum.plus(new Decimal(inv.balance_due ?? 0)),
          new Decimal(0)
        );

        const overpaymentAmount = paymentAmount.greaterThan(totalInvoiceDue)
          ? paymentAmount.minus(totalInvoiceDue)
          : new Decimal(0);

        // Create PaymentRecord
        const paymentRecord = await tx.paymentRecord.create({
          data: {
            payment_number: paymentNum.formatted,
            payment_prefix: paymentNum.prefix,
            payment_year: paymentNum.year,
            payment_sequence: paymentNum.sequence,
            student_id: payerType === "student" ? payerId : null,
            benefactor_id: payerType === "benefactor" ? payerId : null,
            total_amount: paymentAmount,
            credit_applied: new Decimal(0),
            overpayment_credited: overpaymentAmount,
            payment_methods: [
              {
                method: "STRIPE",
                amount: paymentAmount.toNumber(),
                stripe_payment_intent_id: stripePaymentIntentId,
              },
            ] as unknown as Prisma.InputJsonValue,
            calculation_data: Prisma.JsonNull,
            recorded_by_id: "system",
            notes: `Tap to Pay Zahlung`,
            status: PaymentRecordStatus.COMPLETED,
          },
        });

        // Link PaymentRecord to StripePaymentIntent
        await tx.stripePaymentIntent.update({
          where: { id: stripePaymentIntentRecord.id },
          data: { payment_record_id: paymentRecord.id },
        });

        // Generate receipt number and create PaymentReceipt
        const receiptNum = await generateReceiptNumber(tx);
        await tx.paymentReceipt.create({
          data: {
            receipt_number: receiptNum.formatted,
            receipt_prefix: receiptNum.prefix,
            receipt_year: receiptNum.year,
            receipt_sequence: receiptNum.sequence,
            payment_id: paymentRecord.id,
            type: ReceiptType.QUITTUNG,
          },
        });

        logger.info(
          `📄 Receipt ${receiptNum.formatted} created for Terminal payment ${paymentRecord.payment_number}`
        );

        // Create payment allocations and update invoices - optimized to reduce N+1 queries
        let remainingFunds = paymentAmount;

        // First, calculate all allocations without database operations
        const allocationData: Array<{
          invoiceId: string;
          amount: Decimal;
          newBalanceDue: Decimal;
          newStatus: InvoiceStatus;
          invoiceNumber: string;
        }> = [];

        for (const invoice of invoices) {
          if (remainingFunds.lessThanOrEqualTo(0)) {
            break;
          }

          const balanceDue = new Decimal(invoice.balance_due ?? 0);
          const amountToAllocate = Decimal.min(remainingFunds, balanceDue);
          const newBalanceDue = balanceDue.minus(amountToAllocate);
          const newStatus = newBalanceDue.lessThanOrEqualTo(0)
            ? InvoiceStatus.PAID
            : InvoiceStatus.SENT;

          allocationData.push({
            invoiceId: invoice.id,
            amount: amountToAllocate,
            newBalanceDue,
            newStatus,
            invoiceNumber: invoice.invoice_number_formatted,
          });

          remainingFunds = remainingFunds.minus(amountToAllocate);
        }

        // Batch create all payment allocations using createMany
        if (allocationData.length > 0) {
          await tx.paymentAllocation.createMany({
            data: allocationData.map(alloc => ({
              payment_id: paymentRecord.id,
              invoice_id: alloc.invoiceId,
              amount: alloc.amount,
            })),
          });

          // Update invoices in parallel
          await Promise.all(
            allocationData.map(alloc =>
              tx.trainingInvoice.update({
                where: { id: alloc.invoiceId },
                data: {
                  amount_paid: { increment: alloc.amount.toNumber() },
                  balance_due: alloc.newBalanceDue,
                  status: alloc.newStatus,
                  paid_at: alloc.newStatus === InvoiceStatus.PAID ? new Date() : undefined,
                },
              })
            )
          );

          // Log all allocations
          for (const alloc of allocationData) {
            logger.info(
              `💳 Allocated ${alloc.amount} to invoice ${alloc.invoiceNumber}, new balance: ${alloc.newBalanceDue}`
            );
          }
        }

        // Handle overpayment - credit to balance
        if (overpaymentAmount.greaterThan(0)) {
          if (payerType === "student") {
            await tx.student.update({
              where: { id: payerId },
              data: { balance: { increment: overpaymentAmount.toNumber() } },
            });
          } else {
            await tx.benefactor.update({
              where: { id: payerId },
              data: { balance: { increment: overpaymentAmount.toNumber() } },
            });
          }
          logger.info(`💰 Credited ${overpaymentAmount} overpayment to ${payerType} ${payerId}`);
        }

        // Create ledger entry for payment received
        await createLedgerEntry(
          {
            entityType: payerType,
            entityId: payerId,
            entryType: LedgerEntryType.PAYMENT_RECEIVED,
            amount: paymentAmount,
            referenceType: LedgerReferenceType.PAYMENT_RECORD,
            referenceId: paymentRecord.id,
            description: `Tap to Pay Zahlung: ${paymentRecord.payment_number}`,
            recordedById: "system",
          },
          tx
        );

        // Create ledger entry for overpayment credit if applicable
        if (overpaymentAmount.greaterThan(0)) {
          await createLedgerEntry(
            {
              entityType: payerType,
              entityId: payerId,
              entryType: LedgerEntryType.CREDIT_TOP_UP,
              amount: overpaymentAmount,
              referenceType: LedgerReferenceType.PAYMENT_RECORD,
              referenceId: paymentRecord.id,
              description: `Überzahlung gutgeschrieben: ${paymentRecord.payment_number}`,
              recordedById: "system",
            },
            tx
          );
        }

        // Sync financials
        if (payerType === "benefactor") {
          await syncBenefactorFinancials(payerId, tx);
        } else {
          await syncStudentFinancials(payerId, tx);
        }

        logger.info(
          `✅ PaymentRecord ${paymentRecord.payment_number} created for Terminal payment ${stripePaymentIntentId}`,
          {
            paymentRecordId: paymentRecord.id,
            payerType,
            payerId,
            totalAmount: paymentAmount.toString(),
            invoicesCount: invoices.length,
          }
        );

        return {
          paymentRecordId: paymentRecord.id,
          paymentNumber: paymentRecord.payment_number,
        };
      },
      { maxWait: 15000, timeout: 30000 }
    );

    // Clear booking restriction for students after successful payment
    if (payerType === "student") {
      try {
        const cleared = await clearBookingRestrictionService(payerId);
        if (cleared) {
          logger.info(
            `🔓 Booking restriction cleared for student ${payerId} after Terminal payment`
          );
        }
      } catch (error) {
        logger.error("Failed to clear booking restriction after Terminal payment:", error as Error);
      }
    }

    // Send receipt email
    await sendTerminalPaymentReceiptEmail(
      paymentResult.paymentRecordId,
      paymentResult.paymentNumber,
      stripePaymentIntentRecord
    );

    return { success: true, paymentRecordId: paymentResult.paymentRecordId };
  } catch (error) {
    logger.error("Failed to process Terminal payment capture:", error as Error);
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

/**
 * Send receipt email for a Terminal (Tap to Pay) payment
 */
async function sendTerminalPaymentReceiptEmail(
  paymentRecordId: string,
  paymentNumber: string,
  stripePaymentIntentRecord: {
    stripe_customer_id: string | null;
    amount: Decimal | { toNumber: () => number };
  }
): Promise<void> {
  try {
    // Get customer details
    const stripeCustomer = stripePaymentIntentRecord.stripe_customer_id
      ? await prisma.stripeCustomer.findUnique({
          where: { id: stripePaymentIntentRecord.stripe_customer_id },
          include: {
            student: { select: { id: true, first_name: true, email: true, balance: true } },
            benefactor: { select: { id: true, name: true, email: true, balance: true } },
          },
        })
      : null;

    if (!stripeCustomer) {
      logger.warn(`No customer found for Terminal payment receipt email`);
      return;
    }

    const payerType = stripeCustomer.student_id ? "student" : "benefactor";
    let email: string | null = null;
    let firstName = "";
    let newBalance = new Decimal(0);

    if (payerType === "student" && stripeCustomer.student) {
      email = stripeCustomer.student.email;
      firstName = stripeCustomer.student.first_name;
      newBalance = new Decimal(stripeCustomer.student.balance ?? 0);
    } else if (stripeCustomer.benefactor) {
      email = stripeCustomer.benefactor.email;
      firstName = stripeCustomer.benefactor.name?.split(" ")[0] || "";
      newBalance = new Decimal(stripeCustomer.benefactor.balance ?? 0);
    }

    if (!email) {
      logger.warn(`No email found for Terminal payment receipt`);
      return;
    }

    // Get company settings
    const companySettings = await getCompanySettings();
    const branchName = companySettings.company_name || "Fahrschule";

    // Get amount
    const paymentAmount =
      typeof stripePaymentIntentRecord.amount === "object" &&
      "toNumber" in stripePaymentIntentRecord.amount
        ? stripePaymentIntentRecord.amount.toNumber()
        : Number(stripePaymentIntentRecord.amount);

    logger.info(`📧 Preparing Terminal payment receipt email for ${email}`, {
      paymentNumber,
      firstName,
      amount: formatGermanNumber(paymentAmount),
      newBalance: formatGermanNumber(newBalance.toNumber()),
      branchName,
    });

    // Generate PDF receipt
    const pdfBuffer = await getPaymentReceiptPDFService(paymentRecordId, "de");
    logger.info(`📄 PDF receipt generated, size: ${pdfBuffer.length} bytes`);

    // Send email
    await sendReceiptEmailService({
      email,
      firstName,
      receiptNumber: paymentNumber,
      amount: formatGermanNumber(paymentAmount),
      paymentMethod: "Tap to Pay",
      paymentDate: formatGermanDate(new Date()),
      newBalance: formatGermanNumber(newBalance.toNumber()),
      branchName,
      pdfBuffer,
      language: "de",
    });

    logger.info(
      `📧 Terminal payment receipt email sent successfully to ${email} for ${paymentNumber}`
    );
  } catch (error) {
    logger.error("❌ Failed to send Terminal payment receipt email:", error as Error);
    // Don't throw - email failure shouldn't fail the payment
  }
}

export default {
  verifyWebhookSignature,
  processWebhookEvent,
  getUnprocessedEvents,
  retryWebhookEvent,
  processTerminalPaymentCapture,
};
