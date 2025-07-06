import expressAsyncHandler from "express-async-handler";
import { ValidationChain, validationResult } from "express-validator";
import { validationSchemas } from "../../../services/utils/validationSchema.js";
import { CreditTransactionType } from "@prisma/client";

const creditTransactionValidationFields: ValidationChain[] = [
  validationSchemas.optionalString("student_id"),
  validationSchemas.optionalString("benefactor_id"),
  validationSchemas.decimalField("amount", true),
  validationSchemas.enumField("type", Object.values(CreditTransactionType)),
  validationSchemas.requiredString("description", 500),
  validationSchemas.optionalString("appointment_id"),
  validationSchemas.requiredString("payment_method_id"),
  validationSchemas.optionalString("invoice_id"),
  validationSchemas.booleanField("email_invoice"),
  validationSchemas.isoDate("date"),
];

const updateCreditTransactionValidationFields: ValidationChain[] = [
  ...creditTransactionValidationFields.map(validationSchemas.makeOptional),
  validationSchemas.isoDate("deleted_at").optional(),
  validationSchemas.isoDate("archived_at").optional(),
];

const deleteCreditTransactionValidationFields: ValidationChain[] = [
  validationSchemas.arrayOfStrings("ids"),
];

const validateRequest = (fields: ValidationChain[]) =>
  expressAsyncHandler(async (req, res, next) => {
    await Promise.all(fields.map((field) => field.run(req)));

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }
    next();
  });

const createCreditTransactionValidatorMiddleware = validateRequest(
  creditTransactionValidationFields
);
const updateCreditTransactionValidatorMiddleware = validateRequest(
  updateCreditTransactionValidationFields
);
const deleteCreditTransactionValidatorMiddleware = validateRequest(
  deleteCreditTransactionValidationFields
);

export {
  createCreditTransactionValidatorMiddleware,
  updateCreditTransactionValidatorMiddleware,
  deleteCreditTransactionValidatorMiddleware,
};
