import express from "express";
import { registerCourse, updateCourse, deleteCourse, getCourses, getCourse, getLessonChapterController, } from "../../controllers/fahrschule/courseController.js";
import { protect } from "../../middleware/account-auth-middleware.js";
import validateExactFields from "../../middleware/validators/fahrschule/validateExactFields.js";
import { createCourseValidatorMiddleware, updateCourseValidatorMiddleware, deleteCourseValidatorMiddleware, } from "../../middleware/validators/fahrschule/courseValidationMiddleware.js";
import auditLogMiddleware from "../../middleware/auditLogMiddleware.js";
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
courseRoutes.post("/", protect, validateExactFields(allowedCreateFields), createCourseValidatorMiddleware, auditLogMiddleware("TrainingCourse"), registerCourse);
courseRoutes.get("/chapters", protect, getLessonChapterController);
courseRoutes.get("/", protect, getCourses);
courseRoutes.delete("/", protect, validateExactFields(["ids"]), deleteCourseValidatorMiddleware, auditLogMiddleware("TrainingCourse"), deleteCourse);
courseRoutes
    .route("/:id")
    .get(protect, getCourse)
    .patch(protect, validateExactFields(allowedUpdateFields), updateCourseValidatorMiddleware, auditLogMiddleware("TrainingCourse"), updateCourse);
export default courseRoutes;
//# sourceMappingURL=courseRoutes.js.map