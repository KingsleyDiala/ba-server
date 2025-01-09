import express from "express";
import { registerInstructor, updateInstructor, deleteInstructor, getInstructors, getInstructor, getAvailableVehicleController, } from "../../controllers/fahrschule/instructorController.js";
import { protect } from "../../middleware/authMiddleware.js";
const instructorRoutes = express.Router();
instructorRoutes
    .route("/")
    .delete(protect, deleteInstructor)
    .get(protect, getInstructors)
    .post(protect, registerInstructor);
instructorRoutes.get("/vehicles/availability/:id", getAvailableVehicleController);
instructorRoutes
    .route("/:id")
    .get(getInstructor)
    .patch(protect, updateInstructor);
export default instructorRoutes;
//# sourceMappingURL=instructorRoutes.js.map