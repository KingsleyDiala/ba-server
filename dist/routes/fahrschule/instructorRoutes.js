import express from "express";
import { registerInstructor, updateInstructor, deleteInstructor, getInstructors, getInstructor, getAvailableVehicleController, getAvailabilityController, } from "../../controllers/fahrschule/instructorController.js";
import { protect } from "../../middleware/authMiddleware.js";
const instructorRoutes = express.Router();
instructorRoutes
    .route("/")
    .delete(protect, deleteInstructor)
    .get(protect, getInstructors)
    .post(protect, registerInstructor);
instructorRoutes.get("/availability/times/:id", getAvailabilityController);
instructorRoutes.get("/vehicles/availability/:id", protect, getAvailableVehicleController);
instructorRoutes
    .route("/:id")
    .get(protect, getInstructor)
    .patch(protect, updateInstructor);
export default instructorRoutes;
//# sourceMappingURL=instructorRoutes.js.map