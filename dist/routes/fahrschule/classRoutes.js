import express from "express";
import { registerClass, updateClass, deleteClass, getClasses, getClass, } from "../../controllers/fahrschule/classController.js";
import { protect } from "../../middleware/authMiddleware.js";
const classRoutes = express.Router();
classRoutes.post("/", protect, registerClass);
classRoutes.get("/", protect, getClasses);
classRoutes.post("/delete", protect, deleteClass);
classRoutes
    .route("/class")
    .get(protect, getClass)
    .patch(protect, updateClass);
export default classRoutes;
//# sourceMappingURL=classRoutes.js.map