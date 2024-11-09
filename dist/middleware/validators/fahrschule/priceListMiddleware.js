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
        .optional({ nullable: true })
        .isISO8601()
        .run(req);
    // Validate 'deleted_at' (optional ISO date)
    await check("deleted_at", "deleted_at must be a valid ISO8601 date")
        .optional({ nullable: true })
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
// Middleware to validate the creation of a PriceListItem
const createPriceListItemValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    // Validate 'class' (required, max length 20)
    await check("class_id", "class_id is required and must be at most 20 characters long")
        .isLength({ max: 20 })
        .notEmpty()
        .run(req);
    // Validate 'entry_type' (required, max length 40)
    await check("entry_type_id", "Entry type is required and must be a number")
        .optional()
        .isNumeric()
        .run(req);
    // Validate 'description' (required, max length 200)
    await check("description", "Description is required and must be at most 200 characters long")
        .isLength({ max: 200 })
        .notEmpty()
        .run(req);
    // Validate 'main_class_price' (required numeric)
    await check("main_class_price", "Main class price is required and must be a number")
        .isNumeric()
        .notEmpty()
        .run(req);
    // Validate 'additional_class_price' (optional numeric)
    await check("additional_class_price", "Additional class price must be a number")
        .optional()
        .isNumeric()
        .run(req);
    // Validate 'price_list' (numeric)
    await check("price_list_id", "price_list_id must be a number")
        .optional()
        .isNumeric()
        .run(req);
    // Validate 'upgrade_price' (optional numeric)
    await check("upgrade_price", "Upgrade price must be a number")
        .optional()
        .isNumeric()
        .run(req);
    // Validate 'tax_rate' (required, max length 10)
    await check("tax_rate_id", "tax_rate_id is required and must be a number")
        .optional()
        .isNumeric()
        .run(req);
    // Validate 'status' (optional, default is "Aktiv")
    await check("status", "Status must be at most 15 characters long")
        .optional()
        .isLength({ max: 15 })
        .run(req);
    // Validate 'print_contract' (optional, default is "False")
    await check("print_contract", "print_contract must be at most 15 characters long")
        .isBoolean()
        .optional()
        .run(req);
    // Validate 'archived_at' (optional ISO date)
    await check("archived_at", "Archived at must be a valid ISO8601 date")
        .optional({ nullable: true })
        .isISO8601()
        .run(req);
    // Validate 'deleted_at' (optional ISO date)
    await check("deleted_at", "Deleted at must be a valid ISO8601 date")
        .optional({ nullable: true })
        .isISO8601()
        .run(req);
    // Validate 'created_at' (optional ISO date)
    await check("created_at", "Created at must be a valid ISO8601 date")
        .optional()
        .isISO8601()
        .run(req);
    // Return validation errors if any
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
    await check("is_standard", "is_standard must be a boolean")
        .optional()
        .isBoolean()
        .run(req);
    await check("archived_at", "archived_at must be a valid ISO8601 date")
        .optional({ nullable: true })
        .isISO8601()
        .run(req);
    await check("deleted_at", "deleted_at must be a valid ISO8601 date")
        .optional({ nullable: true })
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
// Middleware to validate the update of a PriceListItem
const updatePriceListItemValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    // Validate each field as optional
    await check("class_id", "class_id must be at most 20 characters long")
        .optional()
        .isLength({ max: 20 })
        .run(req);
    await check("entry_type_id", "Entry type must be a number")
        .optional()
        .isNumeric()
        .run(req);
    await check("description", "Description must be at most 200 characters long")
        .optional()
        .isLength({ max: 200 })
        .run(req);
    await check("main_class_price", "Main class price must be a number")
        .optional()
        .isNumeric()
        .run(req);
    // Validate 'price_list_id' (numeric)
    await check("price_list_id", "price_list_id must be a number")
        .optional()
        .isNumeric()
        .run(req);
    await check("additional_class_price", "Additional class price must be a number")
        .optional()
        .isNumeric()
        .run(req);
    await check("upgrade_price", "Upgrade price must be a number")
        .optional()
        .isNumeric()
        .run(req);
    await check("tax_rate_id", "Tax rate must be a number")
        .optional()
        .isNumeric()
        .run(req);
    await check("status", "Status must be at most 15 characters long")
        .optional()
        .isLength({ max: 15 })
        .run(req);
    // Validate 'print_contract' (optional, default is "False")
    await check("print_contract", "print_contract must be at most 15 characters long")
        .isBoolean()
        .optional()
        .run(req);
    await check("archived_at", "Archived at must be a valid ISO8601 date")
        .optional({ nullable: true })
        .isISO8601()
        .run(req);
    await check("deleted_at", "Deleted at must be a valid ISO8601 date")
        .optional()
        .isISO8601()
        .run(req);
    await check("created_at", "Created at must be a valid ISO8601 date")
        .optional()
        .isISO8601()
        .run(req);
    // Return validation errors if any
    const result = validationResult(req);
    if (!result.isEmpty()) {
        res.status(400).json(result.array());
        return;
    }
    next();
});
export { createPriceListValidatorMiddleware, updatePriceListValidatorMiddleware, createPriceListItemValidatorMiddleware, updatePriceListItemValidatorMiddleware, };
//# sourceMappingURL=priceListMiddleware.js.map