import expressAsyncHandler from "express-async-handler";
import { check, validationResult } from "express-validator";
import { validationSchemas } from "../../../src/services/utils/validationSchema.js";
const userValidationFields = [
    validationSchemas.requiredString("first_name", 25),
    validationSchemas.requiredString("last_name", 25),
    validationSchemas.optionalString("middle_name", 25),
    check("email", "Email must be valid")
        .optional()
        .isEmail()
        .isLength({ max: 50 }),
    validationSchemas.optionalString("phone", 20),
    validationSchemas.optionalString("password", 200),
    validationSchemas.optionalString("temporary_password", 200),
    validationSchemas.optionalString("salutation", 10),
    validationSchemas.optionalString("bio", 1000), // @db.Text, assuming larger max length
    validationSchemas.optionalString("postcode", 10),
    validationSchemas.optionalString("city", 50),
    validationSchemas.optionalString("address", 100),
    validationSchemas.optionalString("country", 100),
    validationSchemas.isoDate("birthday"),
    validationSchemas.isoDate("active_since"),
    check("status", "Status must be a valid UserStatus")
        .optional()
        .isIn(["AKTIV", "DEAKTIVIERT", "AUSSTEHEND"])
        .isLength({ max: 50 }),
    validationSchemas.optionalString("image_id", 36), // UUID length
    validationSchemas.arrayOfStrings("roles").optional(), // Array of UserRole IDs
];
const updateUserValidationFields = [
    ...userValidationFields.map(validationSchemas.makeOptional),
    validationSchemas.isoDate("deleted_at"),
    validationSchemas.isoDate("archived_at"),
    validationSchemas.isoDate("updated_at"),
    validationSchemas.isoDate("email_verified"),
    validationSchemas.optionalString("alt_phone", 20),
    check("alt_email", "Alternative email must be valid")
        .optional()
        .isEmail()
        .isLength({ max: 50 }),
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
const createUserValidatorMiddleware = validateRequest(userValidationFields);
const editUserValidatorMiddleware = validateRequest(updateUserValidationFields);
export { createUserValidatorMiddleware, editUserValidatorMiddleware };
//# sourceMappingURL=userMiddleware.js.map