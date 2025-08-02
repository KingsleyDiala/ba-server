import { check } from "express-validator";
import { commonArrayValidator, commonDateValidator, commonStringValidator, commonUrlValidator, commonIntValidator, } from "../../utils/validation.js";
import { BadRequestError } from "../../middleware/appError.js";
import { body } from "express-validator";
const validationSchemas = {
    requiredString: (field, max = 100) => check(field)
        .isString()
        .withMessage(`${field} must be a string`)
        .isLength({ min: 1, max })
        .withMessage(`${field} is required and must be between 1 and ${max} characters`),
    optionalString: (field, max = 50) => commonStringValidator(field, `${field} must be a string`, {
        optional: true,
        max,
    }),
    integerField: (field, required = false) => check(field, `${field} must be a valid integer`)
        .if((_, { req }) => required || req.body[field] !== undefined) // Only run the validator if required or field exists
        .custom((value) => value === null || Number.isInteger(value)) // Allow null or valid integers
        .withMessage(`${field} must be null or a valid integer`),
    decimalField: (field, required = false) => check(field, `${field} must be a valid decimal`)
        .if((_, { req }) => required || req.body[field] !== undefined) // Only run if required or field exists
        .custom((value) => value === null || !isNaN(parseFloat(value))) // Allow null or valid decimals
        .withMessage(`${field} must be null or a valid decimal number`),
    optionalUrl: (field) => commonUrlValidator(field, `${field} must be a valid URL`),
    isoDate: (field, nullable) => commonDateValidator(field, `${field} must be a valid ISO8601 date`, nullable),
    enumField: (field, allowedValues) => body(field)
        .isIn(allowedValues)
        .withMessage(`${field} must be one of: ${allowedValues.join(", ")}`),
    makeOptional: (validator) => validator.optional(),
    arrayOfStrings: (field) => commonArrayValidator(field, `${field} must be an array of strings`),
    arrayOfInt: (field) => commonIntValidator(field, `${field} must be an array of integers`),
    booleanField: (field) => check(field, `${field} must be a boolean`).optional().isBoolean(),
    requiredEmail: (field) => check(field, `${field} is required and must be a valid email`)
        .notEmpty()
        .isEmail(),
    optionalEmail: (field) => check(field, `${field} must be a valid email`).optional().isEmail(),
    arrayOfType: (field, itemValidators) => check(field, `${field} must be an array of valid items`)
        .isArray()
        .withMessage(`${field} must be an array`)
        .custom(async (array) => {
        if (!Array.isArray(array)) {
            throw new BadRequestError(`${field} must be an array`);
        }
        for (const item of array) {
            for (const validator of itemValidators) {
                const req = { body: item };
                const result = await validator.run(req);
                if (!result.isEmpty()) {
                    throw new BadRequestError(`${field} contains invalid items`);
                }
            }
        }
        return true;
    }),
    objectOfType: (field, fieldValidators) => check(field, `${field} must be an object with valid fields`)
        .isObject()
        .withMessage(`${field} must be an object`)
        .custom(async (obj) => {
        if (typeof obj !== "object" || obj === null) {
            throw new BadRequestError(`${field} must be an object`);
        }
        for (const [key, validator] of Object.entries(fieldValidators)) {
            const req = { body: { [key]: obj[key] } };
            const result = await validator.run(req);
            if (!result.isEmpty()) {
                throw new BadRequestError(`${field}.${key} is invalid`);
            }
        }
        return true;
    }),
};
export { validationSchemas };
//# sourceMappingURL=validationSchema.js.map