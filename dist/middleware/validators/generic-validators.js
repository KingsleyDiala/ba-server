import expressAsyncHandler from "express-async-handler";
import { validationResult } from "express-validator";
import { validationSchemas } from "../../services/utils/validationSchema.js";
/**
 * Generic validation middleware for common operations
 */
const updateValidationFields = [
    validationSchemas.optionalString("id", 36), // UUID length
];
const deleteValidationFields = [
    validationSchemas.requiredString("id", 36), // UUID length
];
const ticketValidationFields = [
    validationSchemas.requiredString("title", 200),
    validationSchemas.optionalString("description", 1000),
    validationSchemas.optionalString("priority", 20),
    validationSchemas.optionalString("status", 20),
    validationSchemas.optionalString("category", 100),
];
const validateRequest = (fields) => expressAsyncHandler(async (req, res, next) => {
    await Promise.all(fields.map((field) => field.run(req)));
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        res.status(400).json({
            success: false,
            message: "Validation failed",
            errors: errors.array(),
        });
        return;
    }
    next();
});
export const updateValidatorMiddleware = validateRequest(updateValidationFields);
export const deleteValidatorMiddleware = validateRequest(deleteValidationFields);
export const registerTicketValidatorMiddleware = validateRequest(ticketValidationFields);
//# sourceMappingURL=generic-validators.js.map