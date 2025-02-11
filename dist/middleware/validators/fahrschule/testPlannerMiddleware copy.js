import expressAsyncHandler from "express-async-handler";
import { check, validationResult } from "express-validator";
import { ExamStatus, TrainingTestType } from "../../../services/Types/index.js";
const createTestPlannerValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    // Validate 'type'
    await check("type", "Invalid test type")
        .isIn(Object.values(TrainingTestType)) // Ensure 'type' is one of the valid enum values
        .run(req);
    // Validate 'status'
    await check("status", "Invalid status type")
        .optional()
        .isIn(Object.values(ExamStatus)) // Ensure 'type' is one of the valid enum values
        .run(req);
    // Validate 'test_center'
    await check("test_center", "test_center is required and must be at least 6 characters long")
        .isLength({ min: 6 })
        .run(req);
    // Validate 'date'
    await check("date", "A valid date is required (format YYYY-MM-DD)")
        .isISO8601() // Ensures that the date is in a valid ISO format
        .run(req);
    // Validate 'seats_available'
    await check("seats_available", "Seats available must be a non-negative integer")
        .isInt({ min: 0 })
        .toInt() // Converts value to integer
        .run(req);
    // Validate 'seats_booked' (optional)
    await check("seats_booked", "Seats booked must be a non-negative integer")
        .optional() // Only run this check if seats_booked is provided
        .isInt({ min: 0 })
        .toInt() // Converts value to integer
        .run(req);
    // Validate 'class'
    await check("class", "Class must be of type string").isString().run(req);
    // Validate 'notes' (optional)
    await check("notes", "Notes must be at most 500 characters")
        .optional()
        .isLength({ max: 500 })
        .run(req);
    // Validate 'deleted_at' (optional)
    await check("deleted_at", "deleted_at must be a valid ISO8601 date")
        .optional()
        .isISO8601()
        .run(req);
    // Validate 'archived_at' (optional)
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
    else {
        next();
    }
});
const updateTestPlannerValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    // Validate only if the fields are provided (optional for updates)
    await check("type", "type must be a valid value")
        .optional()
        .isIn(Object.values(TrainingTestType)) // Assuming TrainingTestType is an enum
        .run(req);
    await check("test_center", "test_center must be at least 6 characters")
        .optional()
        .isLength({ min: 6 })
        .run(req);
    await check("id", "id must be at least 6 characters")
        .isLength({ min: 6 })
        .run(req);
    await check("date", "date must be a valid string")
        .optional()
        .isString()
        .run(req);
    await check("seats_available", "seats_available must be an integer")
        .optional()
        .isInt()
        .run(req);
    await check("seats_booked", "seats_booked must be an integer")
        .optional()
        .isInt()
        .run(req);
    // Validate 'class'
    await check("class", "Class must be of type string")
        .isString()
        .optional()
        .run(req);
    await check("notes", "notes must be a string of maximum 500 characters")
        .optional()
        .isLength({ max: 500 })
        .run(req);
    // Validate 'deleted_at' (optional)
    await check("deleted_at", "deleted_at must be a valid ISO8601 date")
        .optional({ nullable: true }) // allows null or undefined
        .isISO8601() // applies ISO8601 validation if not null
        .run(req);
    // Validate 'archived_at' (optional)
    await check("archived_at", "archived_at must be a valid ISO8601 date")
        .optional({ nullable: true }) // allows null or undefined
        .isISO8601() // applies ISO8601 validation if not null
        .run(req);
    // Validate 'status'
    await check("status", "Invalid status type")
        .optional()
        .isIn(Object.values(ExamStatus)) // Ensure 'type' is one of the valid enum values
        .run(req);
    // Return validation errors
    const result = validationResult(req);
    if (!result.isEmpty()) {
        res.status(400).json(result.array());
        return;
    }
    // Proceed to the next middleware if everything is valid
    next();
});
export { createTestPlannerValidatorMiddleware, updateTestPlannerValidatorMiddleware, };
//# sourceMappingURL=testPlannerMiddleware%20copy.js.map