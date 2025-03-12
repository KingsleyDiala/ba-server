import express from "express";
import { registerStudent, updateStudent, deleteStudent, getStudents, getStudent, getStudentsInstructorsController, } from "../../controllers/fahrschule/studentController.js";
import { protect } from "../../middleware/authMiddleware.js";
import validateExactFields from "../../middleware/validators/fahrschule/validateExactFields.js";
import { createStudentValidatorMiddleware as validateCreateBody, editStudentValidatorMiddleware as validateUpdateBody, } from "../../middleware/validators/fahrschule/studentValidationMiddleware.js";
const allowedFields = [
    "id",
    "first_name",
    "last_name",
    "gender",
    "birthday",
    "email",
    "telephone",
    "address",
    "city",
    "postcode",
    "salutation",
    "issue_type",
    "language",
    "citizenship",
    "visual_aid",
    "extra_personal_info",
    "extra_training_info",
    "eye_aid",
    "place_of_birth",
    "return_number",
    "test_center",
    "title",
    "country",
    "expiration_date",
    "price_list_id",
    "image_id",
    "branch_id",
    "tuvs",
    "payment_methods",
    "driving_instructors",
    "courses",
    "benefactors",
    "application_date",
    "classes",
    "middle_name",
    "registration_date",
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
studentRoutes.post("/", protect, validateExactFields(allowedFields), validateCreateBody, registerStudent);
studentRoutes.get("/", protect, getStudents);
studentRoutes.patch("/:id", protect, validateExactFields(allowedEditFields), validateUpdateBody, updateStudent);
studentRoutes.post("/delete", protect, deleteStudent);
studentRoutes.get("/:id/instructors", protect, getStudentsInstructorsController);
studentRoutes.get("/:id", protect, getStudent);
export default studentRoutes;
//# sourceMappingURL=studentRoutes.js.map