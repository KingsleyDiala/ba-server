import express from "express";
import {
  registerClass,
  updateClass,
  deleteClass,
  getClasses,
  getClass,
} from "@/controllers/fahrschule/classController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const classRoutes = express.Router();

classRoutes.post("/", authenticateAccount, auditLogMiddleware("Class"), registerClass);
classRoutes.get("/", authenticateAccount, getClasses);
classRoutes.delete("/", authenticateAccount, auditLogMiddleware("Class"), deleteClass);
classRoutes
  .route("/:id")
  .get(authenticateAccount, getClass)
  .patch(authenticateAccount, auditLogMiddleware("Class"), updateClass);

export default classRoutes;
