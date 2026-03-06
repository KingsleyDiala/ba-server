import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllBusinessesService,
  getBusinessService,
  getCurrentBusinessService,
  createBusinessService,
  updateBusinessService,
  deleteBusinessesService,
  archiveBusinessService,
  getBusinessStatsService,
  CreateBusinessInput,
  UpdateBusinessInput,
  BusinessListParams,
} from "@/services/db/standalone/businessService.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import { BusinessStatus } from "@prisma/client";

/**
 * Get all businesses with optional filtering
 */
export const getBusinessesController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { search, status, limit, offset } = req.query;

    const params: BusinessListParams = {
      search: search as string | undefined,
      status: status as BusinessStatus | undefined,
      limit: limit ? parseInt(limit as string, 10) : undefined,
      offset: offset ? parseInt(offset as string, 10) : undefined,
    };

    const result = await getAllBusinessesService(params, language);

    res.status(200).json({
      success: true,
      data: result.data,
      total: result.total,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get the current (first active) business — single-tenant shortcut
 */
export const getCurrentBusinessController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const business = await getCurrentBusinessService(language);

    res.status(200).json({
      success: true,
      data: business,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get a single business by ID
 */
export const getBusinessController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;

    const business = await getBusinessService(id, language);

    res.status(200).json({
      success: true,
      data: business,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Create a new business
 */
export const createBusinessController: RequestHandler<{}, {}, CreateBusinessInput> = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      const business = await createBusinessService(req.body, language);

      res.status(201).json({
        success: true,
        message: rm.general.dataSaved(),
        data: business,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Update the current (single-tenant) business
 */
export const updateCurrentBusinessController: RequestHandler<{}, {}, UpdateBusinessInput> =
  asyncHandler(async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const business = await getCurrentBusinessService(language);

      const updated = await updateBusinessService(business.id, req.body, language);

      res.status(200).json({
        success: true,
        message: rm.general.dataSaved(),
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  });

/**
 * Update a business
 */
export const updateBusinessController: RequestHandler<{ id: string }, {}, UpdateBusinessInput> =
  asyncHandler(async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const { id } = req.params;

      const business = await updateBusinessService(id, req.body, language);

      res.status(200).json({
        success: true,
        message: rm.general.dataSaved(),
        data: business,
      });
    } catch (error) {
      next(error);
    }
  });

/**
 * Delete businesses (soft delete)
 */
export const deleteBusinessesController: RequestHandler<{}, {}, { ids: string[] }> = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const { ids } = req.body;

      const result = await deleteBusinessesService(ids, language);

      res.status(200).json({
        success: true,
        message: rm.general.recordsDeleted(),
        deleted: result.count,
        records: ids,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Archive a business
 */
export const archiveBusinessController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { id } = req.params;

    const business = await archiveBusinessService(id, language);

    res.status(200).json({
      success: true,
      message: rm.general.dataSaved(),
      data: business,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get business statistics
 */
export const getBusinessStatsController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { id } = req.params;

    const stats = await getBusinessStatsService(id, language);

    res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (error) {
    next(error);
  }
});
