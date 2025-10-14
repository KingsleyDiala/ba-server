import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { TrainingAppointmentStatus } from "@prisma/client";
import { createValidationMessages } from "@/utils/validation-translation-helper.js";

// Create Zod schemas with dynamic translation
function createTrainingAppointmentSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  const createTrainingAppointmentSchema = z.object({
    product_id: z.string({ required_error: vm.id.required() }),
    start: z.string().refine(val => !isNaN(Date.parse(val)), {
      message: vm.date.invalid(),
    }),
    class: z.string({ required_error: vm.id.required() }),
    student: z.string({ required_error: vm.id.required() }),
    units: z.number({ required_error: vm.general.numericRequired() }),
    status: z.nativeEnum(TrainingAppointmentStatus).optional(),
    price: z
      .string()
      .optional()
      .refine(val => !val || !isNaN(Number(val)), {
        message: vm.general.numericRequired(),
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
        .refine(val => !val || !isNaN(Date.parse(val)), {
          message: vm.date.invalid(),
        }),
      minutes: z.string().optional(),
      refund_customer: z.boolean().optional(),
      deleted_at: z
        .string()
        .optional()
        .refine(val => !val || !isNaN(Date.parse(val)), {
          message: vm.date.invalid(),
        }),
      archived_at: z
        .string()
        .optional()
        .refine(val => !val || !isNaN(Date.parse(val)), {
          message: vm.date.invalid(),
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
            message: vm.file.nameRequired(),
            path: ["signature"],
          });
        } else if (data.signature.mimetype !== "image/png") {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: vm.file.invalidType(),
            path: ["signature"],
          });
        }
        if (!data.vehicle_mileage) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: vm.general.requiredField(),
            path: ["vehicle_mileage"],
          });
        }
      }
    });

  return {
    createTrainingAppointmentSchema,
    updateTrainingAppointmentSchema,
    vm,
  };
}

// Middleware
const createTrainingAppointmentValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { createTrainingAppointmentSchema } = createTrainingAppointmentSchemas(language);

      // Convert units and price to number if sent as string
      if (req.body.units !== undefined) {
        req.body.units = Number(req.body.units);
      }
      if (req.body.price !== undefined) {
        req.body.price = String(req.body.price);
      }
      if (req.body.email_invoice !== undefined) {
        req.body.email_invoice =
          req.body.email_invoice === "true" || req.body.email_invoice === true;
      }
      if (req.body.payments && typeof req.body.payments === "string") {
        try {
          req.body.payments = JSON.parse(req.body.payments);
        } catch {
          // ignore, will fail validation
        }
      }
      createTrainingAppointmentSchema.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          message: err.errors[0]?.message || "Validation failed",
          errors: err.errors,
        });
      } else {
        next(err);
      }
    }
  }
);

const updateTrainingAppointmentValidatorMiddleware = expressAsyncHandler(
  async (req: any, res: any, next: any) => {
    let signatureFromFiles;
    try {
      const language = req.getLanguage?.() || "en";
      const { updateTrainingAppointmentSchema } = createTrainingAppointmentSchemas(language);

      if (req.body.units !== undefined) {
        req.body.units = Number(req.body.units);
      }
      if (req.body.price !== undefined) {
        req.body.price = String(req.body.price);
      }
      if (req.body.email_invoice !== undefined) {
        req.body.email_invoice =
          req.body.email_invoice === "true" || req.body.email_invoice === true;
      }
      if (req.body.payments && typeof req.body.payments === "string") {
        try {
          req.body.payments = JSON.parse(req.body.payments);
        } catch {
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
    } catch (err) {
      // Remove signature from req.body if validation fails
      if (signatureFromFiles) {
        delete req.body.signature;
      }
      if (err instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          message: err.errors[0]?.message || "Validation failed",
          errors: err.errors,
        });
      } else {
        next(err);
      }
    }
  }
);

export {
  createTrainingAppointmentValidatorMiddleware,
  updateTrainingAppointmentValidatorMiddleware,
};
