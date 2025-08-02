import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
// Enums for InvoiceStatus and PaymentType
const InvoiceStatusEnum = z.enum([
    "PENDING",
    "PAID",
    "CANCELLED",
    "OVERDUE",
    // Add all possible statuses from your Prisma schema
]);
const PaymentTypeEnum = z.enum([
    "CASH",
    "CARD",
    "BANK_TRANSFER",
    // Add all possible payment types from your Prisma schema
]);
// Zod schemas for TrainingInvoice
const createInvoiceSchema = z
    .object({
    issue_date: z.string().datetime(),
    due_date: z.string().datetime(),
    student_id: z.string().nullable().optional(),
    benefactor_id: z.string().nullable().optional(),
    status: InvoiceStatusEnum,
    payment_type: PaymentTypeEnum,
    note: z.string().max(1000).nullable().optional(),
})
    .strict();
const updateInvoiceSchema = createInvoiceSchema
    .partial()
    .extend({
    id: z.string(),
    archived_at: z.string().datetime().nullable().optional(),
    deleted_at: z.string().datetime().nullable().optional(),
    updated_at: z.string().datetime().optional(),
    invoice_number: z.number().optional(),
})
    .strict();
const deleteInvoiceSchema = z
    .object({
    ids: z.array(z.string()),
})
    .strict();
// Middleware
const createInvoiceValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    try {
        createInvoiceSchema.parse(req.body);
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
const updateInvoiceValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    try {
        updateInvoiceSchema.parse(req.body);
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
const deleteInvoiceValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
    try {
        deleteInvoiceSchema.parse(req.body);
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
export { createInvoiceValidatorMiddleware, updateInvoiceValidatorMiddleware, deleteInvoiceValidatorMiddleware, };
//# sourceMappingURL=invoice-validation-middleware.js.map