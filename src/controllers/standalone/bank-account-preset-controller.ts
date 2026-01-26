import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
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
      const { business_id } = req.query;

      if (!business_id) {
        res.status(400).json({
          success: false,
          message: "business_id is required",
        });
        return;
      }

      const presets = await getBankAccountPresetsService(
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
  }
);

/**
 * Get all bank account options (company settings + presets) for dropdown
 */
export const getBankAccountOptionsController: RequestHandler = asyncHandler(
  async (req, res, next) => {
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

      const options = await getAllBankAccountOptionsService(business_id as string, language);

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
      const { business_id } = req.query;

      if (!business_id) {
        res.status(400).json({
          success: false,
          message: "business_id is required",
        });
        return;
      }

      const preset = await getBankAccountPresetService(id, business_id as string, language);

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

      const preset = await createBankAccountPresetService(req.body, language);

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
      const { business_id, ...updateData } = req.body;

      if (!business_id) {
        res.status(400).json({
          success: false,
          message: "business_id is required",
        });
        return;
      }

      const preset = await updateBankAccountPresetService(id, business_id, updateData, language);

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
      const { business_id } = req.query;

      if (!business_id) {
        res.status(400).json({
          success: false,
          message: "business_id is required",
        });
        return;
      }

      await deleteBankAccountPresetService(id, business_id as string, language);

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
      const { business_id } = req.body;

      if (!business_id) {
        res.status(400).json({
          success: false,
          message: "business_id is required",
        });
        return;
      }

      const preset = await setDefaultBankAccountPresetService(id, business_id, language);

      res.status(200).json({
        success: true,
        data: preset,
      });
    } catch (error) {
      next(error);
    }
  }
);
