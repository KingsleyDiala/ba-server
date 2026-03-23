/**
 * ADK Routes (Ausbildungsdiagrammkarte)
 *
 * Routes for the digital training diagram card feature.
 */

import express from "express";
import {
  getCurriculum,
  getTopic,
  createTopic,
  updateTopic,
  deleteTopic,
  createRatings,
  getAppointmentRatings,
  updateRating,
  deleteRating,
  getStudentProgress,
  getStudentGrundfahraufgaben,
  getSettings,
  getStudentPdf,
} from "@/controllers/fahrschule/adkController.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
  requireEntityOwnerOrPermission,
} from "@/middleware/account-auth-middleware.js";
import { validateBody, validateParams } from "@/middleware/validators/zod-validation.js";
import {
  createTopicBodySchema,
  updateTopicBodySchema,
  topicIdParamsSchema,
  createRatingsBodySchema,
  updateRatingBodySchema,
  appointmentIdParamsSchema,
  ratingIdParamsSchema,
} from "@/middleware/validators/fahrschule/adk-validation-middleware.js";

const adkRoutes = express.Router();

// ── Settings ──
adkRoutes.get("/settings", authenticateAccount, getSettings);

// ── Curriculum ──
adkRoutes.get("/curriculum", authenticateAccount, getCurriculum);
adkRoutes.get(
  "/curriculum/:topicId",
  authenticateAccount,
  validateParams(topicIdParamsSchema),
  getTopic
);
adkRoutes.post(
  "/curriculum",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_SYSTEM"),
  validateBody(createTopicBodySchema),
  createTopic
);
adkRoutes.patch(
  "/curriculum/:topicId",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_SYSTEM"),
  validateParams(topicIdParamsSchema),
  validateBody(updateTopicBodySchema),
  updateTopic
);
adkRoutes.delete(
  "/curriculum/:topicId",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_SYSTEM"),
  validateParams(topicIdParamsSchema),
  deleteTopic
);

// ── Ratings ──
adkRoutes.post(
  "/appointments/:appointmentId/ratings",
  authenticateAccount,
  authorizeAccountPermissions("TEACH_LESSONS"),
  validateParams(appointmentIdParamsSchema),
  validateBody(createRatingsBodySchema),
  createRatings
);
adkRoutes.get(
  "/appointments/:appointmentId/ratings",
  authenticateAccount,
  validateParams(appointmentIdParamsSchema),
  getAppointmentRatings
);
adkRoutes.patch(
  "/ratings/:ratingId",
  authenticateAccount,
  authorizeAccountPermissions("TEACH_LESSONS"),
  validateParams(ratingIdParamsSchema),
  validateBody(updateRatingBodySchema),
  updateRating
);
adkRoutes.delete(
  "/ratings/:ratingId",
  authenticateAccount,
  authorizeAccountPermissions("TEACH_LESSONS"),
  validateParams(ratingIdParamsSchema),
  deleteRating
);

// ── Student Progress ──
adkRoutes.get(
  "/students/:studentId/progress",
  authenticateAccount,
  requireEntityOwnerOrPermission("studentId", "READ_STUDENTS"),
  getStudentProgress
);
adkRoutes.get(
  "/students/:studentId/grundfahraufgaben",
  authenticateAccount,
  requireEntityOwnerOrPermission("studentId", "READ_STUDENTS"),
  getStudentGrundfahraufgaben
);

// ── PDF ──
adkRoutes.get(
  "/students/:studentId/pdf",
  authenticateAccount,
  requireEntityOwnerOrPermission("studentId", "READ_STUDENTS"),
  getStudentPdf
);

export default adkRoutes;
