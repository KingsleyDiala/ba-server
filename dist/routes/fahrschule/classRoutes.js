import express from "express";
import { registerClass, updateClass, deleteClass, getClasses, getClass, } from "../../controllers/fahrschule/classController.js";
import { protect } from "../../middleware/account-auth-middleware.js";
import auditLogMiddleware from "../../middleware/auditLogMiddleware.js";
const classRoutes = express.Router();
classRoutes.post("/", protect, auditLogMiddleware("Class"), registerClass);
classRoutes.get("/", protect, getClasses);
classRoutes.delete("/", protect, auditLogMiddleware("Class"), deleteClass);
classRoutes
    .route("/:id")
    .get(protect, getClass)
    .patch(protect, auditLogMiddleware("Class"), updateClass);
export default classRoutes;
//# sourceMappingURL=classRoutes.js.map