import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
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
    const { business_id } = req.query;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const presets = await getSenderPresetsService(
      {
        business_id: business_id as string,
      },
      language
    );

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
    const { business_id } = req.query;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const options = await getAllSenderOptionsService(business_id as string, language);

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
    const { business_id } = req.query;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const preset = await getSenderPresetService(id, business_id as string, language);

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

    const preset = await createSenderPresetService(req.body, language);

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
    const { business_id, ...updateData } = req.body;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    const preset = await updateSenderPresetService(id, business_id, updateData, language);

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
    const { business_id } = req.query;

    if (!business_id) {
      res.status(400).json({
        success: false,
        message: "business_id is required",
      });
      return;
    }

    await deleteSenderPresetService(id, business_id as string, language);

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
      const { business_id } = req.body;

      if (!business_id) {
        res.status(400).json({
          success: false,
          message: "business_id is required",
        });
        return;
      }

      const preset = await setDefaultSenderPresetService(id, business_id, language);

      res.status(200).json({
        success: true,
        data: preset,
      });
    } catch (error) {
      next(error);
    }
  }
);
