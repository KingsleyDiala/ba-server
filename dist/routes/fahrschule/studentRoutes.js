import express from "express";
import { registerStudent, updateStudent, deleteStudent, getStudents, getStudent, } from "../../controllers/fahrschule/studentController.js";
import { protect } from "../../middleware/authMiddleware.js";
const studentRoutes = express.Router();
studentRoutes.post("/", protect, registerStudent);
studentRoutes.get("/", protect, getStudents);
studentRoutes
    .route("/student")
    .delete(protect, deleteStudent)
    .get(protect, getStudent)
    .patch(protect, updateStudent);
export default studentRoutes;
//# sourceMappingURL=studentRoutes.js.map