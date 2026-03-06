import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import { getBusinessId } from "@/middleware/resolve-business-middleware.js";
import {
  getBankAccountPresetsService,
  getBankAccountPresetService,
  createBankAccountPresetService,
  updateBankAccountPresetService,
  deleteBankAccountPresetService,
  setDefaultBankAccountPresetService,
  getAllBankAccountOptionsService,
} from "@/services/db/standalone/bank-account-preset-service.js";
import { getLanguageFromReq } from "@/utils/response-translation-helper.js";

// ============================================================
// Bank Account Preset Controllers
// ============================================================

/**
 * Get all bank account presets for a business
 */
export const getBankAccountPresetsController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const businessId = getBusinessId(req);

      const presets = await getBankAccountPresetsService({ business_id: businessId }, language);

      res.status(200).json({
        success: true,
        data: presets,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Get all bank account options (company settings + presets) for dropdown
 */
export const getBankAccountOptionsController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const businessId = getBusinessId(req);

      const options = await getAllBankAccountOptionsService(businessId, language);

      res.status(200).json({
        success: true,
        data: options,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Get a single bank account preset by ID
 */
export const getBankAccountPresetController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { id } = req.params;
      const businessId = getBusinessId(req);

      const preset = await getBankAccountPresetService(id, businessId, language);

      res.status(200).json({
        success: true,
        data: preset,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Create a new bank account preset
 */
export const createBankAccountPresetController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const businessId = getBusinessId(req);

      const preset = await createBankAccountPresetService(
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
  }
);

/**
 * Update a bank account preset
 */
export const updateBankAccountPresetController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { id } = req.params;
      const businessId = getBusinessId(req);
      const { business_id: _ignored, ...updateData } = req.body;

      const preset = await updateBankAccountPresetService(id, businessId, updateData, language);

      res.status(200).json({
        success: true,
        data: preset,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Delete a bank account preset
 */
export const deleteBankAccountPresetController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { id } = req.params;
      const businessId = getBusinessId(req);

      await deleteBankAccountPresetService(id, businessId, language);

      res.status(200).json({
        success: true,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Set a preset as the default
 */
export const setDefaultBankAccountPresetController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { id } = req.params;
      const businessId = getBusinessId(req);

      const preset = await setDefaultBankAccountPresetService(id, businessId, language);

      res.status(200).json({
        success: true,
        data: preset,
      });
    } catch (error) {
      next(error);
    }
  }
);
