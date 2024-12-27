import { check } from "express-validator";
const commonStringValidator = (field, message, options) => check(field, message)
    .optional(options.optional || false)
    .isString()
    .isLength({ max: options.max || 50 });
const commonArrayValidator = (field, message) => check(field, message)
    .optional()
    .isArray()
    .custom((arr) => arr.every((item) => typeof item === "string"));
const commonIntValidator = (field, message, required = false) => check(field, message)
    .if((_, { req }) => required || req.body[field] !== undefined) // Only run the validator if required or field exists
    .isInt({ gt: 0 }) // Only allows positive integers
    .withMessage(`${field} must be a valid integer`);
const commonUrlValidator = (field, message) => check(field, message).optional().isURL();
const commonDateValidator = (field, message) => check(field, message).optional().isISO8601();
export { commonArrayValidator, commonDateValidator, commonIntValidator, commonStringValidator, commonUrlValidator, };
//# sourceMappingURL=validation.js.map