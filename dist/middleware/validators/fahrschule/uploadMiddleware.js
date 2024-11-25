import expressAsyncHandler from "express-async-handler";
import { check, validationResult } from "express-validator";
// Middleware to validate input for creating an image
const createImageValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    // Validate required fields
    await check("file_name", "File name is required and must be a string")
        .notEmpty()
        .isString()
        .run(req);
    await check("file_type", "File type is required and must be a string")
        .notEmpty()
        .isString()
        .run(req);
    await check("file_size", "File size is required and must be a positive integer")
        .notEmpty()
        .isInt({ gt: 0 })
        .run(req);
    await check("url", "URL is required and must be a valid string")
        .notEmpty()
        .isString()
        .isURL()
        .run(req);
    await check("app_url", "App URL must be a valid string")
        .optional()
        .isString()
        .isURL()
        .run(req);
    await check("file_hash", "File hash must be a valid string")
        .optional()
        .isString()
        .run(req);
    // Return validation errors
    const result = validationResult(req);
    if (!result.isEmpty()) {
        res.status(400).json(result.array());
        return;
    }
    next();
});
// Middleware to validate input for updating an image
const updateImageValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    // Validate required ID field
    await check("id", "ID is required and must be a valid integer")
        .notEmpty()
        .isInt()
        .run(req);
    // Validate optional fields
    await check("file_name", "File name must be a string")
        .optional()
        .isString()
        .run(req);
    await check("file_type", "File type must be a string")
        .optional()
        .isString()
        .run(req);
    await check("file_size", "File size must be a positive integer")
        .optional()
        .isInt({ gt: 0 })
        .run(req);
    await check("url", "URL must be a valid string")
        .optional()
        .isString()
        .isURL()
        .run(req);
    await check("app_url", "App URL must be a valid string")
        .optional()
        .isString()
        .isURL()
        .run(req);
    await check("file_hash", "File hash must be a valid string")
        .optional()
        .isString()
        .run(req);
    // Validate optional timestamp fields
    await check("deleted_at", "deleted_at must be a valid ISO8601 date")
        .optional()
        .isISO8601()
        .run(req);
    await check("archived_at", "archived_at must be a valid ISO8601 date")
        .optional()
        .isISO8601()
        .run(req);
    // Return validation errors
    const result = validationResult(req);
    if (!result.isEmpty()) {
        res.status(400).json(result.array());
        return;
    }
    next();
});
export { createImageValidatorMiddleware, updateImageValidatorMiddleware };
//# sourceMappingURL=uploadMiddleware.js.map