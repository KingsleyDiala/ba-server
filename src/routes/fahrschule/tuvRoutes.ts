import express from "express";
import {
  registerTuv,
  updateTuv,
  deleteTuv,
  getTuvs,
  getTuv,
} from "@/controllers/fahrschule/tuvController.js";
import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const tuvRoutes = express.Router();

tuvRoutes.post(
  "/",
  authenticateAccount,
  requirePermissions("UPDATE_VEHICLES"),
  auditLogMiddleware("Tuv"),
  registerTuv
);
tuvRoutes.get("/", authenticateAccount, requirePermissions("READ_VEHICLES"), getTuvs);
tuvRoutes.delete(
  "/",
  authenticateAccount,
  requirePermissions("UPDATE_VEHICLES"),
  auditLogMiddleware("Tuv"),
  deleteTuv
);
tuvRoutes
  .route("/tuv")
  .get(authenticateAccount, requirePermissions("READ_VEHICLES"), getTuv)
  .patch(
    authenticateAccount,
    requirePermissions("UPDATE_VEHICLES"),
    auditLogMiddleware("Tuv"),
    updateTuv
  );

export default tuvRoutes;
