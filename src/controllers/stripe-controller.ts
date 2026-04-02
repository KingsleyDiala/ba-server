/**
 * Stripe Controller
 * Handles HTTP endpoints for Stripe payment integration
 */

import { Request, Response } from "express";
import expressAsyncHandler from "express-async-handler";
import { BadRequestError, ForbiddenError, NotFoundError } from "@/middleware/appError.js";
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
  createSepaSetupIntent,
  syncSepaSetupIntentPaymentMethod,
  createPaymentSheetParams,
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
  calculatePaymentAmounts,
  STRIPE_FEE_RATES,
} from "@/services/stripe/index.js";
import { StripePaymentType, StripeRefundDestination, CreditTransactionType } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import prisma from "@/prismaClient.js";
import { encrypt } from "@/utils/crypto-utils.js";
import { validateCouponService } from "@/services/db/fahrschule/couponService.js";
import { v4 as uuidv4 } from "uuid";
import { hasAccountPermissions } from "@/services/db/auth/role-service.js";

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
      feeAbsorbedBy: config.feeAbsorbedBy,
      // Fee rates for client-side calculation (only relevant when student absorbs fees)
      feeRates: STRIPE_FEE_RATES,
      hasSecretKey: !!settings?.stripe_secret_key,
      hasWebhookSecret: !!settings?.stripe_webhook_secret,
      // Payment method toggles
      applePayEnabled: config.applePayEnabled,
      googlePayEnabled: config.googlePayEnabled,
      cardEnabled: config.cardEnabled,
      sepaEnabled: config.sepaEnabled,
      klarnaEnabled: config.klarnaEnabled,
      paypalEnabled: config.paypalEnabled,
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

  const {
    enabled,
    testMode,
    publishableKey,
    secretKey,
    webhookSecret,
    feeAbsorbedBy,
    // Payment method toggles
    applePayEnabled,
    googlePayEnabled,
    cardEnabled,
    sepaEnabled,
    klarnaEnabled,
    paypalEnabled,
  } = req.body;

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

  // Validate feeAbsorbedBy if provided
  if (feeAbsorbedBy && !["company", "student"].includes(feeAbsorbedBy)) {
    throw new BadRequestError(rm.error.stripe.fee_absorbed_invalid());
  }

  // Prepare update data
  const updateData: {
    stripe_enabled?: boolean;
    stripe_test_mode?: boolean;
    stripe_publishable_key?: string;
    stripe_secret_key?: string;
    stripe_webhook_secret?: string;
    stripe_fee_absorbed_by?: string;
    // Payment method toggles
    stripe_apple_pay_enabled?: boolean;
    stripe_google_pay_enabled?: boolean;
    stripe_card_enabled?: boolean;
    stripe_sepa_enabled?: boolean;
    stripe_klarna_enabled?: boolean;
    stripe_paypal_enabled?: boolean;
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
  if (feeAbsorbedBy) {
    updateData.stripe_fee_absorbed_by = feeAbsorbedBy;
  }
  // Payment method toggles
  if (typeof applePayEnabled === "boolean") {
    updateData.stripe_apple_pay_enabled = applePayEnabled;
  }
  if (typeof googlePayEnabled === "boolean") {
    updateData.stripe_google_pay_enabled = googlePayEnabled;
  }
  if (typeof cardEnabled === "boolean") {
    updateData.stripe_card_enabled = cardEnabled;
  }
  if (typeof sepaEnabled === "boolean") {
    updateData.stripe_sepa_enabled = sepaEnabled;
  }
  if (typeof klarnaEnabled === "boolean") {
    updateData.stripe_klarna_enabled = klarnaEnabled;
  }
  if (typeof paypalEnabled === "boolean") {
    updateData.stripe_paypal_enabled = paypalEnabled;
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
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { studentId } = req.params;
    const accountId = req.user?.id;
    const entityType = (req.user as { entity_type?: string } | undefined)?.entity_type;
    const entityId = (req.user as { entity_id?: string } | undefined)?.entity_id;

    if (!studentId) {
      throw new BadRequestError(rm.error.validation.idsRequired());
    }

    // Authorization check: User must be the student themselves or have admin access
    const isOwnStudent = entityType === "STUDENT" && entityId === studentId;
    const isAdmin = entityType === "ADMIN" || entityType === "INSTRUCTOR";

    if (!isOwnStudent && !isAdmin) {
      // Check if user has explicit permission via roles
      const account = await prisma.account.findUnique({
        where: { id: accountId },
        include: {
          account_roles: {
            include: {
              role: {
                include: {
                  permissions: {
                    include: { permission: true },
                  },
                },
              },
            },
          },
        },
      });

      const hasPaymentPermission = account?.account_roles.some(ar =>
        ar.role.permissions.some(
          rp =>
            rp.permission.name === "manage_payments" ||
            rp.permission.name === "manage_students" ||
            rp.permission.name === "admin"
        )
      );

      if (!hasPaymentPermission) {
        throw new ForbiddenError(rm.error.auth.accessDenied());
      }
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
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { benefactorId } = req.params;
    const accountId = req.user?.id;
    const entityType = (req.user as { entity_type?: string } | undefined)?.entity_type;

    if (!benefactorId) {
      throw new BadRequestError(rm.error.validation.idsRequired());
    }

    // Authorization check: Only admin/instructor can access benefactor data
    const isAdmin = entityType === "ADMIN" || entityType === "INSTRUCTOR";

    if (!isAdmin) {
      // Check if user has explicit permission via roles
      const account = await prisma.account.findUnique({
        where: { id: accountId },
        include: {
          account_roles: {
            include: {
              role: {
                include: {
                  permissions: {
                    include: { permission: true },
                  },
                },
              },
            },
          },
        },
      });

      const hasPaymentPermission = account?.account_roles.some(ar =>
        ar.role.permissions.some(
          rp =>
            rp.permission.name === "manage_payments" ||
            rp.permission.name === "manage_benefactors" ||
            rp.permission.name === "admin"
        )
      );

      if (!hasPaymentPermission) {
        throw new ForbiddenError(rm.error.auth.accessDenied());
      }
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
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { studentId } = req.params;
  const accountId = req.user?.id;
  const entityType = (req.user as { entity_type?: string } | undefined)?.entity_type;
  const entityId = (req.user as { entity_id?: string } | undefined)?.entity_id;

  if (!studentId) {
    throw new BadRequestError(rm.error.validation.idsRequired());
  }

  // Authorization check: User must be the student themselves or have admin access
  const isOwnStudent = entityType === "STUDENT" && entityId === studentId;
  const isAdmin = entityType === "ADMIN" || entityType === "INSTRUCTOR";

  if (!isOwnStudent && !isAdmin) {
    // Check if user has explicit permission via roles
    const account = await prisma.account.findUnique({
      where: { id: accountId },
      include: {
        account_roles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
      },
    });

    const hasPaymentPermission = account?.account_roles.some(ar =>
      ar.role.permissions.some(
        rp =>
          rp.permission.name === "manage_payments" ||
          rp.permission.name === "manage_students" ||
          rp.permission.name === "admin"
      )
    );

    if (!hasPaymentPermission) {
      throw new ForbiddenError(rm.error.auth.accessDenied());
    }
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
// SEPA Setup Intent Endpoints
// ============================================================

/**
 * Create a SEPA setup intent for saving a bank account
 * POST /api/stripe/sepa/setup-intents
 */
export const createSepaSetupIntentEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { studentId, accountHolderName, consent } = req.body;

    if (!studentId) {
      throw new BadRequestError("Student ID is required");
    }

    if (!accountHolderName || typeof accountHolderName !== "string" || !accountHolderName.trim()) {
      throw new BadRequestError("Account holder name is required for SEPA");
    }

    if (!consent || typeof consent.given !== "boolean") {
      throw new BadRequestError("Consent information is required");
    }

    if (!consent.given) {
      throw new BadRequestError("Customer consent is required to save SEPA bank account");
    }

    // Get IP and User-Agent from request for consent tracking
    const ipAddress = consent.ipAddress || req.ip || (req.headers["x-forwarded-for"] as string);
    const userAgent = consent.userAgent || (req.headers["user-agent"] as string);

    const result = await createSepaSetupIntent({
      studentId,
      accountHolderName: accountHolderName.trim(),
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
 * Sync a SEPA setup intent's payment method to our database
 * Call this after the client confirms the SetupIntent to ensure
 * the bank account is saved without waiting for webhooks
 * POST /api/stripe/sepa/setup-intents/:setupIntentId/sync
 */
export const syncSepaSetupIntentEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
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

    const result = await syncSepaSetupIntentPaymentMethod(setupIntentId, studentId);

    res.status(200).json({
      success: true,
      message: rm.general.operationCompleted(),
      data: result,
    });
  }
);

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
      language,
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
        data: {
          cards: [],
          sepaBankAccounts: [],
        },
      });
      return;
    }

    // Get saved card payment methods
    const cardMethods = await prisma.stripePaymentMethod.findMany({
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

    // Get saved SEPA bank accounts
    const sepaBankAccounts = await prisma.stripeSepaBankAccount.findMany({
      where: {
        stripe_customer_id: customer.id,
        is_active: true,
        removed_at: null,
      },
      select: {
        id: true,
        stripe_payment_method_id: true,
        iban_last4: true,
        bank_name: true,
        country: true,
        account_holder_name: true,
        mandate_status: true,
        is_default: true,
        created_at: true,
      },
      orderBy: [{ is_default: "desc" }, { created_at: "desc" }],
    });

    // Transform cards for mobile app
    const transformedCards = cardMethods.map(pm => ({
      id: pm.id,
      type: "card" as const,
      stripePaymentMethodId: pm.stripe_payment_method_id,
      cardBrand: pm.card_brand,
      cardLast4: pm.card_last4,
      cardExpMonth: pm.card_exp_month,
      cardExpYear: pm.card_exp_year,
      isDefault: pm.is_default,
      createdAt: pm.created_at.toISOString(),
    }));

    // Transform SEPA bank accounts for mobile app
    const transformedSepaBankAccounts = sepaBankAccounts.map(ba => ({
      id: ba.id,
      type: "sepa_debit" as const,
      stripePaymentMethodId: ba.stripe_payment_method_id,
      ibanLast4: ba.iban_last4,
      bankName: ba.bank_name,
      country: ba.country,
      accountHolderName: ba.account_holder_name,
      mandateStatus: ba.mandate_status,
      isDefault: ba.is_default,
      createdAt: ba.created_at.toISOString(),
    }));

    res.status(200).json({
      success: true,
      data: {
        cards: transformedCards,
        sepaBankAccounts: transformedSepaBankAccounts,
      },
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
 * Delete a saved SEPA bank account
 * DELETE /api/stripe/sepa/bank-accounts/:bankAccountId
 */
export const deleteSepaBankAccountEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { bankAccountId } = req.params;

    if (!bankAccountId) {
      throw new BadRequestError("Bank account ID is required");
    }

    // Get bank account
    const bankAccount = await prisma.stripeSepaBankAccount.findUnique({
      where: { id: bankAccountId },
      include: {
        stripe_customer: true,
      },
    });

    if (!bankAccount) {
      throw new NotFoundError("SEPA bank account not found");
    }

    // Soft delete by marking as removed
    await prisma.stripeSepaBankAccount.update({
      where: { id: bankAccountId },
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
        await stripe.paymentMethods.detach(bankAccount.stripe_payment_method_id);
      }
    } catch (error) {
      console.warn("Failed to detach SEPA payment method from Stripe:", error);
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
 * Create Payment Sheet params for mobile app
 * Returns all data needed to initialize Stripe Payment Sheet
 * which supports all enabled payment methods (cards, SEPA, Apple Pay, Google Pay, etc.)
 * POST /api/stripe/students/:studentId/payment-sheet
 *
 * Fee absorption logic:
 * - If feeAbsorbedBy === "student", the transaction fee is added to the invoice amount
 * - If feeAbsorbedBy === "company" (default), student pays only the invoice amount
 */
export const createPaymentSheetEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { studentId } = req.params;
    const {
      invoiceIds,
      amount,
      description,
      paymentMethodType = "card",
      couponCode,
      couponDiscountAmount,
    } = req.body;

    console.log(
      `[Payment Sheet] Request for student ${studentId}, amount: ${amount}, invoiceIds:`,
      invoiceIds
    );

    if (!studentId) {
      throw new BadRequestError("Student ID is required");
    }
    if (!amount || amount <= 0) {
      throw new BadRequestError("Amount must be positive");
    }
    if (amount < 0.5) {
      throw new BadRequestError("Minimum payment amount is €0.50");
    }

    // Validate payment method type
    // Klarna and PayPal use card-like fees (~1.4% + €0.25)
    if (!["card", "sepa", "klarna", "paypal"].includes(paymentMethodType)) {
      throw new BadRequestError(
        "Payment method type must be 'card', 'sepa', 'klarna', or 'paypal'"
      );
    }

    // For fee calculation, Klarna and PayPal use card fees
    const feeMethodType = ["klarna", "paypal"].includes(paymentMethodType)
      ? "card"
      : paymentMethodType;

    // Get fee absorption config
    const config = await getStripeConfig();
    const feeAbsorbedBy = config.feeAbsorbedBy;

    // Payable invoice statuses
    const PAYABLE_STATUSES = ["SENT", "OVERDUE", "PARTIALLY_PAID"] as const;

    // If invoice IDs provided, validate them
    if (invoiceIds && Array.isArray(invoiceIds) && invoiceIds.length > 0) {
      // Use a transaction with row-level locking to prevent race conditions
      const validation = await prisma.$transaction(
        async tx => {
          // Fetch invoices with FOR UPDATE lock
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
            WHERE id = ANY(${invoiceIds})
              AND student_id = ${studentId}
              AND deleted_at IS NULL
            FOR UPDATE NOWAIT
          `.catch(error => {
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
            if (invoice.status === "PAID") {
              throw new BadRequestError(
                rm.error.stripe.invoice_already_fully_paid({
                  invoiceNumber: invoice.invoice_number_formatted,
                })
              );
            }

            if (!PAYABLE_STATUSES.includes(invoice.status as any)) {
              throw new BadRequestError(
                rm.error.stripe.invoice_not_payable({
                  invoiceNumber: invoice.invoice_number_formatted,
                  status: invoice.status,
                })
              );
            }

            const balanceDue = Number(invoice.balance_due || 0);
            if (balanceDue <= 0) {
              throw new BadRequestError(
                rm.error.stripe.invoice_already_fully_paid({
                  invoiceNumber: invoice.invoice_number_formatted,
                })
              );
            }
          }

          // Calculate total balance (invoice amount in euros)
          const totalBalance = invoices.reduce((sum, inv) => sum + Number(inv.balance_due || 0), 0);

          // Handle coupon discount if provided
          let appliedCouponDiscount = 0;
          if (couponCode && couponDiscountAmount && couponDiscountAmount > 0) {
            // Validate coupon server-side
            const couponValidation = await validateCouponService(
              couponCode,
              studentId,
              new Decimal(totalBalance)
            );

            if (!couponValidation.valid) {
              throw new BadRequestError(
                `Coupon is not valid: ${couponValidation.error ?? "UNKNOWN"}`
              );
            }

            appliedCouponDiscount = couponValidation.discountAmount
              ? Number(couponValidation.discountAmount)
              : couponDiscountAmount;

            // Create credit transaction for coupon discount
            const couponCreditTx = await tx.creditTransaction.create({
              data: {
                student_id: studentId,
                benefactor_id: null,
                type: CreditTransactionType.TOP_UP,
                amount: new Decimal(appliedCouponDiscount),
                description: `Gutschein ${couponCode}`,
                gateway_provider: "COUPON",
                date: new Date(),
              },
            });

            // Create coupon redemption record
            await tx.coupon_redemptions.create({
              data: {
                id: uuidv4(),
                coupons: { connect: { id: couponValidation.coupon!.id } },
                Student: { connect: { id: studentId } },
                CreditTransaction: { connect: { id: couponCreditTx.id } },
                discount_applied: new Decimal(appliedCouponDiscount),
              },
            });

            // Increment coupon usage
            await tx.coupons.update({
              where: { id: couponValidation.coupon!.id },
              data: { current_uses: { increment: 1 } },
            });
          }

          // Validate amount matches the invoice balance minus coupon discount
          const expectedAmount = totalBalance - appliedCouponDiscount;
          const tolerance = 0.01;
          if (Math.abs(amount - expectedAmount) > tolerance) {
            throw new BadRequestError(
              rm.error.stripe.amount_mismatch({
                requestedAmount: amount.toFixed(2),
                actualBalance: expectedAmount.toFixed(2),
              })
            );
          }

          return { totalBalance: expectedAmount, invoices };
        },
        {
          isolationLevel: "Serializable",
          timeout: 10000,
        }
      );

      // Calculate payment amounts with fee if student absorbs
      // Convert to cents for fee calculation
      const invoiceAmountInCents = Math.round(validation.totalBalance * 100);
      const paymentAmounts = calculatePaymentAmounts(
        invoiceAmountInCents,
        feeMethodType as "card" | "sepa",
        feeAbsorbedBy
      );

      // Create Payment Sheet params with the total amount (including fee if applicable)
      let result;
      try {
        result = await createPaymentSheetParams({
          amount: paymentAmounts.totalAmount / 100, // Convert back to euros
          studentId,
          invoiceIds,
          description:
            description ||
            `Payment for invoices: ${validation.invoices.map(i => i.invoice_number_formatted).join(", ")}`,
          // Pass payment method type to skip setup_future_usage for PayPal/Klarna
          paymentMethodType: paymentMethodType as "card" | "sepa" | "paypal" | "klarna",
        });
      } catch (error) {
        console.error("[Payment Sheet] Failed to create params with invoices:", error);
        throw error;
      }

      res.status(201).json({
        success: true,
        message: rm.general.operationCompleted(),
        data: {
          ...result,
          // Include fee breakdown for transparency
          feeBreakdown: {
            invoiceAmount: paymentAmounts.invoiceAmount / 100, // In euros
            fee: paymentAmounts.fee / 100, // In euros
            totalAmount: paymentAmounts.totalAmount / 100, // In euros
            feeAbsorbedBy,
          },
        },
      });
    } else {
      // No invoice validation needed (e.g., adding balance, prepayment)
      // Calculate payment amounts with fee if student absorbs
      const amountInCents = Math.round(amount * 100);
      const paymentAmounts = calculatePaymentAmounts(
        amountInCents,
        feeMethodType as "card" | "sepa",
        feeAbsorbedBy
      );

      let result;
      try {
        result = await createPaymentSheetParams({
          amount: paymentAmounts.totalAmount / 100, // Convert back to euros
          studentId,
          description: description || "BABM Driving School Payment",
          // Pass payment method type to skip setup_future_usage for PayPal/Klarna
          paymentMethodType: paymentMethodType as "card" | "sepa" | "paypal" | "klarna",
        });
      } catch (error) {
        console.error("[Payment Sheet] Failed to create params without invoices:", error);
        throw error;
      }

      res.status(201).json({
        success: true,
        message: rm.general.operationCompleted(),
        data: {
          ...result,
          // Include fee breakdown for transparency
          feeBreakdown: {
            invoiceAmount: amountInCents / 100, // In euros
            fee: paymentAmounts.fee / 100, // In euros
            totalAmount: paymentAmounts.totalAmount / 100, // In euros
            feeAbsorbedBy,
          },
        },
      });
    }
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
 *
 * Fee absorption logic:
 * - If feeAbsorbedBy === "student", the transaction fee is added to the invoice amount
 * - If feeAbsorbedBy === "company" (default), student pays only the invoice amount
 */
export const payStudentInvoiceEndpoint = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { studentId } = req.params;
    const {
      invoiceIds,
      paymentMethodId,
      amount,
      paymentMethodType = "card",
      couponCode,
      couponDiscountAmount,
    } = req.body;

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

    // Validate payment method type
    if (!["card", "sepa"].includes(paymentMethodType)) {
      throw new BadRequestError("Payment method type must be 'card' or 'sepa'");
    }

    // Get fee absorption config
    const config = await getStripeConfig();
    const feeAbsorbedBy = config.feeAbsorbedBy;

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
        // Handle both card payment methods and SEPA bank accounts
        let stripePaymentMethodId: string;

        if (paymentMethodType === "sepa") {
          // Look up SEPA bank account
          const sepaBankAccount = await tx.stripeSepaBankAccount.findUnique({
            where: { id: paymentMethodId },
            include: {
              stripe_customer: true,
            },
          });

          if (!sepaBankAccount) {
            throw new NotFoundError("SEPA bank account not found");
          }

          if (sepaBankAccount.stripe_customer?.student_id !== studentId) {
            throw new BadRequestError("SEPA bank account does not belong to this student");
          }

          if (!sepaBankAccount.is_active || sepaBankAccount.removed_at) {
            throw new BadRequestError("SEPA bank account is no longer active");
          }

          stripePaymentMethodId = sepaBankAccount.stripe_payment_method_id;
        } else {
          // Look up card payment method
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

          stripePaymentMethodId = paymentMethod.stripe_payment_method_id;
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
          WHERE id = ANY(${invoiceIds})
            AND student_id = ${studentId}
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

        // Calculate total balance from fresh database data (invoice amount in euros)
        const totalBalance = invoices.reduce((sum, inv) => sum + Number(inv.balance_due || 0), 0);

        // Handle coupon discount if provided
        let appliedCouponDiscount = 0;
        if (couponCode && couponDiscountAmount && couponDiscountAmount > 0) {
          // Validate coupon server-side
          const couponValidation = await validateCouponService(
            couponCode,
            studentId,
            new Decimal(totalBalance)
          );

          if (!couponValidation.valid) {
            throw new BadRequestError(
              `Coupon is not valid: ${couponValidation.error ?? "UNKNOWN"}`
            );
          }

          appliedCouponDiscount = couponValidation.discountAmount
            ? Number(couponValidation.discountAmount)
            : couponDiscountAmount;

          // Create credit transaction for coupon discount
          const couponCreditTx = await tx.creditTransaction.create({
            data: {
              student_id: studentId,
              benefactor_id: null,
              type: CreditTransactionType.TOP_UP,
              amount: new Decimal(appliedCouponDiscount),
              description: `Gutschein ${couponCode}`,
              gateway_provider: "COUPON",
              date: new Date(),
            },
          });

          // Create coupon redemption record
          await tx.coupon_redemptions.create({
            data: {
              id: uuidv4(),
              coupons: { connect: { id: couponValidation.coupon!.id } },
              Student: { connect: { id: studentId } },
              CreditTransaction: { connect: { id: couponCreditTx.id } },
              discount_applied: new Decimal(appliedCouponDiscount),
            },
          });

          // Increment coupon usage
          await tx.coupons.update({
            where: { id: couponValidation.coupon!.id },
            data: { current_uses: { increment: 1 } },
          });
        }

        // Validate amount matches the invoice balance minus coupon discount
        const expectedAmount = totalBalance - appliedCouponDiscount;
        const tolerance = 0.01; // 1 cent tolerance for floating point issues
        if (Math.abs(amount - expectedAmount) > tolerance) {
          throw new BadRequestError(
            rm.error.stripe.amount_mismatch({
              requestedAmount: amount.toFixed(2),
              actualBalance: expectedAmount.toFixed(2),
            })
          );
        }

        // Calculate payment amounts with fee if student absorbs
        // Use expectedAmount (after coupon discount) for fee calculation
        const invoiceAmountInCents = Math.round(expectedAmount * 100);
        const paymentAmounts = calculatePaymentAmounts(
          invoiceAmountInCents,
          paymentMethodType as "card" | "sepa",
          feeAbsorbedBy
        );

        // All validations passed, create PaymentIntent with the saved payment method
        // Use the total amount (with fee if applicable)
        const paymentResult = await createPaymentIntent({
          amount: paymentAmounts.totalAmount / 100, // Convert back to euros
          paymentType: StripePaymentType.ONLINE,
          studentId,
          invoiceIds,
          paymentMethodId: stripePaymentMethodId,
          description: `Payment for invoices: ${invoices.map(i => i.invoice_number_formatted).join(", ")}`,
          setupFutureUsage: false,
        });

        return {
          paymentResult,
          totalBalance: expectedAmount,
          invoices,
          paymentAmounts,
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
        // Include fee breakdown for transparency
        feeBreakdown: {
          invoiceAmount: result.paymentAmounts.invoiceAmount / 100, // In euros
          fee: result.paymentAmounts.fee / 100, // In euros
          totalAmount: result.paymentAmounts.totalAmount / 100, // In euros
          feeAbsorbedBy,
        },
      },
    });
  }
);

// ============================================================
// Webhook Endpoint
// ============================================================

/**
 * Check if an appointment has an existing successful payment
 * GET /stripe/appointments/:appointmentId/payment-status
 */
export const getAppointmentPaymentStatus = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { appointmentId } = req.params;
    const account = req.account;

    // Authorization: only the appointment's instructor, student, or users with MANAGE_PAYMENTS can query
    const appointment = await prisma.trainingAppointment.findUnique({
      where: { id: appointmentId },
      select: { student_id: true, instructor_id: true },
    });

    if (!appointment) {
      throw new NotFoundError("Appointment not found");
    }

    const userEntityId = (req.user as { entity_id?: string } | undefined)?.entity_id;
    const isOwner =
      userEntityId &&
      (userEntityId === appointment.student_id || userEntityId === appointment.instructor_id);

    if (!isOwner) {
      const hasPermission = await hasAccountPermissions(account.id, ["MANAGE_PAYMENTS"]);
      if (!hasPermission) {
        throw new ForbiddenError(rm.error.auth.accessDenied());
      }
    }

    const existingPayment = await prisma.stripePaymentIntent.findFirst({
      where: {
        appointment_id: appointmentId,
        status: "SUCCEEDED",
        // Exclude payments that have been fully refunded
        refunds: {
          none: {
            status: "SUCCEEDED",
            refund_type: "FULL",
          },
        },
      },
      select: {
        id: true,
        stripe_payment_intent_id: true,
        amount: true,
        succeeded_at: true,
      },
      orderBy: { created_at: "desc" },
    });

    res.json({
      success: true,
      data: {
        isPaid: !!existingPayment,
        id: existingPayment?.id || null,
        paymentIntentId: existingPayment?.stripe_payment_intent_id || null,
        amount: existingPayment ? Number(existingPayment.amount) : null,
        paidAt: existingPayment?.succeeded_at?.toISOString() || null,
      },
    });
  }
);

/**
 * Handle Stripe webhooks
 * POST /api/stripe/webhooks
 *
 * NOTE: This endpoint must use raw body parsing, not JSON
 */
export const handleWebhook = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const signature = req.headers["stripe-signature"] as string;

  if (!signature) {
    throw new BadRequestError(rm.error.stripe.missing_signature());
  }

  // Get raw body - must be configured in Express
  const rawBody = req.body;
  if (typeof rawBody !== "string" && !Buffer.isBuffer(rawBody)) {
    throw new BadRequestError(rm.error.stripe.invalid_webhook_body());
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
