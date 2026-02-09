import { Decimal } from "@prisma/client/runtime/library";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { createServiceMessages } from "@/utils/service-translation-helper.js";
import prisma from "../../../prismaClient.js";
import {
  CreditTransactionType,
  InvoiceStatus,
  InvoiceType,
  PaymentRecordStatus,
  PaymentType,
  ReceiptType,
  Prisma,
} from "@prisma/client";
import { v4 as uuidv4 } from "uuid";
import { generateInvoiceNumber } from "./paymentService.js";
import { getCompanySettings } from "./companySettings.js";
import { PAYMENT_METHOD_LABELS } from "./receiptService.js";
import { logger } from "@/utils/logger.js";
import { validateCouponService } from "./couponService.js";
import type { CouponValidationResult } from "./couponService.js";
import {
  verifyBeforeTransaction,
  verifyInvoiceBeforePayment,
  createLedgerEntry,
  syncBenefactorFinancials,
  syncStudentFinancials,
} from "./reconciliation/index.js";
import { LedgerEntryType, LedgerReferenceType } from "./reconciliation/types.js";
import { getPuppeteerBrowser } from "@/utils/puppeteer-browser.js";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { env } from "@/config/env.js";
import Handlebars from "handlebars";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// Get the directory name for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load the quittung.html template for payment receipts
const quittungTemplatePath = path.join(__dirname, "../../../templates/documents/quittung.html");

// S3 client for fetching files directly
const s3Client = new S3Client({
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
  },
});

/**
 * Payment Collection Service
 * Core service for the payment collection wizard - handles invoice-linked payments,
 * split payments, credit deduction, and receipt generation.
 */

// =============================================================================
// Types
// =============================================================================

export interface PayerInfo {
  id: string;
  name: string;
  email: string;
  balance: Decimal;
  availableCredit: Decimal;
  toPayAmount: Decimal;
  creditLimit: Decimal;
  bookingRestricted: boolean;
  restrictionReason?: string | null;
}

export interface UnpaidInvoice {
  id: string;
  invoiceNumber: string;
  invoiceNumberFormatted: string;
  customerNumber: string;
  issueDate: Date;
  dueDate: Date;
  totalAmount: Decimal;
  amountPaid: Decimal;
  balanceDue: Decimal;
  status: InvoiceStatus;
  isOverdue: boolean;
  note?: string | null;
}

export interface PaymentMethodEntry {
  method: "CASH" | "CARD" | "BANK_TRANSFER" | "ONLINE";
  amount: number;
}

export interface CalculationData {
  amountGiven: number;
  changeDue: number;
  denominationBreakdown?: Record<string, number>;
}

export interface PaymentCollectionInput {
  payerType: "student" | "benefactor";
  payerId: string;
  invoiceIds: string[];
  applyCredit: boolean;
  paymentMethods: PaymentMethodEntry[];
  calculationData?: CalculationData | null;
  isAdvancePayment: boolean;
  advancePaymentAmount?: number;
  notes?: string;
  recordedById: string;
  couponCode?: string;
  couponDiscountAmount?: number;
}

export interface PaymentAllocationResult {
  invoiceId: string;
  invoiceNumber: string;
  amountAllocated: Decimal;
  newStatus: InvoiceStatus;
}

export interface PaymentCollectionResult {
  paymentRecord: {
    id: string;
    paymentNumber: string;
    totalAmount: Decimal;
    creditApplied: Decimal;
    overpaymentCredited: Decimal;
  };
  allocations: PaymentAllocationResult[];
  receipt?: {
    id: string;
    receiptNumber: string;
  };
  /** Indicates if this was a smart top-up that auto-settled invoices */
  isSmartTopUp?: boolean;
}

/**
 * Preview of how an advance payment will be allocated to outstanding invoices
 */
export interface AdvancePaymentPreview {
  /** Total amount being paid */
  paymentAmount: Decimal;
  /** Whether there are open invoices to settle */
  hasOpenInvoices: boolean;
  /** Total outstanding amount across all invoices */
  totalOutstanding: Decimal;
  /** Invoices that will be fully paid */
  invoicesToFullyPay: Array<{
    id: string;
    invoiceNumber: string;
    dueDate: Date;
    balanceDue: Decimal;
    isOverdue: boolean;
  }>;
  /** Invoice that will be partially paid (if any) */
  invoiceToPartiallyPay?: {
    id: string;
    invoiceNumber: string;
    dueDate: Date;
    balanceDue: Decimal;
    amountToPay: Decimal;
    remainingAfterPayment: Decimal;
    isOverdue: boolean;
  };
  /** Amount that will remain as credit after settling invoices */
  remainingCredit: Decimal;
  /** Amount still owed after this payment */
  remainingDebt: Decimal;
}

export interface PaymentCollectionSettings {
  minimumPaymentAmount: Decimal;
  minimumOverduePaymentPercent: number;
  allowAdvancePayments: boolean;
  autoApplyCreditToInvoices: boolean;
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Generate a unique payment number
 * Format: P-2026-00001
 */
async function generatePaymentNumber(
  tx: Prisma.TransactionClient = prisma
): Promise<{ prefix: string; year: number; sequence: number; formatted: string }> {
  const prefix = "P";
  const year = new Date().getFullYear();

  const lastPayment = await tx.paymentRecord.findFirst({
    where: {
      payment_prefix: prefix,
      payment_year: year,
    },
    orderBy: {
      payment_sequence: "desc",
    },
    select: {
      payment_sequence: true,
    },
  });

  const sequence = (lastPayment?.payment_sequence ?? 0) + 1;
  const formatted = `${prefix}-${year}-${sequence.toString().padStart(5, "0")}`;

  return { prefix, year, sequence, formatted };
}

/**
 * Generate a unique receipt number
 * Format: QU-2026-00001
 */
async function generateReceiptNumber(
  tx: Prisma.TransactionClient = prisma
): Promise<{ prefix: string; year: number; sequence: number; formatted: string }> {
  const prefix = "QU";
  const year = new Date().getFullYear();

  const lastReceipt = await tx.paymentReceipt.findFirst({
    where: {
      receipt_prefix: prefix,
      receipt_year: year,
    },
    orderBy: {
      receipt_sequence: "desc",
    },
    select: {
      receipt_sequence: true,
    },
  });

  const sequence = (lastReceipt?.receipt_sequence ?? 0) + 1;
  const formatted = `${prefix}-${year}-${sequence.toString().padStart(5, "0")}`;

  return { prefix, year, sequence, formatted };
}

/**
 * Get payment collection settings from CompanySettings
 */
export async function getPaymentCollectionSettings(): Promise<PaymentCollectionSettings> {
  const settings = await getCompanySettings();

  return {
    minimumPaymentAmount: new Decimal(settings.minimum_payment_amount ?? 1),
    minimumOverduePaymentPercent: settings.minimum_overdue_payment_percent ?? 0,
    allowAdvancePayments: settings.allow_advance_payments ?? true,
    autoApplyCreditToInvoices: settings.auto_apply_credit_to_invoices ?? true,
  };
}

// =============================================================================
// Core Service Functions
// =============================================================================

/**
 * Get payer info for Step 1 of the wizard
 */
export async function getPayerInfo(
  payerType: "student" | "benefactor",
  payerId: string,
  language: string = "de"
): Promise<PayerInfo> {
  const sm = createServiceMessages(language);

  if (payerType === "student") {
    const student = await prisma.student.findUnique({
      where: { id: payerId },
      select: {
        id: true,
        first_name: true,
        last_name: true,
        email: true,
        balance: true,
        to_pay: true,
        credit_limit: true,
        booking_restricted: true,
        restriction_reason: true,
      },
    });

    if (!student) {
      throw new NotFoundError(sm.student.notFound());
    }

    const balance = new Decimal(student.balance ?? 0);
    // Available credit = positive balance (negative means they owe money)
    const availableCredit = balance.isPositive() ? balance : new Decimal(0);

    return {
      id: student.id,
      name: `${student.first_name} ${student.last_name}`,
      email: student.email,
      balance,
      availableCredit,
      toPayAmount: new Decimal(student.to_pay ?? 0),
      creditLimit: new Decimal(student.credit_limit ?? 500),
      bookingRestricted: student.booking_restricted,
      restrictionReason: student.restriction_reason,
    };
  } else {
    const benefactor = await prisma.benefactor.findUnique({
      where: { id: payerId },
      select: {
        id: true,
        name: true,
        email: true,
        balance: true,
        to_pay: true,
        credit_limit: true,
      },
    });

    if (!benefactor) {
      throw new NotFoundError(sm.benefactor.notFound());
    }

    const balance = new Decimal(benefactor.balance ?? 0);
    // Available credit = positive balance (negative means they owe money)
    const availableCredit = balance.isPositive() ? balance : new Decimal(0);

    return {
      id: benefactor.id,
      name: benefactor.name,
      email: benefactor.email,
      balance,
      availableCredit,
      toPayAmount: new Decimal(benefactor.to_pay ?? 0),
      creditLimit: new Decimal(benefactor.credit_limit ?? 2000),
      bookingRestricted: false,
      restrictionReason: null,
    };
  }
}

/**
 * Get unpaid/partially paid invoices for Step 2 of the wizard
 */
export async function getUnpaidInvoices(
  payerType: "student" | "benefactor",
  payerId: string,
  _language: string = "de"
): Promise<UnpaidInvoice[]> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const whereClause: Prisma.TrainingInvoiceWhereInput = {
    status: { in: [InvoiceStatus.SENT, InvoiceStatus.OVERDUE] },
    deleted_at: null,
    balance_due: { gt: 0 },
  };

  // Filter invoices by payer:
  // - Students: Only invoices where student is the direct payer (no benefactor)
  // - Benefactors: All invoices where benefactor is the payer (includes student invoices
  //   where benefactor is the cost center/Kostenträger)
  if (payerType === "student") {
    whereClause.student_id = payerId;
    whereClause.benefactor_id = null; // Only student-paid invoices (no benefactor)
  } else {
    // Benefactor is the payer - includes student invoices where benefactor pays
    whereClause.benefactor_id = payerId;
    // Note: Do NOT filter by student_id = null here, as benefactors often pay
    // for student invoices (Kostenträger model)
  }

  const invoices = await prisma.trainingInvoice.findMany({
    where: whereClause,
    orderBy: [
      { due_date: "asc" }, // Oldest due first (FIFO)
      { issue_date: "asc" },
    ],
    select: {
      id: true,
      invoice_number: true,
      invoice_number_formatted: true,
      student_id: true,
      benefactor_id: true,
      issue_date: true,
      due_date: true,
      total_amount: true,
      amount_paid: true,
      balance_due: true,
      status: true,
      note: true,
    },
  });

  return invoices.map(inv => ({
    id: inv.id,
    invoiceNumber: inv.invoice_number.toString(),
    invoiceNumberFormatted: inv.invoice_number_formatted ?? `INV-${inv.invoice_number}`,
    customerNumber:
      payerType === "student" ? (inv.student_id ?? payerId) : (inv.benefactor_id ?? payerId),
    issueDate: inv.issue_date,
    dueDate: inv.due_date,
    totalAmount: new Decimal(inv.total_amount ?? 0),
    amountPaid: new Decimal(inv.amount_paid ?? 0),
    balanceDue: new Decimal(inv.balance_due ?? 0),
    status: inv.status,
    isOverdue: inv.due_date < today,
    note: inv.note,
  }));
}

/**
 * Get a preview of how an advance payment will be allocated to outstanding invoices
 * This is used in the wizard to show the user what invoices will be settled
 *
 * Smart Top-Up Logic:
 * - When a top-up is made and there are open invoices, automatically allocate to oldest first (FIFO)
 * - Prevents the paradox of having credit while owing money
 */
export async function getAdvancePaymentPreview(
  payerType: "student" | "benefactor",
  payerId: string,
  paymentAmount: number,
  _language: string = "de"
): Promise<AdvancePaymentPreview> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Get open invoices sorted by due date (FIFO - oldest first)
  const openInvoices = await getUnpaidInvoices(payerType, payerId, _language);

  const paymentDecimal = new Decimal(paymentAmount);
  const totalOutstanding = openInvoices.reduce(
    (sum, inv) => sum.plus(inv.balanceDue),
    new Decimal(0)
  );

  // If no open invoices, entire payment becomes credit
  if (openInvoices.length === 0) {
    return {
      paymentAmount: paymentDecimal,
      hasOpenInvoices: false,
      totalOutstanding: new Decimal(0),
      invoicesToFullyPay: [],
      invoiceToPartiallyPay: undefined,
      remainingCredit: paymentDecimal,
      remainingDebt: new Decimal(0),
    };
  }

  // Simulate allocation (FIFO)
  let remainingPayment = paymentDecimal;
  const invoicesToFullyPay: AdvancePaymentPreview["invoicesToFullyPay"] = [];
  let invoiceToPartiallyPay: AdvancePaymentPreview["invoiceToPartiallyPay"] = undefined;

  for (const invoice of openInvoices) {
    if (remainingPayment.lessThanOrEqualTo(0)) {
      break;
    }

    const balanceDue = invoice.balanceDue;

    if (remainingPayment.greaterThanOrEqualTo(balanceDue)) {
      // Can fully pay this invoice
      invoicesToFullyPay.push({
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumberFormatted,
        dueDate: invoice.dueDate,
        balanceDue: balanceDue,
        isOverdue: invoice.isOverdue,
      });
      remainingPayment = remainingPayment.minus(balanceDue);
    } else {
      // Can only partially pay this invoice
      invoiceToPartiallyPay = {
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumberFormatted,
        dueDate: invoice.dueDate,
        balanceDue: balanceDue,
        amountToPay: remainingPayment,
        remainingAfterPayment: balanceDue.minus(remainingPayment),
        isOverdue: invoice.isOverdue,
      };
      remainingPayment = new Decimal(0);
    }
  }

  // Calculate remaining debt (total outstanding minus what we'll pay)
  const amountToAllocate = paymentDecimal.minus(remainingPayment);
  const remainingDebt = totalOutstanding.minus(amountToAllocate);

  return {
    paymentAmount: paymentDecimal,
    hasOpenInvoices: true,
    totalOutstanding,
    invoicesToFullyPay,
    invoiceToPartiallyPay,
    remainingCredit: remainingPayment, // Any leftover after paying invoices
    remainingDebt: remainingDebt.isNegative() ? new Decimal(0) : remainingDebt,
  };
}

/**
 * Process the payment collection wizard submission
 * This is the main function that handles the entire payment transaction
 *
 * Smart Top-Up Feature:
 * When isAdvancePayment is true and the payer has open invoices, the payment
 * will automatically be allocated to settle those invoices (oldest first - FIFO)
 * before any remaining amount is credited to the balance.
 */
export async function processPaymentCollection(
  input: PaymentCollectionInput,
  language: string = "de"
): Promise<PaymentCollectionResult> {
  const sm = createServiceMessages(language);
  const settings = await getPaymentCollectionSettings();

  // Calculate total payment amount from all methods
  const totalPaymentAmount = input.paymentMethods.reduce(
    (sum, pm) => sum.plus(new Decimal(pm.amount)),
    new Decimal(0)
  );

  // Validate minimum payment
  if (totalPaymentAmount.lessThan(settings.minimumPaymentAmount)) {
    throw new BadRequestError(sm.payment.belowMinimum(settings.minimumPaymentAmount.toString()));
  }

  // Validate advance payment setting
  if (input.isAdvancePayment && !settings.allowAdvancePayments) {
    throw new BadRequestError(sm.payment.advancePaymentsNotAllowed());
  }

  // Get payer info for validation and balance updates
  const payerInfo = await getPayerInfo(input.payerType, input.payerId, language);

  // Calculate how much credit can be applied
  let creditToApply = new Decimal(0);
  if (input.applyCredit && payerInfo.availableCredit.greaterThan(0)) {
    // Get total due from selected invoices
    const invoices =
      input.invoiceIds.length > 0
        ? await prisma.trainingInvoice.findMany({
            where: { id: { in: input.invoiceIds } },
            select: { balance_due: true },
          })
        : [];

    const totalDue = input.isAdvancePayment
      ? new Decimal(input.advancePaymentAmount ?? 0)
      : invoices.reduce((sum, inv) => sum.plus(new Decimal(inv.balance_due ?? 0)), new Decimal(0));

    // Apply credit up to the total due or available credit, whichever is less
    creditToApply = Decimal.min(payerInfo.availableCredit, totalDue);
  }

  // Smart Top-Up: If advance payment, check for open invoices to auto-allocate
  let isSmartTopUp = false;
  let smartTopUpInvoiceIds: string[] = [];

  if (input.isAdvancePayment && settings.autoApplyCreditToInvoices) {
    // Fetch open invoices for smart allocation (FIFO - oldest due first)
    const openInvoices = await getUnpaidInvoices(input.payerType, input.payerId, language);
    if (openInvoices.length > 0) {
      isSmartTopUp = true;
      smartTopUpInvoiceIds = openInvoices.map(inv => inv.id);
      logger.info(
        `Smart Top-Up: Found ${openInvoices.length} open invoices for ${input.payerType} ${input.payerId}`
      );
    }
  }

  // Pre-validate coupon if provided (coupons are only for student payers)
  let couponValidation: CouponValidationResult | null = null;
  if (input.couponCode && input.payerType === "student") {
    // Calculate total due for coupon validation
    const invoicesForValidation =
      input.invoiceIds.length > 0
        ? await prisma.trainingInvoice.findMany({
            where: { id: { in: input.invoiceIds } },
            select: { balance_due: true },
          })
        : [];
    const totalDueForCoupon = input.isAdvancePayment
      ? new Decimal(input.advancePaymentAmount ?? 0)
      : invoicesForValidation.reduce(
          (sum, inv) => sum.plus(new Decimal(inv.balance_due ?? 0)),
          new Decimal(0)
        );

    couponValidation = await validateCouponService(
      input.couponCode,
      input.payerId,
      totalDueForCoupon
    );

    if (!couponValidation.valid) {
      throw new BadRequestError(`Coupon is not valid: ${couponValidation.error ?? "UNKNOWN"}`);
    }
  }

  // Execute the transaction
  const result = await prisma.$transaction(
    async tx => {
      // 0. FINANCIAL RECONCILIATION: Verify payer balance before transaction
      // This blocks the transaction if there's a discrepancy between stored and calculated balance
      await verifyBeforeTransaction(input.payerType, input.payerId, tx);

      // 0.1. Verify each invoice balance before allocating payments
      if (input.invoiceIds.length > 0) {
        for (const invoiceId of input.invoiceIds) {
          await verifyInvoiceBeforePayment(invoiceId, tx);
        }
      }

      // 1. Generate payment number
      const paymentNum = await generatePaymentNumber(tx);

      // 2. Determine which invoices to process
      // - For regular payments: use input.invoiceIds
      // - For smart top-up: use auto-detected open invoices
      // - For pure advance payment (no open invoices): empty array
      const invoiceIdsToProcess = isSmartTopUp ? smartTopUpInvoiceIds : input.invoiceIds;

      const invoices =
        invoiceIdsToProcess.length > 0
          ? await tx.trainingInvoice.findMany({
              where: { id: { in: invoiceIdsToProcess } },
              select: {
                id: true,
                balance_due: true,
                status: true,
                invoice_number_formatted: true,
                due_date: true,
              },
              orderBy: [
                { due_date: "asc" }, // FIFO - oldest first
                { issue_date: "asc" },
              ],
            })
          : [];

      const totalInvoiceDue = invoices.reduce(
        (sum, inv) => sum.plus(new Decimal(inv.balance_due ?? 0)),
        new Decimal(0)
      );

      // 2.5. Handle coupon discount if provided
      let couponDiscountApplied = new Decimal(0);
      if (
        couponValidation?.valid &&
        couponValidation.coupon &&
        couponValidation.discountAmount &&
        couponValidation.discountAmount.greaterThan(0)
      ) {
        couponDiscountApplied = couponValidation.discountAmount;

        // Create TOP_UP credit transaction for the coupon discount
        const couponCreditTx = await tx.creditTransaction.create({
          data: {
            student_id: input.payerId,
            benefactor_id: null,
            type: CreditTransactionType.TOP_UP,
            amount: couponDiscountApplied,
            description: `Gutschein ${input.couponCode}`,
            gateway_provider: "COUPON",
            date: new Date(),
          },
        });

        // Create coupon redemption record
        await tx.coupon_redemptions.create({
          data: {
            id: uuidv4(),
            coupons: { connect: { id: couponValidation.coupon.id } },
            Student: { connect: { id: input.payerId } },
            CreditTransaction: { connect: { id: couponCreditTx.id } },
            discount_applied: couponDiscountApplied,
          },
        });

        // Increment coupon usage
        await tx.coupons.update({
          where: { id: couponValidation.coupon.id },
          data: { current_uses: { increment: 1 } },
        });

        logger.info(
          `Coupon ${input.couponCode} applied for student ${input.payerId}: ${couponDiscountApplied.toString()} discount`
        );
      }

      // Total funds available = payment + credit + coupon discount
      const totalFundsAvailable = totalPaymentAmount
        .plus(creditToApply)
        .plus(couponDiscountApplied);

      // Calculate overpayment (amount that goes to credit after paying invoices)
      let overpaymentAmount = new Decimal(0);
      if (input.isAdvancePayment && !isSmartTopUp) {
        // Pure advance payment (no open invoices) - entire amount becomes credit
        overpaymentAmount = totalFundsAvailable;
      } else if (totalFundsAvailable.greaterThan(totalInvoiceDue)) {
        // Payment exceeds invoice total - excess becomes credit
        overpaymentAmount = totalFundsAvailable.minus(totalInvoiceDue);
      }

      // 3. Apply credit deduction if applicable
      if (creditToApply.greaterThan(0)) {
        // Create DEDUCTION transaction for audit
        // Note: Balance update is handled by sync function at the end
        await tx.creditTransaction.create({
          data: {
            student_id: input.payerType === "student" ? input.payerId : null,
            benefactor_id: input.payerType === "benefactor" ? input.payerId : null,
            type: CreditTransactionType.DEDUCTION,
            amount: creditToApply.negated(), // Negative for deduction
            description: "Guthaben für Zahlung verwendet",
            gateway_provider: "CREDIT",
            date: new Date(),
          },
        });
      }

      // 4. Handle overpayment (credit to balance)
      if (overpaymentAmount.greaterThan(0)) {
        // Create TOP_UP transaction for audit
        // Note: Balance update is handled by sync function at the end
        // Description varies based on payment type
        let topUpDescription = "Überzahlung gutgeschrieben";
        if (input.isAdvancePayment && !isSmartTopUp) {
          topUpDescription = "Vorauszahlung";
        } else if (isSmartTopUp && overpaymentAmount.greaterThan(0)) {
          topUpDescription = "Restguthaben nach Rechnungsausgleich";
        }

        // Create a RECEIPT invoice for the overpayment so it can be viewed
        const receiptNum = await generateInvoiceNumber(InvoiceType.RECEIPT, tx);
        const overpaymentReceipt = await tx.trainingInvoice.create({
          data: {
            ...(input.payerType === "student" && { student: { connect: { id: input.payerId } } }),
            ...(input.payerType === "benefactor" && {
              benefactor: { connect: { id: input.payerId } },
            }),
            invoice_prefix: receiptNum.prefix,
            invoice_year: receiptNum.year,
            invoice_sequence: receiptNum.sequence,
            invoice_number_formatted: receiptNum.formatted,
            invoice_type: InvoiceType.RECEIPT,
            issue_date: new Date(),
            due_date: new Date(),
            delivery_date: new Date(),
            subtotal: overpaymentAmount,
            tax_amount: new Decimal(0), // No VAT on prepayments
            total_amount: overpaymentAmount,
            amount_paid: overpaymentAmount,
            balance_due: new Decimal(0),
            status: InvoiceStatus.PAID,
            paid_at: new Date(),
            payment_type: PaymentType.CREDIT,
            note: topUpDescription,
          },
        });

        // Create line item for the receipt
        await tx.invoice_line_items.create({
          data: {
            id: uuidv4(),
            TrainingInvoice: { connect: { id: overpaymentReceipt.id } },
            description: topUpDescription,
            quantity: 1,
            unit_price: overpaymentAmount,
            tax_rate: new Decimal(0),
            line_total: overpaymentAmount,
            line_tax: new Decimal(0),
          },
        });

        // Create TOP_UP transaction linked to the receipt
        await tx.creditTransaction.create({
          data: {
            student_id: input.payerType === "student" ? input.payerId : null,
            benefactor_id: input.payerType === "benefactor" ? input.payerId : null,
            type: CreditTransactionType.TOP_UP,
            amount: overpaymentAmount,
            description: topUpDescription,
            gateway_provider: input.paymentMethods[0]?.method ?? "CASH",
            date: new Date(),
            invoice_id: overpaymentReceipt.id, // Link to the receipt
          },
        });
      }

      // 5. Create PaymentRecord FIRST (before allocations to satisfy foreign key)
      const paymentRecord = await tx.paymentRecord.create({
        data: {
          payment_number: paymentNum.formatted,
          payment_prefix: paymentNum.prefix,
          payment_year: paymentNum.year,
          payment_sequence: paymentNum.sequence,
          student_id: input.payerType === "student" ? input.payerId : null,
          benefactor_id: input.payerType === "benefactor" ? input.payerId : null,
          total_amount: totalPaymentAmount,
          credit_applied: creditToApply,
          overpayment_credited: overpaymentAmount,
          payment_methods: input.paymentMethods as unknown as Prisma.InputJsonValue,
          calculation_data: input.calculationData
            ? (input.calculationData as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          recorded_by_id: input.recordedById,
          notes: input.notes,
          status: PaymentRecordStatus.COMPLETED,
        },
      });

      // 6. Create payment allocations for each invoice (now with valid payment_id)
      const allocations: PaymentAllocationResult[] = [];
      let remainingFunds = totalFundsAvailable;

      for (const invoice of invoices) {
        if (remainingFunds.lessThanOrEqualTo(0)) {
          break;
        }

        const balanceDue = new Decimal(invoice.balance_due ?? 0);
        const amountToAllocate = Decimal.min(remainingFunds, balanceDue);

        // Create allocation with valid payment_id
        await tx.paymentAllocation.create({
          data: {
            payment_id: paymentRecord.id,
            invoice_id: invoice.id,
            amount: amountToAllocate,
          },
        });

        // Update invoice
        const newBalanceDue = balanceDue.minus(amountToAllocate);
        // No PARTIAL status exists, so keep as SENT if not fully paid
        const newStatus = newBalanceDue.lessThanOrEqualTo(0)
          ? InvoiceStatus.PAID
          : InvoiceStatus.SENT;

        await tx.trainingInvoice.update({
          where: { id: invoice.id },
          data: {
            amount_paid: { increment: amountToAllocate.toNumber() },
            balance_due: newBalanceDue,
            status: newStatus,
            paid_at: newStatus === InvoiceStatus.PAID ? new Date() : undefined,
          },
        });

        allocations.push({
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoice_number_formatted ?? invoice.id,
          amountAllocated: amountToAllocate,
          newStatus,
        });

        remainingFunds = remainingFunds.minus(amountToAllocate);
      }

      // 7. Generate receipt
      const receiptNum = await generateReceiptNumber(tx);
      const receipt = await tx.paymentReceipt.create({
        data: {
          receipt_number: receiptNum.formatted,
          receipt_prefix: receiptNum.prefix,
          receipt_year: receiptNum.year,
          receipt_sequence: receiptNum.sequence,
          payment_id: paymentRecord.id,
          type: ReceiptType.QUITTUNG,
        },
      });

      // 8. FINANCIAL RECONCILIATION: Create ledger entries for audit trail
      // 8.1. Payment received entry
      if (totalPaymentAmount.greaterThan(0)) {
        await createLedgerEntry(
          {
            entityType: input.payerType,
            entityId: input.payerId,
            entryType: LedgerEntryType.PAYMENT_RECEIVED,
            amount: totalPaymentAmount,
            referenceType: LedgerReferenceType.PAYMENT_RECORD,
            referenceId: paymentRecord.id,
            description: `Zahlung erhalten: ${paymentRecord.payment_number}`,
            recordedById: input.recordedById,
          },
          tx
        );
      }

      // 8.2. Credit deduction entry (if credit was applied)
      if (creditToApply.greaterThan(0)) {
        await createLedgerEntry(
          {
            entityType: input.payerType,
            entityId: input.payerId,
            entryType: LedgerEntryType.CREDIT_DEDUCTION,
            amount: creditToApply,
            referenceType: LedgerReferenceType.PAYMENT_RECORD,
            referenceId: paymentRecord.id,
            description: `Guthaben verwendet: ${paymentRecord.payment_number}`,
            recordedById: input.recordedById,
          },
          tx
        );
      }

      // 8.3. Coupon discount entry (if coupon was applied)
      if (couponDiscountApplied.greaterThan(0)) {
        await createLedgerEntry(
          {
            entityType: input.payerType,
            entityId: input.payerId,
            entryType: LedgerEntryType.CREDIT_TOP_UP,
            amount: couponDiscountApplied,
            referenceType: LedgerReferenceType.PAYMENT_RECORD,
            referenceId: paymentRecord.id,
            description: `Gutschein ${input.couponCode}: ${paymentRecord.payment_number}`,
            recordedById: input.recordedById,
          },
          tx
        );
      }

      // 8.4. Credit top-up entry (if overpayment was credited)
      if (overpaymentAmount.greaterThan(0)) {
        await createLedgerEntry(
          {
            entityType: input.payerType,
            entityId: input.payerId,
            entryType: LedgerEntryType.CREDIT_TOP_UP,
            amount: overpaymentAmount,
            referenceType: LedgerReferenceType.PAYMENT_RECORD,
            referenceId: paymentRecord.id,
            description:
              input.isAdvancePayment && !isSmartTopUp
                ? `Vorauszahlung: ${paymentRecord.payment_number}`
                : `Überzahlung gutgeschrieben: ${paymentRecord.payment_number}`,
            recordedById: input.recordedById,
          },
          tx
        );
      }

      logger.info(
        `Payment ${paymentRecord.payment_number} recorded for ${input.payerType} ${input.payerId}`,
        {
          paymentId: paymentRecord.id,
          totalAmount: totalPaymentAmount.toString(),
          creditApplied: creditToApply.toString(),
          couponDiscount: couponDiscountApplied.toString(),
          couponCode: input.couponCode ?? null,
          allocations: allocations.length,
          isSmartTopUp,
        }
      );

      // 9. Sync payer financials from first principles
      if (input.payerType === "student") {
        await syncStudentFinancials(input.payerId, tx);
      } else {
        await syncBenefactorFinancials(input.payerId, tx);
      }

      return {
        paymentRecord: {
          id: paymentRecord.id,
          paymentNumber: paymentRecord.payment_number,
          totalAmount: new Decimal(paymentRecord.total_amount),
          creditApplied: new Decimal(paymentRecord.credit_applied),
          overpaymentCredited: new Decimal(paymentRecord.overpayment_credited),
        },
        allocations,
        receipt: {
          id: receipt.id,
          receiptNumber: receipt.receipt_number,
        },
        isSmartTopUp,
      };
    },
    { maxWait: 15000, timeout: 30000 }
  );

  return result;
}

/**
 * Void a completed payment (creates reversal)
 */
export async function voidPayment(
  paymentId: string,
  reason: string,
  voidedById: string,
  language: string = "de"
): Promise<void> {
  const sm = createServiceMessages(language);

  const payment = await prisma.paymentRecord.findUnique({
    where: { id: paymentId },
    include: {
      allocations: {
        include: { invoice: true },
      },
    },
  });

  if (!payment) {
    throw new NotFoundError(sm.payment.notFound());
  }

  if (payment.status === PaymentRecordStatus.VOIDED) {
    throw new BadRequestError(sm.payment.alreadyVoided());
  }

  const payerType = payment.student_id ? "student" : "benefactor";
  const payerId = payment.student_id ?? payment.benefactor_id!;

  await prisma.$transaction(async tx => {
    // 0. FINANCIAL RECONCILIATION: Verify payer balance before void operation
    await verifyBeforeTransaction(payerType as "student" | "benefactor", payerId, tx);

    // 1. Reverse invoice allocations
    for (const allocation of payment.allocations) {
      await tx.trainingInvoice.update({
        where: { id: allocation.invoice_id },
        data: {
          amount_paid: { decrement: allocation.amount.toNumber() },
          balance_due: { increment: allocation.amount.toNumber() },
          status: InvoiceStatus.SENT, // Reset to SENT
          paid_at: null,
        },
      });
    }

    // 2. Create reversal transaction
    // Note: Balance updates are handled by sync function at the end
    await tx.creditTransaction.create({
      data: {
        student_id: payment.student_id,
        benefactor_id: payment.benefactor_id,
        type: CreditTransactionType.ADJUSTMENT,
        amount: payment.total_amount.negated(),
        description: `Stornierung: ${reason}`,
        gateway_provider: "CREDIT",
        date: new Date(),
      },
    });

    // 3. Mark payment as voided
    await tx.paymentRecord.update({
      where: { id: paymentId },
      data: {
        status: PaymentRecordStatus.VOIDED,
        voided_at: new Date(),
        void_reason: reason,
      },
    });

    // 4. FINANCIAL RECONCILIATION: Create void reversal ledger entry
    await createLedgerEntry(
      {
        entityType: payerType as "student" | "benefactor",
        entityId: payerId,
        entryType: LedgerEntryType.VOID_REVERSAL,
        amount: new Decimal(payment.total_amount),
        referenceType: LedgerReferenceType.PAYMENT_RECORD,
        referenceId: paymentId,
        description: `Stornierung: ${payment.payment_number} - ${reason}`,
        recordedById: voidedById,
      },
      tx
    );

    // 5. Sync payer financials from first principles
    if (payerType === "student") {
      await syncStudentFinancials(payerId, tx);
    } else {
      await syncBenefactorFinancials(payerId, tx);
    }

    logger.info(`Payment ${payment.payment_number} voided`, {
      paymentId,
      reason,
      voidedBy: voidedById,
    });
  });
}

/**
 * Get a single payment record with all details
 */
export async function getPaymentRecord(paymentId: string, language: string = "de") {
  const sm = createServiceMessages(language);

  const payment = await prisma.paymentRecord.findUnique({
    where: { id: paymentId },
    include: {
      student: {
        select: { id: true, first_name: true, last_name: true, email: true },
      },
      benefactor: {
        select: { id: true, name: true, email: true },
      },
      recorded_by: {
        select: { id: true, email: true },
      },
      allocations: {
        include: {
          invoice: {
            select: {
              id: true,
              invoice_number_formatted: true,
              total_amount: true,
              status: true,
            },
          },
        },
      },
      receipt: true,
    },
  });

  if (!payment) {
    throw new NotFoundError(sm.payment.notFound());
  }

  return payment;
}

/**
 * List payment records with pagination and filtering
 */
export async function listPaymentRecords(
  options: {
    payerType?: "student" | "benefactor";
    payerId?: string;
    status?: PaymentRecordStatus;
    startDate?: Date;
    endDate?: Date;
    page?: number;
    pageSize?: number;
  } = {}
) {
  const { page = 1, pageSize = 20 } = options;
  const skip = (page - 1) * pageSize;

  const where: Prisma.PaymentRecordWhereInput = {};

  if (options.payerType === "student" && options.payerId) {
    where.student_id = options.payerId;
  } else if (options.payerType === "benefactor" && options.payerId) {
    where.benefactor_id = options.payerId;
  }

  if (options.status) {
    where.status = options.status;
  }

  if (options.startDate || options.endDate) {
    where.created_at = {};
    if (options.startDate) {
      where.created_at.gte = options.startDate;
    }
    if (options.endDate) {
      where.created_at.lte = options.endDate;
    }
  }

  const [payments, total] = await Promise.all([
    prisma.paymentRecord.findMany({
      where,
      skip,
      take: pageSize,
      orderBy: { created_at: "desc" },
      include: {
        student: {
          select: { id: true, first_name: true, last_name: true },
        },
        benefactor: {
          select: { id: true, name: true },
        },
        allocations: {
          select: { amount: true, invoice_id: true },
        },
        receipt: {
          select: { receipt_number: true },
        },
      },
    }),
    prisma.paymentRecord.count({ where }),
  ]);

  return {
    data: payments,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  };
}

// =============================================================================
// Receipt PDF Generation
// =============================================================================

/**
 * Format a number as German currency string (without € symbol)
 */
function formatGermanNumber(value: number | Decimal | null | undefined): string {
  if (value === null || value === undefined) {
    return "0,00";
  }
  const num = typeof value === "number" ? value : Number(value);
  return num.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Format a German date string
 */
function formatGermanDate(date: Date | null | undefined): string {
  if (!date) {
    return "";
  }
  return new Date(date).toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/**
 * Fetch an image from S3 and convert to base64 data URI for embedding in PDFs.
 */
async function fetchS3ImageAsBase64(
  fileRecord:
    | {
        bucket: string;
        file_name: string;
        type: string;
      }
    | null
    | undefined
): Promise<{ dataUri: string; isSvg: boolean; svgContent: string }> {
  const emptyResult = { dataUri: "", isSvg: false, svgContent: "" };

  if (!fileRecord) {
    return emptyResult;
  }

  try {
    const command = new GetObjectCommand({
      Bucket: fileRecord.bucket,
      Key: fileRecord.file_name,
    });

    const response = await s3Client.send(command);

    if (!response.Body) {
      return emptyResult;
    }

    // Convert stream to buffer
    const chunks: Uint8Array[] = [];
    for await (const chunk of response.Body as AsyncIterable<Uint8Array>) {
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);

    const contentType = fileRecord.type || response.ContentType || "image/png";
    const isSvg = contentType.includes("svg");

    // For SVG, return both base64 and raw content
    if (isSvg) {
      const svgContent = buffer.toString("utf-8");
      const base64 = buffer.toString("base64");
      return {
        dataUri: `data:${contentType};base64,${base64}`,
        isSvg: true,
        svgContent: svgContent,
      };
    }

    // For other image types, just return base64 data URI
    const base64 = buffer.toString("base64");
    return {
      dataUri: `data:${contentType};base64,${base64}`,
      isSvg: false,
      svgContent: "",
    };
  } catch (error) {
    logger.error("Error fetching logo from S3:", error);
    return emptyResult;
  }
}

/**
 * Generate PDF for a PaymentRecord's receipt (Quittung)
 * This creates a professional German receipt document for payment collections
 */
export async function getPaymentReceiptPDFService(
  paymentId: string,
  language: string = "de"
): Promise<Buffer> {
  const sm = createServiceMessages(language);

  // Fetch the payment record with all related data
  const payment = await prisma.paymentRecord.findUnique({
    where: { id: paymentId },
    include: {
      student: {
        include: {
          branch: true,
        },
      },
      benefactor: true,
      allocations: {
        include: {
          invoice: {
            select: {
              id: true,
              invoice_number_formatted: true,
              total_amount: true,
              balance_due: true,
            },
          },
        },
      },
      receipt: true,
    },
  });

  if (!payment) {
    throw new NotFoundError(sm.payment.notFound());
  }

  if (!payment.receipt) {
    throw new NotFoundError("Receipt not found for this payment");
  }

  // Get company settings
  const companySettings = await getCompanySettings();

  // Get branch info (from student if available)
  const branch = payment.student?.branch;

  // Build receipt items from payment allocations or as a single line item
  const receiptItems: Array<{
    description: string;
    quantity: number;
    unit_price: string;
    total_price: string;
  }> = [];

  if (payment.allocations.length > 0) {
    // Show each invoice allocation
    for (const allocation of payment.allocations) {
      receiptItems.push({
        description: `Zahlung für Rechnung ${allocation.invoice.invoice_number_formatted}`,
        quantity: 1,
        unit_price: formatGermanNumber(allocation.amount),
        total_price: formatGermanNumber(allocation.amount),
      });
    }
  }

  // Add credit applied if any
  if (payment.credit_applied.greaterThan(0)) {
    receiptItems.push({
      description: "Verwendetes Guthaben",
      quantity: 1,
      unit_price: formatGermanNumber(payment.credit_applied),
      total_price: formatGermanNumber(payment.credit_applied),
    });
  }

  // Add overpayment credited to account if any
  if (payment.overpayment_credited.greaterThan(0)) {
    receiptItems.push({
      description: "Guthaben auf Konto",
      quantity: 1,
      unit_price: formatGermanNumber(payment.overpayment_credited),
      total_price: formatGermanNumber(payment.overpayment_credited),
    });
  }

  // If no allocations, show as general payment/top-up
  if (receiptItems.length === 0) {
    receiptItems.push({
      description: payment.overpayment_credited.greaterThan(0)
        ? "Vorauszahlung / Guthaben-Aufladung"
        : "Zahlungseingang",
      quantity: 1,
      unit_price: formatGermanNumber(payment.total_amount),
      total_price: formatGermanNumber(payment.total_amount),
    });
  }

  // Parse payment methods to get display names
  const paymentMethods = payment.payment_methods as Array<{ method: string; amount: number }>;
  const paymentMethodDisplay = paymentMethods
    .map(pm => PAYMENT_METHOD_LABELS[pm.method] || pm.method)
    .join(", ");

  // Fetch logo from S3
  const logoResult = await fetchS3ImageAsBase64(companySettings.logo_file);

  // Build template data
  const templateData = {
    receipt: {
      number: payment.receipt.receipt_number,
      date: formatGermanDate(payment.created_at),
      payment_date: formatGermanDate(payment.created_at),
      delivery_date: formatGermanDate(payment.created_at),
      payment_method: paymentMethodDisplay,
      items: receiptItems,
      total_amount: formatGermanNumber(payment.total_amount.plus(payment.credit_applied)),
    },
    branch: {
      name: branch?.name || companySettings.company_name,
      logo_url: logoResult.dataUri,
      logo_is_svg: logoResult.isSvg,
      logo_svg_content: logoResult.svgContent,
      address: branch?.address || companySettings.address || "",
      postcode: branch?.postcode || companySettings.postcode || "",
      city: branch?.city || companySettings.city || "",
      country: companySettings.country || "Deutschland",
      phone: branch?.phone || companySettings.company_phone_1 || "",
      email: branch?.email || companySettings.company_email || "",
      website: companySettings.company_website || "",
      vat_number: companySettings.vat_number || "",
      tax_number: companySettings.tax_id || "",
      owner_name: companySettings.managing_directors || "",
      court_jurisdiction: companySettings.registration_court || companySettings.city || "",
      registration_number: companySettings.registration_number || "",
      // Display toggles
      show_tax_id: companySettings.invoice_show_tax_id !== false,
      show_vat_number: companySettings.invoice_show_vat_number !== false,
      show_registration: companySettings.invoice_show_registration === true,
      show_court: companySettings.invoice_show_court === true,
      show_directors: companySettings.invoice_show_directors === true,
      show_contact: companySettings.invoice_show_contact === true,
    },
    custom_texts: {
      footer_text: companySettings.invoice_footer_text || "",
      legal_disclaimer: companySettings.invoice_legal_disclaimer || "",
    },
    customer: payment.student_id
      ? {
          salutation: payment.student?.salutation || "",
          first_name: payment.student?.first_name || "",
          last_name: payment.student?.last_name || "",
          address: payment.student?.address || "",
          postcode: payment.student?.postcode || "",
          city: payment.student?.city || "",
          email: payment.student?.email || "",
          number: payment.student?.id || payment.student_id,
        }
      : {
          salutation: "",
          first_name: payment.benefactor?.name || "",
          last_name: "",
          address: payment.benefactor?.address || "",
          postcode: payment.benefactor?.postcode || "",
          city: payment.benefactor?.city || "",
          email: payment.benefactor?.email || "",
          number: payment.benefactor_id || "",
        },
    document: {
      id: payment.id,
      generated_date: formatGermanDate(new Date()),
    },
  };

  // Load and compile template
  const templateHtml = fs.readFileSync(quittungTemplatePath, "utf-8");
  const template = Handlebars.compile(templateHtml);
  const renderedHtml = template(templateData);

  // Launch Puppeteer to generate PDF
  const browser = await getPuppeteerBrowser();
  const page = await browser.newPage();
  await page.setContent(renderedHtml, { waitUntil: "networkidle0" });

  const pdfUint8Array = await page.pdf({
    format: "A4",
    printBackground: true,
    margin: { top: "0", right: "0", bottom: "0", left: "0" },
  });

  await page.close();
  // Note: Do NOT close browser - it's a shared singleton managed by getPuppeteerBrowser()

  logger.info(`Generated receipt PDF for payment ${payment.payment_number}`);

  return Buffer.from(pdfUint8Array);
}

/**
 * Regenerate all payment collection receipt PDFs with the updated template design
 * This function fetches all COMPLETED PaymentRecords and regenerates their receipt PDFs
 */
export async function regenerateAllPaymentReceiptsPDFs(): Promise<{
  total: number;
  success: number;
  failed: number;
  errors: Array<{ paymentId: string; error: string }>;
}> {
  // Find all completed payment records
  const payments = await prisma.paymentRecord.findMany({
    where: {
      status: PaymentRecordStatus.COMPLETED,
    },
    select: {
      id: true,
      payment_number: true,
    },
  });

  const results = {
    total: payments.length,
    success: 0,
    failed: 0,
    errors: [] as Array<{ paymentId: string; error: string }>,
  };

  logger.info(`🔄 Starting regeneration of ${payments.length} payment receipt PDFs...`);

  for (const payment of payments) {
    try {
      logger.info(`  📄 Regenerating PDF for payment ${payment.payment_number}...`);
      // Generate PDF (the changes will be applied automatically)
      await getPaymentReceiptPDFService(payment.id, "de");
      results.success++;
      logger.info(`  ✅ Success: ${payment.payment_number}`);
    } catch (error) {
      results.failed++;
      const errorMessage = error instanceof Error ? error.message : String(error);
      results.errors.push({ paymentId: payment.id, error: errorMessage });
      logger.error(`  ❌ Failed: ${payment.payment_number} - ${errorMessage}`);
    }
  }

  logger.info(`\n📊 Payment receipt regeneration complete:`);
  logger.info(`   Total: ${results.total}`);
  logger.info(`   Success: ${results.success}`);
  logger.info(`   Failed: ${results.failed}`);

  return results;
}
