import { NextFunction, Request, Response } from "express";
import { BadRequestError } from "@/middleware/appError.js";
import { z } from "zod";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// Get validation messages for default language (will be overridden in middleware)
const vm = createValidationMessages("en");

// Zod schemas
const updateFileSchema = z.object({
  id: z.string().min(1, vm.id.required()),
});
const deleteFilesSchema = z.object({
  fileIds: z.array(z.string().min(1)).min(1, vm.id.atLeastOneRequired()),
});

// Validation middleware
export function validateUploadFile(req: Request, _: Response, next: NextFunction) {
  // Get language for translation
  const language = req.getLanguage ? req.getLanguage() : "en";
  const vm = createValidationMessages(language);

  // Only check for file presence, as file is in req.files
  if (!req.files || !req.files.file) {
    throw new BadRequestError(vm.file.nameRequired());
  }
  next();
}

export function validateUpdateFile(req: Request, _: Response, next: NextFunction) {
  // Get language for translation
  const language = req.getLanguage ? req.getLanguage() : "en";
  const vm = createValidationMessages(language);

  const result = updateFileSchema.safeParse(req.params);
  if (!result.success) {
    throw new BadRequestError(vm.general.validationFailed());
  }
  if (!req.files || !req.files.file) {
    throw new BadRequestError(vm.file.nameRequired());
  }
  next();
}

export function validateDeleteFiles(req: Request, res: Response, next: NextFunction) {
  // Get language for translation
  const language = req.getLanguage ? req.getLanguage() : "en";
  const vm = createValidationMessages(language);

  // For single deletion via URL parameter (DELETE /files/:fileId)
  if (req.params.fileId) {
    const fileId = req.params.fileId;
    if (!fileId || typeof fileId !== "string") {
      return res.status(400).json({
        success: false,
        message: vm.file.invalidFileId(),
      });
    }
    return next();
  }

  // For multiple deletions via body
  if (Array.isArray(req.body.fileIds)) {
    const result = deleteFilesSchema.safeParse({ fileIds: req.body.fileIds });
    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: vm.general.validationFailed(),
        errors: result.error.errors,
      });
    }
    return next();
  }

  // For single deletion via query parameter
  const fileId = req.query.fileId;
  if (typeof fileId === "string") {
    if (!fileId) {
      return res.status(400).json({
        success: false,
        message: vm.file.invalidFileId(),
      });
    }
    return next();
  }

  return res.status(400).json({
    success: false,
    message: vm.file.invalidFileId(),
  });
}
