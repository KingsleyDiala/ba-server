import express from "express";
import {
  getLessonsController,
  getLessonController,
  registerLesson,
  updateLessonController,
  deleteLessonController,
  getInstructorTheoryLessonsController,
} from "@/controllers/fahrschule/lessonController.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
} from "@/middleware/account-auth-middleware.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";
import {
  createLessonValidatorMiddleware,
  deleteLessonValidatorMiddleware,
  editLessonValidatorMiddleware,
} from "@/middleware/validators/fahrschule/lessonValidationMiddleware.js";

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

const allowedUpdateFields = [...allowedCreateFields, "archived_at", "deleted_at"];

lessonRoutes.post(
  "/",
  authenticateAccount,
  authorizeAccountPermissions("BOOK_LESSONS", "TEACH_LESSONS"),
  validateExactFields(allowedCreateFields),
  createLessonValidatorMiddleware,
  auditLogMiddleware("Lesson"),
  registerLesson
);
lessonRoutes.get(
  "/",
  authenticateAccount,
  authorizeAccountPermissions("READ_USERS", "TEACH_LESSONS", "BOOK_LESSONS"),
  getLessonsController
);
lessonRoutes.delete(
  "/",
  authenticateAccount,
  authorizeAccountPermissions("TEACH_LESSONS", "DELETE_USERS"),
  validateExactFields(["ids"]),
  deleteLessonValidatorMiddleware,
  auditLogMiddleware("Lesson"),
  deleteLessonController
);

// Instructor theory lessons — must be BEFORE /:id to avoid /:id catching "instructor-theory"
lessonRoutes.get(
  "/instructor-theory/:instructorId",
  authenticateAccount,
  authorizeAccountPermissions("TEACH_LESSONS"),
  getInstructorTheoryLessonsController
);

lessonRoutes
  .route("/:id")
  .get(
    authenticateAccount,
    authorizeAccountPermissions("READ_USERS", "TEACH_LESSONS", "BOOK_LESSONS"),
    getLessonController
  )
  .patch(
    authenticateAccount,
    authorizeAccountPermissions("TEACH_LESSONS", "UPDATE_STUDENTS"),
    validateExactFields(allowedUpdateFields),
    editLessonValidatorMiddleware,
    auditLogMiddleware("Lesson"),
    updateLessonController
  );

export default lessonRoutes;
