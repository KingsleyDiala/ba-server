import express from "express";
import {
  registerStudent,
  updateStudent,
  deleteStudent,
  getStudents,
  getStudent,
  getStudentsInstructorsController,
} from "../../controllers/fahrschule/studentController.js";
import { protect } from "../../middleware/authMiddleware.js";
import validateExactFields from "../../middleware/validators/fahrschule/validateExactFields.js";
import {
  createStudentValidatorMiddleware as validateCreateBody,
  editStudentValidatorMiddleware as validateUpdateBody,
} from "../../middleware/validators/fahrschule/studentValidationMiddleware.js";
import { StudentCreateInput } from "src/services/db/fahrschule/students.js";
import auditLogMiddleware from "../../../src/middleware/auditLogMiddleware.js";
import fileUpload from "express-fileupload";

const allowedFields: (keyof StudentCreateInput)[] = [
  "id",
  "first_name",
  "last_name",
  "middle_name",
  "gender",
  "birthday",
  "email",
  "telephone",
  "address",
  "city",
  "postcode",
  "registered_at",
  "salutation",
  "issue_type",
  "language",
  "citizenship",
  "visual_aid",
  "deleted_at",
  "application_date",
  "archived_at",
  "extra_personal_info",
  "extra_training_info",
  "place_of_birth",
  "return_number",
  "test_center",
  "title",
  "balance",
  "paid",
  "country",
  "expiration_date",
  "total",
  "registration_date",
  "status",
  "branch_id",
  "image_id",
  "price_list_id",
  "benefactors",
  "classes",
  "instructors",
  "payment_methods",
  "courses",
  "new_image",
  "tuvs",
];

const allowedEditFields = [
  ...allowedFields,
  "deleted_at",
  "tests",
  "trainings",
  "appointments",
  "tickets",
  "orders",
  "archived_at",
  "status",
];

const studentRoutes = express.Router();

// Enable file upload middleware
studentRoutes.use(fileUpload());

studentRoutes
  .route("/")
  .post(
    protect,
    validateExactFields(allowedFields),
    validateCreateBody,
    auditLogMiddleware("Student"),
    registerStudent
  )
  .delete(protect, auditLogMiddleware("Student"), deleteStudent)
  .get(protect, getStudents);

studentRoutes
  .route("/:id")
  .patch(
    protect,
    validateExactFields(allowedEditFields),
    validateUpdateBody,
    auditLogMiddleware("Student"),
    updateStudent
  )
  .get(protect, getStudent);

studentRoutes.get(
  "/:id/instructors",
  protect,
  getStudentsInstructorsController
);

export default studentRoutes;
