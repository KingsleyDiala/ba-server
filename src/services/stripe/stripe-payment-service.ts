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
import { AppError, BadRequestError } from "../../middleware/appError.js";
import { encrypt } from "../../utils/crypto-utils.js";
import { logger } from "../../utils/logger.js";
import { createServiceMessages } from "../../utils/service-translation-helper.js";
import { differenceInMinutes } from "date-fns";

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
  language?: string;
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

interface PaymentSheetParams {
  /** PaymentIntent client secret */
  paymentIntent: string;
  /** Ephemeral key secret for the customer */
  ephemeralKey: string;
  /** Stripe customer ID */
  customer: string;
  /** Our internal PaymentIntent ID */
  paymentIntentId: string;
  /** Amount in EUR */
  amount: number;
}

interface CreatePaymentSheetInput {
  /** Amount in EUR (e.g., 100.50) */
  amount: number;
  /** Student ID (if student is paying) */
  studentId?: string;
  /** Benefactor ID (if benefactor is paying) */
  benefactorId?: string;
  /** Invoice IDs being paid (for tracking) */
  invoiceIds?: string[];
  /** Appointment ID (for context) */
  appointmentId?: string;
  /** Description shown to customer */
  description?: string;
  /** Additional metadata */
  metadata?: Record<string, string>;
  /**
   * Payment method type hint - used to configure PaymentIntent appropriately
   * For redirect-based methods like PayPal/Klarna, we skip setup_future_usage
   * since they don't support saving for future use the same way cards do
   */
  paymentMethodType?: "card" | "sepa" | "paypal" | "klarna" | "apple_pay" | "google_pay";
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

  // Validate training hours and time slot BEFORE payment
  // This prevents collecting payment for lessons that can't be properly completed
  if (input.appointmentId) {
    const appointment = await prisma.trainingAppointment.findUnique({
      where: { id: input.appointmentId, deleted_at: null },
      select: { class_id: true, product_id: true, start: true, end: true },
    });

    if (appointment?.class_id && appointment?.product_id) {
      // Check for training hours: first try exact class+product match, then fall back to class-only (product_id NULL)
      const trainingHour = await prisma.trainingHours.findFirst({
        where: {
          class_id: appointment.class_id,
          OR: [{ product_id: appointment.product_id }, { product_id: null }],
        },
      });

      if (!trainingHour) {
        const localizedSm = createServiceMessages(input.language || "de");

        // Fetch names for a meaningful error message
        const [classData, product] = await Promise.all([
          prisma.class.findUnique({ where: { id: appointment.class_id }, select: { name: true } }),
          prisma.priceListEntryType.findUnique({
            where: { id: appointment.product_id },
            select: { name: true },
          }),
        ]);

        throw new BadRequestError(
          localizedSm.custom("appointment.training_hours_not_configured", {
            className: classData?.name || appointment.class_id,
            productName: product?.name || appointment.product_id,
            productId: appointment.product_id,
          })
        );
      }

      // Validate time slot divisibility before collecting payment
      // This catches the same error that would fail during completion
      if (trainingHour.mins_per_hour > 0 && appointment.start && appointment.end) {
        const diffMin = differenceInMinutes(new Date(appointment.end), new Date(appointment.start));
        if (diffMin % trainingHour.mins_per_hour !== 0) {
          const localizedSm = createServiceMessages(input.language || "de");
          throw new BadRequestError(
            localizedSm.custom("appointment.time_slot_not_divisible", {
              minutes: diffMin,
              minsPerHour: trainingHour.mins_per_hour,
            })
          );
        }
      }
    }
  }

  // --- Prevent double payment for the same appointment ---
  if (input.appointmentId) {
    const existingPayment = await prisma.stripePaymentIntent.findFirst({
      where: {
        appointment_id: input.appointmentId,
        status: { in: [StripePaymentStatus.SUCCEEDED, StripePaymentStatus.PENDING] },
      },
      select: {
        id: true,
        stripe_payment_intent_id: true,
        status: true,
        amount: true,
      },
    });

    if (existingPayment) {
      const localizedSm = createServiceMessages(input.language || "de");

      if (existingPayment.status === StripePaymentStatus.SUCCEEDED) {
        // Already paid — block duplicate
        throw new BadRequestError(
          localizedSm.custom("appointment.already_paid", {
            amount: Number(existingPayment.amount).toFixed(2),
          })
        );
      }

      // Status is PENDING — verify with Stripe whether it was actually captured
      try {
        const stripe = await getStripeClient();
        const stripePI = await stripe.paymentIntents.retrieve(
          existingPayment.stripe_payment_intent_id
        );

        if (stripePI.status === "succeeded") {
          // Stripe says it succeeded — sync our DB and block duplicate
          await prisma.stripePaymentIntent.update({
            where: { id: existingPayment.id },
            data: {
              status: StripePaymentStatus.SUCCEEDED,
              succeeded_at: new Date(),
              amount_received: stripePI.amount_received
                ? new Prisma.Decimal(stripePI.amount_received / 100)
                : undefined,
            },
          });
          throw new BadRequestError(
            localizedSm.custom("appointment.already_paid", {
              amount: Number(existingPayment.amount).toFixed(2),
            })
          );
        }

        // Not captured on Stripe — cancel the stale intent and allow a new one
        await stripe.paymentIntents.cancel(existingPayment.stripe_payment_intent_id);
        await prisma.stripePaymentIntent.update({
          where: { id: existingPayment.id },
          data: { status: StripePaymentStatus.CANCELED },
        });
        logger.info(
          `🗑️ Cancelled stale PENDING payment intent ${existingPayment.stripe_payment_intent_id} for appointment ${input.appointmentId}`
        );
      } catch (err) {
        // Re-throw if it's our own BadRequestError (already_paid)
        if (err instanceof BadRequestError) {
          throw err;
        }
        logger.error(
          `❌ Failed to verify/cancel stale payment intent ${existingPayment.stripe_payment_intent_id}:`,
          err
        );
        // Proceed with creating a new intent — worst case is two intents, but only one gets captured
      }
    }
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
// SEPA SetupIntent Creation (for saving bank accounts)
// ============================================================

interface CreateSepaSetupIntentInput {
  /** Student ID for the setup intent */
  studentId: string;
  /** Account holder name (required for SEPA mandate) */
  accountHolderName: string;
  /** Consent tracking */
  consent: {
    given: boolean;
    ipAddress?: string;
    userAgent?: string;
  };
}

interface SepaSetupIntentResult {
  id: string;
  clientSecret: string;
  customerId: string;
}

/**
 * Creates a SetupIntent for saving a SEPA bank account
 * The client will use the clientSecret to collect IBAN details
 * Once confirmed, a webhook will notify us to save the PaymentMethod
 */
export async function createSepaSetupIntent(
  input: CreateSepaSetupIntentInput
): Promise<SepaSetupIntentResult> {
  await validateStripeEnabled();

  // Validate consent
  if (!input.consent.given) {
    throw new AppError("Customer consent is required to save SEPA bank account", 400);
  }

  if (!input.accountHolderName || input.accountHolderName.trim().length === 0) {
    throw new AppError("Account holder name is required for SEPA", 400);
  }

  // Get or create Stripe customer for student
  const customer = await getOrCreateCustomerForStudent(input.studentId);

  const stripe = await getStripeClient();

  // Create SetupIntent in Stripe for SEPA Direct Debit
  // Note: mandate_data is NOT passed here - it will be created automatically
  // when the client confirms the SetupIntent with the SEPA payment method
  const setupIntent = await stripe.setupIntents.create({
    customer: customer.stripe_customer_id,
    payment_method_types: ["sepa_debit"],
    usage: "off_session", // Allow charging this bank account later without customer present
    metadata: {
      student_id: input.studentId,
      account_holder_name: input.accountHolderName,
      consent_given: "true",
      consent_ip_address: input.consent.ipAddress || "",
      consent_user_agent: input.consent.userAgent || "",
      source: "babm",
      payment_method_type: "sepa_debit",
    },
  });

  if (!setupIntent.client_secret) {
    throw new AppError("Failed to create SEPA setup intent", 500);
  }

  return {
    id: setupIntent.id,
    clientSecret: setupIntent.client_secret,
    customerId: customer.id,
  };
}

/**
 * Result of syncing a SEPA SetupIntent payment method
 */
interface SyncSepaSetupIntentResult {
  success: boolean;
  bankAccountId?: string;
  ibanLast4?: string;
  bankName?: string;
  isNew: boolean;
}

/**
 * Syncs a SEPA SetupIntent's payment method to our database
 * Call this after the client confirms the SetupIntent to ensure
 * the bank account is saved without waiting for webhooks
 */
export async function syncSepaSetupIntentPaymentMethod(
  setupIntentId: string,
  studentId: string
): Promise<SyncSepaSetupIntentResult> {
  await validateStripeEnabled();

  const stripe = await getStripeClient();

  // Retrieve the SetupIntent from Stripe
  const setupIntent = await stripe.setupIntents.retrieve(setupIntentId, {
    expand: ["payment_method", "latest_attempt"],
  });

  if (setupIntent.status !== "succeeded") {
    throw new AppError(`SetupIntent not in succeeded state: ${setupIntent.status}`, 400);
  }

  const paymentMethodId = setupIntent.payment_method;
  const customerId = setupIntent.customer;

  if (!paymentMethodId) {
    throw new AppError("SetupIntent has no payment method attached", 400);
  }

  // Handle both string and object formats
  const paymentMethodIdStr =
    typeof paymentMethodId === "string" ? paymentMethodId : paymentMethodId.id;

  if (!customerId || typeof customerId !== "string") {
    throw new AppError("SetupIntent has no customer attached", 400);
  }

  // Check if payment method already exists (idempotency)
  const existingMethod = await prisma.stripeSepaBankAccount.findUnique({
    where: { stripe_payment_method_id: paymentMethodIdStr },
  });

  if (existingMethod) {
    return {
      success: true,
      bankAccountId: existingMethod.id,
      ibanLast4: existingMethod.iban_last4,
      bankName: existingMethod.bank_name || undefined,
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
  const paymentMethod =
    typeof paymentMethodId === "object"
      ? (paymentMethodId as Stripe.PaymentMethod)
      : await stripe.paymentMethods.retrieve(paymentMethodIdStr);

  if (!paymentMethod.sepa_debit) {
    throw new AppError("Payment method is not a SEPA debit", 400);
  }

  // Check if this is the first SEPA bank account for this customer
  const existingAccountsCount = await prisma.stripeSepaBankAccount.count({
    where: {
      stripe_customer_id: stripeCustomer.id,
      is_active: true,
      removed_at: null,
    },
  });

  const isFirstAccount = existingAccountsCount === 0;

  // Get consent and mandate info from SetupIntent metadata
  const consentGiven = setupIntent.metadata?.consent_given === "true";
  const consentIpAddress = setupIntent.metadata?.consent_ip_address || null;
  const consentUserAgent = setupIntent.metadata?.consent_user_agent || null;
  const accountHolderName =
    setupIntent.metadata?.account_holder_name || paymentMethod.billing_details?.name || "Unknown";

  // Get mandate details
  const mandateReference = paymentMethod.sepa_debit.fingerprint || null;
  const mandateStatus = "active"; // SEPA mandates are active once confirmed

  // Save bank account to our database
  const savedAccount = await prisma.stripeSepaBankAccount.create({
    data: {
      stripe_payment_method_id: paymentMethodIdStr,
      stripe_customer_id: stripeCustomer.id,
      iban_last4: paymentMethod.sepa_debit.last4 || "****",
      bank_name: paymentMethod.sepa_debit.bank_code || null,
      country: paymentMethod.sepa_debit.country || "DE",
      account_holder_name: accountHolderName,
      mandate_reference: mandateReference,
      mandate_status: mandateStatus,
      mandate_accepted: new Date(),
      is_default: isFirstAccount,
      is_active: true,
      consent_given_at: consentGiven ? new Date() : new Date(),
      consent_ip_address: consentIpAddress,
      consent_user_agent: consentUserAgent,
    },
  });

  return {
    success: true,
    bankAccountId: savedAccount.id,
    ibanLast4: savedAccount.iban_last4,
    bankName: savedAccount.bank_name || undefined,
    isNew: true,
  };
}

// ============================================================
// Payment Sheet (for Mobile)
// ============================================================

/**
 * Creates Payment Sheet params for mobile app
 * Returns all required data to initialize Stripe Payment Sheet
 * which supports all enabled payment methods (cards, SEPA, Apple Pay, Google Pay, etc.)
 */
export async function createPaymentSheetParams(
  input: CreatePaymentSheetInput
): Promise<PaymentSheetParams> {
  await validateStripeEnabled();

  // Validate amount
  if (input.amount <= 0) {
    throw new AppError("Payment amount must be positive", 400);
  }

  // Convert amount to cents (Stripe uses smallest currency unit)
  const amountInCents = Math.round(input.amount * 100);

  // Get or create Stripe customer
  let stripeCustomerId: string;
  let localCustomerId: string;

  if (input.studentId) {
    const customer = await getOrCreateCustomerForStudent(input.studentId);
    stripeCustomerId = customer.stripe_customer_id;
    localCustomerId = customer.id;
  } else if (input.benefactorId) {
    const customer = await getOrCreateCustomerForBenefactor(input.benefactorId);
    stripeCustomerId = customer.stripe_customer_id;
    localCustomerId = customer.id;
  } else {
    throw new AppError("Either studentId or benefactorId is required", 400);
  }

  const stripe = await getStripeClient();

  // Create an ephemeral key for the customer
  // This allows the Payment Sheet to access the customer's saved payment methods
  // API version must be compatible with the mobile Stripe SDK (React Native v0.57.x)
  let ephemeralKey: Stripe.EphemeralKey;
  try {
    ephemeralKey = await stripe.ephemeralKeys.create(
      { customer: stripeCustomerId },
      { apiVersion: "2024-06-20" }
    );
  } catch (error) {
    logger.error("[Payment Sheet] Failed to create ephemeral key:", error as Error);
    throw new AppError("Failed to create ephemeral key for payment sheet", 500);
  }

  // Validate ephemeral key has secret
  if (!ephemeralKey.secret) {
    logger.error(
      "[Payment Sheet] Ephemeral key created but secret is missing",
      new Error("secret missing")
    );
    throw new AppError("Failed to create ephemeral key - secret missing", 500);
  }

  // Create PaymentIntent with automatic payment methods enabled
  // This enables all compatible payment methods (cards, SEPA, Sofort, etc.)
  // that are configured in the Stripe Dashboard
  let paymentIntent: Stripe.PaymentIntent;

  // Redirect-based payment methods (PayPal, Klarna) don't support setup_future_usage
  // without mandate_data. Only include it for card-based methods.
  const redirectBasedMethods = ["paypal", "klarna"];
  const skipSetupFutureUsage =
    input.paymentMethodType && redirectBasedMethods.includes(input.paymentMethodType);

  try {
    const intentParams: Stripe.PaymentIntentCreateParams = {
      amount: amountInCents,
      currency: "eur",
      customer: stripeCustomerId,
      description: input.description || "BABM Driving School Payment",
      automatic_payment_methods: {
        enabled: true,
        allow_redirects: "always", // Enable redirect-based payment methods (Sofort, Klarna, etc.)
      },
      metadata: {
        payment_type: StripePaymentType.ONLINE,
        student_id: input.studentId || "",
        benefactor_id: input.benefactorId || "",
        invoice_ids: input.invoiceIds?.join(",") || "",
        appointment_id: input.appointmentId || "",
        source: "babm_payment_sheet",
        payment_method_type: input.paymentMethodType || "",
        ...input.metadata,
      },
    };

    // Only add setup_future_usage for card-based methods
    // PayPal and Klarna require mandate_data which complicates the flow
    if (!skipSetupFutureUsage) {
      intentParams.setup_future_usage = "off_session";
    }

    paymentIntent = await stripe.paymentIntents.create(intentParams);
  } catch (error) {
    logger.error("[Payment Sheet] Failed to create payment intent:", error as Error);
    throw new AppError("Failed to create payment intent for payment sheet", 500);
  }

  if (!paymentIntent.client_secret) {
    logger.error(
      "[Payment Sheet] PaymentIntent created but client_secret is missing",
      new Error("client_secret missing")
    );
    throw new AppError("Failed to create payment intent - client secret missing", 500);
  }

  // Map Stripe status to our enum
  const status = mapStripeStatus(paymentIntent.status);

  // Encrypt client secret before storing
  const encryptedSecret = encrypt(paymentIntent.client_secret);

  // Save PaymentIntent to our database
  const savedIntent = await prisma.stripePaymentIntent.create({
    data: {
      stripe_payment_intent_id: paymentIntent.id,
      stripe_customer_id: localCustomerId,
      stripe_client_secret: encryptedSecret,
      amount: new Prisma.Decimal(input.amount),
      currency: "eur",
      status,
      payment_type: StripePaymentType.ONLINE,
      invoice_ids: input.invoiceIds || [],
      appointment_id: input.appointmentId,
      description: input.description,
      metadata: {
        ...input.metadata,
        ephemeral_key_id: ephemeralKey.id,
      },
    },
  });

  logger.info(
    `[Payment Sheet] Created successfully for customer ${stripeCustomerId}, amount: €${input.amount}`
  );

  return {
    paymentIntent: paymentIntent.client_secret,
    ephemeralKey: ephemeralKey.secret,
    customer: stripeCustomerId,
    paymentIntentId: savedIntent.id,
    amount: input.amount,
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
  createSepaSetupIntent,
  syncSepaSetupIntentPaymentMethod,
  createPaymentSheetParams,
  getPaymentIntentById,
  getPaymentIntentByStripeId,
  cancelPaymentIntent,
  updatePaymentIntentStatus,
  linkPaymentIntentToRecord,
  getPaymentIntentsForCustomer,
  getPaymentIntentsForStudent,
};
