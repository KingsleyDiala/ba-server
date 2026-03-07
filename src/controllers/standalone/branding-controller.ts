/**
 * Branding Controller
 * Handles branding and payment settings endpoints
 */

import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import { getBusinessId } from "@/middleware/resolve-business-middleware.js";
import {
  getBrandingService,
  upsertBrandingService,
  updateLogoService,
  removeLogoService,
  getPaymentSettingsService,
  updatePaymentSettingsService,
  testStripeConnectionService,
  testPayPalConnectionService,
} from "@/services/db/standalone/brandingService.js";
import { uploadFileService } from "@/services/db/fahrschule/files-service.js";

/**
 * Get branding for a business
 */
export const getBrandingController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const businessId = getBusinessId(req);
    const branding = await getBrandingService(businessId);

    res.status(200).json({
      success: true,
      data: branding,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Update branding for a business
 */
export const updateBrandingController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const businessId = getBusinessId(req);
    const { business_id: _ignored, ...brandingData } = req.body;
    const branding = await upsertBrandingService(businessId, brandingData);

    res.status(200).json({
      success: true,
      data: branding,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Upload and update logo
 */
export const uploadLogoController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const businessId = getBusinessId(req);

    // Check if file was uploaded
    const file = (req as any).files?.logo;
    if (!file) {
      res.status(400).json({
        success: false,
        message: "Logo file is required",
      });
      return;
    }

    // Validate file type
    const allowedTypes = ["image/png", "image/jpeg", "image/jpg", "image/svg+xml", "image/webp"];
    if (!allowedTypes.includes(file.mimetype)) {
      res.status(400).json({
        success: false,
        message: "Invalid file type. Allowed: PNG, JPG, SVG, WebP",
      });
      return;
    }

    // Upload file
    const uploadResult = await uploadFileService({ file });

    // Update branding with new logo
    const branding = await updateLogoService(businessId, uploadResult.fileRecord.id);

    res.status(200).json({
      success: true,
      data: branding,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Remove logo from branding
 */
export const removeLogoController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const businessId = getBusinessId(req);
    const branding = await removeLogoService(businessId);

    res.status(200).json({
      success: true,
      data: branding,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get payment settings for a business
 */
export const getPaymentSettingsController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const businessId = getBusinessId(req);
    const settings = await getPaymentSettingsService(businessId);

    res.status(200).json({
      success: true,
      data: settings,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Update payment settings for a business
 */
export const updatePaymentSettingsController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const businessId = getBusinessId(req);
      const { business_id: _ignored, ...settingsData } = req.body;

      const settings = await updatePaymentSettingsService(businessId, settingsData);

      // Return sanitized settings (without secrets)
      res.status(200).json({
        success: true,
        data: {
          id: settings.id,
          stripe_enabled: settings.stripe_enabled,
          stripe_publishable_key: settings.stripe_publishable_key,
          has_stripe_secret: !!settings.stripe_secret_key_encrypted,
          has_stripe_webhook_secret: !!settings.stripe_webhook_secret_encrypted,
          paypal_enabled: settings.paypal_enabled,
          paypal_client_id: settings.paypal_client_id,
          has_paypal_secret: !!settings.paypal_secret_encrypted,
          paypal_mode: settings.paypal_mode,
          bank_transfer_enabled: settings.bank_transfer_enabled,
          payment_link_expiry_hours: settings.payment_link_expiry_hours,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Test Stripe connection
 */
export const testStripeConnectionController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const businessId = getBusinessId(req);
      const { stripe_secret_key } = req.body;
      const result = await testStripeConnectionService(businessId, stripe_secret_key);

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
 * Test PayPal connection
 */
export const testPayPalConnectionController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const businessId = getBusinessId(req);
      const { paypal_client_id, paypal_secret, paypal_mode } = req.body;
      const result = await testPayPalConnectionService(
        businessId,
        paypal_client_id,
        paypal_secret,
        paypal_mode
      );

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);
