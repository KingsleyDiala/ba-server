import expressAsyncHandler from "express-async-handler";
import { UploadedFile } from "express-fileupload";
import { z } from "zod";

/**
 * Generic validation middleware for common operations
 */

// Zod schemas
const updateSchema = z.object({
  id: z.string().uuid().optional(),
});

const deleteSchema = z.object({
  id: z.string().uuid(),
});

const ticketSchema = z.object({
  title: z.string().max(200),
  description: z.string().max(1000).optional(),
  priority: z.string().max(20).optional(),
  status: z.string().max(20).optional(),
  category: z.string().max(100).optional(),
});

function zodValidate(schema) {
  return expressAsyncHandler((req, res, next) => {
    // Validate body
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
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
export const registerTicketValidatorMiddleware = zodValidate(ticketSchema);
