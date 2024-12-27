import { check } from "express-validator";
import { commonArrayValidator, commonDateValidator, commonStringValidator, commonUrlValidator, commonIntValidator, } from "../../utils/validation.js";
const validationSchemas = {
    requiredString: (field, max = 100) => check(field, `${field} is required and must be a string`)
        .notEmpty()
        .isString()
        .isLength({ max }),
    optionalString: (field, max = 50) => commonStringValidator(field, `${field} must be a string`, {
        optional: true,
        max,
    }),
    integerField: (field, required = false) => check(field, `${field} must be a valid integer`)
        .if((_, { req }) => required || req.body[field] !== undefined) // Only run the validator if required or field exists
        .custom((value) => value === null || Number.isInteger(value)) // Allow null or valid integers
        .withMessage(`${field} must be null or a valid integer`),
    optionalUrl: (field) => commonUrlValidator(field, `${field} must be a valid URL`),
    isoDate: (field) => commonDateValidator(field, `${field} must be a valid ISO8601 date`),
    makeOptional: (validator) => validator.optional(),
    arrayOfStrings: (field) => commonArrayValidator(field, `${field} must be an array of strings`),
    arrayOfInt: (field) => commonIntValidator(field, `${field} must be an array of integers`),
    booleanField: (field) => check(field, `${field} must be a boolean`).optional().isBoolean(),
};
export { validationSchemas };
//# sourceMappingURL=validationSchema.js.map