import express from "express";
import {
  getLessonTemplatesController,
  getLessonTemplateController,
  createLessonTemplateController,
  updateLessonTemplateController,
  deleteLessonTemplateController,
} from "@/controllers/fahrschule/lessonTemplateController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import {
  createLessonTemplateValidatorMiddleware,
  updateLessonTemplateValidatorMiddleware,
} from "@/middleware/validators/fahrschule/lessonTemplateValidationMiddleware.js";

const lessonTemplateRoutes = express.Router();

// Get all lesson templates
lessonTemplateRoutes.get("/", authenticateAccount, getLessonTemplatesController);

// Get single lesson template
lessonTemplateRoutes.get("/:id", authenticateAccount, getLessonTemplateController);

// Create lesson template
lessonTemplateRoutes.post(
  "/",
  authenticateAccount,
  createLessonTemplateValidatorMiddleware,
  createLessonTemplateController
);

// Update lesson template
lessonTemplateRoutes.patch(
  "/:id",
  authenticateAccount,
  updateLessonTemplateValidatorMiddleware,
  updateLessonTemplateController
);

// Delete lesson template
lessonTemplateRoutes.delete("/:id", authenticateAccount, deleteLessonTemplateController);

export default lessonTemplateRoutes;
