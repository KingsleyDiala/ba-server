import expressAsyncHandler from "express-async-handler";
import { check, ValidationChain, validationResult } from "express-validator";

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

const commonDateValidator = (field: string, message: string) =>
  check(field, message)
    .optional({ nullable: true })
    .custom(
      (value) => value === null || value === "" || !isNaN(Date.parse(value))
    )
    .withMessage(`${field} must be null, empty, or a valid ISO8601 date`);

const validationSchemas = {
  requiredString: (field: string, max: number = 50) =>
    check(field, `${field} is required and must be a string`)
      .notEmpty()
      .isString()
      .isLength({ max }),

  optionalString: (field: string, max = 50) =>
    commonStringValidator(field, `${field} must be a string`, {
      optional: true,
      max,
    }),

  booleanField: (field: string) =>
    check(field, `${field} must be a boolean`).optional().isBoolean(),

  isoDate: (field: string) =>
    commonDateValidator(field, `${field} must be a valid ISO8601 date`),

  integerField: (field: string, required = false) =>
    check(field, `${field} must be a valid integer`)
      .if((_, { req }) => required || req.body[field] !== undefined) // Only run the validator if required or field exists
      .custom((value) => value === null || Number.isInteger(value)) // Allow null or valid integers
      .withMessage(`${field} must be null or a valid integer`),

  arrayOfStrings: (field: string) =>
    commonArrayValidator(field, `${field} must be an array of strings`),

  makeOptional: (validator: ValidationChain) => validator.optional(),
};

const studentValidationFields = [
  validationSchemas.requiredString("first_name", 50),
  validationSchemas.requiredString("last_name", 50),
  validationSchemas.optionalString("middle_name", 50),
  validationSchemas.requiredString("gender", 10),
  validationSchemas.requiredString("birthday", 50),
  check("email", "Email is required and must be valid")
    .notEmpty()
    .isEmail()
    .isLength({ max: 50 }),
  validationSchemas.requiredString("telephone", 20),
  validationSchemas.requiredString("address", 80),
  validationSchemas.requiredString("city", 30),
  validationSchemas.requiredString("postcode", 10),
  validationSchemas.optionalString("salutation", 10),
  validationSchemas.requiredString("issue_type", 30),
  validationSchemas.requiredString("language", 50),
  validationSchemas.requiredString("citizenship", 50),
  validationSchemas.booleanField("visual_aid"),
  validationSchemas.optionalString("extra_personal_info", 500),
  validationSchemas.optionalString("extra_training_info", 500),
  validationSchemas.requiredString("place_of_birth", 50),
  validationSchemas.optionalString("return_number", 20),
  validationSchemas.optionalString("test_center", 50),
  validationSchemas.optionalString("title", 20),
  validationSchemas.requiredString("country", 50),
  validationSchemas.isoDate("expiration_date"),
  validationSchemas.isoDate("application_date"),
  validationSchemas.isoDate("registration_date"),
  validationSchemas.integerField("price_list_id", true),
  validationSchemas.integerField("image_id"),
  validationSchemas.requiredString("branch_id"),
  validationSchemas.arrayOfStrings("tuvs"),
  validationSchemas.arrayOfStrings("payment_methods"),
  validationSchemas.arrayOfStrings("driving_instructors"),
  validationSchemas.arrayOfStrings("courses"),
  validationSchemas.arrayOfStrings("classes"),
  validationSchemas.arrayOfStrings("benefactors"),
];

const updateStudentValidationFields = [
  ...studentValidationFields.map(validationSchemas.makeOptional),
  ...[
    validationSchemas.isoDate("deleted_at"),
    validationSchemas.isoDate("archived_at"),
    validationSchemas.arrayOfStrings("tests"),
    validationSchemas.arrayOfStrings("trainings"),
    validationSchemas.arrayOfStrings("appointments"),
    validationSchemas.arrayOfStrings("tickets"),
    validationSchemas.arrayOfStrings("orders"),
  ].map(validationSchemas.makeOptional),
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

const createStudentValidatorMiddleware = validateRequest(
  studentValidationFields
);
const editStudentValidatorMiddleware = validateRequest(
  updateStudentValidationFields
);

export { createStudentValidatorMiddleware, editStudentValidatorMiddleware };
