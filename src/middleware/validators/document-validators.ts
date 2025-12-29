import { Request, Response, NextFunction } from "express";
import { z, ZodSchema } from "zod";
import expressAsyncHandler from "express-async-handler";
import { createValidationMessages } from "../../utils/validation-translation-helper.js";
import { DocumentType, DocumentTemplateStatus, DocumentPriority } from "@prisma/client";

// =============================================================================
// TYPES
// =============================================================================

type ValidationMessages = ReturnType<typeof createValidationMessages>;

// =============================================================================
// SCHEMA FACTORY
// Creates all document-related validation schemas with localized messages
// =============================================================================

function createDocumentValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // ---------------------------------------------------------------------------
  // TEMPLATE SCHEMAS
  // ---------------------------------------------------------------------------

  const createTemplateSchema = z.object({
    name: z.string().min(1, vm.general.requiredField()).max(200, vm.general.maxLength(200)),
    description: z.string().max(500, vm.general.maxLength(500)).optional(),
    document_type: z.nativeEnum(DocumentType, {
      errorMap: () => ({ message: "Invalid document type" }),
    }),
    template_content: z
      .object({})
      .passthrough()
      .refine(val => val && typeof val === "object", vm.general.requiredField()),
    template_variables: z.record(z.any()).optional(),
    version: z
      .string()
      .min(1, vm.general.requiredField())
      .max(20, vm.general.maxLength(20))
      .optional(),
    is_required: z.boolean().optional(),
    legal_basis: z.string().max(500, vm.general.maxLength(500)).optional(),
    retention_period_days: z
      .number()
      .int()
      .min(1, "Retention period must be at least 1 day")
      .max(36500, "Retention period cannot exceed 100 years")
      .optional(),
    auto_generate: z.boolean().optional(),
    requires_signature: z.boolean().optional(),
    priority: z
      .nativeEnum(DocumentPriority, {
        errorMap: () => ({ message: "Invalid priority level" }),
      })
      .optional(),
    status: z
      .nativeEnum(DocumentTemplateStatus, {
        errorMap: () => ({ message: "Invalid document template status" }),
      })
      .optional(),
    branch_ids: z.array(z.string()).optional(),
    applicable_classes: z.array(z.string()).optional(),
  });

  const updateTemplateSchema = z.object({
    name: z
      .string()
      .min(1, vm.general.requiredField())
      .max(200, vm.general.maxLength(200))
      .optional(),
    description: z.string().max(500, vm.general.maxLength(500)).optional(),
    template_content: z
      .object({})
      .passthrough()
      .refine(val => val && typeof val === "object", vm.general.requiredField())
      .optional(),
    template_variables: z.record(z.any()).optional(),
    version: z
      .string()
      .min(1, vm.general.requiredField())
      .max(20, vm.general.maxLength(20))
      .optional(),
    status: z
      .nativeEnum(DocumentTemplateStatus, {
        errorMap: () => ({ message: "Invalid template status" }),
      })
      .optional(),
    is_required: z.boolean().optional(),
    legal_basis: z.string().max(500, vm.general.maxLength(500)).optional(),
    retention_period_days: z
      .number()
      .int()
      .min(1, "Retention period must be at least 1 day")
      .max(36500, "Retention period cannot exceed 100 years")
      .optional(),
    auto_generate: z.boolean().optional(),
    requires_signature: z.boolean().optional(),
    priority: z
      .nativeEnum(DocumentPriority, {
        errorMap: () => ({ message: "Invalid priority level" }),
      })
      .optional(),
    applicable_classes: z.array(z.string()).optional(),
    branch_ids: z.array(z.string()).optional(),
  });

  const previewTemplateSchema = z.object({
    sample_data: z.record(z.any()).optional(),
    format: z.enum(["pdf", "html"]).optional().default("pdf"),
    options: z
      .object({
        page_size: z.enum(["A4", "Letter"]).optional().default("A4"),
        orientation: z.enum(["portrait", "landscape"]).optional().default("portrait"),
        include_page_numbers: z.boolean().optional().default(true),
      })
      .optional(),
  });

  // ---------------------------------------------------------------------------
  // DOCUMENT GENERATION SCHEMAS
  // ---------------------------------------------------------------------------

  const generateDocumentSchema = z.object({
    student_id: z.string(),
    template_id: z.string().uuid(vm.id.uuidRequired()),
    variables_data: z.record(z.any()),
    notes: z.string().max(1000, vm.general.maxLength(1000)).optional(),
  });

  const generateDocumentByTypeSchema = z.object({
    variables_data: z.record(z.any()).optional(),
    notes: z.string().max(1000, vm.general.maxLength(1000)).optional(),
  });

  const generateDocumentParamsSchema = z.object({
    documentType: z.nativeEnum(DocumentType, {
      errorMap: () => ({ message: "Invalid document type" }),
    }),
    studentId: z.string(),
  });

  const autoGenerateSchema = z.object({
    document_types: z
      .array(
        z.nativeEnum(DocumentType, {
          errorMap: () => ({ message: "Invalid document type" }),
        })
      )
      .optional(),
  });

  // ---------------------------------------------------------------------------
  // ID PARAMETER SCHEMAS
  // ---------------------------------------------------------------------------

  const documentIdSchema = z.object({
    id: z.string().uuid(vm.id.uuidRequired()),
  });

  const studentIdSchema = z.object({
    studentId: z.string(),
  });

  return {
    createTemplateSchema,
    updateTemplateSchema,
    previewTemplateSchema,
    generateDocumentSchema,
    generateDocumentByTypeSchema,
    generateDocumentParamsSchema,
    autoGenerateSchema,
    documentIdSchema,
    studentIdSchema,
  };
}

// =============================================================================
// HELPER FUNCTIONS
// Reusable utilities to reduce code duplication
// =============================================================================

/**
 * Get language from request with fallback to English
 */
function getLanguage(req: Request): string {
  return req.getLanguage?.() || "en";
}

/**
 * Create standardized validation error response
 */
function createValidationErrorResponse(error: z.ZodError, vm: ValidationMessages) {
  return {
    success: false,
    message: error.errors[0]?.message || vm.general.validationFailed(),
    errors: error.errors,
  };
}

/**
 * Handle Zod validation errors and send response
 */
function handleZodError(error: unknown, req: Request, res: Response, next: NextFunction): void {
  if (error instanceof z.ZodError) {
    const language = getLanguage(req);
    const vm = createValidationMessages(language);
    res.status(400).json(createValidationErrorResponse(error, vm));
    return;
  }
  next(error);
}

/**
 * Convert string values to appropriate types for template body fields
 */
function normalizeTemplateBody(body: Record<string, unknown>): void {
  // Convert numeric fields
  if (body.retention_period_days !== undefined) {
    body.retention_period_days = Number(body.retention_period_days);
  }

  // Convert boolean fields
  const booleanFields = ["is_required", "auto_generate", "requires_signature"];
  for (const field of booleanFields) {
    if (body[field] !== undefined) {
      body[field] = body[field] === "true" || body[field] === true;
    }
  }
}

/**
 * Factory function to create validation middleware from a schema
 */
function createValidationMiddleware<T extends ZodSchema>(
  getSchema: (language: string) => T,
  options: {
    target?: "body" | "params" | "query";
    normalize?: (body: Record<string, unknown>) => void;
  } = {}
) {
  const { target = "body", normalize } = options;

  return expressAsyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = getLanguage(req);
      const schema = getSchema(language);

      // Apply normalization if provided
      if (normalize && target === "body") {
        normalize(req.body);
      }

      // Validate appropriate request property
      const dataToValidate =
        target === "body" ? req.body : target === "params" ? req.params : req.query;
      schema.parse(dataToValidate);

      next();
    } catch (error) {
      handleZodError(error, req, res, next);
    }
  });
}

// =============================================================================
// TEMPLATE VALIDATION MIDDLEWARE
// =============================================================================

/**
 * Validation middleware for creating document templates
 */
export const validateCreateTemplate = createValidationMiddleware(
  language => createDocumentValidationSchemas(language).createTemplateSchema,
  { target: "body", normalize: normalizeTemplateBody }
);

/**
 * Validation middleware for updating document templates
 */
export const validateUpdateTemplate = createValidationMiddleware(
  language => createDocumentValidationSchemas(language).updateTemplateSchema,
  { target: "body", normalize: normalizeTemplateBody }
);

/**
 * Validation middleware for preview document template
 */
export const validatePreviewTemplate = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = getLanguage(req);
      const { previewTemplateSchema, documentIdSchema } = createDocumentValidationSchemas(language);

      // Validate URL parameters
      documentIdSchema.parse(req.params);

      // Validate request body (optional for preview)
      if (req.body && Object.keys(req.body).length > 0) {
        previewTemplateSchema.parse(req.body);
      }

      next();
    } catch (error) {
      handleZodError(error, req, res, next);
    }
  }
);

// =============================================================================
// DOCUMENT GENERATION VALIDATION MIDDLEWARE
// =============================================================================

/**
 * Validation middleware for generating documents
 */
export const validateGenerateDocument = createValidationMiddleware(
  language => createDocumentValidationSchemas(language).generateDocumentSchema
);

/**
 * Validation middleware for generate document by type request body
 */
export const validateGenerateDocumentByType = createValidationMiddleware(
  language => createDocumentValidationSchemas(language).generateDocumentByTypeSchema
);

/**
 * Validation middleware for generate document URL parameters
 */
export const validateGenerateDocumentParams = createValidationMiddleware(
  language => createDocumentValidationSchemas(language).generateDocumentParamsSchema,
  { target: "params" }
);

/**
 * Validation middleware for auto-generate documents request body
 */
export const validateAutoGenerate = createValidationMiddleware(
  language => createDocumentValidationSchemas(language).autoGenerateSchema
);

// =============================================================================
// ID PARAMETER VALIDATION MIDDLEWARE
// =============================================================================

/**
 * Validation middleware for document ID parameters
 */
export const validateDocumentId = createValidationMiddleware(
  language => createDocumentValidationSchemas(language).documentIdSchema,
  { target: "params" }
);

/**
 * Validation middleware for student ID parameters
 */
export const validateStudentId = createValidationMiddleware(
  language => createDocumentValidationSchemas(language).studentIdSchema,
  { target: "params" }
);

// =============================================================================
// QUERY VALIDATION MIDDLEWARE
// =============================================================================

/**
 * Validation middleware for document query filters
 */
export const validateDocumentQuery = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const querySchema = z.object({
        student_id: z.string().uuid().optional(),
        template_id: z.string().uuid().optional(),
        document_type: z
          .enum([
            "TRAINING_CONTRACT",
            "TERMS_AND_CONDITIONS",
            "TRAINING_CERTIFICATE",
            "EXAM_APPLICATION",
            "DATA_PROTECTION",
            "CONSENT_FORM",
            "COST_ESTIMATE",
            "INVOICE",
            "CERTIFICATE",
            "OTHER",
          ])
          .optional(),
        status: z
          .enum(["DRAFT", "GENERATED", "SIGNED", "COMPLETED", "ARCHIVED", "EXPIRED"])
          .optional(),
        branch_id: z.string().uuid().optional(),
        created_from: z.string().datetime().optional(),
        created_to: z.string().datetime().optional(),
        expires_from: z.string().datetime().optional(),
        expires_to: z.string().datetime().optional(),
        page: z.coerce.number().int().min(1).optional(),
        limit: z.coerce.number().int().min(1).max(100).optional(),
      });

      querySchema.parse(req.query);
      next();
    } catch (error) {
      handleZodError(error, req, res, next);
    }
  }
);

/**
 * Validation middleware for getting student documents
 */
export const validateGetStudentDocuments = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const paramsSchema = z.object({
        studentId: z.string(),
      });

      const querySchema = z.object({
        status: z
          .enum(["DRAFT", "GENERATED", "SIGNED", "COMPLETED", "ARCHIVED", "EXPIRED"])
          .optional(),
        page: z
          .union([z.string(), z.number()])
          .transform(val => (typeof val === "string" ? parseInt(val, 10) : val))
          .pipe(z.number().int().min(1))
          .optional(),
        limit: z
          .union([z.string(), z.number()])
          .transform(val => (typeof val === "string" ? parseInt(val, 10) : val))
          .pipe(z.number().int().min(1).max(100))
          .optional(),
      });

      paramsSchema.parse(req.params);
      querySchema.parse(req.query);

      next();
    } catch (error) {
      handleZodError(error, req, res, next);
    }
  }
);

// =============================================================================
// SIGNATURE VALIDATION MIDDLEWARE
// =============================================================================

/**
 * Validation middleware for signature file uploads
 * Supports both file uploads (multipart/form-data) and base64 strings (JSON body for React Native)
 */
export const validateSignatureUpload = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

      // Check for base64 signature in JSON body (React Native support)
      if (req.body?.signature && typeof req.body.signature === "string") {
        const base64Data = req.body.signature.replace(/^data:image\/\w+;base64,/, "");

        if (!base64Data || base64Data.length === 0) {
          res.status(400).json({
            success: false,
            message: "Signature data is empty",
          });
          return;
        }

        // Validate base64 size (base64 is ~33% larger than binary)
        const estimatedSize = (base64Data.length * 3) / 4;
        if (estimatedSize > MAX_FILE_SIZE) {
          res.status(400).json({
            success: false,
            message: "Signature file size cannot exceed 5MB",
          });
          return;
        }

        next();
        return;
      }

      // Check for file upload (express-fileupload)
      if (!req.files || !req.files.signature) {
        res.status(400).json({
          success: false,
          message: "Signature file is required",
        });
        return;
      }

      const signatureFile = Array.isArray(req.files.signature)
        ? req.files.signature[0]
        : req.files.signature;

      // Validate file type
      if (!signatureFile.mimetype.startsWith("image/")) {
        res.status(400).json({
          success: false,
          message: "Signature file must be an image",
        });
        return;
      }

      // Validate file size
      if (signatureFile.size > MAX_FILE_SIZE) {
        res.status(400).json({
          success: false,
          message: "Signature file size cannot exceed 5MB",
        });
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  }
);

// =============================================================================
// STUDENT DOCUMENT VALIDATION MIDDLEWARE
// =============================================================================

/**
 * Validation middleware for student document signing parameters
 */
export const validateStudentDocumentParams = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = getLanguage(req);
      const vm = createValidationMessages(language);

      const paramsSchema = z.object({
        studentId: z.string(),
        documentId: z.string().uuid(vm.id.uuidRequired()),
      });

      paramsSchema.parse(req.params);
      next();
    } catch (error) {
      handleZodError(error, req, res, next);
    }
  }
);
