import { check } from "express-validator";

/**
 * @typedef {Object} TOptions
 * @property {boolean} optional - Indicates if the field is optional.
 * @property {number} max - Maximum length for the string.
 */

type TOptions = {
  optional: boolean;
  max: number;
};

/**
 * Validates a string field with common rules.
 *
 * @param {string} field - The name of the field to validate.
 * @param {string} message - The error message to display if validation fails.
 * @param {TOptions} options - Additional validation options.
 * @returns {ValidationChain} - The validation chain for the field.
 */
const commonStringValidator = (
  field: string,
  message: string,
  options: TOptions
) =>
  check(field, message)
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
const commonArrayValidator = (field: string, message: string) =>
  check(field, message)
    .optional()
    .isArray()
    .custom((arr) => arr.every((item: any) => typeof item === "string"));

/**
 * Validates an array field with common rules and required option.
 *
 * @param {string} field - The name of the field to validate.
 * @param {string} message - The error message to display if validation fails.
 * @param {boolean} [required=false] - Indicates if the field is required.
 * @returns {ValidationChain} - The validation chain for the field.
 */
const requiredArrayValidator = (
  field: string,
  message: string,
  required = false
) =>
  check(field, message)
    .if((_, { req }) => required || req.body[field] !== undefined) // Only run the validator if required or field exists
    .isArray()
    .withMessage(`${field} must be an array`)
    .custom((arr) => arr.every((item: any) => typeof item === "string"));
/**
 * Validates an integer field with common rules.
 *
 * @param {string} field - The name of the field to validate.
 * @param {string} message - The error message to display if validation fails.
 * @param {boolean} [required=false] - Indicates if the field is required.
 * @returns {ValidationChain} - The validation chain for the field.
 */
const commonIntValidator = (field: string, message: string, required = false) =>
  check(field, message)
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
const commonUrlValidator = (field: string, message: string) =>
  check(field, message).optional().isURL();

/**
 * Validates a date field with common rules.
 *
 * @param {string} field - The name of the field to validate.
 * @param {string} message - The error message to display if validation fails.
 * @param {boolean} nullable - If field should accept a null value.
 * @returns {ValidationChain} - The validation chain for the field.
 */
const commonDateValidator = (
  field: string,
  message: string,
  nullable: boolean = true
) =>
  check(field, message)
    .if((_, { req }) => nullable || req.body[field] !== null)
    .isISO8601()
    .withMessage(`${field} must be a valid ISO8601 date`)
    .optional();

export {
  commonArrayValidator,
  commonDateValidator,
  commonIntValidator,
  commonStringValidator,
  commonUrlValidator,
  requiredArrayValidator,
};
