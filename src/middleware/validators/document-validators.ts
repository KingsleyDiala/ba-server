import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import expressAsyncHandler from "express-async-handler";
import { createValidationMessages } from "../../utils/validation-translation-helper.js";
import { DocumentType, DocumentTemplateStatus, DocumentPriority } from "@prisma/client";

// Create document validation schemas with dynamic translation
function createDocumentValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Document template creation schema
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

  // Update document template schema (all fields optional except validation)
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

  // Generate document schema (for direct template ID generation)
  const generateDocumentSchema = z.object({
    student_id: z.string(),
    template_id: z.string().uuid(vm.id.uuidRequired()),
    variables_data: z.record(z.any()),
    notes: z.string().max(1000, vm.general.maxLength(1000)).optional(),
  });

  // Generate document by type schema (for auto-template selection)
  const generateDocumentByTypeSchema = z.object({
    variables_data: z.record(z.any()).optional(),
    notes: z.string().max(1000, vm.general.maxLength(1000)).optional(),
  });

  // Document ID parameter schema
  const documentIdSchema = z.object({
    id: z.string().uuid(vm.id.uuidRequired()),
  });

  // Student ID parameter schema
  const studentIdSchema = z.object({
    studentId: z.string(),
  });

  // Preview document template schema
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

  // Auto-generate documents schema
  const autoGenerateSchema = z.object({
    document_types: z
      .array(
        z.nativeEnum(DocumentType, {
          errorMap: () => ({ message: "Invalid document type" }),
        })
      )
      .optional(),
  });

  // Generate document params schema (for URL parameters)
  const generateDocumentParamsSchema = z.object({
    documentType: z.nativeEnum(DocumentType, {
      errorMap: () => ({ message: "Invalid document type" }),
    }),
    studentId: z.string(),
  });

  // Export schemas for reuse if needed
  return {
    createTemplateSchema,
    updateTemplateSchema,
    generateDocumentSchema,
    generateDocumentByTypeSchema,
    documentIdSchema,
    studentIdSchema,
    previewTemplateSchema,
    autoGenerateSchema,
    generateDocumentParamsSchema,
  };
}

/**
 * Validation middleware for creating document templates
 */
export const validateCreateTemplate = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { createTemplateSchema } = createDocumentValidationSchemas(language);

      // Convert numeric fields if they come as strings
      if (req.body.retention_period_days !== undefined) {
        req.body.retention_period_days = Number(req.body.retention_period_days);
      }

      // Convert boolean fields
      if (req.body.is_required !== undefined) {
        req.body.is_required = req.body.is_required === "true" || req.body.is_required === true;
      }
      if (req.body.auto_generate !== undefined) {
        req.body.auto_generate =
          req.body.auto_generate === "true" || req.body.auto_generate === true;
      }
      if (req.body.requires_signature !== undefined) {
        req.body.requires_signature =
          req.body.requires_signature === "true" || req.body.requires_signature === true;
      }

      createTemplateSchema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const language = req.getLanguage?.() || "en";
        const vm = createValidationMessages(language);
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

/**
 * Validation middleware for updating document templates
 */
export const validateUpdateTemplate = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { updateTemplateSchema } = createDocumentValidationSchemas(language);

      // Convert numeric fields if they come as strings
      if (req.body.retention_period_days !== undefined) {
        req.body.retention_period_days = Number(req.body.retention_period_days);
      }

      // Convert boolean fields
      if (req.body.is_required !== undefined) {
        req.body.is_required = req.body.is_required === "true" || req.body.is_required === true;
      }
      if (req.body.auto_generate !== undefined) {
        req.body.auto_generate =
          req.body.auto_generate === "true" || req.body.auto_generate === true;
      }
      if (req.body.requires_signature !== undefined) {
        req.body.requires_signature =
          req.body.requires_signature === "true" || req.body.requires_signature === true;
      }

      updateTemplateSchema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const language = req.getLanguage?.() || "en";
        const vm = createValidationMessages(language);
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

/**
 * Validation middleware for generating documents
 */
export const validateGenerateDocument = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { generateDocumentSchema } = createDocumentValidationSchemas(language);

      generateDocumentSchema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const language = req.getLanguage?.() || "en";
        const vm = createValidationMessages(language);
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

/**
 * Validation middleware for generate document by type request body
 */
export const validateGenerateDocumentByType = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { generateDocumentByTypeSchema } = createDocumentValidationSchemas(language);

      generateDocumentByTypeSchema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const language = req.getLanguage?.() || "en";
        const vm = createValidationMessages(language);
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

/**
 * Validation middleware for generate document URL parameters
 */
export const validateGenerateDocumentParams = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { generateDocumentParamsSchema } = createDocumentValidationSchemas(language);

      generateDocumentParamsSchema.parse(req.params);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const language = req.getLanguage?.() || "en";
        const vm = createValidationMessages(language);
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

/**
 * Validation middleware for document ID parameters
 */
export const validateDocumentId = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { documentIdSchema } = createDocumentValidationSchemas(language);

      documentIdSchema.parse(req.params);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const language = req.getLanguage?.() || "en";
        const vm = createValidationMessages(language);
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

/**
 * Validation middleware for student ID parameters
 */
export const validateStudentId = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { studentIdSchema } = createDocumentValidationSchemas(language);

      studentIdSchema.parse(req.params);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const language = req.getLanguage?.() || "en";
        const vm = createValidationMessages(language);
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

/**
 * Validation middleware for auto-generate documents request body
 */
export const validateAutoGenerate = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { autoGenerateSchema } = createDocumentValidationSchemas(language);

      autoGenerateSchema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const language = req.getLanguage?.() || "en";
        const vm = createValidationMessages(language);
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

/**
 * Validation middleware for signature file uploads
 */
export const validateSignatureUpload = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Check if files exist (express-fileupload)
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

      // Validate file size (5MB limit)
      if (signatureFile.size > 5 * 1024 * 1024) {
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
            "AUSBILDUNGSVERTRAG",
            "AGB",
            "AUSBILDUNGSNACHWEIS",
            "PRUEFUNGSANTRAG",
            "DATENSCHUTZ",
            "EINVERSTAENDNISERKLAERUNG",
            "KOSTENVORANSCHLAG",
            "RECHNUNG",
            "BESCHEINIGUNG",
            "SONSTIGES",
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
      if (error instanceof z.ZodError) {
        const language = req.getLanguage?.() || "en";
        const vm = createValidationMessages(language);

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

/**
 * Validation middleware for student document signing parameters
 */
export const validateStudentDocumentParams = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = req.getLanguage?.() || "en";
      const vm = createValidationMessages(language);

      const paramsSchema = z.object({
        studentId: z.string(),
        documentId: z.string().uuid(vm.id.uuidRequired()),
      });

      paramsSchema.parse(req.params);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const language = req.getLanguage?.() || "en";
        const vm = createValidationMessages(language);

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

/**
 * Validation middleware for getting student documents
 */
export const validateGetStudentDocuments = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Validate params
      const paramsSchema = z.object({
        studentId: z.string(),
      });

      // Validate query parameters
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
      if (error instanceof z.ZodError) {
        const language = req.getLanguage?.() || "en";
        const vm = createValidationMessages(language);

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

/**
 * Validation middleware for preview document template
 */
export const validatePreviewTemplate = expressAsyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = req.getLanguage?.() || "en";
      const { previewTemplateSchema, documentIdSchema } = createDocumentValidationSchemas(language);

      // Validate URL parameters
      documentIdSchema.parse(req.params);

      // Validate request body (optional for preview)
      if (req.body && Object.keys(req.body).length > 0) {
        previewTemplateSchema.parse(req.body);
      }

      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const language = req.getLanguage?.() || "en";
        const vm = createValidationMessages(language);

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
