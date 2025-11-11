import { z } from "zod";
import { Request, Response, NextFunction } from "express";
import expressAsyncHandler from "express-async-handler";
import { BadRequestError } from "@/middleware/appError.js";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// Get validation messages for default language (will be overridden in middleware)
const vm = createValidationMessages("en");

// Zod Schemas
const createImageSchema = z.object({
  file_name: z.string().min(1, vm.file.nameRequired()),
  file_type: z.string().min(1, vm.file.typeRequired()),
  file_size: z.number({ invalid_type_error: vm.file.sizeMustBeNumber() }),
  url: z.string().url(vm.url.invalid()),
  app_url: z.string().url(vm.url.appUrlInvalid()).optional(),
  file_hash: z.string().optional(),
});

const updateImageSchema = createImageSchema
  .extend({
    deleted_at: z.string().optional(),
    archived_at: z.string().optional(),
  })
  .partial()
  .refine(data => Object.keys(data).length > 0 && Object.values(data).some(v => v !== undefined), {
    message: vm.general.atLeastOneField(),
    path: [], // Applies to the whole object
  });

const deleteImageSchema = z.object({
  ids: z.array(z.number().int()).optional(),
  urls: z.array(z.string()).optional(),
});

// Middleware generators
function zodValidate(schema: z.ZodSchema<any>) {
  return expressAsyncHandler((req: Request, _res: Response, next: NextFunction) => {
    // Get language for translation
    const language = req.getLanguage ? req.getLanguage() : "en";
    const vm = createValidationMessages(language);

    const parseResult = schema.safeParse(req.body);
    if (!parseResult.success) {
      throw new BadRequestError(vm.general.validationFailed(), parseResult.error.errors);
    }
    req.body = parseResult.data; // Optionally assign parsed data
    next();
  });
}

// Exported middlewares
const createImageValidatorMiddleware = zodValidate(createImageSchema);
const updateImageValidatorMiddleware = zodValidate(updateImageSchema);
const deleteImageValidatorMiddleware = zodValidate(deleteImageSchema);

export {
  createImageValidatorMiddleware,
  updateImageValidatorMiddleware,
  deleteImageValidatorMiddleware,
};
