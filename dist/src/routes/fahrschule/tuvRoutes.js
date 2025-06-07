import express from "express";
import { registerTuv, updateTuv, deleteTuv, getTuvs, getTuv, } from "../../controllers/fahrschule/tuvController.js";
import { protect } from "../../middleware/authMiddleware.js";
import auditLogMiddleware from "../../../src/middleware/auditLogMiddleware.js";
const tuvRoutes = express.Router();
tuvRoutes.post("/", protect, auditLogMiddleware("Tuv"), registerTuv);
tuvRoutes.get("/", protect, getTuvs);
tuvRoutes.post("/delete", protect, auditLogMiddleware("Tuv"), deleteTuv);
tuvRoutes
    .route("/tuv")
    .get(protect, getTuv)
    .patch(protect, auditLogMiddleware("Tuv"), updateTuv);
export default tuvRoutes;
//# sourceMappingURL=tuvRoutes.js.map