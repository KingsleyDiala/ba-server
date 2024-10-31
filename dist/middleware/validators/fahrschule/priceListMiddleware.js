import expressAsyncHandler from "express-async-handler";
import { check, validationResult } from "express-validator";
const createPriceListValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    // Validate 'name' (required)
    await check("name", "name is required and must be at most 25 characters long")
        .isLength({ max: 25 })
        .notEmpty()
        .run(req);
    // Validate 'isStandard' (optional boolean)
    await check("is_standard", "isStandard must be a boolean")
        .optional()
        .isBoolean()
        .run(req);
    // Validate 'archived_at' (optional ISO date)
    await check("archived_at", "archived_at must be a valid ISO8601 date")
        .optional()
        .isISO8601()
        .run(req);
    // Validate 'deleted_at' (optional ISO date)
    await check("deleted_at", "deleted_at must be a valid ISO8601 date")
        .optional()
        .isISO8601()
        .run(req);
    // Validate 'created_at' (optional ISO date)
    await check("created_at", "created_at must be a valid ISO8601 date")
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
const updatePriceListValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    // Optional validation for each field
    await check("name", "name must be at most 25 characters long")
        .optional()
        .isLength({ max: 25 })
        .run(req);
    await check("is_standard", "is_tandard must be a boolean")
        .optional()
        .isBoolean()
        .run(req);
    await check("archived_at", "archived_at must be a valid ISO8601 date")
        .optional()
        .isISO8601()
        .run(req);
    await check("deleted_at", "deleted_at must be a valid ISO8601 date")
        .optional()
        .isISO8601()
        .run(req);
    await check("created_at", "created_at must be a valid ISO8601 date")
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
export { createPriceListValidatorMiddleware, updatePriceListValidatorMiddleware, };
//# sourceMappingURL=priceListMiddleware.js.map