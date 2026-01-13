/**
 * Types for Financial Reconciliation System
 */

import { Decimal } from "@prisma/client/runtime/library";
import type { PrismaClient } from "@prisma/client";
import {
  LedgerEntryType,
  LedgerReferenceType,
  DiscrepancyEntityType,
  DiscrepancyType,
  DiscrepancyStatus,
  ReconciliationRunType,
  ReconciliationRunStatus,
  ReconciliationTrigger,
} from "@prisma/client";

// Re-export Prisma enums
export {
  LedgerEntryType,
  LedgerReferenceType,
  DiscrepancyEntityType,
  DiscrepancyType,
  DiscrepancyStatus,
  ReconciliationRunType,
  ReconciliationRunStatus,
  ReconciliationTrigger,
};

/**
 * Type for Prisma transaction client
 */
export type PrismaTransaction = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;

/**
 * Entity type for balance operations
 */
export type EntityType = "student" | "benefactor";

/**
 * Input for creating a ledger entry
 */
export interface CreateLedgerEntryInput {
  entityType: EntityType;
  entityId: string;
  entryType: LedgerEntryType;
  amount: Decimal;
  referenceType: LedgerReferenceType;
  referenceId: string;
  description: string;
  recordedById?: string;
}

/**
 * Result of pre-transaction verification
 */
export interface VerificationResult {
  verified: boolean;
  balance: Decimal;
  storedBalance?: Decimal;
  difference?: Decimal;
}

/**
 * Result of discrepancy check
 */
export interface DiscrepancyCheckResult {
  hasDiscrepancy: boolean;
  discrepancyId?: string;
}

/**
 * Reconciliation run summary
 */
export interface ReconciliationSummary {
  students: {
    total: number;
    checked: number;
    discrepancies: number;
  };
  benefactors: {
    total: number;
    checked: number;
    discrepancies: number;
  };
  invoices: {
    total: number;
    checked: number;
    discrepancies: number;
  };
  appointments: {
    total: number;
    checked: number;
    discrepancies: number;
  };
  ledger: {
    entriesChecked: number;
    brokenChains: number;
  };
}

/**
 * Discrepancy list filter options
 */
export interface DiscrepancyFilterOptions {
  entityType?: DiscrepancyEntityType;
  status?: DiscrepancyStatus;
  startDate?: Date;
  endDate?: Date;
  reconciliationRunId?: string;
  page?: number;
  pageSize?: number;
}

/**
 * Discrepancy update input
 */
export interface UpdateDiscrepancyInput {
  status?: DiscrepancyStatus;
  resolutionNotes?: string;
  resolvedById?: string;
}

/**
 * Appointment with lesson package for pricing verification
 */
export interface AppointmentForPricing {
  id: string;
  price: Decimal;
  units?: number | null;
  product_id?: string | null;
  class_id?: string | null;
  lesson_package?: {
    id: string;
    main_class_price: number;
    additional_class_price?: number | null;
  } | null;
}
