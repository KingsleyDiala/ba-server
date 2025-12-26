/**
 * License Rules Controller
 *
 * Admin controller for managing license prerequisites and credit rules.
 */

import { Request, Response } from "express";
import asyncHandler from "express-async-handler";
import * as licenseRulesService from "@/services/db/fahrschule/licenseRulesService.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

// ============================================================================
// License Prerequisites
// ============================================================================

/**
 * GET /api/v1/fahrschule/license-rules/prerequisites
 * Get all license prerequisites
 */
export const getPrerequisites = asyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const prerequisites = await licenseRulesService.getLicensePrerequisites();
  res.status(200).json({
    success: true,
    message: rm.license.prerequisitesRetrieved(),
    data: prerequisites,
  });
});

/**
 * GET /api/v1/fahrschule/license-rules/prerequisites/:id
 * Get a single prerequisite by ID
 */
export const getPrerequisiteById = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const prerequisite = await licenseRulesService.getLicensePrerequisiteById(id);

  if (!prerequisite) {
    res.status(404).json({
      success: false,
      message: rm.error.license.prerequisiteNotFound(),
    });
    return;
  }

  res.status(200).json({
    success: true,
    message: rm.license.prerequisitesRetrieved(),
    data: prerequisite,
  });
});

/**
 * GET /api/v1/fahrschule/license-rules/classes/:classId/prerequisites
 * Get prerequisites for a specific class
 */
export const getPrerequisitesForClass = asyncHandler(async (req: Request, res: Response) => {
  const { classId } = req.params;
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const prerequisites = await licenseRulesService.getPrerequisitesForClass(classId);
  res.status(200).json({
    success: true,
    message: rm.license.prerequisitesRetrieved(),
    data: prerequisites,
  });
});

/**
 * POST /api/v1/fahrschule/license-rules/prerequisites
 * Create a new license prerequisite
 */
export const createPrerequisite = asyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const {
    target_class_id,
    required_class_id,
    min_age,
    exam_min_age,
    min_months_held,
    allows_bf17,
    notes,
  } = req.body;

  if (!target_class_id || min_age === undefined || exam_min_age === undefined) {
    res.status(400).json({
      success: false,
      message: rm.error.license.targetClassIdRequired(),
    });
    return;
  }

  try {
    const prerequisite = await licenseRulesService.createLicensePrerequisite({
      target_class_id,
      required_class_id,
      min_age,
      exam_min_age,
      min_months_held,
      allows_bf17,
      notes,
    });
    res.status(201).json({
      success: true,
      message: rm.license.prerequisiteCreated(),
      data: prerequisite,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("already exists")) {
      res.status(409).json({
        success: false,
        message: rm.error.license.duplicatePrerequisite(),
      });
      return;
    }
    throw error;
  }
});

/**
 * PATCH /api/v1/fahrschule/license-rules/prerequisites/:id
 * Update a license prerequisite
 */
export const updatePrerequisite = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { min_age, exam_min_age, min_months_held, allows_bf17, notes, is_active } = req.body;

  try {
    const prerequisite = await licenseRulesService.updateLicensePrerequisite(id, {
      min_age,
      exam_min_age,
      min_months_held,
      allows_bf17,
      notes,
      is_active,
    });
    res.status(200).json({
      success: true,
      message: rm.license.prerequisiteUpdated(),
      data: prerequisite,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      res.status(404).json({
        success: false,
        message: rm.error.license.prerequisiteNotFound(),
      });
      return;
    }
    throw error;
  }
});

/**
 * DELETE /api/v1/fahrschule/license-rules/prerequisites/:id
 * Delete a license prerequisite
 */
export const deletePrerequisite = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  try {
    await licenseRulesService.deleteLicensePrerequisite(id);
    res.status(200).json({
      success: true,
      message: rm.license.prerequisiteDeleted(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      res.status(404).json({
        success: false,
        message: rm.error.license.prerequisiteNotFound(),
      });
      return;
    }
    throw error;
  }
});

// ============================================================================
// License Credit Rules
// ============================================================================

/**
 * GET /api/v1/fahrschule/license-rules/credit-rules
 * Get all credit rules
 */
export const getCreditRules = asyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const rules = await licenseRulesService.getLicenseCreditRules();
  res.status(200).json({
    success: true,
    message: rm.license.creditRulesRetrieved(),
    data: rules,
  });
});

/**
 * GET /api/v1/fahrschule/license-rules/credit-rules/:id
 * Get a single credit rule by ID
 */
export const getCreditRuleById = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const rule = await licenseRulesService.getLicenseCreditRuleById(id);

  if (!rule) {
    res.status(404).json({
      success: false,
      message: rm.error.license.creditRuleNotFound(),
    });
    return;
  }

  res.status(200).json({
    success: true,
    message: rm.license.creditRulesRetrieved(),
    data: rule,
  });
});

/**
 * GET /api/v1/fahrschule/license-rules/transitions/:sourceClassId/:targetClassId
 * Get credit rules for a specific class transition
 */
export const getCreditRulesForTransition = asyncHandler(async (req: Request, res: Response) => {
  const { sourceClassId, targetClassId } = req.params;
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const rules = await licenseRulesService.getCreditRulesForTransition(sourceClassId, targetClassId);
  res.status(200).json({
    success: true,
    message: rm.license.creditRulesRetrieved(),
    data: rules,
  });
});

/**
 * POST /api/v1/fahrschule/license-rules/credit-rules
 * Create a new credit rule
 */
export const createCreditRule = asyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const {
    source_class_id,
    target_class_id,
    training_type,
    credit_type,
    credit_value,
    min_months_held,
    description,
  } = req.body;

  if (
    !source_class_id ||
    !target_class_id ||
    !training_type ||
    !credit_type ||
    credit_value === undefined
  ) {
    const missingFields = [];
    if (!source_class_id) {
      missingFields.push("source_class_id");
    }
    if (!target_class_id) {
      missingFields.push("target_class_id");
    }
    if (!training_type) {
      missingFields.push("training_type");
    }
    if (!credit_type) {
      missingFields.push("credit_type");
    }
    if (credit_value === undefined) {
      missingFields.push("credit_value");
    }

    res.status(400).json({
      success: false,
      message: `Missing required fields: ${missingFields.join(", ")}`,
    });
    return;
  }

  try {
    const rule = await licenseRulesService.createLicenseCreditRule({
      source_class_id,
      target_class_id,
      training_type,
      credit_type,
      credit_value,
      min_months_held,
      description,
    });
    res.status(201).json({
      success: true,
      message: rm.license.creditRuleCreated(),
      data: rule,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("already exists")) {
      res.status(409).json({
        success: false,
        message: rm.error.license.duplicateCreditRule(),
      });
      return;
    }
    throw error;
  }
});

/**
 * PATCH /api/v1/fahrschule/license-rules/credit-rules/:id
 * Update a credit rule
 */
export const updateCreditRule = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { credit_type, credit_value, min_months_held, description, is_active } = req.body;

  try {
    const rule = await licenseRulesService.updateLicenseCreditRule(id, {
      credit_type,
      credit_value,
      min_months_held,
      description,
      is_active,
    });
    res.status(200).json({
      success: true,
      message: rm.license.creditRuleUpdated(),
      data: rule,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      res.status(404).json({
        success: false,
        message: rm.error.license.creditRuleNotFound(),
      });
      return;
    }
    throw error;
  }
});

/**
 * DELETE /api/v1/fahrschule/license-rules/credit-rules/:id
 * Delete a credit rule
 */
export const deleteCreditRule = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  try {
    await licenseRulesService.deleteLicenseCreditRule(id);
    res.status(200).json({
      success: true,
      message: rm.license.creditRuleDeleted(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      res.status(404).json({
        success: false,
        message: rm.error.license.creditRuleNotFound(),
      });
      return;
    }
    throw error;
  }
});

// ============================================================================
// Bulk Operations
// ============================================================================

/**
 * POST /api/v1/fahrschule/license-rules/import-defaults
 * Import default German driving license rules
 */
export const importDefaults = asyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const results = await licenseRulesService.importDefaultGermanRules();
  res.status(200).json({
    success: true,
    message: rm.license.defaultRulesImported(),
    data: results,
  });
});
