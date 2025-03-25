import expressAsyncHandler from "express-async-handler";
import { check, validationResult } from "express-validator";
import { validationSchemas } from "../../../services/utils/validationSchema.js";
const studentValidationFields = [
    validationSchemas.requiredString("first_name", 50),
    validationSchemas.requiredString("last_name", 50),
    validationSchemas.optionalString("middle_name", 50),
    validationSchemas.requiredString("gender", 10),
    validationSchemas.isoDate("birthday"), // Could use isoDate if it’s a date string
    check("email", "Email is required and must be valid")
        .notEmpty()
        .isEmail()
        .isLength({ max: 50 }),
    validationSchemas.requiredString("telephone", 20),
    validationSchemas.requiredString("address", 80),
    validationSchemas.requiredString("city", 30),
    validationSchemas.requiredString("postcode", 10),
    validationSchemas.isoDate("registered_at"), // Assuming ISO date string
    validationSchemas.optionalString("salutation", 10),
    validationSchemas.optionalString("issue_type", 30),
    validationSchemas.optionalString("language", 50),
    validationSchemas.optionalString("citizenship", 50),
    validationSchemas.booleanField("visual_aid"),
    validationSchemas.isoDate("application_date"), // Using isoDate below
    validationSchemas.optionalString("extra_personal_info", 500),
    validationSchemas.optionalString("extra_training_info", 500),
    validationSchemas.optionalString("place_of_birth", 50),
    validationSchemas.optionalString("return_number", 20),
    validationSchemas.optionalString("test_center", 50),
    validationSchemas.optionalString("title", 20),
    validationSchemas.optionalString("country", 50),
    validationSchemas.isoDate("expiration_date"),
    validationSchemas.isoDate("application_date"),
    validationSchemas.isoDate("registration_date"),
    validationSchemas.integerField("balance", false), // Could validate as number|string
    validationSchemas.integerField("paid", false), // Could validate as number|string
    validationSchemas.integerField("total", false), // Could validate as number|string
    validationSchemas.optionalString("status", 50),
    validationSchemas.optionalString("branch_id", 36), // Assuming UUID length
    validationSchemas.optionalString("image_id", 36), // Assuming UUID length
    validationSchemas.optionalString("price_list_id", 36), // Assuming UUID length
    validationSchemas.arrayOfStrings("benefactors"),
    validationSchemas.arrayOfStrings("classes"),
    validationSchemas.arrayOfStrings("instructors"),
    validationSchemas.arrayOfStrings("payment_methods"),
    validationSchemas.arrayOfStrings("courses"),
    validationSchemas.arrayOfStrings("tuvs"),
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
const validateRequest = (fields) => expressAsyncHandler(async (req, res, next) => {
    await Promise.all(fields.map((field) => field.run(req)));
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
    }
    next();
});
const createStudentValidatorMiddleware = validateRequest(studentValidationFields);
const editStudentValidatorMiddleware = validateRequest(updateStudentValidationFields);
export { createStudentValidatorMiddleware, editStudentValidatorMiddleware };
//# sourceMappingURL=studentValidationMiddleware.js.map