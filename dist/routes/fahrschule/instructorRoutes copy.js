import express from "express";
import { registerInstructor, updateInstructor, deleteInstructor, getInstructors, getInstructor, } from "../../controllers/fahrschule/instructorController.js";
import { protect } from "../../middleware/authMiddleware.js";
const instructorRoutes = express.Router();
instructorRoutes
    .route("/")
    .delete(protect, deleteInstructor)
    .get(protect, getInstructors)
    .post(protect, registerInstructor);
instructorRoutes
    .route("/instructor")
    .get(protect, getInstructor)
    .patch(protect, updateInstructor);
export default instructorRoutes;
//# sourceMappingURL=instructorRoutes%20copy.js.map