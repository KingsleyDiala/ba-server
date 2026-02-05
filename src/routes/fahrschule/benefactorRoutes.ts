import express from "express";
import {
  registerBenefactor,
  updateBenefactor,
  deleteBenefactor,
  getBenefactors,
  getBenefactor,
} from "@/controllers/fahrschule/benefactorController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import validateExactFields from "@/middleware/validators/fahrschule/validateExactFields.js";
import {
  createBenefactorValidatorMiddleware,
  updateBenefactorValidatorMiddleware,
  deleteBenefactorValidatorMiddleware,
} from "@/middleware/validators/fahrschule/benefactorValidationMiddleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const benefactorRoutes = express.Router();

const createFields = [
  "name",
  "address",
  "additional_address",
  "city",
  "postcode",
  "telephone",
  "telephone_office",
  "email",
  "info",
  "branch_id",
  "payment_method_id",
  "students",
];

const updateFields = [
  ...createFields,
  "archived_at",
  "deleted_at",
  "students",
  "status",
  "credit_limit",
];

benefactorRoutes.post(
  "/",
  validateExactFields(createFields),
  createBenefactorValidatorMiddleware,
  authenticateAccount,
  auditLogMiddleware("Benefactor"),
  registerBenefactor
);
benefactorRoutes.get("/", authenticateAccount, getBenefactors);
benefactorRoutes.delete(
  "/",
  authenticateAccount,
  deleteBenefactorValidatorMiddleware,
  auditLogMiddleware("Benefactor"),
  deleteBenefactor
);
benefactorRoutes
  .route("/:id")
  .get(authenticateAccount, getBenefactor)
  .patch(
    authenticateAccount,
    validateExactFields(updateFields),
    updateBenefactorValidatorMiddleware,
    auditLogMiddleware("Benefactor"),
    updateBenefactor
  );

export default benefactorRoutes;
