import expressAsyncHandler from "express-async-handler";
import { validationResult } from "express-validator";
import { validationSchemas } from "../../../services/utils/validationSchema.js";
const instructorValidationFields = [
    validationSchemas.requiredString("first_name", 50),
    validationSchemas.requiredString("last_name", 50),
    validationSchemas.optionalString("middle_name", 50),
    validationSchemas.requiredString("gender", 10),
    validationSchemas.requiredString("birthday", 50),
    validationSchemas.requiredEmail("email"),
    validationSchemas.requiredString("telephone", 20),
    validationSchemas.requiredString("address", 80),
    validationSchemas.requiredString("city", 30),
    validationSchemas.requiredString("postcode", 10),
    validationSchemas.optionalString("salutation", 10),
    validationSchemas.requiredString("issue_type", 30),
    validationSchemas.optionalString("language", 50),
    validationSchemas.optionalString("additional_info", 500),
    validationSchemas.requiredString("country", 50),
    validationSchemas.integerField("image_id"),
    validationSchemas.optionalString("branch_id"),
    validationSchemas.arrayOfStrings("classes"),
    validationSchemas.arrayOfStrings("vehicles"),
];
const availabilityValidator = [
    validationSchemas.integerField("id", true),
    validationSchemas.optionalString("from_time"),
    validationSchemas.optionalString("till_time"),
    validationSchemas.booleanField("is_available"),
];
const updateInstructorValidationFields = [
    ...instructorValidationFields.map(validationSchemas.makeOptional),
    ...[
        validationSchemas.isoDate("deleted_at"),
        validationSchemas.isoDate("archived_at", true),
        validationSchemas.arrayOfType("availability", availabilityValidator),
    ].map(validationSchemas.makeOptional),
];
const deleteInstructorValidationFields = [
    validationSchemas.arrayOfStrings("ids"),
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
const createInstructorValidatorMiddleware = validateRequest(instructorValidationFields);
const updateInstructorValidatorMiddleware = validateRequest(updateInstructorValidationFields);
const deleteInstructorValidatorMiddleware = validateRequest(deleteInstructorValidationFields);
export { createInstructorValidatorMiddleware, updateInstructorValidatorMiddleware, deleteInstructorValidatorMiddleware, };
//# sourceMappingURL=instructorValidationMiddleware%20copy.js.map