import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getBulkRegenerationPreview,
  startBulkRegeneration,
  getBulkRegenerationStatus,
  cancelBulkRegeneration,
} from "@/services/db/fahrschule/bulk-regeneration-service.js";
import { getLanguageFromReq } from "@/utils/response-translation-helper.js";
import { translateSuccess, translateError } from "@/utils/translate.js";
import { BadRequestError } from "@/middleware/appError.js";

/**
 * @desc    Get bulk regeneration preview
 * @route   POST /api/v1/fahrschule/document-templates/:id/bulk-regeneration/preview
 * @access  Private (requires manage_documents permission)
 */
export const getBulkRegenerationPreviewController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { id: templateId } = req.params;
      const { includeSignedDocuments, includeUnsignedDocuments, studentIds, branchIds } = req.body;

      if (!branchIds || !Array.isArray(branchIds) || branchIds.length === 0) {
        throw new BadRequestError(translateError("common.branch_ids_required", language));
      }

      const preview = await getBulkRegenerationPreview({
        templateId,
        includeSignedDocuments: includeSignedDocuments ?? false,
        includeUnsignedDocuments: includeUnsignedDocuments ?? true,
        studentIds: studentIds || [],
        branchIds,
      });

      res.status(200).json({
        success: true,
        data: preview,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Start bulk regeneration job
 * @route   POST /api/v1/fahrschule/document-templates/:id/bulk-regeneration/start
 * @access  Private (requires manage_documents permission)
 */
export const startBulkRegenerationController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { id: templateId } = req.params;
      const { includeSignedDocuments, includeUnsignedDocuments, studentIds, branchIds } = req.body;
      const accountId = (req as any).account?.id;

      if (!branchIds || !Array.isArray(branchIds) || branchIds.length === 0) {
        throw new BadRequestError(translateError("common.branch_ids_required", language));
      }

      if (!accountId) {
        throw new BadRequestError(translateError("auth.unauthorized", language));
      }

      const result = await startBulkRegeneration({
        templateId,
        includeSignedDocuments: includeSignedDocuments ?? false,
        includeUnsignedDocuments: includeUnsignedDocuments ?? true,
        studentIds: studentIds || [],
        initiatedBy: accountId,
        branchIds,
      });

      res.status(201).json({
        success: true,
        message: translateSuccess("bulkRegeneration.started", language),
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Get bulk regeneration job status
 * @route   GET /api/v1/fahrschule/bulk-regeneration/:jobId/status
 * @access  Private (requires manage_documents permission)
 */
export const getBulkRegenerationStatusController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { jobId } = req.params;

      const status = await getBulkRegenerationStatus(jobId);

      res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Cancel bulk regeneration job
 * @route   POST /api/v1/fahrschule/bulk-regeneration/:jobId/cancel
 * @access  Private (requires manage_documents permission)
 */
export const cancelBulkRegenerationController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { jobId } = req.params;

      await cancelBulkRegeneration(jobId);

      res.status(200).json({
        success: true,
        message: translateSuccess("bulkRegeneration.cancelled", language),
      });
    } catch (error) {
      next(error);
    }
  }
);
