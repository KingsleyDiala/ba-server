import { z } from "zod";
import { Request, Response, NextFunction } from "express";
import expressAsyncHandler from "express-async-handler";
import { BadRequestError } from "../../../../src/middleware/appError.js";

// Zod Schemas
const createImageSchema = z.object({
  file_name: z.string().min(1, "file_name is required"),
  file_type: z.string().min(1, "file_type is required"),
  file_size: z.number({ invalid_type_error: "file_size must be a number" }),
  url: z.string().url("url must be a valid URL"),
  app_url: z.string().url("app_url must be a valid URL").optional(),
  file_hash: z.string().optional(),
});

const updateImageSchema = createImageSchema
  .extend({
    deleted_at: z.string().optional(),
    archived_at: z.string().optional(),
  })
  .partial()
  .refine(
    (data) =>
      Object.keys(data).length > 0 &&
      Object.values(data).some((v) => v !== undefined),
    {
      message: "At least one field must be provided for update.",
      path: [], // Applies to the whole object
    }
  );

const deleteImageSchema = z.object({
  ids: z.array(z.number().int()).optional(),
  urls: z.array(z.string()).optional(),
});

// Middleware generators
function zodValidate(schema: z.ZodSchema<any>) {
  return expressAsyncHandler(
    (req: Request, _res: Response, next: NextFunction) => {
      const parseResult = schema.safeParse(req.body);
      if (!parseResult.success) {
        throw new BadRequestError(
          "Fields validation error.",
          parseResult.error.errors
        );
      }
      req.body = parseResult.data; // Optionally assign parsed data
      next();
    }
  );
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
