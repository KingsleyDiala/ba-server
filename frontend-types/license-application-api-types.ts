/**
 * License Application API Types
 *
 * This file contains all TypeScript interfaces and types that the frontend
 * should expect when consuming the License Application API endpoints.
 *
 * Base URL: /api/v1/fahrschule/students/:studentId/license-applications
 *
 * Endpoints:
 * - GET    /                 - List all license applications for a student
 * - GET    /:id              - Get a single license application by ID
 * - POST   /                 - Create a new license application
 * - PATCH  /:id              - Update an existing license application
 * - DELETE /:id              - Delete a license application
 *
 * Last Updated: January 2025
 */

// ===============================================
// ENUMS - Must match backend database enums
// ===============================================

/**
 * License Application Status
 * Tracks the lifecycle of a TÜV Führerscheinantrag (license application)
 */
export enum ApplicationStatus {
  /** Haven't started the application process */
  NOT_STARTED = "NOT_STARTED",
  /** Gathering required documents */
  DOCUMENTS_PENDING = "DOCUMENTS_PENDING",
  /** Submitted to authority (TÜV) */
  SUBMITTED = "SUBMITTED",
  /** Approved - student can now schedule exams */
  APPROVED = "APPROVED",
  /** Rejected - missing documents or other issues */
  REJECTED = "REJECTED",
  /** Application expired - needs renewal */
  EXPIRED = "EXPIRED",
}

// ===============================================
// MAIN INTERFACES
// ===============================================

/**
 * License Application entity
 * Represents a student's application for a specific license class
 */
export interface LicenseApplication {
  id: string;
  student_id: string;
  class_id: string;
  status: ApplicationStatus;
  /** Date the application was submitted to authority */
  submission_date: string | null;
  /** Date the application was approved */
  approval_date: string | null;
  /** Date the application expires if exam not taken */
  expiry_date: string | null;
  /** Reason for rejection (if status is REJECTED) */
  rejection_reason: string | null;
  /** TÜV/authority reference number */
  authority_reference: string | null;
  /** Additional notes */
  notes: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * License Application with related class information
 */
export interface LicenseApplicationWithClass extends LicenseApplication {
  class: {
    id: string;
    name: string;
  };
}

// ===============================================
// REQUEST TYPES
// ===============================================

/**
 * Create License Application Request Body
 */
export interface CreateLicenseApplicationRequest {
  class_id: string;
  status?: ApplicationStatus;
  submission_date?: string;
  approval_date?: string;
  expiry_date?: string;
  rejection_reason?: string;
  authority_reference?: string;
  notes?: string;
}

/**
 * Update License Application Request Body
 */
export interface UpdateLicenseApplicationRequest {
  status?: ApplicationStatus;
  submission_date?: string | null;
  approval_date?: string | null;
  expiry_date?: string | null;
  rejection_reason?: string | null;
  authority_reference?: string | null;
  notes?: string | null;
}

// ===============================================
// RESPONSE TYPES
// ===============================================

/**
 * Base API Response structure
 */
export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

/**
 * GET / - List License Applications Response
 */
export type ListLicenseApplicationsResponse = ApiResponse<LicenseApplicationWithClass[]>;

/**
 * GET /:id - Get Single License Application Response
 */
export type GetLicenseApplicationResponse = ApiResponse<LicenseApplicationWithClass>;

/**
 * POST / - Create License Application Response
 */
export type CreateLicenseApplicationResponse = ApiResponse<LicenseApplication>;

/**
 * PATCH /:id - Update License Application Response
 */
export type UpdateLicenseApplicationResponse = ApiResponse<LicenseApplication>;

/**
 * DELETE /:id - Delete License Application Response
 */
export type DeleteLicenseApplicationResponse = ApiResponse<null>;

// ===============================================
// ERROR TYPES
// ===============================================

/**
 * Validation Error Response
 * Returned when request validation fails
 */
export interface ValidationError {
  success: false;
  error: string;
  details?: Array<{
    field: string;
    message: string;
  }>;
}

/**
 * Application-specific Error Codes
 */
export type LicenseApplicationErrorCode =
  | "application_not_found"
  | "application_expired"
  | "student_not_enrolled"
  | "duplicate_application";

// ===============================================
// STATUS DISPLAY HELPERS
// ===============================================

/**
 * Status display information for UI rendering
 */
export interface ApplicationStatusDisplay {
  label: string;
  color: "gray" | "yellow" | "blue" | "green" | "red" | "orange";
  description: string;
}

/**
 * Status display map for EN locale
 */
export const APPLICATION_STATUS_DISPLAY_EN: Record<ApplicationStatus, ApplicationStatusDisplay> = {
  [ApplicationStatus.NOT_STARTED]: {
    label: "Not Started",
    color: "gray",
    description: "Application process has not been started",
  },
  [ApplicationStatus.DOCUMENTS_PENDING]: {
    label: "Documents Pending",
    color: "yellow",
    description: "Gathering required documents for submission",
  },
  [ApplicationStatus.SUBMITTED]: {
    label: "Submitted",
    color: "blue",
    description: "Application submitted to authority, awaiting review",
  },
  [ApplicationStatus.APPROVED]: {
    label: "Approved",
    color: "green",
    description: "Application approved, student can schedule exams",
  },
  [ApplicationStatus.REJECTED]: {
    label: "Rejected",
    color: "red",
    description: "Application rejected by authority",
  },
  [ApplicationStatus.EXPIRED]: {
    label: "Expired",
    color: "orange",
    description: "Application has expired and needs renewal",
  },
};

/**
 * Status display map for DE locale
 */
export const APPLICATION_STATUS_DISPLAY_DE: Record<ApplicationStatus, ApplicationStatusDisplay> = {
  [ApplicationStatus.NOT_STARTED]: {
    label: "Nicht gestartet",
    color: "gray",
    description: "Antragsprozess wurde noch nicht gestartet",
  },
  [ApplicationStatus.DOCUMENTS_PENDING]: {
    label: "Dokumente ausstehend",
    color: "yellow",
    description: "Erforderliche Dokumente werden gesammelt",
  },
  [ApplicationStatus.SUBMITTED]: {
    label: "Eingereicht",
    color: "blue",
    description: "Antrag bei der Behörde eingereicht, wird geprüft",
  },
  [ApplicationStatus.APPROVED]: {
    label: "Genehmigt",
    color: "green",
    description: "Antrag genehmigt, Prüfungen können geplant werden",
  },
  [ApplicationStatus.REJECTED]: {
    label: "Abgelehnt",
    color: "red",
    description: "Antrag von der Behörde abgelehnt",
  },
  [ApplicationStatus.EXPIRED]: {
    label: "Abgelaufen",
    color: "orange",
    description: "Antrag ist abgelaufen und muss erneuert werden",
  },
};
