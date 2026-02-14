/**
 * Invoice API Types
 *
 * This file contains all TypeScript interfaces and types that the frontend
 * should expect when consuming the Invoice API endpoints.
 *
 * Base URL: /api/v1/fahrschule/invoices
 *
 * Endpoints:
 * - GET    /                 - List all invoices
 * - GET    /:id              - Get a single invoice by ID
 * - GET    /:id/pdf          - Get invoice PDF
 * - GET    /:id/exists       - Check if invoice exists
 * - POST   /                 - Create a new invoice
 * - PUT    /:id              - Update an existing invoice
 * - DELETE /                 - Delete invoices
 * - POST   /:id/finalize     - Finalize invoice (DRAFT -> SENT)
 * - POST   /:id/void         - Void an invoice
 * - POST   /:id/credit-note  - Create credit note for invoice
 *
 * Last Updated: December 2025
 */

// ===============================================
// ENUMS - Must match backend database enums
// ===============================================

/**
 * Invoice Status
 * Tracks the lifecycle of an invoice
 */
export enum InvoiceStatus {
  /** Invoice is being drafted, not yet sent to customer */
  DRAFT = "DRAFT",
  /** Invoice has been sent to customer */
  SENT = "SENT",
  /** Invoice has been partially paid */
  PARTIAL = "PARTIAL",
  /** Invoice has been fully paid */
  PAID = "PAID",
  /** Invoice is past due date */
  OVERDUE = "OVERDUE",
  /** Invoice has been voided/cancelled */
  VOIDED = "VOIDED",
  /** Invoice has been refunded (credit note issued) */
  REFUNDED = "REFUNDED",
}

/**
 * Invoice Type
 */
export enum InvoiceType {
  /** Standard invoice */
  INVOICE = "INVOICE",
  /** Credit note (Gutschrift) */
  CREDIT_NOTE = "CREDIT_NOTE",
}

/**
 * Coverage Category for line items
 */
export enum CoverageCategory {
  THEORY = "THEORY",
  PRACTICE = "PRACTICE",
  SPECIAL_TRIP = "SPECIAL_TRIP",
  FEE = "FEE",
  EXAM = "EXAM",
  MATERIAL = "MATERIAL",
  ALL = "ALL",
}

// ===============================================
// MAIN INTERFACES
// ===============================================

/**
 * Invoice Line Item
 */
export interface InvoiceLineItem {
  id: string;
  invoice_id: string;
  description: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
  total: number;
  category: CoverageCategory | null;
  created_at: string;
  updated_at: string;
}

/**
 * Training Invoice entity
 */
export interface TrainingInvoice {
  id: string;
  student_id: string | null;
  benefactor_id: string | null;
  invoice_number: number;
  invoice_number_formatted: string | null;
  invoice_type: InvoiceType;
  status: InvoiceStatus;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  amount_paid: number;
  balance_due: number;
  issue_date: string;
  due_date: string;
  sent_at: string | null;
  paid_at: string | null;
  voided_at: string | null;
  void_reason: string | null;
  notes: string | null;
  /** ID of original invoice if this is a credit note */
  original_invoice_id: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Invoice with line items
 */
export interface TrainingInvoiceWithItems extends TrainingInvoice {
  invoice_line_items: InvoiceLineItem[];
}

/**
 * Invoice with related student/benefactor information
 */
export interface TrainingInvoiceWithRelations extends TrainingInvoiceWithItems {
  student: {
    id: string;
    first_name: string;
    last_name: string;
    email: string | null;
  } | null;
  benefactor: {
    id: string;
    first_name: string;
    last_name: string;
    email: string | null;
  } | null;
}

// ===============================================
// REQUEST TYPES
// ===============================================

/**
 * Create Invoice Line Item Request
 */
export interface CreateInvoiceLineItemRequest {
  description: string;
  quantity: number;
  unit_price: number;
  tax_rate?: number;
  category?: CoverageCategory;
}

/**
 * Create Invoice Request Body
 */
export interface CreateInvoiceRequest {
  student_id?: string;
  benefactor_id?: string;
  invoice_type?: InvoiceType;
  due_date?: string;
  notes?: string;
  line_items: CreateInvoiceLineItemRequest[];
}

/**
 * Update Invoice Request Body
 */
export interface UpdateInvoiceRequest {
  status?: InvoiceStatus;
  due_date?: string;
  notes?: string | null;
  line_items?: CreateInvoiceLineItemRequest[];
}

/**
 * Void Invoice Request Body
 */
export interface VoidInvoiceRequest {
  reason: string;
}

/**
 * Create Credit Note Request Body
 */
export interface CreateCreditNoteRequest {
  reason: string;
  /** Optional custom line items. If not provided, mirrors original invoice */
  line_items?: CreateInvoiceLineItemRequest[];
}

/**
 * Delete Invoices Request Body
 */
export interface DeleteInvoicesRequest {
  ids: string[];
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
 * GET / - List Invoices Response
 */
export type ListInvoicesResponse = ApiResponse<{
  invoices: TrainingInvoiceWithRelations[];
  total: number;
  page: number;
  limit: number;
}>;

/**
 * GET /:id - Get Single Invoice Response
 */
export type GetInvoiceResponse = ApiResponse<TrainingInvoiceWithRelations>;

/**
 * POST / - Create Invoice Response
 */
export type CreateInvoiceResponse = ApiResponse<TrainingInvoiceWithItems>;

/**
 * PUT /:id - Update Invoice Response
 */
export type UpdateInvoiceResponse = ApiResponse<TrainingInvoiceWithItems>;

/**
 * DELETE / - Delete Invoices Response
 */
export type DeleteInvoicesResponse = ApiResponse<{
  deleted: number;
}>;

/**
 * POST /:id/finalize - Finalize Invoice Response
 */
export type FinalizeInvoiceResponse = ApiResponse<{
  invoice: TrainingInvoice;
  emailSent: boolean;
}>;

/**
 * POST /:id/void - Void Invoice Response
 */
export type VoidInvoiceResponse = ApiResponse<{
  invoice: TrainingInvoice;
  emailSent: boolean;
}>;

/**
 * POST /:id/credit-note - Create Credit Note Response
 */
export type CreateCreditNoteResponse = ApiResponse<{
  creditNote: TrainingInvoice;
  emailSent: boolean;
}>;

/**
 * GET /:id/exists - Check Invoice Exists Response
 */
export type InvoiceExistsResponse = ApiResponse<{
  exists: boolean;
}>;

// ===============================================
// ERROR TYPES
// ===============================================

/**
 * Validation Error Response
 */
export interface ValidationError {
  success: false;
  message: string;
  errors?: Array<{
    path: string[];
    message: string;
  }>;
}

/**
 * Invoice-specific Error Codes
 */
export type InvoiceErrorCode =
  | "invoice_not_found"
  | "invoice_already_finalized"
  | "invoice_already_voided"
  | "invoice_cannot_be_voided"
  | "invoice_has_payments"
  | "credit_note_exists"
  | "invalid_invoice_status";

// ===============================================
// STATUS DISPLAY HELPERS
// ===============================================

/**
 * Status display information for UI rendering
 */
export interface InvoiceStatusDisplay {
  label: string;
  color: "gray" | "yellow" | "blue" | "green" | "red" | "orange" | "purple";
  description: string;
}

/**
 * Status display map for EN locale
 */
export const INVOICE_STATUS_DISPLAY_EN: Record<InvoiceStatus, InvoiceStatusDisplay> = {
  [InvoiceStatus.DRAFT]: {
    label: "Draft",
    color: "gray",
    description: "Invoice is being prepared, not yet sent",
  },
  [InvoiceStatus.SENT]: {
    label: "Sent",
    color: "blue",
    description: "Invoice has been sent to customer",
  },
  [InvoiceStatus.PARTIAL]: {
    label: "Partially Paid",
    color: "yellow",
    description: "Invoice has been partially paid",
  },
  [InvoiceStatus.PAID]: {
    label: "Paid",
    color: "green",
    description: "Invoice has been fully paid",
  },
  [InvoiceStatus.OVERDUE]: {
    label: "Overdue",
    color: "red",
    description: "Invoice is past due date",
  },
  [InvoiceStatus.VOIDED]: {
    label: "Voided",
    color: "gray",
    description: "Invoice has been cancelled",
  },
  [InvoiceStatus.REFUNDED]: {
    label: "Refunded",
    color: "purple",
    description: "Invoice has been refunded",
  },
};

/**
 * Status display map for DE locale
 */
export const INVOICE_STATUS_DISPLAY_DE: Record<InvoiceStatus, InvoiceStatusDisplay> = {
  [InvoiceStatus.DRAFT]: {
    label: "Entwurf",
    color: "gray",
    description: "Rechnung wird erstellt, noch nicht versendet",
  },
  [InvoiceStatus.SENT]: {
    label: "Versendet",
    color: "blue",
    description: "Rechnung wurde an den Kunden versendet",
  },
  [InvoiceStatus.PARTIAL]: {
    label: "Teilweise bezahlt",
    color: "yellow",
    description: "Rechnung wurde teilweise bezahlt",
  },
  [InvoiceStatus.PAID]: {
    label: "Bezahlt",
    color: "green",
    description: "Rechnung wurde vollständig bezahlt",
  },
  [InvoiceStatus.OVERDUE]: {
    label: "Überfällig",
    color: "red",
    description: "Rechnung ist überfällig",
  },
  [InvoiceStatus.VOIDED]: {
    label: "Storniert",
    color: "gray",
    description: "Rechnung wurde storniert",
  },
  [InvoiceStatus.REFUNDED]: {
    label: "Erstattet",
    color: "purple",
    description: "Rechnung wurde erstattet",
  },
};

/**
 * Invoice type display map for EN locale
 */
export const INVOICE_TYPE_DISPLAY_EN: Record<InvoiceType, string> = {
  [InvoiceType.INVOICE]: "Invoice",
  [InvoiceType.CREDIT_NOTE]: "Credit Note",
};

/**
 * Invoice type display map for DE locale
 */
export const INVOICE_TYPE_DISPLAY_DE: Record<InvoiceType, string> = {
  [InvoiceType.INVOICE]: "Rechnung",
  [InvoiceType.CREDIT_NOTE]: "Gutschrift",
};
