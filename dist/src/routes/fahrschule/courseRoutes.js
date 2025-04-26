import express from "express";
import { registerCourse, updateCourse, deleteCourse, getCourses, getCourse, getLessonChapterController, } from "../../controllers/fahrschule/courseController.js";
import { protect } from "../../middleware/authMiddleware.js";
import validateExactFields from "../../middleware/validators/fahrschule/validateExactFields.js";
import { createCourseValidatorMiddleware, updateCourseValidatorMiddleware, deleteCourseValidatorMiddleware, } from "../../middleware/validators/fahrschule/courseValidationMiddleware.js";
const courseRoutes = express.Router();
const allowedCreateFields = [
    "name",
    "description",
    "start_date",
    "end_date",
    "max_participants",
    "overbooking",
    "students",
    "bookable_online",
    "classes",
    "branch_id",
];
const allowedUpdateFields = [
    ...allowedCreateFields,
    "lesson",
    "archived_at",
    "deleted_at",
    "status",
];
courseRoutes.post("/", protect, validateExactFields(allowedCreateFields), createCourseValidatorMiddleware, registerCourse);
courseRoutes.get("/chapters", protect, getLessonChapterController);
courseRoutes.get("/", protect, getCourses);
courseRoutes.post("/delete", protect, validateExactFields(["ids"]), deleteCourseValidatorMiddleware, deleteCourse);
courseRoutes
    .route("/:id")
    .get(protect, getCourse)
    .patch(protect, validateExactFields(allowedUpdateFields), updateCourseValidatorMiddleware, updateCourse);
export default courseRoutes;
//# sourceMappingURL=courseRoutes.js.map