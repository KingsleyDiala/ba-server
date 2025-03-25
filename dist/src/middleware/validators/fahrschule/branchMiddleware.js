import expressAsyncHandler from "express-async-handler";
import { validationResult } from "express-validator";
import { validationSchemas } from "../../../services/utils/validationSchema.js";
const branchValidationFields = [
    validationSchemas.requiredString("name", 100),
    validationSchemas.requiredString("address", 80),
    validationSchemas.requiredString("postcode", 10),
    validationSchemas.requiredString("city", 30),
    validationSchemas.requiredString("country", 30),
    validationSchemas.booleanField("is_active"),
];
const updateBranchValidationFields = [
    ...branchValidationFields.map(validationSchemas.makeOptional),
    ...[
        validationSchemas.isoDate("deleted_at"),
        validationSchemas.isoDate("archived_at", false),
    ].map(validationSchemas.makeOptional),
];
const deleteBranchValidationFields = [validationSchemas.arrayOfStrings("ids")];
const validateRequest = (fields) => expressAsyncHandler(async (req, res, next) => {
    await Promise.all(fields.map((field) => field.run(req)));
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
    }
    next();
});
const createBranchValidatorMiddleware = validateRequest(branchValidationFields);
const updateBranchValidatorMiddleware = validateRequest(updateBranchValidationFields);
const deleteBranchValidatorMiddleware = validateRequest(deleteBranchValidationFields);
export { createBranchValidatorMiddleware, updateBranchValidatorMiddleware, deleteBranchValidatorMiddleware, };
//# sourceMappingURL=branchMiddleware.js.map