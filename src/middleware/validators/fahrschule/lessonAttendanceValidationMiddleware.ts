import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";
import { AttendanceStatus } from "@prisma/client";

// Valid attendance status values
const validStatuses = Object.values(AttendanceStatus);
const statusesString = validStatuses.join(", ");

// Create attendance validation schemas with dynamic translation
function createAttendanceValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Update attendance schema
  const updateAttendanceSchema = z.object({
    status: z
      .enum(validStatuses as [string, ...string[]], {
        errorMap: () => ({
          message: vm.attendance.statusInvalid(statusesString),
        }),
      })
      .optional(),
  });

  // Bulk update attendance schema
  const bulkUpdateAttendanceSchema = z.object({
    updates: z
      .array(
        z.object({
          studentId: z.string().min(1, vm.id.required()).max(36, vm.id.invalidFormat()),
          status: z.enum(validStatuses as [string, ...string[]], {
            errorMap: () => ({
              message: vm.attendance.statusInvalid(statusesString),
            }),
          }),
        })
      )
      .min(1, vm.attendance.atLeastOneUpdateRequired()),
  });

  // Sign attendance schema (no body validation needed, signature is in files)
  const signAttendanceSchema = z.object({}).strict();

  return {
    updateAttendanceSchema,
    bulkUpdateAttendanceSchema,
    signAttendanceSchema,
    vm,
  };
}

// Update attendance validator middleware
export const updateAttendanceValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { updateAttendanceSchema, vm } = createAttendanceValidationSchemas(language);

  try {
    updateAttendanceSchema.parse(req.body);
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

// Bulk update attendances validator middleware
export const bulkUpdateAttendancesValidatorMiddleware = expressAsyncHandler(
  async (req, res, next) => {
    const language = req.getLanguage?.() || "en";
    const { bulkUpdateAttendanceSchema, vm } = createAttendanceValidationSchemas(language);

    try {
      bulkUpdateAttendanceSchema.parse(req.body);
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
  }
);

// Sign attendance validator middleware (validates file presence)
export const signAttendanceValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { vm } = createAttendanceValidationSchemas(language);

  // Check if signature file is present
  if (!req.files || !req.files.signature) {
    res.status(400).json({
      success: false,
      message: vm.file.signatureRequired(),
    });
    return;
  }

  next();
});

// Bulk sign attendances validator middleware
// Validates: signature file present + studentIds JSON array in body
export const bulkSignAttendancesValidatorMiddleware = expressAsyncHandler(
  async (req, res, next) => {
    const language = req.getLanguage?.() || "en";
    const { vm } = createAttendanceValidationSchemas(language);

    // Check if signature file is present
    if (!req.files || !req.files.signature) {
      res.status(400).json({
        success: false,
        message: vm.file.signatureRequired(),
      });
      return;
    }

    // Parse studentIds from JSON string (multipart form data sends strings)
    let studentIds: string[];
    try {
      studentIds =
        typeof req.body.studentIds === "string"
          ? JSON.parse(req.body.studentIds)
          : req.body.studentIds;
    } catch {
      res.status(400).json({
        success: false,
        message: vm.general.invalidFormat(),
      });
      return;
    }

    // Validate studentIds array
    const studentIdsSchema = z
      .array(z.string().min(1, vm.id.required()).max(36, vm.id.invalidFormat()))
      .min(1, vm.attendance.atLeastOneUpdateRequired());

    try {
      studentIdsSchema.parse(studentIds);
      // Replace parsed value back into body for controller
      req.body.studentIds = studentIds;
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
  }
);
