import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import { getBusinessId } from "@/middleware/resolve-business-middleware.js";
import {
  getSenderPresetsService,
  getSenderPresetService,
  createSenderPresetService,
  updateSenderPresetService,
  deleteSenderPresetService,
  setDefaultSenderPresetService,
  getAllSenderOptionsService,
} from "@/services/db/standalone/invoice-sender-preset-service.js";
import { getLanguageFromReq } from "@/utils/response-translation-helper.js";

// ============================================================
// Sender Preset Controllers
// ============================================================

/**
 * Get all sender presets for a business
 */
export const getSenderPresetsController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const businessId = getBusinessId(req);

    const presets = await getSenderPresetsService({ business_id: businessId }, language);

    res.status(200).json({
      success: true,
      data: presets,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get all sender options (company settings + presets) for dropdown
 */
export const getSenderOptionsController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const businessId = getBusinessId(req);

    const options = await getAllSenderOptionsService(businessId, language);

    res.status(200).json({
      success: true,
      data: options,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get a single sender preset by ID
 */
export const getSenderPresetController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;
    const businessId = getBusinessId(req);

    const preset = await getSenderPresetService(id, businessId, language);

    res.status(200).json({
      success: true,
      data: preset,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Create a new sender preset
 */
export const createSenderPresetController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const businessId = getBusinessId(req);

    const preset = await createSenderPresetService(
      { ...req.body, business_id: businessId },
      language
    );

    res.status(201).json({
      success: true,
      data: preset,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Update a sender preset
 */
export const updateSenderPresetController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;
    const businessId = getBusinessId(req);
    const { business_id: _ignored, ...updateData } = req.body;

    const preset = await updateSenderPresetService(id, businessId, updateData, language);

    res.status(200).json({
      success: true,
      data: preset,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Delete a sender preset
 */
export const deleteSenderPresetController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;
    const businessId = getBusinessId(req);

    await deleteSenderPresetService(id, businessId, language);

    res.status(200).json({
      success: true,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Set a preset as the default
 */
export const setDefaultSenderPresetController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { id } = req.params;
      const businessId = getBusinessId(req);

      const preset = await setDefaultSenderPresetService(id, businessId, language);

      res.status(200).json({
        success: true,
        data: preset,
      });
    } catch (error) {
      next(error);
    }
  }
);
