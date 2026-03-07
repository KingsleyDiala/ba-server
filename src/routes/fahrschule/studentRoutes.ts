import express, { RequestHandler } from "express";
import {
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
} from "@/controllers/fahrschule/studentController.js";
import {
  generateExcuseLetterController,
  getStudentAppointmentsController,
  previewExcuseLetterController,
  sendExcuseLetterController,
} from "@/controllers/fahrschule/excuse-letter-controller.js";
import {
  generateAusbildungsnachweisController,
  getStudentTrainingDataController,
  previewAusbildungsnachweisController,
  sendAusbildungsnachweisController,
  getStudentLicenseClassesController,
} from "@/controllers/fahrschule/ausbildungsnachweis-controller.js";

// Utility type to safely cast typed handlers to Express RequestHandler
const asRequestHandler = <T>(handler: T): RequestHandler => handler as unknown as RequestHandler;
import {
  authenticateAccount,
  authorizeAccountPermissions,
  requireEntityOwnerOrPermission,
} from "@/middleware/account-auth-middleware.js";
import { restrictSelfUpdateFields } from "@/middleware/validators/fahrschule/restrictSelfUpdateFields.js";
import {
  createStudentValidatorMiddleware as validateCreateBody,
  editStudentValidatorMiddleware as validateUpdateBody,
} from "@/middleware/validators/fahrschule/studentValidationMiddleware.js";
import {
  validateSignatureUpload,
  validateStudentDocumentParams,
  validateGetStudentDocuments,
} from "@/middleware/validators/document-validators.js";
import { validateStudentEmail } from "@/middleware/validators/student-validators.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";
import fileUpload from "express-fileupload";

const studentRoutes = express.Router();

// Enable file upload middleware
studentRoutes.use(fileUpload());

// Get all form dependencies (must be before /:id route to avoid conflicts)
studentRoutes.get(
  "/form-dependencies",
  authenticateAccount,
  authorizeAccountPermissions("READ_USERS"),
  getStudentFormDependenciesController
);

// Validate student email availability
studentRoutes.get(
  "/validate-email",
  authenticateAccount,
  authorizeAccountPermissions("READ_USERS"),
  validateStudentEmail,
  validateStudentEmailController
);

// Validate student eligibility for license classes before registration
studentRoutes.post(
  "/validate-eligibility",
  authenticateAccount,
  authorizeAccountPermissions("READ_USERS"),
  validateEligibilityController
);

studentRoutes
  .route("/")
  .post(
    authenticateAccount,
    authorizeAccountPermissions("CREATE_STUDENTS"),
    validateCreateBody,
    auditLogMiddleware("Student"),
    registerStudent
  )
  .delete(
    authenticateAccount,
    authorizeAccountPermissions("DELETE_STUDENTS"),
    auditLogMiddleware("Student"),
    deleteStudent
  )
  .get(authenticateAccount, authorizeAccountPermissions("READ_STUDENTS"), getStudents);

studentRoutes
  .route("/:id")
  .patch(
    authenticateAccount,
    requireEntityOwnerOrPermission("id", "UPDATE_STUDENTS"),
    restrictSelfUpdateFields("id"),
    validateUpdateBody,
    auditLogMiddleware("Student"),
    updateStudent
  )
  // Allow students to access their own profile, or users with READ_STUDENTS permission
  .get(authenticateAccount, requireEntityOwnerOrPermission("id", "READ_STUDENTS"), getStudent);

// Allow students to view their own instructors, or users with READ_STUDENTS permission
studentRoutes.get(
  "/:id/instructors",
  authenticateAccount,
  requireEntityOwnerOrPermission("id", "READ_STUDENTS"),
  getStudentsInstructorsController
);

// Get student documents
// Allow students to view their own documents, or users with READ_DOCUMENTS permission
studentRoutes.get(
  "/:studentId/documents",
  authenticateAccount,
  requireEntityOwnerOrPermission("studentId", "READ_DOCUMENTS"),
  validateGetStudentDocuments,
  asRequestHandler(getStudentDocumentsController)
);

// Check student document status (shows missing/required documents)
// Allow students to view their own document status, or users with READ_DOCUMENTS permission
studentRoutes.get(
  "/:studentId/documents/status",
  authenticateAccount,
  requireEntityOwnerOrPermission("studentId", "READ_DOCUMENTS"),
  asRequestHandler(checkStudentDocumentStatusController)
);

// Generate missing documents for student (Failsafe - supports both bulk and specific)
studentRoutes.post(
  "/:studentId/documents/generate",
  authenticateAccount,
  authorizeAccountPermissions("CREATE_DOCUMENTS"),
  auditLogMiddleware("StudentDocument"),
  asRequestHandler(generateStudentDocumentsController)
);

// Generate a specific document for student by template ID
studentRoutes.post(
  "/:studentId/documents/generate/:templateId",
  authenticateAccount,
  authorizeAccountPermissions("CREATE_DOCUMENTS"),
  auditLogMiddleware("StudentDocument"),
  asRequestHandler(generateSpecificStudentDocumentController)
);

// Get signature status for a student document
// Allow students to view their own document status, or users with READ_DOCUMENTS permission
studentRoutes.get(
  "/:studentId/documents/:documentId/signature-status",
  authenticateAccount,
  requireEntityOwnerOrPermission("studentId", "READ_DOCUMENTS"),
  validateStudentDocumentParams,
  asRequestHandler(getDocumentSignatureStatusController)
);

// Sign student document
// Allow students to sign their own documents, or users with SIGN_DOCUMENTS permission
studentRoutes.post(
  "/:studentId/documents/:documentId/sign",
  authenticateAccount,
  requireEntityOwnerOrPermission("studentId", "SIGN_DOCUMENTS"),
  validateStudentDocumentParams,
  validateSignatureUpload,
  auditLogMiddleware("StudentDocument"),
  asRequestHandler(signStudentDocumentController)
);

// ============================================================================
// Student Class Assignment Routes
// ============================================================================

// Get student's assigned classes with training progress
// Allow students to view their own classes, or users with READ_STUDENTS permission
studentRoutes.get(
  "/:id/classes",
  authenticateAccount,
  requireEntityOwnerOrPermission("id", "READ_STUDENTS"),
  asRequestHandler(getStudentClassesController)
);

// Assign classes to a student
studentRoutes.post(
  "/:id/classes",
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_STUDENTS"),
  auditLogMiddleware("Student"),
  asRequestHandler(assignClassesToStudentController)
);

// Remove a class from a student
studentRoutes.delete(
  "/:id/classes/:classId",
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_STUDENTS"),
  auditLogMiddleware("Student"),
  asRequestHandler(removeClassFromStudentController)
);

// ============================================================================
// Student Progress Routes
// ============================================================================

// Get student's aggregated progress data
// Allow students to view their own progress, or users with READ_STUDENTS permission
studentRoutes.get(
  "/:id/progress",
  authenticateAccount,
  requireEntityOwnerOrPermission("id", "READ_STUDENTS"),
  asRequestHandler(getStudentProgressController)
);

// ============================================================================
// Student Invoice Routes
// ============================================================================

// Get student's invoices - allow students to view their own invoices, or users with READ_INVOICES permission
studentRoutes.get(
  "/:id/invoices",
  authenticateAccount,
  requireEntityOwnerOrPermission("id", "READ_INVOICES"),
  asRequestHandler(getStudentInvoicesController)
);

// Get a specific invoice PDF for a student - allow students to view their own invoice PDFs
studentRoutes.get(
  "/:id/invoices/:invoiceId/pdf",
  authenticateAccount,
  requireEntityOwnerOrPermission("id", "READ_INVOICES"),
  asRequestHandler(getStudentInvoicePdfController)
);

// ============================================================================
// Excuse Letter Routes
// ============================================================================

// Get available appointments for excuse letter
studentRoutes.get(
  "/:studentId/excuse-letter/appointments",
  authenticateAccount,
  authorizeAccountPermissions("READ_STUDENTS"),
  asRequestHandler(getStudentAppointmentsController)
);

// Generate excuse letter PDF
studentRoutes.post(
  "/:studentId/excuse-letter",
  authenticateAccount,
  authorizeAccountPermissions("CREATE_DOCUMENTS"),
  asRequestHandler(generateExcuseLetterController)
);

// Generate excuse letter preview (returns base64)
studentRoutes.post(
  "/:studentId/excuse-letter/preview",
  authenticateAccount,
  authorizeAccountPermissions("READ_STUDENTS"),
  asRequestHandler(previewExcuseLetterController)
);

// Send excuse letter via email
studentRoutes.post(
  "/:studentId/excuse-letter/send",
  authenticateAccount,
  authorizeAccountPermissions("CREATE_DOCUMENTS"),
  asRequestHandler(sendExcuseLetterController)
);

// ============================================================================
// Ausbildungsnachweis (Training Record) Routes
// ============================================================================

// Get available license classes for ausbildungsnachweis
studentRoutes.get(
  "/:studentId/ausbildungsnachweis/classes",
  authenticateAccount,
  authorizeAccountPermissions("READ_STUDENTS"),
  asRequestHandler(getStudentLicenseClassesController)
);

// Get student training data for ausbildungsnachweis
studentRoutes.get(
  "/:studentId/ausbildungsnachweis/data",
  authenticateAccount,
  authorizeAccountPermissions("READ_STUDENTS"),
  asRequestHandler(getStudentTrainingDataController)
);

// Generate ausbildungsnachweis PDF
studentRoutes.post(
  "/:studentId/ausbildungsnachweis",
  authenticateAccount,
  authorizeAccountPermissions("CREATE_DOCUMENTS"),
  asRequestHandler(generateAusbildungsnachweisController)
);

// Generate ausbildungsnachweis preview (returns base64)
studentRoutes.post(
  "/:studentId/ausbildungsnachweis/preview",
  authenticateAccount,
  authorizeAccountPermissions("READ_STUDENTS"),
  asRequestHandler(previewAusbildungsnachweisController)
);

// Send ausbildungsnachweis via email
studentRoutes.post(
  "/:studentId/ausbildungsnachweis/send",
  authenticateAccount,
  authorizeAccountPermissions("CREATE_DOCUMENTS"),
  asRequestHandler(sendAusbildungsnachweisController)
);

// =================================================================
// Transfer Training Imports (Fahrschulwechsel)
// =================================================================

// Get transfer training imports for a student
studentRoutes.get(
  "/:id/transfer-imports",
  authenticateAccount,
  authorizeAccountPermissions("READ_STUDENTS"),
  asRequestHandler(getTransferImportsController)
);

// Verify/reject a transfer training import
studentRoutes.patch(
  "/:id/transfer-imports/:importId/verify",
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_STUDENTS"),
  auditLogMiddleware("TransferTrainingImport"),
  asRequestHandler(verifyTransferImportController)
);

export default studentRoutes;
