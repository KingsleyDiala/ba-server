import express from "express";
import { registerStudent, updateStudent, deleteStudent, getStudents, getStudent, getStudentsInstructorsController, } from "../../controllers/fahrschule/studentController.js";
import { protect } from "../../middleware/authMiddleware.js";
import { createStudentValidatorMiddleware as validateCreateBody, editStudentValidatorMiddleware as validateUpdateBody, } from "../../middleware/validators/fahrschule/studentValidationMiddleware.js";
import auditLogMiddleware from "../../middleware/auditLogMiddleware.js";
import fileUpload from "express-fileupload";
const studentRoutes = express.Router();
// Enable file upload middleware
studentRoutes.use(fileUpload());
studentRoutes
    .route("/")
    .post(protect, validateCreateBody, auditLogMiddleware("Student"), registerStudent)
    .delete(protect, auditLogMiddleware("Student"), deleteStudent)
    .get(protect, getStudents);
studentRoutes
    .route("/:id")
    .patch(protect, validateUpdateBody, auditLogMiddleware("Student"), updateStudent)
    .get(protect, getStudent);
studentRoutes.get("/:id/instructors", protect, getStudentsInstructorsController);
export default studentRoutes;
//# sourceMappingURL=studentRoutes.js.map