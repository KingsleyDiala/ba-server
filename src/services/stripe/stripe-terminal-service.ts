/**
 * Stripe Terminal Service
 * Handles Tap to Pay / NFC payments via Stripe Terminal
 * Used by instructors to collect payments during lesson completion
 */

import type Stripe from "stripe";
import prisma from "../../prismaClient.js";
import { getStripeClient, validateStripeEnabled } from "./stripe-client.js";
import { updatePaymentIntentStatus } from "./stripe-payment-service.js";
import { processTerminalPaymentCapture } from "./stripe-webhook-service.js";
import { AppError } from "../../middleware/appError.js";
import { logger } from "../../utils/logger.js";

// ============================================================
// Types
// ============================================================

interface ConnectionTokenResult {
  secret: string;
  object: string;
}

interface TerminalLocation {
  id: string;
  displayName: string;
  address: {
    city: string | null;
    country: string;
    line1: string | null;
    line2: string | null;
    postalCode: string | null;
    state: string | null;
  };
}

interface CreateLocationInput {
  displayName: string;
  address: {
    city: string;
    country: string;
    line1: string;
    postalCode: string;
    state?: string;
  };
}

// ============================================================
// Connection Token
// ============================================================

/**
 * Creates a connection token for the Terminal SDK
 * This token is short-lived and used to authenticate the mobile SDK
 * @param locationId Optional location to restrict the token to
 */
export async function createConnectionToken(locationId?: string): Promise<ConnectionTokenResult> {
  await validateStripeEnabled();

  const stripe = await getStripeClient();

  // Get location from settings if not provided
  let location = locationId;
  if (!location) {
    const settings = await prisma.companySettings.findFirst({
      select: { stripe_terminal_location_id: true },
    });
    location = settings?.stripe_terminal_location_id || undefined;
  }

  try {
    const connectionToken = await stripe.terminal.connectionTokens.create({
      location,
    });

    return {
      secret: connectionToken.secret,
      object: connectionToken.object,
    };
  } catch (error) {
    const stripeError = error as Stripe.errors.StripeError;
    logger.error("Failed to create connection token:", new Error(stripeError.message));
    throw new AppError("Failed to initialize terminal connection", 500);
  }
}

// ============================================================
// Terminal Locations
// ============================================================

/**
 * Creates a Terminal location
 * Locations represent physical business addresses
 */
export async function createTerminalLocation(
  input: CreateLocationInput
): Promise<TerminalLocation> {
  await validateStripeEnabled();

  const stripe = await getStripeClient();

  try {
    const location = await stripe.terminal.locations.create({
      display_name: input.displayName,
      address: {
        city: input.address.city,
        country: input.address.country,
        line1: input.address.line1,
        postal_code: input.address.postalCode,
        state: input.address.state,
      },
    });

    // Save location ID to company settings
    await prisma.companySettings.updateMany({
      data: {
        stripe_terminal_location_id: location.id,
      },
    });

    return {
      id: location.id,
      displayName: location.display_name,
      address: {
        city: location.address?.city || null,
        country: location.address?.country || "",
        line1: location.address?.line1 || null,
        line2: location.address?.line2 || null,
        postalCode: location.address?.postal_code || null,
        state: location.address?.state || null,
      },
    };
  } catch (error) {
    const stripeError = error as Stripe.errors.StripeError;
    logger.error("Failed to create terminal location:", new Error(stripeError.message));
    throw new AppError("Failed to create terminal location", 500);
  }
}

/**
 * Lists all Terminal locations
 */
export async function listTerminalLocations(): Promise<TerminalLocation[]> {
  await validateStripeEnabled();

  const stripe = await getStripeClient();

  try {
    const locations = await stripe.terminal.locations.list({ limit: 100 });

    return locations.data.map(location => ({
      id: location.id,
      displayName: location.display_name,
      address: {
        city: location.address?.city || null,
        country: location.address?.country || "",
        line1: location.address?.line1 || null,
        line2: location.address?.line2 || null,
        postalCode: location.address?.postal_code || null,
        state: location.address?.state || null,
      },
    }));
  } catch (error) {
    const stripeError = error as Stripe.errors.StripeError;
    logger.error("Failed to list terminal locations:", new Error(stripeError.message));
    throw new AppError("Failed to list terminal locations", 500);
  }
}

/**
 * Gets a Terminal location by ID
 */
export async function getTerminalLocation(locationId: string): Promise<TerminalLocation> {
  await validateStripeEnabled();

  const stripe = await getStripeClient();

  try {
    const location = await stripe.terminal.locations.retrieve(locationId);

    // Check if location was deleted
    if ("deleted" in location && location.deleted) {
      throw new AppError("Terminal location has been deleted", 410);
    }

    // TypeScript now knows this is a Location (not DeletedLocation)
    const loc = location as Stripe.Terminal.Location;

    return {
      id: loc.id,
      displayName: loc.display_name,
      address: {
        city: loc.address?.city || null,
        country: loc.address?.country || "",
        line1: loc.address?.line1 || null,
        line2: loc.address?.line2 || null,
        postalCode: loc.address?.postal_code || null,
        state: loc.address?.state || null,
      },
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    const stripeError = error as Stripe.errors.StripeError;
    logger.error("Failed to get terminal location:", new Error(stripeError.message));
    throw new AppError("Terminal location not found", 404);
  }
}

/**
 * Deletes a Terminal location
 */
export async function deleteTerminalLocation(locationId: string): Promise<void> {
  await validateStripeEnabled();

  const stripe = await getStripeClient();

  try {
    await stripe.terminal.locations.del(locationId);

    // Clear from company settings if it was the default
    const settings = await prisma.companySettings.findFirst({
      select: { stripe_terminal_location_id: true },
    });

    if (settings?.stripe_terminal_location_id === locationId) {
      await prisma.companySettings.updateMany({
        data: {
          stripe_terminal_location_id: null,
        },
      });
    }
  } catch (error) {
    const stripeError = error as Stripe.errors.StripeError;
    if (stripeError.code === "resource_missing") {
      return; // Already deleted
    }
    logger.error("Failed to delete terminal location:", new Error(stripeError.message));
    throw new AppError("Failed to delete terminal location", 500);
  }
}

// ============================================================
// Payment Processing
// ============================================================

/**
 * Captures a Terminal payment after successful tap
 * Called after the mobile SDK has collected the payment method
 *
 * This endpoint is idempotent - if the payment is already captured,
 * it returns success with the captured amount instead of an error.
 * This prevents issues with retries and network failures.
 */
export async function captureTerminalPayment(
  paymentIntentId: string
): Promise<{ status: string; amountCaptured: number }> {
  await validateStripeEnabled();

  const stripe = await getStripeClient();

  try {
    const paymentIntent = await stripe.paymentIntents.capture(paymentIntentId);

    // Update database status to SUCCEEDED
    try {
      await updatePaymentIntentStatus(paymentIntentId, paymentIntent);
      logger.info("Payment intent status updated in database", {
        paymentIntentId,
        status: paymentIntent.status,
      });
    } catch (dbError) {
      // Log but don't fail - the capture succeeded on Stripe
      logger.warn("Failed to update payment intent status in database", {
        paymentIntentId,
        error: dbError instanceof Error ? dbError.message : String(dbError),
      });
    }

    // Process payment record creation and send receipt email
    // This ensures PaymentRecords exist and receipts are sent without relying on webhooks
    try {
      const processResult = await processTerminalPaymentCapture(paymentIntentId);
      if (processResult.success) {
        logger.info("Terminal payment processed successfully", {
          paymentIntentId,
          paymentRecordId: processResult.paymentRecordId,
        });
      } else {
        logger.warn("Terminal payment processing returned non-success", {
          paymentIntentId,
          error: processResult.error,
        });
      }
    } catch (processError) {
      // Log but don't fail - the capture succeeded on Stripe
      logger.warn("Failed to process terminal payment (PaymentRecord/email)", {
        paymentIntentId,
        error: processError instanceof Error ? processError.message : String(processError),
      });
    }

    return {
      status: paymentIntent.status,
      amountCaptured: paymentIntent.amount_received / 100, // Convert from cents
    };
  } catch (error) {
    const stripeError = error as Stripe.errors.StripeError;

    // Handle idempotent capture - if already captured, return success
    // This prevents errors when retries occur after successful capture
    if (stripeError.code === "payment_intent_unexpected_state") {
      try {
        // Retrieve the payment intent to check its actual state
        const existingPI = await stripe.paymentIntents.retrieve(paymentIntentId);

        if (existingPI.status === "succeeded") {
          logger.info("Payment already captured, returning success (idempotent)", {
            paymentIntentId,
            status: existingPI.status,
          });

          // Also update database status in case it was missed
          try {
            await updatePaymentIntentStatus(paymentIntentId, existingPI);
            logger.info("Payment intent status synced in database (idempotent)", {
              paymentIntentId,
              status: existingPI.status,
            });
          } catch (dbError) {
            // Log but don't fail - we're just syncing
            logger.warn("Failed to sync payment intent status in database", {
              paymentIntentId,
              error: dbError instanceof Error ? dbError.message : String(dbError),
            });
          }

          // Process payment record creation and send receipt email (idempotent)
          // This ensures PaymentRecords and receipts are created even on retry
          try {
            const processResult = await processTerminalPaymentCapture(paymentIntentId);
            if (processResult.success) {
              logger.info("Terminal payment processed successfully (idempotent)", {
                paymentIntentId,
                paymentRecordId: processResult.paymentRecordId,
              });
            } else {
              logger.warn("Terminal payment processing returned non-success (idempotent)", {
                paymentIntentId,
                error: processResult.error,
              });
            }
          } catch (processError) {
            // Log but don't fail - the capture succeeded on Stripe
            logger.warn("Failed to process terminal payment (idempotent)", {
              paymentIntentId,
              error: processError instanceof Error ? processError.message : String(processError),
            });
          }

          return {
            status: existingPI.status,
            amountCaptured: existingPI.amount_received / 100,
          };
        }

        // If not succeeded, it's in an unexpected state (canceled, etc.)
        logger.error("Payment in unexpected state:", new Error(`Status: ${existingPI.status}`));
        throw new AppError(`Payment is in unexpected state: ${existingPI.status}`, 400);
      } catch (retrieveError) {
        // If we can't retrieve, throw the original error
        if (retrieveError instanceof AppError) {
          throw retrieveError;
        }
        logger.error("Failed to retrieve payment intent:", new Error(stripeError.message));
        throw new AppError("Payment has already been processed", 400);
      }
    }

    logger.error("Failed to capture terminal payment:", new Error(stripeError.message));
    throw new AppError("Failed to capture payment", 500);
  }
}

/**
 * Cancels a Terminal payment that was not completed
 */
export async function cancelTerminalPayment(paymentIntentId: string): Promise<void> {
  await validateStripeEnabled();

  const stripe = await getStripeClient();

  try {
    await stripe.paymentIntents.cancel(paymentIntentId);
  } catch (error) {
    const stripeError = error as Stripe.errors.StripeError;

    // Ignore if already in a terminal state
    if (stripeError.code === "payment_intent_unexpected_state") {
      return;
    }

    logger.error("Failed to cancel terminal payment:", new Error(stripeError.message));
    throw new AppError("Failed to cancel payment", 500);
  }
}

/**
 * Gets the current configuration for the Terminal
 */
export async function getTerminalConfig(): Promise<{
  locationId: string | null;
  locationName: string | null;
}> {
  const settings = await prisma.companySettings.findFirst({
    select: { stripe_terminal_location_id: true },
  });

  if (!settings?.stripe_terminal_location_id) {
    return {
      locationId: null,
      locationName: null,
    };
  }

  try {
    const location = await getTerminalLocation(settings.stripe_terminal_location_id);
    return {
      locationId: location.id,
      locationName: location.displayName,
    };
  } catch {
    return {
      locationId: settings.stripe_terminal_location_id,
      locationName: null,
    };
  }
}

export default {
  createConnectionToken,
  createTerminalLocation,
  listTerminalLocations,
  getTerminalLocation,
  deleteTerminalLocation,
  captureTerminalPayment,
  cancelTerminalPayment,
  getTerminalConfig,
};
