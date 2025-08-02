import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { TrainingAppointmentStatus } from "@prisma/client";
// Zod schemas
const createTrainingAppointmentSchema = z.object({
    product_id: z.string({ required_error: "Product_id is required" }),
    start: z.string().refine((val) => !isNaN(Date.parse(val)), {
        message: "start date is required and must be a valid date type",
    }),
    class: z.string({ required_error: "class ID is required" }),
    student: z.string({ required_error: "student ID is required" }),
    units: z.number({ required_error: "number of units is required" }),
    status: z.nativeEnum(TrainingAppointmentStatus).optional(),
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
    refund_customer: z.boolean().optional(),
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
    signature: z.any().optional(),
    vehicle_mileage: z.string().optional(),
    instructor_notes: z.string().optional(),
})
    .superRefine((data, ctx) => {
    if (data.status === TrainingAppointmentStatus.COMPLETED) {
        if (!data.signature) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: "Signature (PNG file) is required when marking the appointment as completed.",
                path: ["signature"],
            });
        }
        else if (data.signature.mimetype !== "image/png") {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: "Signature must be a PNG file.",
                path: ["signature"],
            });
        }
        if (!data.vehicle_mileage) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: "Vehicle mileage is required when marking the appointment as completed.",
                path: ["vehicle_mileage"],
            });
        }
    }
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
    let signatureFromFiles;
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
        // Temporarily attach signature from req.files to req.body for validation
        if (req.files && req.files.signature) {
            signatureFromFiles = Array.isArray(req.files.signature)
                ? req.files.signature[0]
                : req.files.signature;
            req.body.signature = signatureFromFiles;
        }
        updateTrainingAppointmentSchema.parse(req.body);
        // Remove signature from req.body after validation
        if (signatureFromFiles) {
            delete req.body.signature;
        }
        next();
    }
    catch (err) {
        // Remove signature from req.body if validation fails
        if (signatureFromFiles) {
            delete req.body.signature;
        }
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