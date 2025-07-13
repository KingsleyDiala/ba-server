import { NextFunction, Request, Response } from "express";
import { BadRequestError } from "../../../../src/middleware/appError.js";
import { z } from "zod";

// Zod schemas
const updateFileSchema = z.object({
  fileId: z.string().min(1, "fileId is required"),
});

// Validation middleware
export function validateUploadFile(
  req: Request,
  _: Response,
  next: NextFunction
) {
  // Only check for file presence, as file is in req.files
  if (!req.files || !req.files.file) {
    throw new BadRequestError("No file uploaded");
  }
  next();
}

export function validateUpdateFile(
  req: Request,
  _: Response,
  next: NextFunction
) {
  const result = updateFileSchema.safeParse(req.params);
  if (!result.success) {
    throw new BadRequestError(result.error.message);
  }
  if (!req.files || !req.files.file) {
    throw new BadRequestError("No file uploaded");
  }
  next();
}
