import expressAsyncHandler from "express-async-handler";
import { UploadedFile } from "express-fileupload";
import { z } from "zod";
import { createValidationMessages } from "../../utils/validation-translation-helper.js";

/**
 * Generic validation middleware for common operations
 */

// Get validation messages for default language (will be overridden in middleware)
const vm = createValidationMessages("en");

// Zod schemas
const updateSchema = z
  .object({
    id: z.string().uuid(vm.id.uuidRequired()).optional(),
  })
  .passthrough();

const deleteSchema = z.object({
  id: z.string().uuid(vm.id.uuidRequired()),
});

const bulkDeleteSchema = z.object({
  ids: z.array(z.string().min(1)).min(1),
});

const ticketSchema = z.object({
  title: z.string().max(200, vm.general.maxLength(200)),
  description: z.string().max(1000, vm.description.maxLength(1000)).optional(),
  priority: z.string().max(20, vm.general.maxLength(20)).optional(),
  status: z.string().max(20, vm.status.maxLength(20)).optional(),
  category: z.string().max(100, vm.general.maxLength(100)).optional(),
});

function zodValidate(schema) {
  return expressAsyncHandler((req, res, next) => {
    // Get language for translation
    const language = req.getLanguage ? req.getLanguage() : "en";
    const vm = createValidationMessages(language);

    // Validate body
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        success: false,
        message: vm.general.validationFailed(),
        errors: result.error.errors,
      });
      return;
    }

    // Validate req.files for image type if present (express-fileupload)
    let imageFile: UploadedFile;
    if (req.files && typeof req.files === "object") {
      for (const key in req.files) {
        const file = req.files[key];
        // express-fileupload: file can be single file or array of files
        if (Array.isArray(file)) {
          const found = file.find(f => f.mimetype && f.mimetype.startsWith("image/"));
          if (found) {
            imageFile = found;
            break;
          }
        } else if (file.mimetype && file.mimetype.startsWith("image/")) {
          imageFile = file;
          break;
        }
      }
    }

    // Attach imageFile to body if found
    req.body = imageFile ? { ...result.data, imageFile } : result.data;
    next();
  });
}

export const updateValidatorMiddleware = zodValidate(updateSchema);
export const deleteValidatorMiddleware = zodValidate(deleteSchema);
export const bulkDeleteValidatorMiddleware = zodValidate(bulkDeleteSchema);
export const registerTicketValidatorMiddleware = zodValidate(ticketSchema);
