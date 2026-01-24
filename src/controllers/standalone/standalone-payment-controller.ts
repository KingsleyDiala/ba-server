/**
 * Standalone Payment Controller
 * Handles payment endpoints for standalone invoices
 */

import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  createStripePaymentLink,
  recordPaymentService,
  getPaymentStatusService,
  getPaymentLinkService,
} from "@/services/db/standalone/standalonePaymentService.js";
import {
  createPayPalOrder,
  capturePayPalOrder,
  getPayPalOrderStatus,
} from "@/services/paypal/paypal-payment-service.js";
import { env } from "@/config/env.js";

/**
 * Create a Stripe payment link for an invoice
 */
export const createStripePaymentLinkController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { business_id, success_url, cancel_url } = req.body;

      if (!business_id) {
        res.status(400).json({
          success: false,
          message: "business_id is required",
        });
        return;
      }

      const result = await createStripePaymentLink({
        invoiceId: id,
        businessId: business_id,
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
    const { business_id, return_url, cancel_url } = req.body;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const result = await createPayPalOrder({
      invoiceId: id,
      businessId: business_id,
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
    const { business_id } = req.body;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const result = await capturePayPalOrder(orderId, business_id);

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
      const { business_id } = req.query;

      if (!business_id) {
        res.status(400).json({
          success: false,
          message: "business_id is required",
        });
        return;
      }

      const result = await getPayPalOrderStatus(orderId, business_id as string);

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
    const { business_id, amount, payment_method, payment_reference } = req.body;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const result = await recordPaymentService({
      invoiceId: id,
      businessId: business_id,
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
    const { business_id } = req.query;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const result = await getPaymentStatusService(id, business_id as string);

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
    const { business_id } = req.query;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const result = await getPaymentLinkService(id, business_id as string);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});
