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

// @desc        Get students
// route        GET api/v1/students/
// @access      Private
const getStudents: RequestHandler = asyncHandler(async (_, res, next) => {
  try {
    const record = await getAllStudentsService();

    res.status(200).json(record);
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

    const record = await getStudentService({ id: id, email: email });

    res.status(200).json(record);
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

    // Create student with data and auto-generate required documents
    // Document generation happens atomically - if it fails, student creation is rolled back
    const student = await createStudentService({
      ...req.body,
      new_image,
      created_by,
    });

    res.status(201).json(student);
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
    const data = { ...req.body, ...(new_image && { new_image }) };
    const { id } = req.params;

    // Patch student with new data
    const updatedRecord = await updateStudentService(id, data);

    res.status(200).json(updatedRecord);
  } catch (error) {
    next(error);
  }
});

// @desc        Delete students/destroy token. Student/s id must be sent in array
// route        DELETE api/students/student
// @access      Public
const deleteStudent: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const idsArray = JSON.parse(req.body.ids);

    // Delete Record
    const deletedRecord = await deleteStudentsService(idsArray);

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

    await validateStudents(studentId);
    await validateTemplateExists(templateIds);

    // Get account ID from authenticated user
    const accountId = (req as any).account?.id;

    // Import the document service functions
    const { autoGenerateDocumentsForStudent, generateSpecificDocumentsForStudent } = await import(
      "../../services/document-service.js"
    );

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
        message: `Document generation completed`,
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
        message: `Successfully generated ${generatedDocuments.length} documents for student`,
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

    // Get account ID from authenticated user
    const accountId = (req as any).account?.id;

    // Import the document service function
    const { generateSpecificDocumentsForStudent } = await import(
      "../../services/document-service.js"
    );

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
        message: forceRegenerate
          ? "Document regenerated successfully"
          : "Document generated successfully",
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
        message: "Document already exists",
        data: {
          studentId,
          templateId,
          skipped: {
            reason: skipped.reason,
            existingDocumentId: skipped.existingDocumentId,
          },
          hint: "Use forceRegenerate: true in request body to regenerate existing document",
        },
      });
    } else if (results.errors.length > 0) {
      const error = results.errors[0];
      res.status(400).json({
        success: false,
        message: "Failed to generate document",
        error: error.error,
        data: {
          studentId,
          templateId,
        },
      });
    } else if (results.missingTemplates.length > 0) {
      res.status(404).json({
        success: false,
        message: "Template not found",
        data: {
          studentId,
          templateId,
        },
      });
    } else {
      res.status(500).json({
        success: false,
        message: "Unexpected error during document generation",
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

      await validateStudents(studentId);

      // Import required services
      const { getStudentDocuments } = await import("../../services/document-service.js");

      // Get all documents for the student
      const documentsResult = await getStudentDocuments(
        {
          student_id: studentId,
          page: 1,
          limit: 100, // Get all documents
        },
        (req as any).getLanguage?.() || "en"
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
          message: "Student not found",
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
const signStudentDocumentController: RequestHandler<SignDocumentParams, any, {}> = asyncHandler(
  async (req, res, next) => {
    try {
      const { documentId } = req.params;

      await validateDocumentExists(documentId);

      if (!req.files || !req.files.signature) {
        throw new BadRequestError("Signature file is required");
      }

      const signatureFile = Array.isArray(req.files.signature)
        ? req.files.signature[0]
        : req.files.signature;

      const fileData = {
        name: signatureFile.name,
        data: signatureFile.data,
        mimetype: signatureFile.mimetype,
        size: signatureFile.size,
      };

      // Extract signature type from request body
      const signatureType = (req.body as any).signatureType as
        | "student"
        | "instructor"
        | "guardian"
        | undefined;

      // Validate signature type if provided
      if (signatureType) {
        const VALID_SIGNATURE_TYPES = ["student", "instructor", "guardian"];
        if (!VALID_SIGNATURE_TYPES.includes(signatureType)) {
          throw new BadRequestError(
            `Invalid signature type: ${signatureType}. Must be one of: ${VALID_SIGNATURE_TYPES.join(", ")}`
          );
        }
      }

      // Import the document service function
      const { signStudentDocument } = await import("../../services/document-service.js");

      const document = await signStudentDocument(documentId, fileData, signatureType || "student");

      res.status(200).json(document);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Get all student form dependencies in one call
// route        GET api/v1/fahrschule/students/form-dependencies
// @access      Private
const getStudentFormDependenciesController: RequestHandler = asyncHandler(async (_, res, next) => {
  try {
    const dependencies = await getStudentFormDependenciesService();

    res.status(200).json({
      success: true,
      data: dependencies,
      message: "Student form dependencies retrieved successfully",
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Validate student email availability
// route        GET api/v1/students/validate-email?email=test@example.com
// @access      Private
const validateStudentEmailController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { email } = req.query;

    if (!email || typeof email !== "string") {
      throw new BadRequestError(rm.error.general("validation.email_required"));
    }

    const result = await validateStudentEmailService(email);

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
    const { id } = req.params;
    const { classIds, generateDocuments = true, reason } = req.body;

    if (!classIds || !Array.isArray(classIds) || classIds.length === 0) {
      throw new BadRequestError("Class IDs are required");
    }

    // Get account ID from authenticated user
    const assignedBy = (req as any).account?.id;

    const { assignClassesToStudent } = await import(
      "@/services/db/fahrschule/studentClassAssignment.js"
    );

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

    const { removeClassFromStudent } = await import(
      "@/services/db/fahrschule/studentClassAssignment.js"
    );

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
      },
    });

    if (!student) {
      throw new BadRequestError("Student not found");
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
      },
    });
  } catch (error) {
    next(error);
  }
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
  getStudentFormDependenciesController,
  validateStudentEmailController,
  assignClassesToStudentController,
  removeClassFromStudentController,
  getStudentClassesController,
};
