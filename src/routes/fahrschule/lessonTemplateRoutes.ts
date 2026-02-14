import express from "express";
import {
  getLessonTemplatesController,
  getLessonTemplateController,
  createLessonTemplateController,
  updateLessonTemplateController,
  deleteLessonTemplateController,
} from "@/controllers/fahrschule/lessonTemplateController.js";
import { authenticateAccount, requireRoles } from "@/middleware/account-auth-middleware.js";
import {
  createLessonTemplateValidatorMiddleware,
  updateLessonTemplateValidatorMiddleware,
} from "@/middleware/validators/fahrschule/lessonTemplateValidationMiddleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const lessonTemplateRoutes = express.Router();

// Roles that can manage lesson templates (create/update/delete)
const canManageTemplates = requireRoles(["ADMIN", "SUPER_ADMIN", "MANAGER"]);

// Get all lesson templates - accessible to all authenticated users
lessonTemplateRoutes.get("/", authenticateAccount, getLessonTemplatesController);

// Get single lesson template - accessible to all authenticated users
lessonTemplateRoutes.get("/:id", authenticateAccount, getLessonTemplateController);

// Create lesson template - admin, superadmin, manager only
lessonTemplateRoutes.post(
  "/",
  authenticateAccount,
  canManageTemplates,
  auditLogMiddleware("LessonTemplate"),
  createLessonTemplateValidatorMiddleware,
  createLessonTemplateController
);

// Update lesson template - admin, superadmin, manager only
lessonTemplateRoutes.patch(
  "/:id",
  authenticateAccount,
  canManageTemplates,
  auditLogMiddleware("LessonTemplate"),
  updateLessonTemplateValidatorMiddleware,
  updateLessonTemplateController
);

// Delete lesson template - admin, superadmin, manager only
lessonTemplateRoutes.delete(
  "/:id",
  authenticateAccount,
  canManageTemplates,
  auditLogMiddleware("LessonTemplate"),
  deleteLessonTemplateController
);

export default lessonTemplateRoutes;
