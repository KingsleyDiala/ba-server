import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllStudentsService,
  getStudentService,
  createStudentService,
  updateStudentService,
  deleteStudentsService,
  getStudentInstructorsService,
  validateStudents,
  getStudentFormDependenciesService,
  validateStudentEmailService,
} from "@/services/db/fahrschule/students.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import { createServiceMessages } from "@/utils/service-translation-helper.js";
import { createTranslationHelpers } from "@/utils/translate.js";
import { UploadedFile } from "express-fileupload";
import { BadRequestError } from "@/middleware/appError.js";
import prisma from "@/prismaClient.js";
import { StudentDocumentStatus } from "@prisma/client";
import { validateDocumentExists, validateTemplateExists } from "../../services/document-service.js";
import {
  GenerateStudentDocumentsRequest,
  GenerateSpecificDocumentRequest,
  DocumentGenerationParams,
  SignDocumentParams,
  StudentDocumentStatusParams,
  GetStudentDocumentsRequest,
} from "@/types/api/studentController.js";

// Helper to transform credit transaction relations for frontend compatibility
// Renames Prisma relation fields to more intuitive names
function transformCreditTransaction(transaction: any) {
  if (!transaction) {
    return transaction;
  }
  const { other_CreditTransaction, CreditTransaction, ...rest } = transaction;
  return {
    ...rest,
    refund_transactions: other_CreditTransaction || [],
    original_transaction: CreditTransaction || null,
  };
}

// Transform all credit transactions in a student object
function transformStudentCreditTransactions(student: any) {
  if (!student) {
    return student;
  }
  if (!student.credit_transactions) {
    return student;
  }

  return {
    ...student,
    credit_transactions: student.credit_transactions.map(transformCreditTransaction),
  };
}

// Transform an array of students
function transformStudents(students: any[]) {
  return students.map(transformStudentCreditTransactions);
}

// @desc        Get students
// route        GET api/v1/students/
// @access      Private
const getStudents: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { search, limit } = req.query;

    const record = await getAllStudentsService({
      search: search as string | undefined,
      limit: limit ? parseInt(limit as string, 10) : undefined,
    });

    // Transform credit transactions for frontend compatibility
    res.status(200).json(transformStudents(record));
  } catch (error) {
    next(error);
  }
});

// @desc        Get student
// route        GET api/v1/students/student/id
// @access      Private
const getStudent: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { email }: { id?: string; email?: string } = req.query;
    const { id } = req.params;
    const language = getLanguageFromReq(req);

    const record = await getStudentService({ id: id, email: email, language });

    // Transform credit transactions for frontend compatibility
    res.status(200).json(transformStudentCreditTransactions(record));
  } catch (error) {
    next(error);
  }
});

// @desc        Register students
// route        POST api/students
// @access      Public
const registerStudent: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const new_image = req.files?.new_image as UploadedFile | undefined;

    // Get account ID from authenticated user for document creation
    const created_by = (req as any).account?.id;
    const language = getLanguageFromReq(req);

    // Create student with data and auto-generate required documents
    // Document generation happens atomically - if it fails, student creation is rolled back
    const student = await createStudentService({
      ...req.body,
      new_image,
      created_by,
      language,
    });

    // Transform credit transactions for frontend compatibility
    res.status(201).json(transformStudentCreditTransactions(student));
  } catch (error) {
    next(error);
  }
});

// @desc        UPDATE students profile
// route        PATCH api/students/student
// @access      private
const updateStudent: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const new_image = req.files?.new_image as UploadedFile | undefined;
    const language = getLanguageFromReq(req);
    const data = { ...req.body, ...(new_image && { new_image }), language };
    const { id } = req.params;

    // Patch student with new data
    const updatedRecord = await updateStudentService(id, data);

    // Transform credit transactions for frontend compatibility
    res.status(200).json(transformStudentCreditTransactions(updatedRecord));
  } catch (error) {
    next(error);
  }
});

// @desc        Delete students/destroy token. Student/s id must be sent in array
// route        DELETE api/students/student
// @access      Public
const deleteStudent: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);

    let idsArray: string[];
    const rawIds = req.body.ids;

    if (Array.isArray(rawIds)) {
      idsArray = rawIds.map(String);
    } else if (typeof rawIds === "string") {
      try {
        idsArray = JSON.parse(rawIds);
      } catch {
        throw new BadRequestError("Invalid ids format - must be a valid JSON array");
      }
      if (!Array.isArray(idsArray)) {
        throw new BadRequestError("Invalid ids format - must be a valid JSON array");
      }
    } else {
      throw new BadRequestError("Invalid ids format - must be a valid JSON array");
    }

    // Delete Record
    const deletedRecord = await deleteStudentsService(idsArray, language);

    res.status(200).json(deletedRecord);
  } catch (error) {
    next(error);
  }
});

// @desc        Get available instructors withing a given time range
// route        GET api/v1/students/id/available-instructors?start=dateString&end=dateString
// @access      Private
const getStudentsInstructorsController: RequestHandler<
  { id: string },
  {},
  {},
  { start: string; end: string }
> = asyncHandler(async (req, res, next) => {
  try {
    const { start, end } = req.query;
    const { id } = req.params;

    const records = await getStudentInstructorsService(id, {
      start: start,
      end: end,
    });

    res.status(200).json(records);
  } catch (error) {
    next(error);
  }
});

// @desc        Get student documents awaiting signature
// route        GET api/v1/students/:studentId/documents
// @access      Private
const getStudentDocumentsController: RequestHandler<
  StudentDocumentStatusParams,
  any,
  {},
  Partial<GetStudentDocumentsRequest>
> = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { studentId } = req.params;
    const { status, page = 1, limit = 20 } = req.query;

    // Import the document service function
    const { getStudentDocuments } = await import("../../services/document-service.js");

    // Get documents for the student
    const filters = {
      student_id: studentId,
      status: (status as StudentDocumentStatus) || undefined,
      page: typeof page === "string" ? parseInt(page) : page,
      limit: typeof limit === "string" ? parseInt(limit) : limit,
    };

    const result = await getStudentDocuments(filters, (req as any).getLanguage?.() || "en");

    res.status(200).json({
      success: true,
      message: rm.student.documentsRetrieved(),
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Generate documents for student (Supports both bulk and specific generation)
// route        POST api/v1/students/:studentId/documents/generate
// @access      Private
const generateStudentDocumentsController: RequestHandler<
  DocumentGenerationParams,
  any,
  GenerateStudentDocumentsRequest
> = asyncHandler(async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const {
      templateIds,
      skipExisting = true,
      forceRegenerate = false,
      customVariables = {},
    } = req.body;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    await validateStudents(studentId, language);
    await validateTemplateExists(templateIds);

    // Get account ID from authenticated user
    const accountId = (req as any).account?.id;

    // Import the document service functions
    const { autoGenerateDocumentsForStudent, generateSpecificDocumentsForStudent } =
      await import("../../services/document-service.js");

    // If templateIds are provided, generate specific documents
    if (templateIds && Array.isArray(templateIds) && templateIds.length > 0) {
      const results = await generateSpecificDocumentsForStudent(studentId, templateIds, {
        skipExisting,
        forceRegenerate,
        customVariables,
        created_by: accountId,
      });

      res.status(201).json({
        success: true,
        message: rm.student.documentsGenerated(),
        data: {
          studentId,
          type: "specific",
          generated: results.generatedDocuments.map(doc => ({
            id: doc.id,
            template_id: doc.template_id,
            document_type: doc.document_type,
            status: doc.status,
            created_at: doc.created_at,
          })),
          skipped: results.skippedDocuments,
          errors: results.errors,
          missingTemplates: results.missingTemplates,
          summary: {
            requested: templateIds.length,
            generated: results.generatedDocuments.length,
            skipped: results.skippedDocuments.length,
            errors: results.errors.length,
            missingTemplates: results.missingTemplates.length,
          },
        },
      });
    } else {
      // Generate all missing documents (original behavior)
      const generatedDocuments = await autoGenerateDocumentsForStudent(studentId, accountId);

      res.status(201).json({
        success: true,
        message: rm.student.documentsGenerated(),
        data: {
          studentId,
          type: "bulk",
          generatedDocuments: generatedDocuments.map(doc => ({
            id: doc.id,
            template_id: doc.template_id,
            document_type: doc.document_type,
            status: doc.status,
            created_at: doc.created_at,
          })),
          count: generatedDocuments.length,
        },
      });
    }
  } catch (error) {
    next(error);
  }
});

// @desc        Generate a specific document for student by template ID
// route        POST api/v1/students/:studentId/documents/generate/:templateId
// @access      Private
const generateSpecificStudentDocumentController: RequestHandler<
  DocumentGenerationParams & { templateId: string },
  any,
  GenerateSpecificDocumentRequest
> = asyncHandler(async (req, res, next) => {
  try {
    const { studentId, templateId } = req.params;
    const { forceRegenerate = false, customVariables = {} } = req.body;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const sm = createServiceMessages(language);

    // Get account ID from authenticated user
    const accountId = (req as any).account?.id;

    // Import the document service function
    const { generateSpecificDocumentsForStudent } =
      await import("../../services/document-service.js");

    // Generate the specific document
    const results = await generateSpecificDocumentsForStudent(studentId, [templateId], {
      skipExisting: !forceRegenerate,
      forceRegenerate,
      customVariables,
      created_by: accountId,
    });

    // Check if the specific document was generated or if there were issues
    if (results.generatedDocuments.length > 0) {
      const document = results.generatedDocuments[0];
      res.status(201).json({
        success: true,
        message: rm.document.documentGenerated(),
        data: {
          studentId,
          templateId,
          document: {
            id: document.id,
            template_id: document.template_id,
            document_type: document.document_type,
            status: document.status,
            created_at: document.created_at,
          },
          wasRegenerated: forceRegenerate,
        },
      });
    } else if (results.skippedDocuments.length > 0) {
      const skipped = results.skippedDocuments[0];
      res.status(200).json({
        success: true,
        message: sm.document.activeDocumentExists(),
        data: {
          studentId,
          templateId,
          skipped: {
            reason: skipped.reason,
            existingDocumentId: skipped.existingDocumentId,
          },
        },
      });
    } else if (results.errors.length > 0) {
      const error = results.errors[0];
      res.status(400).json({
        success: false,
        message: sm.document.generationFailed(),
        error: error.error,
        data: {
          studentId,
          templateId,
        },
      });
    } else if (results.missingTemplates.length > 0) {
      res.status(404).json({
        success: false,
        message: sm.document.templateNotFound(),
        data: {
          studentId,
          templateId,
        },
      });
    } else {
      res.status(500).json({
        success: false,
        message: sm.general.operationFailed(),
        data: {
          studentId,
          templateId,
        },
      });
    }
  } catch (error) {
    next(error);
  }
});

// @desc        Check student document status with comprehensive details
// route        GET api/v1/students/:studentId/documents/status
// @access      Private
const checkStudentDocumentStatusController: RequestHandler<StudentDocumentStatusParams, any, {}> =
  asyncHandler(async (req, res, next) => {
    try {
      const { studentId } = req.params;
      const language = getLanguageFromReq(req);
      const sm = createServiceMessages(language);

      await validateStudents(studentId, language);

      // Import required services
      const { getStudentDocuments } = await import("../../services/document-service.js");

      // Get all documents for the student
      const documentsResult = await getStudentDocuments(
        {
          student_id: studentId,
          page: 1,
          limit: 100, // Get all documents
        },
        language
      );

      // Get student info with classes and branch
      const student = await prisma.student.findUnique({
        where: { id: studentId },
        include: {
          branch: true,
          classes: true,
        },
      });

      if (!student) {
        res.status(404).json({
          success: false,
          message: sm.document.studentNotFound(),
        });
        return;
      }

      // Get expected templates for this student
      const expectedTemplates = await prisma.documentTemplate.findMany({
        where: {
          auto_generate: true,
          status: "ACTIVE",
          OR: [
            {
              branches: {
                some: {
                  id: student.branch_id,
                },
              },
            },
            {
              branches: {
                none: {}, // Global templates (not assigned to any branches)
              },
            },
          ],
          applicable_classes: {
            hasSome: student.classes.map(c => c.id),
          },
        },
      });

      // Check which templates are missing documents
      const documents = documentsResult.documents;
      const existingTemplateIds = documents.map(doc => doc.template_id);
      const missingTemplates = expectedTemplates.filter(
        template => !existingTemplateIds.includes(template.id)
      );

      // Categorize existing documents by status
      const documentsByStatus = {
        DRAFT: documents.filter(doc => doc.status === "DRAFT"),
        GENERATED: documents.filter(doc => doc.status === "GENERATED"),
        SIGNED: documents.filter(doc => doc.status === "SIGNED"),
        COMPLETED: documents.filter(doc => doc.status === "COMPLETED"),
        ARCHIVED: documents.filter(doc => doc.status === "ARCHIVED"),
        EXPIRED: documents.filter(doc => doc.status === "EXPIRED"),
      };

      const needsAttention = documentsByStatus.GENERATED.length > 0 || missingTemplates.length > 0;

      res.status(200).json({
        success: true,
        data: {
          studentId,
          studentName: `${student.first_name} ${student.last_name}`,
          summary: {
            totalDocuments: documents.length,
            expectedTemplates: expectedTemplates.length,
            missingDocuments: missingTemplates.length,
            awaitingSignature: documentsByStatus.GENERATED.length,
            needsAttention,
          },
          documentsByStatus,
          missingTemplates: missingTemplates.map(template => ({
            id: template.id,
            name: template.name,
            document_type: template.document_type,
            description: template.description,
          })),
          actions: {
            ...(missingTemplates.length > 0 && {
              generateMissing: `POST /api/v1/fahrschule/students/${studentId}/documents/generate`,
            }),
            ...(documentsByStatus.GENERATED.length > 0 && {
              signDocuments: documentsByStatus.GENERATED.map(doc => ({
                documentId: doc.id,
                endpoint: `/api/v1/fahrschule/students/${studentId}/documents/${doc.id}/sign`,
              })),
            }),
          },
        },
      });
    } catch (error) {
      next(error);
    }
  });

// @desc        Sign student document
// route        POST api/v1/students/:studentId/documents/:documentId/sign
// @access      Private
// @desc        Get signature status for a student document
// route        GET api/v1/fahrschule/students/documents/:documentId/signature-status
// @access      Private
const getDocumentSignatureStatusController: RequestHandler<SignDocumentParams> = asyncHandler(
  async (req, res, next) => {
    try {
      const { documentId } = req.params;
      const language = getLanguageFromReq(req);

      await validateDocumentExists(documentId);

      // Import the document service function
      const { getDocumentSignatureStatus } = await import("../../services/document-service.js");

      const signatureStatus = await getDocumentSignatureStatus(documentId, language);

      res.status(200).json({
        success: true,
        data: signatureStatus,
      });
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Sign a student document (supports multiple signature types)
// route        POST api/v1/fahrschule/students/documents/:documentId/sign
// @access      Private
const signStudentDocumentController: RequestHandler<
  SignDocumentParams,
  any,
  {
    signature?: string;
    signatureType?: "student" | "guardian1" | "guardian2" | "drivingSchool" | "guardian";
    signerName?: string;
    confirmedIdentity?: boolean;
  }
> = asyncHandler(async (req, res, next) => {
  try {
    const { documentId } = req.params;
    const language = getLanguageFromReq(req);
    const sm = createServiceMessages(language);

    await validateDocumentExists(documentId);

    let fileData: { name: string; data: Buffer; mimetype: string; size: number };

    // Support both file upload and base64 in JSON body (for React Native)
    if (req.files && req.files.signature) {
      // File upload approach
      const signatureFile = Array.isArray(req.files.signature)
        ? req.files.signature[0]
        : req.files.signature;

      fileData = {
        name: signatureFile.name,
        data: signatureFile.data,
        mimetype: signatureFile.mimetype,
        size: signatureFile.size,
      };
    } else if (req.body.signature && typeof req.body.signature === "string") {
      // Base64 approach (for React Native)
      const base64Data = req.body.signature.replace(/^data:image\/\w+;base64,/, "");
      const buffer = Buffer.from(base64Data, "base64");

      fileData = {
        name: "signature.png",
        data: buffer,
        mimetype: "image/png",
        size: buffer.length,
      };
    } else {
      throw new BadRequestError(sm.document.signatureFileRequired());
    }

    // Extract signature type from request body
    const signatureType = req.body.signatureType || "student";

    // Validate signature type if provided
    const VALID_SIGNATURE_TYPES = [
      "student",
      "guardian1",
      "guardian2",
      "drivingSchool",
      "guardian",
    ];
    if (!VALID_SIGNATURE_TYPES.includes(signatureType)) {
      throw new BadRequestError(sm.validation.invalidValue("signatureType"));
    }

    // Extract additional options
    // Parse confirmedIdentity from form data (comes as string "true"/"false" or boolean)
    const confirmedIdentityValue = req.body.confirmedIdentity as unknown;
    const confirmedIdentity =
      confirmedIdentityValue === true ||
      confirmedIdentityValue === "true" ||
      String(confirmedIdentityValue).toLowerCase() === "true";

    const options = {
      signerName: req.body.signerName,
      confirmedIdentity,
    };

    // Import the document service function
    const { signStudentDocument } = await import("../../services/document-service.js");

    const document = await signStudentDocument(documentId, fileData, signatureType, options);

    res.status(200).json(document);
  } catch (error) {
    next(error);
  }
});

// @desc        Get all student form dependencies in one call
// route        GET api/v1/fahrschule/students/form-dependencies
// @access      Private
const getStudentFormDependenciesController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const dependencies = await getStudentFormDependenciesService();

      res.status(200).json({
        success: true,
        data: dependencies,
        message: rm.student.formDependenciesRetrieved(),
      });
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Validate student email availability
// route        GET api/v1/students/validate-email?email=test@example.com
// @access      Private
const validateStudentEmailController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const sm = createServiceMessages(language);
    const { email } = req.query;

    if (!email || typeof email !== "string") {
      throw new BadRequestError(sm.validation.fieldRequired("email"));
    }

    const result = await validateStudentEmailService(email, language);

    // Return appropriate status code based on result
    const statusCode = result.available && result.valid ? 200 : 400;

    res.status(statusCode).json({
      success: result.available && result.valid,
      available: result.available,
      valid: result.valid,
      message: result.message,
      details: result.details,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Validate student eligibility before registration
// route        POST api/v1/students/validate-eligibility
// @access      Private
interface ValidateEligibilityBody {
  birthday: string;
  class_ids: string[];
  existing_licenses?: {
    class_id: string;
    issue_date: string;
  }[];
}

const validateEligibilityController: RequestHandler<{}, any, ValidateEligibilityBody> =
  asyncHandler(async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const { birthday, class_ids, existing_licenses } = req.body;

      if (!birthday) {
        throw new BadRequestError(
          rm.error.general("validation.birthday_required") || "Birthday is required"
        );
      }

      if (!class_ids || !Array.isArray(class_ids) || class_ids.length === 0) {
        throw new BadRequestError(
          rm.error.general("validation.class_ids_required") || "Class IDs are required"
        );
      }

      const { validatePreRegistrationEligibility } =
        await import("@/services/db/fahrschule/licenseValidationService.js");

      const result = await validatePreRegistrationEligibility(
        birthday,
        class_ids,
        existing_licenses || [],
        language
      );

      res.status(200).json({
        success: true,
        eligible: result.eligible,
        classes: result.classes,
        warnings: result.warnings,
        errors: result.errors,
      });
    } catch (error) {
      next(error);
    }
  });

// ============================================================================
// Student Class Assignment Controllers
// ============================================================================

// @desc        Assign classes to a student
// route        POST api/v1/fahrschule/students/:id/classes
// @access      Private
const assignClassesToStudentController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const sm = createServiceMessages(language);
    const { id } = req.params;
    const { classIds, generateDocuments = true, reason } = req.body;

    if (!classIds || !Array.isArray(classIds) || classIds.length === 0) {
      throw new BadRequestError(sm.validation.idsRequired("class"));
    }

    // Get account ID from authenticated user
    const assignedBy = (req as any).account?.id;

    const { assignClassesToStudent } =
      await import("@/services/db/fahrschule/studentClassAssignment.js");

    const result = await assignClassesToStudent({
      studentId: id,
      classIds,
      assignedBy,
      generateDocuments,
      reason,
      language,
    });

    res.status(200).json({
      success: result.success,
      message: rm.student.classesAssigned(result.assignedClasses.length),
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Remove a class from a student
// route        DELETE api/v1/fahrschule/students/:id/classes/:classId
// @access      Private
const removeClassFromStudentController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { id, classId } = req.params;
    const { archiveDocuments = true, reason } = req.body;

    // Get account ID from authenticated user
    const removedBy = (req as any).account?.id;

    const { removeClassFromStudent } =
      await import("@/services/db/fahrschule/studentClassAssignment.js");

    const result = await removeClassFromStudent({
      studentId: id,
      classId,
      removedBy,
      archiveDocuments,
      reason,
      language,
    });

    res.status(200).json({
      success: result.success,
      message: rm.student.classRemoved(result.removedClassId),
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get student's assigned classes
// route        GET api/v1/fahrschule/students/:id/classes
// @access      Private
const getStudentClassesController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const sm = createServiceMessages(language);

    const student = await prisma.student.findUnique({
      where: { id, deleted_at: null },
      select: {
        id: true,
        first_name: true,
        last_name: true,
        classes: {
          select: {
            id: true,
            name: true,
            description: true,
            category: true,
            is_active: true,
          },
        },
        trainings_progress: {
          where: { archived_at: null },
          select: {
            id: true,
            class_id: true,
            type: true,
            mandatory_hours: true,
            completed_hours: true,
          },
        },
        existing_licenses: {
          where: { deleted_at: null },
          select: {
            id: true,
            class_id: true,
            issue_date: true,
            expiry_date: true,
            license_number: true,
            issuing_authority: true,
            status: true,
            verified_at: true,
            verified_by: true,
            file_id: true,
            file: {
              select: {
                id: true,
                original_name: true,
                type: true,
                size: true,
              },
            },
            class: {
              select: {
                id: true,
                name: true,
                description: true,
                category: true,
              },
            },
          },
        },
      },
    });

    if (!student) {
      throw new BadRequestError(sm.document.studentNotFound());
    }

    // Group training progress by class
    const classesWithProgress = student.classes.map(cls => ({
      ...cls,
      training_progress: student.trainings_progress.filter(tp => tp.class_id === cls.id),
    }));

    res.status(200).json({
      success: true,
      data: {
        studentId: student.id,
        studentName: `${student.first_name} ${student.last_name}`,
        classes: classesWithProgress,
        // Existing licenses - already obtained elsewhere (e.g. previous driving school, foreign license exchange)
        // Display separately from training classes - these don't need training progress
        existing_licenses: student.existing_licenses,
      },
    });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// Student Progress Controllers
// ============================================================================

// @desc        Get student's aggregated progress data
// route        GET api/v1/fahrschule/students/:id/progress
// @access      Private
const getStudentProgressController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { getStudentProgressService } =
      await import("@/services/db/fahrschule/studentProgressService.js");

    const progressData = await getStudentProgressService(id, language);

    res.status(200).json({
      success: true,
      message: rm.student.progressRetrieved?.() || "Progress data retrieved successfully",
      data: progressData,
    });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// Student Invoice Controllers
// ============================================================================

// @desc        Get student's invoices
// route        GET api/v1/fahrschule/students/:id/invoices
// @access      Private
const getStudentInvoicesController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);

    // Validate student exists
    await validateStudents(id, language);

    // Parse query params
    const status = req.query.status as string | undefined;
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const offset = (page - 1) * limit;

    // Import service dynamically
    const { getStudentInvoicesService } =
      await import("@/services/db/fahrschule/paymentService.js");

    // Get invoices
    const { invoices, total } = await getStudentInvoicesService(id, {
      status: status as any,
      limit,
      offset,
    });

    // Format response
    res.status(200).json({
      success: true,
      data: invoices.map(invoice => ({
        id: invoice.id,
        invoice_number:
          invoice.invoice_number_formatted ||
          `${invoice.invoice_prefix}-${invoice.invoice_year}-${String(invoice.invoice_sequence).padStart(5, "0")}`,
        invoice_type: invoice.invoice_type,
        status: invoice.status,
        issue_date: invoice.issue_date,
        due_date: invoice.due_date,
        subtotal: invoice.subtotal?.toString() || "0",
        tax_amount: invoice.tax_amount?.toString() || "0",
        total_amount: invoice.total_amount?.toString() || "0",
        amount_paid: invoice.amount_paid?.toString() || "0",
        balance_due: invoice.balance_due?.toString() || "0",
        paid_at: invoice.paid_at,
        voided_at: invoice.voided_at,
        void_reason: invoice.void_reason,
        note: invoice.note,
        line_items_count: invoice.invoice_line_items?.length || 0,
        created_at: invoice.created_at,
      })),
      meta: {
        total,
        page,
        limit,
        total_pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get a specific invoice PDF for a student
 * Allows students to download PDFs of their own invoices
 */
const getStudentInvoicePdfController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id: studentId, invoiceId } = req.params;
    const language = getLanguageFromReq(req);
    const { tError } = createTranslationHelpers(req);

    // Validate student exists
    await validateStudents(studentId, language);

    // Verify the invoice belongs to this student
    const invoice = await prisma.trainingInvoice.findFirst({
      where: {
        id: invoiceId,
        student_id: studentId,
        deleted_at: null,
      },
      select: { id: true },
    });

    if (!invoice) {
      res.status(404).json({
        success: false,
        message: tError("invoice.notFound"),
      });
      return;
    }

    // Get the PDF using the existing service
    const { getInvoicePDFService } = await import("@/services/db/fahrschule/invoiceService.js");
    const pdfBuffer = await getInvoicePDFService(invoiceId);

    // Set response headers for PDF
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": "attachment; filename=invoice.pdf",
      "Content-Length": pdfBuffer.length.toString(),
    });

    // Send PDF buffer
    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
});

// =================================================================
// TRANSFER TRAINING IMPORTS (Fahrschulwechsel)
// =================================================================

/**
 * Get transfer training imports for a student
 */
const getTransferImportsController: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const imports = await prisma.transferTrainingImport.findMany({
    where: { student_id: id, deleted_at: null },
    include: {
      class: { select: { id: true, name: true } },
      verifier: { select: { id: true, email: true } },
    },
    orderBy: { created_at: "asc" },
  });

  res.status(200).json({
    success: true,
    data: imports,
  });
});

/**
 * Verify or reject a transfer training import
 */
const verifyTransferImportController: RequestHandler = asyncHandler(async (req, res) => {
  const { id, importId } = req.params;
  const { verified } = req.body;
  const { tSuccess, tError } = createTranslationHelpers(req);
  const accountId = (req as any).account?.id;

  const existing = await prisma.transferTrainingImport.findFirst({
    where: { id: importId, student_id: id, deleted_at: null },
  });

  if (!existing) {
    throw new BadRequestError(
      tError("validation.record_not_found", { entity: "TransferTrainingImport" })
    );
  }

  const updated = await prisma.transferTrainingImport.update({
    where: { id: importId },
    data: {
      verified: verified === true,
      verified_by: accountId || null,
      verified_at: new Date(),
    },
    include: {
      class: { select: { id: true, name: true } },
    },
  });

  // If verified, update the student's training progress with the imported hours
  if (verified === true) {
    await prisma.trainingProgress.updateMany({
      where: {
        student_id: id,
        class_id: existing.class_id,
        type: existing.training_type,
      },
      data: {
        completed_hours: Math.min(existing.hours_completed, 999),
      },
    });
  }

  res.status(200).json({
    success: true,
    message: verified ? tSuccess("transfer_import.verified") : tSuccess("transfer_import.rejected"),
    data: updated,
  });
});

export {
  registerStudent,
  updateStudent,
  deleteStudent,
  getStudents,
  getStudent,
  getStudentsInstructorsController,
  getStudentDocumentsController,
  generateStudentDocumentsController,
  generateSpecificStudentDocumentController,
  checkStudentDocumentStatusController,
  signStudentDocumentController,
  getDocumentSignatureStatusController,
  getStudentFormDependenciesController,
  validateStudentEmailController,
  validateEligibilityController,
  assignClassesToStudentController,
  removeClassFromStudentController,
  getStudentClassesController,
  getStudentInvoicesController,
  getStudentInvoicePdfController,
  getStudentProgressController,
  getTransferImportsController,
  verifyTransferImportController,
};
