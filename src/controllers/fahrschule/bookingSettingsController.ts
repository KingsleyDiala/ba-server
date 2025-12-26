import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getOrCreateSettings,
  updateSettings,
} from "@/services/db/fahrschule/instructorBookingSettings.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

/**
 * Get booking settings for the authenticated instructor
 * @route GET /api/v1/fahrschule/instructors/:instructorId/booking-settings
 * @access Private (Instructor only)
 */
const getBookingSettings: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { instructorId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    if (!instructorId) {
      res.status(400).json({
        success: false,
        message: rm.error.general("instructor_id_required"),
      });
      return;
    }

    const settings = await getOrCreateSettings(instructorId);

    res.status(200).json({
      success: true,
      data: settings,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Update booking settings for the authenticated instructor
 * @route PATCH /api/v1/fahrschule/instructors/:instructorId/booking-settings
 * @access Private (Instructor only)
 */
const patchBookingSettings: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { instructorId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    if (!instructorId) {
      res.status(400).json({
        success: false,
        message: rm.error.general("instructor_id_required"),
      });
      return;
    }

    const { auto_approve, request_expiry_hours, booking_window_days, min_notice_hours } = req.body;

    const updatedSettings = await updateSettings(instructorId, {
      auto_approve,
      request_expiry_hours,
      booking_window_days,
      min_notice_hours,
    });

    res.status(200).json({
      success: true,
      message: rm.general.dataSaved(),
      data: updatedSettings,
    });
  } catch (error) {
    next(error);
  }
});

export { getBookingSettings, patchBookingSettings };
