import express from "express";
import {
  registerPaymentMethod,
  updatePaymentMethod,
  deletePaymentMethod,
  getPaymentMethods,
  getPaymentMethod,
} from "@/controllers/fahrschule/paymentMethodController.js";
import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const studentPaymentMethodRoutes = express.Router();

studentPaymentMethodRoutes.post(
  "/",
  authenticateAccount,
  requirePermissions("MANAGE_PAYMENTS"),
  auditLogMiddleware("StudentPaymentMethod"),
  registerPaymentMethod
);
studentPaymentMethodRoutes.get(
  "/",
  authenticateAccount,
  requirePermissions("MANAGE_PAYMENTS"),
  getPaymentMethods
);
studentPaymentMethodRoutes.delete(
  "/",
  authenticateAccount,
  requirePermissions("MANAGE_PAYMENTS"),
  auditLogMiddleware("StudentPaymentMethod"),
  deletePaymentMethod
);
studentPaymentMethodRoutes
  .route("/:id")
  .get(authenticateAccount, requirePermissions("MANAGE_PAYMENTS"), getPaymentMethod)
  .patch(
    authenticateAccount,
    requirePermissions("MANAGE_PAYMENTS"),
    auditLogMiddleware("StudentPaymentMethod"),
    updatePaymentMethod
  );

export default studentPaymentMethodRoutes;
