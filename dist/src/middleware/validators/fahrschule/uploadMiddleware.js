import expressAsyncHandler from "express-async-handler";
import { check, validationResult } from "express-validator";
import { validationSchemas } from "../../../services/utils/validationSchema.js";
const createImageValidationFields = [
    validationSchemas.requiredString("file_name"),
    validationSchemas.requiredString("file_type"),
    validationSchemas.integerField("file_size", true),
    validationSchemas.requiredString("url"),
    validationSchemas.optionalUrl("app_url"),
    validationSchemas.optionalString("file_hash"),
];
const updateImageValidationFields = [
    ...createImageValidationFields.map(validationSchemas.makeOptional),
    ...[
        validationSchemas.optionalString("deleted_at"),
        validationSchemas.optionalString("archived_at"),
    ].map(validationSchemas.makeOptional),
];
// Middleware to validate input for creating an image
const createImageValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    await Promise.all(createImageValidationFields.map((field) => field.run(req)));
    const result = validationResult(req);
    if (!result.isEmpty()) {
        res.status(400).json(result.array());
        return;
    }
    next();
});
// Middleware to validate input for updating an image
const updateImageValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    await Promise.all(updateImageValidationFields.map((field) => field.run(req)));
    const result = validationResult(req);
    if (!result.isEmpty()) {
        res.status(400).json(result.array());
        return;
    }
    next();
});
// Middleware to validate input for deleting images (IDs must be an array)
const deleteImageValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    check("ids", "IDs must be an array of valid integers")
        .optional()
        .isArray()
        .custom((arr) => arr.every((item) => Number.isInteger(item)))
        .run(req);
    check("urls", "URLs must be an array of strings")
        .optional()
        .isArray()
        .custom((arr) => arr.every((item) => typeof item === "string"))
        .run(req);
    const result = validationResult(req);
    if (!result.isEmpty()) {
        res.status(400).json(result.array());
        return;
    }
    next();
});
export { createImageValidatorMiddleware, updateImageValidatorMiddleware, deleteImageValidatorMiddleware, };
//# sourceMappingURL=uploadMiddleware.js.map