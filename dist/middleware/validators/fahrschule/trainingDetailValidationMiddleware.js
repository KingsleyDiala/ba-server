import expressAsyncHandler from "express-async-handler";
import { validationResult } from "express-validator";
import { validationSchemas } from "../../../services/utils/validationSchema.js";
const instructorValidationFields = [
    validationSchemas.requiredString("class_id"),
    validationSchemas.integerField("mandatory_hours"),
    validationSchemas.integerField("mins_per_hour"),
    validationSchemas.optionalString("type", 50),
    validationSchemas.booleanField("duplicate_class_details"),
    validationSchemas.optionalString("duplicate_class_id"),
];
const updateTrainingDetailValidationFields = [
    ...instructorValidationFields.map(validationSchemas.makeOptional),
    ...[
        validationSchemas.isoDate("deleted_at"),
        validationSchemas.isoDate("archived_at", false),
    ].map(validationSchemas.makeOptional),
];
const deleteTrainingDetailValidationFields = [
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
const createTrainingDetailValidatorMiddleware = validateRequest(instructorValidationFields);
const updateTrainingDetailValidatorMiddleware = validateRequest(updateTrainingDetailValidationFields);
const deleteTrainingDetailValidatorMiddleware = validateRequest(deleteTrainingDetailValidationFields);
export { createTrainingDetailValidatorMiddleware, updateTrainingDetailValidatorMiddleware, deleteTrainingDetailValidatorMiddleware, };
//# sourceMappingURL=trainingDetailValidationMiddleware.js.map