import express from "express";
import {
  registerBenefactor,
  updateBenefactor,
  deleteBenefactor,
  getBenefactors,
  getBenefactor,
} from "@/controllers/fahrschule/benefactorController.js";
import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";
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
  "branch_ids",
  "payment_method_ids",
  "students",
  "company_registration",
  "contact_person",
  "vat_number",
  "send_monthly_statements",
  "statement_email",
];

const updateFields = [...createFields, "archived_at", "status", "credit_limit"];

benefactorRoutes.post(
  "/",
  authenticateAccount,
  requirePermissions("READ_STUDENTS"),
  validateExactFields(createFields),
  createBenefactorValidatorMiddleware,
  auditLogMiddleware("Benefactor"),
  registerBenefactor
);
benefactorRoutes.get("/", authenticateAccount, requirePermissions("READ_STUDENTS"), getBenefactors);
benefactorRoutes.delete(
  "/",
  authenticateAccount,
  requirePermissions("DELETE_STUDENTS"),
  validateExactFields(["ids"]),
  deleteBenefactorValidatorMiddleware,
  auditLogMiddleware("Benefactor"),
  deleteBenefactor
);
benefactorRoutes
  .route("/:id")
  .get(authenticateAccount, requirePermissions("READ_STUDENTS"), getBenefactor)
  .patch(
    authenticateAccount,
    requirePermissions("UPDATE_STUDENTS"),
    validateExactFields(updateFields),
    updateBenefactorValidatorMiddleware,
    auditLogMiddleware("Benefactor"),
    updateBenefactor
  );

export default benefactorRoutes;
