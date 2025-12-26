import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getOverrides,
  getOverrideById,
  createOverride,
  updateOverride,
  deleteOverride,
} from "@/services/db/fahrschule/availabilityOverride.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import { AvailabilityOverrideType } from "@prisma/client";

/**
 * Get availability overrides for an instructor
 * @route GET /api/v1/fahrschule/instructors/:instructorId/availability-overrides
 * @access Private (Instructor only)
 */
const getAvailabilityOverrides: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { instructorId } = req.params;
    const { start_date, end_date } = req.query;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    if (!instructorId) {
      res.status(400).json({
        success: false,
        message: rm.error.general("instructor_id_required"),
      });
      return;
    }

    // Default to next 30 days if no dates provided
    const startDate = start_date ? new Date(start_date as string) : new Date();
    const endDate = end_date
      ? new Date(end_date as string)
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const overrides = await getOverrides(instructorId, startDate, endDate);

    res.status(200).json({
      success: true,
      data: overrides,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get a single availability override by ID
 * @route GET /api/v1/fahrschule/instructors/:instructorId/availability-overrides/:overrideId
 * @access Private (Instructor only)
 */
const getAvailabilityOverride: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { overrideId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    if (!overrideId) {
      res.status(400).json({
        success: false,
        message: rm.error.general("override_id_required"),
      });
      return;
    }

    const override = await getOverrideById(overrideId);

    if (!override) {
      res.status(404).json({
        success: false,
        message: rm.error.general("override_not_found"),
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: override,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Create a new availability override
 * @route POST /api/v1/fahrschule/instructors/:instructorId/availability-overrides
 * @access Private (Instructor only)
 */
const createAvailabilityOverride: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { instructorId } = req.params;
    const { date, type, from_time, till_time, reason } = req.body;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    if (!instructorId) {
      res.status(400).json({
        success: false,
        message: rm.error.general("instructor_id_required"),
      });
      return;
    }

    const override = await createOverride({
      instructor_id: instructorId,
      date: new Date(date),
      type: type as AvailabilityOverrideType,
      from_time,
      till_time,
      reason,
    });

    res.status(201).json({
      success: true,
      message: rm.general.dataSaved(),
      data: override,
    });
  } catch (error: any) {
    if (error.message?.includes("already exists") || error.message?.includes("overlapping")) {
      res.status(409).json({
        success: false,
        message: error.message,
      });
      return;
    }
    next(error);
  }
});

/**
 * Update an existing availability override
 * @route PATCH /api/v1/fahrschule/instructors/:instructorId/availability-overrides/:overrideId
 * @access Private (Instructor only)
 */
const patchAvailabilityOverride: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { overrideId } = req.params;
    const { date, type, from_time, till_time, reason } = req.body;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    if (!overrideId) {
      res.status(400).json({
        success: false,
        message: rm.error.general("override_id_required"),
      });
      return;
    }

    const override = await updateOverride(overrideId, {
      ...(date && { date: new Date(date) }),
      ...(type && { type: type as AvailabilityOverrideType }),
      ...(from_time !== undefined && { from_time }),
      ...(till_time !== undefined && { till_time }),
      ...(reason !== undefined && { reason }),
    });

    if (!override) {
      res.status(404).json({
        success: false,
        message: rm.error.general("override_not_found"),
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: rm.general.dataSaved(),
      data: override,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Delete an availability override
 * @route DELETE /api/v1/fahrschule/instructors/:instructorId/availability-overrides/:overrideId
 * @access Private (Instructor only)
 */
const deleteAvailabilityOverride: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { overrideId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    if (!overrideId) {
      res.status(400).json({
        success: false,
        message: rm.error.general("override_id_required"),
      });
      return;
    }

    const deleted = await deleteOverride(overrideId);

    if (!deleted) {
      res.status(404).json({
        success: false,
        message: rm.error.general("override_not_found"),
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: rm.general.dataDeleted(),
    });
  } catch (error) {
    next(error);
  }
});

export {
  getAvailabilityOverrides,
  getAvailabilityOverride,
  createAvailabilityOverride,
  patchAvailabilityOverride,
  deleteAvailabilityOverride,
};
