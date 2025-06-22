import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
// Zod schemas
const createTrainingDetailSchema = z.object({
    class_id: z.string(),
    mandatory_hours: z.number().int(),
    mins_per_hour: z.number().int(),
    type: z.string().max(50).optional(),
    duplicate_class_details: z.boolean(),
    duplicate_class_id: z.string().optional(),
});
const updateTrainingDetailSchema = createTrainingDetailSchema.partial().extend({
    deleted_at: z.string().datetime().optional(),
    archived_at: z.string().datetime().nullable().optional(),
});
const deleteTrainingDetailSchema = z.object({
    ids: z.array(z.string()),
});
// Middleware
const createTrainingDetailValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    try {
        // Convert numeric and boolean fields if sent as string
        if (req.body.mandatory_hours !== undefined)
            req.body.mandatory_hours = Number(req.body.mandatory_hours);
        if (req.body.mins_per_hour !== undefined)
            req.body.mins_per_hour = Number(req.body.mins_per_hour);
        if (req.body.duplicate_class_details !== undefined)
            req.body.duplicate_class_details =
                req.body.duplicate_class_details === "true" ||
                    req.body.duplicate_class_details === true;
        createTrainingDetailSchema.parse(req.body);
        next();
    }
    catch (err) {
        if (err instanceof z.ZodError) {
            res.status(400).json({ errors: err.errors });
        }
        else {
            next(err);
        }
    }
});
const updateTrainingDetailValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    try {
        if (req.body.mandatory_hours !== undefined)
            req.body.mandatory_hours = Number(req.body.mandatory_hours);
        if (req.body.mins_per_hour !== undefined)
            req.body.mins_per_hour = Number(req.body.mins_per_hour);
        if (req.body.duplicate_class_details !== undefined)
            req.body.duplicate_class_details =
                req.body.duplicate_class_details === "true" ||
                    req.body.duplicate_class_details === true;
        updateTrainingDetailSchema.parse(req.body);
        next();
    }
    catch (err) {
        if (err instanceof z.ZodError) {
            res.status(400).json({ errors: err.errors });
        }
        else {
            next(err);
        }
    }
});
const deleteTrainingDetailValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    try {
        deleteTrainingDetailSchema.parse(req.body);
        next();
    }
    catch (err) {
        if (err instanceof z.ZodError) {
            res.status(400).json({ errors: err.errors });
        }
        else {
            next(err);
        }
    }
});
export { createTrainingDetailValidatorMiddleware, updateTrainingDetailValidatorMiddleware, deleteTrainingDetailValidatorMiddleware, };
//# sourceMappingURL=trainingDetailValidationMiddleware.js.map