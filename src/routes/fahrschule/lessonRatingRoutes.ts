/**
 * Lesson Rating Routes
 * Routes for lesson ratings and feedback
 */

import express from "express";
import { authenticateAccount } from "../../middleware/account-auth-middleware.js";
import auditLogMiddleware from "../../middleware/auditLogMiddleware.js";
import {
  createRatingHandler,
  skipRatingHandler,
  getInstructorRatingSummaryHandler,
} from "../../controllers/fahrschule/lessonRatingController.js";

const lessonRatingRoutes = express.Router();

// Create a new rating
lessonRatingRoutes.post(
  "/",
  authenticateAccount,
  auditLogMiddleware("LessonRating"),
  createRatingHandler
);

// Skip a rating (Later button)
lessonRatingRoutes.post(
  "/skip",
  authenticateAccount,
  auditLogMiddleware("LessonRating"),
  skipRatingHandler
);

// Get instructor rating summary (aggregated only)
lessonRatingRoutes.get(
  "/instructors/:instructorId/summary",
  authenticateAccount,
  getInstructorRatingSummaryHandler
);

export default lessonRatingRoutes;
