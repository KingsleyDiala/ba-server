import express from "express";
import { registerCourse, updateCourse, deleteCourse, getCourses, getCourse, } from "../../controllers/fahrschule/courseController.js";
import { protect } from "../../middleware/authMiddleware.js";
const courseRoutes = express.Router();
courseRoutes.post("/", protect, registerCourse);
courseRoutes.get("/", protect, getCourses);
courseRoutes.post("/delete", protect, deleteCourse);
courseRoutes.route("/:id").get(protect, getCourse).patch(protect, updateCourse);
export default courseRoutes;
//# sourceMappingURL=courseRoutes.js.map