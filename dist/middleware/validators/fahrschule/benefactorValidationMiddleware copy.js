import expressAsyncHandler from "express-async-handler";
import { validationResult } from "express-validator";
import { validationSchemas } from "../../../services/utils/validationSchema.js";
const benefactorValidationFields = [
    validationSchemas.requiredString("name", 50),
    validationSchemas.requiredEmail("email"),
    validationSchemas.requiredString("telephone", 20),
    validationSchemas.optionalString("telephone_office", 20),
    validationSchemas.requiredString("payment_method_id"),
    validationSchemas.requiredString("branch_id"),
    validationSchemas.requiredString("address", 80),
    validationSchemas.optionalString("additional_address", 80),
    validationSchemas.requiredString("city", 30),
    validationSchemas.requiredString("postcode", 7),
    validationSchemas.optionalString("info", 500),
    validationSchemas.arrayOfStrings("students"),
];
const updateBenefactorValidationFields = [
    ...benefactorValidationFields.map(validationSchemas.makeOptional),
    ...[
        validationSchemas.isoDate("deleted_at"),
        validationSchemas.isoDate("archived_at", false),
        validationSchemas.optionalString("status", 15),
    ].map(validationSchemas.makeOptional),
];
const deleteBenefactorValidationFields = [
    validationSchemas.arrayOfStrings("ids"),
];
const validateRequest = (fields) => expressAsyncHandler(async (req, res, next) => {
    await Promise.all(fields.map((field) => field.run(req)));
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
    }
    next();
});
const createBenefactorValidatorMiddleware = validateRequest(benefactorValidationFields);
const updateBenefactorValidatorMiddleware = validateRequest(updateBenefactorValidationFields);
const deleteBenefactorValidatorMiddleware = validateRequest(deleteBenefactorValidationFields);
export { createBenefactorValidatorMiddleware, updateBenefactorValidatorMiddleware, deleteBenefactorValidatorMiddleware, };
//# sourceMappingURL=benefactorValidationMiddleware%20copy.js.map