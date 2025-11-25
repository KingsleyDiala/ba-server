import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import expressAsyncHandler from "express-async-handler";
import { createValidationMessages } from "../../utils/validation-translation-helper.js";
import { StudentDocumentStatus } from "@prisma/client";
import { BadRequestError } from "../appError.js";

// Create student validation schemas with dynamic translation
function createStudentValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Student registration schema
  const registerStudentSchema = z.object({
    body: z.object({
      email: z.string().email(vm.email.invalid()),
      password: z.string().min(8, vm.password.minLength(8)),
      first_name: z.string().min(1, vm.general.requiredField()).max(100, vm.general.maxLength(100)),
      last_name: z.string().min(1, vm.general.requiredField()).max(100, vm.general.maxLength(100)),
      middle_name: z.string().max(100, vm.general.maxLength(100)).optional(),
      telephone: z.string().min(1, vm.general.requiredField()).max(20, vm.general.maxLength(20)),
      address: z.string().min(1, vm.general.requiredField()).max(500, vm.general.maxLength(500)),
      city: z.string().min(1, vm.general.requiredField()).max(100, vm.general.maxLength(100)),
      postcode: z.string().min(1, vm.general.requiredField()).max(10, vm.general.maxLength(10)),
      birthday: z.string().min(1, vm.general.requiredField()),
      gender: z.enum(["male", "female", "other"], {
        errorMap: () => ({ message: vm.general.invalidFormat() }),
      }),
    }),
  });

  // Student update schema
  const updateStudentSchema = z.object({
    params: z.object({
      id: z.string().uuid(vm.id.uuidRequired()),
    }),
    body: z.object({
      email: z.string().email(vm.email.invalid()).optional(),
      first_name: z
        .string()
        .min(1, vm.general.requiredField())
        .max(100, vm.general.maxLength(100))
        .optional(),
      last_name: z
        .string()
        .min(1, vm.general.requiredField())
        .max(100, vm.general.maxLength(100))
        .optional(),
      middle_name: z.string().max(100, vm.general.maxLength(100)).optional(),
      telephone: z
        .string()
        .min(1, vm.general.requiredField())
        .max(20, vm.general.maxLength(20))
        .optional(),
      address: z
        .string()
        .min(1, vm.general.requiredField())
        .max(500, vm.general.maxLength(500))
        .optional(),
      city: z
        .string()
        .min(1, vm.general.requiredField())
        .max(100, vm.general.maxLength(100))
        .optional(),
      postcode: z
        .string()
        .min(1, vm.general.requiredField())
        .max(10, vm.general.maxLength(10))
        .optional(),
      birthday: z.string().optional(),
      gender: z
        .enum(["male", "female", "other"], {
          errorMap: () => ({ message: vm.general.invalidFormat() }),
        })
        .optional(),
    }),
  });

  // Get student schema
  const getStudentSchema = z.object({
    params: z.object({
      id: z.string().uuid(vm.id.uuidRequired()),
    }),
    query: z
      .object({
        email: z.string().email(vm.email.invalid()).optional(),
      })
      .optional(),
  });

  // Delete students schema
  const deleteStudentsSchema = z.object({
    body: z.object({
      ids: z.string().min(1, vm.general.requiredField()),
    }),
  });

  // Document generation schema
  const generateDocumentsSchema = z.object({
    params: z.object({
      studentId: z.string().uuid(vm.id.uuidRequired()),
    }),
    body: z.object({
      templateIds: z.array(z.string().uuid(vm.id.uuidRequired())).optional(),
      skipExisting: z.boolean().optional(),
      forceRegenerate: z.boolean().optional(),
      customVariables: z.record(z.any()).optional(),
    }),
  });

  // Generate specific document schema
  const generateSpecificDocumentSchema = z.object({
    params: z.object({
      studentId: z.string().uuid(vm.id.uuidRequired()),
      templateId: z.string().uuid(vm.id.uuidRequired()),
    }),
    body: z.object({
      forceRegenerate: z.boolean().optional(),
      customVariables: z.record(z.any()).optional(),
    }),
  });

  // Sign document schema
  const signDocumentSchema = z.object({
    params: z.object({
      studentId: z.string().uuid(vm.id.uuidRequired()),
      documentId: z.string().uuid(vm.id.uuidRequired()),
    }),
  });

  // Get student documents schema
  const getStudentDocumentsSchema = z.object({
    params: z.object({
      studentId: z.string().uuid(vm.id.uuidRequired()),
    }),
    query: z
      .object({
        status: z.nativeEnum(StudentDocumentStatus).optional(),
        page: z
          .string()
          .optional()
          .transform(val => (val ? parseInt(val) : 1)),
        limit: z
          .string()
          .optional()
          .transform(val => (val ? parseInt(val) : 20)),
      })
      .optional(),
  });

  // Get available instructors schema
  const getAvailableInstructorsSchema = z.object({
    params: z.object({
      id: z.string().uuid(vm.id.uuidRequired()),
    }),
    query: z.object({
      start: z.string().min(1, vm.general.requiredField()),
      end: z.string().min(1, vm.general.requiredField()),
    }),
  });

  // Validate email query parameter schema
  const validateEmailQuerySchema = z.object({
    query: z.object({
      email: z.string().email(vm.email.invalid()),
    }),
  });

  return {
    registerStudentSchema,
    updateStudentSchema,
    getStudentSchema,
    deleteStudentsSchema,
    generateDocumentsSchema,
    generateSpecificDocumentSchema,
    signDocumentSchema,
    getStudentDocumentsSchema,
    getAvailableInstructorsSchema,
    validateEmailQuerySchema,
  };
}

// Generic validation middleware factory
function createValidationMiddleware(
  schemaName: keyof ReturnType<typeof createStudentValidationSchemas>
) {
  return expressAsyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    const language = req.getLanguage ? req.getLanguage() : "en";
    const schemas = createStudentValidationSchemas(language);
    const schema = schemas[schemaName];

    try {
      // Validate the request
      schema.parse({
        body: req.body,
        params: req.params,
        query: req.query,
      });

      next();
    } catch (error: any) {
      if (error.errors) {
        const firstError = error.errors[0];
        throw new BadRequestError(`${firstError.path.join(".")}: ${firstError.message}`);
      }
      throw new BadRequestError(error.message || "Validation failed");
    }
  });
}

// Export specific validation middleware
export const validateRegisterStudent = createValidationMiddleware("registerStudentSchema");
export const validateUpdateStudent = createValidationMiddleware("updateStudentSchema");
export const validateGetStudent = createValidationMiddleware("getStudentSchema");
export const validateDeleteStudents = createValidationMiddleware("deleteStudentsSchema");
export const validateGenerateDocuments = createValidationMiddleware("generateDocumentsSchema");
export const validateGenerateSpecificDocument = createValidationMiddleware(
  "generateSpecificDocumentSchema"
);
export const validateSignDocument = createValidationMiddleware("signDocumentSchema");
export const validateGetStudentDocuments = createValidationMiddleware("getStudentDocumentsSchema");
export const validateGetAvailableInstructors = createValidationMiddleware(
  "getAvailableInstructorsSchema"
);
export const validateStudentEmail = createValidationMiddleware("validateEmailQuerySchema");

// Additional validation helper for file uploads
export const validateSignatureFileUpload = expressAsyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const language = req.getLanguage ? req.getLanguage() : "en";
    const vm = createValidationMessages(language);

    if (!req.files || !req.files.signature) {
      throw new BadRequestError(vm.file.signatureRequired());
    }

    const signatureFile = Array.isArray(req.files.signature)
      ? req.files.signature[0]
      : req.files.signature;

    // Validate file type (images only)
    if (!signatureFile.mimetype.startsWith("image/")) {
      throw new BadRequestError(vm.file.invalidImageType());
    }

    // Validate file size (max 5MB)
    const maxSize = 5 * 1024 * 1024; // 5MB
    if (signatureFile.size > maxSize) {
      throw new BadRequestError(vm.file.tooLarge(5));
    }

    next();
  }
);
