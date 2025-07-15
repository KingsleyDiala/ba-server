import { NextFunction, Request, Response } from "express";
import { BadRequestError } from "../../../../src/middleware/appError.js";
import { z } from "zod";

// Zod schemas
const updateFileSchema = z.object({
  id: z.string().min(1, "id is required"),
});
const deleteFilesSchema = z.object({
  fileIds: z.array(z.string().min(1)).min(1),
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

export function validateDeleteFiles(
  req: Request,
  res: Response,
  next: NextFunction
) {
  // For multiple deletions via body
  if (Array.isArray(req.body.fileIds)) {
    const result = deleteFilesSchema.safeParse({ fileIds: req.body.fileIds });
    if (!result.success) {
      return res.status(400).json({ error: result.error.errors });
    }
  } else if (req.params.fileId) {
    // For single deletion via param
    if (typeof req.params.fileId !== "string" || !req.params.fileId) {
      return res.status(400).json({ error: "Invalid fileId" });
    }
  } else {
    return res.status(400).json({ error: "No fileId(s) provided" });
  }
  next();
}
