/**
 * Branding Controller
 * Handles branding and payment settings endpoints
 */

import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getBrandingService,
  upsertBrandingService,
  updateLogoService,
  removeLogoService,
  getPaymentSettingsService,
  updatePaymentSettingsService,
} from "@/services/db/standalone/brandingService.js";
import { uploadFileService } from "@/services/db/fahrschule/files-service.js";

/**
 * Get branding for a business
 */
export const getBrandingController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { business_id } = req.query;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const branding = await getBrandingService(business_id as string);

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
    const { business_id, ...brandingData } = req.body;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const branding = await upsertBrandingService(business_id, brandingData);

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
    const { business_id } = req.body;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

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
    const branding = await updateLogoService(business_id, uploadResult.fileRecord.id);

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
    const { business_id } = req.body;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const branding = await removeLogoService(business_id);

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
    const { business_id } = req.query;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const settings = await getPaymentSettingsService(business_id as string);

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
      const { business_id, ...settingsData } = req.body;

      if (!business_id) {
        res.status(400).json({
          success: false,
          message: "business_id is required",
        });
        return;
      }

      const settings = await updatePaymentSettingsService(business_id, settingsData);

      // Return sanitized settings (without secrets)
      res.status(200).json({
        success: true,
        data: {
          id: settings.id,
          stripe_enabled: settings.stripe_enabled,
          stripe_publishable_key: settings.stripe_publishable_key,
          has_stripe_secret: !!settings.stripe_secret_key_encrypted,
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
