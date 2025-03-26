import express from "express";
import { registerTuv, updateTuv, deleteTuv, getTuvs, getTuv, } from "../../controllers/fahrschule/tuvController.js";
import { protect } from "../../middleware/authMiddleware.js";
const tuvRoutes = express.Router();
tuvRoutes.post("/", protect, registerTuv);
tuvRoutes.get("/", protect, getTuvs);
tuvRoutes.post("/delete", protect, deleteTuv);
tuvRoutes
    .route("/tuv")
    .get(protect, getTuv)
    .patch(protect, updateTuv);
export default tuvRoutes;
//# sourceMappingURL=tuvRoutes.js.map