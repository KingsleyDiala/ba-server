import express from "express";
import {
  registerCourse,
  updateCourse,
  deleteCourse,
  getCourses,
  getCourse,
  getLessonChapterController,
} from "@/controllers/fahrschule/courseController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import {
  createCourseValidatorMiddleware,
  updateCourseValidatorMiddleware,
  deleteCourseValidatorMiddleware,
} from "@/middleware/validators/fahrschule/courseValidationMiddleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const courseRoutes = express.Router();

const allowedCreateFields = [
  "name",
  "description",
  "start_date",
  "end_date",
  "max_participants",
  "overbooking",
  "students",
  "bookable_online",
  "classes",
  "branch_id",
];

const allowedUpdateFields = [
  ...allowedCreateFields,
  "lesson",
  "archived_at",
  "deleted_at",
  "status",
];

courseRoutes.post(
  "/",
  authenticateAccount,
  validateExactFields(allowedCreateFields),
  createCourseValidatorMiddleware,
  auditLogMiddleware("TrainingCourse"),
  registerCourse
);
courseRoutes.get("/chapters", authenticateAccount, getLessonChapterController);
courseRoutes.get("/", authenticateAccount, getCourses);
courseRoutes.delete(
  "/",
  authenticateAccount,
  validateExactFields(["ids"]),
  deleteCourseValidatorMiddleware,
  auditLogMiddleware("TrainingCourse"),
  deleteCourse
);
courseRoutes
  .route("/:id")
  .get(authenticateAccount, getCourse)
  .patch(
    authenticateAccount,
    validateExactFields(allowedUpdateFields),
    updateCourseValidatorMiddleware,
    auditLogMiddleware("TrainingCourse"),
    updateCourse
  );

export default courseRoutes;
