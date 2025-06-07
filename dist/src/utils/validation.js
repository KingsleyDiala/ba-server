import { check } from "express-validator";
/**
 * Validates a string field with common rules.
 *
 * @param {string} field - The name of the field to validate.
 * @param {string} message - The error message to display if validation fails.
 * @param {TOptions} options - Additional validation options.
 * @returns {ValidationChain} - The validation chain for the field.
 */
const commonStringValidator = (field, message, options) => check(field, message)
    .optional(options.optional || false)
    .isString()
    .isLength({ max: options.max || 50 });
/**
 * Validates an array field with common rules.
 *
 * @param {string} field - The name of the field to validate.
 * @param {string} message - The error message to display if validation fails.
 * @returns {ValidationChain} - The validation chain for the field.
 */
const commonArrayValidator = (field, message) => check(field, message)
    .optional()
    .isArray()
    .custom((arr) => arr.every((item) => typeof item === "string"));
/**
 * Validates an array field with common rules and required option.
 *
 * @param {string} field - The name of the field to validate.
 * @param {string} message - The error message to display if validation fails.
 * @param {boolean} [required=false] - Indicates if the field is required.
 * @returns {ValidationChain} - The validation chain for the field.
 */
const requiredArrayValidator = (field, message, required = false) => check(field, message)
    .if((_, { req }) => required || req.body[field] !== undefined) // Only run the validator if required or field exists
    .isArray()
    .withMessage(`${field} must be an array`)
    .custom((arr) => arr.every((item) => typeof item === "string"));
/**
 * Validates an integer field with common rules.
 *
 * @param {string} field - The name of the field to validate.
 * @param {string} message - The error message to display if validation fails.
 * @param {boolean} [required=false] - Indicates if the field is required.
 * @returns {ValidationChain} - The validation chain for the field.
 */
const commonIntValidator = (field, message, required = false) => check(field, message)
    .if((_, { req }) => required || req.body[field] !== undefined) // Only run the validator if required or field exists
    .isInt({ gt: 0 }) // Only allows positive integers
    .withMessage(`${field} must be a valid integer`);
/**
 * Validates a URL field with common rules.
 *
 * @param {string} field - The name of the field to validate.
 * @param {string} message - The error message to display if validation fails.
 * @returns {ValidationChain} - The validation chain for the field.
 */
const commonUrlValidator = (field, message) => check(field, message).optional().isURL();
/**
 * Validates a date field with common rules.
 *
 * @param {string} field - The name of the field to validate.
 * @param {string} message - The error message to display if validation fails.
 * @param {boolean} nullable - If field should accept a null value.
 * @returns {ValidationChain} - The validation chain for the field.
 */
const commonDateValidator = (field, message, nullable = true) => check(field, message)
    .if((_, { req }) => nullable || req.body[field] !== null)
    .isISO8601()
    .withMessage(`${field} must be a valid ISO8601 date`)
    .optional();
export { commonArrayValidator, commonDateValidator, commonIntValidator, commonStringValidator, commonUrlValidator, requiredArrayValidator, };
//# sourceMappingURL=validation.js.map