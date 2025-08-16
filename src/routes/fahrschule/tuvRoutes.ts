import express from "express";
import {
  registerTuv,
  updateTuv,
  deleteTuv,
  getTuvs,
  getTuv,
} from "@/controllers/fahrschule/tuvController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const tuvRoutes = express.Router();

tuvRoutes.post("/", authenticateAccount, auditLogMiddleware("Tuv"), registerTuv);
tuvRoutes.get("/", authenticateAccount, getTuvs);
tuvRoutes.post("/delete", authenticateAccount, auditLogMiddleware("Tuv"), deleteTuv);
tuvRoutes
  .route("/tuv")
  .get(authenticateAccount, getTuv)
  .patch(authenticateAccount, auditLogMiddleware("Tuv"), updateTuv);

export default tuvRoutes;
