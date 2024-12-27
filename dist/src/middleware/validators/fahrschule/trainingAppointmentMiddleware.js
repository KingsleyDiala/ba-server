import expressAsyncHandler from "express-async-handler";
import { check, validationResult } from "express-validator";
import { DrivingAppointmentTypes, TrainingTestAppointmentStatus, } from "../../../services/Types/index.js";
const createTrainingAppointmentValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    // Validate required fields
    await check("type", "Appointment type is required")
        .isIn(Object.values(DrivingAppointmentTypes))
        .run(req);
    await check("date", "date is required").notEmpty().isISO8601().run(req);
    await check("student", "student ID is required")
        .notEmpty()
        .isString()
        .run(req);
    // Validate optional fields
    await check("minutes", "minutes must be a string")
        .optional()
        .isString()
        .run(req);
    await check("status", "Invalid status")
        .optional()
        .isIn(Object.values(TrainingTestAppointmentStatus))
        .run(req);
    await check("price", "price must be a valid number")
        .optional()
        .isDecimal()
        .run(req);
    await check("start", "start must be a valid ISO8601 date")
        .isISO8601()
        .run(req);
    await check("end", "end must be a valid ISO8601 date")
        .isISO8601()
        .optional()
        .run(req);
    await check("test_info", "test_info must be a string")
        .optional()
        .isString()
        .run(req);
    await check("instructor", "instructor ID must be a string")
        .optional()
        .isString()
        .run(req);
    await check("vehicle", "vehicle ID must be a string")
        .optional()
        .isString()
        .run(req);
    await check("notes", "notes must be a string")
        .optional()
        .isString()
        .run(req);
    await check("payments", "payments must be an array of strings")
        .optional()
        .isArray()
        .custom((arr) => arr.every((item) => typeof item === "string"))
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
const updateTrainingAppointmentValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    // Validate optional fields (for update)
    await check("type", "Invalid appointment type")
        .optional()
        .isIn(Object.values(DrivingAppointmentTypes))
        .run(req);
    await check("date", "date must be a valid string")
        .optional()
        .isString()
        .run(req);
    await check("student", "student ID must be a string")
        .optional()
        .isString()
        .run(req);
    await check("start", "start must be a valid ISO8601 date")
        .optional()
        .isISO8601()
        .run(req);
    await check("end", "end must be a valid ISO8601 date")
        .optional()
        .isISO8601()
        .run(req);
    await check("minutes", "minutes must be a string")
        .optional()
        .isString()
        .run(req);
    await check("status", "Invalid status")
        .optional()
        .isIn(Object.values(TrainingTestAppointmentStatus))
        .run(req);
    await check("price", "price must be a valid number")
        .optional()
        .isDecimal()
        .run(req);
    await check("test_info", "test_info must be a string")
        .optional()
        .isString()
        .run(req);
    await check("instructor", "instructor ID must be a string")
        .optional()
        .isString()
        .run(req);
    await check("vehicle", "vehicle ID must be a string")
        .optional()
        .isString()
        .run(req);
    await check("notes", "notes must be a string")
        .optional()
        .isString()
        .run(req);
    await check("payments", "payments must be an array of strings")
        .optional()
        .isArray()
        .custom((arr) => arr.every((item) => typeof item === "string"))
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
export { createTrainingAppointmentValidatorMiddleware, updateTrainingAppointmentValidatorMiddleware, };
//# sourceMappingURL=trainingAppointmentMiddleware.js.map