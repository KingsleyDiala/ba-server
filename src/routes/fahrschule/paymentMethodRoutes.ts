import express from "express";
import {
  registerPaymentMethod,
  updatePaymentMethod,
  deletePaymentMethod,
  getPaymentMethods,
  getPaymentMethod,
} from "@/controllers/fahrschule/paymentMethodController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const studentPaymentMethodRoutes = express.Router();

studentPaymentMethodRoutes.post(
  "/",
  authenticateAccount,
  auditLogMiddleware("StudentPaymentMethod"),
  registerPaymentMethod
);
studentPaymentMethodRoutes.get("/", authenticateAccount, getPaymentMethods);
studentPaymentMethodRoutes.delete(
  "/",
  authenticateAccount,
  auditLogMiddleware("StudentPaymentMethod"),
  deletePaymentMethod
);
studentPaymentMethodRoutes
  .route("/:id")
  .get(authenticateAccount, getPaymentMethod)
  .patch(authenticateAccount, auditLogMiddleware("StudentPaymentMethod"), updatePaymentMethod);

export default studentPaymentMethodRoutes;
