/**
 * Standalone Payment Controller
 * Handles payment endpoints for standalone invoices
 */

import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import { getBusinessId } from "@/middleware/resolve-business-middleware.js";
import {
  createStripePaymentLink,
  recordPaymentService,
  getPaymentStatusService,
  getPaymentLinkService,
  resendPaymentLinkService,
} from "@/services/db/standalone/standalonePaymentService.js";
import {
  createPayPalOrder,
  capturePayPalOrder,
  getPayPalOrderStatus,
} from "@/services/paypal/paypal-payment-service.js";
import { env } from "@/config/env.js";
import {
  getLanguageFromReq,
  createTranslationHelpers,
} from "@/utils/response-translation-helper.js";

/**
 * Create a Stripe payment link for an invoice
 */
export const createStripePaymentLinkController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const businessId = getBusinessId(req);
      const { success_url, cancel_url } = req.body;

      const result = await createStripePaymentLink({
        invoiceId: id,
        businessId: businessId,
        successUrl: success_url || `${env.CLIENT_URL}/invoice/pay/success`,
        cancelUrl: cancel_url || `${env.CLIENT_URL}/invoice/pay/cancel`,
      });

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Create a PayPal order for an invoice
 */
export const createPayPalOrderController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const businessId = getBusinessId(req);
    const { return_url, cancel_url } = req.body;

    const result = await createPayPalOrder({
      invoiceId: id,
      businessId: businessId,
      returnUrl: return_url || `${env.CLIENT_URL}/invoice/pay/paypal/success`,
      cancelUrl: cancel_url || `${env.CLIENT_URL}/invoice/pay/paypal/cancel`,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Capture a PayPal order
 */
export const capturePayPalOrderController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const businessId = getBusinessId(req);

    const result = await capturePayPalOrder(orderId, businessId);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get PayPal order status
 */
export const getPayPalOrderStatusController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { orderId } = req.params;
      const businessId = getBusinessId(req);

      const result = await getPayPalOrderStatus(orderId, businessId);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Record a manual payment
 */
export const recordPaymentController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const businessId = getBusinessId(req);
    const { amount, payment_method, payment_reference } = req.body;

    const result = await recordPaymentService({
      invoiceId: id,
      businessId: businessId,
      amount,
      paymentMethod: payment_method || "manual",
      paymentReference: payment_reference,
      paymentProvider: "bank_transfer",
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get payment status for an invoice
 */
export const getPaymentStatusController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const businessId = getBusinessId(req);

    const result = await getPaymentStatusService(id, businessId);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get payment link for an invoice
 */
export const getPaymentLinkController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const businessId = getBusinessId(req);

    const result = await getPaymentLinkService(id, businessId);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Resend payment link for an invoice
 * Invalidates the old link, creates a new one, and sends it to the customer
 */
export const resendPaymentLinkController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const businessId = getBusinessId(req);
    const language = getLanguageFromReq(req);
    const { tSuccess } = createTranslationHelpers(language);

    const result = await resendPaymentLinkService({
      invoiceId: id,
      businessId,
      language,
    });

    res.status(200).json({
      success: true,
      message: tSuccess("invoice.payment_link_resent"),
      data: result,
    });
  } catch (error) {
    next(error);
  }
});
