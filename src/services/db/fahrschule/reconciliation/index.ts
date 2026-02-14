/**
 * Financial Reconciliation System
 *
 * Exports all reconciliation services for use across the application.
 */

// Types
export * from "./types.js";

// Balance Calculator
export {
  calculateStudentBalance,
  calculateBenefactorBalance,
  calculateInvoiceBalance,
  balancesMatch,
  getBalanceDifference,
  type CalculatedBalance,
  type InvoiceCalculatedBalance,
} from "./balanceCalculator.js";

// Ledger Service
export {
  createLedgerEntry,
  createVoidReversalEntry,
  verifyLedgerChain,
  getLedgerEntries,
} from "./ledgerService.js";

// Quick Verification Service
export {
  verifyBeforeTransaction,
  verifyInvoiceBeforePayment,
  checkBalanceWithoutBlocking,
} from "./quickVerificationService.js";

// Full Reconciliation Service
export {
  runFullReconciliation,
  getReconciliationRun,
  listReconciliationRuns,
  getLatestReconciliationRun,
  getRunProgress,
  isReconciliationRunning,
} from "./fullReconciliationService.js";

// Discrepancy Service
export {
  listDiscrepancies,
  getDiscrepancy,
  updateDiscrepancy,
  getDiscrepancyStats,
  hasUnresolvedDiscrepancies,
  bulkUpdateDiscrepancyStatus,
} from "./discrepancyService.js";

// Appointment Pricing Service
export {
  verifyAppointmentPricing,
  verifyAllAppointmentPricing,
  verifyAppointmentPricingById,
} from "./appointmentPricingService.js";

// Benefactor Financials Service
export {
  calculateBenefactorFinancials,
  syncBenefactorFinancials,
  syncAllBenefactorFinancials,
  type BenefactorFinancialSummary,
} from "./benefactorFinancialsService.js";

// Student Financials Service
export {
  calculateStudentFinancials,
  syncStudentFinancials,
  syncAllStudentFinancials,
  type StudentFinancialSummary,
} from "./studentFinancialsService.js";
