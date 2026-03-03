import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// Create benefactor validation schemas with dynamic translation
function createBenefactorValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Create benefactor schema
  const benefactorSchema = z.object({
    name: z.string().min(1, vm.general.requiredField()).max(50, vm.name.maxLength(50)),
    email: z.string().trim().toLowerCase().email(vm.email.invalid()),
    telephone: z.string().min(1, vm.phone.required()).max(20, vm.phone.maxLength(20)),
    telephone_office: z.string().max(20, vm.phone.maxLength(20)).optional(),
    payment_method_ids: z
      .array(z.string().min(1, vm.id.required()))
      .min(1, vm.payment.paymentMethodRequired()),
    branch_ids: z.array(z.string().min(1, vm.id.required())).min(1, vm.id.arrayRequired()),
    address: z.string().min(1, vm.general.requiredField()).max(80, vm.general.maxLength(80)),
    additional_address: z.string().max(80, vm.general.maxLength(80)).optional(),
    city: z.string().min(1, vm.general.requiredField()).max(30, vm.general.maxLength(30)),
    postcode: z.string().min(1, vm.general.requiredField()).max(5, vm.general.maxLength(5)),
    info: z.string().max(200, vm.general.maxLength(200)).optional(),
    students: z.array(z.string().min(1, vm.id.required())).optional(),
    company_registration: z.string().max(100, vm.general.maxLength(100)).optional().nullable(),
    contact_person: z.string().max(100, vm.general.maxLength(100)).optional().nullable(),
    vat_number: z.string().max(50, vm.general.maxLength(50)).optional().nullable(),
    send_monthly_statements: z.boolean().optional(),
    statement_email: z
      .string()
      .trim()
      .toLowerCase()
      .email(vm.email.invalid())
      .optional()
      .nullable(),
  });

  // Update benefactor schema (all fields optional)
  const updateBenefactorSchema = benefactorSchema.partial().extend({
    archived_at: z.string().datetime(vm.date.invalid()).optional().nullable(),
    status: z.string().max(15, vm.status.maxLength(15)).optional(),
    credit_limit: z
      .number()
      .min(0, vm.general.positiveNumber())
      .max(999999.99)
      .optional()
      .nullable(),
  });

  // Delete benefactor schema
  const deleteBenefactorSchema = z.object({
    ids: z.array(z.string().min(1, vm.id.required())).min(1, vm.id.arrayRequired()),
  });

  return {
    benefactorSchema,
    updateBenefactorSchema,
    deleteBenefactorSchema,
    vm,
  };
}

// Export validation middleware functions
export const createBenefactorValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { benefactorSchema, vm } = createBenefactorValidationSchemas(language);

  try {
    benefactorSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || vm.general.validationFailed(),
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});

export const updateBenefactorValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { updateBenefactorSchema, vm } = createBenefactorValidationSchemas(language);

  try {
    updateBenefactorSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || vm.general.validationFailed(),
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});

export const deleteBenefactorValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { deleteBenefactorSchema, vm } = createBenefactorValidationSchemas(language);

  try {
    deleteBenefactorSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || vm.general.validationFailed(),
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});
