/**
 * Payment & Credit Transaction API Types
 *
 * This file contains all TypeScript interfaces and types that the frontend
 * should expect when consuming the Payment/Credit API endpoints.
 *
 * Base URL: /api/v1/fahrschule/payments
 *
 * Endpoints:
 * - GET    /students/:studentId/balance      - Get student's current balance
 * - GET    /students/:studentId/transactions - Get student's transaction history
 * - GET    /students/:studentId/invoices     - Get student's invoices
 * - POST   /top-up                           - Create credit top-up
 * - POST   /deduct                           - Create deduction
 * - POST   /refund                           - Create refund
 * - POST   /invoices/:id/payment             - Record invoice payment
 * - GET    /students/:studentId/can-book     - Check booking eligibility
 *
 * Last Updated: December 2025
 */

// ===============================================
// ENUMS - Must match backend database enums
// ===============================================

/**
 * Credit Transaction Type
 */
export enum CreditTransactionType {
  /** Payment received (credit added) */
  TOP_UP = "TOP_UP",
  /** Charge for service (credit deducted) */
  DEDUCTION = "DEDUCTION",
  /** Refund issued */
  REFUND = "REFUND",
  /** Invoice payment */
  INVOICE_PAYMENT = "INVOICE_PAYMENT",
  /** Balance adjustment (credit note, correction) */
  ADJUSTMENT = "ADJUSTMENT",
  /** Transfer between accounts */
  TRANSFER = "TRANSFER",
}

/**
 * Payment Gateway Providers
 */
export enum GatewayProvider {
  STRIPE = "STRIPE",
  PAYPAL = "PAYPAL",
  BANK_TRANSFER = "BANK_TRANSFER",
  CASH = "CASH",
  CARD = "CARD",
  OTHER = "OTHER",
}

// ===============================================
// MAIN INTERFACES
// ===============================================

/**
 * Credit Transaction entity
 */
export interface CreditTransaction {
  id: string;
  student_id: string;
  invoice_id: string | null;
  benefactor_id: string | null;
  type: CreditTransactionType;
  amount: number;
  description: string | null;
  gateway_provider: string | null;
  gateway_reference: string | null;
  date: string;
  /** ID of original transaction if this is a refund */
  original_transaction_id: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Credit Transaction with related data
 */
export interface CreditTransactionWithRelations extends CreditTransaction {
  student: {
    id: string;
    first_name: string;
    last_name: string;
  } | null;
  invoice: {
    id: string;
    invoice_number_formatted: string;
    total_amount: number;
  } | null;
  benefactor: {
    id: string;
    first_name: string;
    last_name: string;
  } | null;
  /** Original transaction if this is a refund */
  original_transaction: CreditTransaction | null;
}

/**
 * Student Balance Information
 */
export interface StudentBalance {
  student_id: string;
  balance: number;
  last_transaction_at: string | null;
  booking_restricted: boolean;
  restriction_reason: string | null;
}

/**
 * Booking Eligibility Check Result
 */
export interface BookingEligibility {
  canBook: boolean;
  reason?: string;
  balance: number;
}

// ===============================================
// REQUEST TYPES
// ===============================================

/**
 * Top-Up Request Body
 * Creates a credit top-up (payment received)
 */
export interface TopUpRequest {
  student_id: string;
  amount: number;
  description?: string;
  gateway_provider?: GatewayProvider | string;
  gateway_reference?: string;
  /** Whether to auto-apply to oldest unpaid invoices. Default: true */
  auto_apply_to_invoices?: boolean;
}

/**
 * Deduction Request Body
 * Creates a deduction (charge for service)
 */
export interface DeductionRequest {
  student_id: string;
  amount: number;
  description?: string;
  invoice_id?: string;
  /** Whether to check benefactor coverage. Default: true */
  check_benefactor_coverage?: boolean;
  category?: string;
}

/**
 * Refund Request Body
 * Creates a refund for an existing transaction
 */
export interface RefundRequest {
  original_transaction_id: string;
  /** Partial refund amount. If not provided, full refund */
  amount?: number;
  reason?: string;
  gateway_provider?: GatewayProvider | string;
  gateway_reference?: string;
}

/**
 * Invoice Payment Request Body
 * Records a payment against an invoice
 */
export interface InvoicePaymentRequest {
  invoice_id: string;
  amount: number;
  description?: string;
  gateway_provider?: GatewayProvider | string;
  gateway_reference?: string;
}

/**
 * Transaction Query Parameters
 */
export interface TransactionQueryParams {
  page?: number;
  limit?: number;
  type?: CreditTransactionType;
  from_date?: string;
  to_date?: string;
  sort_by?: "date" | "amount" | "created_at";
  sort_order?: "asc" | "desc";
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
 * GET /students/:studentId/balance - Get Balance Response
 */
export type GetBalanceResponse = ApiResponse<StudentBalance>;

/**
 * GET /students/:studentId/can-book - Check Booking Eligibility Response
 */
export type CheckBookingEligibilityResponse = ApiResponse<BookingEligibility>;

/**
 * GET /students/:studentId/transactions - List Transactions Response
 */
export type ListTransactionsResponse = ApiResponse<{
  transactions: CreditTransactionWithRelations[];
  total: number;
  page: number;
  limit: number;
  summary: {
    totalTopUps: number;
    totalDeductions: number;
    totalRefunds: number;
    netBalance: number;
  };
}>;

/**
 * POST /top-up - Create Top-Up Response
 */
export type CreateTopUpResponse = ApiResponse<{
  transaction: CreditTransactionWithRelations;
  newBalance: number;
  invoicesApplied?: Array<{
    invoice_id: string;
    amount_applied: number;
    new_balance_due: number;
  }>;
}>;

/**
 * POST /deduct - Create Deduction Response
 */
export type CreateDeductionResponse = ApiResponse<{
  transaction: CreditTransactionWithRelations;
  newBalance: number;
  benefactorCoverage?: {
    benefactor_id: string;
    amount_covered: number;
    remaining_coverage: number;
  };
}>;

/**
 * POST /refund - Create Refund Response
 */
export type CreateRefundResponse = ApiResponse<{
  transaction: CreditTransactionWithRelations;
  originalTransaction: CreditTransaction;
  newBalance: number;
}>;

/**
 * POST /invoices/:id/payment - Record Invoice Payment Response
 */
export type RecordInvoicePaymentResponse = ApiResponse<{
  transaction: CreditTransactionWithRelations;
  invoice: {
    id: string;
    invoice_number_formatted: string;
    total_amount: number;
    amount_paid: number;
    balance_due: number;
    status: string;
  };
  newStudentBalance: number;
}>;

// ===============================================
// ERROR TYPES
// ===============================================

/**
 * Payment-specific Error Codes
 */
export type PaymentErrorCode =
  | "insufficient_balance"
  | "credit_limit_exceeded"
  | "transaction_not_found"
  | "invoice_already_paid"
  | "refund_exceeds_original"
  | "booking_restricted"
  | "invalid_amount"
  | "benefactor_coverage_exhausted";

/**
 * Payment Error Response
 */
export interface PaymentError {
  success: false;
  message: string;
  code?: PaymentErrorCode;
  details?: {
    currentBalance?: number;
    requiredAmount?: number;
    creditLimit?: number;
  };
}

// ===============================================
// DISPLAY HELPERS
// ===============================================

/**
 * Transaction type display information
 */
export interface TransactionTypeDisplay {
  label: string;
  color: "green" | "red" | "blue" | "yellow" | "gray";
  icon: string;
}

/**
 * Transaction type display map for EN locale
 */
export const TRANSACTION_TYPE_DISPLAY_EN: Record<CreditTransactionType, TransactionTypeDisplay> = {
  [CreditTransactionType.TOP_UP]: {
    label: "Top-Up",
    color: "green",
    icon: "plus-circle",
  },
  [CreditTransactionType.DEDUCTION]: {
    label: "Deduction",
    color: "red",
    icon: "minus-circle",
  },
  [CreditTransactionType.REFUND]: {
    label: "Refund",
    color: "blue",
    icon: "arrow-uturn-left",
  },
  [CreditTransactionType.INVOICE_PAYMENT]: {
    label: "Invoice Payment",
    color: "green",
    icon: "document-check",
  },
  [CreditTransactionType.ADJUSTMENT]: {
    label: "Adjustment",
    color: "yellow",
    icon: "adjustments-horizontal",
  },
  [CreditTransactionType.TRANSFER]: {
    label: "Transfer",
    color: "gray",
    icon: "arrows-right-left",
  },
};

/**
 * Transaction type display map for DE locale
 */
export const TRANSACTION_TYPE_DISPLAY_DE: Record<CreditTransactionType, TransactionTypeDisplay> = {
  [CreditTransactionType.TOP_UP]: {
    label: "Aufladung",
    color: "green",
    icon: "plus-circle",
  },
  [CreditTransactionType.DEDUCTION]: {
    label: "Abbuchung",
    color: "red",
    icon: "minus-circle",
  },
  [CreditTransactionType.REFUND]: {
    label: "Rückerstattung",
    color: "blue",
    icon: "arrow-uturn-left",
  },
  [CreditTransactionType.INVOICE_PAYMENT]: {
    label: "Rechnungszahlung",
    color: "green",
    icon: "document-check",
  },
  [CreditTransactionType.ADJUSTMENT]: {
    label: "Korrektur",
    color: "yellow",
    icon: "adjustments-horizontal",
  },
  [CreditTransactionType.TRANSFER]: {
    label: "Überweisung",
    color: "gray",
    icon: "arrows-right-left",
  },
};

/**
 * Format currency for display
 */
export function formatCurrency(amount: number, locale: "de" | "en" = "de"): string {
  return new Intl.NumberFormat(locale === "de" ? "de-DE" : "en-US", {
    style: "currency",
    currency: "EUR",
  }).format(amount);
}
