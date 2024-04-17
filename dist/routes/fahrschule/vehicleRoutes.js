import express from "express";
import { registerVehicle, updateVehicle, deleteVehicle, getVehicles, getVehicle, } from "../../controllers/fahrschule/vehicleController.js";
import { protect } from "../../middleware/authMiddleware.js";
const vehicleRoutes = express.Router();
vehicleRoutes.post("/", protect, registerVehicle);
vehicleRoutes.get("/", protect, getVehicles);
vehicleRoutes.post("/delete", protect, deleteVehicle);
vehicleRoutes
    .route("/:id")
    .get(protect, getVehicle)
    .patch(protect, updateVehicle);
export default vehicleRoutes;
//# sourceMappingURL=vehicleRoutes.js.map