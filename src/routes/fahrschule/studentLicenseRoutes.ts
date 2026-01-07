/**
 * Student License Routes
 *
 * Routes for managing student license-related data:
 * - GET/POST   /students/:studentId/existing-licenses
 * - PATCH/DELETE /students/:studentId/existing-licenses/:id
 * - GET/POST   /students/:studentId/compliance-documents
 * - PATCH/DELETE /students/:studentId/compliance-documents/:id
 * - GET/POST   /students/:studentId/exams
 * - PATCH/DELETE /students/:studentId/exams/:id
 * - GET/POST   /students/:studentId/license-applications
 * - GET/PATCH/DELETE /students/:studentId/license-applications/:id
 * - GET        /students/:studentId/validate/:classId
 * - GET        /students/:studentId/exam-eligibility/:classId?examType=THEORY|PRACTICAL
 * - GET        /students/:studentId/expired-applications
 * - GET        /students/:studentId/reapply-eligibility/:classId
 * - POST       /students/:studentId/reapply/:classId
 */

import express from "express";
import {
  getExistingLicenses,
  createExistingLicense,
  updateExistingLicense,
  removeExistingLicense,
  getComplianceDocuments,
  createComplianceDocument,
  updateComplianceDocument,
  removeComplianceDocument,
  getExams,
  getExam,
  getExamStats,
  createExam,
  updateExam,
  removeExam,
  getLicenseApplications,
  getLicenseApplication,
  createApplication,
  updateApplication,
  removeApplication,
  validateForClass,
  getExamEligibility,
  getExpiredApplications,
  getReapplyEligibility,
  reapplyForClass,
} from "@/controllers/fahrschule/studentLicenseController.js";
import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const studentLicenseRoutes = express.Router();

// Note: fileUpload() is already applied via studentRoutes which shares the same base path
// No need to apply it again here

// ============================================================================
// Existing Licenses
// ============================================================================

// GET /students/:studentId/existing-licenses
studentLicenseRoutes.get("/:studentId/existing-licenses", authenticateAccount, getExistingLicenses);

// POST /students/:studentId/existing-licenses
studentLicenseRoutes.post(
  "/:studentId/existing-licenses",
  authenticateAccount,
  auditLogMiddleware("StudentExistingLicense"),
  createExistingLicense
);

// PATCH /students/:studentId/existing-licenses/:id
studentLicenseRoutes.patch(
  "/:studentId/existing-licenses/:id",
  authenticateAccount,
  auditLogMiddleware("StudentExistingLicense"),
  updateExistingLicense
);

// DELETE /students/:studentId/existing-licenses/:id
studentLicenseRoutes.delete(
  "/:studentId/existing-licenses/:id",
  authenticateAccount,
  auditLogMiddleware("StudentExistingLicense"),
  removeExistingLicense
);

// ============================================================================
// Compliance Documents
// ============================================================================

// GET /students/:studentId/compliance-documents
studentLicenseRoutes.get(
  "/:studentId/compliance-documents",
  authenticateAccount,
  getComplianceDocuments
);

// POST /students/:studentId/compliance-documents
studentLicenseRoutes.post(
  "/:studentId/compliance-documents",
  authenticateAccount,
  auditLogMiddleware("StudentComplianceDocument"),
  createComplianceDocument
);

// PATCH /students/:studentId/compliance-documents/:id
studentLicenseRoutes.patch(
  "/:studentId/compliance-documents/:id",
  authenticateAccount,
  auditLogMiddleware("StudentComplianceDocument"),
  updateComplianceDocument
);

// DELETE /students/:studentId/compliance-documents/:id
studentLicenseRoutes.delete(
  "/:studentId/compliance-documents/:id",
  authenticateAccount,
  auditLogMiddleware("StudentComplianceDocument"),
  removeComplianceDocument
);

// ============================================================================
// Exams (RBAC: SCHEDULE_EXAMS for create/read/delete, MANAGE_EXAM_RESULTS for update)
// ============================================================================

// GET /students/:studentId/exams
studentLicenseRoutes.get(
  "/:studentId/exams",
  authenticateAccount,
  requirePermissions("SCHEDULE_EXAMS"),
  getExams
);

// GET /students/:studentId/exam-stats
studentLicenseRoutes.get(
  "/:studentId/exam-stats",
  authenticateAccount,
  requirePermissions("SCHEDULE_EXAMS"),
  getExamStats
);

// GET /students/:studentId/exams/:id
studentLicenseRoutes.get(
  "/:studentId/exams/:id",
  authenticateAccount,
  requirePermissions("SCHEDULE_EXAMS"),
  getExam
);

// POST /students/:studentId/exams
studentLicenseRoutes.post(
  "/:studentId/exams",
  authenticateAccount,
  requirePermissions("SCHEDULE_EXAMS"),
  auditLogMiddleware("StudentExam"),
  createExam
);

// PATCH /students/:studentId/exams/:id (Record exam results)
studentLicenseRoutes.patch(
  "/:studentId/exams/:id",
  authenticateAccount,
  requirePermissions("MANAGE_EXAM_RESULTS"),
  auditLogMiddleware("StudentExam"),
  updateExam
);

// DELETE /students/:studentId/exams/:id
studentLicenseRoutes.delete(
  "/:studentId/exams/:id",
  authenticateAccount,
  requirePermissions("SCHEDULE_EXAMS"),
  auditLogMiddleware("StudentExam"),
  removeExam
);

// ============================================================================
// License Applications
// ============================================================================

// GET /students/:studentId/license-applications
studentLicenseRoutes.get(
  "/:studentId/license-applications",
  authenticateAccount,
  getLicenseApplications
);

// GET /students/:studentId/license-applications/:id
studentLicenseRoutes.get(
  "/:studentId/license-applications/:id",
  authenticateAccount,
  getLicenseApplication
);

// POST /students/:studentId/license-applications
studentLicenseRoutes.post(
  "/:studentId/license-applications",
  authenticateAccount,
  auditLogMiddleware("LicenseApplication"),
  createApplication
);

// PATCH /students/:studentId/license-applications/:id
studentLicenseRoutes.patch(
  "/:studentId/license-applications/:id",
  authenticateAccount,
  auditLogMiddleware("LicenseApplication"),
  updateApplication
);

// DELETE /students/:studentId/license-applications/:id
studentLicenseRoutes.delete(
  "/:studentId/license-applications/:id",
  authenticateAccount,
  auditLogMiddleware("LicenseApplication"),
  removeApplication
);

// ============================================================================
// Validation
// ============================================================================

// GET /students/:studentId/validate/:classId
studentLicenseRoutes.get("/:studentId/validate/:classId", authenticateAccount, validateForClass);

// ============================================================================
// Exam Eligibility Check (RBAC: SCHEDULE_EXAMS)
// ============================================================================

// GET /students/:studentId/exam-eligibility/:classId?examType=THEORY|PRACTICAL
studentLicenseRoutes.get(
  "/:studentId/exam-eligibility/:classId",
  authenticateAccount,
  requirePermissions("SCHEDULE_EXAMS"),
  getExamEligibility
);

// ============================================================================
// Expired Applications & Reapply
// ============================================================================

// GET /students/:studentId/expired-applications
studentLicenseRoutes.get(
  "/:studentId/expired-applications",
  authenticateAccount,
  getExpiredApplications
);

// GET /students/:studentId/reapply-eligibility/:classId
studentLicenseRoutes.get(
  "/:studentId/reapply-eligibility/:classId",
  authenticateAccount,
  getReapplyEligibility
);

// POST /students/:studentId/reapply/:classId
studentLicenseRoutes.post(
  "/:studentId/reapply/:classId",
  authenticateAccount,
  auditLogMiddleware("LicenseApplication"),
  reapplyForClass
);

export default studentLicenseRoutes;
