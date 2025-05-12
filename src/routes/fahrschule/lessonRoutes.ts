import express from "express";
import {
  getLessonsController,
  getLessonController,
  registerLesson,
  updateLessonController,
  deleteLessonController,
} from "../../controllers/fahrschule/lessonController.js";
import { protect } from "../../middleware/authMiddleware.js";
import validateExactFields from "../../middleware/validators/fahrschule/validateExactFields.js";
import auditLogMiddleware from "../../../src/middleware/auditLogMiddleware.js";
import {
  createLessonValidatorMiddleware,
  deleteLessonValidatorMiddleware,
  editLessonValidatorMiddleware,
} from "../../../src/middleware/validators/fahrschule/lessonValidationMiddleware.js";

const lessonRoutes = express.Router();

const allowedCreateFields = [
  "training_course_id",
  "chapter_id",
  "description",
  "start",
  "end",
  "instructor_id",
  "students_id",
  "status",
];

const allowedUpdateFields = [
  ...allowedCreateFields,
  "archived_at",
  "deleted_at",
];

lessonRoutes.post(
  "/",
  protect,
  validateExactFields(allowedCreateFields),
  createLessonValidatorMiddleware,
  auditLogMiddleware("Lesson"),
  registerLesson
);
lessonRoutes.get("/", protect, getLessonsController);
lessonRoutes.delete(
  "/",
  protect,
  validateExactFields(["ids"]),
  deleteLessonValidatorMiddleware,
  auditLogMiddleware("Lesson"),
  deleteLessonController
);
lessonRoutes
  .route("/:id")
  .get(protect, getLessonController)
  .patch(
    protect,
    validateExactFields(allowedUpdateFields),
    editLessonValidatorMiddleware,
    auditLogMiddleware("Lesson"),
    updateLessonController
  );

export default lessonRoutes;
