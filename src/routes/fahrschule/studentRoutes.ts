import express from "express";
import {
  registerStudent,
  updateStudent,
  deleteStudent,
  getStudents,
  getStudent,
  getStudentsInstructorsController,
} from "@/controllers/fahrschule/studentController.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
} from "@/middleware/account-auth-middleware.js";
import {
  createStudentValidatorMiddleware as validateCreateBody,
  editStudentValidatorMiddleware as validateUpdateBody,
} from "@/middleware/validators/fahrschule/studentValidationMiddleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";
import fileUpload from "express-fileupload";

const studentRoutes = express.Router();

// Enable file upload middleware
studentRoutes.use(fileUpload());

studentRoutes
  .route("/")
  .post(
    authenticateAccount,
    authorizeAccountPermissions("WRITE_USERS"),
    validateCreateBody,
    auditLogMiddleware("Student"),
    registerStudent
  )
  .delete(
    authenticateAccount,
    authorizeAccountPermissions("DELETE_USERS"),
    auditLogMiddleware("Student"),
    deleteStudent
  )
  .get(
    authenticateAccount,
    authorizeAccountPermissions("READ_USERS"),
    getStudents
  );

studentRoutes
  .route("/:id")
  .patch(
    authenticateAccount,
    authorizeAccountPermissions("WRITE_USERS"),
    validateUpdateBody,
    auditLogMiddleware("Student"),
    updateStudent
  )
  .get(
    authenticateAccount,
    authorizeAccountPermissions("READ_USERS"),
    getStudent
  );

studentRoutes.get(
  "/:id/instructors",
  authenticateAccount,
  authorizeAccountPermissions("READ_USERS"),
  getStudentsInstructorsController
);

export default studentRoutes;
