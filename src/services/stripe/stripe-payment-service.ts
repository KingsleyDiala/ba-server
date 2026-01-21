/**
 * Stripe Payment Service
 * Handles PaymentIntent creation and management
 * Supports all payment types: Tap to Pay, Online, Pay Now Link, Terminal
 */

import type Stripe from "stripe";
import { Prisma, StripePaymentStatus, StripePaymentType } from "@prisma/client";
import prisma from "../../prismaClient.js";
import { getStripeClient, validateStripeEnabled } from "./stripe-client.js";
import {
  getOrCreateCustomerForStudent,
  getOrCreateCustomerForBenefactor,
} from "./stripe-customer-service.js";
import { AppError } from "../../middleware/appError.js";
import { encrypt } from "../../utils/crypto-utils.js";

// ============================================================
// Types
// ============================================================

interface CreatePaymentIntentInput {
  /** Amount in EUR (e.g., 100.50) */
  amount: number;
  /** Type of payment */
  paymentType: StripePaymentType;
  /** Student ID (if student is paying) */
  studentId?: string;
  /** Benefactor ID (if benefactor is paying) */
  benefactorId?: string;
  /** Invoice IDs being paid (for tracking) */
  invoiceIds?: string[];
  /** Appointment ID (for Tap to Pay context) */
  appointmentId?: string;
  /** Description shown to customer */
  description?: string;
  /** Additional metadata */
  metadata?: Record<string, string>;
  /** Payment method ID for immediate confirmation */
  paymentMethodId?: string;
  /** Whether to save the payment method for future use */
  setupFutureUsage?: boolean;
}

interface PaymentIntentResult {
  id: string;
  stripePaymentIntentId: string;
  clientSecret: string;
  status: StripePaymentStatus;
  amount: number;
}

interface TerminalPaymentIntentInput {
  amount: number;
  studentId?: string;
  benefactorId?: string;
  invoiceIds?: string[];
  appointmentId?: string;
  description?: string;
}

interface CreateSetupIntentInput {
  /** Student ID for the setup intent */
  studentId: string;
  /** Consent tracking */
  consent: {
    given: boolean;
    ipAddress?: string;
    userAgent?: string;
  };
}

interface SetupIntentResult {
  id: string;
  clientSecret: string;
  customerId: string;
}

// ============================================================
// PaymentIntent Creation
// ============================================================

/**
 * Creates a PaymentIntent for online/mobile payments
 * Returns client secret for client-side confirmation
 */
export async function createPaymentIntent(
  input: CreatePaymentIntentInput
): Promise<PaymentIntentResult> {
  await validateStripeEnabled();

  // Validate amount
  if (input.amount <= 0) {
    throw new AppError("Payment amount must be positive", 400);
  }

  // Convert amount to cents (Stripe uses smallest currency unit)
  const amountInCents = Math.round(input.amount * 100);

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

  // Build Stripe PaymentIntent params
  const stripe = await getStripeClient();
  const intentParams: Stripe.PaymentIntentCreateParams = {
    amount: amountInCents,
    currency: "eur",
    customer: stripeCustomerId,
    description: input.description || "BABM Driving School Payment",
    metadata: {
      payment_type: input.paymentType,
      student_id: input.studentId || "",
      benefactor_id: input.benefactorId || "",
      invoice_ids: input.invoiceIds?.join(",") || "",
      appointment_id: input.appointmentId || "",
      source: "babm",
      ...input.metadata,
    },
    automatic_payment_methods: {
      enabled: true,
    },
  };

  // Add setup_future_usage if saving card
  if (input.setupFutureUsage) {
    intentParams.setup_future_usage = "off_session";
  }

  // If payment method provided, attach it to the PaymentIntent
  // Don't confirm here - let the mobile SDK handle confirmation
  // This allows the SDK to properly handle 3D Secure authentication
  if (input.paymentMethodId) {
    intentParams.payment_method = input.paymentMethodId;
    // Note: We intentionally don't set confirm: true here
    // The mobile app will call confirmPayment() with the SDK
    // which handles 3D Secure redirects natively
  }

  // Create PaymentIntent in Stripe
  const paymentIntent = await stripe.paymentIntents.create(intentParams);

  // Map Stripe status to our enum
  const status = mapStripeStatus(paymentIntent.status);

  // Encrypt client secret before storing
  const encryptedSecret = paymentIntent.client_secret ? encrypt(paymentIntent.client_secret) : null;

  // Save to our database
  const savedIntent = await prisma.stripePaymentIntent.create({
    data: {
      stripe_payment_intent_id: paymentIntent.id,
      stripe_customer_id: localCustomerId,
      stripe_payment_method_id: paymentIntent.payment_method as string | null,
      stripe_client_secret: encryptedSecret,
      amount: new Prisma.Decimal(input.amount),
      currency: "eur",
      status,
      payment_type: input.paymentType,
      invoice_ids: input.invoiceIds || [],
      appointment_id: input.appointmentId,
      description: input.description,
      metadata: input.metadata || {},
    },
  });

  return {
    id: savedIntent.id,
    stripePaymentIntentId: paymentIntent.id,
    clientSecret: paymentIntent.client_secret || "",
    status,
    amount: input.amount,
  };
}

/**
 * Creates a PaymentIntent for Terminal/Tap to Pay
 * Does not return client secret as terminal handles payment collection
 */
export async function createTerminalPaymentIntent(
  input: TerminalPaymentIntentInput
): Promise<PaymentIntentResult> {
  await validateStripeEnabled();

  if (input.amount <= 0) {
    throw new AppError("Payment amount must be positive", 400);
  }

  const amountInCents = Math.round(input.amount * 100);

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

  const stripe = await getStripeClient();

  // Create PaymentIntent for Terminal
  // Terminal uses card_present payment method type
  const paymentIntent = await stripe.paymentIntents.create({
    amount: amountInCents,
    currency: "eur",
    customer: stripeCustomerId,
    description: input.description || "BABM Driving School - Lesson Payment",
    payment_method_types: ["card_present"],
    capture_method: "automatic",
    metadata: {
      payment_type: StripePaymentType.TAP_TO_PAY,
      student_id: input.studentId || "",
      benefactor_id: input.benefactorId || "",
      invoice_ids: input.invoiceIds?.join(",") || "",
      appointment_id: input.appointmentId || "",
      source: "babm",
    },
  });

  const status = mapStripeStatus(paymentIntent.status);

  // Save to our database
  const savedIntent = await prisma.stripePaymentIntent.create({
    data: {
      stripe_payment_intent_id: paymentIntent.id,
      stripe_customer_id: localCustomerId,
      amount: new Prisma.Decimal(input.amount),
      currency: "eur",
      status,
      payment_type: StripePaymentType.TAP_TO_PAY,
      invoice_ids: input.invoiceIds || [],
      appointment_id: input.appointmentId,
      description: input.description,
    },
  });

  return {
    id: savedIntent.id,
    stripePaymentIntentId: paymentIntent.id,
    clientSecret: paymentIntent.client_secret || "",
    status,
    amount: input.amount,
  };
}

// ============================================================
// SetupIntent Creation (for saving cards)
// ============================================================

/**
 * Creates a SetupIntent for saving a payment method
 * The client will use the clientSecret to collect card details
 * Once confirmed, a webhook will notify us to save the PaymentMethod
 */
export async function createSetupIntent(input: CreateSetupIntentInput): Promise<SetupIntentResult> {
  await validateStripeEnabled();

  // Validate consent
  if (!input.consent.given) {
    throw new AppError("Customer consent is required to save payment method", 400);
  }

  // Get or create Stripe customer for student
  const customer = await getOrCreateCustomerForStudent(input.studentId);

  const stripe = await getStripeClient();

  // Create SetupIntent in Stripe
  const setupIntent = await stripe.setupIntents.create({
    customer: customer.stripe_customer_id,
    payment_method_types: ["card"],
    usage: "off_session", // Allow charging this card later without customer present
    metadata: {
      student_id: input.studentId,
      consent_given: "true",
      consent_ip_address: input.consent.ipAddress || "",
      consent_user_agent: input.consent.userAgent || "",
      source: "babm",
    },
  });

  if (!setupIntent.client_secret) {
    throw new AppError("Failed to create setup intent", 500);
  }

  return {
    id: setupIntent.id,
    clientSecret: setupIntent.client_secret,
    customerId: customer.id,
  };
}

/**
 * Result of syncing a SetupIntent payment method
 */
interface SyncSetupIntentResult {
  success: boolean;
  paymentMethodId?: string;
  cardBrand?: string;
  cardLast4?: string;
  isNew: boolean;
}

/**
 * Syncs a SetupIntent's payment method to our database
 * Call this after the client confirms the SetupIntent to ensure
 * the payment method is saved without waiting for webhooks
 */
export async function syncSetupIntentPaymentMethod(
  setupIntentId: string,
  studentId: string
): Promise<SyncSetupIntentResult> {
  await validateStripeEnabled();

  const stripe = await getStripeClient();

  // Retrieve the SetupIntent from Stripe
  const setupIntent = await stripe.setupIntents.retrieve(setupIntentId);

  if (setupIntent.status !== "succeeded") {
    throw new AppError(`SetupIntent not in succeeded state: ${setupIntent.status}`, 400);
  }

  const paymentMethodId = setupIntent.payment_method;
  const customerId = setupIntent.customer;

  if (!paymentMethodId || typeof paymentMethodId !== "string") {
    throw new AppError("SetupIntent has no payment method attached", 400);
  }

  if (!customerId || typeof customerId !== "string") {
    throw new AppError("SetupIntent has no customer attached", 400);
  }

  // Check if payment method already exists (idempotency)
  const existingMethod = await prisma.stripePaymentMethod.findUnique({
    where: { stripe_payment_method_id: paymentMethodId },
  });

  if (existingMethod) {
    return {
      success: true,
      paymentMethodId: existingMethod.id,
      cardBrand: existingMethod.card_brand,
      cardLast4: existingMethod.card_last4,
      isNew: false,
    };
  }

  // Get our StripeCustomer record
  const stripeCustomer = await prisma.stripeCustomer.findFirst({
    where: { stripe_customer_id: customerId },
  });

  if (!stripeCustomer) {
    throw new AppError(`StripeCustomer not found for ${customerId}`, 404);
  }

  // Verify the student matches
  if (stripeCustomer.student_id !== studentId) {
    throw new AppError("Student ID does not match the customer", 403);
  }

  // Fetch payment method details from Stripe
  const paymentMethod = await stripe.paymentMethods.retrieve(paymentMethodId);

  if (!paymentMethod.card) {
    throw new AppError("Payment method is not a card", 400);
  }

  // Check if this is the first payment method for this customer
  const existingMethodsCount = await prisma.stripePaymentMethod.count({
    where: {
      stripe_customer_id: stripeCustomer.id,
      is_active: true,
      removed_at: null,
    },
  });

  const isFirstMethod = existingMethodsCount === 0;

  // Get consent info from SetupIntent metadata
  const consentGiven = setupIntent.metadata?.consent_given === "true";
  const consentIpAddress = setupIntent.metadata?.consent_ip_address || null;
  const consentUserAgent = setupIntent.metadata?.consent_user_agent || null;

  // Save payment method to our database
  const savedMethod = await prisma.stripePaymentMethod.create({
    data: {
      stripe_payment_method_id: paymentMethodId,
      stripe_customer_id: stripeCustomer.id,
      card_brand: paymentMethod.card.brand,
      card_last4: paymentMethod.card.last4,
      card_exp_month: paymentMethod.card.exp_month,
      card_exp_year: paymentMethod.card.exp_year,
      is_default: isFirstMethod,
      is_active: true,
      consent_given_at: consentGiven ? new Date() : new Date(), // Always set since we require consent
      consent_ip_address: consentIpAddress,
      consent_user_agent: consentUserAgent,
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

  return {
    success: true,
    paymentMethodId: savedMethod.id,
    cardBrand: savedMethod.card_brand,
    cardLast4: savedMethod.card_last4,
    isNew: true,
  };
}

// ============================================================
// PaymentIntent Management
// ============================================================

/**
 * Gets a PaymentIntent by our internal ID
 */
export async function getPaymentIntentById(id: string) {
  return prisma.stripePaymentIntent.findUnique({
    where: { id },
    include: {
      stripe_customer: true,
      payment_record: true,
      refunds: true,
    },
  });
}

/**
 * Gets a PaymentIntent by Stripe's ID
 */
export async function getPaymentIntentByStripeId(stripeId: string) {
  return prisma.stripePaymentIntent.findUnique({
    where: { stripe_payment_intent_id: stripeId },
    include: {
      stripe_customer: true,
      payment_record: true,
      refunds: true,
    },
  });
}

/**
 * Cancels a PaymentIntent
 */
export async function cancelPaymentIntent(id: string): Promise<void> {
  await validateStripeEnabled();

  const intent = await prisma.stripePaymentIntent.findUnique({
    where: { id },
  });

  if (!intent) {
    throw new AppError("Payment intent not found", 404);
  }

  if (intent.status === StripePaymentStatus.SUCCEEDED) {
    throw new AppError("Cannot cancel a completed payment", 400);
  }

  if (intent.status === StripePaymentStatus.CANCELED) {
    return; // Already canceled
  }

  const stripe = await getStripeClient();

  try {
    await stripe.paymentIntents.cancel(intent.stripe_payment_intent_id);
  } catch (error) {
    const stripeError = error as Stripe.errors.StripeError;
    // Ignore if already canceled
    if (stripeError.code !== "payment_intent_unexpected_state") {
      throw error;
    }
  }

  await prisma.stripePaymentIntent.update({
    where: { id },
    data: {
      status: StripePaymentStatus.CANCELED,
      canceled_at: new Date(),
    },
  });
}

/**
 * Updates PaymentIntent status from Stripe webhook
 */
export async function updatePaymentIntentStatus(
  stripePaymentIntentId: string,
  stripeIntent: Stripe.PaymentIntent
): Promise<void> {
  const status = mapStripeStatus(stripeIntent.status);

  const updateData: Prisma.StripePaymentIntentUpdateInput = {
    status,
    stripe_payment_method_id: stripeIntent.payment_method as string | null,
    amount_received: stripeIntent.amount_received
      ? new Prisma.Decimal(stripeIntent.amount_received / 100)
      : undefined,
  };

  // Add timestamp based on status
  if (status === StripePaymentStatus.SUCCEEDED) {
    updateData.succeeded_at = new Date();
  } else if (status === StripePaymentStatus.FAILED) {
    updateData.failed_at = new Date();
    // Extract error details
    if (stripeIntent.last_payment_error) {
      updateData.last_error_code = stripeIntent.last_payment_error.code || null;
      updateData.last_error_message = stripeIntent.last_payment_error.message || null;
    }
  } else if (status === StripePaymentStatus.CANCELED) {
    updateData.canceled_at = new Date();
  }

  await prisma.stripePaymentIntent.update({
    where: { stripe_payment_intent_id: stripePaymentIntentId },
    data: updateData,
  });
}

/**
 * Links a PaymentIntent to a PaymentRecord after successful payment processing
 */
export async function linkPaymentIntentToRecord(
  paymentIntentId: string,
  paymentRecordId: string
): Promise<void> {
  await prisma.stripePaymentIntent.update({
    where: { id: paymentIntentId },
    data: {
      payment_record_id: paymentRecordId,
    },
  });
}

/**
 * Gets recent payment intents for a customer
 */
export async function getPaymentIntentsForCustomer(customerId: string, limit = 10) {
  return prisma.stripePaymentIntent.findMany({
    where: { stripe_customer_id: customerId },
    orderBy: { created_at: "desc" },
    take: limit,
    include: {
      payment_record: true,
      refunds: true,
    },
  });
}

/**
 * Gets payment intents for a student
 */
export async function getPaymentIntentsForStudent(studentId: string, limit = 10) {
  return prisma.stripePaymentIntent.findMany({
    where: {
      stripe_customer: {
        student_id: studentId,
      },
    },
    orderBy: { created_at: "desc" },
    take: limit,
    include: {
      payment_record: true,
      refunds: true,
    },
  });
}

// ============================================================
// Helper Functions
// ============================================================

/**
 * Maps Stripe PaymentIntent status to our enum
 */
function mapStripeStatus(stripeStatus: string): StripePaymentStatus {
  switch (stripeStatus) {
    case "requires_payment_method":
    case "requires_confirmation":
      return StripePaymentStatus.PENDING;
    case "requires_action":
      return StripePaymentStatus.REQUIRES_ACTION;
    case "processing":
      return StripePaymentStatus.PROCESSING;
    case "succeeded":
      return StripePaymentStatus.SUCCEEDED;
    case "canceled":
      return StripePaymentStatus.CANCELED;
    default:
      return StripePaymentStatus.PENDING;
  }
}

export default {
  createPaymentIntent,
  createTerminalPaymentIntent,
  createSetupIntent,
  getPaymentIntentById,
  getPaymentIntentByStripeId,
  cancelPaymentIntent,
  updatePaymentIntentStatus,
  linkPaymentIntentToRecord,
  getPaymentIntentsForCustomer,
  getPaymentIntentsForStudent,
};
