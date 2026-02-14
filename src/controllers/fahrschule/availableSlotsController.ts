import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAvailableSlotsForDate,
  getAvailableSlotsForRange,
} from "@/services/db/fahrschule/availableSlots.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import { addDays } from "date-fns";

/**
 * Get available slots for a specific date
 * @route GET /api/v1/fahrschule/instructors/:instructorId/available-slots
 * @query date - Specific date (YYYY-MM-DD)
 * @query start_date - Start of date range (YYYY-MM-DD)
 * @query end_date - End of date range (YYYY-MM-DD)
 * @access Private
 */
const getAvailableSlots: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { instructorId } = req.params;
    const { date, start_date, end_date } = req.query;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    if (!instructorId) {
      res.status(400).json({
        success: false,
        message: rm.error.general("instructor_id_required"),
      });
      return;
    }

    // If specific date is provided, return slots for that date
    if (date) {
      const targetDate = new Date(date as string);
      const slots = await getAvailableSlotsForDate(instructorId, targetDate);

      res.status(200).json({
        success: true,
        data: {
          date: date,
          slots,
        },
      });
      return;
    }

    // If date range is provided, return slots for the range
    const startDate = start_date ? new Date(start_date as string) : new Date();
    const endDate = end_date ? new Date(end_date as string) : addDays(new Date(), 14); // Default to 2 weeks

    const { days, settings } = await getAvailableSlotsForRange(instructorId, startDate, endDate);

    res.status(200).json({
      success: true,
      instructor_id: instructorId,
      data: days,
      settings,
    });
  } catch (error) {
    next(error);
  }
});

export { getAvailableSlots };
