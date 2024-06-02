import express from "express";
import { registerStudent, updateStudent, deleteStudent, getStudents, getStudent, } from "../../controllers/fahrschule/studentController.js";
import { protect } from "../../middleware/authMiddleware.js";
const studentRoutes = express.Router();
studentRoutes.post("/", protect, registerStudent);
studentRoutes.get("/", protect, getStudents);
studentRoutes.patch('/:id', protect, updateStudent);
studentRoutes.post("/delete", protect, deleteStudent);
studentRoutes.get("/:id", protect, getStudent);
export default studentRoutes;
//# sourceMappingURL=studentRoutes.js.map