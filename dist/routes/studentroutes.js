import express from "express";
import { registerStudent, updateStudent, deleteStudent, getStudents, getStudent, } from "../controllers/studentController.js";
import { protect } from "../middleware/authMiddleware.js";
const studentRoutes = express.Router();
studentRoutes.post("/", protect, registerStudent);
studentRoutes.get('/', protect, getStudents);
studentRoutes.route("/student").delete(protect, deleteStudent);
studentRoutes.patch("/student", protect, updateStudent);
studentRoutes.get('/student', protect, getStudent);
export default studentRoutes;
//# sourceMappingURL=studentRoutes.js.map