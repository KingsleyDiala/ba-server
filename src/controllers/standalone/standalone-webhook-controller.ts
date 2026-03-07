/**
 * Standalone Invoice Stripe Webhook Controller
 * Handles Stripe webhooks for standalone invoice payments
 * Uses the business-specific Stripe keys (not the driving school's)
 */

import { Request, Response } from "express";
import expressAsyncHandler from "express-async-handler";
import Stripe from "stripe";
import prisma from "../../prismaClient.js";
import { decrypt } from "../../utils/crypto-utils.js";
import { logger } from "../../utils/logger.js";
import { recordPaymentService } from "../../services/db/standalone/standalonePaymentService.js";
import { sendPaymentConfirmationEmail } from "../../services/email/standaloneInvoiceEmailService.js";
import { AppError } from "../../middleware/appError.js";

/**
 * Handle Stripe webhooks for standalone invoices
 * POST /api/v1/standalone/stripe/webhooks
 *
 * NOTE: This endpoint must use raw body parsing, not JSON
 */
export const handleStandaloneWebhook = expressAsyncHandler(async (req: Request, res: Response) => {
  const signature = req.headers["stripe-signature"] as string;

  if (!signature) {
    res.status(400).json({ error: "Missing stripe-signature header" });
    return;
  }

  const rawBody = req.body;
  if (typeof rawBody !== "string" && !Buffer.isBuffer(rawBody)) {
    res.status(400).json({ error: "Invalid webhook body" });
    return;
  }

  // Find all business payment settings with webhook secrets configured
  const paymentSettings = await prisma.businessPaymentSettings.findMany({
    where: {
      stripe_enabled: true,
      stripe_webhook_secret_encrypted: { not: null },
    },
    select: {
      business_id: true,
      stripe_secret_key_encrypted: true,
      stripe_webhook_secret_encrypted: true,
    },
  });

  if (paymentSettings.length === 0) {
    logger.warn("No business payment settings with webhook secrets found");
    res.status(400).json({ error: "No webhook secrets configured" });
    return;
  }

  // Try to verify the signature against each business's webhook secret
  let event: Stripe.Event | null = null;

  for (const settings of paymentSettings) {
    try {
      const webhookSecret = decrypt(settings.stripe_webhook_secret_encrypted!);
      const secretKey = decrypt(settings.stripe_secret_key_encrypted!);
      const stripe = new Stripe(secretKey);

      event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
      break; // Signature verified successfully
    } catch {
      // Try next business's secret
      continue;
    }
  }

  if (!event) {
    logger.warn("Standalone webhook signature verification failed for all configured businesses");
    res.status(400).json({ error: "Webhook signature verification failed" });
    return;
  }

  // Route the event
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const source = session.metadata?.source;

    if (source === "babm_standalone") {
      const invoiceId = session.metadata?.invoice_id;
      const businessId = session.metadata?.business_id;

      if (!invoiceId || !businessId) {
        logger.warn(`Standalone checkout session ${session.id} missing metadata`);
        res.status(200).json({ received: true, processed: false });
        return;
      }

      const amountTotal = session.amount_total;
      if (!amountTotal || amountTotal <= 0) {
        logger.warn(`Standalone checkout session ${session.id} has no amount_total`);
        res.status(200).json({ received: true, processed: false });
        return;
      }

      try {
        await recordPaymentService({
          invoiceId,
          businessId,
          amount: amountTotal / 100,
          paymentMethod: "stripe",
          paymentReference: (session.payment_intent as string) || session.id,
          paymentProvider: "stripe",
          externalPaymentId: session.id,
        });

        logger.info(`Standalone invoice payment recorded via webhook`, {
          invoiceId,
          businessId,
          amount: amountTotal / 100,
          sessionId: session.id,
        });

        // Send payment confirmation email to customer
        try {
          await sendPaymentConfirmationEmail({
            invoiceId,
            businessId,
            amountPaid: amountTotal / 100,
            paymentMethod: "stripe",
          });
        } catch (emailErr) {
          logger.error("Failed to send payment confirmation email", {
            error: (emailErr as Error).message,
            invoiceId,
          });
        }
      } catch (error) {
        if (error instanceof AppError && error.message === "Invoice has no balance due") {
          logger.info(`Standalone invoice ${invoiceId} already fully paid — ignoring duplicate`);
        } else {
          logger.error("Failed to record standalone invoice payment", {
            error: (error as Error).message,
            invoiceId,
            sessionId: session.id,
          });
        }
      }
    }
  }

  // Always return 200 to Stripe
  res.status(200).json({ received: true, processed: true });
});
