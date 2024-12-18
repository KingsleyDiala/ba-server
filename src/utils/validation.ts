import { check } from "express-validator";

type TOptions = {
  optional: boolean;
  max: number;
};

const commonStringValidator = (
  field: string,
  message: string,
  options: TOptions
) =>
  check(field, message)
    .optional(options.optional || false)
    .isString()
    .isLength({ max: options.max || 50 });

const commonArrayValidator = (field: string, message: string) =>
  check(field, message)
    .optional()
    .isArray()
    .custom((arr) => arr.every((item: any) => typeof item === "string"));

const commonIntValidator = (field: string, message: string, required = false) =>
  check(field, message)
    .if((_, { req }) => required || req.body[field] !== undefined) // Only run the validator if required or field exists
    .isInt({ gt: 0 }) // Only allows positive integers
    .withMessage(`${field} must be a valid integer`);

const commonUrlValidator = (field: string, message: string) =>
  check(field, message).optional().isURL();

const commonDateValidator = (field: string, message) =>
  check(field, message).optional().isISO8601();

export {
  commonArrayValidator,
  commonDateValidator,
  commonIntValidator,
  commonStringValidator,
  commonUrlValidator,
};
