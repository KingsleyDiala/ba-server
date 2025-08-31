export interface registerStudentRequestType {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  middle_name?: string;
  telephone: string;
  address: string;
  city: string;
  postcode: string;
  birthday: string;
  gender: string;
}

/**
 * Request interface for generating multiple documents for a student
 * Used in POST /api/v1/students/:studentId/documents/generate
 */
export interface GenerateStudentDocumentsRequest {
  /** Array of template UUIDs to generate. If omitted, generates all missing documents */
  templateIds?: string[];
  /** Skip templates that already have documents. Default: true */
  skipExisting?: boolean;
  /** Regenerate documents even if they exist (archives old ones). Default: false */
  forceRegenerate?: boolean;
  /** Custom variables to merge with template variables */
  customVariables?: Record<string, any>;
}

/**
 * Request interface for generating a specific document by template ID
 * Used in POST /api/v1/students/:studentId/documents/generate/:templateId
 */
export interface GenerateSpecificDocumentRequest {
  /** Regenerate document even if it exists (archives old one). Default: false */
  forceRegenerate?: boolean;
  /** Custom variables to merge with template variables */
  customVariables?: Record<string, any>;
}

/**
 * Parameters for document generation endpoints
 */
export interface DocumentGenerationParams {
  /** UUID of the student */
  studentId: string;
  /** UUID of the document template (for specific generation) */
  templateId?: string;
}

/**
 * Parameters for document signing endpoint
 */
export interface SignDocumentParams {
  /** UUID of the student */
  studentId: string;
  /** UUID of the document to sign */
  documentId: string;
}

/**
 * Request interface for document status queries
 */
export interface StudentDocumentStatusParams {
  /** UUID of the student */
  studentId: string;
}

/**
 * Request interface for listing student documents
 */
export interface GetStudentDocumentsRequest {
  /** Filter by document status */
  status?: string;
  /** Page number for pagination */
  page?: number;
  /** Number of documents per page */
  limit?: number;
}

/**
 * Simple, straightforward request interfaces for each endpoint
 */

export interface GenerateDocumentsRequestType extends Express.Request {
  body: GenerateStudentDocumentsRequest;
  params: DocumentGenerationParams;
}

export interface GenerateSpecificDocumentRequestType extends Express.Request {
  body: GenerateSpecificDocumentRequest;
  params: DocumentGenerationParams & { templateId: string };
}

export interface SignDocumentRequestType extends Express.Request {
  body: {};
  params: SignDocumentParams;
}

export interface DocumentStatusRequestType extends Express.Request {
  body: {};
  params: StudentDocumentStatusParams;
}

export interface GetDocumentsRequestType extends Express.Request {
  body: {};
  params: StudentDocumentStatusParams;
  query: GetStudentDocumentsRequest;
}
