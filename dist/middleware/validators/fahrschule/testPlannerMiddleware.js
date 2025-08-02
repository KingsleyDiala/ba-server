import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { ExamStatus, TrainingTestType } from "../../../services/Types/index.js";
// Zod schemas
const createTestPlannerSchema = z.object({
    type: z.nativeEnum(TrainingTestType),
    status: z.nativeEnum(ExamStatus).optional(),
    test_center: z.string().min(6),
    date: z.string().refine((val) => !isNaN(Date.parse(val)), {
        message: "A valid date is required (format YYYY-MM-DD)",
    }),
    seats_available: z.number().int().nonnegative(),
    seats_booked: z.number().int().nonnegative().optional(),
    classes: z.array(z.string()).min(1, "At least one class is required"),
    notes: z.string().max(500).optional(),
});
// Use partial() to make all fields optional, then require id for update
const updateTestPlannerSchema = createTestPlannerSchema.partial().extend({
    deleted_at: z
        .string()
        .optional()
        .refine((val) => !val || !isNaN(Date.parse(val)), {
        message: "deleted_at must be a valid ISO8601 date",
    }),
    archived_at: z
        .string()
        .optional()
        .refine((val) => !val || !isNaN(Date.parse(val)), {
        message: "archived_at must be a valid ISO8601 date",
    }),
});
// Middleware
const createTestPlannerValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    try {
        req.body.seats_available = Number(req.body.seats_available);
        if (req.body.seats_booked !== undefined)
            req.body.seats_booked = Number(req.body.seats_booked);
        createTestPlannerSchema.parse(req.body);
        next();
    }
    catch (err) {
        if (err instanceof z.ZodError) {
            res.status(400).json(err.errors);
        }
        else {
            next(err);
        }
    }
});
const updateTestPlannerValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    try {
        if (req.body.seats_available !== undefined)
            req.body.seats_available = Number(req.body.seats_available);
        if (req.body.seats_booked !== undefined)
            req.body.seats_booked = Number(req.body.seats_booked);
        updateTestPlannerSchema.parse(req.body);
        next();
    }
    catch (err) {
        if (err instanceof z.ZodError) {
            res.status(400).json(err.errors);
        }
        else {
            next(err);
        }
    }
});
export { createTestPlannerValidatorMiddleware, updateTestPlannerValidatorMiddleware, };
//# sourceMappingURL=testPlannerMiddleware.js.map