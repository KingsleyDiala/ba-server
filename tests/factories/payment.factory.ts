/**
 * Payment Factory
 * Factory functions for creating payment and credit transaction test data
 */

/**
 * Transaction types
 */
export type TransactionType = "TOP_UP" | "DEDUCTION" | "REFUND" | "LESSON_PAYMENT" | "ADJUSTMENT";

/**
 * Payment method types
 */
export type PaymentMethod = "CASH" | "BANK_TRANSFER" | "CREDIT_CARD" | "PAYPAL" | "STRIPE";

/**
 * Credit transaction data
 */
export interface CreditTransactionData {
  id: string;
  student_id: string;
  fahrschule_id: string;
  type: TransactionType;
  amount: number;
  balance_after: number;
  description: string;
  payment_method?: PaymentMethod;
  reference?: string;
  invoice_id?: string;
  booking_request_id?: string;
  created_by?: string;
  created_at: Date;
}

/**
 * Student balance data
 */
export interface StudentBalanceData {
  student_id: string;
  balance: number;
  last_transaction_at?: Date;
  pending_charges: number;
}

/**
 * Top-up request data
 */
export interface TopUpRequestData {
  amount: number;
  payment_method: PaymentMethod;
  reference?: string;
  notes?: string;
}

/**
 * Deduction request data
 */
export interface DeductionRequestData {
  amount: number;
  description: string;
  booking_request_id?: string;
}

/**
 * Create credit transaction test data
 */
export const createCreditTransactionData = (
  overrides: Partial<CreditTransactionData> = {}
): CreditTransactionData => {
  const now = new Date();
  const uniqueId = Date.now();

  return {
    id: `transaction-${uniqueId}`,
    student_id: "test-student-id",
    fahrschule_id: "test-fahrschule-id",
    type: "TOP_UP",
    amount: 100,
    balance_after: 100,
    description: "Account top-up",
    payment_method: "BANK_TRANSFER",
    created_at: now,
    ...overrides,
  };
};

/**
 * Create top-up request data
 */
export const createTopUpRequestData = (
  overrides: Partial<TopUpRequestData> = {}
): TopUpRequestData => ({
  amount: 100,
  payment_method: "BANK_TRANSFER",
  reference: `REF-${Date.now()}`,
  notes: "Test top-up",
  ...overrides,
});

/**
 * Create deduction request data
 */
export const createDeductionRequestData = (
  overrides: Partial<DeductionRequestData> = {}
): DeductionRequestData => ({
  amount: 50,
  description: "Lesson payment",
  ...overrides,
});

/**
 * Create student balance data
 */
export const createStudentBalanceData = (
  overrides: Partial<StudentBalanceData> = {}
): StudentBalanceData => ({
  student_id: "test-student-id",
  balance: 500,
  last_transaction_at: new Date(),
  pending_charges: 0,
  ...overrides,
});

/**
 * Create transaction history
 */
export const createTransactionHistory = (
  studentId: string,
  count: number,
  baseOverrides: Partial<CreditTransactionData> = {}
): CreditTransactionData[] => {
  let balance = 0;
  const transactions: CreditTransactionData[] = [];

  for (let i = 0; i < count; i++) {
    const isTopUp = i % 3 === 0; // Every 3rd transaction is a top-up
    const amount = isTopUp ? 100 : 50;
    balance += isTopUp ? amount : -amount;

    transactions.push(
      createCreditTransactionData({
        id: `transaction-${i + 1}`,
        student_id: studentId,
        type: isTopUp ? "TOP_UP" : "DEDUCTION",
        amount: isTopUp ? amount : -amount,
        balance_after: balance,
        description: isTopUp ? "Account top-up" : "Lesson payment",
        created_at: new Date(Date.now() - (count - i) * 24 * 60 * 60 * 1000), // Spread over days
        ...baseOverrides,
      })
    );
  }

  return transactions;
};

/**
 * Can book check response
 */
export interface CanBookResponse {
  can_book: boolean;
  reason?: string;
  balance: number;
  required_balance: number;
}

/**
 * Create can book response
 */
export const createCanBookResponse = (
  overrides: Partial<CanBookResponse> = {}
): CanBookResponse => ({
  can_book: true,
  balance: 500,
  required_balance: 50,
  ...overrides,
});

/**
 * Refund request data
 */
export interface RefundRequestData {
  reason: string;
  partial_amount?: number;
}

/**
 * Create refund request data
 */
export const createRefundRequestData = (
  overrides: Partial<RefundRequestData> = {}
): RefundRequestData => ({
  reason: "Cancellation refund",
  ...overrides,
});

/**
 * Invoice payment request data
 */
export interface InvoicePaymentRequestData {
  payment_method: PaymentMethod;
  reference?: string;
  notes?: string;
  partial_amount?: number;
}

/**
 * Create invoice payment request data
 */
export const createInvoicePaymentRequestData = (
  overrides: Partial<InvoicePaymentRequestData> = {}
): InvoicePaymentRequestData => ({
  payment_method: "BANK_TRANSFER",
  reference: `PAY-${Date.now()}`,
  notes: "Invoice payment",
  ...overrides,
});
