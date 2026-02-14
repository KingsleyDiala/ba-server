import { Request, Response } from "express";
import expressAsyncHandler from "express-async-handler";
import { getCalendarFormDependencies } from "@/services/db/fahrschule/calendar.js";
import { UnauthorizedError } from "@/middleware/appError.js";

/**
 * Get calendar form dependencies.
 *
 * Returns instructor and vehicle data filtered by user permissions,
 * plus permission flags so the frontend knows what to display.
 *
 * @route GET /api/v1/calendar/form-dependencies
 * @access Private - Requires authentication
 */
export const getCalendarFormDependenciesController = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const account = req.account;

    if (!account) {
      throw new UnauthorizedError("Account not found in request");
    }

    const data = await getCalendarFormDependencies(account.id);

    res.json({
      success: true,
      data,
    });
  }
);
