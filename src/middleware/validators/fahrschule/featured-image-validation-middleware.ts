import { z } from "zod";
import { Request, Response, NextFunction } from "express";
import { BadRequestError } from "@/middleware/appError.js";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// Get validation messages for default language (will be overridden in middleware)
const vm = createValidationMessages("en");

const createFeaturedImageSchema = z.object({
  file_id: z.string().uuid({ message: vm.id.uuidRequired() }),
});

const updateFeaturedImageSchema = z.object({
  file_id: z.string().uuid({ message: vm.id.uuidRequired() }),
});

const idParamSchema = z.object({
  id: z.string().uuid({ message: vm.id.uuidRequired() }),
});

export function validateCreateFeaturedImage(req: Request, _: Response, next: NextFunction) {
  try {
    createFeaturedImageSchema.parse(req.body);
    next();
  } catch (err) {
    const language = req.getLanguage ? req.getLanguage() : "en";
    const vm = createValidationMessages(language);
    throw new BadRequestError(vm.general.validationFailed(), err.errors || err.message);
  }
}

export function validateUpdateFeaturedImage(req: Request, _: Response, next: NextFunction) {
  try {
    updateFeaturedImageSchema.parse(req.body);
    next();
  } catch (err) {
    const language = req.getLanguage ? req.getLanguage() : "en";
    const vm = createValidationMessages(language);
    throw new BadRequestError(vm.general.validationFailed(), err.errors || err.message);
  }
}

export function validateFeaturedImageIdParam(req: Request, _: Response, next: NextFunction) {
  try {
    idParamSchema.parse(req.params);
    next();
  } catch (err) {
    const language = req.getLanguage ? req.getLanguage() : "en";
    const vm = createValidationMessages(language);
    throw new BadRequestError(vm.general.validationFailed(), err.errors || err.message);
  }
}
