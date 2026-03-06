import { DocumentType, StudentDocumentStatus, DocumentPriority, Prisma } from "@prisma/client";

/**
 * Preview format options
 */
export type PreviewFormat = "pdf" | "html";

export type PageSize = "A4" | "Letter";

export type PageOrientation = "portrait" | "landscape";

/**
 * Options for document template preview generation
 */
export interface DocumentTemplatePreviewOptions {
  /** Sample data to populate template fields */
  sample_data?: Record<string, any>;
  /** Preview format (default: 'pdf') */
  format?: PreviewFormat;
  /** Language code for translations (default: 'en') */
  language?: string;
  /** Live template content from editor (bypasses DB content when provided) — TipTap JSON object or HTML string */
  template_content?: any; // eslint-disable-line @typescript-eslint/no-explicit-any -- Prisma JsonValue at runtime
  /** Live template variables from config panel (bypasses DB when provided) */
  template_variables?: Record<string, any>;
  /** Page configuration options */
  options?: {
    page_size?: PageSize;
    orientation?: PageOrientation;
    /** Include page numbers in the preview */
    include_page_numbers?: boolean;
  };
}

/**
 * Result interface for document template preview
 */
export interface DocumentTemplatePreviewResult {
  /** URL to generated preview file (if using file storage) */
  preview_url?: string;
  /** Base64 encoded PDF/HTML content (if returning inline) */
  preview_data?: string;
  /** Content type of the preview */
  content_type: string;
  /** When the preview expires (if using URL) */
  expires_at?: string;
}

/**
 * Options for generateSpecificDocumentsForStudent function
 */
export interface GenerateSpecificDocumentsOptions {
  /** Skip templates that already have documents. Default: true */
  skipExisting?: boolean;
  /** Regenerate documents even if they exist (archives old ones). Default: false */
  forceRegenerate?: boolean;
  /** Custom variables to merge with template variables */
  customVariables?: Record<string, any>;
  /** User ID of the person generating the documents */
  created_by?: string;
}

/**
 * Result interface for generateSpecificDocumentsForStudent function
 */
export interface GenerateSpecificDocumentsResult {
  /** Successfully generated documents */
  generatedDocuments: Array<{
    id: string;
    template_id: string;
    document_type: DocumentType;
    status: StudentDocumentStatus;
    created_at: Date;
    student_id: string;
    document_name: string;
    version_used: string;
  }>;
  /** Documents that were skipped with reasons */
  skippedDocuments: Array<{
    templateId: string;
    templateName: string;
    existingDocumentId: string;
    reason: string;
  }>;
  /** Errors that occurred during generation */
  errors: Array<{
    templateId: string;
    templateName: string;
    error: string;
  }>;
  /** Template IDs that were not found */
  missingTemplates: string[];
}

/**
 * Filters for getStudentDocuments function
 */
export interface GetStudentDocumentsFilters {
  /** Student UUID */
  student_id?: string;
  /** Document template UUID */
  template_id?: string;
  /** Document type filter */
  document_type?: DocumentType;
  /** Document status filter */
  status?: StudentDocumentStatus;
  /** Branch UUID filter */
  branch_id?: string;
  /** Created after date filter */
  created_from?: Date;
  /** Created before date filter */
  created_to?: Date;
  /** Expires after date filter */
  expires_from?: Date;
  /** Expires before date filter */
  expires_to?: Date;
  /** Page number for pagination */
  page?: number;
  /** Number of documents per page */
  limit?: number;
}

/**
 * Result interface for getStudentDocuments function
 */
export interface GetStudentDocumentsResult {
  /** Array of student documents */
  documents: Array<{
    id: string;
    template_id: string;
    student_id: string;
    document_name: string;
    document_type: DocumentType;
    status: StudentDocumentStatus;
    created_at: Date;
    generated_at?: Date;
    signed_at?: Date;
    expires_at?: Date;
    version_used: string;
    notes?: string;
    template: {
      id: string;
      name: string;
      description?: string;
      priority: DocumentPriority;
      requires_signature: boolean;
    };
  }>;
  /** Pagination information */
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

/**
 * File data interface for document signing
 */
export interface DocumentSignatureFileData {
  /** Original filename */
  name: string;
  /** File buffer data */
  data: Buffer;
  /** MIME type */
  mimetype: string;
  /** File size in bytes */
  size: number;
}

/**
 * Valid signature types for multi-signature consent forms
 */
export type SignatureType = "student" | "guardian1" | "guardian2" | "drivingSchool";

/**
 * Parameters for signing a student document
 */
export interface SignStudentDocumentParams {
  /** Document ID to sign */
  documentId: string;
  /** Signature file data */
  signatureFile: DocumentSignatureFileData;
  /** Type of signature being added */
  signatureType: SignatureType;
  /** Name of the signer (required for guardian signatures) */
  signerName?: string;
  /** Whether the signer confirmed their identity */
  confirmedIdentity: boolean;
}

/**
 * Individual signature status
 */
export interface SignatureStatus {
  /** Whether this signature has been collected */
  signed: boolean;
  /** Timestamp when signed */
  signedAt?: Date | null;
  /** Whether this signature is required */
  required: boolean;
  /** Name of the expected signer (for guardians) */
  signerName?: string | null;
  /** Name of who actually signed (for guardians) */
  actualSignerName?: string | null;
}

/**
 * Document signature status response
 */
export interface DocumentSignatureStatusResponse {
  /** Document ID */
  documentId: string;
  /** Whether all required signatures have been collected */
  fullySignedRequired: boolean;
  /** Whether the driving school signature is configured in layout settings */
  drivingSchoolSignatureConfigured: boolean;
  /** Driving school signature status */
  drivingSchool: SignatureStatus;
  /** Student signature status */
  student: SignatureStatus;
  /** First guardian signature status */
  guardian1: SignatureStatus;
  /** Second guardian signature status */
  guardian2: SignatureStatus;
}

/**
 * Document generation variables interface
 */
export interface DocumentVariables extends Record<string, any> {
  /** Student-specific variables */
  student_name?: string;
  student_email?: string;
  student_address?: string;
  student_phone?: string;
  /** Branch-specific variables */
  branch_name?: string;
  branch_address?: string;
  /** Class-specific variables */
  class_types?: string[];
  /** Custom variables */
  [key: string]: any;
}

/**
 * Document template data for creation
 */
export interface CreateDocumentTemplateData {
  name: string;
  description?: string;
  document_type: DocumentType;
  template_content: Prisma.InputJsonValue;
  template_variables?: Prisma.InputJsonValue;
  version: string;
  is_required?: boolean;
  legal_basis?: string;
  retention_period_days?: number;
  auto_generate?: boolean;
  requires_signature?: boolean;
  priority?: DocumentPriority;
  branch_id?: string;
  applicable_classes?: string[];
}

/**
 * Document generation data interface
 */
export interface GenerateDocumentData {
  student_id: string;
  template_id: string;
  variables_data: Prisma.InputJsonValue;
  notes?: string;
}

/**
 * Enhanced result interface for getStudentDocuments with available document types
 */
export interface GetStudentDocumentsWithTypesResult {
  /** Array of student documents */
  documents: any[]; // Using any[] to match current prisma result structure
  /** Available document types with descriptions */
  availableDocumentTypes: Array<{
    value: DocumentType;
    label: string;
    description: string;
  }>;
}
