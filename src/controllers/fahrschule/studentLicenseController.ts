/**
 * Student License Controller
 *
 * Handles HTTP endpoints for student license management:
 * - Existing licenses
 * - Compliance documents
 * - Exams
 * - License applications
 * - Validation
 */

import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import type { UploadedFile } from "express-fileupload";
import {
  getStudentExistingLicenses,
  createStudentExistingLicense,
  updateStudentExistingLicense,
  deleteStudentExistingLicense,
  getStudentComplianceDocuments,
  createStudentComplianceDocument,
  updateStudentComplianceDocument,
  deleteStudentComplianceDocument,
  getStudentExams,
  getStudentExamById,
  getStudentExamStats,
  createStudentExam,
  updateStudentExam,
  deleteStudentExam,
  getStudentLicenseApplications,
  getStudentLicenseApplicationById,
  createLicenseApplication,
  updateLicenseApplication,
  deleteLicenseApplication,
  validateStudentForClass,
  getExpiredApplications as getExpiredApplicationsService,
  checkReapplyEligibility as checkReapplyEligibilityService,
  reapplyForClass as reapplyForClassService,
} from "@/services/db/fahrschule/studentLicenseService.js";
import { checkExamEligibility } from "@/services/db/fahrschule/licenseValidationService.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

// ============================================================================
// Existing Licenses
// ============================================================================

export const getExistingLicenses: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const licenses = await getStudentExistingLicenses(studentId, language);
    res.status(200).json({
      success: true,
      message: rm.license.existingLicensesRetrieved(),
      data: licenses,
    });
  } catch (error) {
    next(error);
  }
});

export const createExistingLicense: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const {
      class_id,
      license_number,
      issue_date,
      expiry_date,
      issuing_authority,
      is_bf17,
      restrictions,
      file_id,
    } = req.body;
    const verifierId = req.account?.id;

    // Get uploaded file if present
    const proofFile = req.files?.proof_file as UploadedFile | undefined;

    if (!class_id || !issue_date) {
      res.status(400).json({
        success: false,
        message: rm.error.license.classIdsRequired(),
      });
      return;
    }

    const license = await createStudentExistingLicense(
      {
        student_id: studentId,
        class_id,
        license_number,
        issue_date: new Date(issue_date),
        expiry_date: expiry_date ? new Date(expiry_date) : null,
        issuing_authority,
        is_bf17: is_bf17 === true || is_bf17 === "true",
        restrictions,
        file_id,
        proof_file: proofFile,
      },
      verifierId
    );

    res.status(201).json({
      success: true,
      message: rm.license.existingLicenseCreated(),
      data: license,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("already exists")) {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      res.status(409).json({
        success: false,
        message: rm.error.license.duplicatePrerequisite(),
      });
      return;
    }
    next(error);
  }
});

export const updateExistingLicense: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const {
      license_number,
      issue_date,
      expiry_date,
      issuing_authority,
      is_bf17,
      restrictions,
      file_id,
      status,
      rejection_reason,
    } = req.body;
    const accountId = req.account?.id;

    // Get uploaded file if present
    const proofFile = req.files?.proof_file as UploadedFile | undefined;

    const license = await updateStudentExistingLicense(
      id,
      {
        license_number,
        issue_date: issue_date ? new Date(issue_date) : undefined,
        expiry_date: expiry_date ? new Date(expiry_date) : undefined,
        issuing_authority,
        is_bf17: is_bf17 !== undefined ? is_bf17 === true || is_bf17 === "true" : undefined,
        restrictions,
        file_id,
        proof_file: proofFile,
        status,
        rejection_reason,
      },
      accountId, // updaterId - to check if trusted role
      accountId // verifierId - for verification tracking
    );

    res.status(200).json({
      success: true,
      message: rm.license.existingLicenseUpdated(),
      data: license,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      res.status(404).json({
        success: false,
        message: rm.error.license.existingLicenseNotFound(),
      });
      return;
    }
    next(error);
  }
});

export const removeExistingLicense: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    await deleteStudentExistingLicense(id);
    res.status(200).json({
      success: true,
      message: rm.license.existingLicenseDeleted(),
    });
  } catch (error) {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    if (error instanceof Error) {
      if (error.message.includes("not found")) {
        res.status(404).json({
          success: false,
          message: rm.error.license.existingLicenseNotFound(),
        });
        return;
      }
      // Handle "Cannot delete this license. The student is enrolled in class(es) that require it:" error
      const dependentsMatch = error.message.match(/enrolled in class\(es\) that require it: (.+)$/);
      if (dependentsMatch) {
        res.status(409).json({
          success: false,
          message: rm.error.license.cannotDeleteLicenseHasDependents(dependentsMatch[1]),
        });
        return;
      }
    }
    next(error);
  }
});

// ============================================================================
// Compliance Documents
// ============================================================================

export const getComplianceDocuments: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const documents = await getStudentComplianceDocuments(studentId, language);
    res.status(200).json({
      success: true,
      message: rm.license.complianceDocumentsRetrieved(),
      data: documents,
    });
  } catch (error) {
    next(error);
  }
});

export const createComplianceDocument: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const {
      document_type,
      issue_date,
      expiry_date,
      issuer_name,
      certificate_number,
      file_id,
      notes,
    } = req.body;

    if (!document_type || !issue_date) {
      res.status(400).json({
        success: false,
        message: rm.error.license.documentTypeRequired(),
      });
      return;
    }

    const document = await createStudentComplianceDocument({
      student_id: studentId,
      document_type,
      issue_date: new Date(issue_date),
      expiry_date: expiry_date ? new Date(expiry_date) : null,
      issuer_name,
      certificate_number,
      file_id,
      notes,
    });

    res.status(201).json({
      success: true,
      message: rm.license.complianceDocumentCreated(),
      data: document,
    });
  } catch (error) {
    next(error);
  }
});

export const updateComplianceDocument: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const {
      issue_date,
      expiry_date,
      issuer_name,
      certificate_number,
      file_id,
      notes,
      status,
      rejection_reason,
    } = req.body;
    const verifierId = req.account?.id;

    const document = await updateStudentComplianceDocument(
      id,
      {
        issue_date: issue_date ? new Date(issue_date) : undefined,
        expiry_date: expiry_date ? new Date(expiry_date) : undefined,
        issuer_name,
        certificate_number,
        file_id,
        notes,
        status,
        rejection_reason,
      },
      verifierId
    );

    res.status(200).json({
      success: true,
      message: rm.license.complianceDocumentUpdated(),
      data: document,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      res.status(404).json({
        success: false,
        message: rm.error.license.complianceDocumentNotFound(),
      });
      return;
    }
    next(error);
  }
});

export const removeComplianceDocument: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    await deleteStudentComplianceDocument(id);
    res.status(200).json({
      success: true,
      message: rm.license.complianceDocumentDeleted(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      res.status(404).json({
        success: false,
        message: rm.error.license.complianceDocumentNotFound(),
      });
      return;
    }
    next(error);
  }
});

// ============================================================================
// Exams
// ============================================================================

export const getExams: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const exams = await getStudentExams(studentId, language);
    res.status(200).json({
      success: true,
      message: rm.license.examsRetrieved(),
      data: exams,
    });
  } catch (error) {
    next(error);
  }
});

export const getExam: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId, id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const exam = await getStudentExamById(id);

    if (!exam || exam.student_id !== studentId) {
      res.status(404).json({
        success: false,
        message: rm.error.license.examNotFound(),
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: rm.license.examRetrieved(),
      data: exam,
    });
  } catch (error) {
    next(error);
  }
});

export const getExamStats: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const stats = await getStudentExamStats(studentId);

    res.status(200).json({
      success: true,
      message: rm.license.examStatsRetrieved(),
      data: stats,
    });
  } catch (error) {
    next(error);
  }
});

export const createExam: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const {
      class_id,
      exam_type,
      scheduled_date,
      test_planner_id,
      examiner_name,
      exam_location,
      notes,
      fee_amount,
    } = req.body;

    if (!class_id || !exam_type || !scheduled_date) {
      res.status(400).json({
        success: false,
        message: rm.error.license.examTypeRequired(),
      });
      return;
    }

    // Validate exam eligibility before booking
    const eligibility = await checkExamEligibility(studentId, class_id, exam_type, language);
    if (!eligibility.canBook) {
      res.status(400).json({
        success: false,
        message: rm.error.license.examBookingNotEligible(),
        reasons: eligibility.reasons,
        checks: eligibility.checks,
      });
      return;
    }

    const exam = await createStudentExam({
      student_id: studentId,
      class_id,
      exam_type,
      scheduled_date: new Date(scheduled_date),
      test_planner_id,
      examiner_name,
      exam_location,
      notes,
      fee_amount,
    });

    res.status(201).json({
      success: true,
      message: rm.license.examCreated(),
      data: exam,
    });
  } catch (error) {
    next(error);
  }
});

export const updateExam: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const {
      scheduled_date,
      actual_date,
      result,
      test_planner_id,
      examiner_name,
      exam_location,
      notes,
      fee_amount,
      fee_paid,
    } = req.body;

    const exam = await updateStudentExam(id, {
      scheduled_date: scheduled_date ? new Date(scheduled_date) : undefined,
      actual_date: actual_date ? new Date(actual_date) : undefined,
      result,
      test_planner_id,
      examiner_name,
      exam_location,
      notes,
      fee_amount,
      fee_paid,
    });

    res.status(200).json({
      success: true,
      message: rm.license.examUpdated(),
      data: exam,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      res.status(404).json({
        success: false,
        message: rm.error.license.examNotFound(),
      });
      return;
    }
    next(error);
  }
});

export const removeExam: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    await deleteStudentExam(id);
    res.status(200).json({
      success: true,
      message: rm.license.examDeleted(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      res.status(404).json({
        success: false,
        message: rm.error.license.examNotFound(),
      });
      return;
    }
    next(error);
  }
});

// ============================================================================
// License Applications
// ============================================================================

export const getLicenseApplications: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const applications = await getStudentLicenseApplications(studentId, language);
    res.status(200).json({
      success: true,
      message: rm.license.applicationsRetrieved(),
      data: applications,
    });
  } catch (error) {
    next(error);
  }
});

export const getLicenseApplication: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const application = await getStudentLicenseApplicationById(id);
    if (!application) {
      res.status(404).json({
        success: false,
        message: rm.error.license.applicationNotFound(),
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: rm.license.applicationRetrieved(),
      data: application,
    });
  } catch (error) {
    next(error);
  }
});

export const createApplication: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { class_id, notes } = req.body;

    if (!class_id) {
      res.status(400).json({
        success: false,
        message: rm.error.license.classIdsRequired(),
      });
      return;
    }

    const application = await createLicenseApplication({
      student_id: studentId,
      class_id,
      notes,
    });

    res.status(201).json({
      success: true,
      message: rm.license.applicationCreated(),
      data: application,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("not enrolled")) {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      res.status(400).json({
        success: false,
        message: rm.error.license.studentNotEnrolled(),
      });
      return;
    }
    if (error instanceof Error && error.message.includes("already exists")) {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      res.status(409).json({
        success: false,
        message: rm.error.license.duplicatePrerequisite(),
      });
      return;
    }
    next(error);
  }
});

export const updateApplication: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const {
      status,
      submission_date,
      approval_date,
      expiry_date,
      rejection_reason,
      authority_reference,
      notes,
    } = req.body;

    const application = await updateLicenseApplication(id, {
      status,
      submission_date: submission_date ? new Date(submission_date) : undefined,
      approval_date: approval_date ? new Date(approval_date) : undefined,
      expiry_date: expiry_date ? new Date(expiry_date) : undefined,
      rejection_reason,
      authority_reference,
      notes,
    });

    res.status(200).json({
      success: true,
      message: rm.license.applicationUpdated(),
      data: application,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      res.status(404).json({
        success: false,
        message: rm.error.license.applicationNotFound(),
      });
      return;
    }
    next(error);
  }
});

export const removeApplication: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    await deleteLicenseApplication(id);
    res.status(200).json({
      success: true,
      message: rm.license.applicationDeleted(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      res.status(404).json({
        success: false,
        message: rm.error.license.applicationNotFound(),
      });
      return;
    }
    next(error);
  }
});

// ============================================================================
// Validation
// ============================================================================

export const validateForClass: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId, classId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const validation = await validateStudentForClass(studentId, classId);
    res.status(200).json({
      success: true,
      message: rm.license.eligibilityValidated(),
      data: validation,
    });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// Exam Eligibility Check (for mobile/frontend)
// ============================================================================

export const getExamEligibility: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId, classId } = req.params;
    const { examType } = req.query;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    if (!examType || (examType !== "THEORY" && examType !== "PRACTICAL")) {
      res.status(400).json({
        success: false,
        message: rm.error.license.examTypeRequired(),
      });
      return;
    }

    const eligibility = await checkExamEligibility(studentId, classId, examType, language);
    res.status(200).json({
      success: true,
      message: rm.license.eligibilityValidated(),
      data: eligibility,
    });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// Expired Applications & Reapply
// ============================================================================

export const getExpiredApplications: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const expiredApps = await getExpiredApplicationsService(studentId);
    res.status(200).json({
      success: true,
      message: rm.license.applicationsRetrieved(),
      data: expiredApps,
    });
  } catch (error) {
    next(error);
  }
});

export const getReapplyEligibility: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId, classId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const eligibility = await checkReapplyEligibilityService(studentId, classId);
    res.status(200).json({
      success: true,
      message: rm.license.eligibilityValidated(),
      data: eligibility,
    });
  } catch (error) {
    next(error);
  }
});

export const reapplyForClass: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId, classId } = req.params;
    const { notes } = req.body;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const application = await reapplyForClassService(studentId, classId, notes);
    res.status(201).json({
      success: true,
      message: rm.license.applicationCreated(),
      data: application,
    });
  } catch (error) {
    if (error instanceof Error) {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      if (error.message.includes("not enrolled")) {
        res.status(400).json({
          success: false,
          message: rm.error.license.studentNotEnrolled(),
        });
        return;
      }

      if (
        error.message.includes("No expired application") ||
        error.message.includes("not eligible")
      ) {
        res.status(400).json({
          success: false,
          message: rm.error.license.cannotReapply(error.message),
        });
        return;
      }

      if (error.message.includes("already exists")) {
        res.status(409).json({
          success: false,
          message: rm.error.license.duplicatePrerequisite(),
        });
        return;
      }
    }
    next(error);
  }
});
