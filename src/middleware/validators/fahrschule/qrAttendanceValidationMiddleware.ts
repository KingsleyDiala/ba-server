import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// QR token: 64-character hex string
const QR_TOKEN_LENGTH = 64;
// Max signature base64 size: ~500KB
const MAX_SIGNATURE_BASE64_LENGTH = 700_000;

function createQrAttendanceSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  const studentSelfSignSchema = z.object({
    qrToken: z
      .string()
      .length(QR_TOKEN_LENGTH, vm.general.invalidFormat())
      .regex(/^[0-9a-f]+$/i, vm.general.invalidFormat()),
    signatureBase64: z
      .string()
      .min(1, vm.file.signatureRequired())
      .max(MAX_SIGNATURE_BASE64_LENGTH, vm.file.fileTooLarge("500KB")),
  });

  return { studentSelfSignSchema, vm };
}

/**
 * Validates the student self-sign request body:
 * - qrToken: 64-char hex string
 * - signatureBase64: non-empty, max ~500KB
 */
export const studentSelfSignValidatorMiddleware = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { studentSelfSignSchema, vm } = createQrAttendanceSchemas(language);

  try {
    studentSelfSignSchema.parse(req.body);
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
