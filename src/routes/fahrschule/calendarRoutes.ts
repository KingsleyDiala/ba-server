import express from "express";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import { getCalendarFormDependenciesController } from "@/controllers/fahrschule/calendarController.js";

const calendarRoutes = express.Router();

/**
 * @route GET /api/v1/calendar/form-dependencies
 * @desc Get calendar form dependencies (instructors, vehicles) filtered by user permissions
 * @access Private - Requires authentication
 */
calendarRoutes.get(
  "/form-dependencies",
  authenticateAccount,
  getCalendarFormDependenciesController
);

export default calendarRoutes;
