/**
 * Stripe Controller
 * Handles HTTP endpoints for Stripe payment integration
 */

import { Request, Response } from "express";
import expressAsyncHandler from "express-async-handler";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { createResponseMessages, getLanguageFromReq } from "@/utils/response-translation-helper.js";
import {
  getStripeConfig,
  getPublishableKey,
  clearStripeClientCache,
  getOrCreateCustomerForStudent,
  getOrCreateCustomerForBenefactor,
  getCustomerForStudent,
  createPaymentIntent,
  createTerminalPaymentIntent,
  createSetupIntent,
  syncSetupIntentPaymentMethod,
  getPaymentIntentById,
  cancelPaymentIntent,
  createConnectionToken,
  createTerminalLocation,
  listTerminalLocations,
  getTerminalConfig,
  captureTerminalPayment,
  cancelTerminalPayment,
  createRefund,
  getRefundById,
  getRefundsForPaymentIntent,
  getRecentRefunds,
  createPayNowLink,
  getCheckoutSession,
  verifyWebhookSignature,
  processWebhookEvent,
} from "@/services/stripe/index.js";
import { StripePaymentType, StripeRefundDestination } from "@prisma/client";
import prisma from "@/prismaClient.js";
import { encrypt } from "@/utils/crypto-utils.js";

// ============================================================
// Configuration Endpoints
// ============================================================

/**
 * Get Stripe configuration (public info only)
 * GET /api/stripe/config
 */
export const getConfig = expressAsyncHandler(async (_req: Request, res: Response) => {
  const config = await getStripeConfig();

  // Also check if secret keys are configured (for admin UI)
  const settings = await prisma.companySettings.findFirst({
    select: {
      stripe_secret_key: true,
      stripe_webhook_secret: true,
    },
  });

  res.status(200).json({
    success: true,
    data: {
      enabled: config.enabled,
      testMode: config.testMode,
      publishableKey: config.publishableKey,
      terminalLocationId: config.terminalLocationId,
      hasSecretKey: !!settings?.stripe_secret_key,
      hasWebhookSecret: !!settings?.stripe_webhook_secret,
    },
  });
});

/**
 * Save Stripe configuration (admin only)
 * POST /api/stripe/config
 */
export const saveConfig = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { enabled, testMode, publishableKey, secretKey, webhookSecret } = req.body;

  // Validate key formats if provided
  if (publishableKey) {
    const expectedPrefix = testMode ? "pk_test_" : "pk_live_";
    if (!publishableKey.startsWith(expectedPrefix)) {
      throw new BadRequestError(`Publishable key must start with ${expectedPrefix}`);
    }
  }

  if (secretKey) {
    const expectedPrefix = testMode ? "sk_test_" : "sk_live_";
    if (!secretKey.startsWith(expectedPrefix)) {
      throw new BadRequestError(`Secret key must start with ${expectedPrefix}`);
    }
  }

  // Prepare update data
  const updateData: {
    stripe_enabled?: boolean;
    stripe_test_mode?: boolean;
    stripe_publishable_key?: string;
    stripe_secret_key?: string;
    stripe_webhook_secret?: string;
  } = {};

  if (typeof enabled === "boolean") {
    updateData.stripe_enabled = enabled;
  }
  if (typeof testMode === "boolean") {
    updateData.stripe_test_mode = testMode;
  }
  if (publishableKey) {
    updateData.stripe_publishable_key = publishableKey;
  }
  if (secretKey) {
    updateData.stripe_secret_key = encrypt(secretKey);
  }
  if (webhookSecret) {
    updateData.stripe_webhook_secret = encrypt(webhookSecret);
  }

  await prisma.companySettings.updateMany({
    data: updateData,
  });

  // Clear cached Stripe client to pick up new keys
  clearStripeClientCache();

  res.status(200).json({
    success: true,
    message: rm.general.dataSaved(),
  });
});

/**
 * Get publishable key for client-side SDK
 * GET /api/stripe/publishable-key
 */
export const getPublishableKeyEndpoint = expressAsyncHandler(
  async (_req: Request, res: Response) => {
    const key = await getPublishableKey();

    res.status(200).json({
      success: true,
      data: { publishableKey: key },
    });
  }
);

// ============================================================
// Customer Endpoints
// ============================================================

/**
 * Get or create Stripe customer for a student
 * POST /api/stripe/customers/student/:studentId
 */
export const getOrCreateStudentCustomer = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const { studentId } = req.params;

    if (!studentId) {
      throw new BadRequestError("Student ID is required");
    }

    const customer = await getOrCreateCustomerForStudent(studentId);

    res.status(200).json({
      success: true,
      data: customer,
    });
  }
);

/**
 * Get or create Stripe customer for a benefactor
 * POST /api/stripe/customers/benefactor/:benefactorId
 */
export const getOrCreateBenefactorCustomer = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const { benefactorId } = req.params;

    if (!benefactorId) {
      throw new BadRequestError("Benefactor ID is required");
    }

    const customer = await getOrCreateCustomerForBenefactor(benefactorId);

    res.status(200).json({
      success: true,
      data: customer,
    });
  }
);

/**
 * Get customer for a student (without creating)
 * GET /api/stripe/customers/student/:studentId
 */
export const getStudentCustomer = expressAsyncHandler(async (req: Request, res: Response) => {
  const { studentId } = req.params;

  if (!studentId) {
    throw new BadRequestError("Student ID is required");
  }

  const customer = await getCustomerForStudent(studentId);

  res.status(200).json({
    success: true,
    data: customer,
  });
});

// ============================================================
// Payment Intent Endpoints
// ============================================================

/**
 * Create a payment intent
 * POST /api/stripe/payment-intents
 */
export const createPaymentIntentEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const {
      amount,
      paymentType,
      studentId,
      benefactorId,
      invoiceIds,
      appointmentId,
      description,
      metadata,
      paymentMethodId,
      setupFutureUsage,
    } = req.body;

    if (!amount || amount <= 0) {
      throw new BadRequestError("Amount must be positive");
    }

    if (!paymentType || !Object.values(StripePaymentType).includes(paymentType)) {
      throw new BadRequestError("Invalid payment type");
    }

    const result = await createPaymentIntent({
      amount,
      paymentType,
      studentId,
      benefactorId,
      invoiceIds,
      appointmentId,
      description,
      metadata,
      paymentMethodId,
      setupFutureUsage,
    });

    res.status(201).json({
      success: true,
      message: rm.general.operationCompleted(),
      data: result,
    });
  }
);

/**
 * Get a payment intent by ID
 * GET /api/stripe/payment-intents/:id
 */
export const getPaymentIntent = expressAsyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  const intent = await getPaymentIntentById(id);
  if (!intent) {
    throw new NotFoundError("Payment intent not found");
  }

  res.status(200).json({
    success: true,
    data: intent,
  });
});

/**
 * Cancel a payment intent
 * POST /api/stripe/payment-intents/:id/cancel
 */
export const cancelPaymentIntentEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { id } = req.params;

    await cancelPaymentIntent(id);

    res.status(200).json({
      success: true,
      message: rm.general.operationCompleted(),
    });
  }
);

// ============================================================
// Setup Intent Endpoints
// ============================================================

/**
 * Create a setup intent for saving a payment method
 * POST /api/stripe/setup-intents
 */
export const createSetupIntentEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { studentId, consent } = req.body;

    if (!studentId) {
      throw new BadRequestError("Student ID is required");
    }

    if (!consent || typeof consent.given !== "boolean") {
      throw new BadRequestError("Consent information is required");
    }

    if (!consent.given) {
      throw new BadRequestError("Customer consent is required to save payment method");
    }

    // Get IP and User-Agent from request for consent tracking
    const ipAddress = consent.ipAddress || req.ip || (req.headers["x-forwarded-for"] as string);
    const userAgent = consent.userAgent || (req.headers["user-agent"] as string);

    const result = await createSetupIntent({
      studentId,
      consent: {
        given: consent.given,
        ipAddress,
        userAgent,
      },
    });

    res.status(201).json({
      success: true,
      message: rm.general.operationCompleted(),
      data: result,
    });
  }
);

/**
 * Sync a setup intent's payment method to our database
 * Call this after the client confirms the SetupIntent to ensure
 * the payment method is saved without waiting for webhooks
 * POST /api/stripe/setup-intents/:setupIntentId/sync
 */
export const syncSetupIntentEndpoint = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { setupIntentId } = req.params;
  const { studentId } = req.body;

  if (!setupIntentId) {
    throw new BadRequestError("Setup Intent ID is required");
  }

  if (!studentId) {
    throw new BadRequestError("Student ID is required");
  }

  const result = await syncSetupIntentPaymentMethod(setupIntentId, studentId);

  res.status(200).json({
    success: true,
    message: rm.general.operationCompleted(),
    data: result,
  });
});

// ============================================================
// Terminal Endpoints
// ============================================================

/**
 * Create a connection token for Terminal SDK
 * POST /api/stripe/terminal/connection-token
 */
export const createTerminalConnectionToken = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const { locationId } = req.body;

    const token = await createConnectionToken(locationId);

    res.status(200).json({
      success: true,
      data: token,
    });
  }
);

/**
 * Create a payment intent for Terminal/Tap to Pay
 * POST /api/stripe/terminal/payment-intents
 */
export const createTerminalPaymentIntentEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { amount, studentId, benefactorId, invoiceIds, appointmentId, description } = req.body;

    if (!amount || amount <= 0) {
      throw new BadRequestError("Amount must be positive");
    }

    const result = await createTerminalPaymentIntent({
      amount,
      studentId,
      benefactorId,
      invoiceIds,
      appointmentId,
      description,
    });

    res.status(201).json({
      success: true,
      message: rm.general.operationCompleted(),
      data: result,
    });
  }
);

/**
 * Capture a terminal payment after tap
 * POST /api/stripe/terminal/payment-intents/:id/capture
 */
export const captureTerminalPaymentEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { id } = req.params;

    const result = await captureTerminalPayment(id);

    res.status(200).json({
      success: true,
      message: rm.general.operationCompleted(),
      data: result,
    });
  }
);

/**
 * Cancel a terminal payment
 * POST /api/stripe/terminal/payment-intents/:id/cancel
 */
export const cancelTerminalPaymentEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { id } = req.params;

    await cancelTerminalPayment(id);

    res.status(200).json({
      success: true,
      message: rm.general.operationCompleted(),
    });
  }
);

/**
 * Get terminal configuration
 * GET /api/stripe/terminal/config
 */
export const getTerminalConfigEndpoint = expressAsyncHandler(
  async (_req: Request, res: Response) => {
    const config = await getTerminalConfig();

    res.status(200).json({
      success: true,
      data: config,
    });
  }
);

/**
 * Create a terminal location
 * POST /api/stripe/terminal/locations
 */
export const createTerminalLocationEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { displayName, address } = req.body;

    if (!displayName) {
      throw new BadRequestError("Display name is required");
    }
    if (!address || !address.city || !address.country || !address.line1 || !address.postalCode) {
      throw new BadRequestError("Complete address is required");
    }

    const location = await createTerminalLocation({ displayName, address });

    res.status(201).json({
      success: true,
      message: rm.general.operationCompleted(),
      data: location,
    });
  }
);

/**
 * List terminal locations
 * GET /api/stripe/terminal/locations
 */
export const listTerminalLocationsEndpoint = expressAsyncHandler(
  async (_req: Request, res: Response) => {
    const locations = await listTerminalLocations();

    res.status(200).json({
      success: true,
      data: locations,
    });
  }
);

// ============================================================
// Refund Endpoints
// ============================================================

/**
 * Create a refund
 * POST /api/stripe/refunds
 */
export const createRefundEndpoint = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const accountId = req.user?.id;
  if (!accountId) {
    throw new BadRequestError("Account ID is required");
  }

  const { paymentIntentId, amount, reason, destination, notes } = req.body;

  if (!paymentIntentId) {
    throw new BadRequestError("Payment intent ID is required");
  }

  if (!destination || !Object.values(StripeRefundDestination).includes(destination)) {
    throw new BadRequestError("Invalid refund destination (CARD or BALANCE)");
  }

  const result = await createRefund({
    paymentIntentId,
    amount,
    reason,
    destination,
    notes,
    initiatedByAccountId: accountId,
  });

  res.status(201).json({
    success: true,
    message: rm.general.operationCompleted(),
    data: result,
  });
});

/**
 * Get a refund by ID
 * GET /api/stripe/refunds/:id
 */
export const getRefund = expressAsyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  const refund = await getRefundById(id);
  if (!refund) {
    throw new NotFoundError("Refund not found");
  }

  res.status(200).json({
    success: true,
    data: refund,
  });
});

/**
 * Get refunds for a payment intent
 * GET /api/stripe/payment-intents/:id/refunds
 */
export const getPaymentIntentRefunds = expressAsyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  const refunds = await getRefundsForPaymentIntent(id);

  res.status(200).json({
    success: true,
    data: refunds,
  });
});

/**
 * Get recent refunds (admin dashboard)
 * GET /api/stripe/refunds
 */
export const getRecentRefundsEndpoint = expressAsyncHandler(async (req: Request, res: Response) => {
  const limit = parseInt(req.query.limit as string) || 20;

  const refunds = await getRecentRefunds(limit);

  res.status(200).json({
    success: true,
    data: refunds,
  });
});

// ============================================================
// Payment Link Endpoints
// ============================================================

/**
 * Create a Pay Now link
 * POST /api/stripe/pay-now-links
 */
export const createPayNowLinkEndpoint = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const {
    amount,
    description,
    studentId,
    benefactorId,
    invoiceIds,
    successUrl,
    cancelUrl,
    expiresInHours,
  } = req.body;

  if (!amount || amount <= 0) {
    throw new BadRequestError("Amount must be positive");
  }
  if (!successUrl || !cancelUrl) {
    throw new BadRequestError("Success and cancel URLs are required");
  }

  const result = await createPayNowLink({
    amount,
    description: description || "BABM Driving School Payment",
    studentId,
    benefactorId,
    invoiceIds,
    successUrl,
    cancelUrl,
    expiresInHours,
  });

  res.status(201).json({
    success: true,
    message: rm.general.operationCompleted(),
    data: result,
  });
});

/**
 * Get checkout session status
 * GET /api/stripe/checkout-sessions/:sessionId
 */
export const getCheckoutSessionEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const { sessionId } = req.params;

    const session = await getCheckoutSession(sessionId);

    res.status(200).json({
      success: true,
      data: session,
    });
  }
);

// ============================================================
// Student Payment Endpoints
// ============================================================

/**
 * Get payable (unpaid) invoices for a student
 * GET /api/stripe/students/:studentId/invoices/payable
 */
export const getPayableInvoicesEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const { studentId } = req.params;

    if (!studentId) {
      throw new BadRequestError("Student ID is required");
    }

    // Get unpaid invoices for student
    const invoices = await prisma.trainingInvoice.findMany({
      where: {
        student_id: studentId,
        deleted_at: null,
        status: {
          in: ["SENT", "OVERDUE"],
        },
        balance_due: {
          gt: 0,
        },
      },
      select: {
        id: true,
        invoice_number_formatted: true,
        total_amount: true,
        amount_paid: true,
        balance_due: true,
        status: true,
        issue_date: true,
        due_date: true,
        invoice_type: true,
      },
      orderBy: [{ due_date: "asc" }, { issue_date: "asc" }],
    });

    // Calculate total balance
    const totalBalance = invoices.reduce((sum, inv) => sum + Number(inv.balance_due || 0), 0);

    // Transform for mobile app
    const transformedInvoices = invoices.map(inv => ({
      id: inv.id,
      invoiceNumber: inv.invoice_number_formatted,
      totalAmount: Number(inv.total_amount || 0),
      amountPaid: Number(inv.amount_paid || 0),
      balanceDue: Number(inv.balance_due || 0),
      status: inv.status,
      issueDate: inv.issue_date?.toISOString() || null,
      dueDate: inv.due_date?.toISOString() || null,
      invoiceType: inv.invoice_type,
    }));

    res.status(200).json({
      success: true,
      data: transformedInvoices,
      meta: {
        total: invoices.length,
        totalBalance,
      },
    });
  }
);

/**
 * Get saved payment methods for a student
 * GET /api/stripe/students/:studentId/payment-methods
 */
export const getStudentPaymentMethodsEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const { studentId } = req.params;

    if (!studentId) {
      throw new BadRequestError("Student ID is required");
    }

    // Get customer for student
    const customer = await prisma.stripeCustomer.findFirst({
      where: { student_id: studentId },
    });

    if (!customer) {
      res.status(200).json({
        success: true,
        data: [],
      });
      return;
    }

    // Get saved payment methods
    const paymentMethods = await prisma.stripePaymentMethod.findMany({
      where: {
        stripe_customer_id: customer.id,
        is_active: true,
        removed_at: null,
      },
      select: {
        id: true,
        stripe_payment_method_id: true,
        card_brand: true,
        card_last4: true,
        card_exp_month: true,
        card_exp_year: true,
        is_default: true,
        created_at: true,
      },
      orderBy: [{ is_default: "desc" }, { created_at: "desc" }],
    });

    // Transform for mobile app
    const transformedMethods = paymentMethods.map(pm => ({
      id: pm.id,
      stripePaymentMethodId: pm.stripe_payment_method_id,
      cardBrand: pm.card_brand,
      cardLast4: pm.card_last4,
      cardExpMonth: pm.card_exp_month,
      cardExpYear: pm.card_exp_year,
      isDefault: pm.is_default,
      createdAt: pm.created_at.toISOString(),
    }));

    res.status(200).json({
      success: true,
      data: transformedMethods,
    });
  }
);

/**
 * Delete a saved payment method
 * DELETE /api/stripe/payment-methods/:paymentMethodId
 */
export const deletePaymentMethodEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { paymentMethodId } = req.params;

    if (!paymentMethodId) {
      throw new BadRequestError("Payment method ID is required");
    }

    // Get payment method
    const paymentMethod = await prisma.stripePaymentMethod.findUnique({
      where: { id: paymentMethodId },
      include: {
        stripe_customer: true,
      },
    });

    if (!paymentMethod) {
      throw new NotFoundError("Payment method not found");
    }

    // Soft delete by marking as removed
    await prisma.stripePaymentMethod.update({
      where: { id: paymentMethodId },
      data: {
        is_active: false,
        removed_at: new Date(),
      },
    });

    // Also detach from Stripe (fire and forget - don't fail if this fails)
    try {
      const { getStripeClient } = await import("@/services/stripe/stripe-client.js");
      const stripe = await getStripeClient();
      if (stripe) {
        await stripe.paymentMethods.detach(paymentMethod.stripe_payment_method_id);
      }
    } catch (error) {
      console.warn("Failed to detach payment method from Stripe:", error);
      // Continue anyway - local deletion is what matters
    }

    res.status(200).json({
      success: true,
      message: rm.general.dataDeleted(),
    });
  }
);

/**
 * Set default payment method for a student
 * POST /api/stripe/students/:studentId/default-payment-method
 */
export const setDefaultPaymentMethodEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { studentId } = req.params;
    const { paymentMethodId } = req.body;

    if (!studentId) {
      throw new BadRequestError("Student ID is required");
    }
    if (!paymentMethodId) {
      throw new BadRequestError("Payment method ID is required");
    }

    // Get customer for student
    const customer = await prisma.stripeCustomer.findFirst({
      where: { student_id: studentId },
    });

    if (!customer) {
      throw new NotFoundError("No payment profile found for this student");
    }

    // Verify payment method belongs to this customer
    const paymentMethod = await prisma.stripePaymentMethod.findFirst({
      where: {
        id: paymentMethodId,
        stripe_customer_id: customer.id,
        is_active: true,
        removed_at: null,
      },
    });

    if (!paymentMethod) {
      throw new NotFoundError("Payment method not found or does not belong to this student");
    }

    // Unset all other default payment methods for this customer
    await prisma.stripePaymentMethod.updateMany({
      where: {
        stripe_customer_id: customer.id,
        is_default: true,
      },
      data: {
        is_default: false,
      },
    });

    // Set this one as default
    await prisma.stripePaymentMethod.update({
      where: { id: paymentMethodId },
      data: {
        is_default: true,
      },
    });

    // Also update default in Stripe (fire and forget)
    try {
      const { getStripeClient } = await import("@/services/stripe/stripe-client.js");
      const stripe = await getStripeClient();
      if (stripe && customer.stripe_customer_id) {
        await stripe.customers.update(customer.stripe_customer_id, {
          invoice_settings: {
            default_payment_method: paymentMethod.stripe_payment_method_id,
          },
        });
      }
    } catch (error) {
      console.warn("Failed to update default payment method in Stripe:", error);
      // Continue anyway - local update is what matters
    }

    // Update local customer record
    await prisma.stripeCustomer.update({
      where: { id: customer.id },
      data: {
        default_payment_method_id: paymentMethod.id,
      },
    });

    res.status(200).json({
      success: true,
      message: rm.general.dataSaved(),
    });
  }
);

/**
 * Pay invoices with a saved payment method
 * POST /api/stripe/students/:studentId/pay-invoice
 *
 * Edge cases handled:
 * - Invoice status validation (must be SENT, OVERDUE, or PARTIALLY_PAID)
 * - Balance validation (amount must match total balance_due to prevent stale data issues)
 * - Race condition protection with database transactions and row-level locking
 * - Already paid invoice detection
 */
export const payStudentInvoiceEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { studentId } = req.params;
    const { invoiceIds, paymentMethodId, amount } = req.body;

    if (!studentId) {
      throw new BadRequestError("Student ID is required");
    }
    if (!invoiceIds || !Array.isArray(invoiceIds) || invoiceIds.length === 0) {
      throw new BadRequestError("Invoice IDs are required");
    }
    if (!paymentMethodId) {
      throw new BadRequestError("Payment method ID is required");
    }
    if (!amount || amount <= 0) {
      throw new BadRequestError("Amount must be positive");
    }
    if (amount < 0.5) {
      throw new BadRequestError("Minimum payment amount is €0.50");
    }

    // Payable invoice statuses
    const PAYABLE_STATUSES = ["SENT", "OVERDUE", "PARTIALLY_PAID"] as const;

    // Use a transaction with row-level locking to prevent race conditions
    const result = await prisma.$transaction(
      async tx => {
        // Verify student exists
        const student = await tx.student.findUnique({
          where: { id: studentId },
          select: { id: true, first_name: true, last_name: true, email: true },
        });

        if (!student) {
          throw new NotFoundError("Student not found");
        }

        // Get payment method and verify it belongs to this student
        const paymentMethod = await tx.stripePaymentMethod.findUnique({
          where: { id: paymentMethodId },
          include: {
            stripe_customer: true,
          },
        });

        if (!paymentMethod) {
          throw new NotFoundError("Payment method not found");
        }

        if (paymentMethod.stripe_customer?.student_id !== studentId) {
          throw new BadRequestError("Payment method does not belong to this student");
        }

        // Fetch invoices with FOR UPDATE lock to prevent concurrent modifications
        // This ensures no other transaction can modify these invoices while we're processing
        const invoices = await tx.$queryRaw<
          Array<{
            id: string;
            invoice_number_formatted: string;
            balance_due: string;
            status: string;
          }>
        >`
          SELECT id, invoice_number_formatted, balance_due, status
          FROM "TrainingInvoice"
          WHERE id = ANY(${invoiceIds}::uuid[])
            AND student_id = ${studentId}::uuid
            AND deleted_at IS NULL
          FOR UPDATE NOWAIT
        `.catch(error => {
          // NOWAIT will throw if rows are locked by another transaction
          if (error.message?.includes("could not obtain lock") || error.code === "55P03") {
            throw new BadRequestError(rm.error.stripe.concurrent_payment());
          }
          throw error;
        });

        // Verify all requested invoices were found
        if (invoices.length !== invoiceIds.length) {
          const foundIds = invoices.map(inv => inv.id);
          const missingIds = invoiceIds.filter((id: string) => !foundIds.includes(id));
          throw new BadRequestError(`Invoice(s) not found: ${missingIds.join(", ")}`);
        }

        // Validate each invoice status
        for (const invoice of invoices) {
          // Check if invoice is already fully paid
          if (invoice.status === "PAID") {
            throw new BadRequestError(
              rm.error.stripe.invoice_already_fully_paid({
                invoiceNumber: invoice.invoice_number_formatted,
              })
            );
          }

          // Check if invoice is in a payable status
          if (!PAYABLE_STATUSES.includes(invoice.status as any)) {
            throw new BadRequestError(
              rm.error.stripe.invoice_not_payable({
                invoiceNumber: invoice.invoice_number_formatted,
                status: invoice.status,
              })
            );
          }

          // Check if balance is zero (edge case: status not updated but balance is 0)
          const balanceDue = Number(invoice.balance_due || 0);
          if (balanceDue <= 0) {
            throw new BadRequestError(
              rm.error.stripe.invoice_already_fully_paid({
                invoiceNumber: invoice.invoice_number_formatted,
              })
            );
          }
        }

        // Calculate total balance from fresh database data
        const totalBalance = invoices.reduce((sum, inv) => sum + Number(inv.balance_due || 0), 0);

        // Strict balance validation: amount must match exactly (with small tolerance for floating point)
        // This prevents paying with stale data from the client
        const tolerance = 0.01; // 1 cent tolerance for floating point issues
        if (Math.abs(amount - totalBalance) > tolerance) {
          throw new BadRequestError(
            rm.error.stripe.amount_mismatch({
              requestedAmount: amount.toFixed(2),
              actualBalance: totalBalance.toFixed(2),
            })
          );
        }

        // All validations passed, create PaymentIntent with the saved payment method
        const paymentResult = await createPaymentIntent({
          amount: totalBalance, // Use calculated balance, not client amount
          paymentType: StripePaymentType.ONLINE,
          studentId,
          invoiceIds,
          paymentMethodId: paymentMethod.stripe_payment_method_id,
          description: `Payment for invoices: ${invoices.map(i => i.invoice_number_formatted).join(", ")}`,
          setupFutureUsage: false,
        });

        return {
          paymentResult,
          totalBalance,
          invoices,
        };
      },
      {
        // Set isolation level to SERIALIZABLE for maximum consistency
        isolationLevel: "Serializable",
        // Timeout after 10 seconds
        timeout: 10000,
      }
    );

    res.status(201).json({
      success: true,
      message: rm.general.operationCompleted(),
      data: {
        paymentIntentId: result.paymentResult.id,
        stripePaymentIntentId: result.paymentResult.stripePaymentIntentId,
        clientSecret: result.paymentResult.clientSecret,
        status: result.paymentResult.status,
        amount: result.paymentResult.amount,
        totalInvoiceBalance: result.totalBalance,
      },
    });
  }
);

// ============================================================
// Webhook Endpoint
// ============================================================

/**
 * Handle Stripe webhooks
 * POST /api/stripe/webhooks
 *
 * NOTE: This endpoint must use raw body parsing, not JSON
 */
export const handleWebhook = expressAsyncHandler(async (req: Request, res: Response) => {
  const signature = req.headers["stripe-signature"] as string;

  if (!signature) {
    throw new BadRequestError("Missing Stripe signature");
  }

  // Get raw body - must be configured in Express
  const rawBody = req.body;
  if (typeof rawBody !== "string" && !Buffer.isBuffer(rawBody)) {
    throw new BadRequestError("Webhook requires raw body");
  }

  // Verify and parse the event
  const event = await verifyWebhookSignature(rawBody, signature);

  // Process the event
  const result = await processWebhookEvent(event);

  // Always return 200 to Stripe to prevent retries
  res.status(200).json({
    received: true,
    processed: result.processed,
    eventId: result.eventId,
    eventType: result.eventType,
  });
});
