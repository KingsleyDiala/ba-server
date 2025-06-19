import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { DrivingAppointmentTypes, TrainingTestAppointmentStatus, TrainingTestType, } from "../../../services/Types/index.js";
// Zod schemas
const createTrainingAppointmentSchema = z.object({
    type: z.union([
        z.nativeEnum(DrivingAppointmentTypes),
        z.nativeEnum(TrainingTestType),
        z.string(), // fallback for dynamic enums
    ]),
    start: z.string().refine((val) => !isNaN(Date.parse(val)), {
        message: "start date is required and must be a valid date type",
    }),
    class: z.string({ required_error: "class ID is required" }),
    student: z.string({ required_error: "student ID is required" }),
    units: z.number({ required_error: "number of units is required" }),
    status: z.nativeEnum(TrainingTestAppointmentStatus).optional(),
    price: z
        .string()
        .optional()
        .refine((val) => !val || !isNaN(Number(val)), {
        message: "price must be a valid number",
    }),
    test_info: z.string().optional(),
    instructor: z.string().optional(),
    vehicle: z.string().optional(),
    notes: z.string().optional(),
    payments: z.array(z.string()).optional(),
    email_invoice: z.boolean().optional(),
});
const updateTrainingAppointmentSchema = createTrainingAppointmentSchema
    .partial()
    .extend({
    end: z
        .string()
        .optional()
        .refine((val) => !val || !isNaN(Date.parse(val)), {
        message: "end date must be a valid date type",
    }),
    minutes: z.string().optional(),
    deleted_at: z
        .string()
        .optional()
        .refine((val) => !val || !isNaN(Date.parse(val)), {
        message: "deleted_at must be a valid date",
    }),
    archived_at: z
        .string()
        .optional()
        .refine((val) => !val || !isNaN(Date.parse(val)), {
        message: "archived_at must be a valid date",
    }),
});
// Middleware
const createTrainingAppointmentValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    try {
        // Convert units and price to number if sent as string
        if (req.body.units !== undefined)
            req.body.units = Number(req.body.units);
        if (req.body.price !== undefined)
            req.body.price = String(req.body.price);
        if (req.body.email_invoice !== undefined)
            req.body.email_invoice =
                req.body.email_invoice === "true" || req.body.email_invoice === true;
        if (req.body.payments && typeof req.body.payments === "string") {
            try {
                req.body.payments = JSON.parse(req.body.payments);
            }
            catch {
                // ignore, will fail validation
            }
        }
        createTrainingAppointmentSchema.parse(req.body);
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
const updateTrainingAppointmentValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    try {
        if (req.body.units !== undefined)
            req.body.units = Number(req.body.units);
        if (req.body.price !== undefined)
            req.body.price = String(req.body.price);
        if (req.body.email_invoice !== undefined)
            req.body.email_invoice =
                req.body.email_invoice === "true" || req.body.email_invoice === true;
        if (req.body.payments && typeof req.body.payments === "string") {
            try {
                req.body.payments = JSON.parse(req.body.payments);
            }
            catch {
                // ignore, will fail validation
            }
        }
        updateTrainingAppointmentSchema.parse(req.body);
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
export { createTrainingAppointmentValidatorMiddleware, updateTrainingAppointmentValidatorMiddleware, };
//# sourceMappingURL=trainingAppointmentMiddleware.js.map